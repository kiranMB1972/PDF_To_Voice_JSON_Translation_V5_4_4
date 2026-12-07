/* V4.4.4.4.1 - ENGINE GATE: an engine whose ID / key is not set on this server is shown DIMMED and cannot be chosen, in the same list where it lives.
 *   Mode list ............ "Translate - Azure Translator"  needs AZURE_TRANSLATOR_KEY (+ region)        (/api/v1/cloud/status)
 *                          "Translate - Sarvam"            needs SARVAM_API_KEY                         (/api/v1/cloud/status)
 *                          "Translate - Ollama", "Orate", "Teach"  need a running Ollama with its model  (/api/v1/translate/status)
 *   Voice engine list .... "Sarvam Bulbul v3 (cloud)"      needs SARVAM_API_KEY
 *   Language list ........ the Coastal Karnataka group (Tulu, Sanskrit, Konkani) needs the language hub with an engine (Azure / Sarvam / Ollama);
 *                          Arabic and Persian need Microsoft Edge's built-in translator OR such a hub engine   (/api/v1/coastal/status)
 *   OCR language lists ... Tesseract languages that are not installed (or no Tesseract at all)               (/api/v1/lang/status)
 * A dimmed entry keeps its place and says in its tooltip which ID to set. If the entry that is chosen right now becomes unusable, the list moves to the
 * free default (Mode: Microsoft Edge, Voice: Edge Natural, Language: Original) - so "Reading the original text ... Selection: French / standard / Denise"
 * style errors can no longer come from an engine that was never set up. Nothing here translates or speaks; app.js is unchanged by it.
 * Statuses are asked again every 60 s and when the window gets the focus back (an ID set meanwhile + restart = the entry lights up by itself). */
