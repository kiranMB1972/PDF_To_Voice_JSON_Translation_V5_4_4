/* V5.0.2 - NEW file (ES5, old Edge). "Adults (18+)" is a SPECIAL-PURPOSE audience: it is used ONLY together with the "Deep Voiced Female" style.
   - Audience = Adults (18+): the Style list is locked on "Deep Voiced Female" (no other style can be picked with Adults).
   - Audience = Students / Elders / Youth: every Style EXCEPT "Deep Voiced Female" can be used (that option is switched off for them).
   If the combo is switched off (school admin / edition without it) nothing is locked, exactly as before. No existing script is changed. */
(function (root) {
  'use strict';
  var doc = root.document, MARK = 'data-adults-lock';
  function $(id) { return doc.getElementById(id); }
  function fire(el) { var e; try { e = new Event('change', { bubbles: true }); } catch (x) { e = doc.createEvent('Event'); e.initEvent('change', true, true); } el.dispatchEvent(e); }
  function opt(sel, v) { var i; if (!sel) return null; for (i = 0; i < sel.options.length; i++) if (sel.options[i].value === v) return sel.options[i]; return null; }
  function comboOn(df) { return root.DeepFemale && root.DeepFemale.available ? !!root.DeepFemale.available() : !!df; }
  function lock() {
    var a = $('audienceSel'), s = $('styleSel'); if (!a || !s) return;
    var df = opt(s, 'deepfemale'), adults = a.value === 'adults';
    if (adults && df && comboOn(df)) {
      df.disabled = false;
      if (s.value !== 'deepfemale') { s.value = 'deepfemale'; fire(s); }
      s.disabled = true; s.setAttribute(MARK, '1'); s.title = 'Adults (18+) is used only with the Deep Voiced Female style';
    } else {
      if (s.getAttribute(MARK)) { s.disabled = false; s.removeAttribute(MARK); s.removeAttribute('title'); }
      if (df) { if (!adults && s.value === 'deepfemale') { s.value = 'warm'; fire(s); } df.disabled = !adults; }
    }
  }
  function later() { root.setTimeout(lock, 0); }
  function init() {
    var a = $('audienceSel'), s = $('styleSel');
    if (a) a.addEventListener('change', later);
    if (s) s.addEventListener('change', later);
    root.setInterval(lock, 1000);                                  /* backstop: the lists may change after start, the 18+ question may be answered late */
    lock();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  root.PDFVOICE_adultsLock = { lock: lock };
})(window);
