/* V5.4.4: the wake-up check now asks the AWAKE GUARD (js/v544-awake.js) - patient, one message only, server + Camel woken. Keep-awake lock from the start is also there.
   V5.3.1 - IDLE GUARD ("zombie 8089" after hours of non-use; own file, nothing existing is changed).
   What happened: the page was left open in Edge for hours. Edge's "sleeping tabs" / memory saver froze, and sometimes DISCARDED and silently reloaded, the tab; Windows sleep or a
   dropped network cut the sockets to the server; the browser's speech engine was left half-alive. On return the page looked alive but had no PDF in it ("Nothing to read yet"),
   Analyze talked to a dead connection, and the voice queue was stuck. Four small guards, none of them running while the user is working:
   1. KEEP-AWAKE: once a PDF is analysed the page holds a Web Lock (navigator.locks) - Chromium/Edge does not freeze or discard a tab that holds one. No timer, no CPU.
   2. WAKE-UP CHECK: when the tab becomes visible again after more than 60 s hidden: clear a stuck speech queue (when nothing is playing), release an Analyze button stuck on
      "Reading...", and ask the server "are you there?" (/api/v1/darcl/status, 4 s limit). Dead? A card says so and the page re-checks every 5 s until the server is back.
   3. DISCARD NOTICE: if Edge did reload the tab (document.wasDiscarded, or a "had a PDF" mark in sessionStorage), ONE clear card says "Edge put this page to sleep - choose the
      PDF again and press Analyze" instead of a cryptic "Nothing to read yet".
   4. Nothing here changes Analyze / Play / Translate JSON; ES5 for old Edge, every call wrapped in try/catch. */
(function (root) {
  'use strict';
  var doc = root.document, hiddenAt = 0, lockOn = false, probe = null, down = false, MARK = 'wn.hadDoc';
  function $(id) { return doc.getElementById(id); }
  function st() { var h = root.PDFVOICE_hooks; try { return h && h.state ? h.state() : null; } catch (e) { return null; } }
  /* V5.4.4: ONE card, not two. WNFlash already puts it into the top-right Messages panel ("NOTICE"); the second post made the same text appear again as
     "IDLE GUARD" (owner's screenshot, 7 Dec 2026). OLD V5.3.1 lines, kept for reference:
    try { if (root.WNFlash && root.WNFlash.show) root.WNFlash.show({ kind: kind, title: title, text: text, ms: ms }); } catch (e) { }
    try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('Idle guard', title + ' - ' + text, kind === 'err' ? 'warn' : kind); } catch (e2) { } */
  function card(kind, title, text, ms) {
    try { if (root.WNFlash && root.WNFlash.show) { root.WNFlash.show({ kind: kind, title: title, text: text, ms: ms }); return; } } catch (e) { /* optional */ }
    try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('Idle guard', title + ' - ' + text, kind === 'err' ? 'warn' : kind); } catch (e2) { /* optional */ }
  }
  function ss(k, v) { try { if (v === null) root.sessionStorage.removeItem(k); else if (v === undefined) return root.sessionStorage.getItem(k); else root.sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }

  /* 1. keep-awake: a Web Lock that is never released while the page lives */
  function hold() {
    if (lockOn || !root.navigator || !root.navigator.locks || !root.navigator.locks.request) return;
    lockOn = true;
    try { root.navigator.locks.request('wn-keep-awake', function () { return new Promise(function () { /* held until the page closes */ }); })['catch'](function () { lockOn = false; }); } catch (e) { lockOn = false; }
  }
  function watchDoc() {                                  // 1 s until the first PDF is in, then never again
    var n = 0, t = root.setInterval(function () {
      var s = st(); n++;
      if (s && s.hasDoc && s.readable > 0) { hold(); ss(MARK, '1'); root.clearInterval(t); }
      else if (n > 1800) root.clearInterval(t);
    }, 1000);
  }

  /* 2. wake-up check */
  function ping(then) {
    /* V5.4.4: ONE 4-second try was the whole judgement - a healthy server that Windows had paged out needs longer after a long rest, so it was
       reported "lost". The page's AWAKE GUARD (js/v544-awake.js) now answers: patient tries for about a minute, its own calm messages, and the
       server is woken (and the Camel services poked) on the way. The old 4-second check below stays only for a page without it. */
    if (root.WNAwake && root.WNAwake.ready) { try { root.WNAwake.ready(function (ok) { then(ok, true); }); return; } catch (eA) { /* fall back */ } }
    if (!root.fetch) { then(true); return; }
    var done = false, to = root.setTimeout(function () { if (!done) { done = true; then(false); } }, 4000);
    try { root.fetch('/api/v1/darcl/status', { cache: 'no-store' }).then(function (r) { if (!done) { done = true; root.clearTimeout(to); then(!!r); } }, function () { if (!done) { done = true; root.clearTimeout(to); then(false); } }); }
    catch (e) { if (!done) { done = true; root.clearTimeout(to); then(false); } }
  }
  function recheck() {
    if (probe) return;
    probe = root.setInterval(function () { ping(function (ok) { if (ok && down) { down = false; root.clearInterval(probe); probe = null; card('ok', 'Server is back', 'The connection works again - press Analyze or Play.', 7000); } }); }, 5000);
  }
  function wake() {
    var s = st(), a = $('analyzeBtn');
    try { if (root.speechSynthesis && !(s && s.playing)) root.speechSynthesis.cancel(); } catch (e) { /* none */ }             // a half-alive speech queue
    try { if (root.speechSynthesis && root.speechSynthesis.paused && !(s && s.playing)) root.speechSynthesis.resume(); } catch (e2) { /* none */ }
    ping(function (ok, byAwake) {
      if (ok) {
        if (down) { down = false; }
        if (a && a.classList.contains('busy') && !(s && s.hasDoc === false && false)) {           // stuck on "Reading..." from before the sleep: free the button
          a.classList.remove('busy'); a.disabled = false; a.textContent = 'Analyze'; a.title = '';
          /* V5.4.4: freed silently - the idle state is never shown to the user. OLD: card('warn', 'Analyze was waiting from before the sleep', 'It is free again - press Analyze to read the file.', 7000); */
        }
        return;
      }
      if (byAwake) return;                                                                        // V5.4.4: the awake guard has already said it calmly (once) and keeps checking
      down = true;
      card('err', 'The server does not answer', 'The page was asleep and the connection to this application was lost. If the black window of the application is closed, start it again; otherwise wait a moment - the page checks by itself.');
      recheck();
    });
  }
  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 60000) { hiddenAt = 0; wake(); }
  });
  try { root.addEventListener('pageshow', function (e) { if (e && e.persisted) wake(); }); } catch (e3) { /* old */ }
  try { doc.addEventListener('resume', wake); } catch (e4) { /* old */ }                 // the browser's "unfrozen" event

  /* 3. the tab was discarded / reloaded while a PDF was open */
  function discarded() {
    var was = false; try { was = !!doc.wasDiscarded; } catch (e) { /* old */ }
    if (was || ss(MARK) === '1') {
      ss(MARK, null);
      /* V5.4.4: neutral words - never "sleep" / "rest". OLD: card('warn', 'This page was put to sleep by Edge', 'Edge refreshed the page after a long rest, so the PDF was cleared. Choose the PDF again and press Analyze.', 12000); */
      root.setTimeout(function () { card('info', 'Fresh start', 'Choose the PDF again and press Analyze.', 8000); }, 1500);
    }
  }
  function init() { watchDoc(); discarded(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
