/* V5.2.1 - NEW file (ES5, old Edge). SCREENSAVER RULE for the animated backgrounds ("Nature screen" / "IT tool bubbles"): they are time-pass only, so they
   must NEVER cost the reader anything. The animation is switched on only when the person has been idle for a while (45 s; 90 s on a weak PC), the tab is
   visible and no page is being prepared. The moment a key, mouse, touch or scroll happens - or a page starts loading - the animation page is unloaded
   completely (CPU = 0, its memory is freed) and the plain background colour shows. "Play with bubbles" (a deliberate choice) is never interrupted.
   Nothing in screen-theme.js is changed: this file only swaps the frame's address between about:blank and its real page. */
/* V5.3.3.3 (owner, 4 Dec 2026, screenshots: "both Nature screens are missing / inactive - the IT tool bubbles never rise. Enable it"): the scene waited for 45 s
   with NO mouse movement at all, so on a PC in use it never appeared. Now a chosen Nature screen RUNS, and the performance rule is kept a cheaper way:
     - typing (a key press) or a page being prepared FREEZES the scene at once (its animations are paused inside the frame: CPU ~ 0, nothing is reloaded);
       it moves again 3 s after the last key / when the page is ready (10 s on a slow PC - html.wn-lite);
     - mouse moves, clicks and scrolling no longer stop it (they cost nothing);
     - a hidden tab, or a scene frozen for more than a minute, is UNLOADED completely as before (memory freed; the still picture shows) and comes back by itself.
   The old rules are kept below as comments. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var html = doc.documentElement, BLANK = 'about:blank';
  var lastAct = Date.now(), on = false, tick = 0, frozenAt = 0, state = '';
  var FREEZE_CSS = '*,*::before,*::after{animation-play-state:paused!important;transition:none!important}';

  function threshold() { return (html.className.indexOf('wn-lite') >= 0 ? 10 : 3) * 1000; }   /* V5.3.3.3 - was: (wn-lite ? 90 : 45) * 1000 */
  function frameEl() { return doc.querySelector('#stScene iframe'); }
  function busy() { var b = doc.body; return !!b && /\bwn-quiet-wait\b/.test(b.className); }
  function playing() { var b = doc.body; return !!b && /\bst-play\b/.test(b.className); }
  function chosen() { return /\bst-anim\b/.test(html.className); }
  /* V5.3.3.3: "run" = the scene moves; "freeze" = it stays on screen, paused (no CPU); "unload" = the frame is blanked (memory freed). Old rule:
  function wanted() { if (playing()) return true; if (doc.hidden || busy()) return false; return Date.now() - lastAct >= threshold(); } */
  function wanted() {
    if (playing()) return 'run';                                       // the person pressed "Watch the nature screen"
    if (doc.hidden || !chosen()) return 'unload';
    if (busy() || Date.now() - lastAct < threshold()) return state === 'unload' || (frozenAt && Date.now() - frozenAt > 60000) ? 'unload' : 'freeze';   // a long pause frees the memory and stays so until the scene may move
    return 'run';
  }
  function freezeIn(f, v) {
    try {
      var d = f.contentDocument; if (!d || !d.head) return;
      var s = d.getElementById('wnFreeze');
      if (!s) { s = d.createElement('style'); s.id = 'wnFreeze'; s.textContent = FREEZE_CSS; d.head.appendChild(s); }
      s.disabled = !v;
    } catch (e) { /* frame not ready yet - the next check does it */ }
  }
  function setState(w) {
    var f = frameEl(); on = w === 'run';
    if (w === 'unload') { if (html.className.indexOf('wn-saver-off') < 0) html.className += ' wn-saver-off'; }
    else html.className = html.className.replace(/\s*wn-saver-off/g, '');
    if (w === 'freeze') { if (!frozenAt) frozenAt = Date.now(); } else if (w === 'run') frozenAt = 0;
    if (!f) return;
    var cur = f.getAttribute('src'), real = f.getAttribute('data-wn-src');
    if (w === 'unload') { if (cur && cur !== BLANK) { f.setAttribute('data-wn-src', cur); f.setAttribute('src', BLANK); } return; }
    if (cur === BLANK && real) { f.setAttribute('src', real); f.addEventListener('load', function once() { f.removeEventListener('load', once); freezeIn(f, wanted() === 'freeze'); }); }
    freezeIn(f, w === 'freeze');
  }
  function check() {
    var w = wanted(), f = frameEl();
    if (w !== state || (w === 'unload' && f && f.getAttribute('src') !== BLANK)) { state = w; setState(w); }
  }
  /* V5.3.3.3: only a key press stops the scene (typing must stay smooth); the mouse does not. Old function:
  function act(e) { if (e && e.type === 'mousemove') { ... } lastAct = Date.now(); if (on && !playing()) setOn(false); } */
  function act() { lastAct = Date.now(); if (state === 'run' && !playing()) check(); }
  function start() {
    state = ''; check();
    doc.addEventListener('keydown', act, true);                        /* V5.3.3.3 - was: keydown, mousedown, mousemove, touchstart, wheel, scroll */
    doc.addEventListener('visibilitychange', check);
    tick = root.setInterval(check, 1000);
    var sc = doc.getElementById('stScene');
    var watch = function (s) { if (root.MutationObserver) new root.MutationObserver(function () { state = ''; check(); }).observe(s, { childList: true }); };   // a new frame gets the current state at once
    if (sc) watch(sc); else { var n = 0, w = root.setInterval(function () { sc = doc.getElementById('stScene'); if (sc || ++n > 20) { root.clearInterval(w); if (sc) { watch(sc); check(); } } }, 500); }
    var b = doc.body;                                                   // a page that starts / stops being prepared freezes / frees the scene without waiting for the tick
    if (b && root.MutationObserver) new root.MutationObserver(check).observe(b, { attributes: true, attributeFilter: ['class'] });
  }
  root.PDFVOICE_saver = { isOn: function () { return on; }, idleMs: function () { return Date.now() - lastAct; }, state: function () { return state; } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
