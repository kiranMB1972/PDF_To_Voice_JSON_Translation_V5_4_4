/* V5.2.5 round 2 - NEW file (ES5, old Edge). Choosing "Nature screen - HD" or "Nature screen - IT tool Bubbles" under Screen settings now changes THIS window's
   background at once (like "Classic blue" / "Plain Color") instead of taking over the whole screen (the old behaviour, "Watch the nature screen", is still
   there on the gold button at the bottom left). screen-theme.js is NOT changed: this file wraps the drop-down's change handler, undoes the full-screen
   take-over it does, and keeps the panel open. The still picture behind the reader is free (css/v525-look.css); the moving scene starts only when the PC is idle (v52-saver.js). */
(function (root) {
  'use strict';
  var doc = root.document;
  function wrap(sel) {
    var old = sel.onchange; if (!old || sel.__wnNat) return; sel.__wnNat = true;
    sel.onchange = function () {
      var r = old.apply(this, arguments);
      var b = doc.body, p = doc.getElementById('stPanel'), btn = doc.getElementById('stPlay');
      if (b && /\bst-play\b/.test(b.className) && btn && btn.onclick) btn.onclick();           // OLD: the full-screen "play" mode was switched on here - switch it off again
      if (p && (this.value === 'nature' || this.value === 'bubbles')) p.hidden = false;        // OLD: p.hidden = true - stays open, like the colour choices
      return r;
    };
  }
  function init() {
    var n = 0, t = root.setInterval(function () { var s = doc.getElementById('stMode'); if (s) { root.clearInterval(t); wrap(s); } else if (++n > 40) root.clearInterval(t); }, 250);
  }
  var api = { init: init, wrap: wrap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WNNature = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init(); }
})(typeof window !== 'undefined' ? window : this);
