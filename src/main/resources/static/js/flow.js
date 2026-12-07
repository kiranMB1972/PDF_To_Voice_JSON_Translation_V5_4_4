/* Flow - keeps the page responsive in Microsoft Edge while the reader translates and speaks, even when the language is changed again and again.
 *
 * What it does (all with standard browser tools that Edge supports):
 *  - three PRIORITY LANES: now (the page being read) > next (the pages read next) > idle (background work). The current page can use one burst slot beyond the limit.
 *  - ADAPTIVE PARALLELISM (additive-increase / multiplicative-decrease): fast answers raise the number of parallel calls up to max, errors / HTTP 429 / slow answers halve it.
 *    Edge's built-in translator and a local Ollama are configured min = max = 1 (they must be asked one at a time); cloud engines float between 2 and 4+.
 *  - EPOCHS: changing the language / mode / PDF starts a new epoch. Work still waiting for the old epoch is dropped and work already running is ABORTED through its
 *    AbortSignal (fetch and Edge's Translator.translate({signal}) both honour it), so an old language never keeps a slot busy.
 *  - PRE-EMPTION (V4.4.4.3 update, engines that answer one call at a time - Edge's translator, Ollama): when the person jumps to a page, the page being read does not wait
 *    behind background work or behind a page chosen a moment ago: that running work is paused (aborted through its AbortSignal) and put back at the head of the queue.
 *  - POLITE BACKGROUND: idle-lane jobs wait while the tab is hidden, while the user is typing/clicking (navigator.scheduling.isInputPending) or right after a long task
 *    (PerformanceObserver "longtask"), so prefetching never makes the page stutter.
 * Pure logic: the environment (timers, clock, hidden, input, long tasks) is injected, so it is unit tested without a browser.
 */
