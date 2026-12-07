/* V5UI - NEW file. Two small appearance helpers (no working logic is touched):
   1. Analyze -> the row gets class "seq-run"; css/v5.css then turns the three buttons beside it ("Translation: ...", "Non text contents view", "Test translation")
      gold one after the other, each with a soft left-to-right dissolve, until all three are solid gold with a 3D edge. (The class sits on the ROW, not on the buttons,
      because app.js rewrites the className of the engine chip.)
   2. A thin gold scroll marker on the right edge: the browser's own scroll bar was a strip painted with the plain page colour that the nature / chosen background could not
      reach, so it is switched off (wheel, keys and touch scrolling work as before; the "Top of the screen" link stays). ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document;

  function goldSequence() {
    var row = doc.getElementById('analyzeRow'), btn = doc.getElementById('analyzeBtn');
    if (!row || !btn) return null;
    btn.addEventListener('click', function () { if (row.className.indexOf('seq-run') < 0) row.className += ' seq-run'; });
    return row;
  }

  function scrollMarker() {
    var m = doc.createElement('div'), hideT = null; m.id = 'scrollMark'; m.setAttribute('aria-hidden', 'true'); doc.body.appendChild(m);
    function update() {
      var de = doc.documentElement, vh = root.innerHeight || de.clientHeight, total = Math.max(de.scrollHeight, doc.body.scrollHeight), top = root.pageYOffset || de.scrollTop || 0;
      if (total <= vh + 8) { m.className = ''; return; }
      var head = 76, track = vh - head - 8, h = Math.max(36, track * vh / total), y = head + (track - h) * (top / (total - vh));
      m.style.height = h + 'px'; m.style.top = Math.round(y) + 'px'; m.className = 'on';
      if (hideT) root.clearTimeout(hideT);
      hideT = root.setTimeout(function () { m.className = ''; }, 1100);
    }
    root.addEventListener('scroll', update, { passive: true });
    return m;
  }

  function init() { goldSequence(); scrollMarker(); }
  var api = { init: init, goldSequence: goldSequence };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.V5UI = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : this);
