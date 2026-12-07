/* DeepFemale (V5.0.1) - NEW file. The "Deep Voiced Female" button in the top line (beside Screen / Check voices / Games / Messages).
   It is a COMBO with the Audience "Adults (18+)": the two are only used together, never one alone.
     - pressing the button sets Audience = Adults (18+) (the usual "18 or older" question comes first) and Style = Deep Voiced Female (slow, low, passionate);
     - choosing Adults (18+) in the Audience list turns the button on as well;
     - leaving Adults (another audience) turns it off; pressing it again (while on) goes back to the first audience of the list (Students).
   The button is disabled when this edition has no Adults (18+) mode, or when the school admin switched the combo off (Admin screen -> Deep Voiced Female).
   The style itself lives in app.js (CALM_STYLES.deepfemale) and is not in the Style list on its own. ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, enabled = true, btn = null;
  function $(id) { return doc.getElementById(id); }
  function fire(el) { var e; try { e = new Event('change', { bubbles: true }); } catch (x) { e = doc.createEvent('Event'); e.initEvent('change', true, true); } el.dispatchEvent(e); }
  function has(sel, v) { if (!sel) return false; for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === v) return true; return false; }
  function available() { return enabled && has($('audienceSel'), 'adults') && has($('styleSel'), 'deepfemale'); }
  function isOn() { var a = $('audienceSel'), s = $('styleSel'); return !!(a && s && a.value === 'adults' && s.value === 'deepfemale'); }
  function setStyle(v) { var s = $('styleSel'); if (s && s.value !== v && has(s, v)) { s.value = v; fire(s); } }

  function draw() {
    if (!btn) return;
    var ok = available(), on = ok && isOn();
    btn.disabled = !ok;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = !enabled ? 'Switched off by the school admin (Admin screen)' : !has($('audienceSel'), 'adults') ? 'This edition has no Adults (18+) mode'
      : on ? 'On: Adults (18+) with the Deep Voiced Female narrator - press to go back' : 'Deep Voiced Female narrator - turns on Adults (18+) with it (asks if you are 18 or older)';
  }

  function press() {
    var a = $('audienceSel'); if (!a || !available()) return;
    if (isOn()) {                                                        // off again: the first audience of the list (Students) - app.js picks its style
      for (var i = 0; i < a.options.length; i++) if (a.options[i].value !== 'adults') { a.value = a.options[i].value; fire(a); break; }
    } else if (a.value === 'adults') setStyle('deepfemale');
    else { a.value = 'adults'; fire(a); }                                // app.js asks "18 or older" first; when it is refused the list goes back and nothing turns on
    draw();
  }

  /* runs after app.js's own Audience handler (registered later): Adults -> the deep female style; anything else -> app.js already set that audience's style */
  function onAudience() {
    var a = $('audienceSel'); if (!a) return;
    if (a.value === 'adults' && available()) setStyle('deepfemale');
    else { var s = $('styleSel'); if (s && s.value === 'deepfemale') setStyle('warm'); }
    draw();
  }

  function loadFlags(detail) {
    function apply(j) {
      enabled = !(j && j.deepFemaleAdults === false);
      if (!enabled && isOn()) setStyle('warm');                           // the admin switched it off while it was on: keep Adults, plain warm voice
      draw();
    }
    if (detail) { apply(detail); return; }
    if (root.fetch) root.fetch('/api/v1/features').then(function (r) { return r.ok ? r.json() : null; }).then(apply).catch(function () { /* older server: enabled */ });
  }

  function init() {
    var box = doc.querySelector('.gamesbox'); if (!box || $('deepFemaleBtn')) return;
    btn = doc.createElement('button'); btn.type = 'button'; btn.id = 'deepFemaleBtn'; btn.className = 'vd-top'; btn.textContent = '🎙 Deep Voiced Female';
    var after = $('msgTopBtn') || $('gamesSel');
    if (after && after.parentNode === box) box.insertBefore(btn, after.nextSibling); else box.appendChild(btn);
    btn.addEventListener('click', press);
    var a = $('audienceSel'), s = $('styleSel');
    if (a) a.addEventListener('change', onAudience);
    if (s) s.addEventListener('change', function () { draw(); });
    doc.addEventListener('wn-features', function (e) { loadFlags(e && e.detail); });
    loadFlags(); root.setInterval(function () { loadFlags(); }, 30000); root.setInterval(draw, 1500);   // the edition / lists may change after start
    draw();
  }
  var api = { init: init, isOn: isOn, available: available, _setEnabled: function (v) { enabled = v; draw(); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DeepFemale = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : this);
