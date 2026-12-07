/* SchoolDoor (V5) - NEW file. The "School Login" tab is a gold BOOKMARK sewn onto the left edge of the School panel, and the panel is a sliding door on the right of the screen.
   Pull the bookmark to the LEFT and the door slides open; push it to the RIGHT and the door slides shut and disappears. A plain click (or Enter / Space) also opens / shuts it,
   and the arrow keys slide it (Left = open, Right = shut). While the door moves, the translation blocks converge with it (css: --door-p on <html>, 0 = shut, 1 = open).
   The login screen itself is still js/../school/panel.js - this file only moves the door. ES5 (old Edge), pointer events, no libraries. */
(function (root) {
  'use strict';
  var doc = root.document, de = doc && doc.documentElement, door, tab, p = 0, target = 0, tween = null, loaded = false, suppress = false, hinted = false;

  function reduced() { try { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function raf(f) { return (root.requestAnimationFrame || function (g) { return root.setTimeout(g, 16); })(f); }
  function width() { return (door && door.offsetWidth) || 440; }

  function apply(v) {
    p = Math.max(0, Math.min(1, v));
    de.style.setProperty('--door-p', p.toFixed(3));
    var open = p > 0.02;
    de.className = de.className.replace(/\s*\bdoor-open\b/g, '') + (open ? ' door-open' : '');
    if (tab) tab.setAttribute('aria-expanded', p > 0.5 ? 'true' : 'false');
  }

  /* slide smoothly to 0 (shut) or 1 (open) */
  function slide(to, done) {
    target = to;
    if (tween) tween.stop = true;
    if (reduced()) { apply(to); if (done) done(); return; }
    var from = p, t0 = Date.now(), dur = 150 + 330 * Math.abs(to - from), me = { stop: false };
    tween = me;
    (function frame() {
      if (me.stop) return;
      var k = Math.min(1, (Date.now() - t0) / dur), e = 1 - Math.pow(1 - k, 3);        // ease-out
      apply(from + (to - from) * e);
      if (k < 1) raf(frame); else { tween = null; if (done) done(); }
    })();
  }

  /* called by School panel (open(true / false), the X button, "Listen & translate") */
  function set(on) { if ((on ? 1 : 0) !== target || (on ? 1 : 0) !== Math.round(p)) slide(on ? 1 : 0); }
  function loadOnce() { if (!loaded && root.SchoolPanel && root.SchoolPanel.refresh) { loaded = true; root.SchoolPanel.refresh(); } }
  function commit(on) { if (root.SchoolPanel && root.SchoolPanel.open) root.SchoolPanel.open(on); else set(on); }

  function init() {
    door = doc.getElementById('schoolPanel'); tab = doc.getElementById('schoolTab');
    if (!door || !tab) return null;
    apply(doc.body.classList.contains('school-open') ? 1 : 0); target = p;

    var drag = null;
    tab.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      if (tween) { tween.stop = true; tween = null; }
      drag = { x: e.clientX, p0: p, last: e.clientX, dir: 0, moved: false, id: e.pointerId };
      try { tab.setPointerCapture(e.pointerId); } catch (err) { /* no capture: the move events still arrive while the pointer is over the tab */ }
    });
    tab.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = drag.x - e.clientX;                                     // pulling to the LEFT = positive = door opens
      if (!drag.moved && Math.abs(dx) < 4) return;
      if (!drag.moved) { drag.moved = true; doc.body.classList.add('door-drag'); loadOnce(); }
      if (e.clientX !== drag.last) drag.dir = drag.last - e.clientX > 0 ? 1 : -1;
      drag.last = e.clientX;
      apply(drag.p0 + dx / width());
      if (e.preventDefault) e.preventDefault();
    });
    function release(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null; doc.body.classList.remove('door-drag');
      try { tab.releasePointerCapture(d.id); } catch (err) { /* ignore */ }
      if (!d.moved) return;                                            // a plain click: the click handler below decides
      suppress = true; root.setTimeout(function () { suppress = false; }, 60);
      var on = d.dir > 0 ? p > 0.18 : d.dir < 0 ? p > 0.82 : p > 0.5;   // follow the direction of the hand; a small pull is enough
      commit(on);
    }
    tab.addEventListener('pointerup', release);
    tab.addEventListener('pointercancel', release);
    tab.addEventListener('click', function (e) {
      if (suppress) { if (e.preventDefault) e.preventDefault(); return; }
      commit(!(p > 0.5));
    });
    tab.addEventListener('keydown', function (e) {
      var k = e.key || e.keyCode;
      if (k === 'ArrowLeft' || k === 'Left' || k === 37) { commit(true); if (e.preventDefault) e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'Right' || k === 39) { commit(false); if (e.preventDefault) e.preventDefault(); }
    });
    doc.addEventListener('keydown', function (e) {                      // Esc slides the door shut when the focus is inside it
      if ((e.key === 'Escape' || e.keyCode === 27) && p > 0.5 && door.contains(doc.activeElement) && doc.activeElement !== tab) commit(false);
    });

    /* a tiny nudge once, so a first-time visitor sees that the bookmark can be pulled (skipped for reduced motion and when the door was already used) */
    root.setTimeout(function () {
      if (hinted || reduced() || p > 0 || drag || tween) return;
      hinted = true;
      var t0 = Date.now();
      (function frame() {
        if (drag || tween || p > 0.1) return;                          // the person took over: stop
        var k = (Date.now() - t0) / 900;
        if (k >= 1) { apply(0); return; }
        apply(0.06 * Math.sin(Math.PI * k));
        raf(frame);
      })();
    }, 1800);
    return { door: door, tab: tab };
  }

  var api = { init: init, set: set, open: function () { commit(true); }, close: function () { commit(false); }, position: function () { return p; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SchoolDoor = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : this);
