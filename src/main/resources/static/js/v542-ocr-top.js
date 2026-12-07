/* V5.4.2 - NEW file (ES5, old Edge). THE OCR BUTTON ON TOP OF "ORIGINAL" (owner, 4 Dec 2026, screenshots 15:40):
   "Stop hoarding the OCR button 'Read this page by picture' with messages - it is hard to find and click. Move it to the top side of the Original panel. After
    the click, move the screen up so the Original / preview panels show properly (or go to the top of the screen, slowly)."
   app.js still builds its picture-page card with the same buttons (#ocrPageBtn, and #ocrAllBtn when several pages need it) and the same click handlers; this
   file only MOVES those buttons into #ocrTopSlot in the "Original" heading, and empties the slot when the page shown has no such card. A click glides the
   page to the top, where the button and both panels are fully in view (the player bar never covers them there).
   Reads / moves elements only: the OCR service calls, the language choice (hidden list #ocrLangSel) and the reader are unchanged. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  function $(id) { return doc.getElementById(id); }

  function sync() {
    var slot = $('ocrTopSlot'), orig = $('origPanel'); if (!slot || !orig) return;
    var card = orig.querySelector('.ocr-card');
    if (!card) { if (slot.firstChild) slot.innerHTML = ''; slot.hidden = true; return; }
    var row = card.querySelector('.ocr-row');
    var btns = row ? row.querySelectorAll('#ocrPageBtn, #ocrAllBtn') : [];
    if (!btns.length) return;                                                  // already moved (the card in the panel is the same one)
    slot.innerHTML = '';                                                       // a new card: its new buttons replace the old ones
    for (var i = 0; i < btns.length; i++) slot.appendChild(btns[i]);
    slot.hidden = false;
  }
  function toTop() {
    root.setTimeout(function () {
      try { root.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { try { root.scrollTo(0, 0); } catch (e2) { /* ignore */ } }
    }, 60);
  }

  function init() {
    var orig = $('origPanel');
    if (orig && root.MutationObserver) {
      var pend = 0;
      new root.MutationObserver(function () { if (pend) return; pend = root.setTimeout(function () { pend = 0; sync(); }, 0); }).observe(orig, { childList: true, subtree: true });
    }
    doc.addEventListener('click', function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest('#ocrPageBtn, #ocrAllBtn, #ocrBannerBtn')) toTop();
    }, false);
    sync();
  }
  root.WNOcrTop = { sync: sync };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
