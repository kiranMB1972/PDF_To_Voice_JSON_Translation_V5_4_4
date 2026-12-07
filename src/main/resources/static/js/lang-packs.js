/* V4.4.2 - Language packs: every language is made ready AHEAD of time, and waiting is no longer a grey line of text.

   What a "pack" is, per language:
     1. the model of Microsoft Edge's built-in Translator (English -> the language). Edge downloads it ITSELF, from Microsoft, the first time
        it is used - no server can do or speed up that download. What this file does: it starts ALL missing models together on the first
        click or key press (Edge insists on a user gesture before a download), the chosen language first, shows live progress on a chip per
        language, and tries again on the next click when Edge asks for a new gesture. A finished model stays on the PC for good.
     2. the server side (dictionary + picture-reading data of the Language Service). One background job - RabbitMQ when it is on, through
        Kong when the app is behind it - warms all languages in parallel (see LanguagePackJobWorker.java); the chips get a small dot.

   The chips are also a quick language switch (same as the "Read / translate to" list).
   V4.4.4: a download that STOPS (Edge sends no progress at all for STALL_MS, e.g. a model stuck at 0%) no longer freezes the page: the watchdog gives up on it,
   the chip turns to "try again", the line says what happened and "Get all N ready" starts the missing ones again. A hanging availability() check cannot block the page either.
   This file never translates and never speaks: js/edge-translate.js and js/speech.js are untouched. */
