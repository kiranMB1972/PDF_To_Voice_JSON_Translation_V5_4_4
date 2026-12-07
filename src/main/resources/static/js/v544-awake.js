/* V5.4.4 - NEW file (ES5 for old Edge, every call in try/catch). THE AWAKE GUARD of the page - partner of the Java service /api/v1/awake (package awake).
   Owner, 7 Dec 2026: "Application is going to the Idle state too soon ... 'The server does not answer' ... The application must wait unconditionally. If the
   waiting costs the MS Edge window, auto pause the server, and recover quickly ... If the cursor is moved over the application, the Camel server must
   immediately notice and respond with some awakened response. DARCL is non-responsive."
   What was wrong (V5.3.1 idle guard): after a long rest ONE 4-second "are you there?" decided everything - a PC that had paged the server out of memory
   needs longer than 4 s for its first answer, so a sleeping-but-healthy server was reported as lost (twice: the card went to the panel two ways), the DARCL
   robot turned grey, and the next click failed. Also the keep-awake lock was only taken AFTER a PDF was analysed, so an open-but-unused page could freeze.
   Now:
   1. KEEP-AWAKE LOCK from the first second (a Web Lock - Edge does not freeze or discard a tab that holds one). No timer, no CPU.
   2. HEARTBEAT: one tiny GET /api/v1/awake/ping a minute while the page is visible (keeps the connection and the server warm). None while hidden.
   3. REST = "pause": page hidden 5 min, or nobody touched it for 20 min (and nothing is being read aloud) -> POST /api/v1/awake/rest. The server goes to
      low priority and gives its memory back to Windows; it keeps listening. No heartbeat while resting.
   4. WAKE: a MOUSE MOVE over the page, a key, a touch, a click or the tab coming back -> POST /api/v1/awake/wake at once. The server returns to Normal
      priority and pokes every Camel service in parallel; the DARCL robot answers with an "awake" wave + green eyes (the awakened response).
      Patient: 3 / 6 / 10 / 15 / 20 s tries (about a minute) and NOTHING is said - "an idle application must not be revealed as its weakness" (owner).
      Only when the server process is really gone for a whole minute is there one warning (no word about idle or sleep); the page keeps checking every 5 s.
   5. NO LOST CLICKS: while a wake is running, the page's own /api/ calls wait for it (max 25 s), and a call that fails with a network error right after a
      rest is sent again once the server answers.
   Nothing here changes Analyze / Play / Translate / voices; messages go only to the top-right panel (WNFlash -> WNMessages). */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc || root.WNAwake) return;
  var nativeFetch = root.fetch ? root.fetch.bind ? root.fetch.bind(root) : root.fetch : null;
  var BASE = '/api/v1/awake';
  var REST_HIDDEN_MS = 5 * 60000, REST_UNUSED_MS = 20 * 60000, BEAT_MS = 60000, STALE_MS = 150000;   /* was 30 s: the 60 s heartbeat keeps lastOk fresh, so a mouse move no longer starts a wake while all is well */
  var TRIES = [3000, 6000, 10000, 15000, 20000];
  var now = function () { return new Date().getTime(); };
  var lastInput = now(), lastOk = now(), hiddenAt = 0, resting = false, waking = false, waiters = [], down = false, probe = null, saidWaking = false, lastMove = 0, wantWave = false;

  function st() { var h = root.PDFVOICE_hooks; try { return h && h.state ? h.state() : null; } catch (e) { return null; } }
  function playing() { var s = st(); try { return !!(s && s.playing) || !!(root.speechSynthesis && root.speechSynthesis.speaking); } catch (e) { return false; } }
  function say(kind, title, text, ms) {                      // ONE way only (WNFlash puts it into the top-right panel) - the V5.3.1 guard posted it twice
    try { if (root.WNFlash && root.WNFlash.show) { root.WNFlash.show({ kind: kind, title: title, text: text, ms: ms }); return; } } catch (e) { /* optional */ }
    try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('Awake guard', title + ' - ' + text, kind); } catch (e2) { /* optional */ }
  }

  /* a call with its own time limit; resolves to the JSON (or {}) or null when there was no answer */
  function call(method, path, ms) {
    return new Promise(function (resolve) {
      if (!nativeFetch) { resolve({}); return; }
      var done = false, ctl = null, t;
      try { ctl = root.AbortController ? new root.AbortController() : null; } catch (e) { ctl = null; }
      t = root.setTimeout(function () { if (!done) { done = true; try { if (ctl) ctl.abort(); } catch (e2) { /* none */ } resolve(null); } }, ms);
      var init = { method: method, cache: 'no-store', credentials: 'same-origin' };
      if (ctl) init.signal = ctl.signal;
      try {
        nativeFetch(path, init).then(function (r) {
          if (done) return; done = true; root.clearTimeout(t);
          if (!r) { resolve(null); return; }
          r.json().then(function (j) { resolve(j || {}); }, function () { resolve({}); });
        }, function () { if (!done) { done = true; root.clearTimeout(t); resolve(null); } });
      } catch (e3) { if (!done) { done = true; root.clearTimeout(t); resolve(null); } }
    });
  }

  /* 1. keep-awake lock - from the very start, not only after Analyze */
  function holdLock() {
    try {
      if (root.navigator && root.navigator.locks && root.navigator.locks.request) {
        root.navigator.locks.request('wn-awake-page', function () { return new Promise(function () { /* held while the page lives */ }); })['catch'](function () { /* old Edge */ });
      }
    } catch (e) { /* old Edge: no locks - the heartbeat still keeps the server warm */ }
  }

  /* the awakened response: the DARCL robot waves with bright eyes for 2.5 s, and DARCL is asked again at once */
  function awakened(j) {
    try {
      var bot = doc.getElementById('darclBot');
      if (bot) { bot.classList.remove('wn-awake'); void bot.offsetWidth; bot.classList.add('wn-awake'); root.setTimeout(function () { bot.classList.remove('wn-awake'); }, 2600); }
      if (root.WNDarcl && root.WNDarcl.check) root.WNDarcl.check();
      var chip = doc.getElementById('darclChip');
      if (chip && j && j.camel) { var n = 0, all = 0, k; for (k in j.camel) { if (j.camel.hasOwnProperty(k)) { all++; if (j.camel[k]) n++; } } chip.setAttribute('data-camel', n + '/' + all); }
    } catch (e) { /* decoration only */ }
  }

  function finish(ok, j, waitedMs, reason, missed) {
    waking = false;
    var w = waiters; waiters = [];
    if (ok) {
      lastOk = now();
      var wasResting = resting, wasDown = down, warned = saidWaking;
      var wave = wantWave || wasResting || wasDown || !!(j && j.woke);
      resting = false; down = false; saidWaking = false; wantWave = false;
      if (probe) { root.clearInterval(probe); probe = null; }
      if (wave) awakened(j);
      /* the server process itself was gone and is back (it restarted): its memory of the document is gone too - ONE silent refresh; js/v544-resume.js has saved the
         user's place (PDF, page, lists) and puts it back. Never a reload while only resting. */
      /* V5.4.4 fix (owner 13:22: screen flickered / refreshed continuously, voice stopped): a SLOW first answer (server busy translating) is NOT a lost server - it no longer
         refreshes the page. Only a server that really was gone for the whole patient minute (wasDown) does, and never while reading aloud. */
      if (wasDown && !playing()) { try { if (root.WNResume && root.WNResume.reloadWhenBack && root.WNResume.reloadWhenBack()) return; } catch (eR) { /* no refresh */ } }
      if (warned) say('ok', 'Ready', 'Everything answers - carry on.', 6000);   // only after the one warning below was shown
    } else {
      down = true;
      if (!saidWaking) { saidWaking = true; say('warn', 'The application window is not running', 'The page keeps trying by itself every 5 seconds. If the black application window was closed, start Run_All.bat again.', 12000); }
      if (!probe) probe = root.setInterval(function () { if (!waking) wake('re-check', true); }, 5000);
    }
    for (var i = 0; i < w.length; i++) { try { w[i](ok); } catch (e) { /* a waiter never breaks the others */ } }
  }

  /* 4. wake - patient, quiet, one at a time */
  function wake(reason, quiet) {
    if (waking) return;
    waking = true;
    var t0 = now(), i = 0;
    function attempt() {
      var waited = now() - t0;
      call('POST', BASE + '/wake?reason=' + encodeURIComponent(reason || 'page') + '&waited=' + waited, TRIES[i]).then(function (j) {
        if (j) { finish(true, j, now() - t0, reason, i > 0); return; }        // i > 0: the first quick try had no answer -> instant refresh (place kept by js/v544-resume.js)
        i++;
        /* V5.4.4 (owner, 7 Dec 2026: "an idle application must not be revealed as its weakness"): no "waking up" line - the user sees only the robot */
        if (i < TRIES.length && !quiet) { root.setTimeout(attempt, 800); return; }
        if (quiet) { waking = false; var w = waiters; waiters = []; for (var k = 0; k < w.length; k++) { try { w[k](false); } catch (e) { /* none */ } } return; }
        finish(false, null, now() - t0, reason);
      });
    }
    attempt();
  }
  function whenAwake(maxMs) {                         // resolves when the running wake ends (or after maxMs) - never rejects
    return new Promise(function (resolve) {
      if (!waking) { resolve(true); return; }
      var done = false, t = root.setTimeout(function () { if (!done) { done = true; resolve(false); } }, maxMs);
      waiters.push(function (ok) { if (!done) { done = true; root.clearTimeout(t); resolve(ok); } });
    });
  }
  function needsWake() { return resting || down || now() - lastOk > STALE_MS; }

  /* 3. rest */
  function rest(reason) {
    if (resting || waking || playing()) return;
    resting = true;
    call('POST', BASE + '/rest?reason=' + encodeURIComponent(reason), 8000);
  }

  /* 2. heartbeat (and the rest decisions) - once a minute */
  function beat() {
    var t = now();
    if (doc.hidden) {
      if (hiddenAt && t - hiddenAt > REST_HIDDEN_MS) rest('page hidden ' + Math.round((t - hiddenAt) / 60000) + ' min');
      return;
    }
    if (resting || waking) return;
    if (t - lastInput > REST_UNUSED_MS && !playing()) { rest('not used for ' + Math.round((t - lastInput) / 60000) + ' min'); return; }
    call('GET', BASE + '/ping', 8000).then(function (j) {
      if (j) { lastOk = now(); if (j.resting && !resting) resting = true; }     // the server rested by itself (Edge had frozen the page)
      else wake('heartbeat missed', false);
    });
  }

  /* the user is here: mouse over the page, a key, a touch, a click */
  function userIsHere(kind) {
    var gap = now() - lastInput;
    lastInput = now();
    if (doc.hidden) return;
    if (gap > 120000 || resting || down) wantWave = true;        // back after 2 minutes or more: the robot shows it noticed
    if (needsWake() || wantWave) wake(kind, false);
  }
  function onMove() {                                  // mouse moves come in floods: one look every 1.5 s is enough
    var t = now(); if (t - lastMove < 1500) return; lastMove = t;
    userIsHere('mouse moved over the page');
  }

  /* 5. no lost clicks - the page's own /api/ calls wait for a running wake, and one network failure after a rest is sent again */
  function wrapFetch() {
    if (!nativeFetch || !root.Promise) return;
    root.fetch = function (input, init) {
      var url = '';
      try { url = typeof input === 'string' ? input : (input && input.url) ? input.url : String(input || ''); } catch (e) { url = ''; }
      var api = /^(https?:\/\/[^\/]+)?\/api\//.test(url) && url.indexOf(BASE) < 0 && (url.indexOf('://') < 0 || url.indexOf(root.location.host) >= 0);
      if (!api) return nativeFetch(input, init);
      var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      var plain = typeof input === 'string' && !(init && init.body && root.ReadableStream && init.body instanceof root.ReadableStream);
      var go = function () { return nativeFetch(input, init); };
      var first = waking ? whenAwake(25000).then(go) : go();
      var t0 = now(), wasStale = needsWake();
      return first.then(function (r) { lastOk = now(); return r; }, function (err) {
        var aborted = err && err.name === 'AbortError';
        var safe = method === 'GET' || method === 'HEAD' || now() - t0 < 2000;       // a refused connection fails at once: the request never reached the server
        if (aborted || !plain || !safe) throw err;
        if (!waking) wake(wasStale ? 'a page request after a rest' : 'a page request failed', false);
        return whenAwake(70000).then(function (ok) { if (!ok) throw err; return go(); });
      });
    };
  }

  function init() {
    holdLock();
    wrapFetch();
    var opt = { passive: true, capture: true };
    try {
      doc.addEventListener('mousemove', onMove, opt);
      doc.addEventListener('mouseover', onMove, opt);
      doc.addEventListener('pointerdown', function () { userIsHere('click'); }, opt);
      doc.addEventListener('keydown', function () { userIsHere('key'); }, opt);
      doc.addEventListener('touchstart', function () { userIsHere('touch'); }, opt);
      doc.addEventListener('wheel', onMove, opt);
    } catch (e) {
      doc.addEventListener('mousemove', onMove, true); doc.addEventListener('keydown', function () { userIsHere('key'); }, true);
    }
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) { hiddenAt = now(); return; }
      var away = hiddenAt ? now() - hiddenAt : 0; hiddenAt = 0;
      if (resting || away > STALE_MS) wake('the page is visible again', false);
    });
    try { root.addEventListener('focus', function () { if (needsWake()) wake('window focused', false); }); } catch (e2) { /* old */ }
    try { root.addEventListener('pageshow', function (e) { if (e && e.persisted) wake('page restored', false); }); } catch (e3) { /* old */ }
    try { doc.addEventListener('resume', function () { wake('Edge unfroze the page', false); }); } catch (e4) { /* old */ }
    try { root.addEventListener('online', function () { wake('network back', false); }); } catch (e5) { /* old */ }
    root.setInterval(beat, BEAT_MS);
  }

  root.WNAwake = {
    wake: function (reason) { wake(reason || 'asked', false); },
    ready: function (cb) {                            // cb(true) as soon as the server answers, cb(false) after the patient minute - used by v531-idle-guard.js
      if (!waking && !needsWake()) { cb(true); return; }
      wake('asked', false); whenAwake(70000).then(cb);
    },
    busy: function () { return waking; },
    state: function () { return { resting: resting, waking: waking, down: down, lastOk: lastOk, lastInput: lastInput }; }
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
