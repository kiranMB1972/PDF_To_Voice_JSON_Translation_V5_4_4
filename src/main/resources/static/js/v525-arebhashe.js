/* V5.2.5 - NEW file (ES5, old Edge). AREBHASHE (Are Bhashe - the Kannada dialect of Sullia, Dakshina Kannada, and of Kodagu).
   The honest picture: no translator and no voice anywhere speaks Arebhashe (not Edge, not Google, not Azure, not Sarvam), so it cannot be a language
   of its own the way Tulu is (Tulu has Google's free translator behind it). It is added the way it really lives - as a LOCAL FLAVOUR OF KANNADA:
     - a new "Arebhashe" entry in the South Indian accent list for Kannada (server: RegionalAccent.AREBHASHE),
     - a chip "ಅರೆಭಾಷೆ" beside the other language chips: it chooses Kannada + the Arebhashe accent in one click,
     - the page is translated into Kannada as always (same engines, same speed), then the words of the client's own Arebhashe word list
       (config/arebhashe-glossary.properties, served by GET /api/v1/arebhashe/glossary) are swapped in, longest phrases first,
     - the Kannada voice reads it (Arebhashe is written in the Kannada script).
   With an empty word list the page is plain Kannada - the chip says so (5-second message), it never pretends.
   app.js calls ArebhasheGlossary.apply(result) for a translated Kannada page only when the Arebhashe accent is chosen (one guarded line). */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var NAME = 'ಅರೆಭಾಷೆ', entries = [], rx = null, loadedAt = 0, map = {};
  function $(id) { return doc.getElementById(id); }

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function build(list) {
    entries = list || []; map = {};
    entries.forEach(function (e) { if (e && e[0] && map[e[0]] == null) map[e[0]] = e[1]; });
    var keys = Object.keys(map).sort(function (a, b) { return b.length - a.length; });
    rx = keys.length ? new RegExp(keys.map(esc).join('|'), 'g') : null;
  }
  function load(force) {
    if (!force && Date.now() - loadedAt < 30000) return Promise.resolve(entries.length);
    if (!root.fetch) return Promise.resolve(0);
    return root.fetch('/api/v1/arebhashe/glossary').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      loadedAt = Date.now(); build(j && j.entries ? j.entries : []); return entries.length;
    }).catch(function () { loadedAt = Date.now(); return entries.length; });
  }
  /** one pass, longest phrase first; a word already swapped is never swapped again */
  function swap(text) { return rx ? String(text).replace(rx, function (m) { return map[m] != null ? map[m] : m; }) : text; }
  function active() { var t = $('targetSel'), a = $('accentSel'); return !!(t && a && t.value === 'kn' && a.value === 'arebhashe'); }
  function apply(r, force) {
    if (!r || !r.ok || r.same || r.arb || !r.text || (!force && !active())) return r;
    var o = {}; for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) o[k] = r[k];
    o.text = swap(r.text); o.arb = true; o.engine = (r.engine || 'kn') + '+arebhashe';
    return o;
  }

  function fire(el) { var ev; try { ev = new root.Event('change', { bubbles: true }); } catch (e) { ev = doc.createEvent('Event'); ev.initEvent('change', true, true); } el.dispatchEvent(ev); }
  function choose() {
    var t = $('targetSel'); if (!t) return;
    var flash = function (n) {
      if (!root.WNFlash) return;
      root.WNFlash.show({ kind: n ? 'info' : 'warn', title: 'Arebhashe (Sullia / Kodagu)', ms: 8000, hold: false,   /* V5.3.3.3 (owner, 4 Dec 2026: "2 more seconds less"): leaves in a confetti burst after 8 seconds - V5.3.1 was ms: 10000 */
        text: n ? 'Kannada translation + ' + n + ' Arebhashe words from your word list, read by the Kannada voice.'
                : 'No translator speaks Arebhashe - this is KANNADA until an Arebhashe speaker fills config/arebhashe-glossary.properties (Kannada word = Arebhashe word).' });
    };
    load(true).then(flash);
    if (t.value !== 'kn') { t.value = 'kn'; fire(t); }
    var tries = 0, iv = root.setInterval(function () {                // the accent list is refilled by app.js after the language change
      var a = $('accentSel'), has = false, i;
      if (a) for (i = 0; i < a.options.length; i++) if (a.options[i].value === 'arebhashe') has = true;
      if (has) { root.clearInterval(iv); if (a.value !== 'arebhashe') { a.value = 'arebhashe'; fire(a); } mark(); }
      else if (++tries > 40) root.clearInterval(iv);                   // 10 s: the server of an older version has no Arebhashe accent - Kannada stays
    }, 250);
  }

  function mark() { var b = doc.querySelector('.wn-chip-arb'); if (b) b.classList.toggle('lp-pref', active()); }
  function chip() {
    var row = doc.querySelector('#langPacks .lp-row'), sel = $('targetSel');
    if (!row || !sel || row.querySelector('.wn-chip-arb')) return;
    var has = false, i; for (i = 0; i < sel.options.length; i++) if (sel.options[i].value === 'kn') has = true;
    if (!has) return;
    var b = doc.createElement('button'); b.type = 'button'; b.className = 'lp-chip lp-ready wn-chip-hub wn-chip-arb'; b.setAttribute('lang', 'kn'); b.setAttribute('data-code', 'kn-arebhashe');
    b.title = 'Arebhashe (Sullia / Kodagu) - Kannada translation with your Arebhashe word list, read by the Kannada voice';
    var nm = doc.createElement('span'); nm.className = 'lp-name'; nm.textContent = NAME; b.appendChild(nm);
    b.addEventListener('click', choose);
    var after = row.querySelector('.wn-chip-tcy');                     // beside Tulu, its Dakshina Kannada neighbour
    if (after && after.nextSibling) row.insertBefore(b, after.nextSibling); else row.appendChild(b);
  }

  function start() {
    load(true);
    root.setInterval(function () { try { chip(); mark(); } catch (e) { /* a bonus only */ } }, 1500);   // the chip row is built later by lang-packs.js
    doc.addEventListener('change', function (e) { if (e.target && (e.target.id === 'accentSel' || e.target.id === 'targetSel')) { mark(); if (active()) load(false); } }, true);
  }
  root.ArebhasheGlossary = { apply: apply, swap: swap, load: load, _build: build, active: active };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ArebhasheGlossary;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : this);
