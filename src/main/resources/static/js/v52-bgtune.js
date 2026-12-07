/* V5.2 - NEW file (ES5). Crisper look for the owner's "Nature screen - IT tool bubbles" page WITHOUT editing that 6 MB file: when its frame has loaded,
   a small style is added inside it (same-origin): the garden picture is drawn with high-quality scaling and a little more clarity, the soft seam where the
   garden meets the pool is blended, and the empty strip at the right edge is filled by stretching the scene to the full width. Removing this file's
   <script> tag in index.html gives back the exact old look. Only used for the bubbles frame; for the new nature scene it does nothing. */
(function (root) {
  'use strict';
  var CSS = 'html,body{width:100%;margin:0;overflow:hidden}.hero-shell{width:100vw!important;max-width:none!important}' +
    '.garden-img{image-rendering:-webkit-optimize-contrast;image-rendering:high-quality;filter:brightness(1.14) saturate(1.34) contrast(1.14)!important}' +
    '.garden-overlay{background:linear-gradient(180deg,rgba(255,250,190,.22) 0%,rgba(255,255,255,.03) 38%,rgba(255,244,150,.06) 68%,rgba(255,250,190,.2) 100%)!important}' +
    '.pool{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 38%);mask-image:linear-gradient(180deg,transparent 0,#000 38%);background:linear-gradient(180deg,rgba(190,245,255,0) 0%,rgba(150,230,255,.5) 40%,rgba(110,215,160,.55) 100%)!important}';
  root.PDFVOICE_bgTune = function (frame) {
    try {
      if (!frame || !frame.contentDocument || String(frame.getAttribute('data-mode')) !== 'bubbles') return;
      var d = frame.contentDocument; if (d.getElementById('wnHd')) return;
      var s = d.createElement('style'); s.id = 'wnHd'; s.textContent = CSS; d.head.appendChild(s);
    } catch (e) { /* frame not ready - old look stays */ }
  };
})(window);
