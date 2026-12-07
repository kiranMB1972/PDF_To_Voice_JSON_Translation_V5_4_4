/* V5.2 - NEW file (ES5, old Edge). Two small jobs, both read-only on the app:
   A. HOURGLASS POP-IN: while the chosen-language page is being prepared, a small card floats between the School Login bookmark and the main boards
      ("Loading page N in <language>"), with a live seconds counter. The "Translating to ..." text is hidden from the Reading-now panel (CSS body.wn-quiet-wait),
      so that panel only ever shows what the voice is actually reading.
   B. SLOW-PC GOVERNOR: on a weak PC (few cores / little memory / measured low frame rate) the endless decorative animations run once instead of for ever;
      everything animated is paused while the tab is hidden and for a moment after each key press, so typing stays smooth. Nothing is removed. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var html = doc.documentElement, body = doc.body;
  var card = null, since = 0, ticker = null, closed = false, lastKey = '';

  function $(id) { return doc.getElementById(id); }
  function hooks() { return root.PDFVOICE_hooks || null; }
  function isWaiting(read) {
    var m = read && read.querySelector('.muted'); var tx = m ? (m.textContent || '') : '';
    return /^Translating to /.test(tx) || / translation of this page is late/.test(tx) || !!(read && read.querySelector('.load-line'));
  }
  function langName(read) {
    var m = read && read.querySelector('.muted'); var tx = m ? (m.textContent || '') : '';
    var r = /^Translating to ([^.…(]+)/.exec(tx); if (r) return r[1].replace(/\s+$/, '');
    /* V5.2.2 (Sanskrit round): the "... translation of this page is late" text (a failed try that is being retried) names the language too. Without this the name fell back to "your language",
       the key below changed on every retry (Translating to X <-> late) and the seconds counter started again - it looked like the page kept reloading. */
    var r2 = /The ([^.…(]+?) translation of this page is late/.exec(tx); if (r2) return r2[1].replace(/\s+$/, '');
    var sel = $('targetLang') || $('lang') || $('languageSelect');
    return sel && sel.options && sel.selectedIndex >= 0 ? String(sel.options[sel.selectedIndex].text || '').replace(/\s*\(.*$/, '') : 'your language';
  }
  function pageNo() { try { var h = hooks(), s = h && h.state && h.state(); return s && typeof s.page === 'number' ? s.page + 1 : 0; } catch (e) { return 0; } }

  function build() {
    if (card) return card;
    card = doc.createElement('div'); card.className = 'wn-hourglass'; card.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite');
    card.innerHTML = '<button type="button" class="wn-hg-x" aria-label="Hide">×</button><div class="wn-hg"><i></i><i></i><b></b></div>' +
      '<div class="wn-hg-t"></div><div class="wn-hg-s">Your page is being prepared in the chosen language. You can keep using the app.</div><div class="wn-hg-c"></div>';
    card.querySelector('.wn-hg-x').onclick = function () { closed = true; show(false); };
    body.appendChild(card); return card;
  }
  function show(on) {
    if (!card) { if (!on) return; build(); }
    if (on) { card.className = 'wn-hourglass wn-on'; if (!ticker) ticker = root.setInterval(tick, 1000); }
    else { card.className = 'wn-hourglass'; if (ticker) { root.clearInterval(ticker); ticker = null; } }
  }
  function tick() {
    if (!card || !since) return;
    var s = Math.round((Date.now() - since) / 1000), m = Math.floor(s / 60), r = s % 60;
    card.querySelector('.wn-hg-c').textContent = (m ? m + ' min ' : '') + r + ' s';
    var hint = s < 20 ? 'Your page is being prepared in the chosen language. You can keep using the app.'
      : s < 60 ? 'Still preparing. The first page in a new language can take a little longer; pages already seen open instantly.'
      : 'This PC is loading the language into memory. Reading continues with pages that are ready; this card closes by itself when the page arrives.';
    /* V5.2.2: after 15 s say WHY plainly - the online translator that normally answers in 1-2 s is missing or refused on this PC */
    try {
      var q = root.PDFVOICE_quick && root.PDFVOICE_quick.stats ? root.PDFVOICE_quick.stats() : null;
      if (q && s >= 15 && q.probed && !q.engine) hint = 'No online translator key on this PC (GOOGLE_API_KEY), so Edge must first load this language into memory - on a slow PC that takes minutes, once. Set the key and restart for 1-2 second pages.';
      else if (q && s >= 15 && q.lastFail && Date.now() - q.lastFail.at < 120000) hint = 'The online translator did not answer (' + q.lastFail.code + (q.lastFail.message ? ': ' + String(q.lastFail.message).slice(0, 90) : '') + '). Edge is loading this language instead - this happens once.';
    } catch (e) { /* the card text is a bonus */ }
    var el = card.querySelector('.wn-hg-s'); if (el && el.getAttribute('data-h') !== hint) { el.setAttribute('data-h', hint); el.textContent = hint; }
  }
  function sync() {
    var read = $('readingPreview'), w = isWaiting(read);
    if (w) body.classList.add('wn-quiet-wait'); else body.classList.remove('wn-quiet-wait');
    if (w) {
      var key = pageNo() + '|' + langName(read);
      if (key !== lastKey) { lastKey = key; since = Date.now(); closed = false; }     // a new page / language starts a new count
      if (!closed) {
        build(); var p = pageNo();
        card.querySelector('.wn-hg-t').textContent = 'Loading ' + (p ? 'page ' + p : 'the page') + ' in ' + langName(read) + '…';
        show(true); tick();
      }
    } else { lastKey = ''; since = 0; show(false); }
  }
  var pend = 0;
  function later() { if (pend) return; pend = root.setTimeout(function () { pend = 0; sync(); }, 120); }
  function watch() {
    var read = $('readingPreview'); if (!read) { root.setTimeout(watch, 500); return; }
    if (root.MutationObserver) new root.MutationObserver(later).observe(read, { childList: true, subtree: true, characterData: true });
    else root.setInterval(sync, 800);
    sync();
  }

  /* ---------- B. slow-PC governor ---------- */
  function weak() {
    var n = root.navigator || {};
    return (n.hardwareConcurrency && n.hardwareConcurrency <= 4) || (n.deviceMemory && n.deviceMemory <= 4);
  }
  function sampleFps(done) {
    if (!root.requestAnimationFrame) return done(60);
    var f = 0, t0 = 0;
    function step(t) { if (!t0) t0 = t; f++; if (t - t0 < 1500) root.requestAnimationFrame(step); else done(f * 1000 / (t - t0)); }
    root.requestAnimationFrame(step);
  }
  function govern() {
    if (weak()) html.classList.add('wn-lite');
    root.setTimeout(function () { sampleFps(function (fps) { if (fps < 40) html.classList.add('wn-lite'); }); }, 4000);
    var tm = 0;
    function pause() { html.classList.add('wn-pause'); if (tm) root.clearTimeout(tm); tm = root.setTimeout(function () { tm = 0; if (!doc.hidden) html.classList.remove('wn-pause'); }, 1200); }
    doc.addEventListener('keydown', function (e) { var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || (e.target && e.target.isContentEditable)) pause(); }, true);
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) html.classList.add('wn-pause'); else html.classList.remove('wn-pause'); });
  }

  function start() { watch(); govern(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
  if (typeof module !== 'undefined' && module.exports) module.exports = { isWaiting: isWaiting };
})(typeof window !== 'undefined' ? window : this);
