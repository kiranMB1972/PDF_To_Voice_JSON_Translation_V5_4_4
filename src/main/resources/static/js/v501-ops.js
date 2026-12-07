/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
/* V501Ops (V5.0.1) - NEW file. Additions only: nothing in app.js is replaced, every existing button keeps its own click handler.
   1. "Translate JSON & speak" / "Translate all pages in background" WORK STRAIGHT AFTER A FILE IS CHOSEN. Before, pressing them without pressing Analyze first ended in
      "Nothing to translate yet - You pressed ... before choosing a file" although a file WAS chosen. Now the chosen file is analyzed first (the normal Analyze, same code),
      and the pressed button continues by itself as soon as the first pages are ready. Same when a NEW file was chosen after the last Analyze.
   2. ONE AT A TIME: while Analyze is reading a file, the three JSON buttons are locked (a press is remembered and runs right after); while a JSON translation or the
      background translation runs, Analyze is locked. Pressing Analyze twice within 6 s stops the translation and analyzes (the only way out, so nobody is stuck).
   3. The "JSON text - <chosen language>" board: only the chosen language's text of the pages translated so far, the page being read in gold.
   4. Choosing a language starts the reader (Play) in that language at once; Play glows gold while the voice reads; Stop flickers and vibrates.
   5. Gold spray: the JSON buttons fill with gold left to right (like the buttons beside Analyze) and a gold burst sprays out of the button that was pressed.
   6. "Messages" button in the top line beside Screen / Check voices / Games (the floating chip is no longer needed).
   ES5 for old Edge. Reads app.js state only through window.PDFVOICE_hooks. */