(function (root) {
  'use strict';
  var LANGS = [
    { code: 'kn', name: 'Kannada',   native: '\u0C95\u0CA8\u0CCD\u0CA8\u0CA1',             hello: '\u0CA8\u0CAE\u0CB8\u0CCD\u0C95\u0CBE\u0CB0!',             fact: 'Kannada is one of the classical languages of India.' },
    { code: 'ta', name: 'Tamil',     native: '\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD',             hello: '\u0BB5\u0BA3\u0B95\u0BCD\u0B95\u0BAE\u0BCD!',             fact: 'Tamil is one of the oldest languages still spoken today.' },
    { code: 'te', name: 'Telugu',    native: '\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41',       hello: '\u0C28\u0C2E\u0C38\u0C4D\u0C15\u0C3E\u0C30\u0C02!',       fact: 'Telugu words usually end in a vowel - it sounds like music.' },
    { code: 'ml', name: 'Malayalam', native: '\u0D2E\u0D32\u0D2F\u0D3E\u0D33\u0D02',       hello: '\u0D28\u0D2E\u0D38\u0D4D\u0D15\u0D3E\u0D30\u0D02!',       fact: 'The word "Malayalam" reads the same forwards and backwards.' },
    { code: 'ur', name: 'Urdu',      native: '\u0627\u0631\u062F\u0648',                   hello: '\u0622\u062F\u0627\u0628!',                               fact: 'Urdu is written from right to left.' },
    { code: 'hi', name: 'Hindi',     native: '\u0939\u093F\u0928\u094D\u0926\u0940',       hello: '\u0928\u092E\u0938\u094D\u0924\u0947!',                   fact: 'Hindi is written in the Devanagari script.' },
    { code: 'mr', name: 'Marathi',   native: '\u092E\u0930\u093E\u0920\u0940',             hello: '\u0928\u092E\u0938\u094D\u0915\u093E\u0930!',             fact: 'Marathi uses the Devanagari script, like Hindi.' },
    { code: 'es', name: 'Spanish',   native: 'Espa\u00F1ol',                               hello: '\u00A1Hola!',                                             fact: 'Spanish is spoken in more than 20 countries.' },
    { code: 'fr', name: 'French',    native: 'Fran\u00E7ais',                              hello: 'Bonjour!',                                                fact: 'French is spoken on five continents.' },
    { code: 'ar', name: 'Arabic',    native: '\u0627\u0644\u0639\u0631\u0628\u064A\u0629', hello: '\u0645\u0631\u062D\u0628\u0627!', fact: 'Arabic is written from right to left, and its letters join together.' },
    { code: 'fa', name: 'Persian',   native: '\u0641\u0627\u0631\u0633\u06CC',                       hello: '\u0633\u0644\u0627\u0645!',          fact: 'Persian (Farsi) is written in an Arabic-style script with four extra letters.' }
    /* V5.2.3: the Sanskrit chip is NOT a model entry (Edge has no Sanskrit model, so nothing could be downloaded) - js/v522-layout.js adds it as a plain language switch. */
  ];
  var VERBS = ['is packing its bag', 'is on its way', 'is warming up', 'is almost here'];
  var ICON = { ready: '\u2713', down: '\u2B07', wait: '\u2026', fail: '\u21BB', off: '\u2013', check: '' };

  function byCode(code) { for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === code) return LANGS[i]; return null; }

  /** The lively line shown while a model downloads (instead of "Downloading the Spanish model for Edge..."). */
  function line(code, pct) {
    var l = byCode(code);
    if (!l) return 'Getting the language ready...' + (pct != null ? ' ' + pct + '%' : '');
    var p = pct == null ? null : Math.max(0, Math.min(100, Math.round(pct)));
    if (p != null && p >= 100) return '\uD83C\uDF92 ' + l.hello + ' ' + l.name + ' downloaded - loading it into memory (only needed once)...  \u2022  ' + l.fact;
    var verb = VERBS[p == null ? 0 : Math.min(VERBS.length - 1, Math.floor(p / 26))];
    return '\uD83C\uDF92 ' + l.hello + ' ' + l.name + ' ' + verb + (p == null ? '...' : '... ' + p + '%') + '  \u2022  ' + l.fact;
  }

  function create(opts) {
    opts = opts || {};
    var win = opts.win || root, doc = opts.doc || win.document, mount = opts.mount || null;
    var src = opts.source || 'en', burstSize = opts.burst || win.PDFVOICE_PACK_BURST || LANGS.length;
    var st = {}, server = {}, preferred = null, started = false, gestureWired = false, lineTimer = null, serverNote = '';
    var auto = true;
    var STALL_MS = opts.stallMs || 60000, CHECK_MS = opts.checkMs || 8000, lastActivity = Date.now(), dog = null;
    LANGS.forEach(function (l) { st[l.code] = { state: 'check', pct: 0, busy: false, tries: 0, error: '', gen: 0, ac: null }; });

    function T() { var t = opts.translator || win.Translator; return t && typeof t.create === 'function' && typeof t.availability === 'function' ? t : null; }
    function store(k, v) { try { if (v === undefined) return win.localStorage.getItem(k); win.localStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }
    function session(k, v) { try { if (v === undefined) return win.sessionStorage.getItem(k); win.sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }

    /* ---------------------------------------------------------------- drawing */
    var els = {}, lineEl = null, allBtn = null;
    function build() {
      if (!mount || mount.getAttribute('data-built')) return;
      mount.setAttribute('data-built', '1'); mount.textContent = '';
      var row = doc.createElement('div'); row.className = 'lp-row';
      allBtn = doc.createElement('button'); allBtn.type = 'button'; allBtn.id = 'lpAllBtn'; allBtn.className = 'lp-all';
      allBtn.addEventListener('click', function () {                 // downloading -> pause (nothing new is started); otherwise -> get them all now (also the ones that failed or stalled)
        auto = !(auto && anyBusy()); store('pdfvoice.packs.auto', auto ? '1' : '0');
        if (auto) {
          LANGS.forEach(function (l) { var s = st[l.code]; if (s.state === 'fail') { s.state = 'wait'; s.tries = 0; s.error = ''; } });
          say('');
          burst();
        }
        draw();
      });
      row.appendChild(allBtn);
      LANGS.forEach(function (l) {
        var b = doc.createElement('button'); b.type = 'button'; b.className = 'lp-chip lp-check'; b.setAttribute('data-code', l.code); b.setAttribute('lang', l.code);
        var fill = doc.createElement('span'); fill.className = 'lp-fill';
        var nm = doc.createElement('span'); nm.className = 'lp-name'; nm.textContent = l.native;
        var ic = doc.createElement('span'); ic.className = 'lp-ico';
        var dot = doc.createElement('i'); dot.className = 'lp-dot';
        b.appendChild(fill); b.appendChild(nm); b.appendChild(ic); b.appendChild(dot);
        b.addEventListener('click', function () { clicked(l.code); });
        row.appendChild(b); els[l.code] = { chip: b, fill: fill, ico: ic, dot: dot };
      });
      mount.appendChild(row);
      lineEl = doc.createElement('div'); lineEl.className = 'lp-line'; lineEl.id = 'lpLine'; lineEl.setAttribute('aria-live', 'polite');
      mount.appendChild(lineEl);
    }
    function tip(l) {
      var s = st[l.code], sv = server[l.code], parts = [l.name + ' (' + l.native + ')'];
      parts.push('Edge translator model: ' + ({ ready: 'ready on this PC', down: 'downloading ' + s.pct + '%', wait: 'will download on your next click', fail: 'did not download - click to try again' + (s.error ? ' (' + s.error + ')' : ''), off: 'not offered by this Edge', check: 'checking...' })[s.state]);
      if (sv) parts.push(sv.ok ? 'Dictionary: ready' + (sv.ocr ? ', picture reading: installed' : ', picture reading: language data not installed') : 'Dictionary service: not running (optional - it only adds dictionary checks and picture reading)');
      else if (serverNote) parts.push(serverNote);
      parts.push('Click to read in ' + l.name);
      return parts.join('\n');
    }
    function pendingCount() { var n = 0; LANGS.forEach(function (l) { var s = st[l.code].state; if (s === 'wait' || s === 'fail' || s === 'down') n++; }); return n; }
    function readyCount() { var n = 0; LANGS.forEach(function (l) { if (st[l.code].state === 'ready') n++; }); return n; }
    function anyBusy() { return LANGS.some(function (l) { return st[l.code].busy; }); }
    function draw() {
      if (!mount) return;
      build();
      var api = !!T();
      mount.hidden = !api && !Object.keys(server).length;             // an Edge without the translator and no language service: nothing to show
      LANGS.forEach(function (l) {
        var s = st[l.code], e = els[l.code], sv = server[l.code];
        e.chip.className = 'lp-chip lp-' + s.state + (preferred === l.code ? ' lp-pref' : '');
        e.fill.style.width = (s.state === 'down' ? Math.max(4, s.pct) : s.state === 'ready' ? 100 : 0) + '%';
        e.ico.textContent = s.state === 'down' && s.pct ? s.pct + '%' : ICON[s.state];
        e.dot.className = 'lp-dot' + (sv ? (sv.ok ? ' on' : ' no') : '');
        e.chip.title = tip(l);
        e.chip.setAttribute('aria-label', tip(l).replace(/\n/g, '. '));
      });
      var pend = pendingCount(), ready = readyCount();
      if (!api) { allBtn.textContent = '\uD83D\uDCDA Languages'; allBtn.disabled = true; allBtn.title = 'Dictionary and picture-reading status of each language (the Edge translator is not enabled in this browser).'; }
      else if (!pend) { allBtn.textContent = '\u2728 ' + ready + ' languages ready'; allBtn.disabled = true; allBtn.title = 'Every language model is on this PC - translation starts at once, even offline.'; }
      else if (anyBusy() && auto) { allBtn.textContent = '\u23F8 Getting ' + pend + ' ready'; allBtn.disabled = false; allBtn.title = 'The language models download together in the background. Click to pause.'; }
      else { allBtn.textContent = '\u2B07 Get all ' + pend + ' ready'; allBtn.disabled = false; allBtn.title = 'Downloads the Edge translator models of all the languages now, together, so no language makes you wait later.'; }
    }
    function say(text, ms) {
      /* V5.3.3.3: the line is no longer drawn under the player (css/v5333.css) - its text goes to the Messages panel at the top right (one row, updated in place) */
      if (text) { try { doc.dispatchEvent(new win.CustomEvent('wn-message', { detail: { source: 'languages', text: text, kind: 'info' } })); } catch (e) { /* no message window */ } }
      if (!lineEl) return;
      lineEl.textContent = text || '';
      clearTimeout(lineTimer);
      if (text && ms) lineTimer = setTimeout(function () { if (lineEl) lineEl.textContent = ''; }, ms);
    }
    function busiest() {            // the download the line talks about: the chosen language if it is downloading, else the one furthest along
      var best = null;
      LANGS.forEach(function (l) { var s = st[l.code]; if (s.state !== 'down') return; if (l.code === preferred) best = l; else if (!best || (best.code !== preferred && s.pct > st[best.code].pct)) best = l; });
      return best;
    }
    function narrate() {
      var b = busiest();
      if (b) { say(line(b.code, st[b.code].pct)); return; }
      if (started && T() && !pendingCount() && readyCount()) say('\u2728 All ' + readyCount() + ' languages are ready - tap a language to switch.', 6000);
    }

    /* ---------------------------------------------------------------- the Edge translator models */
    function set(code, state, pct, error) {
      var s = st[code]; if (!s) return;
      var was = s.state;
      s.state = state; if (pct != null) s.pct = pct; s.error = error || '';
      draw(); narrate();
      if (state === 'ready' && was !== 'ready' && was !== 'check' && opts.onReady) { try { opts.onReady(code); } catch (e) { /* the page's business */ } }
    }
    /* A check that never answers must not block the page: after CHECK_MS the model counts as "will download on the next click". */
    function withTimeout(p, ms) {
      return new Promise(function (res, rej) {
        var timer = setTimeout(function () { rej(new Error('timeout')); }, ms); if (timer && timer.unref) timer.unref();
        p.then(function (v) { clearTimeout(timer); res(v); }, function (e) { clearTimeout(timer); rej(e); });
      });
    }
    function check(code) {
      var t = T(); if (!t) { st[code].state = 'off'; return Promise.resolve(); }
      return withTimeout(Promise.resolve().then(function () { return t.availability({ sourceLanguage: src, targetLanguage: code }); }), CHECK_MS).then(function (av) {
        if (st[code].busy || st[code].state === 'ready') return;
        st[code].state = av === 'available' ? 'ready' : av === 'downloading' ? 'wait' : av === 'downloadable' ? 'wait' : 'off';
        if (av === 'available') st[code].pct = 100;
      }).catch(function (e) { if (!st[code].busy && st[code].state !== 'ready') st[code].state = e && e.message === 'timeout' ? 'wait' : 'off'; });
    }
    /* The watchdog: while models download it looks every few seconds; if NOTHING has moved for STALL_MS it gives up on the stuck ones. */
    function activity() { lastActivity = Date.now(); }
    function ensureDog() {
      if (dog) return;
      dog = setInterval(function () {
        if (!anyBusy()) { clearInterval(dog); dog = null; return; }
        if (Date.now() - lastActivity >= STALL_MS && !asking) judgeStall();
      }, Math.max(20, Math.min(2000, Math.floor(STALL_MS / 4))));
      if (dog && dog.unref) dog.unref();
    }
    /* V4.4.4.1: "no news" is not "no download". Edge queues the downloads itself and may send nothing for minutes while a model waits its turn or is being unpacked.
       So before giving up the watchdog ASKS Edge: still "downloading" -> keep waiting (up to PATIENCE stall periods), "available" -> it is ready, anything else -> give up as before. */
    var asking = false, patient = 0, PATIENCE = opts.patience || 10;
    function judgeStall() {
      var t = T(), busy = LANGS.filter(function (l) { return st[l.code].busy; });
      if (!t || !busy.length) { giveUp(); return; }
      asking = true;
      Promise.all(busy.map(function (l) {
        return withTimeout(Promise.resolve().then(function () { return t.availability({ sourceLanguage: src, targetLanguage: l.code }); }), CHECK_MS).then(function (av) { return { l: l, av: av }; }, function () { return { l: l, av: 'unknown' }; });
      })).then(function (r) {
        asking = false;
        var waiting = 0;
        r.forEach(function (x) {
          var s2 = st[x.l.code]; if (!s2.busy) return;
          if (x.av === 'available') { s2.gen++; s2.busy = false; try { if (s2.ac) s2.ac.abort(); } catch (e) { /* done */ } s2.ac = null; set(x.l.code, 'ready', 100); }
          else if (x.av === 'downloading') waiting++;
        });
        if (waiting && patient < PATIENCE) { patient++; activity(); say('\u23F3 Edge is still fetching the language models - slow connections and Edge\'s own queue can make a model wait. Still waiting...', 8000); return; }
        patient = 0; giveUp();
      });
    }
    function giveUp() {
      var names = [], secs = Math.max(1, Math.round(STALL_MS / 1000));
      LANGS.forEach(function (l) {
        var s = st[l.code]; if (!s.busy) return;
        names.push(l.name); s.gen++; s.busy = false;
        try { if (s.ac) s.ac.abort(); } catch (e) { /* already finished */ }
        s.ac = null;
        set(l.code, 'fail', 0, 'no progress for ' + secs + ' s');
      });
      if (names.length) say('\u26A0 Edge stopped sending ' + names.join(', ') + ' (no progress for ' + secs + ' s). Click "Get all ready" or a language to try again.', 20000);
    }
    /* Starts (or joins) the download of one model. Must be called inside a click / key press when the model is not on the PC yet. */
    function fetchModel(code) {
      var t = T(), s = st[code];
      if (!t || !s || s.busy || s.state === 'ready' || s.state === 'off') return Promise.resolve(false);
      s.busy = true; s.tries++; s.gen++;
      var gen = s.gen, ac = win.AbortController ? new win.AbortController() : null;
      s.ac = ac; activity(); ensureDog();
      set(code, 'down', s.pct || 0);
      var made;
      try {                                                          // called RIGHT NOW, inside the click: Edge checks the gesture at the moment of the call
        made = t.create({ sourceLanguage: src, targetLanguage: code, signal: ac ? ac.signal : undefined, monitor: function (m) {
          if (m && m.addEventListener) m.addEventListener('downloadprogress', function (e) {
            if (!e) return;
            activity();
            var p = e.total ? Math.round(100 * e.loaded / e.total) : (e.loaded <= 1 ? Math.round(100 * e.loaded) : null);
            if (p != null && st[code].state === 'down') set(code, 'down', Math.max(st[code].pct, Math.min(99, p)));
          });
        } });
      } catch (e) { made = Promise.reject(e); }
      return Promise.resolve(made).then(function (sess) {
        try { if (sess && typeof sess.destroy === 'function') sess.destroy(); } catch (e) { /* the model stays on disk; only memory is released */ }
        activity();
        if (s.gen !== gen) { set(code, 'ready', 100); return true; }              // it arrived after the watchdog had given up: good news all the same
        s.busy = false; s.ac = null; set(code, 'ready', 100); return true;
      }, function (e) {
        if (s.gen !== gen) return false;                                        // our own abort after a stall: already handled
        s.busy = false; s.ac = null; activity();
        if (e && e.name === 'NotAllowedError') set(code, 'wait', s.pct);          // Edge wants a fresh click: the next one continues
        else set(code, s.tries >= 3 ? 'fail' : 'wait', 0, (e && e.message) || '');
        return false;
      });
    }
    /* All missing models together, the chosen language first. Edge queues the downloads itself. */
    function burst() {
      if (!T()) return 0;
      var order = LANGS.map(function (l) { return l.code; }).filter(function (c) { return st[c].state === 'wait' && !st[c].busy; });
      if (preferred && order.indexOf(preferred) > 0) { order.splice(order.indexOf(preferred), 1); order.unshift(preferred); }
      var room = Math.max(0, burstSize - LANGS.filter(function (l) { return st[l.code].busy; }).length);
      order = order.slice(0, room);
      order.forEach(fetchModel);
      return order.length;
    }
    function onGesture() { if (auto && started) burst(); }
    function wireGestures() {
      if (gestureWired) return; gestureWired = true;
      doc.addEventListener('click', onGesture, true);
      doc.addEventListener('keydown', onGesture, true);
    }
    function clicked(code) {
      var s = st[code];                                              // a chip is a quick language switch; a missing model starts downloading with the same click
      if (s.state === 'fail') { s.tries = 0; s.state = 'wait'; }
      prefer(code);
      if (s.state === 'wait') fetchModel(code);
      if (opts.onPick) { try { opts.onPick(code); } catch (e) { /* the page's business */ } }
    }

    /* ---------------------------------------------------------------- the server side: one background job (RabbitMQ / Kong / in-app queue) */
    function warmServer() {
      var f = opts.fetch || win.fetch;
      if (!f || opts.server === false) return Promise.resolve(null);
      function json(r) { return r.text().then(function (t) { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } }); }
      return Promise.resolve().then(function () { return f('/api/v1/language-packs/warmup', { method: 'POST' }); }).then(function (r) {
        if (!r || !r.ok) return null;
        return json(r).then(function (j) {
          if (!j || !j.jobId) return null;
          var since = 0, polls = 0, where = j.queue === 'rabbitmq' ? 'RabbitMQ' : 'background queue';
          serverNote = 'Dictionary: getting ready (' + where + ')...';
          return new Promise(function (resolve) {
            (function poll() {
              if (++polls > 90) { resolve(null); return; }
              f('/api/v1/jobs/' + encodeURIComponent(j.jobId) + '?since=' + since).then(function (r2) { return r2.ok ? json(r2) : null; }).then(function (d) {
                if (!d) { resolve(null); return; }
                var pr = d.progress;
                if (pr) {
                  (pr.items || []).forEach(function (it) { if (st[it.lang]) server[it.lang] = { ok: !!it.ok, ocr: !!it.ocr, millis: it.millis, error: it.error || '' }; });
                  since = pr.next || since; draw();
                }
                if (d.status === 'DONE' || d.status === 'FAILED') { serverNote = ''; draw(); resolve(d); return; }
                setTimeout(poll, opts.pollMs || 700);
              }).catch(function () { resolve(null); });
            })();
          });
        });
      }).catch(function () { return null; });
    }

    /* ---------------------------------------------------------------- what the page calls */
    function prefer(code) { preferred = byCode(code) ? code : null; draw(); }
    /** The reader reports the download progress of the language it is translating to (from js/edge-translate.js' own monitor). */
    function progress(code, pct) {
      var s = st[code]; if (!s || s.state === 'ready') return;
      s.state = 'down'; s.pct = Math.max(s.pct, Math.min(99, Math.round(pct || 0)));
      draw(); narrate();
    }
    /** The reader translated with this language: its model is certainly there. */
    function markReady(code) { var s = st[code]; if (s && s.state !== 'ready' && !s.busy) set(code, 'ready', 100); }
    function keepModels() {          // ask Edge not to clear the site's stored data (the models stay on this PC between runs)
      try { var sm = win.navigator && win.navigator.storage; if (sm && typeof sm.persist === 'function') sm.persist(); } catch (e) { /* optional */ }
    }
    function init() {
      keepModels();
      auto = store('pdfvoice.packs.auto') !== '0';
      draw();
      var checks = Promise.all(LANGS.map(function (l) { return check(l.code); })).then(function () { started = true; draw(); wireGestures(); });
      var warm = session('pdfvoice.packs.warmed') && opts.always !== true ? Promise.resolve(null) : warmServer().then(function (d) { if (d) session('pdfvoice.packs.warmed', '1'); return d; });
      return Promise.all([checks, warm]);
    }
    function snapshot() {
      var out = {}; LANGS.forEach(function (l) { out[l.code] = { state: st[l.code].state, pct: st[l.code].pct, server: server[l.code] || null }; });
      return { auto: auto, preferred: preferred, ready: readyCount(), pending: pendingCount(), langs: out };
    }
    return { init: init, prefer: prefer, progress: progress, markReady: markReady, burst: burst, fetchModel: fetchModel, snapshot: snapshot, line: line, warmServer: warmServer };
  }

  var api = { create: create, line: line, LANGS: LANGS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LangPacks = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
