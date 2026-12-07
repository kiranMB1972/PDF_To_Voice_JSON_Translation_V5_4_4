/* V5.3.3 - "smart Analyze" guide (NEW file, ES5, adds only; nothing existing is changed).
   When a page that is only a picture (a PNG / JPG screenshot, a scan) shows its "Read this page by picture (OCR)" button, a novice must not have to look for it:
   the page scrolls to the button by itself, the button breathes (in / out), the DARCL robot walks next to it and points a hand at it with a mini text.
   The judgement (what kind of file, what to press next) comes from the intake microservice /api/v1/intake/advise; when it does not answer, the same words are used locally.
   Everything stops by itself at the first click, when the button goes away, or after 40 s. Costs nothing while no such button is on the page. */
(function (root) {
  'use strict';
  var doc = root.document, cur = null, seen = null, timer = null, tipEl = null, handEl = null, home = null, raf = 0, lastQ = 0;

  function $(id) { return doc.getElementById(id); }
  function fileName() { var f = $('pdfFile'); return f && f.files && f.files[0] ? f.files[0].name : ''; }
  function localAdvice(kind, id) {
    var pic = kind === 'PICTURE';
    if (id === 'ocrAllBtn') return 'These pages are scans. Press this button and I will read them all by picture.';
    return pic ? 'This is a picture. Press this button and I will read the words in it.' : 'This page is only a picture. Press this button and I will read its words.';
  }
  function kindOfName(n) { return /\.(png|jpe?g|gif|bmp|tiff?)$/i.test(n || '') ? 'PICTURE' : 'OTHER'; }

  function advise(btn, done) {
    var id = btn.id, finished = false, name = fileName();
    function fin(msg) { if (finished) return; finished = true; done(msg); }
    root.setTimeout(function () { fin(localAdvice(kindOfName(name), id)); }, 1200);
    try {
      var body = JSON.stringify({ fileName: name, hasPageButton: id === 'ocrPageBtn', hasAllButton: id === 'ocrAllBtn', readablePages: 0 });
      root.fetch('/api/v1/intake/advise', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { fin(j && j.message ? j.message : localAdvice(kindOfName(name), id)); })
        ['catch'](function () { fin(localAdvice(kindOfName(name), id)); });
    } catch (e) { fin(localAdvice(kindOfName(name), id)); }
  }

  function make(tag, id, cls, text) {
    var e = doc.createElement(tag); e.id = id; e.className = cls; if (text) e.textContent = text; doc.body.appendChild(e); return e;
  }

  function place() {
    raf = 0;
    if (!cur) return;
    if (!doc.body.contains(cur) || cur.disabled) { stop(); return; }
    var r = cur.getBoundingClientRect(), vw = root.innerWidth || 1024, vh = root.innerHeight || 700;
    var bot = $('darclBot'), left = r.left >= 150;
    if (tipEl) { tipEl.style.left = Math.max(6, Math.min(vw - 260, r.left)) + 'px'; tipEl.style.top = Math.max(6, r.top - 58) + 'px'; }
    if (handEl) {
      handEl.textContent = left ? '👉' : '👆';
      handEl.style.left = (left ? r.left - 38 : r.left + r.width / 2 - 14) + 'px';
      handEl.style.top = (left ? r.top + r.height / 2 - 16 : r.bottom + 2) + 'px';
    }
    if (bot) {
      bot.style.bottom = 'auto'; bot.style.transition = 'left .9s ease, top .9s ease';
      bot.style.left = Math.max(4, left ? r.left - 108 : r.left - 4) + 'px';
      bot.style.top = Math.max(4, Math.min(vh - 90, left ? r.top + r.height / 2 - 52 : r.bottom + 30)) + 'px';
      bot.className = (bot.className.indexOf('guiding') < 0 ? bot.className + ' guiding' : bot.className);
    }
  }
  function again() { if (!raf && cur) raf = (root.requestAnimationFrame || function (f) { return root.setTimeout(f, 40); })(place); }

  function stop() {
    if (!cur && !tipEl) return;
    try { if (cur) { cur.className = cur.className.replace(/\s*ocr-breath/g, ''); cur.removeEventListener('click', stop, true); } } catch (e) { }
    cur = null;
    if (timer) { root.clearTimeout(timer); timer = null; }
    [tipEl, handEl].forEach(function (e) { if (e && e.parentNode) e.parentNode.removeChild(e); });
    tipEl = handEl = null;
    var bot = $('darclBot');
    if (bot && home) {
      bot.style.transition = 'left .8s ease, top .8s ease'; bot.style.left = home.left; bot.style.top = home.top; bot.style.bottom = home.bottom;
      bot.className = bot.className.replace(/\s*guiding/g, '');
      root.setTimeout(function () { if (!cur) { bot.style.left = bot.style.top = bot.style.bottom = bot.style.transition = ''; } }, 900);
      var b = bot.querySelector('.darcl-bubble'); if (b) b.className = 'darcl-bubble';
    }
    home = null;
  }

  function guide(btn) {
    if (!btn || btn.disabled) return;
    stop(); cur = btn; seen = btn;
    var bot = $('darclBot');
    if (bot) home = { left: bot.style.left, top: bot.style.top, bottom: bot.style.bottom };
    /* V5.4.2 (owner, 4 Dec 2026): the button now sits at the top of the "Original" panel (js/v542-ocr-top.js). Scrolling it to the MIDDLE of the screen slid the
       panels under the player bar - the page now glides to the top, where the button and both panels are in full view. Old line:
    try { btn.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' }); } catch (e) { try { btn.scrollIntoView(true); } catch (e2) { } } */
    try { root.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { try { root.scrollTo(0, 0); } catch (e2) { } }
    btn.className += ' ocr-breath';
    btn.addEventListener('click', stop, true);
    /* V5.4.2 ("stop hoarding the OCR button with messages"): no text tip above the button and no robot speech bubble any more - the button breathes and the
       hand points, that is all. Old lines:
    tipEl = make('div', 'ocrGuideTip', 'ocr-guide-tip', '');
    handEl = make('div', 'ocrGuideHand', 'ocr-guide-hand', '👉');
    advise(btn, function (msg) { ... the tip and the bubble got the advice text ... }); */
    handEl = make('div', 'ocrGuideHand', 'ocr-guide-hand', '👉');
    if (root.PDFVOICE_OCR_TIP === true) advise(btn, function (msg) {
      if (cur !== btn) return;
      if (tipEl) tipEl.textContent = msg;
      var b = bot && bot.querySelector('.darcl-bubble'); if (b) { b.textContent = msg; b.className = 'darcl-bubble show'; }
      again();
    });
    place();
    timer = root.setTimeout(stop, 40000);
  }

  function look() {
    var b = $('ocrPageBtn') || $('ocrAllBtn');
    if (b && b !== seen && !b.disabled) guide(b);
    else if (!b && seen) seen = null;                     // the card went away: a new card may be guided again
  }

  function init() {
    var pend = 0;
    new root.MutationObserver(function () { if (pend) return; pend = root.setTimeout(function () { pend = 0; look(); }, 200); })
      .observe(doc.body, { childList: true, subtree: true });
    root.addEventListener('scroll', again, true); root.addEventListener('resize', again);
    root.setInterval(function () { if (cur) again(); }, 600);
    look();
  }
  root.WNV533 = { guide: guide, stop: stop, active: function () { return !!cur; } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
