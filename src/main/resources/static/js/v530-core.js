/* V5.3.0 - NEW file (ES5, old Edge). Small additions that READ the app through PDFVOICE_hooks and its own buttons - app.js logic is not changed.
   A. AUTO ANALYZE: choosing a file presses "Analyze" by itself. When the file has readable text, the "Read / translate to" list opens by itself
      and waits; the person's pick starts the existing reading in that language (the same way a language pick always did). No readable text = the list stays shut.
   B. HD FLARE: a click on a language chip sweeps a gold flare over it, the chip shivers, and a little "HD" leaks out of it and fades (only when that language has an HD voice here).
   C. "Translate JSON & speak" HIGHLIGHT: the sentence being read is marked in the "JSON text" board, exactly like Analyze marks it in "Reading now".
   D. CONFETTI: an information / warning card that closes BY ITSELF (5-second rule) ends with a small gold confetti + sparkle burst. Errors and hand-closed cards: none.
   E. SWISH: louder, fuller swish when the School Login door / Studio slab open and close, and when the language is switched while the voice is reading (replaces js/v525-swish.js).
   Cost: nothing runs between events except a 400 ms check while "Translate JSON & speak" is reading. */
(function (root) {
  'use strict';
  var doc = root.document;
  function $(id) { return doc.getElementById(id); }
  function hooks() { return root.PDFVOICE_hooks || null; }
  function state() { var h = hooks(); try { return h ? h.state() : null; } catch (e) { return null; } }
  function lite() { return (doc.documentElement.className || '').indexOf('wn-lite') >= 0; }
  var lastUser = 0;   // time of the last real click / key - tells "closed by hand" from "closed by itself"

  /* ================= D. confetti ================= */
  var COLORS = ['#ffd700', '#ffe97a', '#ff6bd6', '#6bf0ff', '#7dffb0', '#ff9f43', '#b98cff'];
  /* V5.3.1: the burst can now START ACROSS THE WHOLE PANEL (opts.rect - the panel "explodes" into pieces, not a puff from one point) and can be made of LETTERS
     (opts.letters - "E-X-C-E-P-T-I-O-N", one letter per slip) for exceptions. V5.3.0 had confetti(x, y, n) with colour slips from the centre only. */
  var EXC_LETTERS = 'EXCEPTION'.split(''), EXC_COLORS = ['#ff4d4d', '#ff9f43', '#ffd166', '#ff6bd6', '#fff'];
  function confetti(x, y, n, opts) {
    if (!doc.body || doc.hidden) return;
    opts = opts || {};
    var letters = !!opts.letters, rect = opts.rect || null;
    n = n || (letters ? (lite() ? 18 : 36) : (lite() ? 14 : 30));
    if (rect && !n.explicit && !opts.count) n = Math.min(letters ? 54 : 56, Math.max(n, Math.round(rect.width * rect.height / 9000)));
    var box = doc.createElement('div'); box.className = 'wn-confetti'; box.style.left = x + 'px'; box.style.top = y + 'px';
    for (var i = 0; i < n; i++) {
      var p = doc.createElement('i'), a = Math.random() * Math.PI * 2, d = 50 + Math.random() * (rect ? 150 : 110), c = letters ? EXC_COLORS[i % EXC_COLORS.length] : COLORS[i % COLORS.length];
      if (letters) { p.className = 'ch'; p.textContent = EXC_LETTERS[i % EXC_LETTERS.length]; p.style.color = c; }
      else if (i % 4 === 0) { p.className = 'sp'; p.style.color = c; } else p.style.background = c;
      if (rect) { p.style.left = Math.round((Math.random() - 0.5) * rect.width) + 'px'; p.style.top = Math.round((Math.random() - 0.5) * rect.height) + 'px'; }
      p.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px');
      p.style.setProperty('--dy', Math.round(Math.sin(a) * d * 0.8 + 40) + 'px');
      p.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
      p.style.animationDelay = Math.round(Math.random() * 90) + 'ms';
      box.appendChild(p);
    }
    doc.body.appendChild(box);
    root.setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, letters ? 1700 : 1400);
  }
  /* a panel (notice card / flash card) leaving: colour slips for information / warnings, E-X-C-E-P-T-I-O-N letters for exceptions */
  function explode(rect, exception) {
    var c = centre(rect);
    confetti(c.x, c.y, null, { rect: rect, letters: !!exception });
  }
  function centre(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function watchConfetti() {
    if (!root.MutationObserver) return;
    var n = $('notice'), rect = null, wasVisible = false, soft = false, exc = false;
    function snap() { if (n && !n.hidden) { var r = n.getBoundingClientRect(); if (r.width) rect = r; } }
    if (n) {
      new root.MutationObserver(function () {
        var vis = !n.hidden, cls = n.className || '';
        /* V5.3.1: EVERY close now bursts - by itself after 7 s, by the close button, by "Dismiss" (V5.3.0: only the self-closing information / warnings, and not when closed by hand).
           Exceptions (errors) burst into E-X-C-E-P-T-I-O-N letters after they were closed with the button. */
        if (vis) { soft = /\b(info|warning)\b/.test(cls) && !/\berror\b/.test(cls) && cls.indexOf('wn-autoclose') >= 0; exc = /\berror\b/.test(cls); snap(); }
        if (wasVisible && !vis && (soft || exc) && rect) explode(rect, exc);
        wasVisible = vis;
      }).observe(n, { attributes: true, attributeFilter: ['hidden', 'class'] });
      root.addEventListener('resize', snap);
    }
    function lane() {
      var l = $('wnFlashLane'); if (!l) return false;
      new root.MutationObserver(function (list) {
        list.forEach(function (m) {
          var t = m.target;
          if (m.type !== 'attributes' || !t.classList || !t.classList.contains('wn-flash') || !t.classList.contains('out') || t.getAttribute('data-wn-c')) return;
          t.setAttribute('data-wn-c', '1');
          /* V5.3.1: closed by the timer OR by the close button: the card bursts; an exception card bursts into letters */
          explode(t.getBoundingClientRect(), t.classList.contains('err'));
        });
      }).observe(l, { attributes: true, attributeFilter: ['class'], subtree: true });
      return true;
    }
    if (!lane()) { var k = 0, t = root.setInterval(function () { if (lane() || ++k > 20) root.clearInterval(t); }, 500); }
  }

  /* ================= E. swish ================= */
  var ctx = null, buf = null, born = Date.now(), lastSwish = 0;
  function ac() { if (ctx) return ctx; var C = root.AudioContext || root.webkitAudioContext; if (!C) return null; try { ctx = new C(); } catch (e) { ctx = null; } return ctx; }
  function unlock() { var c = ac(); try { if (c && c.state === 'suspended' && c.resume) c.resume(); } catch (e) { /* later */ } }
  function noiseBuf(c) {
    if (buf) return buf;
    var n = Math.floor(c.sampleRate * 0.7), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = w * 0.6 + last * 3; }   // white + a little "brown" = an airy whoosh
    return (buf = b);
  }
  function swish(opening) {
    var now = Date.now(); if (now - born < 1500 || now - lastSwish < 220) return; lastSwish = now;
    var v = root.WNVolume ? root.WNVolume.get() : 1; if (v <= 0) return;
    var c = ac(); if (!c) return;
    try {
      if (c.state === 'suspended' && c.resume) c.resume();
      var t = c.currentTime + 0.01, dur = 0.5, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null;
      s.buffer = noiseBuf(c); f.type = 'bandpass'; f.Q.value = 1.4;
      f.frequency.setValueAtTime(opening ? 380 : 2600, t); f.frequency.exponentialRampToValueAtTime(opening ? 2600 : 380, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22 * v, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g);
      if (pan) { pan.pan.setValueAtTime(opening ? 0.6 : -0.6, t); pan.pan.linearRampToValueAtTime(opening ? -0.6 : 0.6, t + dur); g.connect(pan); pan.connect(c.destination); } else g.connect(c.destination);
      s.start(t); s.stop(t + dur + 0.05);
    } catch (e) { /* sound is a nicety */ }
  }
  function watchSwish() {
    function watch(el, attr, test) {
      if (!el || !root.MutationObserver) return;
      var was = test(el);
      new root.MutationObserver(function () { var now = test(el); if (now !== was) { was = now; swish(now); } }).observe(el, { attributes: true, attributeFilter: [attr] });
    }
    watch($('schoolTab'), 'aria-expanded', function (e) { return e.getAttribute('aria-expanded') === 'true'; });
    var tries = 0, w = root.setInterval(function () {
      var h = $('studioHandle');
      if (h) { root.clearInterval(w); watch(h, 'aria-expanded', function (e) { return e.getAttribute('aria-expanded') === 'true'; }); }
      else if (++tries > 20) root.clearInterval(w);
    }, 500);
    /* a language switch while the voice reads ("live voice translation") */
    var sel = $('targetSel');
    if (sel) sel.addEventListener('change', function () { var s = state(); if (s && s.playing) swish(true); });
  }

  /* ================= B. HD flare ================= */
  function flare(chip) {
    var r = chip.getBoundingClientRect(); if (!r.width) return;
    var f = doc.createElement('div'); f.className = 'wn-hdflare shiver';
    f.style.left = r.left + 'px'; f.style.top = r.top + 'px'; f.style.width = r.width + 'px'; f.style.height = r.height + 'px';
    f.appendChild(doc.createElement('i')); doc.body.appendChild(f);
    var hd = chip.getAttribute('data-hd') !== '0', t = null;
    if (hd) { t = doc.createElement('div'); t.className = 'wn-hdtxt'; t.textContent = 'HD'; t.style.left = (r.right - 22) + 'px'; t.style.top = (r.top - 4) + 'px'; doc.body.appendChild(t); }
    root.setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); if (t && t.parentNode) t.parentNode.removeChild(t); }, 1250);
  }

  /* ================= A. auto Analyze + the language list ================= */
  var pop = null, waitT = null;
  function closePop() { if (pop && pop.parentNode) pop.parentNode.removeChild(pop); pop = null; var s = $('targetSel'); if (s) s.classList.remove('wn-pulse'); doc.removeEventListener('mousedown', outside, true); doc.removeEventListener('keydown', keys, true); }
  function outside(e) { if (pop && !pop.contains(e.target) && e.target !== $('targetSel')) closePop(); }
  function choose(code) {
    var sel = $('targetSel'); closePop(); if (!sel) return;
    if (sel.value !== code) { sel.value = code; try { sel.dispatchEvent(new root.Event('change')); } catch (e) { var ev = doc.createEvent('HTMLEvents'); ev.initEvent('change', true, false); sel.dispatchEvent(ev); } }
    /* the same start the existing language pick uses (js/v501-ops.js autoPlay): Play, after the switch has settled */
    root.setTimeout(function () {
      var s = state(); if (!s || !s.hasDoc || s.target === 'orig' || s.playing || s.jsonBusy) return;
      var p = $('playBtn'); if (p && /^(Play|Resume)$/.test((p.textContent || '').trim())) p.click();
    }, 900);
  }
  function keys(e) {
    if (!pop) return;
    var opts = pop.querySelectorAll('.lp-opt:not([disabled])'), cur = pop.querySelector('.lp-opt.act'), i = Array.prototype.indexOf.call(opts, cur);
    if (e.key === 'Escape') { closePop(); e.preventDefault(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); i = e.key === 'ArrowDown' ? Math.min(opts.length - 1, i + 1) : Math.max(0, i - 1);
      if (cur) cur.classList.remove('act'); if (opts[i]) { opts[i].classList.add('act'); opts[i].scrollIntoView({ block: 'nearest' }); }
    } else if (e.key === 'Enter' && cur) { e.preventDefault(); choose(cur.getAttribute('data-v')); }
  }
  function openList() {
    var sel = $('targetSel'); if (!sel || !sel.options.length) return;
    closePop();
    pop = doc.createElement('div'); pop.className = 'wn-langpop'; pop.setAttribute('role', 'listbox'); pop.setAttribute('aria-label', 'Read / translate to');
    var head = doc.createElement('div'); head.className = 'lp-head'; head.textContent = 'Read / translate to - pick a language'; pop.appendChild(head);
    function add(o) {
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'lp-opt' + (o.value === sel.value ? ' cur' : ''); b.textContent = o.textContent; b.setAttribute('data-v', o.value);
      if (o.disabled) b.disabled = true;
      b.addEventListener('click', function () { choose(o.value); });
      pop.appendChild(b);
    }
    for (var i = 0; i < sel.children.length; i++) {
      var c = sel.children[i];
      if (c.tagName === 'OPTGROUP') { var g = doc.createElement('div'); g.className = 'lp-grp'; g.textContent = c.label; pop.appendChild(g); for (var k = 0; k < c.children.length; k++) add(c.children[k]); }
      else add(c);
    }
    var r = sel.getBoundingClientRect();
    pop.style.left = Math.max(6, r.left + (root.pageXOffset || 0)) + 'px'; pop.style.top = (r.bottom + (root.pageYOffset || 0) + 4) + 'px';
    doc.body.appendChild(pop); sel.classList.add('wn-pulse');
    try { sel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* old Edge */ }
    doc.addEventListener('mousedown', outside, true); doc.addEventListener('keydown', keys, true);
  }
  function afterAnalyze() {
    if (waitT) root.clearInterval(waitT);
    var t0 = Date.now();
    waitT = root.setInterval(function () {
      var s = state(), b = $('analyzeBtn'), busy = b && b.classList.contains('busy');
      /* V5.3.3.1 - DARCL judge: when MOST pages can only be read by picture (old font / scans), Analyze no longer opens the list and presses Play on the one or
         two pages that passed (that read meaningless words aloud). It hands those pages to "Read N pages by picture" by itself; when the pictures are read, the
         list opens as usual (see 'pdfvoice:ocr-done' below). V5.3.3 line:
      if (s && s.hasDoc && s.readable > 0 && (!s.fileChosen || s.sameFile)) { root.clearInterval(waitT); waitT = null; openList(); return; } */
      if (s && s.hasDoc && !s.partial && s.garbled > 0 && s.garbled >= s.readable && !busy && (!s.fileChosen || s.sameFile)) {
        root.clearInterval(waitT); waitT = null; forwardToPicture(); return;
      }
      if (s && s.hasDoc && s.readable > 0 && !(s.partial && s.garbled >= s.readable) && (!s.fileChosen || s.sameFile)) { root.clearInterval(waitT); waitT = null; openList(); return; }
      if (!busy && s && s.hasDoc && s.readable === 0 && !s.partial && Date.now() - t0 > 1500) { root.clearInterval(waitT); waitT = null; return; }   // no readable text: the list stays shut
      if ((!busy && Date.now() - t0 > 6000 && !(s && s.hasDoc)) || Date.now() - t0 > 180000) { root.clearInterval(waitT); waitT = null; }
    }, 300);
  }
  var waitOcr = false;
  function forwardToPicture() {
    var h = hooks(), started = false;
    try { started = !!(h && h.readByPicture && h.readByPicture()); } catch (e) { started = false; }
    if (started) {
      waitOcr = true;
      try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('buttons', 'Most pages of this file are pictures or an old font - they are being read from their picture now. Reading starts when they are ready.', 'info'); } catch (e) { /* optional */ }
    }
  }
  function ocrDone() {
    if (!waitOcr) return;
    waitOcr = false;
    var s = state(); if (s && s.hasDoc && s.readable > 0 && !s.playing) openList();
  }
  function autoAnalyze() {
    var f = $('pdfFile'); if (!f || !f.files || !f.files[0]) return;
    closePop();
    root.setTimeout(function () {
      var s = state(), h = hooks();
      if (s && (s.jsonBusy || s.bgBusy) && h && h.cancelTranslations) { try { h.cancelTranslations(); } catch (e) { /* Analyze still runs */ } }
      var b = $('analyzeBtn'); if (b && !b.disabled) b.click();
      afterAnalyze();
    }, 150);
  }

  /* ================= C. JSON text board highlight ================= */
  var jsonOn = false, jt = null, lastKey = '';
  function mirror() {
    var s = state(), box = $('jsonLangPanel'), read = $('readingPreview');
    if (!box || !read || !s || !s.playing) return;
    var now = read.querySelector('.chunk.now'), chunks = read.querySelectorAll('.chunk'); if (!chunks.length) return;
    var pg = box.querySelector('.jl-page.now .jl-text'); if (!pg) return;
    var idx = Array.prototype.indexOf.call(chunks, now), key = s.page + ':' + idx + ':' + chunks.length;
    if (key === lastKey && pg.querySelector('.chunk')) return;
    lastKey = key;
    pg.textContent = '';
    for (var i = 0; i < chunks.length; i++) { var sp = doc.createElement('span'); sp.className = 'chunk' + (i === idx ? ' now' : ''); sp.textContent = chunks[i].textContent; pg.appendChild(sp); }
    var hit = pg.querySelector('.chunk.now');
    if (hit && typeof box.scrollTo === 'function') {
      var b = box.getBoundingClientRect(), r = hit.getBoundingClientRect();
      box.scrollTo({ top: Math.max(0, box.scrollTop + (r.top - b.top) - (box.clientHeight / 2 - r.height / 2)), behavior: 'smooth' });
    }
  }
  function jsonMode(on) {
    jsonOn = on; lastKey = '';
    if (on && !jt) jt = root.setInterval(function () { if (!doc.body.classList.contains('json-float')) { jsonMode(false); return; } mirror(); }, 400);
    if (!on && jt) { root.clearInterval(jt); jt = null; }
  }

  function init() {
    doc.addEventListener('mousedown', function (e) { if (e.isTrusted !== false) { lastUser = Date.now(); unlock(); } }, true);
    doc.addEventListener('keydown', function (e) { if (e.isTrusted !== false) lastUser = Date.now(); }, true);
    doc.addEventListener('click', function (e) {
      var chip = e.target && e.target.closest ? e.target.closest('.lp-chip[data-code]') : null;
      if (chip && e.isTrusted !== false) flare(chip);
    }, false);
    var f = $('pdfFile'); if (f) f.addEventListener('change', function (e) { if (e.isTrusted !== false) autoAnalyze(); });
    var jb = $('jsonTransBtn'); if (jb) jb.addEventListener('click', function () { root.setTimeout(function () { jsonMode(true); }, 50); });
    doc.addEventListener('pdfvoice:ocr-done', ocrDone);                  // V5.3.3.1: the pages read by picture are ready - the language list opens as usual
    watchConfetti(); watchSwish();
  }
  var api = { confetti: confetti, swish: swish, flare: flare, openList: openList, closeList: closePop, mirror: mirror, _choose: choose };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.WNV530 = api; root.WNSwish = { swish: swish, init: function () {} }; if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init(); }
})(typeof window !== 'undefined' ? window : this);
