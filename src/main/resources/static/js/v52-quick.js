/* V5.2 - NEW file (ES5, old Edge). QUICK LANE: a page of the chosen language is never kept waiting for Edge's on-device translator.
   Problem (measured on the owner's PC): Edge loads a language model into memory for minutes on a slow / 8 GB PC ("Load time 11:17"), and a page jumped to at random
   waited for it - the local-drive page cache only helps AFTER a page has been translated once.
   Now: Edge is asked first, exactly as before. When it has not answered within a few seconds (or has failed, e.g. an old Edge without the Translator API), the
   SAME page is also sent - through the existing Coastal Language service (/api/v1/coastal/translate) - to the online engine that has a key on this PC
   (Google Cloud Translation first, then Azure, then Sarvam). The first good answer wins; Edge is cancelled for that page only and keeps loading its model.
   - Only the page being read and the next 3 pages use it (never the whole book), and only a limited number of characters per session.
   - No key on this PC = this file does nothing at all: Edge works exactly as before and no text ever leaves the PC.
   - The winner is saved by the existing page cache (browser + local drive), so a page is never translated twice.
   Reads nothing from the page; app.js calls PDFVOICE_quick.race() from one small function (quickPage). */
(function (root) {
  'use strict';
  var PREFER = ['google', 'azure', 'sarvam'];

  function create(opt) {
    opt = opt || {};
    var now = opt.now || function () { return Date.now(); };
    var setT = opt.setTimeout || function (f, ms) { return root.setTimeout(f, ms); };
    var clearT = opt.clearTimeout || function (t) { root.clearTimeout(t); };
    var cfg = { nowMs: opt.nowMs != null ? opt.nowMs : 3000, nextMs: opt.nextMs != null ? opt.nextMs : 5000, slowMinutes: opt.slowMinutes || 10,
                maxChars: opt.maxChars != null ? opt.maxChars : 250000, timeoutMs: opt.timeoutMs || 25000, reprobeMs: opt.reprobeMs || 300000,
                coldNextMs: opt.coldNextMs != null ? opt.coldNextMs : 1500 };       // V5.2.2
    var engine = null, probedAt = 0, probing = null, slowUntil = 0, used = 0, lastFail = null;

    function pick(status) {
      var list = (status && status.engines) || [];
      for (var i = 0; i < PREFER.length; i++) {
        for (var k = 0; k < list.length; k++) if (list[k].id === PREFER[i] && list[k].configured) return PREFER[i];
      }
      return null;
    }
    /** Which online engine has a key on this PC? (asked once, again after 5 minutes when there was none - the person may have just set the key) */
    function ready() {
      if (probing) return probing;
      if (probedAt && (engine || now() - probedAt < cfg.reprobeMs)) return Promise.resolve(engine);
      probing = Promise.resolve().then(function () { return opt.status(); }).then(function (s) { engine = pick(s); }, function () { engine = null; })
        .then(function () { probedAt = now(); probing = null; return engine; });
      return probing;
    }
    function isSlow() { return now() < slowUntil; }
    function noteSlow() { slowUntil = now() + cfg.slowMinutes * 60000; }
    function link(signal) {
      var ac = typeof AbortController !== 'undefined' ? new AbortController() : { signal: { aborted: false }, abort: function () { this.signal.aborted = true; } };
      if (signal) { if (signal.aborted) ac.abort(); else if (signal.addEventListener) signal.addEventListener('abort', function () { try { ac.abort(); } catch (e) { /* ignore */ } }); }
      return ac;
    }

    /**
     * edgeRun(signal) -> Promise<result>   the normal Edge translation of this page (result = {ok, text, ...} or {ok:false, aborted|code...})
     * ctx = {text, src, tgt, lane:'now'|'next', signal, cold}   (V5.2.2: cold = Edge's model for this pair is not loaded yet)
     * Always resolves with ONE result in the same shape app.js already understands.
     */
    function race(edgeRun, ctx) {
      var edgeAC = link(ctx.signal), quickAC = link(ctx.signal);
      var settled = false, edgeDone = false, quickStarted = false, quickDone = false, edgeRes = null, timer = null, startedAt = now();
      return new Promise(function (resolve) {
        function finish(r) { if (settled) return; settled = true; if (timer) { clearT(timer); timer = null; } resolve(r); }
        function startQuick(eng) {
          if (quickStarted || settled) return;
          if (!ctx.text || used + ctx.text.length > cfg.maxChars) return;          // budget used up: Edge alone
          quickStarted = true; used += ctx.text.length;
          Promise.resolve().then(function () { return opt.translate(ctx.text, ctx.src, ctx.tgt, eng, quickAC.signal, cfg.timeoutMs); }).then(function (r) { return r; }, function () { return { ok: false, code: 'NETWORK' }; })
            .then(function (r) {
              quickDone = true;
              if (settled) return;
              if (r && r.ok && r.text) {
                noteSlow();
                try { edgeAC.abort(); } catch (e) { /* ignore */ }               // Edge stops for THIS page; its model keeps loading (the next try joins it)
                finish({ ok: true, text: r.text, same: false, engine: 'quick-' + eng, warnings: r.warnings || [], quick: true });
              } else {
                if (!(r && r.aborted)) lastFail = { code: (r && r.code) || 'FAILED', message: (r && r.message) || '', at: now() };   // V5.2.2: shown by the hourglass card
                if (edgeDone) finish(edgeRes || r);                               // both failed: Edge's answer (its message is the useful one)
              }
            });
        }
        // 1. Edge starts at once, exactly as before
        var ep;
        try { ep = Promise.resolve(edgeRun(edgeAC.signal)); } catch (e) { ep = Promise.reject(e); }
        ep.then(function (r) {
          edgeDone = true; edgeRes = r;
          if (r && r.ok) { try { quickAC.abort(); } catch (e) { /* ignore */ } finish(r); return; }
          if (r && r.aborted) { finish(r); return; }                              // the app (language change) or the quick lane cancelled it
          // Edge failed (no Translator API, model refused...): the online engine takes the page at once
          if (!quickStarted) ready().then(function (eng) { if (eng) startQuick(eng); else finish(r); });
          else if (quickDone) finish(r);
        }, function (e) { edgeDone = true; edgeRes = { ok: false, code: 'TRANSLATION_FAILED', message: (e && e.message) || 'The translation failed.' }; if (!quickStarted) ready().then(function (eng) { if (eng) startQuick(eng); else finish(edgeRes); }); else if (quickDone) finish(edgeRes); });
        // 2. an online engine is configured? then it joins after a short wait (at once while Edge is known to be slow)
        ready().then(function (eng) {
          if (!eng || settled) return;
          /* V5.2.2 - LANGUAGE SWITCH FIX: a COLD model (not loaded in this window yet - a new language, or the first page after a switch) takes minutes on a slow PC,
             so the online engine starts AT ONCE for the page being read (1.5 s for the next pages) instead of after 3 / 5 s. A warm model keeps the old timing (Edge first). */
          var wait = isSlow() ? 0 : ctx.cold ? (ctx.lane === 'now' ? 0 : cfg.coldNextMs) : (ctx.lane === 'now' ? cfg.nowMs : cfg.nextMs), left = Math.max(0, wait - (now() - startedAt));
          if (left === 0) startQuick(eng); else timer = setT(function () { timer = null; startQuick(eng); }, left);
        });
      });
    }

    return { ready: ready, race: race, isSlow: isSlow, noteSlow: noteSlow, stats: function () { return { engine: engine, probed: !!probedAt, slow: isSlow(), usedChars: used, lastFail: lastFail }; }, _cfg: cfg };
  }

  /* V5.3.3.3 - the letters of each language (the script decides; Devanagari / Arabic letters are shared by several languages) */
  var SCRIPT = { kn: /[\u0C80-\u0CFF]/g, tcy: /[\u0C80-\u0CFF]/g, ta: /[\u0B80-\u0BFF]/g, te: /[\u0C00-\u0C7F]/g, ml: /[\u0D00-\u0D7F]/g,
                 hi: /[\u0900-\u097F]/g, mr: /[\u0900-\u097F]/g, sa: /[\u0900-\u097F]/g, ur: /[\u0600-\u06FF]/g, ar: /[\u0600-\u06FF]/g, fa: /[\u0600-\u06FF]/g,
                 en: /[A-Za-z]/g, es: /[A-Za-z\u00C0-\u00FF]/g, fr: /[A-Za-z\u00C0-\u00FF]/g };
  function share(text, code) {
    var rx = SCRIPT[String(code || '').split('-')[0]]; if (!rx) return -1;
    var letters = (String(text).match(/[A-Za-z\u00C0-\u024F\u0600-\u06FF\u0900-\u0DFF]/g) || []).length; if (letters < 8) return -1;
    return (String(text).match(rx) || []).length / letters;
  }
  function sourceFits(text, src) { var f = share(text, src); return f < 0 || f >= 0.5; }   // unknown language / too little text: trust the source as before
  function untranslated(text, out, tgt) {
    var a = String(text).replace(/\s+/g, ' ').trim(), b = String(out).replace(/\s+/g, ' ').trim();
    if (a && a === b) return true;
    var f = share(b, tgt); return f >= 0 && f < 0.3;                                      // the answer is mostly NOT in the letters of the wanted language
  }

  root.PDFVOICE_untranslated = function (text, out, tgt) { try { return !!out && untranslated(text, out, tgt); } catch (e) { return false; } };   // V5.3.3.3: used by app.js for saved pages

  /* the browser edition: asks the Coastal service which engine has a key, translates through it */
  function browser() {
    return create({
      status: function () { return root.fetch('/api/v1/coastal/status', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }); },
      translate: function (text, src, tgt, eng, signal, timeoutMs) {
        if (!root.Coastal || typeof root.Coastal.translate !== 'function') return Promise.resolve({ ok: false, code: 'NETWORK' });
        /* V5.3.3.3 (owner's screenshot 4 Dec 2026 12:14: "Reading now - Spanish (quick-google)" showed KANNADA text with one Spanish word, "Año"): the file was
           detected as English, but its page 6 is Kannada. Google, told "from English", sent the Kannada back almost unchanged. When the page's letters are not
           the letters of the stated source language, Google now finds the language itself ('auto'); an answer that is the page itself is not taken. Old line:
        return root.Coastal.translate(text, src, tgt, { engine: eng, signal: signal, timeoutMs: timeoutMs }); */
        var from = sourceFits(text, src) ? src : 'auto';
        return root.Coastal.translate(text, from, tgt, { engine: eng, signal: signal, timeoutMs: timeoutMs }).then(function (r) {
          if (r && r.ok && r.text && untranslated(text, r.text, tgt)) return { ok: false, code: 'UNTRANSLATED', message: 'The online translator gave the page back untranslated.' };
          return r;
        });
      },
      maxChars: root.PDFVOICE_QUICK_MAX_CHARS
    });
  }

  var api = { create: create, browser: browser };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root && root.document) { root.PDFVOICE_quick = browser(); root.PDFVOICE_quickLane = api; }
})(typeof window !== 'undefined' ? window : this);
