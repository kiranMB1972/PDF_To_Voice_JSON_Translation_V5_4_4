/* V5.3.1 - SILENT BACKGROUND TRANSLATION (own file). The "Translate all pages in background" button is gone; its work now happens by itself, without a word on the screen:
   when "Translate JSON & speak" has finished its first pages and the voice is reading, the remaining pages are translated quietly one after the other (app.js hook
   silentBackground). Only the button's busy state is watched (every 700 ms, only while a JSON run is on); nothing here touches the button or its logic. ES5. */
(function (root) {
  'use strict';
  var doc = root.document, wasBusy = false, timer = null;
  function st() { var h = root.PDFVOICE_hooks; try { return h && h.state ? h.state() : null; } catch (e) { return null; } }
  function log(t) { try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('Background', t, 'info'); } catch (e) { /* optional */ } }
  function tick() {
    var s = st(); if (!s) return;
    if (s.jsonBusy) { wasBusy = true; return; }
    if (wasBusy) {                                                   // the JSON run just ended: the quiet translation of the rest starts
      wasBusy = false; root.clearInterval(timer); timer = null;
      try { if (root.PDFVOICE_hooks.silentBackground && root.PDFVOICE_hooks.silentBackground()) log('The remaining pages are being translated quietly in the background.'); } catch (e) { /* never harms reading */ }
    }
  }
  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#jsonTransBtn') : null;
    if (t && !timer) { wasBusy = false; timer = root.setInterval(tick, 700); root.setTimeout(function () { if (timer && !wasBusy) { root.clearInterval(timer); timer = null; } }, 15000); }
  }, true);
})(window);
