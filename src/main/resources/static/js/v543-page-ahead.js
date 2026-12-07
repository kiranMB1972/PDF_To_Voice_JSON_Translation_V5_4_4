/* V5.4.3 - NEW file (ES5, old Edge). PAGE-AHEAD - "the text is on screen, so speak it NOW".
   Problem (owner's screenshots, 6 Dec 2026, KTBS LKG Kannada book): the Original text of page 22 / 28 / 29 was already on screen, but "Reading now" sat on
   "Loading page N in Hindi..." for 1-6 s on every page - the translation of a page only STARTED when the child reached it, and Edge translates one page at a time
   (Kannada -> Hindi even goes through English: two models).
   Now (server microservice /api/v1/page-ahead, Java CompletableFuture + virtual threads, 4 pages in parallel):
     1. The moment page N is shown, the server is asked for page N AND, in the same breath, pages N+1, N+2, N+3 and N-1 start in parallel ("warm").
     2. Pressing Next / Prev / a page number then JOINS a translation that is already finished or running - it speaks at once.
     3. Edge is NOT started for a page the online answer brings within FIRST_MS; when the online answer is slower, Edge starts too and the first good answer wins
        (the other is cancelled - Edge stops for that page only).
     4. OFFLINE / language hub down / rate-limited: the server answers "OFFLINE" in 0 ms, this file remembers it for a while, and every page goes straight to
        Edge exactly as before (no extra waiting at all).
   Only in the Mode "Translate - Microsoft Edge" and "Auto" (Ollama / Orate / Teach / paid cloud modes are left exactly as they are).
   Switch off: window.PDFVOICE_PAGE_AHEAD = false (or page-ahead.enabled=false on the server). app.js calls it from ensureTranslation (one marked block). */
(function (root) {
  'use strict';
  var FIRST_MS = root.PDFVOICE_AHEAD_FIRST_MS || 2500;          // how long the online answer gets before Edge also starts
  var WAIT_MS = 9000;                                             // the server holds the answer at most this long (the page keeps going after)
  var AWAY_MS = 20000;                                            // after an OFFLINE answer: do not even ask for 20 s
  var away = 0, lastWarm = '', st = { asked: 0, won: 0, edgeWon: 0, offline: 0, ceilings: 0 };

  function now() { return Date.now(); }
  function link(signal) {
    var ac = typeof AbortController !== 'undefined' ? new AbortController() : { signal: { aborted: false, addEventListener: function () { } }, abort: function () { this.signal.aborted = true; } };
    if (signal) { if (signal.aborted) ac.abort(); else if (signal.addEventListener) signal.addEventListener('abort', function () { try { ac.abort(); } catch (e) { /* ignore */ } }); }
    return ac;
  }
  function usable(mode, src, tgt) {
    return root.PDFVOICE_PAGE_AHEAD !== false && !!root.fetch && now() >= away && (mode === 'translate' || mode === 'auto') && !!tgt && tgt !== 'orig' && src !== tgt;
  }
  function post(path, body, ms) {
    var ac = link(null), t = setTimeout(function () { try { ac.abort(); } catch (e) { /* ignore */ } }, ms);
    return root.fetch('/api/v1/page-ahead/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal })
      .then(function (r) { clearTimeout(t); return r.ok ? r.json() : null; }, function () { clearTimeout(t); return null; });
  }
  /** One page -> Promise<result in app.js shape | null>. null = not translated here (Edge does it). */
  function page(text, src, tgt) {
    st.asked++;
    return post('page', { text: text, source: src, target: tgt, waitMs: WAIT_MS }, WAIT_MS + 3000).then(function (j) {
      if (j && j.ok && j.translation) return { ok: true, text: j.translation, same: false, engine: j.engine || 'ahead', warnings: [], ahead: true };
      if (!j || j.code === 'OFFLINE') { away = now() + AWAY_MS; st.offline++; }
      return null;
    });
  }
  /** The window around the page on screen starts in parallel on the server (answers at once). */
  function warm(texts, src, tgt, tag) {
    if (!texts.length || tag === lastWarm) return;
    lastWarm = tag;
    post('warm', { source: src, target: tgt, texts: texts }, 4000);
  }
  /** The online answer if it is good AND comes within ms, else null (it keeps running; either() can still take it). */
  function first(p, ms) {
    return new Promise(function (resolve) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, ms);
      p.then(function (r) { if (done) return; done = true; clearTimeout(t); resolve(r && r.ok ? r : null); });
    });
  }
  /** Edge (flow job) and the online answer: the first GOOD one wins; when the online one wins, cancel() stops Edge for this page. */
  function either(edgeP, aheadP, cancel) {
    return new Promise(function (resolve) {
      var settled = false, edgeR, edgeIn = false, aheadIn = false;
      function end(r) { if (!settled) { settled = true; resolve(r); } }
      edgeP.then(function (r) {
        edgeIn = true; edgeR = r;
        if (r && r.ok) { st.edgeWon++; end(r); }
        else if (aheadIn || (r && r.superseded)) end(r);              // the online answer already failed, or the language / book changed: as before
      }, function (e) { edgeIn = true; edgeR = { ok: false, code: 'TRANSLATION_FAILED', message: (e && e.message) || 'The translation failed.' }; if (aheadIn) end(edgeR); });
      aheadP.then(function (r) {
        aheadIn = true;
        if (r && r.ok && !settled) { st.won++; try { cancel(); } catch (e) { /* ignore */ } end(r); }
        else if (edgeIn) end(edgeR);
      });
    });
  }

  /* V5.4.3 round 2 (owner's screenshot 22:19: "Loading page 29 in Hindi... 56 min 42 s", no voice): an Edge page that hangs held Edge's ONE lane, so every later
     page queued behind it for ever. Now no page may wait longer than its ceiling in the Edge / Auto modes: the hung page is cancelled (that frees the lane - the model
     itself keeps loading in Edge and is joined by the next try) and answers EDGE_SLOW, which the player already retries by itself. */
  var CEIL_NOW = root.PDFVOICE_CEIL_NOW_MS || 20000, CEIL_NEXT = root.PDFVOICE_CEIL_NEXT_MS || 45000;
  function edgeMode(mode) { return mode === 'translate' || mode === 'auto'; }
  function ceiling(p, ms, cancel) {
    return new Promise(function (resolve) {
      var done = false, t = setTimeout(function () {
        if (done) return; done = true; st.ceilings++;
        try { cancel(); } catch (e) { /* ignore */ }
        resolve({ ok: false, code: 'EDGE_SLOW', message: 'Edge gave no answer for ' + Math.round(ms / 1000) + ' seconds', hint: 'The page is tried again by itself; Edge keeps loading the language in the background.' });
      }, ms);
      p.then(function (r) { if (done) return; done = true; clearTimeout(t); resolve(r); }, function (e) { if (done) return; done = true; clearTimeout(t); resolve({ ok: false, code: 'TRANSLATION_FAILED', message: (e && e.message) || 'The translation failed.' }); });
    });
  }

  root.PDFVOICE_ahead = { usable: usable, edgeMode: edgeMode, ceiling: ceiling, CEIL_NOW: CEIL_NOW, CEIL_NEXT: CEIL_NEXT, page: page, warm: warm, first: first, either: either, link: link, FIRST_MS: FIRST_MS,
                          stats: function () { return { asked: st.asked, onlineWon: st.won, edgeWon: st.edgeWon, offline: st.offline, ceilings: st.ceilings, away: now() < away }; },
                          _reset: function () { away = 0; lastWarm = ''; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PDFVOICE_ahead;
})(typeof window !== 'undefined' ? window : this);
