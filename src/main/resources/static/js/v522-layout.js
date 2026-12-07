/* V5.2.2 layout round (30 Nov 2026) - NEW file (ES5, old Edge). Reads the page only; no service and no existing script is changed by it.
   1. HOURGLASS INSIDE "READING NOW": the waiting card (built by js/v52-light.js) is moved into the "Reading now" board, so that board is never an empty, confusing frame.
   2. SANSKRIT TEXT PREVIEW: while the Sanskrit page is still being translated, the wording of the page itself is shown (greyed, marked "not read aloud") under the hourglass.
      It is replaced by the translation the moment it arrives. Only the languages in PREVIEW_LANGS; the voice never reads it. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var PREVIEW_LANGS = ['sa'], MAX_CHARS = 1400, MARK = 'wn-orig-preview';
  function $(id) { return doc.getElementById(id); }
  function hooks() { return root.PDFVOICE_hooks || null; }

  /* ---- 1. hourglass into the Reading-now board ---- */
  function dock() {
    var read = $('readingPreview'), card = doc.querySelector('.wn-hourglass');
    if (!read || !card) return;
    var board = read.parentNode;
    if (!board) return;
    if (card.parentNode !== board) { board.appendChild(card); }
    if (card.className.indexOf('in-panel') < 0) card.className += ' in-panel';        // v52-light.js rewrites the class on every show/hide: it is added again below
    if (board.className.indexOf('wn-has-hg') < 0) board.className += ' wn-has-hg';
  }

  /* ---- 2. Sanskrit preview ---- */
  function waiting() { return doc.body.classList.contains('wn-quiet-wait'); }
  function preview() {
    var read = $('readingPreview'); if (!read) return;
    var h = hooks(), s = null, mine = read.querySelector('.' + MARK);
    try { s = h && h.state ? h.state() : null; } catch (e) { s = null; }
    var want = !!(s && s.hasDoc && PREVIEW_LANGS.indexOf(s.target) >= 0 && waiting());
    if (!want) { if (mine && mine.parentNode) mine.parentNode.removeChild(mine); return; }
    if (mine) return;
    var d = null; try { d = h && h.docPages ? h.docPages() : null; } catch (e2) { d = null; }
    if (!d || !d.pages) return;
    var pg = null, no = (typeof s.page === 'number' ? s.page : 0) + 1;
    d.pages.forEach(function (p) { if (p.page === no) pg = p; });
    var txt = pg && pg.text ? String(pg.text).replace(/\s+$/, '') : '';
    if (!txt) return;
    if (txt.length > MAX_CHARS) txt = txt.slice(0, MAX_CHARS) + ' ...';
    var box = doc.createElement('div'); box.className = MARK; box.setAttribute('aria-label', 'Text of this page - the Sanskrit translation is coming');
    var head = doc.createElement('div'); head.className = 'wn-op-head'; head.textContent = 'Page ' + no + ' - the Sanskrit translation is coming; this is the page text, NOT read aloud';
    var body = doc.createElement('div'); body.className = 'wn-op-text'; body.textContent = txt;
    box.appendChild(head); box.appendChild(body); read.appendChild(box);
  }

  /* ---- 3. the REAL reason, in plain sight ----
     While a page waits, css/v52.css hides the grey waiting text of "Reading now" (the hourglass card replaces it). When that text says the translation FAILED ("... is late (<reason>)"),
     the reason was hidden too - nobody could see why Sanskrit never arrived. It is now shown as one small line inside the board (and kept in the Messages window). */
  var lastWhy = '';
  function why() {
    var read = $('readingPreview'); if (!read) return;
    var m = read.querySelector('.muted'), tx = m ? String(m.textContent || '') : '', box = read.querySelector('.wn-why');
    var r = /translation of this page is late \((.*)\)\. It is tried again/.exec(tx);
    if (!r) { if (box && box.parentNode) box.parentNode.removeChild(box); lastWhy = ''; return; }
    var reason = r[1];
    if (!box) { box = doc.createElement('div'); box.className = 'wn-why'; read.appendChild(box); }
    if (box.textContent !== 'Why it is late: ' + reason) box.textContent = 'Why it is late: ' + reason;
    if (reason !== lastWhy) { lastWhy = reason; try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('Translation', 'This page is late: ' + reason, 'warn'); } catch (e) { /* optional */ } }
  }

  /* ---- 3. Sanskrit chip: a plain language switch beside the other chips (no model to download - the language hub translates it) ---- */
  /* Sanskrit, Tulu and Konkani: plain language switches beside the other chips (no model to download - the language hub translates them) */
  var HUB_CHIPS = [
    { code: 'sa',  name: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924\u092E\u094D', en: 'Sanskrit' },
    { code: 'tcy', name: '\u0CA4\u0CC1\u0CB3\u0CC1', en: 'Tulu' },
    { code: 'kok', name: '\u0C95\u0CCA\u0C82\u0C95\u0CA3\u0CBF', en: 'Konkani' }
  ];
  function chip() {
    var row = doc.querySelector('#langPacks .lp-row'), sel = $('targetSel');
    if (!row || !sel) return;
    HUB_CHIPS.forEach(function (h) {
      if (row.querySelector('.wn-chip-' + h.code)) return;
      var has = false, i; for (i = 0; i < sel.options.length; i++) if (sel.options[i].value === h.code) has = true;
      if (!has) return;
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'lp-chip lp-ready wn-chip-hub wn-chip-' + h.code; b.setAttribute('lang', h.code); b.setAttribute('data-code', h.code);
      b.title = h.en + ' - translated by the language service (Edge has no ' + h.en + ' model). Click to read in ' + h.en;
      var nm = doc.createElement('span'); nm.className = 'lp-name'; nm.textContent = h.name; b.appendChild(nm);
      b.addEventListener('click', function () {
        sel.value = h.code;
        var ev; try { ev = new root.Event('change', { bubbles: true }); } catch (e) { ev = doc.createEvent('Event'); ev.initEvent('change', true, true); }
        sel.dispatchEvent(ev);
      });
      row.appendChild(b);
    });
  }

  function tick() { try { dock(); preview(); why(); chip(); } catch (e) { /* a bonus only */ } }
  function start() {
    root.setInterval(function () { try { chip(); } catch (e) { /* a bonus only */ } }, 1500);            // the chip row is built later by lang-packs.js
    if (root.MutationObserver) {
      new root.MutationObserver(function () { root.setTimeout(tick, 0); }).observe(doc.body, { childList: true });                       // the card is added to <body> by v52-light.js
      new root.MutationObserver(function () { root.setTimeout(tick, 0); }).observe(doc.body, { attributes: true, attributeFilter: ['class'] });   // wn-quiet-wait on / off
      var read = $('readingPreview'); if (read) new root.MutationObserver(function () { if (!read.querySelector('.' + MARK)) root.setTimeout(tick, 0); }).observe(read, { childList: true });
      var card = null;
      root.setInterval(function () { var c = doc.querySelector('.wn-hourglass'); if (c && c !== card) { card = c; new root.MutationObserver(function () { root.setTimeout(dock, 0); }).observe(c, { attributes: true, attributeFilter: ['class'] }); dock(); } }, 1500);
    } else root.setInterval(tick, 1000);
    tick();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
  root.V522Layout = { dock: dock, preview: preview };
})(window);