(function (root) {
  'use strict';
  var NEED = {
    azure: 'Not set up on this server: set AZURE_TRANSLATOR_KEY (+ AZURE_TRANSLATOR_REGION) in the system environment or config/cloud-secret.properties, then restart.',
    sarvam: 'Not set up on this server: set SARVAM_API_KEY in the system environment or config/cloud-secret.properties, then restart.',
    ollama: 'Not available: Ollama is not running (or its model is missing). Start it with StartTranslationEngine.bat, then press the engine chip.',
    hub: 'Not available: the language hub has no engine. Set AZURE_TRANSLATOR_KEY, SARVAM_API_KEY or start Ollama, then restart the application.',
    arfa: 'Not available: this Edge has no built-in translator and the language hub has no engine (AZURE_TRANSLATOR_KEY / SARVAM_API_KEY / Ollama).',
    ocr: 'Not available: Tesseract OCR (or this language for it) is not installed for the language service - set TESSERACT_BIN / install the language data.'
  };
  var TESS = { eng: 1, kan: 1, tam: 1, tel: 1, mal: 1, urd: 1, hin: 1, mar: 1, san: 1, ara: 1, fas: 1, spa: 1, fra: 1 };
  var state = { azure: null, sarvam: null, ollama: null, hub: null, edge: null, ocr: null, ocrLangs: [] };

  function getJson(url) { return root.fetch(url, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function $(id) { return root.document.getElementById(id); }

  /** Pure rule set (unit-tested): which option values are off, with the reason. */
  function decide(s) {
    var off = { mode: {}, tts: {}, lang: {}, ocr: {} };
    if (s.azure === false) off.mode['translate-azure'] = NEED.azure;
    if (s.sarvam === false) { off.mode['translate-sarvam'] = NEED.sarvam; off.tts.sarvam = NEED.sarvam; }
    if (s.ollama === false) { off.mode['translate-ollama'] = NEED.ollama; off.mode.orate = NEED.ollama; off.mode.teach = NEED.ollama; }
    var hubOk = s.hub === true;                                          // the hub (port 8097) reports its own engines: Azure / Sarvam / Ollama configured there
    if (s.hub !== null && !hubOk) { off.lang.tcy = NEED.hub; off.lang.sa = NEED.hub; off.lang.kok = NEED.hub; }
    if (s.hub !== null && !hubOk && s.edge === false) { off.lang.ar = NEED.arfa; off.lang.fa = NEED.arfa; }
    if (s.ocr === false) off.ocr['*'] = NEED.ocr;
    else if (s.ocr === true && s.ocrLangs.length) {
      Object.keys(TESS).forEach(function (t) { if (s.ocrLangs.indexOf(t) < 0) off.ocr[t] = NEED.ocr; });
    }
    return off;
  }

  function mark(sel, offMap, fallback, all) {
    if (!sel) return;
    var moved = false;
    for (var i = 0; i < sel.options.length; i++) {
      var o = sel.options[i], why = all && o.value ? all : offMap[o.value];
      if (o.value && !why && all === undefined && offMap['*']) why = offMap['*'];
      if (!o.hasAttribute('data-label')) o.setAttribute('data-label', o.textContent);
      if (!o.hasAttribute('data-title')) o.setAttribute('data-title', o.title || '');
      if (why) {
        o.disabled = true; o.classList.add('gate-off'); o.title = why;
        o.textContent = o.getAttribute('data-label').replace(/ – not set up$/, '') + ' – not set up';
      } else if (o.classList.contains('gate-off')) {
        o.disabled = false; o.classList.remove('gate-off'); o.title = o.getAttribute('data-title'); o.textContent = o.getAttribute('data-label');
      }
    }
    var cur = sel.options[sel.selectedIndex];
    if (cur && cur.disabled && fallback != null) {
      for (var k = 0; k < sel.options.length; k++) if (sel.options[k].value === fallback && !sel.options[k].disabled) { sel.selectedIndex = k; moved = true; break; }
      if (moved) { var e; try { e = new Event('change', { bubbles: true }); } catch (x) { e = root.document.createEvent('Event'); e.initEvent('change', true, true); } sel.dispatchEvent(e); }
    }
    return moved;
  }

  function ocrSelect(sel, off) {
    if (!sel) return;
    for (var i = 0; i < sel.options.length; i++) {
      var o = sel.options[i], parts = String(o.value || '').split('+'), why = off['*'] || null;
      if (!why) for (var j = 0; j < parts.length; j++) if (off[parts[j]]) { why = off[parts[j]]; break; }
      if (o.disabled !== !!why) o.disabled = !!why; o.classList.toggle('gate-off', !!why); if (why && o.title !== why) o.title = why;
    }
  }

  function apply() {
    var d = root.document; if (!d) return;
    var off = decide(state);
    mark($('modeSel'), off.mode, 'translate');
    mark($('ttsSel'), off.tts, 'edge');
    mark($('targetSel'), off.lang, 'orig');
    ocrSelect($('ocrLangSel'), off.ocr);
    var ob = $('ocrPageBtn'); if (ob) { ob.classList.toggle('gate-dim', !!off.ocr['*']); ob.title = off.ocr['*'] || ''; }
    var banner = $('ocrBanner'); if (banner) banner.classList.toggle('gate-dim', !!off.ocr['*']);
    var chips = d.querySelectorAll('#langPacks [data-code]');
    for (var c = 0; c < chips.length; c++) { var why = off.lang[chips[c].getAttribute('data-code')]; chips[c].classList.toggle('gate-dim', !!why); if (why) chips[c].title = why; }
  }

  function refresh() {
    var edge = !!(root.EdgeTranslate && root.EdgeTranslate.supported && root.EdgeTranslate.supported());
    return Promise.all([getJson('/api/v1/cloud/status'), getJson('/api/v1/translate/status'), getJson('/api/v1/coastal/status'), getJson('/api/v1/lang/status')]).then(function (r) {
      var cloud = r[0], ol = r[1], hub = r[2], lang = r[3];
      function eng(id) { var e = cloud && (cloud.engines || []).filter(function (x) { return x.id === id; })[0]; return e ? !!e.enabled : (cloud ? false : null); }
      state.azure = eng('azure'); state.sarvam = eng('sarvam');
      state.ollama = ol ? !!ol.available : null;
      /* V5.2.2: a status call that merely FAILS (the hub is busy translating a Sanskrit page, a slow answer, the window regaining focus) must not turn Tulu / Sanskrit / Konkani "off":
         that dimmed the language in use and moved the list back to "Original", which reloaded the page - only these hub languages were hit. The last good answer is kept;
         a first-ever failure still counts as "no engine" as before. */
      state.hub = hub ? (hub.engines || []).some(function (e) { return e.configured; }) : (state.hub === true ? true : false);
      state.edge = edge;
      var ocr = lang && lang.status && lang.status.ocr;
      state.ocr = lang ? !!(lang.available && ocr && ocr.available) : null;
      state.ocrLangs = ocr && ocr.languages ? ocr.languages : [];
      apply();
      return state;
    });
  }

  function start() {
    var d = root.document; if (!d || !root.fetch) return;
    refresh();
    setInterval(refresh, 60000);
    root.addEventListener('focus', function () { refresh(); });
    var pending = null;
    if (root.MutationObserver) {
      new root.MutationObserver(function () { if (pending) return; pending = setTimeout(function () { pending = null; apply(); }, 60); })
        .observe(d.body, { childList: true, subtree: true });                     // new options (language list filled, OCR card shown) are dimmed at once
    }
  }

  var api = { decide: decide, apply: apply, refresh: refresh, state: function () { return state; }, NEED: NEED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.EngineGate = api;
    if (root.document && root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start); else start();
  }
})(typeof window !== 'undefined' ? window : this);
