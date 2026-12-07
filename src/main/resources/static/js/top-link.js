/* TopLink (V4.4.4.4) - NEW file. A link "Top of the screen" that takes the child back to the top at once, so the scroll bar is not needed.
   It is shown while the "Reading now - <Language>" boxes (section.two) or the "Translate JSON & speak" buttons (section.jsonbox) are on the screen.
   Plain scroll / resize listeners + getBoundingClientRect (no IntersectionObserver: old Edge). ES5. */
(function (root) {
  'use strict';

  /* Is any part of the element inside the visible window? */
  function visible(el, viewH) {
    if (!el || !el.getBoundingClientRect) return false;
    var r = el.getBoundingClientRect();
    return r.bottom > 40 && r.top < viewH - 40 && (r.height > 0 || r.width > 0);
  }

  function jumpTop(win) {
    try { win.scrollTo({ top: 0, left: 0, behavior: 'auto' }); } catch (e) { win.scrollTo(0, 0); }       // 'auto' = instant, no slow animation
    var d = win.document;
    if (d.documentElement) d.documentElement.scrollTop = 0;
    if (d.body) d.body.scrollTop = 0;
  }

  function init(win) {
    win = win || root;
    var doc = win.document, link = doc.getElementById('goTopLink');
    if (!link) return null;
    var zones = [doc.querySelector('section.two'), doc.querySelector('section.jsonbox')], queued = false;
    function update() {
      queued = false;
      var h = win.innerHeight || (doc.documentElement && doc.documentElement.clientHeight) || 700, on = false;
      for (var i = 0; i < zones.length; i++) if (visible(zones[i], h)) { on = true; break; }
      var atTop = (win.pageYOffset || (doc.documentElement && doc.documentElement.scrollTop) || 0) < 80;
      link.hidden = !on || atTop;
    }
    function soon() { if (queued) return; queued = true; (win.requestAnimationFrame || function (f) { return win.setTimeout(f, 50); })(update); }
    link.addEventListener('click', function (e) { e.preventDefault(); jumpTop(win); soon(); });
    win.addEventListener('scroll', soon, { passive: true });
    win.addEventListener('resize', soon);
    win.setInterval(soon, 1500);                                   // the page grows when a PDF is analysed or a page is translated
    update();
    return { update: update, jumpTop: function () { jumpTop(win); } };
  }

  var api = { init: init, visible: visible, jumpTop: jumpTop };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.TopLink = api; if (root.document) init(root); }
})(typeof window !== 'undefined' ? window : this);
