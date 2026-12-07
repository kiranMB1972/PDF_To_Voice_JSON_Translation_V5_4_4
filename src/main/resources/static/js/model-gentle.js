/* V5.0.2 - gentle model downloads (new file, nothing existing is changed).
   lang-packs.js downloads the missing Edge translator models in a burst; the burst size is read from window.PDFVOICE_PACK_BURST.
   Here: 2 at a time, so filling the (empty) .\language-models folder on a first run never chokes a school PC. Models already on disk are untouched. */
(function (win) {
  'use strict';
  if (win.PDFVOICE_PACK_BURST == null) win.PDFVOICE_PACK_BURST = 2;
})(window);