(function (root) {
  'use strict';

  var LANE = { now: 0, next: 1, idle: 2 };

  function edgeEnv(w) {
    w = w || root;
    var lastLong = 0, obs = null;
    try {
      if (w.PerformanceObserver && w.PerformanceObserver.supportedEntryTypes && w.PerformanceObserver.supportedEntryTypes.indexOf('longtask') >= 0) {
        obs = new w.PerformanceObserver(function (list) { var e = list.getEntries(); if (e.length) lastLong = (w.performance && w.performance.now ? w.performance.now() : Date.now()); });
        obs.observe({ type: 'longtask', buffered: false });
      }
    } catch (e) { obs = null; }
    return {
      hidden: function () { return !!(w.document && w.document.hidden); },
      inputPending: function () { try { return !!(w.navigator && w.navigator.scheduling && w.navigator.scheduling.isInputPending && w.navigator.scheduling.isInputPending()); } catch (e) { return false; } },
      longTaskWithin: function (ms) { return lastLong > 0 && ((w.performance && w.performance.now ? w.performance.now() : Date.now()) - lastLong) < ms; }
    };
  }

  function create(opt) {
    opt = opt || {};
    var timers = opt.timers || { setTimeout: function (f, ms) { return setTimeout(f, ms); }, clearTimeout: function (t) { clearTimeout(t); } };
    var clock = opt.now || function () { return Date.now(); };
    var env = opt.env || { hidden: function () { return false; }, inputPending: function () { return false; }, longTaskWithin: function () { return false; } };
    var cfg = { min: 1, max: 1, initial: 1, fastMs: 700, slowMs: 5000, idleRecheckMs: 250, longTaskQuietMs: 400, preempt: false };
    var limit = 1, streak = 0, running = 0, epoch = 0, seq = 0, recheck = null;
    var queues = [[], [], []], live = [];
    var st = { done: 0, failed: 0, superseded: 0, aborted: 0, maxRunning: 0, raised: 0, lowered: 0, deferredIdle: 0, preempted: 0 };

    function clamp(n) { return Math.max(cfg.min, Math.min(cfg.max, n)); }
    function configure(c) {
      c = c || {};
      ['min', 'max', 'fastMs', 'slowMs'].forEach(function (k) { if (c[k] != null) cfg[k] = c[k]; });
      if (c.preempt != null) cfg.preempt = !!c.preempt;
      if (cfg.max < cfg.min) cfg.max = cfg.min;
      limit = clamp(c.initial != null ? c.initial : limit);
      streak = 0;
      pump();
    }

    function idleOk() { return !env.hidden() && !env.inputPending() && !env.longTaskWithin(cfg.longTaskQuietMs); }

    function canStart(lane) {
      if (lane === LANE.now) return running < limit + 1;                          // the page being read may use one burst slot
      if (lane === LANE.next) return running < limit;
      return running < Math.max(1, limit - 1) && (running === 0 || limit > 1) && idleOk();   // background: never takes the last slot, only when the page is calm
    }

    function adapt(verdict, ms) {
      if (verdict === 'ignore') return;
      if (verdict === 'fail' || ms >= cfg.slowMs) {
        var lower = clamp(Math.floor(limit / 2));
        if (lower < limit) { limit = lower; st.lowered++; }
        streak = 0;
      } else if (ms <= cfg.fastMs) {
        if (++streak >= limit) {
          streak = 0;
          if (limit < cfg.max) { limit++; st.raised++; }
        }
      }
    }

    /* A paused job goes back to the HEAD of its lane (a paused "now" page becomes "next": the newly chosen page is the one being read). Its promise stays the same,
       so whoever waits for it simply gets the answer a little later. */
    function requeue(job) {
      job.preempted = false; job.ctl = null; st.preempted++;
      if (job.guard && !job.guard()) { st.superseded++; job.resolve({ superseded: true, reason: 'dropped' }); return; }     // nobody waits for that page any more
      if (job.lane === LANE.now) job.lane = LANE.next;
      queues[job.lane].unshift(job);
    }
    function settle(job, outcome, verdict, t0) {
      running--;
      var i = live.indexOf(job); if (i >= 0) live.splice(i, 1);
      if (job.preempted && job.epoch === epoch && (outcome.aborted || (outcome.value && outcome.value.aborted))) { requeue(job); pump(); return; }
      job.preempted = false;
      if (job.epoch !== epoch) { st.superseded++; if (outcome.aborted) st.aborted++; job.resolve({ superseded: true, aborted: !!outcome.aborted, reason: 'epoch' }); }
      else if (outcome.aborted) { st.aborted++; job.resolve({ superseded: true, aborted: true }); }
      else if (outcome.error) { st.failed++; adapt('fail', clock() - t0); job.reject(outcome.error); }
      else { st.done++; adapt(verdict, clock() - t0); job.resolve(outcome.value); }
      pump();
    }

    function start(job) {
      running++; if (running > st.maxRunning) st.maxRunning = running;
      var t0 = clock();
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : { signal: { aborted: false }, abort: function () { this.signal.aborted = true; } };
      job.ctl = ctl; live.push(job);
      var p;
      try { p = Promise.resolve(job.run(ctl.signal)); } catch (e) { p = Promise.reject(e); }
      p.then(function (value) {
        var verdict = job.score ? job.score(value) : 'ok';
        settle(job, { value: value }, verdict, t0);
      }, function (err) {
        settle(job, err && (err.name === 'AbortError' || ctl.signal.aborted) ? { aborted: true } : { error: err }, 'fail', t0);
      });
    }

    function pump() {
      for (var lane = 0; lane < 3; lane++) {
        var q = queues[lane];
        while (q.length && canStart(lane)) {
          var job = q.shift();
          if (job.epoch !== epoch || (job.guard && !job.guard())) { st.superseded++; job.resolve({ superseded: true, reason: 'dropped' }); continue; }
          start(job);
        }
      }
      if (queues[LANE.idle].length && !idleOk() && !recheck) {
        st.deferredIdle++;
        recheck = timers.setTimeout(function () { recheck = null; pump(); }, cfg.idleRecheckMs);
      }
    }

    /** job: {lane:'now'|'next'|'idle', key, guard():bool (checked just before the job starts), run(signal):Promise, score(result):'ok'|'fail'|'ignore'} */
    function submit(job) {
      return new Promise(function (resolve, reject) {
        var j = { id: ++seq, lane: LANE[job.lane] != null ? LANE[job.lane] : LANE.idle, key: job.key, guard: job.guard, run: job.run, score: job.score, epoch: epoch, resolve: resolve, reject: reject };
        if (j.lane === LANE.now) queues[0].unshift(j); else queues[j.lane].push(j);
        if (j.lane === LANE.now && cfg.preempt) live.slice().forEach(function (o) { if (!o.preempted) { o.preempted = true; try { o.ctl.abort(); } catch (e) { /* ignore */ } } });
        pump();
      });
    }

    /** A new language / mode / PDF: forget everything that belonged to the old one. Returns the new epoch number. */
    function newEpoch(reason) {
      epoch++;
      for (var l = 0; l < 3; l++) { var q = queues[l]; queues[l] = []; q.forEach(function (j) { st.superseded++; j.resolve({ superseded: true, reason: reason || 'epoch' }); }); }
      live.slice().forEach(function (j) { try { j.ctl.abort(); } catch (e) { /* ignore */ } });
      if (recheck) { timers.clearTimeout(recheck); recheck = null; }
      return epoch;
    }

    function stats() {
      return { limit: limit, running: running, queued: [queues[0].length, queues[1].length, queues[2].length], epoch: epoch,
               done: st.done, failed: st.failed, superseded: st.superseded, aborted: st.aborted, maxRunning: st.maxRunning, raised: st.raised, lowered: st.lowered, deferredIdle: st.deferredIdle, preempted: st.preempted };
    }

    return { submit: submit, newEpoch: newEpoch, configure: configure, stats: stats, get epoch() { return epoch; }, get limit() { return limit; } };
  }

  /** Runs fn at once, but when called again within quietMs the earlier pending call is replaced (leading edge immediate, then one trailing call). */
  function rapid(fn, quietMs, timers) {
    timers = timers || { setTimeout: function (f, ms) { return setTimeout(f, ms); }, clearTimeout: function (t) { clearTimeout(t); } };
    var last = -Infinity, pending = null, clock = function () { return Date.now(); };
    return function () {
      var args = arguments, t = clock();
      if (pending) { timers.clearTimeout(pending); pending = null; }
      if (t - last >= quietMs) { last = t; fn.apply(null, args); return; }
      last = t;
      pending = timers.setTimeout(function () { pending = null; fn.apply(null, args); }, Math.min(150, quietMs));
    };
  }

  var api = { create: create, rapid: rapid, edgeEnv: edgeEnv, LANE: LANE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Flow = api;
})(typeof window !== 'undefined' ? window : this);
