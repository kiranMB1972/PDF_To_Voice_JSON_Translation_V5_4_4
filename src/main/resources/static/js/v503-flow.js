/* V5.0.3 - NEW file (ES5, old Edge). Screen flow fixes reported on 25 Nov 2026. Reads the app only through window.PDFVOICE_hooks; no service is changed.
   1. "JSON preview" + "JSON text" boards are shown ONLY after "Translate JSON & speak" is pressed (or while it runs). Then they hover over the dimmed Analyze boards.
      A real Analyze tap (that is not refused because a translation is still running) or a new file hides them again.
      This file listens on the WINDOW in the capture phase, so it sees the press even when js/v501-ops.js holds the click back (it stops the event at the document).
   2. The "Analyze boards" button is gone; the hovering JSON boards sit higher (the JSON text board moves up).
   3. INSTANT TEXT: while "Reading now" waits for the chosen language ("Translating to ..." / "... is late"), the text of the next 3 pages is shown at once under the
      waiting line, clearly marked "translation is coming - not read aloud". The voice never reads it; the translation replaces it the moment it arrives. */
(function (root) {
  'use strict';
  var doc = root.document;
  function $(id) { return doc.getElementById(id); }
  function hooks() { return root.PDFVOICE_hooks || null; }
  function state() { var h = hooks(); try { return h ? h.state() : null; } catch (e) { return null; } }
  function float() { return root.PDFVOICE_jsonFloat || null; }
  function closest(el, sel) { while (el && el.nodeType === 1) { if (el.matches ? el.matches(sel) : el.msMatchesSelector && el.msMatchesSelector(sel)) return el; el = el.parentNode; } return null; }

  /* ---------- 1 + 2. JSON boards only for "Translate JSON & speak" ---------- */
  function showJson() {
    doc.body.classList.add('json-shown');
    var f = float(); if (f) { try { f.on(); } catch (e) { /* ignore */ } }
  }
  function hideJson() {
    doc.body.classList.remove('json-shown');
    var f = float(); if (f) { try { f.off(); } catch (e) { /* ignore */ } }
  }
  function onClick(e) {
    var t = e.target && e.target.nodeType === 1 ? e.target : null; if (!t) return;
    if (closest(t, '#jsonTransBtn')) { showJson(); return; }
    if (closest(t, '#analyzeBtn') && e.isTrusted !== false) {            // a person tapped Analyze (the automatic Analyze from the JSON button is not "trusted")
      root.setTimeout(function () { var s = state(); if (!(s && s.jsonBusy)) hideJson(); }, 350);   // refused (translation still running)? then the boards stay
    }
  }
  /* V5.1.0: "Analyze" is switched off while "Translate JSON & speak" runs (the other way round already worked) and is switched on again when it ends. */
  function lockAnalyze(busy) {
    var a = $('analyzeBtn'); if (!a) return;
    if (busy && !a.disabled) { a.disabled = true; a.setAttribute('data-v51-lock', '1'); a.title = 'Translate JSON & speak is running - Analyze is available when it ends'; }
    else if (!busy && a.getAttribute('data-v51-lock') === '1') { a.disabled = false; a.removeAttribute('data-v51-lock'); a.title = ''; }
  }
  function watchJson() {
    var s = state();
    lockAnalyze(!!(s && s.jsonBusy));
    if (s && s.jsonBusy && !doc.body.classList.contains('json-shown')) showJson();
  }

  /* ---------- 3. instant text of the next 3 pages while the translation is on its way ---------- */
  var MARK = 'v503-quick', QUICK_PAGES = 3, MAX_CHARS = 2400;
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'; }); }
  function waiting(read) {
    var m = read.querySelector('.muted'); if (!m) return false;
    var tx = m.textContent || '';
    return /^Translating to /.test(tx) || / translation of this page is late/.test(tx);
  }
  /* V5.2.2 - OFF by default (owner, 29 Nov 2026: "3 pages of untranslated text is boring - load THE page in concern"). "Reading now" now shows only the page being read,
     in the chosen language: from the start-up pre-translation (js/v53-prewarm.js), the online engine at once when Edge's model is cold (js/v52-quick.js), or Edge.
     The code below is kept; window.PDFVOICE_NEXT3_TEXT = true switches the old box back on. Any box left from before is removed. */
  function quickBox() {
    var read = $('readingPreview'), h = hooks();
    if (root.PDFVOICE_NEXT3_TEXT !== true) { var old = read && read.querySelector('.' + MARK); if (old && old.parentNode) old.parentNode.removeChild(old); return; }
    if (!read || !h || typeof h.docPages !== 'function') return;
    if (!waiting(read)) return;
    if (read.querySelector('.' + MARK)) return;
    if (read.querySelector('.partial-trans')) return;                    // part of the translation is already there - that is shown instead
    var d, s = state(); try { d = h.docPages(); } catch (e) { return; }
    if (!d || !d.pages || !d.pages.length) return;
    var from = s && typeof s.page === 'number' ? s.page + 1 : 1;
    var list = d.pages.filter(function (p) { return p.page >= from && p.text && String(p.text).trim(); }).slice(0, QUICK_PAGES);
    if (!list.length) list = d.pages.slice(0, QUICK_PAGES);
    var used = 0, html = '';
    list.forEach(function (p) {
      if (used >= MAX_CHARS) return;
      var t = String(p.text).trim(); if (used + t.length > MAX_CHARS) t = t.slice(0, MAX_CHARS - used) + ' ...';
      used += t.length; html += '<div class="q-page"><b>Page ' + p.page + '</b><div class="q-text">' + esc(t) + '</div></div>';
    });
    var box = doc.createElement('div'); box.className = MARK; box.setAttribute('aria-label', 'Text of the next pages - the translation is coming');
    box.innerHTML = '<div class="q-head">&#9889; Text of the next ' + list.length + ' page' + (list.length === 1 ? '' : 's') + ' (shown at once - the translation is coming, this text is NOT read aloud)</div>' + html;
    read.appendChild(box);
  }

  function init() {
    root.addEventListener('click', onClick, true);                       // window capture: before js/v501-ops.js can hold the click back
    var f = $('pdfFile'); if (f) f.addEventListener('change', hideJson, true);
    root.setInterval(watchJson, 600);
    var read = $('readingPreview');
    if (read && root.MutationObserver) new root.MutationObserver(function () { quickBox(); }).observe(read, { childList: true });
    root.setInterval(quickBox, 1000);                                    // a cheap fallback (old Edge, or a render that only changed text)
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  root.V503Flow = { showJson: showJson, hideJson: hideJson, quickBox: quickBox };
})(window);