(function (root) {
  'use strict';
  var doc = root.document, internal = false, queued = null, waitTimer = null, analyzeArmedUntil = 0, lastSig = '', toastT = null;
  var JSON_BTNS = ['jsonTransBtn', 'pretransBtn', 'jsonOrigBtn'], RUN_BTNS = ['jsonTransBtn', 'pretransBtn'];
  function $(id) { return doc.getElementById(id); }
  function hooks() { return root.PDFVOICE_hooks || null; }
  function state() { var h = hooks(); try { return h ? h.state() : null; } catch (e) { return null; } }
  function analyzing() { var b = $('analyzeBtn'); return !!(b && b.classList.contains('busy')) || !!waitTimer; }
  /* V5.2.6: a button that is hidden (retired "Translate all pages in background") can never mean "a translation is running" - second guard beside app.js bgRunning().
     OLD: function translating() { var s = state(); return !!(s && (s.jsonBusy || s.bgBusy)); } */
  function shown(id) { var b = $(id); return !!(b && !b.hidden && (b.className || '').indexOf('wn-retired') < 0 && root.getComputedStyle(b).display !== 'none'); }
  function translating() { var s = state(); return !!(s && ((s.jsonBusy && shown('jsonTransBtn')) || (s.bgBusy && shown('pretransBtn')))); }
  function label(id) { var b = $(id); return b ? (b.getAttribute('data-label') || b.textContent || '').replace(/\s+/g, ' ').trim() : id; }

  /* a short message: the message window (when it is there) + a small gold toast beside the buttons */
  function say(text, kind) {
    try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('buttons', text, kind || 'info'); } catch (e) { /* optional */ }
    var t = $('opToast');
    if (!t) { t = doc.createElement('div'); t.id = 'opToast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); doc.body.appendChild(t); }
    t.textContent = text; t.className = 'on ' + (kind || 'info');
    if (toastT) root.clearTimeout(toastT);
    toastT = root.setTimeout(function () { t.className = ''; }, 6000);
  }

  function press(id) { var b = $(id); if (!b) return; internal = true; try { b.click(); } finally { internal = false; } }
  /* the two translation buttons first start the Camel JSON services job (js/camel-feed.js - pages already translated come back at once), then their own handler runs */
  function go(id) {
    if (RUN_BTNS.indexOf(id) >= 0 && root.CamelFeed && root.CamelFeed.available()) { root.CamelFeed.run(id).then(function () { press(id); }, function () { press(id); }); return; }
    press(id);
  }

  /* after Analyze: wait until the first readable pages are on screen, then run the remembered button */
  function runQueuedWhenReady() {
    if (waitTimer) return;
    var t0 = Date.now();
    waitTimer = root.setInterval(function () {
      var s = state(), b = $('analyzeBtn'), busy = b && b.classList.contains('busy');
      if (!queued) { stopWait(); return; }
      if (s && s.hasDoc && s.readable > 0 && (!s.fileChosen || s.sameFile)) { var id = queued; queued = null; stopWait(); sync(); go(id); return; }
      if (!busy && s && s.hasDoc && s.readable === 0 && !s.partial) { queued = null; stopWait(); say('The file has no readable text, so there is nothing to translate.', 'warn'); return; }
      if (!busy && Date.now() - t0 > 4000 && !(s && s.hasDoc)) { queued = null; stopWait(); return; }          // Analyze ended with an error (the error card says why)
      if (Date.now() - t0 > 180000) { queued = null; stopWait(); say('The file is still being read - press the button again in a moment.', 'warn'); }
    }, 250);
  }
  function stopWait() { if (waitTimer) root.clearInterval(waitTimer); waitTimer = null; sync(); }

  function onCapture(e) {
    if (internal) return;
    var t = e.target && e.target.closest ? e.target.closest('button') : null; if (!t) return;
    var id = t.id, s = state();
    if (id === 'analyzeBtn') {
      if (translating()) {
        if (Date.now() < analyzeArmedUntil) { analyzeArmedUntil = 0; var h = hooks(); if (h) h.cancelTranslations(); say('The translation was stopped - Analyze reads the file now.', 'info'); root.setTimeout(sync, 0); return; }
        e.stopImmediatePropagation(); e.preventDefault(); analyzeArmedUntil = Date.now() + 6000;
        say('"' + (s && s.bgBusy ? label('pretransBtn') : label('jsonTransBtn')) + '" is still working - only one can run at a time. Press Analyze again within 6 seconds to stop the translation and analyze.', 'warn');
      }
      return;
    }
    if (JSON_BTNS.indexOf(id) < 0) return;
    if (analyzing()) {                                                   // Analyze is reading: remember the press, it runs as soon as the first pages are ready
      e.stopImmediatePropagation(); e.preventDefault();
      if (id !== 'jsonOrigBtn') { queued = id; runQueuedWhenReady(); say('Analyze is reading the file - "' + label(id) + '" starts by itself as soon as the first pages are ready.', 'info'); }
      else say('Analyze is reading the file - the JSON is shown when it is done.', 'info');
      return;
    }
    if (RUN_BTNS.indexOf(id) >= 0 && s && s.fileChosen && (!s.hasDoc || !s.sameFile)) {      // a file is chosen but not analyzed yet (or a new one): analyze it first
      e.stopImmediatePropagation(); e.preventDefault();
      queued = id; say('Reading the chosen file first - "' + label(id) + '" continues by itself.', 'info');
      press('analyzeBtn'); runQueuedWhenReady();
      return;
    }
    if (RUN_BTNS.indexOf(id) >= 0 && s && s.hasDoc && s.readable > 0 && !t.disabled && root.CamelFeed && root.CamelFeed.available()) {   // ready: Camel job first, then the button's own handler
      e.stopImmediatePropagation(); e.preventDefault();
      go(id);
    }
  }

  /* the locks, drawn on the buttons (a class, not "disabled": app.js owns "disabled" for its own running state) */
  function sync() {
    var a = analyzing(), tr = translating(), ab = $('analyzeBtn');
    JSON_BTNS.forEach(function (id) { var b = $(id); if (b) { b.classList.toggle('op-locked', a); if (a) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); } });
    if (ab) { ab.classList.toggle('op-locked', tr && !a); ab.title = tr && !a ? 'A translation is running - press twice to stop it and analyze' : (ab.title === 'A translation is running - press twice to stop it and analyze' ? '' : ab.title); }
    var q = queued && $(queued); JSON_BTNS.forEach(function (id) { var b = $(id); if (b) b.classList.toggle('op-queued', !!q && b === q); });
  }

  /* ---------- 3. JSON text - chosen language board ---------- */
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'; }); }
  function langBoard() {
    var box = $('jsonLangPanel'), tag = $('jsonLangTag'), h = hooks(); if (!box || !h) return;
    var s = state(), pages = [], name = '';
    try { pages = h.translatedPages(); name = s ? h.languageName(s.target) : ''; } catch (e) { return; }
    var ok = pages.filter(function (p) { return p.ok; }), waiting = pages.filter(function (p) { return !p.ok && !p.same && !p.failed; }).length, failed = pages.filter(function (p) { return p.failed; }).length;
    var sig = (s && s.target) + '|' + (s && s.page) + '|' + ok.map(function (p) { return p.page + ':' + p.text.length; }).join(',') + '|' + waiting + '|' + failed + '|' + (s && s.hasDoc);
    if (sig === lastSig) return; lastSig = sig;
    if (tag) tag.textContent = s && s.target !== 'orig' && name ? '- ' + name : '';
    if (!s || !s.hasDoc) { box.innerHTML = '<p class="jl-note">Choose a file and press Analyze (or "Translate JSON &amp; speak").</p>'; return; }
    if (s.target === 'orig') { box.innerHTML = '<p class="jl-note">Choose a language under "Read / translate to" - only that language\'s text is shown here.</p>'; return; }
    var html = ok.map(function (p) { return '<div class="jl-page' + (p.current ? ' now' : '') + '" data-page="' + p.page + '"><b>Page ' + p.page + '</b><div class="jl-text">' + esc(p.text) + '</div></div>'; }).join('');
    if (!ok.length && pages.some(function (p) { return p.same; })) html = '<p class="jl-note">This file is already in ' + esc(name) + '.</p>';
    if (waiting) html += '<p class="jl-note">⏳ ' + waiting + ' more page' + (waiting === 1 ? ' is' : 's are') + ' being translated into ' + esc(name) + '...</p>';
    if (failed) html += '<p class="jl-note jl-bad">' + failed + ' page' + (failed === 1 ? '' : 's') + ' could not be translated yet - tried again when the reader gets there.</p>';
    box.innerHTML = html || '<p class="jl-note">Waiting for the first translated page...</p>';
    var now = box.querySelector('.jl-page.now');
    if (now && s.playing && typeof box.scrollTo === 'function') box.scrollTo({ top: Math.max(0, now.offsetTop - box.offsetTop - 8), behavior: 'smooth' });
  }

  /* ---------- 4. language pick -> Play; gold glare while playing; Stop flicker ---------- */
  function autoPlay(e) {
    if (e && e.isTrusted === false) return;                              // only a person's choice starts the voice, never a list rebuilt by the code
    root.setTimeout(function () {
      var s = state(); if (!s || !s.hasDoc || s.target === 'orig' || s.playing || s.jsonBusy || analyzing()) return;
      var p = $('playBtn'); if (p && /^(Play|Resume)$/.test((p.textContent || '').trim())) p.click();
    }, 900);
  }
  function glare() {
    var s = state(), p = $('playBtn'); if (!p) return;
    p.classList.toggle('gold-glare', !!(s && s.playing) && (p.textContent || '').trim() === 'Pause');
  }
  function stopFlash() {
    var b = $('stopBtn'); if (!b) return;
    b.classList.remove('stop-flash'); void b.offsetWidth; b.classList.add('stop-flash');
    root.setTimeout(function () { b.classList.remove('stop-flash'); }, 950);
    try { if (root.navigator && root.navigator.vibrate) root.navigator.vibrate([45, 35, 45]); } catch (e) { /* not on a PC */ }
  }

  /* ---------- 5. gold spray ---------- */
  function spray(b) {
    var row = $('jsonActions'); if (row && row.className.indexOf('seq-run') < 0) row.className += ' seq-run';
    if (!b) return;
    b.classList.remove('gold-spray'); void b.offsetWidth; b.classList.add('gold-spray');
    root.setTimeout(function () { b.classList.remove('gold-spray'); }, 1300);
  }

  /* ---------- 6. Messages button in the top line ---------- */
  function messagesButton() {
    var box = doc.querySelector('.gamesbox'); if (!box || $('msgTopBtn')) return;
    var b = doc.createElement('button'); b.type = 'button'; b.id = 'msgTopBtn'; b.className = 'vd-top'; b.textContent = '💬 Messages'; b.title = 'Open / fold the message window';
    var games = $('gamesSel'); if (games && games.parentNode === box) box.insertBefore(b, games.nextSibling); else box.appendChild(b);
    b.onclick = function () {
      var win = $('msgWin'), chip = $('msgChip');
      if (!win) return;
      if (win.hidden) { if (chip) chip.click(); else win.hidden = false; }
      else { var fold = win.querySelector('.mw-bar .mw-btn'); if (fold) fold.click(); else win.hidden = true; }
      mirror();
    };
    doc.body.classList.add('msg-in-bar');
    function mirror() { var chip = $('msgChip'), win = $('msgWin'); b.classList.toggle('unread', !!(chip && /unread/.test(chip.className))); b.classList.toggle('on', !!(win && !win.hidden)); }
    root.setInterval(mirror, 700);
  }

  function init() {
    doc.addEventListener('click', onCapture, true);
    doc.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b) return;
      if (JSON_BTNS.indexOf(b.id) >= 0) spray(b);
      if (b.id === 'stopBtn') stopFlash();
    }, false);
    var sel = $('targetSel'); if (sel) sel.addEventListener('change', autoPlay);
    /* V5.4.1 (owner, 4 Dec 2026): the "Messages" button is removed from the top line - the message panel now flashes by itself for 8 seconds when
       something is done on the main screen (js/msg-window.js). Old line:
    messagesButton(); */
    root.setInterval(function () { sync(); glare(); langBoard(); }, 400);
    sync(); langBoard();
  }
  var api = { init: init, sync: sync, langBoard: langBoard, _queued: function () { return queued; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.V501Ops = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : this);
