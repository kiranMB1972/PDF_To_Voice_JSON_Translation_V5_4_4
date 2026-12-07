/* V5.2.5 - NEW file (ES5, old Edge). The MESSAGE LANE: short messages flash in the EMPTY side area of the screen, never on the action panel.
   1. WNFlash.show({ title, text, lines, kind, ms }) - a small 3D card in the free side area (the side beside the panels with the most room;
      window.PDFVOICE_FLASH_SIDE = 'left' | 'right' forces a side when it has room). It stays 5 seconds, then slides away on its own.
      Mouse over it = it waits; mouse away = it leaves 1.5 s later. Same text twice within 5 s = one card. At most 3 cards.
   2. WARNINGS / REMINDERS AUTO-CLOSE: the floating notice card (#notice, js/visual-errors.js) closes by itself 5 s after it appears when it is an
      information or a warning (a reminder). ERRORS still wait for a click (they say how to fix something). A thin bar shows the 5 seconds running out.
      Nothing is lost: js/msg-window.js already copies every notice into the Messages window.
   3. The small gold button toast (#opToast, js/v501-ops.js) is shown in the lane instead of over the player buttons (css/v525.css hides the old spot).
   Reads the page only; app.js, visual-errors.js and v501-ops.js are not changed by this file. A timer runs only while a card is on screen. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var MS = 8000,   /* V5.4.1: 8 seconds for ALL messages (V5.3.1 was 7000, before that 5000) */ MAX = 3, lane = null, recent = {};

  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* where is the free room? beside .shell, minus the School Login bookmark / door and the Studio slab */
  function place() {
    if (!lane) return;
    var vw = root.innerWidth || 1280, shell = doc.querySelector('.shell'), r = shell ? shell.getBoundingClientRect() : { left: 0, right: vw };
    var rightEdge = vw - 64, slab = $('studioSlab'), door = $('schoolPanel');
    if (slab && slab.offsetWidth) { var sr = slab.getBoundingClientRect(); if (sr.left > r.right && sr.left < rightEdge) rightEdge = sr.left - 8; }
    if (door && (doc.documentElement.className || '').indexOf('door-open') >= 0) { var dr = door.getBoundingClientRect(); if (dr.left > r.right && dr.left < rightEdge) rightEdge = dr.left - 8; }
    var rightRoom = rightEdge - (r.right + 12), leftRoom = r.left - 16, want = root.PDFVOICE_FLASH_SIDE || 'auto', side;
    if (want === 'left' && leftRoom >= 220) side = 'left';
    else if (want === 'right' && rightRoom >= 220) side = 'right';
    else side = leftRoom > rightRoom ? (leftRoom >= 220 ? 'left' : null) : (rightRoom >= 220 ? 'right' : null);
    lane.style.left = lane.style.right = '';
    if (side === 'left') { lane.style.left = '8px'; lane.style.width = Math.min(420, leftRoom) + 'px'; }
    else if (side === 'right') { lane.style.left = (r.right + 12) + 'px'; lane.style.width = Math.min(420, rightRoom) + 'px'; }
    else { lane.style.right = '70px'; lane.style.width = '320px'; }             // no free side (small screen / Studio open): top corner, still never on the buttons
    lane.setAttribute('data-side', side || 'corner');
    return { side: side || 'corner', width: parseInt(lane.style.width, 10), left: lane.style.left, right: lane.style.right };
  }
  function ensureLane() {
    if (lane && lane.parentNode) return lane;
    lane = el('div', 'wn-flash-lane'); lane.id = 'wnFlashLane'; lane.setAttribute('role', 'status'); lane.setAttribute('aria-live', 'polite');
    doc.body.appendChild(lane); place();
    return lane;
  }

  /* a timer that waits while the mouse is over the card */
  function autoClose(box, ms, close, bar, noHold) {
    var left = ms, started = Date.now(), t = null, hover = false;
    function run(d) { started = Date.now(); left = d; if (bar) { bar.style.transition = 'none'; bar.style.width = (100 * d / ms) + '%'; void bar.offsetWidth; bar.style.transition = 'width ' + d + 'ms linear'; bar.style.width = '0%'; } t = root.setTimeout(close, d); }
    if (!noHold) box.addEventListener('mouseenter', function () { hover = true; root.clearTimeout(t); left = Math.max(0, left - (Date.now() - started)); if (bar) { var w = bar.getBoundingClientRect().width, p = bar.parentNode ? bar.parentNode.getBoundingClientRect().width : 0; bar.style.transition = 'none'; bar.style.width = p ? (100 * w / p) + '%' : bar.style.width; } });
    if (!noHold) box.addEventListener('mouseleave', function () { if (!hover) return; hover = false; run(Math.min(Math.max(left, 600), 1500)); });
    run(ms);
    return function () { root.clearTimeout(t); };
  }

  var ICON = { info: '💬', ok: '✅', warn: '⚠️', err: '⛔' };
  function show(o) {
    o = o || {};
    var kind = o.kind === 'warning' ? 'warn' : o.kind === 'error' ? 'err' : (o.kind || 'info');
    /* V5.4.1 (owner, 4 Dec 2026: "no message shows other than in the panels that are already there"): a flash card is no longer a card of its own in the side
       lane - it goes into the message panel at the top right (js/msg-window.js), which flashes 8 seconds and leaves in a confetti burst. The lane below is
       only used when that panel is not on the page. */
    var M = root.WNMessages;
    if (M && M.flash) {
      var parts = []; if (o.title) parts.push(o.title); if (o.text) parts.push(o.text); if (o.lines && o.lines.length) parts.push(o.lines.join(' · '));
      M.flash('flash:' + (o.title || o.text || 'note').slice(0, 40), parts.join(' - '), kind, o.title ? 'Notice' : 'Message', ICON[kind]);
      return { close: function () { /* the panel closes itself after 8 s */ }, el: null };
    }
    var sig = (o.title || '') + '|' + (o.text || '') + '|' + (o.lines ? o.lines.join('|') : '');
    if (recent[sig] && Date.now() - recent[sig] < MS) return null;
    recent[sig] = Date.now();
    ensureLane(); place();
    while (lane.children.length >= MAX) lane.removeChild(lane.firstChild);
    var card = el('div', 'wn-flash ' + kind), ico = el('div', 'wn-flash-ico', ICON[kind] || ICON.info), body = el('div', 'wn-flash-body');
    if (o.title) body.appendChild(el('b', 'wn-flash-title', o.title));
    if (o.text) body.appendChild(el('div', 'wn-flash-text', o.text));
    (o.lines || []).forEach(function (l) { body.appendChild(el('div', 'wn-flash-line', l)); });
    var x = el('button', 'wn-flash-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    var track = el('div', 'wn-flash-track'), bar = el('div', 'wn-flash-bar'); track.appendChild(bar);
    card.appendChild(ico); card.appendChild(body); card.appendChild(x); card.appendChild(track);
    lane.appendChild(card);
    var done = false, stop = null;
    function close() { if (done) return; done = true; if (stop) stop(); card.className += ' out'; root.setTimeout(function () { if (card.parentNode) card.parentNode.removeChild(card); }, 320); }
    x.addEventListener('click', close);
    /* V5.3.1: an EXCEPTION card (kind err) waits for the close button - it never leaves by itself (it then bursts into E-X-C-E-P-T-I-O-N letters). Every other card leaves after 7 s. */
    if (kind === 'err' && !o.ms) track.style.display = 'none';
    else stop = autoClose(card, o.ms || MS, close, bar, o.hold === false);   /* V5.3.1: hold:false = leaves on time even with the mouse over it */
    return { close: close, el: card };
  }

  /* ---- 2. notices that are information / warnings close by themselves ---- */
  var nStop = null, nSig = '';
  function noticeCheck() {
    var n = $('notice'); if (!n) return;
    /* V5.4.1: "ALL for 8 seconds only" - errors / exceptions close by themselves too (mouse over the card = it waits, so it can still be read).
       V5.3.1 line: soft = /\b(info|warning)\b/.test(cls) && !/\berror\b/.test(cls); */
    var visible = !n.hidden, cls = n.className || '', soft = /\b(info|warning|error)\b/.test(cls);
    var sig = visible ? cls + '|' + (n.textContent || '').length + '|' + (n.querySelector('.vx-foot .ref') ? n.querySelector('.vx-foot .ref').textContent : '') : '';
    if (!visible || !soft) { if (nStop) { nStop(); nStop = null; } nSig = ''; return; }
    if (sig === nSig && nStop) return;
    nSig = sig; if (nStop) nStop();
    var old = n.querySelector('.wn-flash-track'); if (old && old.parentNode) old.parentNode.removeChild(old);
    var track = el('div', 'wn-flash-track in-notice'), bar = el('div', 'wn-flash-bar'); track.appendChild(bar); n.appendChild(track);
    if (n.className.indexOf('wn-autoclose') < 0) n.className += ' wn-autoclose';
    ensureLane(); var p = place();                                      // a reminder stays inside the free side area, never over the action panel
    if (p && p.side === 'right' && p.width >= 260) n.style.maxWidth = p.width + 'px';
    nStop = autoClose(n, MS, function () { n.hidden = true; nStop = null; nSig = ''; }, bar);
  }

  /* ---- 3. the button toast goes to the lane ---- */
  var lastToast = '';
  function toastCheck() {
    var t = $('opToast'); if (!t) return;
    var on = /\bon\b/.test(t.className || ''), txt = (t.textContent || '').trim();
    if (!on) { lastToast = ''; return; }
    if (!txt || txt === lastToast) return;
    lastToast = txt;
    show({ text: txt, kind: /\bwarn\b/.test(t.className) ? 'warn' : 'info' });
  }

  function start() {
    ensureLane();
    root.addEventListener('resize', place);
    if (root.MutationObserver) {
      var n = $('notice');
      if (n) new root.MutationObserver(function () { root.setTimeout(noticeCheck, 0); }).observe(n, { attributes: true, attributeFilter: ['hidden', 'class'], childList: true });
      var watchToast = function () {
        var t = $('opToast'); if (!t) return false;
        new root.MutationObserver(function () { root.setTimeout(toastCheck, 0); }).observe(t, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
        return true;
      };
      if (!watchToast()) {                                              // v501-ops.js creates #opToast on its first message
        var mo = new root.MutationObserver(function () { if ($('opToast')) { mo.disconnect(); watchToast(); toastCheck(); } });
        mo.observe(doc.body, { childList: true });
      }
    }
    noticeCheck();
  }
  root.WNFlash = { show: show, place: place, MS: MS };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
