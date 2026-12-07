/* V5.0.2 - NEW file (ES5, old Edge). "Translate JSON & speak": the Analyze boards (Original / Reading now) are dimmed + locked, and the
   "JSON preview" + "JSON text" boards hover in front of them, the Analyze boards peeking out above and at both sides.
   HTML/CSS/JS only: no service, no existing script or board is changed - the Analyze boards keep updating behind. Back: the "Analyze boards" chip, a real click on Analyze, or a new file. */
(function (root) {
  'use strict';
  var doc = root.document, PEEK = 58, timer = null;
  function $(id) { return doc.getElementById(id); }
  function boards() { var l = doc.querySelectorAll('.two.signboards'), i; for (i = 0; i < l.length; i++) if (!/json-boards/.test(l[i].className)) return l[i]; return null; }
  function jsonBoards() { return doc.querySelector('.jsonbox.json-boards'); }
  function place() {
    var a = boards(), j = jsonBoards(); if (!a || !j) return;
    if (!doc.body.classList.contains('json-float')) { j.style.marginTop = ''; return; }
    var h = a.offsetHeight, peek = Math.min(PEEK, Math.max(0, h - 20));
    j.style.marginTop = (-(h - peek)) + 'px';                      /* the JSON boards sit over the Analyze boards, the top strip stays visible */
  }
  function on() {
    if (!boards() || !jsonBoards()) return;
    doc.body.classList.add('json-float'); place();
    if (!timer) timer = root.setInterval(place, 600);                /* the boards change height while text arrives */
  }
  function off() {
    doc.body.classList.remove('json-float'); place();
    if (timer) { root.clearInterval(timer); timer = null; }
  }
  function init() {
    var jb = $('jsonTransBtn'), an = $('analyzeBtn'), f = $('pdfFile'), j = jsonBoards();
    if (jb) jb.addEventListener('click', function () { on(); }, true);                                   /* capture: runs first, changes nothing else */
    if (an) an.addEventListener('click', function (e) { if (e.isTrusted !== false) off(); }, true);      /* a real Analyze click; the automatic one from the JSON button is not "trusted" */
    if (f) f.addEventListener('change', off, true);
    if (j) {
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'json-float-back'; b.textContent = 'Analyze boards';
      b.title = 'Bring the Analyze boards (Original / Reading now) back to the front'; b.addEventListener('click', off);
      j.insertBefore(b, j.firstChild);
    }
    root.addEventListener('resize', place);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  root.PDFVOICE_jsonFloat = { on: on, off: off };
})(window);
