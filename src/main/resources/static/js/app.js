/* PDF Voice And Games - upload, preview, translate, read aloud with Microsoft Edge Natural voices.
   Speech goes through EdgeSpeech (js/speech.js); everything spoken is the REAL page text or its real translation. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  /* V4.4.4 compat: Promise.prototype.finally is missing in older browsers; this does the same with then(). */
  function always(p, fn) { return p.then(function (v) { fn(); return v; }, function (e) { fn(); throw e; }); }
  var ES = window.EdgeSpeech;
  var speaker = ES.create();
  var flow = Flow.create({ env: Flow.edgeEnv(window) });                           // priority lanes, adaptive parallelism, abort on language change (js/flow.js)
  var tcache = window.TransCache ? window.TransCache.create() : { available: false, get: function () { return Promise.resolve(null); }, put: function () { }, prune: function () { return Promise.resolve(0); }, stats: function () { return { hits: 0, writes: 0 }; } };
  var keep = window.SessionKeep ? window.SessionKeep.create() : null;      // V4.4.4.3: the file and the choices survive a refresh (Ctrl+F5 too)
  /* V4.4.4.5: the person asked for a FRESH START every time - the last PDF, its page and its saved translations must NOT come back when the application is opened again.
     Keeping is switched off (window.PDFVOICE_KEEP_SESSION = true brings the V4.4.4.3 behaviour back); at every start freshStart() empties what an older version kept. */
  var KEEP_SESSION = window.PDFVOICE_KEEP_SESSION === true;
  var cloudSpeaker = window.CloudVoice ? window.CloudVoice.create() : null;      // Sarvam Bulbul v3 (optional, needs a key on the server)
  var voiceRouter = window.VoiceRouter ? window.VoiceRouter.create() : null;     // V4.4: circuit breaker - cloud voice refused -> Edge voice at once
  var packs = null;                                                              // V4.4.2: language chips + download of all Edge models ahead of time (js/lang-packs.js)
  var lastPackLine = '';
  function packLine(code, pct) { if (packs) packs.progress(code, pct); lastPackLine = window.LangPacks ? window.LangPacks.line(code, pct) : 'Getting ' + EdgeTranslate.name(code) + ' ready... ' + pct + '%'; return lastPackLine; }
  function clearPackLine() { if (lastPackLine && $('status').textContent === lastPackLine) status(''); lastPackLine = ''; }       // V4.4.2: the download line never stays on screen after the model is in use

  /* V4.4.3 - coastal languages (Tulu, Sanskrit, Konkani, Arabic, Persian): js/coastal-langs.js. Every call is guarded: without that file the reader behaves exactly as before. */
  var coastalUi = null;
  function coastalOn(code) { return !!window.Coastal && window.Coastal.handles(code); }
  function coastalText(code, text) { return coastalOn(code) ? window.Coastal.forReading(code, text) : text; }
  function coastalInvolved(code) { return !!window.Coastal && (window.Coastal.handles(code) || window.Coastal.handles(st.doc && st.doc.detectedLanguage)); }
  function cloudLangFor(code) { return coastalOn(code) ? window.Coastal.voiceLang(code) : code; }       // the Sarvam voice speaks Kannada / Hindi / Marathi for Tulu, Sanskrit, Konkani

  var EASY_RATE = 0.92;          // V4.4.2: the Speed list is gone - the voice always reads at the former default ("Easy"); Style "Nila" keeps its own slower pace
  var NILA = { rate: 0.88, pitch: 0.98, volume: 0.8 }, WARM = { pitch: 1.1, volume: 1 };
  /* V4.4.4.4.2 - gentle and BEDTIME styles, each clearly different from the next (the old "Warm" 0.92 and "Nila" 0.88 sounded the same).
     What really changes the feel: the SPEED, a PAUSE between sentences (gap, ms) and a SOFTER volume; a lower pitch adds depth on voices that support it.
     The chosen voice (female first) is kept - the style only changes how it reads. */
  var CALM_STYLES = {
    warmer:  { rate: 0.84, pitch: 1.0,  volume: 0.95, gap: 250 },
    /* V5.0.1: "Deeper voice 1" and "Deeper voice 2" are switched off (replaced by the "Deep Voiced Female" + Adults (18+) combo, js/deep-female.js):
    deep1:   { rate: 0.78, pitch: 0.86, volume: 0.9,  gap: 450 },
    deep2:   { rate: 0.72, pitch: 0.76, volume: 0.84, gap: 650 },
    */
    /* V5.0.1 - "Deep Voiced Female": slow, low and passionate (expressive 1.7 = wider rise and fall, longer breaths). Only reachable through the combo button (Adults 18+). */
    /* V5.2.2 SCHOOL EDITION: switched off (private edition only)
    deepfemale: { rate: 0.74, pitch: 0.74, volume: 0.97, gap: 520, expressive: 1.7 },
    */
    bedtime: { rate: 0.66, pitch: 0.88, volume: 0.72, gap: 950 },
    /* V4.4.4.4.2 - more voices of the SAME female narrator (speed, pitch, loudness, pause) for school and for elders */
    lullaby:     { rate: 0.60, pitch: 0.95, volume: 0.62, gap: 1200 },     // very soft and sweet: falling asleep
    mother:      { rate: 0.86, pitch: 1.0,  volume: 0.92, gap: 380 },      // warm and caring, like a mother reading to her child
    storyteller: { rate: 0.92, pitch: 1.1,  volume: 1.0,  gap: 320 },      // expressive: stories with adventure and drama
    leader:      { rate: 1.0,  pitch: 0.9,  volume: 1.0,  gap: 140 },      // confident and inspiring: for youngsters
    clearloud:   { rate: 0.78, pitch: 0.95, volume: 1.0,  gap: 520 }       // clear, strong and loud, slow words: for elders with hearing difficulty
  };
  var ICONS = { TIMEOUT: '\u23F1\uFE0F', FILE_TOO_LARGE: '\uD83D\uDCE6', INVALID_PDF: '\uD83D\uDCC4', PASSWORD_PROTECTED: '\uD83D\uDD12',
                EMPTY_FILE: '\uD83D\uDCED', TOO_MANY_PAGES: '\uD83D\uDCDA', MISSING_FILE: '\uD83D\uDCCE', NETWORK: '\uD83D\uDD0C',
                NO_VOICE: '\uD83D\uDD08', NO_TEXT: '\uD83D\uDDBC\uFE0F', INTERNAL_ERROR: '\uD83D\uDEE0\uFE0F', TRANSLATION_ENGINE_OFFLINE: '\uD83D\uDCA4',
                INFO: '\u2139\uFE0F', EDGE: '\uD83C\uDF10' };

  var st = { jsonRun: 0, jsonOriginal: '', doc: null, page: 0, languages: [], accents: [], catalog: [], trans: {}, inflight: {}, partial: {}, engineUp: null,
             playing: false, run: 0, chunkNow: -1, jumpChunk: -1, readInfo: null, warnedFallback: false,
             fp: null, voiceByLang: {}, seekTimer: null, cloud: null, bgRun: 0, warnedVoice: false,
             loadStart: {}, inflightEpoch: {}, wait: null, escalated: {}, escalation: null };     // V4.4.4.4.1: load-time counter, epoch of each running request, waiting player, hand-off to the server queue

  /* ------------------------------------------------------------ notices */
  function selectionText() {
    var parts = [], l = langByCode(targetCode());
    if (l) parts.push(l.englishName);
    if ($('accentSel') && $('accentSel').value && l) parts.push($('accentSel').value);
    if ($('voiceSel') && $('voiceSel').value) parts.push($('voiceSel').value);
    return parts.join(' / ');
  }
  function setOp(name) { st.op = name; }
  /* Coloured, animated notice (reason, steps, idea) - see visual-errors.js. guide = the catalogue entry the server sent with the error. */
  function notice(sev, code, title, msg, hint, guide) {
    var l = langByCode(targetCode()), f = $('pdfFile') && $('pdfFile').files && $('pdfFile').files[0];
    VisualErrors.render($('notice'), { sev: sev, code: code, title: title, message: msg, hint: hint, op: st.op, guide: guide,
      ctx: { selection: selectionText(), lang: l && l.englishName, langCode: l && l.code, voice: $('voiceSel') && $('voiceSel').value,
             fileMb: f ? Math.round(f.size / 1048576) : null, page: st.doc ? st.page + 1 : null } });
  }
  function clearNotice() { $('notice').hidden = true; }
  function status(t) { $('status').textContent = t || ''; }

  function getJson(url) { return fetch(url).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); }); }
  function parse(res) { return res.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not JSON */ } return { res: res, json: j }; }); }

  /* ------------------------------------------------------------ languages / accents / voices */
  function langByCode(c) { return st.languages.filter(function (l) { return l.code === c; })[0]; }
  function targetCode() { return $('targetSel').value; }                         // 'orig' or a language code
  function detectedCode() { return (st.doc && st.doc.detectedLanguage) || 'en'; }
  /* The language of the text that is really being read for the CURRENT page: the chosen language, or the original only while
     THIS page has no translation. It is worked out from the page every time - nothing "sticks" to English for the next pages. */
  function readLangCode() {
    if (targetCode() === 'orig') return detectedCode();
    var s = st.doc && isReadable(st.page) ? readSource(st.page) : null;
    return s && s.failed ? detectedCode() : targetCode();
  }

  /* ------------------------------------------------------------ cloud engines (Azure / Sarvam) */
  function cloudEngineOf(mode) { return mode === 'translate-azure' ? 'azure' : mode === 'translate-sarvam' ? 'sarvam' : null; }
  function cloudEngineName(id) { return id === 'azure' ? 'Azure Translator' : 'Sarvam'; }
  var FALLBACK_VOICE_LANGS = ['kn', 'ta', 'te', 'ml', 'hi', 'mr', 'en'];
  /* V4.4.2: true only when the server has told us that Sarvam has NO key (then the Edge voice reads at once and the page says why). */
  function sarvamKeyMissing() {
    var e = st.cloud && (st.cloud.engines || []).filter(function (x) { return x.id === 'sarvam'; })[0];
    return !!(e && !e.enabled);
  }
  function loadCloudStatus() {
    return getJson('/api/v1/cloud/status').then(function (s) { st.cloud = s; if (voiceRouter) voiceRouter.applyServer(s && s.voiceBreaker); return s; }).catch(function () { return null; });
  }
  function cloudVoiceActive(langOverride) {
    if ($('ttsSel').value !== 'sarvam' || !cloudSpeaker || !cloudSpeaker.supported()) return false;
    if (sarvamKeyMissing()) return false;
    if (voiceRouter && !voiceRouter.peek()) return false;                          // paused after a refusal: Edge until the cool-down ends
    var langs = (st.cloud && st.cloud.sarvamVoiceLanguages) || FALLBACK_VOICE_LANGS;
    return langs.indexOf(cloudLangFor(langOverride || readLangCode())) >= 0;
  }
  /* Cloud engines answer many requests at once; Edge's translator and a local Ollama must be asked one at a time. */
  function maxParallelNow() { return cloudEngineOf(engineMode()) || isAuto() ? Math.max(2, Math.min(4, (st.cloud && st.cloud.maxParallel) || 4)) : 1; }
  function prefetchN() { return cloudEngineOf(engineMode()) || isAuto() ? 4 : 1; }
  function nextPages(n) { var out = [], i = st.page; while (out.length < n) { i = firstReadable(i + 1, 1); if (i < 0) break; out.push(i); } return out; }

  /* ------------------------------------------------------------ V4.4.4.4 - NEW helpers (gender of voices, gender of the narration, automatic cloud mode). Nothing above or below is removed. */
  var VG = window.VoiceGender || null;                    // js/voice-gender.js
  /* the gender of the voice in the Voice list: the catalogue says it; otherwise the name table; otherwise female (the default of every language) */
  function wantGender() {
    var sel = $('voiceSel'), o = sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
    return (o && o.getAttribute('data-gender')) || (o && VG && VG.genderOfShort(o.value)) || 'female';
  }
  function genderArrange(sel, keep) {                      // marks every option female / male, female first, first female selected unless the person already chose
    if (!VG || !sel) return;
    var meta = {};
    (st.catalog || []).forEach(function (v) { if (v.gender === 'female' || v.gender === 'male') meta[v.name.split('-')[2].replace('Neural', '')] = v.gender; });
    VG.arrange(sel, meta, keep);
  }
  function genderExtras(sel, code, list) {                 // voices the browser really has for this language (Indian locale) that the catalogue does not list
    if (!VG || !speaker.supported()) return;
    var shorts = list.map(function (v) { return v.name.split('-')[2].replace('Neural', ''); });
    VG.extraInstalled(speaker.voices(), code, shorts, localesFor(code)).forEach(function (e) {
      var op = document.createElement('option'); op.value = e.value; op.textContent = e.label; if (e.gender) op.setAttribute('data-gender', e.gender); sel.appendChild(op);
    });
  }
  /* narration gender (js/gender-anchor.js): learnt once per document, applied to the text that goes to the translator - never to the text shown as "Original" */
  function genderMap() {
    if (!window.GenderAnchor || window.PDFVOICE_GENDER_ANCHOR === false || !st.doc || detectedCode() !== 'en') return null;
    if (st.genderDoc !== st.doc.documentId) {
      st.genderDoc = st.doc.documentId;
      try { st.genderMap = window.GenderAnchor.build(st.doc.pages.map(function (p) { return p.readable && p.blocks[0] ? p.blocks[0].content : ''; })); } catch (e) { st.genderMap = null; }
    }
    return st.genderMap && Object.keys(st.genderMap).length ? st.genderMap : null;
  }
  /* V5.3: + split-word pre-clean (js/v53-splitwords.js) - "y o ur" -> "your" for the TRANSLATOR only; the Original panel keeps pageText(i) as it is. Old start: var t = pageText(i), m = genderMap(); */
  function anchoredText(i) { var t = pageText(i), m = genderMap(); if (window.WNSplitWords) { try { t = window.WNSplitWords.fix(t); } catch (e0) { t = pageText(i); } } if (!m) return t; try { return window.GenderAnchor.apply(t, m); } catch (e) { return t; } }
  /* V4.4.4.4 (round 2) - a cloud Mode (Azure / Sarvam) whose key is missing or which cannot answer no longer leaves the child with the ORIGINAL English text ("Reading the original text"):
     the page is translated by the Edge translator on this PC instead, one calm notice says so, and the Mode list is left exactly as the person set it. */
  function cloudUnusable(ce) { return !!(st.cloud && st.cloud.engines && !cloudEnabled(ce)); }       // the server says: no key
  function cloudFailCode(c) { return /^CLOUD_/.test(c || '') || c === 'NETWORK'; }
  function edgeInstead(i, code, signal, ce, why) {
    if (st.cloudInsteadFor !== ce) {
      st.cloudInsteadFor = ce;
      notice('info', 'CLOUD_KEY_MISSING', cloudEngineName(ce) + ' is not available - the Edge translator is used instead', why || (cloudEngineName(ce) + ' has no working key on this server.'),
             'Nothing to do: the pages are translated on this PC. To use ' + cloudEngineName(ce) + ' put its key in config/cloud-secret.properties and restart; or set Mode to "Translate - Microsoft Edge".');
      hideAutoNotice(6000);
    }
    return edgePage(i, code, signal).then(function (r) { if (r && r.ok) r.engine = 'edge-translator'; return r; });
  }
  function anchorTag() { return genderMap() ? 'ga1' : ''; }       // saved pages made before the anchoring (wrong gender) are never used again for such a document

  /* House rule: Indian languages (and English) are read with Indian accents only. V4.4.4 round 2: Spanish is read with the voices of SPAIN (es-ES) and French with
     the voices of FRANCE (fr-FR), male and female - nothing else about the accent rules changed. */
  var NATIVE_ACCENT = { es: 1, fr: 1 };
  function voiceLangFor(code) {
    if (coastalOn(code)) return window.Coastal.voiceLang(code);           // Tulu / Sanskrit / Konkani -> Kannada, Hindi or Marathi voice; Arabic / Persian -> the Urdu (India) voice: Indian accents only
    return code;
  }

  /* V4.4.4.4.2 - ENGLISH IS READ WITH A SOUTH INDIAN ACCENT ONLY: the South Indian Natural voices (Kannada Sapna / Gagan, Tamil, Telugu, Malayalam) read English text,
     numbers included, with their own South Indian accent; the Indian English voices (Neerja / Prabhat) stay as a choice. A foreign voice (en-US, en-GB ...) is NEVER used -
     not even when no Indian voice is installed (the page then says which voice to get). Switch back: window.PDFVOICE_EN_SOUTH = false. */
  var SOUTH_EN = ['kn-IN', 'ta-IN', 'te-IN', 'ml-IN'];
  /* V5.3.0 - STRICT SOUTH INDIAN ACCENT FOR EVERY LANGUAGE (owner's rule, Dec 1 2026): Spanish and French are now read like English - by the South Indian HD voices
     (Kannada / Tamil / Telugu / Malayalam), never by the voices of Spain / France; and no language falls back to a foreign-accent voice any more (allowOtherAccent off).
     The Indian languages keep their own Indian (-IN) voices; Arabic / Persian keep the Urdu (India) voice; Sanskrit the Hindi voice; Tulu / Konkani / Arebhashe the Kannada voice.
     Back to the V4.4.4.4 Spain / France accents: window.PDFVOICE_SOUTH_ONLY = false.  Old line:
  function southEnglish(code) { return code === 'en' && window.PDFVOICE_EN_SOUTH !== false; } */
  function southOnly() { return window.PDFVOICE_SOUTH_ONLY !== false; }
  /* V5.3.1 - ROLLBACK (owner's rule, Dec 2 2026): Spanish and French are NOT read by the South Indian voices any more - they keep their ORIGINAL Spain / France accents
     (Elvira, Alvaro, Ximena / Denise, Henri, Eloise). Only English is read with a South Indian accent. Arabic, Persian and Urdu keep the Indian accent, unchanged.
     V5.3.0 line, kept for reference:
  function southEnglish(code) { return (code === 'en' && window.PDFVOICE_EN_SOUTH !== false) || (southOnly() && (code === 'es' || code === 'fr')); } */
  function southEnglish(code) { return code === 'en' && window.PDFVOICE_EN_SOUTH !== false; }
  /* V4.4.4.4.2 - the accent of English follows the REGION of the PDF's language: a Hindi / Urdu PDF read in English sounds North Indian, a Marathi PDF West Indian (the voice of that
     language reads the English), everything else South Indian. Other regions (East / North-East) join by adding a row here when their language joins the list. Spanish / French keep Spain / France. */
  var EN_REGION = { hi: ['hi-IN', 'North Indian'], ur: ['ur-IN', 'North Indian'], pa: ['pa-IN', 'North Indian'], mr: ['mr-IN', 'West Indian'], gu: ['gu-IN', 'West Indian'],
                    bn: ['bn-IN', 'East Indian'], as: ['as-IN', 'East Indian'], or: ['or-IN', 'East Indian'] };
  function enRegion() { return EN_REGION[(st.doc && st.doc.detectedLanguage) || ''] || null; }
  function enLocales() { var r = enRegion(); return r ? [r[0]].concat(SOUTH_EN) : SOUTH_EN.slice(); }
  function localesFor(code) {
    var l = langByCode(code), base = l ? l.voiceLocales.slice() : [code];
    if (southEnglish(code)) { var enl = enLocales(); base = enl.concat(base.filter(function (x) { return enl.indexOf(x) < 0; })); }
    if (targetCode() !== 'orig' && code === targetCode()) {
      var a = st.accents.filter(function (x) { return x.code === $('accentSel').value; })[0];
      if (a && !southEnglish(code)) { a.voiceLocales.forEach(function (x, i) { var k = base.indexOf(x); if (k >= 0) base.splice(k, 1); base.splice(i, 0, x); }); }
    }
    return base;
  }

  function fillTargets() {
    var sel = $('targetSel'); sel.innerHTML = '';
    var o = document.createElement('option'); o.value = 'orig'; o.textContent = 'Original language (no translation)'; sel.appendChild(o);
    var groups = {};
    st.languages.forEach(function (l) {
      var label = l.familyLabel || l.family;
      var g = groups[label] || (groups[label] = document.createElement('optgroup')); g.label = label;
      var op = document.createElement('option'); op.value = l.code; op.textContent = l.englishName + ' - ' + l.nativeName; g.appendChild(op);
    });
    Object.keys(groups).forEach(function (k) { sel.appendChild(groups[k]); });
  }

  function fillAccents() {
    var sel = $('accentSel'); sel.innerHTML = '';
    var code = targetCode();
    $('accentWrap').style.display = $('modeWrap').style.display = code === 'orig' ? 'none' : '';
    if (code === 'orig') { st.accents = []; return Promise.resolve(); }
    if (coastalOn(code)) { st.accents = []; $('accentWrap').style.display = 'none'; return Promise.resolve(); }      // no regional accents for the coastal languages
    return getJson('/api/accents?langCode=' + encodeURIComponent(code)).then(function (list) {
      st.accents = list;
      list.forEach(function (a) { var op = document.createElement('option'); op.value = a.code; op.textContent = a.displayName + ' - ' + a.description; sel.appendChild(op); });
      $('accentWrap').style.display = list.length > 1 ? '' : 'none';              // English / Spanish / French: standard only
    }).catch(function () { st.accents = []; });
  }

  function fillVoices() {
    var sel = $('voiceSel'), code = voiceLangFor(readLangCode());
    if (cloudVoiceActive()) {
      var key = 'sarvam:' + code, prev = st.voiceByLang[key] || sel.value; sel.innerHTML = '';
      ((st.cloud && st.cloud.sarvamSpeakers) || ['priya', 'roopa', 'shubh']).forEach(function (n) { var o = document.createElement('option'); o.value = n; o.textContent = n + ' - Sarvam Bulbul v3'; sel.appendChild(o); });
      for (var q = 0; q < sel.options.length; q++) if (sel.options[q].value === prev) sel.value = prev;
      genderArrange(sel, prev);                                       // V4.4.4.4: female speakers first, marked
      updateVoiceInfo(); return;
    }
    var previous = st.voiceByLang[code] || sel.value; sel.innerHTML = '';
    var list = st.catalog.filter(function (v) { return v.lang.split('-')[0] === code; });
    if (southEnglish(code)) list = st.catalog.filter(function (v) { return enLocales().indexOf(v.lang) >= 0; }).map(function (v) {     // V4.4.4.4.2: Indian voices read English (accent follows the PDF's region)
      var rg = enRegion(), area = rg && v.lang === rg[0] ? rg[1] : 'South Indian';
      return { name: v.name, lang: v.lang, gender: v.gender, label: v.label.replace(/ - (\w+) \(India\)$/, ' - ' + (code === 'en' ? 'English' : ((langByCode(code) || {}).englishName || code)) + ', ' + area + ' accent ($1 voice)') };   /* V5.3.0: Spanish / French too (was always 'English') */
    }).concat(list);
    var locales = localesFor(code);
    list.sort(function (a, b) { var x = locales.indexOf(a.lang), y = locales.indexOf(b.lang); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
    if (!list.length) { var n = document.createElement('option'); n.value = ''; n.textContent = 'Automatic'; sel.appendChild(n); }
    list.forEach(function (v) { var op = document.createElement('option'); op.value = v.name.split('-')[2].replace('Neural', ''); op.textContent = v.label; sel.appendChild(op); });
    genderExtras(sel, code, list);                                     // V4.4.4.4: more voices the browser really has for this language
    if (previous) { for (var k = 0; k < sel.options.length; k++) if (sel.options[k].value === previous) sel.value = previous; }   // keep the user's choice
    genderArrange(sel, previous);                                       // V4.4.4.4: female voices first, each marked; the first female voice is the default until the person chooses
    updateVoiceInfo();
  }

  /* V5.3.3.3 - voices that never start on this PC (kept in the browser, 7 days, 2 misses): see voicePlan. Offline misses are not counted (an online voice needs internet). */
  var SILENT_KEY = 'wn.silentVoices', SILENT_MS = 7 * 24 * 3600 * 1000;
  function silentMap() { try { return JSON.parse(localStorage.getItem(SILENT_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function silentVoice(v) { var m = silentMap()[v && v.name]; return !!(m && m.n >= 2 && Date.now() - m.at < SILENT_MS); }
  function noteSilentVoice(v) {
    try { var m = silentMap(), e = m[v.name]; if (!e || Date.now() - e.at >= SILENT_MS) e = { n: 0, at: 0 }; e.n++; e.at = Date.now(); m[v.name] = e; localStorage.setItem(SILENT_KEY, JSON.stringify(m)); } catch (x) { /* a bonus only */ }
  }
  /* The voice plan for whatever is about to be read: chosen voice first, other voices of the language as fall-backs. */
  function voicePlan(langOverride) {
    var code0 = voiceLangFor(langOverride || readLangCode()), locales = localesFor(code0), names = [];
    if (cloudVoiceActive(langOverride)) {                         // the list shows Sarvam speakers: the Edge voice (used if the cloud voice fails) comes from the catalogue
      st.catalog.filter(function (v) { return v.lang.split('-')[0] === code0; }).forEach(function (v) { names.push(v.name.split('-')[2].replace('Neural', '')); });
    } else {
      var chosen = $('voiceSel').value; if (chosen) names.push(chosen);
      $('voiceSel').querySelectorAll('option').forEach(function (o) { if (o.value && names.indexOf(o.value) < 0) names.push(o.value); });
    }
    var indian = locales.length > 0 && locales.every(function (l) { return /-in$/i.test(l); });     // es-ES / fr-FR are NOT Indian: no Indian-only filter for them
    if (VG) names = VG.expandNames(names);   // V4.4.4.4: Edge may show the voice by its native-script name ("ಸಪ್ನಾ"), so "Sapna" never matched and the male voice won - the native spellings are looked for too
    var pick = ES.pickVoice(speaker.voices(), { locales: locales, names: names, indianOnly: indian, allowOtherAccent: indian && code0 !== 'en' && !southOnly() });   /* V5.3.0: never a foreign accent (was: allowOtherAccent: indian && code0 !== 'en') */   // V4.4.4.4.2: English never falls back to a foreign accent
    var cands = pick.candidates, vox = pick.voice;
    if (VG && cands.length > 1) { cands = VG.preferGender(cands, wantGender(), VG.classifier(speaker.voices())); vox = cands[0]; }   // V4.4.4.4: the chosen gender first; another voice of the same gender takes over first
    /* V5.3.3.3 - SILENT VOICES (owner's test: of the 9 Hindi HD voices Edge lists, only Swara and Madhur speak - Ananya, Arjun, Aarti ... never start). A voice that could not
       start twice on this PC goes to the END of the list for 7 days, so the next page starts at once with a voice that works instead of waiting for the no-start timer. */
    if (cands.length > 1) { var okV = cands.filter(function (v) { return !silentVoice(v); }); if (okV.length) { cands = okV.concat(cands.filter(silentVoice)); vox = cands[0]; } }
    return { locales: locales, voice: vox, fallbacks: cands.slice(1, 4), exact: pick.exact && vox === pick.voice, otherAccent: !!pick.otherAccent };
  }

  function shortVoice(n) { var m = /^(?:Microsoft\s+)?([^\s]+)/.exec(String(n || '')); return m ? m[1] : String(n || ''); }
  function updateVoiceInfo() {
    var info = $('voiceInfo'); info.title = '';
    if (cloudVoiceActive()) { info.textContent = 'Voice: Sarvam Bulbul v3 - ' + $('voiceSel').value + ' (cloud voice; the Edge voice takes over if it is unavailable)'; return; }
    if (!speaker.supported()) { info.textContent = 'This browser cannot speak. Open the app in Microsoft Edge.'; return; }
    if (!speaker.voices().length) { info.textContent = 'Loading voices...'; return; }
    var plan = voicePlan(), langName = (langByCode(voiceLangFor(readLangCode())) || { englishName: readLangCode() }).englishName;
    var mapped = voiceLangFor(readLangCode()) !== readLangCode() ? ' (' + (langByCode(readLangCode()) || { englishName: readLangCode() }).englishName + ' text is read with the Indian English voice - Indian accents only)' : '';
    if (plan.voice && plan.otherAccent) info.textContent = 'No Indian-accent ' + langName + ' voice is installed on this PC - the ' + langName + ' voice ' + plan.voice.name + ' reads instead.';
    else if (plan.voice && plan.exact) info.textContent = 'Voice: ' + plan.voice.name + mapped;
    else if (plan.voice) { info.textContent = ''; info.title = 'Closest installed ' + langName + ' voice: ' + plan.voice.name + ' (the chosen Natural voice is not listed by this browser - see "Check voices"; for a female voice use Voice engine: Sarvam Bulbul v3)'; }   // V4.4.4.4: the long text is no longer shown on the page (the player buttons move up, no scrolling); it is the tooltip of this line. Was: info.textContent = 'Closest installed ...'
    else info.textContent = 'No ' + langName + ' voice is installed in this browser. Use Microsoft Edge (free Natural voices) - its free Natural voices load when you are online.';
    if (plan.voice && voiceLangFor(readLangCode()) === 'fa' && /^fa/i.test(plan.voice.lang || '')) {        // V4.4.4.4.2: "Shamma - Persian (India)" - the name asked for; the Edge voice behind it in the tooltip
      var opt = $('voiceSel').options[$('voiceSel').selectedIndex];
      info.textContent = 'Voice: ' + (opt ? opt.textContent.replace(/^[^A-Za-z]+/, '') : 'Shamma - Persian (India)'); info.title = 'Microsoft Edge voice: ' + plan.voice.name;
    }
    if (plan.voice && info.textContent && southEnglish(voiceLangFor(readLangCode())) && /^(kn|ta|te|ml)-/i.test(plan.voice.lang || '')) info.textContent += '  -  reads English with a South Indian accent';   // V4.4.4.4.2
    if (st.voiceFallbackNote && !cloudVoiceActive()) info.textContent += '  |  ' + st.voiceFallbackNote;
    if ($('ttsSel').value === 'sarvam') {
      var vr = voiceRouter && voiceRouter.snapshot();
      if (sarvamKeyMissing()) info.textContent += '  |  Sarvam Bulbul v3 is not activated: no Sarvam key on the server. Put it in config/cloud-secret.properties (sarvam.api-key=...) and restart - the Edge voice reads meanwhile.';
      else if (vr && vr.provider === 'EDGE') info.textContent += '  |  Cloud voice paused (' + vr.reason + ') - the Edge voice is used; the cloud voice is tried again in about ' + Math.max(1, Math.round(vr.retryInMs / 60000)) + ' min.';
      else info.textContent += '  |  Sarvam Bulbul has no ' + langName + ' voice - the Edge voice is used.';
    }
    info.textContent = info.textContent.replace(/^\s*\|\s*/, '');       // V4.4.4.4: no dangling "|" when the long text above is not shown
  }

  /* ------------------------------------------------------------ translation engine status */
  /* The translation engine is Microsoft Edge's own built-in Translator API (free, on this PC). Orate / Teach and "Translate with Ollama" use the local Ollama server. */
  function engineMode() { return $('modeSel').value; }
  function isAuto() { return engineMode() === 'auto'; }
  function refreshEngine() {
    var c = $('engineChip');
    if (isAuto()) {          // V4.4.4: Auto = Edge on this PC first, then the language hub (Sarvam / Azure / Google / local AI, also through English)
      st.engineUp = true; c.className = 'chip up'; c.textContent = 'Translation: Auto (best available)';
      c.title = 'Tries Microsoft Edge on this PC first, then the language hub (Sarvam, Azure, Google, local AI). Any language to any language.';
      return getJson('/api/v1/coastal/status').then(function (s) {
        var on = (s.engines || []).filter(function (e) { return e.configured; }).map(function (e) { return e.id; });
        st.hubEngines = on;                                  // V4.4.4.1: lets Auto use the hub while an Edge model is still downloading
        c.title = 'Auto: Edge on this PC first, then ' + (on.length ? on.join(', ') : 'no cloud engine yet - put a key in config/cloud-secret.properties');
      }).catch(function () { c.title = 'Auto: Edge on this PC. The language hub (port 8097) is not running, so no cloud engine is available - start it with ApplicationRun.bat.'; });
    }
    if (engineMode() === 'translate') {
      if (EdgeTranslate.supported()) { st.engineUp = true; c.className = 'chip up'; c.textContent = 'Translation: Microsoft Edge (built-in, free)'; c.title = 'Edge translates on this PC. Click to re-check.'; }
      else { st.engineUp = false; c.className = 'chip down'; c.textContent = 'Translation: Edge translator not enabled - click for the steps'; c.title = EdgeTranslate.HOW_TO_ENABLE; }
      return Promise.resolve();
    }
    var ce = cloudEngineOf(engineMode());
    if (ce) {
      return getJson('/api/v1/cloud/status').then(function (s) {
        st.cloud = s; if (voiceRouter) voiceRouter.applyServer(s && s.voiceBreaker);
        var e = (s.engines || []).filter(function (x) { return x.id === ce; })[0];
        st.engineUp = !!(e && e.enabled);
        c.className = 'chip ' + (st.engineUp ? 'up' : 'down');
        c.textContent = st.engineUp ? 'Translation: ' + cloudEngineName(ce) + ' (cloud, up to ' + maxParallelNow() + ' pages at once)' : cloudEngineName(ce) + ' has no key yet - click for the steps';
        c.title = e ? (st.engineUp ? e.note : e.howToEnable) : '';
        if (!st.engineUp) c.textContent += ' - the Edge translator is used meanwhile';       // V4.4.4.4 (round 2)
      }).catch(function () { st.engineUp = false; c.className = 'chip down'; c.textContent = 'Cloud engine status: unknown'; });
    }
    return getJson('/api/v1/translate/status').then(function (s) {
      st.engineUp = !!s.available;
      c.className = 'chip ' + (s.available ? 'up' : 'down');
      c.textContent = s.available ? 'Translation: ' + (s.label || s.model) : (s.running ? 'Ollama is running but the model ' + s.model + ' is missing - click for the command' : 'Ollama is not running - needed for this mode');
      c.title = s.hint || '';
    }).catch(function () { st.engineUp = false; c.className = 'chip down'; c.textContent = 'Translation engine: unknown'; });
  }

  /* ------------------------------------------------------------ upload */
  function showError(res, json) {
    if (json && json.code) notice(res && (res.status === 408 || res.status === 503) ? 'warning' : 'error', json.code, json.error || 'Problem', json.userGuidance, json.workaround, json.guide);
    else notice('error', 'INTERNAL_ERROR', 'Something went wrong', 'The server sent an unexpected answer (HTTP ' + (res ? res.status : '?') + ').', 'Try again.');
  }

  /* Big PDFs (and every PDF while RabbitMQ is on) are analysed as a background job: POST returns a job id at once, then the page polls. */
  function jobsInfo() {
    if (!st.jobsInfoPromise) {
      st.jobsInfoPromise = getJson('/api/v1/jobs/info').then(function (i) { st.jobs = i; return i; }).catch(function () { st.jobs = null; return null; });
    }
    return st.jobsInfoPromise;
  }
  /* V4.4.1: a background job that is still only QUEUED after this time means the queue has no worker (e.g. RabbitMQ is up but nothing
     consumes): the page stops waiting and reads the PDF directly instead, so Analyze can never hang. */
  var QUEUE_STALLED = { stalled: true };
  function queueStallMs() { return window.PDFVOICE_QUEUE_STALL_MS || 15000; }
  function analyzeAsync(f, alive) {
    var fd = new FormData(); fd.append('file', f);
    return fetch('/api/v1/jobs/analyze', { method: 'POST', body: fd }).then(parse).then(function (o) {
      if (!alive()) return null;
      if (!o.res.ok) { if (o.res.status >= 500) return QUEUE_STALLED; showError(o.res, o.json); return null; }   // queue down -> read directly
      var id = o.json.jobId, where = o.json.queue === 'rabbitmq' ? 'RabbitMQ queue' : 'background queue', started = Date.now();
      return new Promise(function (resolve) {
        (function poll() {
          if (!alive()) { resolve(null); return; }                                   // a newer Analyze took over
          status('Queued in the ' + where + '... ' + Math.round((Date.now() - started) / 1000) + ' s');
          fetch('/api/v1/jobs/' + encodeURIComponent(id)).then(parse).then(function (j) {
            if (!alive()) { resolve(null); return; }
            if (!j.res.ok) { showError(j.res, j.json); resolve(null); return; }
            var d = j.json;
            if (d.status === 'DONE') { resolve(d.result); return; }
            if (d.status === 'FAILED') { notice('error', d.error.code, 'The PDF could not be read', d.error.message, d.error.guidance, d.error.guide); resolve(null); return; }
            if (d.status !== 'RUNNING' && Date.now() - started >= queueStallMs()) { resolve(QUEUE_STALLED); return; }
            status((d.status === 'RUNNING' ? 'Reading the PDF in the background... ' : 'Waiting in the ' + where + '... ') + Math.round((Date.now() - started) / 1000) + ' s');
            setTimeout(poll, 1000);
          }).catch(function () { if (!alive()) { resolve(null); return; } notice('error', 'NETWORK', 'Cannot reach the server', 'The connection failed while the PDF was being read.', 'Check that the application is running, then press Analyze again.'); resolve(null); });
        })();
      });
    });
  }
  /* V4.4.4.4.1 (round 4) - PAGE LOADING THROUGH THE QUEUE. Job LOAD_PAGES: progress item "first" = the first 2 pages (shown, previewed and translated at once; the
     other pages show "loading" for a moment), item "full" = the whole document, merged in WITHOUT losing the page, the language or translations already made.
     Resolves true when the page took over, QUEUE_STALLED / false to read the PDF the old way. */
  function loadPagesAsync(f, alive) {
    var fd = new FormData(); fd.append('file', f);
    return fetch('/api/v1/jobs/load-pages', { method: 'POST', body: fd }).then(parse).then(function (o) {
      if (!alive()) return true;
      if (!o.res.ok) { if (o.res.status === 404 || o.res.status === 405 || o.res.status >= 500) return QUEUE_STALLED; showError(o.res, o.json); return true; }
      var id = o.json.jobId, where = o.json.queue === 'rabbitmq' ? 'RabbitMQ' : 'background queue', started = Date.now(), since = 0, shown = false;
      return new Promise(function (resolve) {
        (function poll() {
          if (!alive()) { resolve(true); return; }
          fetch('/api/v1/jobs/' + encodeURIComponent(id) + '?since=' + since).then(parse).then(function (j) {
            if (!alive()) { resolve(true); return; }
            if (!j.res.ok) { if (shown) { resolve(true); return; } resolve(false); return; }
            var d = j.json, pr = d.progress, full = null;
            if (pr) {
              (pr.items || []).forEach(function (it) {
                if (it.stage === 'first' && !shown && it.doc) { shown = true; var got = it.doc.pages.length, tot = it.doc.totalPages; loadDoc(padDoc(it.doc)); status('Pages 1-' + got + ' are ready - the other ' + (tot - got) + ' pages are loading through ' + where + '...'); }
                if (it.stage === 'full' && it.doc) full = it.doc;
              });
              since = pr.next || since;
            }
            if (full) { if (shown) mergeFullQueue(full); else loadDoc(full); status(''); resolve(true); return; }
            if (d.status === 'FAILED') { if (shown) { resolve(true); return; } notice('error', d.error.code, 'The PDF could not be read', d.error.message, d.error.guidance, d.error.guide); resolve(true); return; }
            if (d.status === 'DONE') { resolve(shown ? true : false); return; }
            if (!shown && d.status !== 'RUNNING' && Date.now() - started >= queueStallMs()) { resolve(QUEUE_STALLED); return; }
            if (!shown) status((d.status === 'RUNNING' ? 'Loading the first pages through ' + where + '... ' : 'Waiting in the ' + where + '... ') + Math.round((Date.now() - started) / 1000) + ' s');
            setTimeout(poll, shown ? 500 : 250);
          }).catch(function () { resolve(shown ? true : false); });
        })();
      });
    });
  }
  /* pages not delivered yet are placeholders ("LOADING") until the whole document arrives */
  function padDoc(d) {
    d.loadingRest = d.pages.length < d.totalPages;
    for (var i = d.pages.length; i < d.totalPages; i++) d.pages.push({ sequence: i + 1, readable: false, blocks: [{ type: 'LOADING', content: '' }] });
    return d;
  }
  /* the whole document arrives: same documentId (translations and caches stay valid), same page, same language */
  function mergeFullQueue(full) {          // V4.4.4.4.2: renamed - the quick-preview flow has its own mergeFull below
    if (!st.doc) { loadDoc(full); return; }
    var oldLang = st.doc.detectedLanguage;
    full.documentId = st.doc.documentId;
    if (window.Coastal) full.detectedLanguage = window.Coastal.refineArabicScript(full.detectedLanguage, docSample(full));
    if (st.coastalAuto && oldLang !== full.detectedLanguage) coastalPrepare(full);
    ['pages', 'totalPages', 'readablePages', 'detectedLanguage', 'truncated', 'extractedChars', 'skippedContent', 'fileName'].forEach(function (k) { if (full[k] !== undefined) st.doc[k] = full[k]; });
    st.doc.loadingRest = false;
    if (oldLang !== st.doc.detectedLanguage) { st.trans = {}; st.inflight = {}; flow.newEpoch('document-language'); }
    $('skipInfo').textContent = (st.doc.skippedContent || []).map(ocrAdvice).join(' | ');
    setTimeout(refreshOcrBanner, 0);
    var preview = st.doc.pages.filter(function (p) { return p.readable; }).slice(0, 3).map(function (p) { return { page: p.sequence, text: p.blocks[0].content.substring(0, 150) }; });
    st.jsonOriginal = JSON.stringify({ documentId: st.doc.documentId, fileName: st.doc.fileName, totalPages: st.doc.totalPages, readablePages: st.doc.readablePages,
      detectedLanguage: st.doc.detectedLanguage, truncated: st.doc.truncated, previewPages: preview, skipped: st.doc.skippedContent }, null, 2);
    if (!st.jsonRun || /first 3 readable/.test($('jsonTag').textContent)) $('jsonContainer').textContent = st.jsonOriginal;
    Object.keys(st.escalated).forEach(function (k) { if (k.indexOf(st.doc.documentId + '|') === 0) delete st.escalated[k]; });
    st.pullKey = ''; renderLinks();
    if (!st.playing) render();
    if (isReadable(st.page) && targetCode() !== 'orig') ensureTranslation(st.page).then(function () { if (!st.playing) render(); });
    if (targetCode() !== 'orig') { queueRest(); schedulePull(); }
    keepDoc();
  }

  /* V4.4.1: Analyze is ALWAYS clickable. While a file is being read the button says "Reading..."; clicking again (or after choosing
     another file) restarts with the chosen file and the older reading is ignored when it finishes. */
  function upload(fileArg) {
    setOp('Analyze PDF');
    clearNotice();
    var f = fileArg && fileArg.size != null ? fileArg : ($('pdfFile').files && $('pdfFile').files[0]);
    st.file = f || null;
    st.fp = null; if (f && window.TransCache) window.TransCache.fingerprint(f).then(function (fp) { st.fp = fp; });
    if (!f) { notice('warning', 'MISSING_FILE', 'Choose a PDF first', 'No file is selected.', 'Pick a PDF, then press Analyze.'); return; }
    var my = (st.analyzeRun = (st.analyzeRun || 0) + 1), btn = $('analyzeBtn');
    function alive() { return my === st.analyzeRun; }
    btn.disabled = false; btn.textContent = 'Reading...'; btn.classList.add('busy'); btn.title = 'Reading the file - click again to start over';
    function direct() {
      var fd = new FormData(); fd.append('file', f);
      return fetch('/api/v1/documents/analyze-sync', { method: 'POST', body: fd }).then(parse)
        .then(function (o) { if (!alive()) return; if (!o.res.ok) showError(o.res, o.json); else loadDoc(o.json); });
    }
    /* V4.4.4.5: FIRST 2 PAGES AT ONCE - /preview reads only the first readable pages (a second or two) and hands the whole file to the background job queue
       (RabbitMQ when it is on). Pages 1-2 are shown and translated straight away; the rest of the book arrives by itself (mergeFull). An older server without
       /preview, or any problem with it, falls back to the V4.4.4.4 way below - unchanged. */
    var t0 = Date.now(); st.readT0 = t0; readInfo('');
    always(quickPreview(f, alive, t0).then(function (handled) { if (handled || !alive()) return null; return jobsInfo().then(function (info) {
      if (!alive()) return null;
      /* V4.4.4.4.1 (round 4): the queue (RabbitMQ when it is on) ALWAYS loads the pages - no cloud key involved: pages 1-2 are shown and translated at once,
         the whole document follows in the background. An older server without /load-pages (or a stalled queue) uses the lines below, as before. */
      if (info && info.pageLoad && window.PDFVOICE_PAGE_LOAD !== false) {
        return loadPagesAsync(f, alive).then(function (r) {
          if (!alive() || r === true) return null;
          if (r === QUEUE_STALLED) status('The background queue did not answer - reading the PDF directly...');
          return direct();
        });
      }
      var useJob = info && (info.rabbitmqEnabled || f.size >= info.asyncThresholdMb * 1048576);
      if (!useJob) return direct();
      return analyzeAsync(f, alive).then(function (d) {
        if (!alive()) return null;
        if (d === QUEUE_STALLED) { status('The background queue did not answer - reading the PDF directly...'); return direct(); }
        if (d) loadDoc(d);
        return null;
      });
    }); }).catch(function () { if (alive()) notice('error', 'NETWORK', 'Cannot reach the server', 'The connection failed before an answer came back.', 'Check that the application is running.'); })
      , function () { if (!alive()) return; if (!(st.doc && st.doc.partial)) status(''); btn.disabled = false; btn.textContent = 'Analyze'; btn.classList.remove('busy'); btn.title = ''; });
  }

  /* V4.4.4.5 - quick preview + the rest of the book in the background. Resolves true when the document is on screen (the old path is then skipped). */
  /* V4.4.4.5: while the PDF is still being uploaded, the Edge translator for the chosen language is loaded into memory (only when its model is already ON this PC - never a download),
     so the first page does not also wait for the model to start. English is assumed as the PDF language (the usual case); a wrong guess costs nothing. */
  function warmUp() {
    try {
      var code = targetCode();
      /* V5.3.3.3: also in AUTO mode (Auto = Edge first) - before, Auto never warmed Edge, so the first Telugu page waited for the hub and then for Edge's load. OLD: ... || engineMode() !== 'translate') return; */
      if (!window.EdgeTranslate || !EdgeTranslate.supported() || code === 'orig' || code === 'en' || HUB_FALLBACK[code] || !(engineMode() === 'translate' || isAuto())) return;   // V5.3.3.3: Arabic / Persian have Edge models too (owner's screenshot: Arabic 48 s) - only Tulu / Sanskrit / Konkani are hub-only. OLD: ... || coastalOn(code) || ...
      EdgeTranslate.availability('en', code).then(function (av) { if (av === 'available') EdgeTranslate.prepare('en', code).catch(function () { /* the page translation reports problems */ }); });
    } catch (e) { /* a bonus only */ }
  }
  /* V4.4.4.4.2 - THE ROBOT'S NEXT-LANGUAGE GUESS. A child who switches language once usually switches again: the languages used most recently come back first, then the
     neighbours of the current one (same region). While nothing is being translated or spoken, the Edge translator of the two most likely languages is loaded into memory
     (only when its model is already ON this PC - never a download), so the next click starts from a warm translator. Never more than 2 extra translators: Edge keeps 4
     sessions in memory (old school PCs) and a warm-up must never push the language in use out. */
  /* Region groups of ALL 22 scheduled Indian languages (+ Konkani, Tulu, and the international ones). The robot guesses the next language from this table, so a language that joins
     tomorrow (11 -> 22) only needs its code here and in the language list - nothing else in the guess changes. A code that is not offered yet is simply skipped. */
  var GROUPS = { south: ['kn', 'ta', 'te', 'ml', 'tcy', 'kok'], west: ['mr', 'gu', 'kok', 'sd'], north: ['hi', 'ur', 'pa', 'ks', 'doi', 'sd'],
                 east: ['bn', 'or', 'as', 'sat', 'mai', 'mni', 'brx', 'ne'], classic: ['sa', 'hi', 'mr'], world: ['es', 'fr', 'ar', 'fa'], gulf: ['ar', 'fa', 'ur'] };
  window.PDFVOICE_LANG_GROUPS = GROUPS;                                // read by the consistency test (js-tests/lang-consistency.test.js)
  function neighbours(c) {
    var out = [], g, i, k;
    for (g in GROUPS) if (GROUPS[g].indexOf(c) >= 0) for (i = 0; i < GROUPS[g].length; i++) { k = GROUPS[g][i]; if (k !== c && out.indexOf(k) < 0) out.push(k); }
    return out.concat(['hi', 'kn']);                                   // the two most used Indian languages close the list
  }
  var history = [], warmTimer = null;
  function predictNext(cur, hist, have) {                           // pure: the (up to 2) languages most likely to be chosen next
    var out = [], i, rg = neighbours(cur);
    function add(x) { if (x && x !== cur && x !== 'orig' && x !== 'en' && out.indexOf(x) < 0 && have(x)) out.push(x); }
    for (i = hist.length - 1; i >= 0 && out.length < 2; i--) add(hist[i]);
    for (i = 0; i < rg.length && out.length < 2; i++) add(rg[i]);
    return out;
  }
  function warmNext() {
    clearTimeout(warmTimer);
    warmTimer = setTimeout(function () {
      try {
        /* V5.3.3.3: Auto mode too (see warmUp). OLD: ... || engineMode() !== 'translate' || ... */
        if (!window.EdgeTranslate || !EdgeTranslate.supported() || !(engineMode() === 'translate' || isAuto()) || !st.doc || st.doc.pages.length > 12) return;   // V4.4.4.4.5: no model warm-up beside a big PDF
        if (st.playing || Object.keys(st.inflight).length) { warmNext(); return; }                      // busy: look again later
        var have = function (c) { return !!langByCode(c) && !HUB_FALLBACK[c]; };      // V5.3.3.3: Arabic / Persian warmed too. OLD: ... && !coastalOn(c);
        var src = st.doc.detectedLanguage || 'en', want = predictNext(targetCode(), history, have);
        (function one() {
          var c = want.shift(); if (!c || st.playing || Object.keys(st.inflight).length) return;
          EdgeTranslate.availability(src, c).then(function (av) { return av === 'available' ? EdgeTranslate.prepare(src, c) : null; })
            .catch(function () { /* a bonus only */ }).then(function () { setTimeout(one, 400); });
        })();
      } catch (e) { /* a bonus only */ }
    }, 2500);
  }
  function noteLanguage(c) { if (c && c !== 'orig' && history[history.length - 1] !== c) { history.push(c); if (history.length > 6) history.shift(); } warmNext(); }
  function quickPreview(f, alive, t0) {
    warmUp();
    if (window.PDFVOICE_QUICK_PREVIEW === false || !window.fetch) return Promise.resolve(false);
    var fd = new FormData(); fd.append('file', f); fd.append('pages', '4');
    status('Reading the first pages...');
    return fetch('/api/v1/documents/preview', { method: 'POST', body: fd }).then(parse).then(function (o) {
      if (!alive()) return true;
      if (o.res.status === 404 || o.res.status === 405 || o.res.status >= 500 || !o.json || !o.json.document) return false;   // older server / a problem: the V4.4.4.4 way
      if (!o.res.ok) { showError(o.res, o.json); return true; }                                                              // a real answer about the file (password, too many pages ...)
      var d = o.json.document;
      d.partial = !o.json.complete;
      loadDoc(d);
      if (!d.partial) return true;
      var where = o.json.queue === 'rabbitmq' ? 'RabbitMQ' : 'the background queue', docId = d.documentId, readyIn = secs(t0);
      var rest = Math.max(0, d.totalPages - d.pages.filter(function (p) { return !p.blocks[0] || p.blocks[0].type !== 'PENDING'; }).length);
      status('');
      function show() { if (alive() && st.doc && st.doc.partial && st.doc.documentId === docId) readInfo('\u26A1 First pages ready in ' + readyIn + ' s - the other ' + rest + ' pages are being read by ' + where + '... ' + secs(t0) + ' s'); }
      show();
      pollFull(o.json.jobId, alive, docId, show, f);
      return true;
    }).catch(function () { return false; });
  }
  function readInfo(t) { var el = $('readInfo'); if (el) { el.textContent = t || ''; el.hidden = !t; } }
  function secs(t0) { return Math.max(0, Math.round((Date.now() - t0) / 100) / 10); }
  /* Polls the background job for the whole book. A job that sits QUEUED with no worker (RabbitMQ up but nobody consuming) is not waited for: the file is read directly. */
  function pollFull(id, alive, docId, show, f) {
    var started = Date.now();
    function mine() { return alive() && st.doc && st.doc.documentId === docId && st.doc.partial; }
    function direct() {
      var fd = new FormData(); fd.append('file', f);
      return fetch('/api/v1/documents/analyze-sync', { method: 'POST', body: fd }).then(parse).then(function (o) { if (mine() && o.res.ok) mergeFull(o.json); else if (mine()) partialFailed(); })
        .catch(function () { if (mine()) partialFailed(); });
    }
    (function poll() {
      if (!mine()) return;
      show();
      fetch('/api/v1/jobs/' + encodeURIComponent(id)).then(parse).then(function (j) {
        if (!mine()) return;
        var d = j.res.ok && j.json;
        if (d && d.status === 'DONE' && d.result) { mergeFull(d.result); return; }
        if (!d || d.status === 'FAILED') { direct(); return; }
        if (d.status !== 'RUNNING' && Date.now() - started >= queueStallMs()) { direct(); return; }
        setTimeout(poll, 500);
      }).catch(function () { if (mine()) setTimeout(poll, 1500); });
    })();
  }
  function partialFailed() {
    if (!st.doc) return;
    st.doc.partial = false; readInfo('');
    notice('warning', 'INTERNAL_ERROR', 'Only the first pages could be read', 'The rest of the file could not be read in the background.', 'Press Analyze again.');
    status('');
  }
  /* The whole book has arrived: it replaces the preview WITHOUT stopping the voice. Pages 1-2 keep the text (and the translations) they already have. */
  function mergeFull(full) {
    var d = st.doc;
    if (!d || !d.partial || !full || !full.pages) return;
    full.documentId = d.documentId;                                  // the translations already made (keyed by the document id) stay valid
    full.partial = false;
    var srcChanged = !!full.detectedLanguage && full.detectedLanguage !== d.detectedLanguage;
    if (srcChanged) { coastalPrepare(full); st.trans = {}; st.inflight = {}; st.partial = {}; flow.newEpoch('document'); }
    else { full.detectedLanguage = d.detectedLanguage; for (var i = 0; i < d.pages.length && i < full.pages.length; i++) if (d.pages[i].readable && full.pages[i].readable) full.pages[i] = d.pages[i]; }
    full.readablePages = full.pages.filter(function (p) { return p.readable; }).length;
    st.doc = full;
    $('skipInfo').textContent = (full.skippedContent || []).map(ocrAdvice).join(' | ');
    setTimeout(refreshOcrBanner, 0);
    var preview = full.pages.filter(function (p) { return p.readable; }).slice(0, 3).map(function (p) { return { page: p.sequence, text: p.blocks[0].content.substring(0, 150) }; });
    st.jsonOriginal = JSON.stringify({ documentId: full.documentId, fileName: full.fileName, totalPages: full.totalPages,
      readablePages: full.readablePages, detectedLanguage: full.detectedLanguage, truncated: full.truncated, previewPages: preview, skipped: full.skippedContent }, null, 2);
    if ($('jsonTag').textContent.indexOf('first 3') >= 0) $('jsonContainer').textContent = st.jsonOriginal;
    readInfo('\u2705 All ' + full.totalPages + ' pages are read' + (st.readT0 ? ' (' + secs(st.readT0) + ' s)' : '') + ' - the next pages are translated in the background.');
    var shown = $('readInfo') && $('readInfo').textContent;
    setTimeout(function () { if ($('readInfo') && $('readInfo').textContent === shown) readInfo(''); }, 8000);
    if (full.readablePages === 0) notice('warning', 'NO_TEXT', 'This PDF has no readable text', (full.skippedContent && full.skippedContent[0]) || 'Every page is a picture or scan.', 'Use a PDF whose text can be selected.');
    renderLinks(); if (!st.playing) render();
    if (!st.playing && isReadable(st.page) && targetCode() !== 'orig') ensureTranslation(st.page).then(function () { if (!st.playing) render(); });   // a page clicked while it was still being read
    st.pullKey = ''; if (targetCode() !== 'orig') schedulePull();
    if (st.waitFull) {                                               // the voice reached the end of the preview: go on with the next page
      st.waitFull = false;
      if (st.playing) { var n = firstReadable(st.page + 1, 1); if (n < 0) finish(); else { st.page = n; st.chunkNow = -1; renderLinks(); startPlayback(); } }
    } else if (!isReadable(st.page)) { var f0 = firstReadable(0, 1); if (f0 >= 0) gotoPage(f0, false); }
  }

  /* V4.4.3: an Arabic-script PDF is Arabic, Persian or Urdu (the server already says so; this double-checks old answers); the control bar learns about the PDF. */
  function docSample(d) { var s = ''; for (var i = 0; i < d.pages.length && s.length < 4000; i++) if (d.pages[i].readable && d.pages[i].blocks[0]) s += d.pages[i].blocks[0].content + '\n'; return s; }
  function coastalPrepare(d) {
    if (!window.Coastal) return;
    var sample = docSample(d);
    d.detectedLanguage = window.Coastal.refineArabicScript(d.detectedLanguage, sample);
    st.coastalAuto = d.detectedLanguage; st.coastalWarned = false;
    if (coastalUi) { coastalUi.reset(); coastalUi.update({ hasDoc: true, detected: d.detectedLanguage, sample: sample, target: targetCode() }); }
  }
  function loadDoc(d) {
    coastalPrepare(d);
    /* V5.3.3.1: a picture job of ANOTHER file ends here (its pages would land in the wrong book); the full read of the same book keeps it running */
    if (st.ocrBusy && !(st.doc && d && st.doc.fileName === d.fileName && st.doc.totalPages === d.totalPages)) { st.ocrRun = (st.ocrRun || 0) + 1; st.ocrBusy = false; }
    stop(); st.waitFull = false; st.doc = d; st.trans = {}; st.inflight = {}; st.partial = {}; flow.newEpoch('document'); st.warnedFallback = false; st.warnedVoice = false; st.bgRun++; if ($('bgProgress')) $('bgProgress').textContent = '';
    $('totalPages').textContent = d.totalPages;
    var bar = $('progressBar'); bar.min = 1; bar.max = Math.max(1, d.totalPages);
    $('skipInfo').textContent = (d.skippedContent || []).map(ocrAdvice).join(' | ');
    setTimeout(refreshOcrBanner, 0);
    var preview = d.pages.filter(function (p) { return p.readable; }).slice(0, 3).map(function (p) { return { page: p.sequence, text: p.blocks[0].content.substring(0, 150) }; });
    st.jsonOriginal = JSON.stringify({ documentId: d.documentId, fileName: d.fileName, totalPages: d.totalPages,
      readablePages: d.readablePages, detectedLanguage: d.detectedLanguage, truncated: d.truncated, previewPages: preview, skipped: d.skippedContent }, null, 2);
    st.jsonRun++; $('jsonContainer').textContent = st.jsonOriginal; $('jsonTag').textContent = '(first 3 readable pages, short)'; $('jsonProgress').textContent = '';
    if (d.readablePages === 0 && !d.partial) {          // V4.4.4.5: a quick preview without text yet is not "no text" - the rest of the book is still coming
      notice('warning', 'NO_TEXT', 'This PDF has no readable text', (d.skippedContent && d.skippedContent[0]) || 'Every page is a picture or scan.', 'Use a PDF whose text can be selected.');
    }
    fillVoices();
    var first = firstReadable(0, 1);
    gotoPage(first >= 0 ? first : 0, false);
    /* V4.4.4.5: page 2 is translated straight after page 1 (it used to wait until page 1 was done and the background pull began) */
    var second = first >= 0 ? firstReadable(first + 1, 1) : -1;
    if (second >= 0 && targetCode() !== 'orig') ensureTranslation(second, true);
    keepDoc();
  }

  /* ------------------------------------------------------------ pages */
  /* V4.4.4.4.2 - AUDIENCE MODES (js/audience.js): in Students / Elders / Youth a page that is not family-friendly is skipped like a picture page (not translated, not spoken). Adults (18+): no filter. */
  var AUD = window.Audience, audience = window.PDFVOICE_DEFAULT_AUDIENCE || 'students', adultOk = false;
  function audMode() { return (AUD && AUD.MODES[audience]) || { label: 'Everyone', filter: false }; }
  function blockedPage(i) {
    var p = st.doc && st.doc.pages[i]; if (!AUD || !p || !p.readable || !audMode().filter) return '';
    var txt = (p.blocks[0] && p.blocks[0].content) || '', key = audience + '|' + txt.length + '|' + AUD._extra().length;
    if (!p._aud || p._aud.key !== key) p._aud = { key: key, hit: AUD.check(txt) };
    return p._aud.hit;
  }
  function isReadable(i) { return !!(st.doc && st.doc.pages[i] && st.doc.pages[i].readable) && !blockedPage(i); }
  function firstReadable(from, dir) { if (!st.doc) return -1; for (var i = from; i >= 0 && i < st.doc.pages.length; i += dir) if (isReadable(i)) return i; return -1; }
  function pageText(i) { if (!isReadable(i)) return ''; var c = st.doc.pages[i].blocks[0].content; try { return window.TextOnly ? window.TextOnly.clean(c) : c; } catch (e) { return c; } }   // V4.4.4.4.5: text only (js/text-only.js)
  function transKey(i) { return [st.doc.documentId, i, targetCode(), $('accentSel').value, $('modeSel').value].join('|'); }

  /* V4.4.4.3 - refresh-proof: choices (language, accent, mode, voice ...) and page go to localStorage, the analysed PDF + the file itself to IndexedDB */
  /* V5.3.1: 'styleSel' removed from the list (the Style drop-down is gone). V5.3.0 line:
  var CHOICE_IDS = ['targetSel', 'accentSel', 'modeSel', 'ttsSel', 'voiceSel', 'speedSel', 'styleSel']; */
  var CHOICE_IDS = ['targetSel', 'accentSel', 'modeSel', 'ttsSel', 'voiceSel', 'speedSel'];
  function keepChoices() {
    if (!keep || !KEEP_SESSION || st.restoring) return;      // V4.4.4.5: off - fresh start every time
    var o = { page: st.doc ? st.page : null };
    CHOICE_IDS.forEach(function (id) { if ($(id)) o[id] = $(id).value; });
    keep.saveChoices(o);
  }
  function keepDoc() {
    if (!keep || !KEEP_SESSION || !st.doc || st.restoring || st.doc.loadingRest) return;      // V4.4.4.5: off - fresh start every time
    clearTimeout(st.keepTimer);
    st.keepTimer = setTimeout(function () { keep.put('doc', { doc: st.doc, file: st.file || null, fp: st.fp || null, name: st.doc.fileName, savedAt: Date.now() }); }, 800);
  }
  function fire(el) { var e; try { e = new Event('change', { bubbles: true }); } catch (x) { e = document.createEvent('Event'); e.initEvent('change', true, true); } el.dispatchEvent(e); }
  function setChoice(id, v) {
    var el = $(id); if (!el || v == null || el.value === v) return false;
    var ok = false; for (var i = 0; i < el.options.length; i++) if (el.options[i].value === v) ok = true;
    if (!ok) return false; el.value = v; fire(el); return true;
  }
  /* V4.4.4.5 - FRESH START: the analysed PDF, the PDF file, the page and the choices kept by V4.4.4.3/4.4.4.4 in this browser are deleted, the saved page
     translations in this browser (IndexedDB "pvg-translations" - the "27 page(s) from saved translations" line) are emptied, and so is the application's page cache on
     the hard drive. Nothing of the last document is shown or read until a file is chosen and Analyze is pressed. */
  function freshStart() {
    if (keep) { keep.del('doc'); try { window.localStorage.removeItem('pdfvoice.choices'); } catch (e) { /* private window */ } }
    if (tcache.clear) tcache.clear();
    if (window.fetch) fetch('/api/v1/page-cache', { method: 'DELETE' }).catch(function () { /* the server empties it at start anyway */ });
  }
  function restoreSession() {
    if (!KEEP_SESSION) { freshStart(); return; }               // V4.4.4.5: fresh start every time (the restore below only runs when PDFVOICE_KEEP_SESSION = true)
    if (!keep || /[?&]fresh=1/.test(String(location.search))) return;
    var ch = keep.loadChoices() || {};
    st.wantChoices = ch;                                                     // V4.4.4.4.1: chosen again once the language list has arrived (see init)
    st.restoring = true;
    /* V5.3.1: 'styleSel' removed (no Style drop-down). V5.3.0 line:
    function applyChoices() { ['targetSel', 'accentSel', 'modeSel', 'ttsSel', 'styleSel', 'speedSel'].forEach(function (id) { setChoice(id, ch[id]); }); } */
    function applyChoices() { ['targetSel', 'accentSel', 'modeSel', 'ttsSel', 'speedSel'].forEach(function (id) { setChoice(id, ch[id]); }); }
    applyChoices();
    setTimeout(function () { st.restoring = false; }, 0);
    keep.get('doc').then(function (r) {
      if (!r || !r.doc || st.doc || st.analyzeRun) return;
      st.restoring = true;
      st.file = r.file || null; st.fp = r.fp || null;
      loadDoc(r.doc);
      applyChoices();                                                       // the language lists may have been rebuilt meanwhile: choose again
      if (ch.page != null && isReadable(ch.page)) gotoPage(ch.page, false);
      setChoice('voiceSel', ch.voiceSel);
      st.restoring = false;
      status('Welcome back - your file "' + (r.name || 'PDF') + '" and your choices were kept through the refresh.');
      keepChoices();
    });
  }

  function gotoPage(i, keepPlaying) {
    var was = st.playing;
    cancelRun();
    st.page = i; st.chunkNow = -1; st.jumpChunk = -1;
    $('currentPage').textContent = st.doc ? i + 1 : 0; $('progressBar').value = i + 1;
    renderLinks(); render(); keepChoices();
    if (st.doc && isReadable(i) && targetCode() !== 'orig') ensureTranslation(i).then(render);
    if (st.doc && targetCode() !== 'orig') queueRest();                     // V4.4.4.4.1 (round 3): first 2 pages now, the rest to RabbitMQ (once per PDF + language + mode)
    if (keepPlaying !== false && was) startPlayback();
  }

  function renderLinks() {
    var box = $('pageLinks'); box.innerHTML = '';
    if (!st.doc || st.doc.totalPages < 2) return;
    var total = st.doc.totalPages, cur = st.page, from = Math.max(0, cur - 4), to = Math.min(total - 1, from + 9);
    from = Math.max(0, to - 9);
    function add(i, label) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = label || (i + 1);
      if (i === cur) b.className = 'cur'; else if (!isReadable(i)) b.className = 'dim';
      b.addEventListener('click', function () { gotoPage(i, true); }); box.appendChild(b);
    }
    if (from > 0) { add(0, '1'); if (from > 1) { var d = document.createElement('span'); d.textContent = '\u2026'; box.appendChild(d); } }
    for (var i = from; i <= to; i++) add(i);
    if (to < total - 1) { var d2 = document.createElement('span'); d2.textContent = '\u2026'; box.appendChild(d2); add(total - 1); }
  }

  /* ------------------------------------------------------------ translation */
  /* A successful translation is kept; a failed one is only remembered for 15 s, so pressing Play again (or clicking the
     engine chip) retries instead of staying stuck on "original (not translated)". */
  function fresh(key) { var t = st.trans[key]; return !!t && (t.ok || Date.now() - (t.at || 0) < 15000); }
  function aborted() { return { ok: false, aborted: true, code: 'ABORTED', message: 'Cancelled: the language or mode was changed.' }; }
  /* V5.2 QUICK LANE (js/v52-quick.js): the Edge translator is asked first, exactly as before (edgePage below is unchanged). Only for the page being read and the next 3 pages, and only when
     an online engine (Google / Azure / Sarvam) has a key on this PC, the same page also goes to it when Edge has not answered within a few seconds - the first good answer wins.
     Without the file, without a key or for any other page this is just edgePage(). The line it replaces in attempt() was:  mode === 'translate' ? edgePage(i, code, signal) : */
  function quickPage(i, code, signal) {
    var Q = window.PDFVOICE_quick;
    if (!Q || !st.doc || !(i === st.page || nextPages(3).indexOf(i) >= 0)) return edgePage(i, code, signal);
    var qsrc = st.doc.detectedLanguage || 'en', cold = !!(window.EdgeTranslate && EdgeTranslate.isWarm && !EdgeTranslate.isWarm(qsrc, code));   // V5.2.2: cold model = online engine at once
    if (cold && i === st.page) firstLines(i, code, qsrc, signal, Q);
    return Q.race(function (sig) { return edgePage(i, code, sig); }, { text: anchoredText(i), src: qsrc, tgt: code, lane: i === st.page ? 'now' : 'next', signal: signal, cold: cold })
      .then(function (r) {
        if (r && r.ok && r.quick && !st.quickNoted) {
          st.quickNoted = true;
          notice('info', 'QUICK_LANE', 'This page came from the online translator - Edge is still getting its language model ready', 'Only the text of the page being read and the next few pages is sent, and only because an online translator key is set on this PC.',
                 'Nothing to do: Edge keeps loading on this PC and takes over by itself.');
        }
        return r;
      });
  }
  /* V5.2.2 - THE PAGE IN CONCERN FIRST: while the whole page is on its way (cold model), its first few sentences go to the online engine on their own, so "Reading now"
     shows the start of THIS page in the chosen language within a moment (shown as "part 1 of 2", the voice waits for the whole page as before). Only with a working key. */
  function firstLines(i, code, src, signal, Q) {
    var text = anchoredText(i), pk = transKey(i);
    if (!text || text.length < 900 || !window.Coastal) return;
    var cut = text.slice(0, 520), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('\n'), cut.lastIndexOf('\u0964'));
    if (end > 200) cut = cut.slice(0, end + 1);
    Q.ready().then(function (eng) {
      if (!eng || (signal && signal.aborted)) return null;
      return window.Coastal.translate(cut, src, code, { engine: eng, signal: signal, timeoutMs: 15000 });
    }).then(function (r) {
      if (!r || !r.ok || !r.text || (signal && signal.aborted) || !st.doc || transKey(i) !== pk) return;
      if ((st.trans[pk] && st.trans[pk].ok) || (st.partial[pk] && st.partial[pk].text)) return;      // the whole page (or Edge's own part) is already there
      st.partial[pk] = { done: 1, total: 2, text: r.text + ' ...' };
      if (i === st.page) renderBoxes();
    }, function () { /* a bonus only */ });
  }
  function edgePage(i, code, signal) {
    var src = st.doc.detectedLanguage || 'en';
    var pk = transKey(i);
    /* V4.4.4.4: anchoredText(i) instead of pageText(i) - the gender of named people is spelled out for the translator (reason: "Manasa" the girl became a boy mid-narration); the shown Original text is unchanged */
    /* V4.4.4.5: the page being READ starts with a short first piece (about 2 sentences) so its first lines show and can be spoken within a moment; background pages keep big pieces (fewer calls = more pages per minute) */
    return EdgeTranslate.translate(anchoredText(i), src, code, { firstChunk: i === st.page ? FIRST_PIECE : 0, signal: signal, onProgress: function (pct) { status(packLine(code, pct)); },
        onChunk: function (done, total, soFar) { if (total > 1 && done < total && soFar) { st.partial[pk] = { done: done, total: total, text: soFar }; if (i === st.page && (!st.playing || !(st.trans[pk] && st.trans[pk].ok)) && st.doc && transKey(i) === pk) renderBoxes(); } } })   // V4.4.4.4.1: also while the player waits for this page (it no longer reads the original meanwhile)
      .then(function (t) { clearPackLine(); st.engineUp = true; st.lastEngine = 'Microsoft Edge'; if (packs && src === 'en') packs.markReady(code); return { ok: true, text: t, same: src === code, engine: 'edge-translator' }; })
      .catch(function (e) { clearPackLine(); if (e && e.name === 'AbortError') return aborted(); if (e.code === 'EDGE_TRANSLATOR_MISSING') st.engineUp = false; return { ok: false, code: e.code || 'TRANSLATION_FAILED', message: e.message, hint: e.hint }; });
  }
  function ollamaPage(i, code, mode, text, signal) {
    var m = mode === 'translate-ollama' ? 'translate' : mode;
    return fetch('/api/v1/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: signal,
        body: JSON.stringify({ text: text, target: code, accent: $('accentSel').value || 'standard', mode: m, source: st.doc.detectedLanguage }) })
      .then(parse).then(function (o) {
        if (o.res.ok) { st.engineUp = true; st.lastEngine = o.json.engine; return { ok: true, text: o.json.translation, same: o.json.sameLanguage, engine: o.json.engine }; }
        if (o.json && o.json.code === 'TRANSLATION_ENGINE_OFFLINE' && /not running/i.test(o.json.error || '')) st.engineUp = false;     // a slow answer is not "offline"
        return { ok: false, code: o.json && o.json.code, message: (o.json && o.json.error) || ('HTTP ' + o.res.status), hint: o.json && o.json.userGuidance, guide: o.json && o.json.guide };
      }).catch(function (e) { if (e && e.name === 'AbortError') return aborted(); return { ok: false, code: 'NETWORK', message: 'The translation request failed.', hint: 'Check that the application is running.' }; });
  }
  /* V4.4.3: any translation that has a coastal language on either side goes to the Coastal Language service (Edge's own translator is tried first for Arabic / Persian). */
  function coastalEngineHint() { var m = engineMode(); return m === 'translate-sarvam' ? 'sarvam' : m === 'translate-azure' ? 'azure' : (m === 'translate-ollama' || m === 'orate' || m === 'teach') ? 'ollama' : null; }
  /* Can Edge's on-device translator do this pair - directly, or through English (two models)? Never for Tulu, Sanskrit, Konkani. */
  function edgeCanDo(src, code) {
    function edgeLang(c) { return !coastalOn(c) || c === 'ar' || c === 'fa'; }
    function ok(a) { return a !== 'unavailable' && a !== 'missing'; }
    if (!edgeLang(src) || !edgeLang(code)) return Promise.resolve(false);
    return EdgeTranslate.availability(src, code).then(function (av) {
      if (ok(av)) return true;
      if (src === 'en' || code === 'en') return false;
      return Promise.all([EdgeTranslate.availability(src, 'en'), EdgeTranslate.availability('en', code)]).then(function (r) { return ok(r[0]) && ok(r[1]); });
    });
  }
  /* V5.2.3 - TULU / SANSKRIT / KONKANI NEVER LOOP: Edge has no model for them, so they depend on the language hub (port 8097) and an online key (GOOGLE_API_KEY ...) or a running Ollama.
     When the hub cannot answer (no key reached it, the key was refused, the service is down) the page used to retry for ever with the reason hidden ("Loading page 9 in your language",
     seconds restarting). Now, after the hub has failed, the page is translated by Edge into KANNADA - the language the hub's own chain falls back to for Tulu, and the script and voice these
     three are read in in South Canara - and the panel says so in plain words. The real translation is tried again on the next page / language choice; this stand-in is never saved as if it
     were the real one (r.fallback). Only for page translations (not "Test translation", which must show the hub's real error), only in the Edge / Auto modes, only when Edge has the Kannada model. */
  var HUB_FALLBACK = { tcy: 'kn', sa: 'kn', kok: 'kn' };
  function hubFallback(code, text, signal, failed) {
    var fb = HUB_FALLBACK[code], src = (st.doc && st.doc.detectedLanguage) || 'en';
    if (!fb || !signal || signal.aborted || src === fb || !window.EdgeTranslate || !EdgeTranslate.supported() || !(engineMode() === 'translate' || isAuto())) return Promise.resolve(failed);
    var lang = (langByCode(code) || {}).englishName || code, kn = EdgeTranslate.name(fb);
    return EdgeTranslate.availability(src, fb).then(function (av) { return av === 'available'; }, function () { return false; }).then(function (yes) {
      if (!yes || signal.aborted) return failed;
      return EdgeTranslate.translate(text, src, fb, { signal: signal }).then(function (t) {
        if (!t) return failed;
        if (!st.fbNoted) st.fbNoted = {};
        if (!st.fbNoted[code]) {
          st.fbNoted[code] = 1;
          notice('info', 'HUB_FALLBACK', lang + ' translation is not available right now - ' + kn + ' is shown and read instead', String(failed.message || 'The language hub did not answer.').slice(0, 300),
                 'To get real ' + lang + ': the language hub needs a working online key. Set GOOGLE_API_KEY (Cloud Translation API enabled) in the Windows environment, open a NEW window, run Application_run.bat again, then press "Test translation" - it shows the exact reason.');
        }
        return { ok: true, text: t, same: false, engine: 'edge-translator (' + kn + ' instead of ' + lang + ')', fallback: true, fallbackLanguage: fb, warnings: [] };
      }, function (e) { return e && e.name === 'AbortError' ? aborted() : failed; });
    });
  }
  function coastalPage(i, code, text, signal) {
    return coastalPageCore(i, code, text, signal).then(function (r) { return r && !r.ok && !r.aborted && HUB_FALLBACK[code] ? hubFallback(code, text, signal, r) : r; });
  }
  function coastalPageCore(i, code, text, signal) {
    var src = (st.doc && st.doc.detectedLanguage) || 'en';
    if (src === code) return Promise.resolve({ ok: true, text: text, same: true, engine: 'none' });
    function viaService() {
      return window.Coastal.translate(text, src, code, { engine: coastalEngineHint(), signal: signal, timeoutMs: HUB_PAGE_MS }).then(function (r) {      // V4.4.4.4.1: 60 s instead of 120 s - the 2-minute hand-off (escalate) takes over after that
        if (r.aborted) return aborted();
        if (r.ok) {
          st.engineUp = true; st.lastEngine = r.engine;
          if (r.warnings && r.warnings.length && !st.coastalWarned) { st.coastalWarned = true; notice('info', 'COASTAL_NOTE', 'Please note', r.warnings[0], null); }
        } else if (r.code === 'COASTAL_SERVICE_OFFLINE' || r.code === 'NETWORK') { st.engineUp = false; }
        return r;
      });
    }
    if ((engineMode() === 'translate' || isAuto()) && EdgeTranslate.supported()) {
      return edgeCanDo(src, code).then(function (yes) {
        if (!yes) return viaService();
        /* V4.4.4.2: a model that is not on this PC is NEVER downloaded inside the translation queue (one slow download - Persian, Arabic - used to hold every page flip behind it).
           It is fetched in the background by the language chips; meanwhile the hub answers at once if it has an engine, otherwise the page says so and fills in by itself when the model arrives. */
        return EdgeTranslate.availability(src, code).then(function (av) { return av; }, function () { return 'unknown'; }).then(function (av) {
          if (av === 'available') return edgePage(i, code, signal).then(function (r) { return r.ok || r.aborted ? r : viaService(); });
          if (packs) packs.prefer(code);
          var hub = st.hubEngines && st.hubEngines.length;
          function waiting() {
            var sn = packs && packs.snapshot && packs.snapshot().langs[code], pct = sn && sn.state === 'down' ? ' (' + sn.pct + '%)' : '';
            return { ok: false, code: 'MODEL_DOWNLOADING', message: EdgeTranslate.name(code) + ' is being downloaded to this PC in the background' + pct + '.', hint: 'It is kept on this PC for good. This page translates by itself the moment the model arrives - you can keep reading and flipping pages.' };
          }
          /* V5.3.3.3 MANDATORY RULE - a language must be ready in under a minute, OFFLINE: Edge can do this language, so Edge's own model (put back from the vault ZIP by
             Models_Home.bat before Edge opened) is THE path. It is loaded at once in the background (packs.fetchModel, still inside the language click) and the
             language hub is only a short stand-in (HUB_STANDIN_MS, was 60 s - Telugu waited 3+ minutes on "COASTAL_TIMEOUT"). The page fills itself when the model is in.
             OLD: if (!hub) return waiting(); return viaService().then(function (r) { return r.ok || r.aborted ? r : waiting(); }); */
          if (packs && packs.fetchModel) { try { packs.fetchModel(code); } catch (e) { /* the chips retry on the next click */ } }
          if (!hub) return waiting();
          return window.Coastal.translate(text, src, code, { engine: coastalEngineHint(), signal: signal, timeoutMs: HUB_STANDIN_MS }).then(function (r) {
            if (r.aborted) return aborted();
            if (r.ok) { st.engineUp = true; st.lastEngine = r.engine; return r; }
            return waiting();
          });
        });
      });
    }
    return viaService();
  }
  function cloudPage(i, code, engine, text, signal) {
    return fetch('/api/v1/cloud/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: signal,
        body: JSON.stringify({ engine: engine, text: text, target: code, source: st.doc ? st.doc.detectedLanguage : null }) })
      .then(parse).then(function (o) {
        if (o.res.ok) { st.engineUp = true; st.lastEngine = cloudEngineName(engine); return { ok: true, text: o.json.translation, same: o.json.sameLanguage, engine: engine + '-cloud' }; }
        if (o.json && o.json.code === 'CLOUD_KEY_MISSING') st.engineUp = false;
        return { ok: false, code: o.json && o.json.code, message: (o.json && o.json.error) || ('HTTP ' + o.res.status), hint: o.json && o.json.userGuidance, guide: o.json && o.json.guide };
      }).catch(function (e) { if (e && e.name === 'AbortError') return aborted(); return { ok: false, code: 'NETWORK', message: 'The translation request failed.', hint: 'Check that the application is running.' }; });
  }

  /* ------------------------------------------------------------ flow control for Microsoft Edge (js/flow.js)
     Every translation goes through ONE flow object: lanes (the page being read first, the next pages, background), parallelism that adapts (Edge's translator and Ollama = 1,
     cloud engines 2..4 by speed and errors), and an EPOCH per language/mode/PDF: when the language changes, waiting work is dropped and work already running is ABORTED
     (AbortSignal reaches fetch and Edge's Translator), so random language changes never leave the old language holding the line. Finished pages are also saved in the
     browser (IndexedDB, js/trans-cache.js) so going back to a language is instant. */
  var TRANSIENT = { TRANSLATION_FAILED: 1, NETWORK: 1, EDGE_SLOW: 1 };      // V4.4.4.4.1: + EDGE_SLOW
  var HUB_STANDIN_MS = 8000;                                                // V5.3.3.3: the hub as a stand-in while Edge loads its own model (Edge languages only)
  var HUB_PAGE_MS = 60000;                                                  // V4.4.4.4.1: the language hub gets 60 s for one page
  var FIRST_PIECE = 280;          // V4.4.4.5: characters in the first piece of the page being read (see edgePage)          // worth a quick automatic retry; everything else needs the user
  function delay(ms, signal) { return new Promise(function (r) { var t = setTimeout(r, ms); if (signal) signal.addEventListener('abort', function () { clearTimeout(t); r(); }); }); }
  function configureFlow() {
    if (cloudEngineOf(engineMode()) || isAuto()) flow.configure({ min: 2, max: maxParallelNow(), initial: Math.min(3, maxParallelNow()), preempt: false });
    else flow.configure({ min: 1, max: 1, initial: 1, preempt: true });        // V4.4.4.3 update: a page the person jumps to pauses the background page instead of waiting behind it
  }
  function isNextPage(i) { return nextPages(1)[0] === i; }
  function cacheKey(i) { return st.fp ? [st.fp, i, targetCode(), $('accentSel').value, engineMode()].concat(anchorTag() ? [anchorTag()] : []).join('|') : null; }   // V4.4.4.4: + gender-anchoring tag (old saved pages with the wrong gender are not reused)
  function fromCache(i) {
    var ck = cacheKey(i);
    if (!ck || !tcache.available) return Promise.resolve(null);
    return tcache.get(ck).then(function (v) { return v ? { ok: true, text: v.text, same: !!v.same, engine: (v.engine || 'saved').replace(/ \(saved\)$/, '') + ' (saved)', fromCache: true, at: Date.now() } : null; });
  }
  /* V4.4.4.3 update - PAGE CACHE ON THE HARD DRIVE. Translated pages are also kept by the application in language-models/page-cache (emptied when the application
     stops and when it starts). ONE request per PDF + language brings back every page that is already there, so a page chosen at random - forward or back - shows at once,
     in every browser window and for every PC that uses this application. It never holds a translation up: no answer within 4 s = carry on without it. */
  function diskBucket() { return st.fp ? [st.fp, targetCode(), $('accentSel').value, engineMode()].concat(anchorTag() ? [anchorTag()] : []).join('_').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 150) : null; }
  function diskPrime() {
    var b = diskBucket();
    if (!b || !window.fetch || st.diskOff) return Promise.resolve({});
    if (st.disk && st.disk.bucket === b) return st.disk.ready;
    var d = { bucket: b, pages: {}, ready: null };
    d.ready = new Promise(function (resolve) {
      var t = setTimeout(function () { resolve(d.pages); }, 1000);      // V4.4.4.5: 1 s (was 4 s) - the cache is a bonus and must never hold a fresh translation up
      fetch('/api/v1/page-cache/' + encodeURIComponent(b)).then(parse).then(function (o) {
        if (o.res.status === 404 || o.res.status === 405) st.diskOff = true;         // an older server without the page cache
        if (o.res.ok && o.json && o.json.pages) d.pages = o.json.pages;
      }).catch(function () { /* the cache is a bonus */ }).then(function () { clearTimeout(t); resolve(d.pages); });
    });
    st.disk = d;
    return d.ready;
  }
  function fromDisk(i) {
    return diskPrime().then(function (pages) {
      var v = pages && pages[i];
      return v && v.text ? { ok: true, text: v.text, same: !!v.same, engine: String(v.engine || 'saved').replace(/ \(saved\)$/, '') + ' (saved)', fromCache: true, fromDisk: true, at: Date.now() } : null;
    });
  }
  /* V5.2.2 - PRE-TRANSLATED AT START-UP (js/v53-prewarm.js + the server job /api/v1/prewarm): when the application started, DARCL translated the first pages of the
     last PDF (or the heaviest recent PDF in Downloads) into the last languages used. Same fingerprint + language = the page is on screen at once. No file = null (as before). */
  function fromPrewarm(i) {
    var P = window.PDFVOICE_prewarm;
    if (!P || !st.fp || !st.doc) return Promise.resolve(null);
    return P.page(st.fp, targetCode(), i).then(function (v) { return v ? { ok: true, text: v.text, same: false, engine: String(v.engine || 'prewarm') + ' (saved)', fromCache: true, prewarm: true, at: Date.now() } : null; }, function () { return null; });
  }
  function toDisk(i, r) {
    var b = diskBucket();
    if (!b || !window.fetch || st.diskOff || !r || !r.ok || !r.text) return;
    if (st.disk && st.disk.bucket === b) st.disk.pages[i] = { text: r.text, same: !!r.same, engine: r.engine || '' };
    fetch('/api/v1/page-cache/' + encodeURIComponent(b) + '/' + i, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: r.text, same: !!r.same, engine: String(r.engine || '').replace(/ \(saved\)$/, '') }) }).catch(function () { /* a bonus */ });
  }
  function scoreOf(r) { return !r || r.aborted ? 'ignore' : r.ok ? 'ok' : (r.code === 'CLOUD_RATE_LIMIT' || r.code === 'NETWORK') ? 'fail' : 'ignore'; }
  function updateFlowInfo() {
    var el; try { el = $('flowInfo'); } catch (e) { return; }              // the page may already be gone (closing tab)
    if (!el) return;
    var s = flow.stats(), waiting = s.queued[0] + s.queued[1] + s.queued[2], hits = tcache.stats().hits || 0;
    el.textContent = s.running + waiting ? '\u26A1 ' + s.running + '/' + s.limit + ' translating, ' + waiting + ' waiting' + (hits ? ', ' + hits + ' from saved' : '') : hits ? '\u26A1 ' + hits + ' page(s) from saved translations' : '';
  }

  /* V5.4.3 PAGE-AHEAD: the pages around the one on screen (next 3, previous 1) that are not translated yet are sent to the server in ONE small call; it translates
     them in parallel, so Next / Prev / a page number speaks at once. Nothing happens offline, in other modes, or without js/v543-page-ahead.js. */
  function aheadWindow(code) {
    var AH = window.PDFVOICE_ahead, src = (st.doc && st.doc.detectedLanguage) || 'en';
    if (!AH || !st.doc || !AH.usable(engineMode(), src, code)) return;
    var around = nextPages(3), back = firstReadable(st.page - 1, -1), texts = [];
    if (back >= 0) around.push(back);
    around.forEach(function (p) { var t = st.trans[transKey(p)]; if (!(t && t.ok)) { var x = anchoredText(p); if (x) texts.push(x); } });
    AH.warm(texts, src, code, [st.doc.documentId, st.page, code].join('|'));
  }
  function ensureTranslation(i, force) {
    var code = targetCode();
    if (code === 'orig' || !isReadable(i)) return Promise.resolve(null);
    var key = transKey(i);
    if (i === st.page) aheadWindow(code);                             // V5.4.3 PAGE-AHEAD: the next 3 pages + the previous one start on the server now
    if (fresh(key)) return Promise.resolve(st.trans[key]);
    /* V4.4.4.4.1: a request started under an OLDER language epoch (the child clicked Persian -> Hindi -> Tamil -> Persian) is never waited for again - it was cancelled.
       Waiting for it is what left "Translating to Persian..." on the screen for ever. */
    if (st.inflight[key] && st.inflightEpoch[key] === flow.epoch) return st.inflight[key];
    if (!st.loadStart[key]) st.loadStart[key] = Date.now();
    var mode = engineMode(), ce = cloudEngineOf(mode), docId = st.doc.documentId, ck = cacheKey(i);
    var lane = i === st.page ? 'now' : (force || isNextPage(i)) ? 'next' : 'idle';
    function guard() { return !!st.doc && st.doc.documentId === docId && transKey(i) === key && (force || i === st.page || nextPages(prefetchN()).indexOf(i) >= 0); }
    function attempt(n, signal) {
      if (signal.aborted) return Promise.resolve(aborted());
      if (ce && !coastalInvolved(code) && !isAuto() && cloudUnusable(ce)) return edgeInstead(i, code, signal, ce);      // V4.4.4.4 (round 2): no key -> Edge at once, no request to the cloud
      var p = coastalInvolved(code) || isAuto() ? coastalPage(i, code, anchoredText(i), signal) : mode === 'translate' ? quickPage(i, code, signal) : ce ? cloudPage(i, code, ce, anchoredText(i), signal) : ollamaPage(i, code, mode, anchoredText(i), signal);   // V4.4.4.4: anchoredText(i) = the page text with the gender of named people spelled out (was pageText(i)): the translator no longer guesses "he" for a name (reason: "Manasa" the girl became a boy)
      if (ce && !coastalInvolved(code) && !isAuto()) { var cp = p; p = cp.then(function (r0) { return r0.ok || r0.aborted || !cloudFailCode(r0.code) ? r0 : edgeInstead(i, code, signal, ce, r0.message); }); }   // V4.4.4.4 (round 2): the cloud could not answer -> Edge
      return p.then(function (r) {
        if (r.ok || r.aborted || !TRANSIENT[r.code] || n >= 2 || !guard()) return r;
        status('The translator hiccuped - trying page ' + (i + 1) + ' again...');
        return delay(600 * (n + 1), signal).then(function () { return attempt(n + 1, signal); });
      });
    }
    st.inflightEpoch[key] = flow.epoch;
    var mine = st.inflight[key] = always(fromCache(i).then(function (hit) { return hit || fromDisk(i); }).then(function (hit) { return hit || fromPrewarm(i); }).then(function (hit) {   // V5.2.2: + fromPrewarm (pages DARCL translated at start-up)
      /* V5.3.3.3 (owner's screenshot 4 Dec 2026: Kannada text under "Reading now - Spanish"): a page saved earlier that is NOT in the letters of the chosen language
         (an online answer that came back untranslated) is not shown again - the page is translated afresh and the good answer replaces the saved one. */
      if (hit && !hit.same && window.PDFVOICE_untranslated && window.PDFVOICE_untranslated(anchoredText(i), hit.text, code)) hit = null;
      if (hit) return hit;
      /* V5.4.3 PAGE-AHEAD (js/v543-page-ahead.js + Java microservice /api/v1/page-ahead): the page goes to the server at once (joined if it was already started
         ahead); Edge only starts when that answer is not there within AH.FIRST_MS, and then the first good answer wins. Offline = straight to Edge, as before.
         OLD (still the path when Page-Ahead is not usable):
      var pr = flow.submit({ lane: lane, key: key, guard: guard, score: scoreOf, run: function (signal) { return attempt(0, signal); } });
      updateFlowInfo();
      return pr; */
      var AH = window.PDFVOICE_ahead, asrc = st.doc.detectedLanguage || 'en';
      function viaFlow(cancelBox) { var p0 = flow.submit({ lane: lane, key: key, guard: guard, score: scoreOf, run: function (signal) { var ac = AH ? AH.link(signal) : null; if (cancelBox && ac) cancelBox.ac = ac; return attempt(0, ac ? ac.signal : signal); } }); updateFlowInfo(); return p0; }
      if (!AH) return viaFlow(null);
      var box = {}, cut = function () { if (box.ac) box.ac.abort(); }, ceil = lane === 'now' ? AH.CEIL_NOW : AH.CEIL_NEXT;
      if (!AH.edgeMode(engineMode())) return viaFlow(null);                                  // Ollama / Orate / Teach / paid cloud: exactly as before
      if (!AH.usable(engineMode(), asrc, code)) return AH.ceiling(viaFlow(box), ceil, cut);  // offline: Edge, but a hung page can never hold the lane for ever
      var ap = AH.page(anchoredText(i), asrc, code);
      return AH.first(ap, AH.FIRST_MS).then(function (quick) {
        if (quick) return quick;
        return AH.ceiling(AH.either(viaFlow(box), ap, cut), ceil, cut);
      });
    }).then(function (r) {
      if (r && r.ok && window.ArebhasheGlossary && key.indexOf('|kn|arebhashe|') > 0) r = window.ArebhasheGlossary.apply(r, true);   // V5.2.5: Kannada page + the client's Arebhashe word list (js/v525-arebhashe.js)
      if (r && r.aborted) r = { superseded: true, aborted: true };
      if (r && !r.superseded) { r.at = r.at || Date.now(); if (!(st.trans[key] && st.trans[key].ok && !r.ok)) st.trans[key] = r; if (st.trans[key].ok) { r = st.trans[key]; delete st.partial[key]; delete st.loadStart[key]; } if (r.ok && !r.fromCache && !r.fallback && ck) tcache.put(ck, r); if (r.ok && !r.fromDisk && !r.fallback) toDisk(i, r);   /* V5.2.3: a stand-in (Kannada for Tulu / Sanskrit / Konkani) is never saved as the real translation */ if (r.ok) schedulePull(); }   // V4.4.4.4.1: a page the server queue already filled is never overwritten by a late failure
      return r;
    }, function (e) { return { ok: false, code: 'TRANSLATION_FAILED', message: (e && e.message) || 'The translation failed.' }; })
      , function () { if (st.inflight[key] === mine) { delete st.inflight[key]; delete st.inflightEpoch[key]; } refreshChip(); updateFlowInfo(); });
    return mine;
  }
  /* V4.4.4.2 - the whole PDF is pulled in by itself: once one page of the chosen language is translated, every other page follows in the background (the page being read keeps priority),
     it does not stop until all pages are in (pages that failed - e.g. the model was still downloading - are tried again), the pages stay saved in this browser, and when all are in the text is
     also written on this PC as <uploaded file name>_<language>.txt / .json (folder language-models/saved-translations). */
  var LIGHT_DOC_PAGES = 12, LOOKAHEAD = window.PDFVOICE_LOOKAHEAD || 4;
  function schedulePull() { if (st.pullTimer) return; st.pullTimer = setTimeout(function () { st.pullTimer = null; startPull(); }, 700); }
  function startPull() {
    if (!st.doc || targetCode() === 'orig') return;
    var docId = st.doc.documentId, code = targetCode(), key = docId + '|' + code + '|' + engineMode();
    if (st.queueOn === key) return;
    if (st.doc.loadingRest) return;                                         // V4.4.4.4.1 (round 4): pages 1-2 are translated directly; the pull starts when the whole document is in                                         // V4.4.4.4.1 (round 3): the server queue (RabbitMQ) is loading the remaining pages
    if (st.pullKey === key || st.manualKey === key) return;                 // the person pressed "Translate all pages" himself: that run reports its own progress
    st.pullKey = key; var my = (st.pullRun = (st.pullRun || 0) + 1), idx = [], done = 0, failed = 0, label = $('bgProgress'), btn = $('pretransBtn');
    for (var i = 0; i < st.doc.pages.length; i++) if (isReadable(i)) idx.push(i);
    function mine() { return my === st.pullRun && st.doc && st.doc.documentId === docId && targetCode() === code; }
    function show(t) { if (label && btn && !btn.disabled) label.textContent = t; }
    /* V4.4.4.3 update: the next page to fetch is always the first one AFTER the page being read (looked up again for every page, so it follows the person
       when a page is chosen at random), and only when everything ahead is in, the pages before it. Engines that take several calls work on several pages at once. */
    /* V4.4.4.4.5 - LIGHT PULL: a big PDF (more than LIGHT_DOC_PAGES readable pages) is no longer translated page by page ALL AT ONCE on this PC (that kept the CPU at 100% and froze the buttons):
       only the page on screen and the next LOOKAHEAD pages are kept ready, and the window moves as the child reads. "Translate all pages" still does the whole book on request. */
    var big = idx.length > LIGHT_DOC_PAGES, waitT = null, avgMs = 0, look = LOOKAHEAD;
    /* BALANCED: the window follows the machine's real speed - fast PC (page < 2.5 s) reads up to 12 pages ahead, slow PC keeps 3, so speed is never capped needlessly and the CPU never drowns */
    function tune(ms) { avgMs = avgMs ? avgMs * 0.6 + ms * 0.4 : ms; look = avgMs < 2500 ? 12 : avgMs < 6000 ? Math.max(LOOKAHEAD, 6) : 3; }
    var tried = {}, again = {}, active = 0, ended = false;
    function pick() {
      var cur = st.page, before = -1;
      for (var k = 0; k < idx.length; k++) {
        var p = idx[k];
        if (tried[p]) continue;
        var t = st.trans[transKey(p)];
        if (t && t.ok) { tried[p] = 1; done++; continue; }
        if (p > cur) return big && p > cur + look ? -2 : p;
        if (before < 0) before = p;
      }
      return big && before >= 0 ? -2 : before;
    }
    function step() {
      if (ended) return;
      if (!mine()) { ended = true; if (st.pullKey === key) st.pullKey = ''; return; }
      var p = pick();
      if (p === -2) { if (!waitT) waitT = setTimeout(function () { waitT = null; step(); }, 2500); return; }      // window is full: look again soon (cheap)
      if (p < 0) { if (!active) { ended = true; finish(); } return; }
      tried[p] = 1; active++; var tStart = Date.now();
      ensureTranslation(p, true).then(function (r) {
        active--; if (r && r.ok) tune(Date.now() - tStart);
        if (r && r.ok) done++; else if (r && !r.superseded) failed++; else if (r && r.superseded && mine() && (again[p] = (again[p] || 0) + 1) <= 3) tried[p] = 0;      // paused for the page being read: it comes round again
        /* V5: the line "Pulling the whole PDF in the background: N of M pages (K waiting)" is no longer shown (switched off, not deleted) - the pull itself runs exactly as before.
        show('Pulling the whole PDF in the background: ' + done + ' of ' + idx.length + ' pages' + (failed ? ' (' + failed + ' waiting)' : ''));
        */
        step();
      });
    }
    function finish() {
      if (st.doc && st.doc.partial) { st.pullKey = ''; return; }        // V4.4.4.5: only the preview is in - mergeFull() starts the pull again for the whole book
      if (failed) { st.pullKey = ''; st.pullTries = (st.pullTries || 0) + 1; if (st.pullTries < 8) setTimeout(function () { if (mine()) schedulePull(); }, 15000); return; }   // not stopping until every page is in
      st.pullTries = 0; show('All ' + idx.length + ' pages are translated and kept on this PC.');
      saveTranslation(docId, code, idx);
    }
    for (var w = Math.max(1, prefetchN()); w > 0; w--) step();
  }
  function saveTranslation(docId, code, idx) {
    if (!st.doc || st.doc.documentId !== docId || !window.fetch) return;
    var pages = idx.map(function (pi) { var t = st.trans[transKey(pi)]; return { page: pi + 1, text: t && t.ok ? t.text : '' }; });
    fetch('/api/v1/translations/save', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: st.doc.fileName || 'document.pdf', language: code, languageName: EdgeTranslate.name(code), pages: pages }) })
      .then(parse).then(function (o) { if (o.res.ok && o.json && o.json.savedAs) { var l = $('bgProgress'), b = $('pretransBtn'); if (l && b && !b.disabled) l.textContent = 'All ' + idx.length + ' pages translated - saved as ' + o.json.savedAs; } })
      .catch(function () { /* saving is a bonus: the pages stay in the browser anyway */ });
  }
  function refreshChip() {
    var c = $('engineChip'), ce = cloudEngineOf(engineMode());
    if (st.engineUp === true) { c.className = 'chip up'; if (st.lastEngine) c.textContent = 'Translation: ' + st.lastEngine + (ce ? ' (cloud)' : ''); }
    else if (st.engineUp === false) {
      c.className = 'chip down';
      c.textContent = isAuto() ? 'Translation: no engine answered - see the message'
        : engineMode() === 'translate' ? 'Translation: Edge translator not ready - click for the steps'
        : ce ? cloudEngineName(ce) + ' has no key yet - click for the steps' : 'Ollama is not running - needed for this mode';
    }
  }

  /* What will actually be spoken for page i (and in which language). */
  function readSource(i) {
    var orig = pageText(i);
    var det = (st.doc && st.doc.detectedLanguage) || 'en';
    if (targetCode() === 'orig') return { text: coastalText(det, orig), lang: det, translated: false };
    var t = st.trans[transKey(i)];
    /* V5.3: a hub-down stand-in ("Kannada instead of Sanskrit") is shown and read AS Kannada - never converted to Devanagari letters for the Hindi voice. */
    if (t && t.ok && t.fallback && t.fallbackLanguage) return { text: t.text, lang: t.fallbackLanguage, translated: true };
    if (t && t.ok) return { text: t.same ? coastalText(det, t.text) : coastalText(targetCode(), t.text), lang: t.same ? det : targetCode(), translated: !t.same };
    return { text: coastalText(det, orig), lang: det, translated: false, pending: !t, failed: t && !t.ok ? t : null };
  }

  /* ------------------------------------------------------------ rendering */
  function chunkSpans(box, text, nowIdx) {
    box.textContent = ''; box.removeAttribute('data-pic');           // V4.4.4.4.2: no longer showing a page picture
    ES.chunkText(text, 220).forEach(function (c, k) {
      var s = document.createElement('span'); s.className = 'chunk' + (k === nowIdx ? ' now' : ''); s.textContent = c + ' '; box.appendChild(s);
    });
  }
  /* Arabic and Persian read from right to left (the other languages keep the page's normal direction). */
  function applyDir(readLang) {
    if (!window.Coastal) return;
    var o = $('origPanel'), r = $('readingPreview'), od = st.doc && st.doc.detectedLanguage;
    if (window.Coastal.rtl(od)) o.setAttribute('dir', 'rtl'); else o.removeAttribute('dir');
    if (window.Coastal.rtl(readLang)) r.setAttribute('dir', 'rtl'); else r.removeAttribute('dir');
  }
  /* ------------------------------------------------------------ pages with a junk text layer: never shown, read by picture (OCR) instead */
  var OCR_LANGS = [['kan', 'Kannada'], ['tam', 'Tamil'], ['tel', 'Telugu'], ['mal', 'Malayalam'], ['urd', 'Urdu'], ['hin+mar', 'Hindi / Marathi'], ['eng', 'English'],
                    ['mar', 'Marathi'], ['san', 'Sanskrit (Devanagari)'], ['kan+mar', 'Konkani / Tulu (Kannada + Devanagari)'], ['ara', 'Arabic'], ['fas', 'Persian'],
                    /* V5.3.3.1: the server now names the language of an old-font page from its FONT (all 15 chips) - these hints must exist in the list, or the list showed Kannada */
                    ['ori', 'Odia'], ['urd+ara+fas', 'Urdu / Arabic / Persian'], ['spa', 'Spanish'], ['fra', 'French']];
  function garbledPages() { var out = []; if (st.doc) st.doc.pages.forEach(function (p, i) { if (!p.readable && p.blocks[0] && p.blocks[0].type === 'GARBLED_FONT') out.push(i); }); return out; }
  /* V5.3.3.3 - a book with NO text at all (owner's samples: 10th Kannada Maths and Social Science - 112 pages of outlined letters each) has no language to detect.
     School books carry the language in the file name ("10th std Kannada Maths 2026-27.pdf"), so the name decides; Kannada stays the last resort. */
  var NAME_OCR = [[/kannada|ಕನ್ನಡ/i, 'kan'], [/tamil/i, 'tam'], [/telugu/i, 'tel'], [/malayalam/i, 'mal'], [/urdu/i, 'urd'], [/hindi|हिन्दी|हिंदी/i, 'hin+mar'], [/marathi/i, 'mar'],
                  [/sanskrit|संस्कृत/i, 'san'], [/odia|oriya/i, 'ori'], [/konkani|tulu/i, 'kan+mar'], [/arabic/i, 'ara'], [/persian|farsi/i, 'fas'], [/spanish/i, 'spa'], [/french/i, 'fra'], [/english/i, 'eng']];
  function ocrLangFromName(name) {
    var n = String(name || ''), best = null, at = 1e9;
    NAME_OCR.forEach(function (x) { var m = x[0].exec(n); if (m && m.index < at) { at = m.index; best = x[1]; } });     // the language named FIRST ("Kannada ... English medium")
    return best;
  }
  function ocrLangFor(i) {
    var sel = document.getElementById('ocrLangSel');
    if (sel && sel.value) return sel.value;
    var hint = (st.doc.pages[i].blocks[0] || {}).content;
    if (hint) return hint;
    for (var k = 0; k < st.doc.pages.length; k++) { var b = st.doc.pages[k].blocks[0]; if (b && b.type === 'GARBLED_FONT' && b.content) return b.content; }
    return ocrLangFromName(st.doc.fileName) || 'kan';                   // V5.3.3.3: the file name first. OLD: return 'kan';
  }
  function garbledCard(orig, read, i) {
    var n = garbledPages().length, hint = ocrLangFor(i);
    [orig, read].forEach(function (box) { box.textContent = ''; });
    var card = document.createElement('div'); card.className = 'ocr-card';
    var h = document.createElement('div'); h.className = 'ocr-title'; h.textContent = '\uD83D\uDCF7 This page cannot be shown as text'; card.appendChild(h);
    var p = document.createElement('p');
    /* V5.4.2 (owner: "stop hoarding the OCR button with messages"): one short line; the button sits at the top of this panel (js/v542-ocr-top.js). Old line:
    p.textContent = 'It was typed with an old (non-Unicode) font, so the text inside the PDF is junk. The junk is hidden. The page can be read from its picture instead.'; */
    p.textContent = 'Old font - press \uD83D\uDCF7 "Read this page by picture" at the top of this panel.';
    card.appendChild(p);
    var row = document.createElement('div'); row.className = 'ocr-row';
    var lbl = document.createElement('label'); lbl.textContent = 'Language of the page '; var sel = document.createElement('select'); sel.id = 'ocrLangSel';
    /* V5.4.2 (owner, 4 Dec 2026): "remove the drop-down under 'Language of the page' and the text too - just the button". The list stays as a hidden SHADOW
       control: it still carries the language picked by itself (file name / detected language / the font hint) to ocrLangFor(); nothing to choose by hand. */
    lbl.hidden = true; lbl.className = 'wn-shadow'; lbl.setAttribute('aria-hidden', 'true'); sel.tabIndex = -1;
    OCR_LANGS.forEach(function (l) { var o = document.createElement('option'); o.value = l[0]; o.textContent = l[1]; if (l[0] === hint) o.selected = true; sel.appendChild(o); });
    lbl.appendChild(sel); row.appendChild(lbl);
    var b1 = document.createElement('button'); b1.type = 'button'; b1.id = 'ocrPageBtn'; b1.textContent = '\uD83D\uDCF7 Read this page by picture (OCR)'; b1.title = 'This page has no usable text - its words are read from the picture (OCR), then translated and spoken like any other page. The language is chosen by itself.';   /* V5.4.2: icon + an informative title (the language list is gone) */ b1.addEventListener('click', function () { ocrPage(i); }); row.appendChild(b1);
    if (n > 1) { var b2 = document.createElement('button'); b2.type = 'button'; b2.id = 'ocrAllBtn'; b2.className = 'ghost'; b2.textContent = 'Read all ' + n + ' such pages in the background'; b2.addEventListener('click', ocrAll); row.appendChild(b2); }
    card.appendChild(row);
    var st2 = document.createElement('div'); st2.id = 'ocrStatus'; st2.className = 'tiny'; card.appendChild(st2);
    orig.appendChild(card);
    var m = document.createElement('div'); m.className = 'muted'; m.textContent = 'Nothing to read yet - this page has no usable text layer.'; read.appendChild(m);
    $('transTag').textContent = '';
  }
  /* a button next to the page counter as soon as a PDF with junk pages is analysed - the user does not have to find the page first */
  /* V4.4.4.3: say exactly WHICH button to press (it glows) - only for pages that really have a picture-text to read */
  function ocrAdvice(m) {
    var n = st.doc ? garbledPages().length : 0;
    if (!n || !/old non-Unicode font/.test(m)) return m;
    /* V5.3.3.1: the word "junk" is gone from the button and from this advice. V5.3.3 line:
    return String(m).replace(..., '... Click the GLOWING button "Read ' + n + ' junk page(s) by picture" just below ...'); */
    return String(m).replace(/Press "Read by picture \(OCR\)"[^|]*/, '\uD83D\uDC49 ' + (st.ocrBusy ? 'These pages are being read from their picture now - they appear one by one. ' : 'Click the GLOWING button "\uD83D\uDCF7 Read ' + n + ' page' + (n > 1 ? 's' : '') + ' by picture" just below to read ' + (n > 1 ? 'these pages' : 'this page') + ' from the picture. '));
  }
  /* V5.3.1: THE FLICKER FIX. The old version emptied the box and built a NEW glowing button on every render / page change, so the button blinked and a click that landed
     in the instant between "removed" and "built" did nothing. Now the button is built ONCE per count of junk pages, is only updated when the count changes, keeps its
     state (glow stops after the first click) and is NEVER rebuilt while the pages are being read. It sits on the "Translate JSON & speak" line (index.html).
     V5.3.0 version, kept for reference below (line comments): */
  //   function refreshOcrBanner() {
  //     var box = document.getElementById('ocrBanner'); if (!box) return;
  //     box.textContent = '';
  //     var g = st.doc ? garbledPages() : [];
  //     if (!g.length) return;
  //     var b = document.createElement('button'); b.type = 'button'; b.id = 'ocrBannerBtn'; b.className = 'ghost';
  //     b.className = 'ghost ocr-glow';
  //     b.textContent = '\uD83D\uDCF7 Read ' + g.length + ' junk page' + (g.length > 1 ? 's' : '') + ' by picture';
  //     b.title = 'These pages were typed with an old font; their text layer is junk and is hidden. OCR reads them from their picture.';
  //     b.addEventListener('click', function () { b.classList.remove('ocr-glow'); if (g.length === 1) { gotoPage(g[0], false); ocrPage(g[0]); } else ocrAll(); });
  //     box.appendChild(b);
  //     try { if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); } catch (e) { /* old browser */ }
  //   }
  var ocrBtnClicked = false;
  function refreshOcrBanner() {
    var box = document.getElementById('ocrBanner'); if (!box) return;
    var g = st.doc ? garbledPages() : [];
    var b = document.getElementById('ocrBannerBtn');
    if (!g.length) { if (b && b.parentNode) b.parentNode.removeChild(b); ocrBtnClicked = false; return; }
    /* V5.3.3.1: "junk" removed from the label. V5.3.3 line: var label = '\uD83D\uDCF7 Read ' + g.length + ' junk page' + (g.length > 1 ? 's' : '') + ' by picture'; */
    var label = st.ocrBusy ? '\uD83D\uDCF7 Reading by picture... ' + g.length + ' page' + (g.length > 1 ? 's' : '') + ' to go'
                           : '\uD83D\uDCF7 Read ' + g.length + ' page' + (g.length > 1 ? 's' : '') + ' by picture';
    if (b && b.getAttribute('data-n') === String(g.length) && b.getAttribute('data-busy') === String(!!st.ocrBusy)) return;   // nothing changed: leave the button alone (no blink)
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'ocrBannerBtn';
      b.className = 'ghost' + (ocrBtnClicked ? '' : ' ocr-glow');
      b.title = 'These pages were typed with an old font; their text layer is junk and is hidden. They are read from their picture (OCR).';
      b.addEventListener('click', function () {
        ocrBtnClicked = true; b.classList.remove('ocr-glow');
        var now = garbledPages();                                                          // the CURRENT list, not the one from when the button was built
        if (!now.length) return;
        if (st.ocrBusy) { setOcrStatus(st.ocrLast || 'Reading by picture is already running - the pages appear one by one.'); return; }   // V5.3.3.1: a second click never starts a second job
        if (now.length === 1) { gotoPage(now[0], false); ocrPage(now[0]); } else ocrAll();
      });
      box.appendChild(b);
    }
    b.textContent = label; b.setAttribute('data-n', String(g.length)); b.setAttribute('data-busy', String(!!st.ocrBusy));
    if (st.ocrBusy) b.classList.add('ocr-busy'); else b.classList.remove('ocr-busy');
  }
  function setOcrStatus(t) { var e = document.getElementById('ocrStatus'); if (e) e.textContent = t; var b = $('bgProgress'); if (b && t) b.textContent = t; if (t) st.ocrLast = t; }

  /* the picture-read text becomes the text of that page */
  function applyOcr(i, text, hit) {
    var clean = String(text || '').replace(/\n{3,}/g, '\n\n').trim();
    if (!clean) return false;
    var pg = st.doc.pages[i];
    st.doc.pages[i] = { sequence: pg.sequence, readable: true, ocr: true, hitRate: hit, blocks: [{ type: 'TEXT', content: clean }] };
    st.doc.readablePages = (st.doc.readablePages || 0) + 1;
    Object.keys(st.trans).forEach(function (k) { if (k.indexOf(st.doc.documentId + '|' + i + '|') === 0) delete st.trans[k]; });
    var left = garbledPages().length;
    $('skipInfo').textContent = (st.doc.skippedContent || []).filter(function (m) { return left > 0 || !/old non-Unicode font/.test(m); }).map(ocrAdvice).join(' | ');
    keepDoc();
    renderLinks(); refreshOcrBanner();
    return true;
  }

  function ocrError(res, json) { showError(res, json); }

  function ocrPage(i) {
    if (!st.file) { notice('warning', 'MISSING_FILE', 'The PDF is no longer here', 'Choose the PDF again and press Analyze.', null); return; }
    var lang = ocrLangFor(i), fd = new FormData();
    fd.append('file', st.file); fd.append('page', String(i + 1)); fd.append('lang', lang);
    var b = document.getElementById('ocrPageBtn'); if (b) b.disabled = true;
    setOcrStatus('Reading page ' + (i + 1) + ' by picture... this takes a few seconds.');
    clearNotice();
    fetch('/api/v1/ocr/page', { method: 'POST', body: fd }).then(parse).then(function (o) {
      if (!o.res.ok) { setOcrStatus(''); if (b) b.disabled = false; ocrError(o.res, o.json); return; }
      var ok = applyOcr(i, o.json.text, o.json.dictionaryHitRate);
      setOcrStatus('');
      if (!ok) { if (b) b.disabled = false; notice('warning', 'OCR_BAD_PAGE', 'No text was found in the picture', 'The page may only hold a drawing, or its letters are too small / faint to read.', null); return; }
      if (st.page === i) gotoPage(i, false); else render();
      if (o.json.dictionaryHitRate != null && o.json.dictionaryHitRate < 0.5) $('transTag').textContent = '- read from the picture (low confidence)';
    }).catch(function () { setOcrStatus(''); if (b) b.disabled = false; notice('error', 'NETWORK', 'Cannot reach the server', 'The request did not reach the application.', 'Check that the application is running.'); });
  }

  /* ALL garbled pages in one background job (RabbitMQ when it is on): pages appear one by one while you read */
  /* V5.3.3.1 - THE DEAD BUTTON: this job used the same cancel counter (st.bgRun) as the background translation. Analyze had already started that translation
     (it took page 1 of a Nudi book for text), and the translation bumped st.bgRun again a moment later - the picture job saw "cancelled" and stopped without a word,
     on every click. The picture job now has its OWN counter (st.ocrRun): only a new document (loadDoc) or a new picture job cancels it. V5.3.3 line:
    var pages = garbledPages(), my = ++st.bgRun, lang = ocrLangFor(pages[0]), fd = new FormData(); */
  function ocrAll() {
    if (!st.file) { notice('warning', 'MISSING_FILE', 'The PDF is no longer here', 'Choose the PDF again and press Analyze.', null); return; }
    var pages = garbledPages(); if (!pages.length) return;
    var my = st.ocrRun = (st.ocrRun || 0) + 1, lang = ocrLangFor(pages[0]), fd = new FormData();
    function mineOcr() { return my === st.ocrRun; }
    function endOcr() { if (mineOcr()) { st.ocrBusy = false; refreshOcrBanner(); } }
    st.ocrBusy = true; refreshOcrBanner();
    fd.append('file', st.file); fd.append('pages', pages.map(function (p) { return p + 1; }).join(',')); fd.append('lang', lang);
    var b = document.getElementById('ocrAllBtn'); if (b) b.disabled = true;
    setOcrStatus('Sending ' + pages.length + ' pages to be read by picture...');
    clearNotice();
    fetch('/api/v1/ocr/job', { method: 'POST', body: fd }).then(parse).then(function (o) {
      if (!o.res.ok) { setOcrStatus(''); if (b) b.disabled = false; endOcr(); ocrError(o.res, o.json); return; }
      var id = o.json.jobId, since = 0, started = Date.now(), where = o.json.queue === 'rabbitmq' ? 'RabbitMQ' : 'background queue', gotText = 0, misses = 0;
      (function poll() {
        if (!mineOcr()) return;
        fetch('/api/v1/jobs/' + encodeURIComponent(id) + '?since=' + since).then(parse).then(function (j) {
          if (!mineOcr()) return;
          misses = 0;
          if (!j.res.ok) { setOcrStatus(''); endOcr(); ocrError(j.res, j.json); return; }
          var d = j.json, pr = d.progress;
          if (pr) {
            (pr.items || []).forEach(function (it) { if (it.ok && applyOcr(it.page - 1, it.text, it.dictionaryHitRate)) gotText++; });
            since = pr.next || since;
            setOcrStatus('Reading by picture: ' + pr.done + ' / ' + pr.total + ' pages (' + where + ', ' + Math.round((Date.now() - started) / 1000) + ' s)' + (pr.failed ? ' - ' + pr.failed + ' could not be read' : ''));
            if (st.doc && st.page >= 0) gotoPageIfNowReadable();
          }
          if (d.status === 'FAILED') { var e = d.error || {}; setOcrStatus(''); endOcr(); notice('error', e.code || 'OCR_FAILED', 'Reading the pages by picture stopped', e.message, e.guidance, e.guide); return; }
          if (d.status === 'DONE') { endOcr(); setOcrStatus('Finished: ' + gotText + ' page(s) read by picture' + (pr && pr.failed ? ', ' + pr.failed + ' could not be read' : '')); if (st.doc) render(); try { document.dispatchEvent(new CustomEvent('pdfvoice:ocr-done', { detail: { pages: gotText } })); } catch (x) { /* old Edge */ } return; }
          setTimeout(poll, 1000);
        }).catch(function () {
          if (!mineOcr()) return;
          if (++misses <= 3) { setTimeout(poll, 2000); return; }                          // V5.3.3.1: a short network hiccup does not end the job
          setOcrStatus(''); endOcr(); notice('error', 'NETWORK', 'Cannot reach the server', 'The connection failed while the pages were being read.', 'Check that the application is running.');
        });
      })();
    }).catch(function () { setOcrStatus(''); if (b) b.disabled = false; endOcr(); notice('error', 'NETWORK', 'Cannot reach the server', 'The request did not reach the application.', 'Check that the application is running.'); });
  }
  function gotoPageIfNowReadable() { if (isReadable(st.page) && !st.playing) render(); }

  function render() {
    renderBoxes();
    followHighlight();
  }

  /* ------------------------------------------------------------ V4.4: the text follows the voice
     The highlighted piece is kept in the middle of its box (smooth scroll inside the box, never the whole page).
     When the child scrolls the box (wheel, touch, keys, scrollbar) following pauses, a "Back to reading" button appears, and it
     resumes by itself after a few quiet seconds. Clicking a piece makes the voice read from there. */
  var FOLLOW_PAUSE_MS = 6000, follow = { pausedUntil: 0, lastKey: '', timer: null };
  function followPaused() { return Date.now() < follow.pausedUntil; }
  function showFollowBtn(on) { var b = $('followBtn'); if (b) b.hidden = !on; }
  function pauseFollow() {
    if (!st.playing) return;
    follow.pausedUntil = Date.now() + FOLLOW_PAUSE_MS; showFollowBtn(true);
    clearTimeout(follow.timer);
    follow.timer = setTimeout(function () { if (!followPaused()) { showFollowBtn(false); follow.lastKey = ''; followHighlight(); } }, FOLLOW_PAUSE_MS + 50);
  }
  function resumeFollow() { follow.pausedUntil = 0; follow.lastKey = ''; showFollowBtn(false); followHighlight(); }
  function scrollToChunk(box) {
    var now = box && box.querySelector ? box.querySelector('.chunk.now') : null;
    if (!now || typeof box.scrollTo !== 'function' || box.scrollHeight <= box.clientHeight) return;
    var b = box.getBoundingClientRect(), r = now.getBoundingClientRect();
    var top = box.scrollTop + (r.top - b.top) - (box.clientHeight / 2 - r.height / 2);
    box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }
  function followHighlight() {
    if (!st.doc || st.chunkNow < 0 || followPaused()) return;
    var key = st.page + ':' + st.chunkNow;
    if (key === follow.lastKey) return;                                  // only when the voice moved to another piece
    follow.lastKey = key;
    scrollToChunk($('readingPreview')); scrollToChunk($('origPanel'));
  }
  function initFollow() {
    var read = $('readingPreview'); if (!read || $('followBtn')) return;
    var btn = document.createElement('button'); btn.id = 'followBtn'; btn.type = 'button'; btn.className = 'follow-btn'; btn.hidden = true;
    btn.textContent = '\u25B6 Back to reading'; btn.title = 'Scroll back to the piece being read and keep following the voice';
    btn.addEventListener('click', resumeFollow);
    read.parentNode.insertBefore(btn, read.nextSibling);
    [read, $('origPanel')].forEach(function (box) {
      if (!box) return;
      ['wheel', 'touchmove'].forEach(function (ev) { box.addEventListener(ev, pauseFollow, { passive: true }); });
      box.addEventListener('keydown', function (e) { if (/^(Arrow|Page|Home|End)/.test(e.key)) pauseFollow(); });
      box.addEventListener('mousedown', function (e) { if (e.offsetX > box.clientWidth) pauseFollow(); });      // the scrollbar
    });
    read.addEventListener('click', function (e) {
      var t = e.target;
      if (!st.doc || !t || !t.classList || !t.classList.contains('chunk')) return;
      var k = Array.prototype.indexOf.call(read.querySelectorAll('.chunk'), t);
      if (k < 0) return;
      resumeFollow();
      st.jumpChunk = k; st.chunkNow = k; follow.lastKey = '';
      if (st.playing) startPlayback(); else render();
    });
  }

  /* V4.4.4.4 (round 2): pages that are only a picture (slides, scans, School PDFs made from images) had no way to be read: the OCR card existed only for old-font pages.
     This card reuses garbledCard (same OCR button, same server call) with its own wording; the language list starts at the document's language. Old behaviour for other pages is unchanged. */
  function pictureCard(orig, read, i) {
    try {
      garbledCard(orig, read, i);
      var card = orig.querySelector('.ocr-card'); if (!card) return false;
      var h = card.querySelector('.ocr-title'); if (h) h.textContent = '\uD83D\uDCF7 This page is a picture (slide or scan)';
      /* V5.4.2: one short line (the button is at the top of the panel). Old text: 'There is no text inside this page, only a picture. Press the button to read the words in the picture (OCR), then they are translated and spoken like any other page.' */
      var p = card.querySelector('p'); if (p) p.textContent = 'Only a picture on this page - press \uD83D\uDCF7 "Read this page by picture" at the top of this panel.';
      var all = document.getElementById('ocrAllBtn'); if (all && all.parentNode) all.parentNode.removeChild(all);
      /* V5.3.3.2: a book with NO readable page has no language to detect - the guess was "Marathi" for a Kannada book. Then Kannada (the schools' language)
         is offered; the person can still pick another one. OLD: want = map[detectedCode()] */
      var map = { en: 'eng', kn: 'kan', ta: 'tam', te: 'tel', ml: 'mal', ur: 'urd', hi: 'hin+mar', mr: 'mar', ar: 'ara', fa: 'fas', sa: 'san', or: 'ori', es: 'spa', fr: 'fra' }, sel = document.getElementById('ocrLangSel');
      /* V5.3.3.3: no readable page -> the language in the file name, then Kannada. OLD: ... : 'kan'; */
      var want = (st.doc && (st.doc.readablePages || 0) > 0) ? map[detectedCode()] : (ocrLangFromName(st.doc && st.doc.fileName) || 'kan');
      if (sel && want) sel.value = want;
      var b = document.getElementById('ocrPageBtn'); if (b) b.classList.add('ocr-glow');
      return true;
    } catch (e) { return false; }
  }

  /* V4.4.4.4.2 - "Original - page N" in Mode Auto shows the page EXACTLY as it is in the uploaded PDF (a picture drawn by the server from the file):
     English or any language, screenshots with text, pictures with text, old-font pages - nothing is converted or cleaned. The extracted text is one click away
     ("Show the text"); Word / RTF / TXT files (no PDF pages) and an older server simply keep the text view. */
  function pagePictureOn() {
    return isAuto() && !st.origAsText && !!st.doc && !(st.picFail && st.picFail[st.doc.documentId]);
  }
  function pagePicture(orig, i, prepend) {
    var id = st.doc.documentId, key = id + '/' + (i + 1);
    if (!prepend && orig.getAttribute('data-pic') === key) return;             // already showing this page: no flicker while the voice reads
    var box = document.createElement('div'); box.className = 'orig-page';
    var img = document.createElement('img'); img.alt = 'Page ' + (i + 1) + ' exactly as it is in the PDF';
    img.src = '/api/v1/documents/' + encodeURIComponent(id) + '/pages/' + (i + 1) + '/image?w=' + Math.min(1600, Math.max(600, Math.round((orig.clientWidth || 700) * Math.min(2, window.devicePixelRatio || 1))));
    img.onerror = function () { st.picFail = st.picFail || {}; st.picFail[id] = true; orig.removeAttribute('data-pic'); render(); };
    var bar = document.createElement('div'); bar.className = 'tiny orig-page-bar';
    var a = document.createElement('a'); a.href = '#'; a.textContent = 'Show the text instead';
    a.addEventListener('click', function (e) { e.preventDefault(); st.origAsText = true; orig.removeAttribute('data-pic'); render(); });
    bar.appendChild(document.createTextNode('Page ' + (i + 1) + ' as it is in the PDF  -  ')); bar.appendChild(a);
    box.appendChild(bar); box.appendChild(img);
    if (prepend) { orig.insertBefore(box, orig.firstChild); return; }
    orig.innerHTML = ''; orig.setAttribute('data-pic', key); orig.appendChild(box);
  }
  function renderBoxes() {
    var orig = $('origPanel'), read = $('readingPreview');
    if (!st.doc) { orig.textContent = read.textContent = 'Waiting...'; return; }
    var i = st.page, src = readSource(i);
    $('origTag').textContent = '- page ' + (i + 1);
    var pic = pagePictureOn();                                                    // V4.4.4.4.2: Mode Auto - the page exactly as it is in the PDF
    if (!pic) orig.removeAttribute('data-pic');
    if (isAuto() && st.origAsText) {                                              // the way back to the picture
      var back = document.createElement('a'); back.href = '#'; back.className = 'tiny'; back.textContent = '  (show the page as in the PDF)';
      back.addEventListener('click', function (e) { e.preventDefault(); st.origAsText = false; render(); }); $('origTag').appendChild(back);
    }
    if (!isReadable(i)) {
      var why = blockedPage(i) ? 'BLOCKED' : (st.doc.pages[i].blocks[0] || {}).type;
      if (why === 'BLOCKED') { orig.textContent = read.textContent = '\uD83D\uDEE1\uFE0F Page ' + (i + 1) + ' is skipped (not suitable for school reading).';   /* V5.2.2 SCHOOL EDITION: was "... Choose Audience <private-edition mode> to read it." */ $('transTag').textContent = ''; return; }
      if (why === 'GARBLED_FONT') { garbledCard(orig, read, i); if (pic) pagePicture(orig, i, true); return; }
      if (why === 'IMAGE_ONLY' && pictureCard(orig, read, i)) { if (pic) pagePicture(orig, i, true); return; }      // V4.4.4.4 (round 2): slides / scans made of pictures get the same "Read by picture (OCR)" button
      if (why === 'LOADING') { orig.textContent = read.textContent = '\u23F3 Page ' + (i + 1) + ' is still loading through the background queue (RabbitMQ) - it appears in a moment.'; $('transTag').textContent = ''; if (pic) pagePicture(orig, i, true); return; }   // V4.4.4.4.1
      var msg = why === 'PENDING' ? 'This page is still being read in the background - it appears here by itself in a moment.'      /* V4.4.4.5 */
        : why === 'NOT_READ' ? 'This page was beyond the size limit and was not read.' : 'This page is a picture/scan - nothing to read.';
      orig.textContent = read.textContent = msg; $('transTag').textContent = ''; if (pic) pagePicture(orig, i, true); return;
    }
    var readingOrig = !src.translated;
    applyDir(src.lang);
    if (pic) pagePicture(orig, i, false); else                                     // V4.4.4.4.2: the picture instead of the extracted text (the text view is one click away)
    chunkSpans(orig, pageText(i), readingOrig ? st.chunkNow : -1);
    if (targetCode() === 'orig') { read.innerHTML = ''; chunkSpans(read, src.text, st.chunkNow); $('transTag').textContent = '- original'; return; }
    var lang = (langByCode(targetCode()) || {}).englishName || targetCode();
    if (src.translated) { if (st.wait && st.wait.key === transKey(i)) st.wait = null; chunkSpans(read, src.text, st.chunkNow); $('transTag').textContent = '- ' + lang + (st.trans[transKey(i)] && st.trans[transKey(i)].engine ? ' (' + st.trans[transKey(i)].engine + ')' : ''); return; }
    if (src.pending) {
      read.innerHTML = ''; var m = document.createElement('div'); m.className = 'muted'; m.textContent = 'Translating to ' + lang + '...'; read.appendChild(m); $('transTag').textContent = '';
      var part = st.partial[transKey(i)];                                  // V4.4.4.3 update: what is translated so far is shown at once, the rest follows
      if (part && part.text) { m.textContent = 'Translating to ' + lang + '... part ' + part.done + ' of ' + part.total + ' is ready:'; var pt = document.createElement('div'); pt.className = 'partial-trans'; pt.style.whiteSpace = 'pre-wrap'; pt.textContent = part.text; read.appendChild(pt); }
      loadLine(m, transKey(i));                                            // V4.4.4.4.1: load-time counter (+ the hand-off to the server queue after 2 minutes)
      return;
    }
    if (src.failed && window.PDFVOICE_READ_ORIGINAL_ON_FAIL !== true) {
      /* V4.4.4.4.1: a late / failed translation no longer fills "Reading now" with the ORIGINAL (English) text - that looked like "Persian was translated to English".
         The original stays in the left panel only; this panel says what is happening and fills itself in when the translation arrives. */
      read.textContent = '';
      var w = document.createElement('div'); w.className = 'muted';
      w.textContent = '\u23F3 The ' + lang + ' translation of this page is late (' + String(src.failed.message || 'no answer yet').replace(/[.\s]+$/, '') + '). It is tried again by itself - the original is NOT read aloud meanwhile.';
      read.appendChild(w);
      var part2 = st.partial[transKey(i)];
      if (part2 && part2.text) { var pt2 = document.createElement('div'); pt2.className = 'partial-trans'; pt2.style.whiteSpace = 'pre-wrap'; pt2.textContent = part2.text; read.appendChild(pt2); }
      loadLine(w, transKey(i));
      $('transTag').textContent = '- ' + lang + ' (waiting)'; return;
    }
    if (src.failed) {                                                      // the original lines (used only with window.PDFVOICE_READ_ORIGINAL_ON_FAIL = true)
      read.textContent = '';
      var n = document.createElement('div'); n.className = 'muted';
      n.textContent = 'This page could not be translated. ' + (src.failed.hint || src.failed.message) + ' - the original text is shown and read instead.';
      read.appendChild(n); chunkSpans(read, src.text, readingOrig ? st.chunkNow : -1);
      $('transTag').textContent = '- original (not translated)'; return;
    }
    chunkSpans(read, src.text, st.chunkNow);
  }

  /* V4.4.4.4.1: "Load time 0:42" under the waiting message, and what the server queue is doing once the page was handed over */
  function loadLine(after, key) {
    if (!st.loadStart[key]) st.loadStart[key] = Date.now();
    var d = document.createElement('div'); d.className = 'load-line';
    d.innerHTML = '\u23F1 Load time <b id="loadClock">' + clockText(loadSecs(key)) + '</b>' + (ESCALATE_MS ? ' <span class="tiny">(after ' + Math.round(ESCALATE_MS / 60000) + ' min the remaining pages go to the server queue)</span>' : '');
    if (st.escalation && st.escalation.code === targetCode()) { var e = document.createElement('div'); e.className = 'tiny esc-line'; e.textContent = st.escalation.text; d.appendChild(e); }
    after.parentNode.insertBefore(d, after.nextSibling);
    waitTicker();
  }

  /* ------------------------------------------------------------ speaking */
  function stopSpeech() { speaker.stop(); if (cloudSpeaker) cloudSpeaker.stop(); }
  function cancelRun() { st.run++; stopSpeech(); }

  /* Speaks text with the cloud voice (Sarvam Bulbul v3) when chosen and available for the language.
     V4.4: if the cloud refuses or stops - before the first sound OR in the middle of the text - the Edge voice continues at once
     from the SAME piece (startChunk), the VoiceRouter remembers the refusal so the next pieces go straight to Edge without even
     asking the cloud, and one calm notice says so. cb.startChunk starts at a given piece (the piece the child clicked). */
  function speakText(text, cb) {
    var startAt = cb.startChunk || 0, textLang = cb.lang || null, o = opts(textLang || readLangCode());      // V5.3.1: opts(lang) - the profile of the language that is REALLY spoken
         // textLang = the language of the text that is REALLY spoken (original while it is not translated)
    function viaEdge(fromChunk) {
      var plan = voicePlan(textLang);
      if (!plan.voice) {                                                  // no installed voice speaks this language: say so - a default voice would read only the symbols
        var nm = (langByCode(voiceLangFor(textLang || readLangCode())) || { englishName: textLang || readLangCode() }).englishName;
        if (cb.onError) cb.onError({ code: 'no-voice', message: 'No ' + nm + ' voice is installed in this browser, so nothing can be read aloud in ' + nm + '. ' + ES.friendlyError('no-voice') });
        return;
      }
      /* V5.3.3.1: English words go to the chosen English accent - South Indian or Philippines (female) - never the page voice's foreign built-in English (js/v5331-english-accent.js) */
      var ea = {}; try { ea = (window.WNEnglishAccent && window.WNEnglishAccent.speakOptions(plan.voice, voiceLangFor(textLang || readLangCode()))) || {}; } catch (x) { ea = {}; }
      speaker.speak(text, { voice: plan.voice, fallbacks: plan.fallbacks, lang: plan.locales[0], rate: o.rate, pitch: o.pitch, volume: o.volume, gapMs: ea.gapMs != null ? ea.gapMs : o.gap,
                            englishVoice: ea.englishVoice || null, englishFallback: ea.englishFallback || null, englishAll: !!ea.englishAll, englishRate: ea.englishRate, englishPitch: ea.englishPitch,
                            natural: window.PDFVOICE_NATURAL_VOICE !== false, expressive: o.expressive,       // V5.0.1: natural narration (js/speech.js prosody)
                            startChunk: fromChunk, onChunk: cb.onChunk, onEnd: cb.onEnd, onError: cb.onError,
                            onFallback: function (f) {            // V4.4.4.1: say it when another voice takes over (e.g. the male voice after the female one could not start)
                              if (f && f.code === 'no-start' && f.from && navigator.onLine !== false) noteSilentVoice(f.from);    // V5.3.3.3: remembered (see silentVoice)
                              st.voiceFallbackNote = (f.from && f.from.name ? shortVoice(f.from.name) : 'The chosen voice') + ' could not start (' + (f.code || 'no answer') + ') - ' + (f.to && f.to.name ? shortVoice(f.to.name) : 'another voice') + ' reads instead.';
                              try { updateVoiceInfo(); } catch (x) { /* page closing */ }
                            } });
    }
    if (cloudVoiceActive(textLang) && (!voiceRouter || voiceRouter.allowCloud())) {
      var my = st.run, confirmed = false;
      cloudSpeaker.speak(text, { lang: cloudLangFor(textLang || readLangCode()), speaker: $('voiceSel').value, rate: o.rate, startChunk: startAt,
        onChunk: function (k, n, t) { if (!confirmed) { confirmed = true; if (voiceRouter) voiceRouter.success(); } if (cb.onChunk) cb.onChunk(k, n, t); },
        onEnd: cb.onEnd,
        onError: function (e) {
          if (my !== st.run) return;
          if (voiceRouter) voiceRouter.failure(e.code, { retryInMs: e.retryInMs });
          if (!st.warnedVoice) {
            st.warnedVoice = true;
            notice('warning', e.code === 'CLOUD_KEY_MISSING' ? 'CLOUD_KEY_MISSING' : 'CLOUD_VOICE_FALLBACK',
                   e.started ? 'The cloud voice stopped - the Edge voice continues from the same sentence' : 'The cloud voice is not available - the Edge voice is used',
                   e.message, e.hint, e.guide);
          }
          fillVoices();
          viaEdge(e.chunk != null ? e.chunk : startAt);
        } });
      return;
    }
    viaEdge(startAt);
  }

  function opts(lang) {
    /* V5.3.1: no Style drop-down any more - everything is read in the default "Warm" style (to bring the list back: restore the select in index.html and the line below).
    var nila = $('styleSel').value === 'nila', more = CALM_STYLES[$('styleSel').value] || (window.PDFVOICE_EXTRA_STYLES || {})[$('styleSel').value]; */
    var STYLE_NOW = 'warm', nila = STYLE_NOW === 'nila', more = CALM_STYLES[STYLE_NOW] || (window.PDFVOICE_EXTRA_STYLES || {})[STYLE_NOW];
    if (more) return { rate: more.rate, pitch: more.pitch, volume: more.volume, gap: more.gap, expressive: more.expressive };     // V4.4.4.4.2 (V5.0.1: + expressive)
    /* V5.3.1: HUMAN VOICE - per-language speed, natural pitch, breaths between sentences and natural prosody (js/v531-human-voice.js). The old line below is the fallback when the profile file is off. */
    var H = !nila && window.PDFVOICE_humanFor ? window.PDFVOICE_humanFor(lang || readLangCode(), wantGender()) : null;
    if (H) return { rate: H.rate, pitch: H.pitch, volume: WARM.volume, gap: H.gap, expressive: H.e };
    return { rate: nila ? NILA.rate : EASY_RATE, pitch: nila ? NILA.pitch : WARM.pitch, volume: nila ? NILA.volume : WARM.volume, gap: 0 };
  }

  function speechFailed(e) {
    st.playing = false; $('playBtn').textContent = 'Play'; status('');
    notice('warning', 'NO_VOICE', 'The voice could not speak', e.message, 'Open the app in the NEW Microsoft Edge (online), or press "Check voices" to audition the voices and fix what is missing.');
    if (window.VoiceDoctor && !st.doctorShown) { st.doctorShown = true; try { window.VoiceDoctor.flag(window, 'A voice could not start - click to check the voices'); } catch (x) { /* the notice above already explains */ } }     // V4.4.4.3 update: no window opens by itself - the "Check voices" link at the top glows until it is clicked
  }

  function startPlayback() {
    if (!st.doc) return;
    var my = ++st.run;
    stopSpeech();
    var i = st.page;
    if (!isReadable(i)) { var n = firstReadable(i + 1, 1); if (n < 0 && st.doc.partial) { st.waitFull = true; status('The first pages are still being read - the voice starts by itself in a moment...'); return; } if (n < 0) return finish(); st.page = i = n; renderLinks(); }   // V4.4.4.5: wait for the rest of the book
    var needs = targetCode() !== 'orig' && !fresh(transKey(i));
    if (needs) { status('Translating page ' + (i + 1) + '...'); render(); }
    var p = needs ? ensureTranslation(i) : Promise.resolve();
    /* V4.4.4.5 - EARLY VOICE: with Edge's translator the voice no longer waits for the WHOLE page. As soon as the short first piece (about 2 sentences) is
       translated it is spoken, and the rest of the page is translated meanwhile and read straight after it. Switch off: window.PDFVOICE_EARLY_VOICE = false. */
    var key = transKey(i);
    if (needs && window.PDFVOICE_EARLY_VOICE !== false && engineMode() === 'translate' && !coastalInvolved(targetCode()) && !cloudVoiceActive() && st.jumpChunk < 0) {
      firstPiece(key, my).then(function (part) {
        if (my !== st.run || !st.playing) return;
        if (!part) return whole();                                     // the whole page was ready first: the normal way
        var first = part.text, code = targetCode();
        status(''); fillVoices(); $('currentPage').textContent = i + 1; $('progressBar').value = i + 1; render();
        nextPages(prefetchN()).forEach(function (n) { ensureTranslation(n); });
        /* V4.4.4.4.2 BUG FIX: the highlight vanished after a sudden language change (the early voice had no highlight). It now follows the voice: the first lines are
           shown with the sentence being read marked, and the rest of the page continues the count where the first lines ended. */
        var firstCount = ES.chunkText(first, 220).length;
        speakText(coastalText(code, first), { lang: code, startChunk: 0,
          onChunk: function (k) { if (my !== st.run) return; st.chunkNow = k; var rd = $('readingPreview'); chunkSpans(rd, first, k); scrollToChunk(rd); },
          onError: function (e) { if (my === st.run) speechFailed(e); },
          onEnd: function () {
            if (my !== st.run || !st.playing) return;
            p.then(function () {
              if (my !== st.run || !st.playing) return;
              var t = st.trans[key];
              if (!t || !t.ok || t.same || String(t.text).indexOf(first) !== 0) { whole(); return; }      // unexpected: read the page the normal way
              var rest = String(t.text).slice(first.length).replace(/^\s+/, '');
              status(''); render();
              if (!rest) { goNext(); return; }
              speakText(coastalText(code, rest), { lang: code, startChunk: 0, onChunk: function (k) { if (my !== st.run) return; st.chunkNow = firstCount + k; render(); }, onEnd: function () { if (my === st.run && st.playing) goNext(); }, onError: function (e) { if (my === st.run) speechFailed(e); } });
            });
          } });
      });
      return;
    }
    p.then(whole);
    function goNext() {
      var n2 = firstReadable(st.page + 1, 1);
      if (n2 < 0 && st.doc && st.doc.partial) { st.waitFull = true; status('The next pages are still being read - the voice goes on by itself in a moment...'); return; }   // V4.4.4.5
      if (n2 < 0) return finish();
      st.page = n2; st.chunkNow = -1; renderLinks(); startPlayback();
    }
    function whole() {
      if (my !== st.run || !st.playing) return;
      status('');
      var src = readSource(i);
      /* V4.4.4.4.1: the player NEVER reads the original by itself while the chosen language is late or failed (the child chose Persian and heard English).
         It waits, shows the load-time counter, tries again by itself and speaks as soon as the translation is there. The old behaviour (read the original
         instead) comes back only with  window.PDFVOICE_READ_ORIGINAL_ON_FAIL = true  in index.html. */
      if (targetCode() !== 'orig' && !(st.trans[transKey(i)] && st.trans[transKey(i)].ok) && window.PDFVOICE_READ_ORIGINAL_ON_FAIL !== true) { waitThenPlay(i, my); return; }
      st.wait = null;
      if (src.failed && !st.warnedFallback) {
        st.warnedFallback = true;
        notice('warning', src.failed.code || 'TRANSLATION_FAILED', 'Reading the original text',
               src.failed.message, src.failed.hint || 'The Messages window shows the exact reason; press Play again.'   /* V5.3 - was: Press "Test translation" to see the exact reason, then press Play again. */, src.failed.guide);
      }
      fillVoices();
      if (targetCode() !== 'orig') nextPages(prefetchN()).forEach(function (n) { ensureTranslation(n); });               // pre-translate the next page(s) while this one is read
      $('currentPage').textContent = i + 1; $('progressBar').value = i + 1;
      var from = st.jumpChunk >= 0 ? st.jumpChunk : 0; st.jumpChunk = -1;
      if (from > 0) st.chunkNow = from;
      render();
      speakText(src.text, {
        lang: src.lang, startChunk: from,
        onChunk: function (k) { if (my !== st.run) return; st.chunkNow = k; render(); },
        onEnd: function () {
          if (my !== st.run || !st.playing) return;
          goNext();                                                     // V4.4.4.5: the same steps as before, now shared with the early voice
        },
        onError: function (e) { if (my === st.run) speechFailed(e); }
      });
    }
  }
  /* V4.4.4.5: resolves with the first translated piece of the page ({text}) the moment it exists, or null when the whole page is ready (or failed) first */
  function firstPiece(key, my) {
    return new Promise(function (resolve) {
      (function look() {
        if (my !== st.run || !st.playing) { resolve(null); return; }
        if (st.trans[key]) { resolve(null); return; }
        var part = st.partial[key];
        if (part && part.done >= 1 && part.text) { resolve({ text: part.text }); return; }     // everything translated so far: always the start of the finished page
        setTimeout(look, 40);
      })();
    });
  }
  /* V4.4.4.4.1 - the player waits for the translation of page i: tries again by itself (2 s, 4 s ... at most every 15 s), never speaks the original meanwhile */
  function waitThenPlay(i, my) {
    var key = transKey(i), t = st.trans[key], lang = (langByCode(targetCode()) || {}).englishName || targetCode();
    if (!st.wait || st.wait.key !== key) st.wait = { key: key, tries: 0 };
    if (!st.loadStart[key]) st.loadStart[key] = Date.now();
    st.wait.tries++;
    status('Waiting for the ' + lang + ' translation of page ' + (i + 1) + ' - the voice starts by itself when it is ready');
    render(); waitTicker();
    var gap = t && !t.ok ? Math.min(15000, 2000 * st.wait.tries) : 400;
    setTimeout(function () {
      if (my !== st.run || !st.playing || st.page !== i || !st.doc || transKey(i) !== key) return;
      var t2 = st.trans[key]; if (t2 && !t2.ok) delete st.trans[key];
      startPlayback();
    }, gap);
  }
  /* V4.4.4.4.1 - LOAD-TIME COUNTER: while the page on screen waits for its translation the counter in "Reading now" runs every second.
     After ESCALATE_MS (1 minute) the remaining pages are handed to the server's background queue (RabbitMQ when it is on) - see escalate(). */
  var ESCALATE_MS = window.PDFVOICE_ESCALATE_MS || 60000;      // V4.4.4.4.1: 1 minute (was 120000 = 2 minutes - too long)
  function loadSecs(key) { return st.loadStart[key] ? Math.max(0, Math.round((Date.now() - st.loadStart[key]) / 1000)) : 0; }
  function clockText(sec) { var m = Math.floor(sec / 60), s2 = sec % 60; return m + ':' + (s2 < 10 ? '0' : '') + s2; }
  function waitTicker() {
    if (st.waitTimer) return;
    st.waitTimer = setInterval(function () {
      if (!st.doc || targetCode() === 'orig' || !isReadable(st.page)) { clearInterval(st.waitTimer); st.waitTimer = null; return; }
      var key = transKey(st.page), t = st.trans[key];
      if (t && t.ok) { clearInterval(st.waitTimer); st.waitTimer = null; return; }
      var el = document.getElementById('loadClock'); if (el) el.textContent = clockText(loadSecs(key));
      if (st.loadStart[key] && Date.now() - st.loadStart[key] >= ESCALATE_MS) escalate();
    }, 1000);
  }
  function finish() { st.playing = false; $('playBtn').textContent = 'Play'; status('Finished'); try { readingComplete(); } catch (e) { /* the announcement is a bonus */ } }

  /* V4.4.4.3 - every page has been read: back to the first page with text, a flashing "what next" message, and a soft female voice says it twice */
  function clearDone() {
    var b = document.getElementById('doneBanner'); if (b && b.parentNode) b.parentNode.removeChild(b);
    (st.doneTimers || []).forEach(clearTimeout); st.doneTimers = [];
    if (st.doneSpeaking) { st.doneSpeaking = false; try { window.speechSynthesis.cancel(); } catch (e) { /* none */ } }
  }
  function readingComplete() {
    if (!st.doc || !(st.doc.readablePages > 0)) return;
    var first = firstReadable(0, 1); if (first >= 0 && st.page !== first) gotoPage(first, false);
    clearDone();
    var b = document.createElement('div'); b.id = 'doneBanner'; b.setAttribute('role', 'alert');
    b.innerHTML = '\u2705 <b>All pages have been read</b> - you are back on the first page.<br>\uD83D\uDC49 <b>Your next step:</b> press \u25B6 <b>Play</b> to listen again, choose another language, or upload another PDF. <span class="tiny">(click here to dismiss)</span>';
    b.addEventListener('click', clearDone);
    document.body.appendChild(b);
    st.doneTimers = [setTimeout(function () { document.addEventListener('pointerdown', clearDoneOnce, true); }, 600)];
    function clearDoneOnce() { document.removeEventListener('pointerdown', clearDoneOnce, true); clearDone(); }
    if (!cloudVoiceActive()) st.doneTimers.push(setTimeout(function () { speakDone(0); }, 2000));      // a breath after the last sentence; a cloud (Sarvam) voice keeps its own sound - only the flashing message then
  }
  function femaleVoice() {
    try { var ph = window.WNEnglishAccent && window.WNEnglishAccent.femaleVoice(); if (ph) return ph; } catch (e) { /* optional */ }     // V5.3.3.1: the Philippine narrator when chosen
    var vs = []; try { vs = window.speechSynthesis.getVoices() || []; } catch (e) { return null; }
    var en = vs.filter(function (v) { return /^en/i.test(v.lang || ''); });
    var pat = /(neerja|heera|swara|aria|jenny|zira|sapna|veena|kalpana|female|samantha|hazel|susan)/i;
    /* V4.4.4.4.2: South Indian accent only - a South Indian female voice, then the Indian English voices; never an American / British voice (Aria, Jenny, Zira ...) as before */
    var south = vs.filter(function (v) { return /^(kn|ta|te|ml)-IN$/i.test(v.lang || ''); });
    return south.filter(function (v) { return pat.test(v.name) || /pallavi|shruti|sobhana/i.test(v.name); })[0] || en.filter(function (v) { return /en-IN/i.test(v.lang) && pat.test(v.name); })[0]
      || south[0] || en.filter(function (v) { return /en-IN/i.test(v.lang); })[0] || null;
  }
  function speakDone(n) {
    if (n >= 2 || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') return;
    var u = new window.SpeechSynthesisUtterance('All pages have been read. I am waiting for you. Please choose your next step.');
    var v = femaleVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-IN';
    u.rate = 0.88; u.pitch = 1.1; u.volume = 1;
    u.onend = u.onerror = function () { st.doneSpeaking = false; st.doneTimers.push(setTimeout(function () { speakDone(n + 1); }, 2500)); };
    st.doneSpeaking = true;
    try { window.speechSynthesis.speak(u); } catch (e) { st.doneSpeaking = false; }
  }

  function play() {
    setOp('Play / Pause'); clearDone();
    if (!st.doc || st.doc.readablePages === 0) { notice('warning', 'MISSING_FILE', 'Nothing to read yet', 'Analyze a PDF that has text first.', null); return; }
    if (!speaker.supported() && !cloudVoiceActive()) { speechFailed({ message: ES.friendlyError('unsupported') }); return; }
    if (st.playing) { st.playing = false; st.jumpChunk = st.chunkNow; cancelRun(); $('playBtn').textContent = 'Resume'; status('Paused'); return; }   // V4.4: Resume continues from the same sentence
    clearNotice(); st.playing = true; $('playBtn').textContent = 'Pause';
    speaker.ready().then(function () { if (st.playing) startPlayback(); });
  }
  function stop() { st.playing = false; cancelRun(); st.chunkNow = -1; $('playBtn').textContent = 'Play'; status(''); if (st.doc) render(); }
  function step(dir) { if (!st.doc) return; var n = firstReadable(st.page + dir, dir); if (n >= 0) gotoPage(n, true); }

  /* ------------------------------------------------------------ JSON -> translated JSON -> voice */
  var JSON_PAGE_LIMIT = 40;       // pages translated per click (each page is one request; press again for more)

  function translateText(text, code) {      // one-off translation of a short text (not cached per page)
    var mode = engineMode();
    if (coastalInvolved(code)) return coastalPage(0, code, text).then(function (r) { return r.ok ? { ok: true, text: r.text, engine: r.engine } : { ok: false, message: r.message }; });
    if (mode === 'translate') {
      return EdgeTranslate.translate(text, st.doc.detectedLanguage || 'en', code).then(function (t) { return { ok: true, text: t, engine: 'edge-translator' }; })
        .catch(function (e) { return { ok: false, message: e.message }; });
    }
    var ce = cloudEngineOf(mode);
    if (ce) return cloudPage(0, code, ce, text);
    return ollamaPage(0, code, mode, text);
  }

  /* Translates the document JSON (every readable page, in order) into the chosen language, shows the translated JSON,
     then reads it aloud with the language's Natural voice - the same South Indian voices the Play button uses. */
  function translateJson() {
    setOp('Translate JSON & speak');
    clearNotice();
    if (!st.doc || st.doc.readablePages === 0) { notice('warning', 'MISSING_FILE', 'Nothing to translate yet', 'Analyze a PDF that has text first.', null); return; }
    var code = targetCode();
    if (code === 'orig') { notice('warning', 'CHOOSE_LANGUAGE', 'Choose a language first', 'The JSON is translated into the language selected under "Read in".', 'Pick Kannada, Tamil, Telugu, Malayalam, Urdu, Hindi, Marathi, Spanish, French or English.'); return; }
    var my = ++st.jsonRun, lang = (langByCode(code) || {}).englishName || code;
    var idx = []; for (var i = 0; i < st.doc.pages.length && idx.length < JSON_PAGE_LIMIT; i++) if (isReadable(i)) idx.push(i);
    var out = [], engine = '', failed = null, btn = $('jsonTransBtn');
    var btnText = btn.getAttribute('data-label') || btn.textContent, okCount = 0, badPages = [], lastBad = null;      // V4.4.4.4: see the notes below
    btn.setAttribute('data-label', btnText);
    btn.disabled = true;
    function progress(n) {
      $('jsonProgress').textContent = 'Translating page ' + n + ' of ' + idx.length + '...';
      /* V4.4.4.4: the progress used to sit only beside the button (often below the visible screen), so the button looked dead for minutes. It now also shows on the button itself and in the player's status line. */
      btn.textContent = 'Translating JSON ' + n + ' / ' + idx.length + '...'; status('Translating the JSON into ' + lang + ': page ' + n + ' of ' + idx.length + '...');
    }
    if (cloudEngineOf(engineMode())) idx.forEach(function (pi) { ensureTranslation(pi, true); });          // cloud: all pages in flight together, collected in order below
    var chain = Promise.resolve();
    idx.forEach(function (pi, n) {
      chain = chain.then(function () {
        if (my !== st.jsonRun || failed) return;
        progress(n + 1);
        return ensureTranslation(pi, true).then(function (r) {
          if (my !== st.jsonRun) return;
          if (r && r.superseded) { failed = { message: 'The language or mode was changed while the JSON was being translated.', hint: 'Press "Translate JSON & speak" again.' }; return; }
          /* V4.4.4.4: ONE page that cannot be translated (an odd cover page, a table of symbols, a model still downloading) stopped the whole JSON - the button seemed "not working".
             That page is now kept in its original language, marked translated:false with the reason, and the other pages go on. Only when NO page could be translated is it an error.
             The original line was:   if (!r || !r.ok) { failed = r || { message: 'No answer' }; return; } */
          if (!r || !r.ok) {
            lastBad = r || { message: 'No answer' }; badPages.push(pi + 1);
            out.push({ page: pi + 1, language: st.doc.detectedLanguage || 'en', translated: false, text: pageText(pi), error: lastBad.message || 'The translation failed' });
            return;
          }
          okCount++;
          engine = r.engine || engine;
          out.push({ page: pi + 1, language: r.same ? (st.doc.detectedLanguage || 'en') : code, translated: !r.same, text: r.text });
        });
      });
    });
    chain.then(function () {
      if (my !== st.jsonRun) return null;
      if (!failed && !okCount && lastBad) failed = lastBad;          // V4.4.4.4: nothing at all could be translated
      if (failed) { return null; }
      var skipped = (st.doc.skippedContent || []);
      return skipped.length ? translateText(skipped.join('\n'), code) : { ok: true, text: '' };
    }).then(function (sk) {
      btn.disabled = false; $('jsonProgress').textContent = ''; btn.textContent = btnText; status('');      // V4.4.4.4: the button gets its own label back
      if (my !== st.jsonRun) return;
      if (failed) {
        notice('warning', failed.code || 'TRANSLATION_FAILED', 'The JSON could not be translated', failed.message || 'The translation failed.', failed.hint || 'The Messages window shows which engine fails and why.' /* V5.3 - was: Press "Test translation" to see which engine fails and why. */);
        return;
      }
      var doc = { documentId: st.doc.documentId, fileName: st.doc.fileName, totalPages: st.doc.totalPages, readablePages: st.doc.readablePages,
                  detectedLanguage: st.doc.detectedLanguage, translatedTo: { code: code, language: lang, accent: $('accentSel').value || 'standard', engine: engine },
                  translatedPages: out, translatedPageCount: out.length, moreAvailable: st.doc.readablePages > out.length,
                  skipped: sk && sk.ok && sk.text ? sk.text.split('\n') : st.doc.skippedContent };
      $('jsonContainer').textContent = JSON.stringify(doc, null, 2);
      $('jsonTag').textContent = '(translated to ' + lang + ', ' + out.length + ' page' + (out.length === 1 ? '' : 's') + ')';
      if ($('jsonDetails')) $('jsonDetails').open = true;                 // V4.4.4.4: the translated JSON is shown (the preview was closed and nothing seemed to happen)
      if (badPages.length) notice('warning', lastBad && lastBad.code || 'TRANSLATION_FAILED', badPages.length + ' page' + (badPages.length === 1 ? '' : 's') + ' could not be translated', 'Page' + (badPages.length === 1 ? ' ' : 's ') + badPages.slice(0, 12).join(', ') + (badPages.length > 12 ? ' ...' : '') + ' stay in the original language in the JSON; all other pages are translated.', (lastBad && lastBad.hint) || 'Press "Test translation" to see which engine fails and why.');
      var first = out.length ? out[0].page - 1 : st.page;
      st.page = first; st.playing = true; $('playBtn').textContent = 'Pause';
      gotoPage(first, false);
      speaker.ready().then(function () { if (st.playing) startPlayback(); });
    });
  }

  /* "Translate all pages in background": the whole PDF goes to ONE server job (RabbitMQ when it is on, otherwise the in-app queue). The server
     translates the pages in parallel; this page polls ?since=N and puts every finished page into the page cache, so reading finds them ready. */
  /* Background translation for the coastal languages: every readable page, one after the other, through the Coastal Language service. */
  function pretranslateCoastal() {
    if (st.doc) st.manualKey = st.doc.documentId + '|' + targetCode() + '|' + engineMode(); st.pullRun = (st.pullRun || 0) + 1;
    var my = ++st.bgRun, label = $('bgProgress'), btn = $('pretransBtn'), idx = [], code = targetCode(), src = (st.doc && st.doc.detectedLanguage) || 'en';
    for (var i = 0; i < st.doc.pages.length; i++) if (isReadable(i)) idx.push(i);
    var todo = idx.filter(function (pi) { var t = st.trans[transKey(pi)]; return !(t && t.ok); }), have = idx.length - todo.length;
    if (!todo.length) { label.textContent = 'All pages are already translated.'; return; }
    btn.disabled = true; label.textContent = 'Sending ' + todo.length + ' pages to the language hub (translated in parallel)...';
    function oneByOne() {                                                      // the hub is not reachable: page after page, Edge first
      var done = 0, failed = 0, chain = Promise.resolve();
      todo.forEach(function (pi) {
        chain = chain.then(function () {
          if (my !== st.bgRun) return null;
          label.textContent = 'Translating page ' + (done + failed + 1) + ' of ' + todo.length + '...';
          return ensureTranslation(pi, true).then(function (r) { if (r && r.ok) done++; else failed++; });
        });
      });
      return chain.then(function () { if (my !== st.bgRun) return; btn.disabled = false; label.textContent = 'Translated ' + (have + done) + ' of ' + idx.length + ' pages' + (failed ? ' (' + failed + ' failed)' : '') + '.'; });
    }
    if (src === code) { btn.disabled = false; label.textContent = 'The PDF is already in this language.'; return; }
    /* V4.4.4.4: anchoredText(pi) instead of pageText(pi) - same gender anchoring as the page-by-page translation */
    window.Coastal.translateBatch(todo.map(function (pi) { return { page: pi + 1, text: anchoredText(pi) }; }), src, code, { engine: coastalEngineHint() }).then(function (r) {
      if (my !== st.bgRun) return null;
      if (!r.ok) return oneByOne();
      var ok = 0, bad = 0, warned = false;
      r.results.forEach(function (x) {
        var pi = x.page - 1;
        if (x.ok) { ok++; st.trans[transKey(pi)] = { ok: true, text: x.text, engine: x.engine, same: false, at: Date.now() }; st.engineUp = true; st.lastEngine = x.engine; }
        else { bad++; st.trans[transKey(pi)] = { ok: false, code: x.code, message: x.message, hint: x.hint, at: Date.now() }; }
        if (!warned && x.warnings && x.warnings.length) { warned = true; notice('info', 'COASTAL_NOTE', 'Please note', x.warnings[0], null); }
      });
      btn.disabled = false; label.textContent = 'Translated ' + (have + ok) + ' of ' + idx.length + ' pages' + (bad ? ' (' + bad + ' failed)' : '') + (r.elapsedMs ? ' in ' + (r.elapsedMs / 1000).toFixed(1) + ' s' : '') + '.';
      refreshChip(); if (st.doc && !st.playing) render();
      return null;
    });
  }
  /* V4.4.4.4 - NEW: "Translate all pages in background" with Edge / Ollama as the Mode no longer ends at a warning. The panel pops out briefly, then the Mode is set to
     "Translate - Sarvam" (Indian languages, when its key is set) or "Translate - Azure Translator" (when its key is set) and the background translation starts by itself.
     An engine whose key is NOT set is never chosen; with neither key the Mode is left as it is and the panel says which key to set. */
  function cloudEnabled(id) { var e = st.cloud && (st.cloud.engines || []).filter(function (x) { return x.id === id; })[0]; return !!(e && e.enabled); }
  var INDIAN_CODES = ['kn', 'ta', 'te', 'ml', 'hi', 'mr', 'ur', 'tcy', 'sa', 'kok'];
  function hideAutoNotice(ms) { clearTimeout(st.autoNoticeTimer); st.autoNoticeTimer = setTimeout(function () { if (/cloud mode first/i.test($('notice').textContent || '')) clearNotice(); }, ms); }
  function autoCloudMode() {
    var code = targetCode(), my = st.autoMode = (st.autoMode || 0) + 1;
    (st.cloud ? Promise.resolve(st.cloud) : loadCloudStatus()).then(function () {
      if (my !== st.autoMode) return;
      var sarvam = cloudEnabled('sarvam'), azure = cloudEnabled('azure'), pick = null;
      if (sarvam && (INDIAN_CODES.indexOf(code) >= 0 || !azure)) pick = 'translate-sarvam'; else if (azure) pick = 'translate-azure'; else if (sarvam) pick = 'translate-sarvam';
      if (!pick) { edgeBackgroundAll(); return; }     // V4.4.4.4.1: no cloud key - the button now WORKS: Microsoft Edge translates every page in the background (the warning below made it look dead)
      if (!pick) {
        notice('warning', 'CLOUD_UNSUPPORTED', 'Choose a cloud mode first', 'Background translation uses a cloud engine, but ' + (st.cloud ? 'neither Azure Translator nor Sarvam has a key on this server, so the Mode was left as it is.' : 'the server did not answer, so the Mode was left as it is.'),
               'Put the key in config/cloud-secret.properties (sarvam.api-key=... or cloud.azure.key=... and cloud.azure.region=...) and restart. Meanwhile the pages are translated one by one as you read.');
        hideAutoNotice(9000); return;
      }
      var label = pick === 'translate-sarvam' ? 'Translate - Sarvam' : 'Translate - Azure Translator';
      notice('warning', 'CLOUD_UNSUPPORTED', 'Choose a cloud mode first', 'Background translation uses a cloud engine.', 'Setting Mode to "' + label + '" for you - the background translation starts in a moment.');
      hideAutoNotice(3200);
      setTimeout(function () {
        if (my !== st.autoMode) return;
        $('modeSel').value = pick; fire($('modeSel'));
        setTimeout(function () { if (my === st.autoMode && cloudEngineOf(engineMode())) pretranslate(); }, 400);
      }, 1400);
    });
    return true;
  }
  /* V4.4.4.4.1 - "Translate all pages in background" without a cloud key: Microsoft Edge on this PC translates every missing page, one after the other, in the background
     (the page being read keeps priority), with a live counter. The pages are saved in the browser and on this PC like every other translated page. */
  function edgeBackgroundAll() {
    if (!st.doc || targetCode() === 'orig') return;
    var my = ++st.bgRun, code = targetCode(), docId = st.doc.documentId, label = $('bgProgress'), btn = $('pretransBtn'), idx = [], done = 0, failed = 0, started = Date.now();
    st.manualKey = docId + '|' + code + '|' + engineMode(); st.pullRun = (st.pullRun || 0) + 1;
    for (var i = 0; i < st.doc.pages.length; i++) if (isReadable(i)) idx.push(i);
    var cur = st.page, todo = idx.filter(function (pi) { var t = st.trans[transKey(pi)]; return !(t && t.ok); });
    todo.sort(function (a, b) { return (a >= cur ? 0 : 1) - (b >= cur ? 0 : 1) || a - b; });       // from the page on screen onwards, then the pages before it
    var have = idx.length - todo.length, lang = (langByCode(code) || {}).englishName || code;
    if (!todo.length) { label.textContent = 'All pages are already translated.'; return; }
    notice('info', 'INFO', 'Translating every page in the background', 'No cloud key (Azure / Sarvam) is set, so Microsoft Edge on this PC translates the ' + todo.length + ' missing page(s) into ' + lang + ' one after the other - keep reading meanwhile.', 'For many pages at once (RabbitMQ queue) put an Azure or Sarvam key in config/cloud-secret.properties and restart.');
    setTimeout(function () { if (/in the background/.test($('notice').textContent || '')) clearNotice(); }, 6000);
    btn.disabled = true;
    function mine() { return my === st.bgRun && st.doc && st.doc.documentId === docId && targetCode() === code; }
    var chain = Promise.resolve();
    todo.forEach(function (pi) {
      chain = chain.then(function () {
        if (!mine()) return null;
        label.textContent = 'Background (Edge on this PC): ' + (have + done) + ' / ' + idx.length + ' pages of ' + lang + ', ' + clockText(Math.round((Date.now() - started) / 1000)) + (failed ? ' - ' + failed + ' to retry' : '');
        return ensureTranslation(pi, true).then(function (r) { if (r && r.ok) done++; else failed++; });
      });
    });
    chain.then(function () {
      btn.disabled = false;
      if (!mine()) return;
      label.textContent = 'Background (Edge on this PC): ' + (have + done) + ' / ' + idx.length + ' pages of ' + lang + ' translated in ' + clockText(Math.round((Date.now() - started) / 1000)) + (failed ? ' - ' + failed + ' page(s) will be tried again when you reach them' : '');
      if (!failed) saveTranslation(docId, code, idx);
    });
  }
  function pretranslate() {
    setOp('Translate all pages in background');
    if (st.doc) st.manualKey = st.doc.documentId + '|' + targetCode() + '|' + engineMode(); st.pullRun = (st.pullRun || 0) + 1;
    clearNotice();
    var ce = cloudEngineOf(engineMode()), code = targetCode();
    if (!st.doc || st.doc.readablePages === 0) { notice('warning', 'MISSING_FILE', 'Nothing to translate yet', 'Analyze a PDF that has text first.', null); return; }
    if ((coastalInvolved(code) || isAuto()) && code !== 'orig') { pretranslateCoastal(); return; }
    if (!ce && code !== 'orig' && autoCloudMode()) return;      // V4.4.4.4: the panel pops out briefly and the Mode is set automatically (see autoCloudMode); the original lines below stay as they were
    if (!ce) { notice('warning', 'CLOUD_UNSUPPORTED', 'Choose a cloud mode first', 'Background translation uses a cloud engine.', 'Set Mode to "Translate - Azure Translator" or "Translate - Sarvam".'); return; }
    if (code === 'orig') { notice('warning', 'CHOOSE_LANGUAGE', 'Choose a language first', 'Pick the language to translate into under "Read / translate to".', null); return; }
    var my = ++st.bgRun, keys = {}, pages = [], btn = $('pretransBtn'), label = $('bgProgress');
    for (var i = 0; i < st.doc.pages.length; i++) {
      if (!isReadable(i)) continue;
      var k = transKey(i); keys[i + 1] = k;
      if (!(st.trans[k] && st.trans[k].ok)) pages.push({ page: i + 1, text: anchoredText(i) });   // V4.4.4.4: was pageText(i) - the same gender anchoring as the page-by-page translation
    }
    if (!pages.length) { label.textContent = 'All pages are already translated.'; return; }
    btn.disabled = true; label.textContent = 'Sending ' + pages.length + ' pages...';
    fetch('/api/v1/cloud/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine: ce, target: code, source: st.doc.detectedLanguage, fileName: st.doc.fileName, pages: pages }) })
      .then(parse).then(function (o) {
        if (!o.res.ok) { btn.disabled = false; label.textContent = ''; showError(o.res, o.json); return; }
        var id = o.json.jobId, where = o.json.queue === 'rabbitmq' ? 'RabbitMQ' : 'background queue', since = 0, started = Date.now(), total = pages.length;
        (function poll() {
          if (my !== st.bgRun) { btn.disabled = false; return; }
          fetch('/api/v1/jobs/' + encodeURIComponent(id) + '?since=' + since).then(parse).then(function (j) {
            if (my !== st.bgRun) { btn.disabled = false; return; }
            if (!j.res.ok) { btn.disabled = false; label.textContent = ''; showError(j.res, j.json); return; }
            var d = j.json, pr = d.progress;
            if (pr) {
              (pr.items || []).forEach(function (it) { if (it.ok && keys[it.page]) st.trans[keys[it.page]] = { ok: true, text: it.translation, same: false, engine: ce + '-cloud', at: Date.now() }; });
              since = pr.next || since; total = pr.total || total;
              label.textContent = 'Background translation: ' + pr.done + ' / ' + total + ' pages (' + where + ', ' + Math.round((Date.now() - started) / 1000) + ' s)' + (pr.failed ? ' - ' + pr.failed + ' failed' : '');
              if (st.doc && isReadable(st.page)) render();
            }
            if (d.status === 'FAILED') { btn.disabled = false; label.textContent = ''; var e = d.error || {}; notice('error', e.code || 'CLOUD_ENGINE_ERROR', 'The background translation stopped', e.message, e.guidance, e.guide); return; }
            if (d.status === 'DONE') {
              btn.disabled = false;
              label.textContent = 'Background translation finished: ' + (pr ? pr.done : total) + ' pages in ' + Math.round((Date.now() - started) / 1000) + ' s (' + where + ')' + (pr && pr.failed ? ' - ' + pr.failed + ' page(s) will be translated when you reach them' : '');
              return;
            }
            setTimeout(poll, 1000);
          }).catch(function () { btn.disabled = false; label.textContent = ''; notice('error', 'NETWORK', 'Cannot reach the server', 'The connection failed while the pages were being translated.', 'Check that the application is running.'); });
        })();
      }).catch(function () { btn.disabled = false; label.textContent = ''; notice('error', 'NETWORK', 'Cannot reach the server', 'The request did not reach the application.', 'Check that the application is running.'); });
  }

  /* V4.4.4.4.1 - HAND-OFF TO THE SERVER QUEUE. When the page on screen has waited ESCALATE_MS (1 minute) for its translation, every page that is still missing
     (the page on screen first, then the pages after it, then the ones before) goes to ONE server job: the RabbitMQ queue when RabbitMQ is on, otherwise the in-app
     queue - the server translates them in parallel (CompletableFuture, through Kong when it is in front). Finished pages fill in by themselves while the child reads.
     Engines: Azure Translator / Sarvam when their key is set; for Tulu, Sanskrit, Konkani, Arabic, Persian the language hub (parallel CompletableFuture batch).
     With no server engine at all the panel says so and Microsoft Edge simply keeps trying on this PC. Runs once per PDF + language + mode. */
  /* V4.4.4.4.1 (round 3) - COMMON RULE FOR EVERY LANGUAGE: the first 2 pages (the page on screen + the next one) are translated at once on this PC (Edge / the chosen
     engine), and at the same moment ALL the remaining pages go to the server's RabbitMQ queue to load in the background - escalate({ rest: true }). The 1-minute
     hand-off below stays as the safety net for pages that are still late. Without a server engine (no Azure / Sarvam key, no hub) Edge pulls the rest in the background. */
  var FIRST_PAGES = 2;
  function firstPages() { var out = [], i = st.page; if (isReadable(i)) out.push(i); while (out.length < FIRST_PAGES) { i = firstReadable(i + 1, 1); if (i < 0) break; out.push(i); } return out; }
  function queueRest() {
    if (!st.doc || targetCode() === 'orig' || (st.doc.detectedLanguage || 'en') === targetCode()) return;
    var fp = firstPages();
    fp.forEach(function (pi) { ensureTranslation(pi, true); });                // pages 1 and 2: straight away, highest priority
    escalate({ rest: true, exclude: fp });
  }
  function escalate(opt) {
    opt = opt || {};
    if (!st.doc || targetCode() === 'orig') return;
    var code = targetCode(), docId = st.doc.documentId, mode = engineMode(), ekey = docId + '|' + code + '|' + mode + (opt.rest ? '|rest' : '');
    if (st.escalated[ekey]) return;
    st.escalated[ekey] = 1;
    var pullKey = docId + '|' + code + '|' + mode, exclude = opt.exclude || [];
    var lang = (langByCode(code) || {}).englishName || code, cur = st.page, keys = {}, order = [], ahead = [], behind = [];
    for (var i = 0; i < st.doc.pages.length; i++) {
      if (!isReadable(i) || exclude.indexOf(i) >= 0) continue;
      var k = transKey(i), t = st.trans[k];
      if (t && t.ok) continue;
      keys[i + 1] = k;
      (i === cur ? order : i > cur ? ahead : behind).push(i);
    }
    order = order.concat(ahead, behind);
    function still() { return !!st.doc && st.doc.documentId === docId && targetCode() === code && engineMode() === mode; }
    function show(t) { st.escalation = { code: code, text: t }; var b = $('bgProgress'); if (b) b.textContent = t; if (still() && isReadable(st.page) && !(st.trans[transKey(st.page)] && st.trans[transKey(st.page)].ok)) renderBoxes(); }
    function fill(pageNo, text, engine) {
      var k2 = keys[pageNo]; if (!k2 || !text) return;
      st.trans[k2] = { ok: true, text: text, same: false, engine: engine, at: Date.now() }; delete st.partial[k2]; delete st.loadStart[k2];
      var pi = pageNo - 1, ck = cacheKey(pi); if (ck) tcache.put(ck, st.trans[k2]); toDisk(pi, st.trans[k2]);
      if (pi === st.page && still()) render();
    }
    if (!order.length) return;
    var pages = order.map(function (pi) { return { page: pi + 1, text: EdgeTranslate.tidy ? EdgeTranslate.tidy(anchoredText(pi)) : anchoredText(pi) }; }), src = st.doc.detectedLanguage || 'en';   // dot leaders squeezed (less to translate)
    show(opt.rest ? 'First ' + FIRST_PAGES + ' pages on this PC; sending the other ' + pages.length + ' page(s) of ' + lang + ' to the server queue (RabbitMQ)...'
                  : '\u23F1 Over ' + Math.round(ESCALATE_MS / 60000) + ' min - handing ' + pages.length + ' page(s) of ' + lang + ' to the server queue...');
    function queueOn() { st.queueOn = pullKey; }                                  // the browser's own background pull waits while the server queue works
    function queueOff() { if (st.queueOn === pullKey) { st.queueOn = ''; st.pullKey = ''; if (still()) schedulePull(); } }   // pages the queue could not do: Edge picks them up
    function viaHub() {
      if (!window.Coastal || !(st.hubEngines && st.hubEngines.length)) return false;
      var batches = []; for (var b = 0; b < pages.length; b += 20) batches.push(pages.slice(b, b + 20));
      var done = 0, chain = Promise.resolve();
      queueOn();
      batches.forEach(function (batch) {
        chain = chain.then(function () {
          if (!still()) return null;
          return window.Coastal.translateBatch(batch, src, code, { engine: coastalEngineHint() }).then(function (r) {
            if (!still() || !r.ok) return;
            r.results.forEach(function (x) { if (x.ok) { done++; fill(x.page, x.text, (x.engine || 'coastal') + ' (queue)'); } });
            show('Server queue (language hub, parallel): ' + done + ' / ' + pages.length + ' pages of ' + lang + ' ready');
          });
        });
      });
      chain.then(queueOff, queueOff);
      return true;
    }
    function noEngine() {
      if (opt.rest) { show('Remaining pages of ' + lang + ': translated in the background on this PC (Microsoft Edge, free).'); return; }
      show('Load time passed ' + clockText(Math.round(ESCALATE_MS / 1000)) + ' - Microsoft Edge keeps trying ' + lang + ' on this PC (free); the page fills in by itself.');
    }
    (st.cloud ? Promise.resolve(st.cloud) : loadCloudStatus()).then(function () {
      if (!still()) return;
      var sarvamOk = cloudEnabled('sarvam') && INDIAN_CODES.indexOf(code) >= 0 && ['tcy', 'sa', 'kok'].indexOf(code) < 0, azureOk = cloudEnabled('azure') && ['tcy', 'sa'].indexOf(code) < 0;
      var ce = sarvamOk && (!azureOk || INDIAN_CODES.indexOf(code) >= 0) ? 'sarvam' : azureOk ? 'azure' : null;
      if (!ce) { if (!viaHub()) noEngine(); return; }
      fetch('/api/v1/cloud/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ engine: ce, target: code, source: src, fileName: st.doc.fileName, pages: pages }) })
        .then(parse).then(function (o) {
          if (!still()) return;
          if (!o.res.ok) { if (!viaHub()) show('The server queue refused ' + lang + ': ' + ((o.json && o.json.error) || ('HTTP ' + o.res.status)) + ' - Microsoft Edge keeps trying.'); return; }
          var id = o.json.jobId, where = o.json.queue === 'rabbitmq' ? 'RabbitMQ' : 'in-app queue', since = 0, started = Date.now(), polls = 0;
          queueOn();
          (function poll() {
            if (!still()) { queueOff(); return; }
            fetch('/api/v1/jobs/' + encodeURIComponent(id) + '?since=' + since).then(parse).then(function (j) {
              if (!still() || !j.res.ok) { queueOff(); return; }
              var d = j.json, pr = d.progress;
              if (pr) { (pr.items || []).forEach(function (it) { if (it.ok) fill(it.page, it.translation, ce + '-cloud (' + where + ')'); }); since = pr.next || since; }
              show('Server queue (' + where + ', ' + cloudEngineName(ce) + '): ' + (pr ? pr.done : 0) + ' / ' + pages.length + ' pages of ' + lang + ' ready (' + Math.round((Date.now() - started) / 1000) + ' s)');
              if (d.status === 'DONE' || d.status === 'FAILED') { queueOff(); return; }
              polls++; setTimeout(poll, document.hidden ? 5000 : Math.min(4000, 1000 + polls * 250));      // V4.4.4.4.5: back-off (was a fixed 1 s hammering for minutes)
            }).catch(function () { setTimeout(poll, 3000); });
          })();
        }).catch(function () { if (still() && !viaHub()) noEngine(); });
    });
  }

  function showOriginalJson() { st.jsonRun++; $('jsonProgress').textContent = ''; $('jsonTransBtn').disabled = false; if ($('jsonTransBtn').getAttribute('data-label')) $('jsonTransBtn').textContent = $('jsonTransBtn').getAttribute('data-label');   /* V4.4.4.4: label restored */ if (st.jsonOriginal) { $('jsonContainer').textContent = st.jsonOriginal; $('jsonTag').textContent = '(first 3 readable pages, short)'; } }

  /* "Test translation": which engine answers for the chosen language, or exactly why each one fails. */
  /* "Test translation": checks Edge's Translator API, downloads the model for the chosen language (this click allows the download),
     translates a sample sentence and lists which of the nine languages Edge can do on this PC. */
  function selfTest() {
    setOp('Test translation');
    clearNotice();
    var code = targetCode() === 'orig' ? 'hi' : targetCode(), sample = 'Good morning, children. Today we will learn about trees and how they help us.';
    var cloudId = cloudEngineOf(engineMode());
    if (coastalOn(code) || isAuto()) {
      status('Asking the translation engines (Auto) to translate a sample sentence...');
      coastalPage(0, code, sample).then(function (r) {
        status(''); refreshEngine();
        if (r.ok) notice('info', 'TRANSLATION_OK', (EdgeTranslate.name(code) === code ? (langByCode(code) || {}).englishName : EdgeTranslate.name(code)) + ' translation works', 'Engine: ' + (r.engine || r.lastEngine || 'coastal') + (r.experimental ? ' (experimental - check it with a teacher)' : ''), r.text.slice(0, 200));
        else notice('warning', r.code || 'TRANSLATION_FAILED', 'The Coastal Language service could not translate', r.message, r.hint);
      });
      return;
    }
    if (cloudId) {
      status('Asking ' + cloudEngineName(cloudId) + ' to translate a sample sentence...');
      var lc = targetCode() === 'orig' ? 'hi' : targetCode();
      cloudPage(0, lc, cloudId, sample).then(function (r) {
        status(''); refreshEngine();
        /* V5.3: "Test translation" retired - its success notice is switched off (warnings below stay). Old line:
        if (r.ok) notice('info', 'TRANSLATION_OK', cloudEngineName(cloudId) + ' translates to ' + ((langByCode(lc) || {}).englishName || lc), 'The cloud engine answered - sample: ' + String(r.text).slice(0, 160), null);
        */
        if (r.ok) status('');
        else notice('warning', r.code || 'CLOUD_ENGINE_ERROR', cloudEngineName(cloudId) + ' did not translate the sample', r.message, r.hint, r.guide);
      });
      return;
    }
    if (engineMode() !== 'translate') {
      status('Checking Ollama...');
      getJson('/api/v1/translate/status').then(function (s) { status(''); notice(s.available ? 'info' : 'warning', s.available ? 'TRANSLATION_OK' : 'TRANSLATION_ENGINE_OFFLINE', s.available ? 'Ollama is ready' : (s.running ? 'Ollama is running, model missing' : 'Ollama is not running'), s.hint, 'Switch "Mode" to Translate to use the free Microsoft Edge translator.'); })
        .catch(function () { status(''); notice('error', 'NETWORK', 'Test failed', 'The server did not answer.', 'Check that the application is running.'); });
      return;
    }
    if (!EdgeTranslate.supported()) { notice('warning', 'EDGE_TRANSLATOR_MISSING', 'Edge translator not enabled', 'This Microsoft Edge does not offer the built-in Translator API.', EdgeTranslate.HOW_TO_ENABLE); refreshEngine(); return; }
    status('Preparing the Edge translator for ' + EdgeTranslate.name(code) + '...');
    EdgeTranslate.checkAll().then(function (rows) {
      var lines = rows.map(function (r) { return r.name + ': ' + r.availability; }).join(' | ');
      return EdgeTranslate.translate(sample, 'en', code, { onProgress: function (pct) { status(packLine(code, pct)); } })
        /* V5.3: "Test translation" retired - the "Edge translates to <Language>" notice is switched off. Old line:
        .then(function (t) { status(''); refreshEngine(); notice('info', 'TRANSLATION_OK', 'Edge translates to ' + EdgeTranslate.name(code), 'Languages on this PC (English to ...): ' + lines, t.slice(0, 200)); });
        */
        .then(function (t) { status(''); refreshEngine(); });
    }).catch(function (e) { status(''); notice('warning', e.code || 'TRANSLATION_FAILED', 'Edge could not translate to ' + EdgeTranslate.name(code), e.message, e.hint); });
  }

  /* ------------------------------------------------------------ init */
  function initCoastal() {
    if (!window.Coastal || !$('coastalBar')) return;
    coastalUi = window.Coastal.ui({ win: window, doc: document, mount: $('coastalBar'),
      onScript: function () { st.warnedVoice = false; fillVoices(); if (st.doc) render(); if (st.playing) startPlayback(); },
      onDocLanguage: function (code) {
        if (!st.doc) return;
        st.doc.detectedLanguage = code || st.coastalAuto || 'en'; st.trans = {}; st.inflight = {}; flow.newEpoch('document-language'); st.warnedFallback = false; st.warnedVoice = false;
        fillVoices(); gotoPage(st.page, true);
      } });
    coastalUi.update({ target: targetCode() });
  }
  /* V4.4.4.4.2 - the Audience list: Students / Elders / Youth (family-friendly filter on) and Adults (18+, filter off, asks first). Each mode also suggests a narrator Style - the person can still change it. */
  function onAudience() {
    var sel = $('audienceSel'); if (!sel || !AUD) return;
    var a = sel.value, m = AUD.MODES[a]; if (!m) return;
    /* V5.2.2 SCHOOL EDITION: switched off (private edition only)
    if (m.needs18 && !adultOk) {
      var ok = false; try { ok = !!(window.confirm && window.confirm('Adults (18+) mode reads every page without the family-friendly filter.\n\nPress OK only if you are 18 or older.')); } catch (e) { ok = false; }
      if (!ok) { sel.value = audience; return; }
      adultOk = true;                                                      // this tab only - never saved
    }
    */
    audience = a; document.body.classList.toggle('aud-elders', !!m.big);
    /* V5.3.1: the audience no longer picks a narrator Style (no Style drop-down). V5.3.0 line:
    var st2 = $('styleSel'); if (st2 && m.style) { for (var k = 0; k < st2.options.length; k++) if (st2.options[k].value === m.style) { st2.value = m.style; fire(st2); } } */
    if (st.doc) { if (st.playing && !isReadable(st.page)) { var n = firstReadable(st.page + 1, 1); if (n < 0) finish(); else { st.page = n; st.chunkNow = -1; startPlayback(); } } renderLinks(); if (!st.playing) render(); }
  }
  /* V4.4.4.4.2 - THE EDITION of this runnable build (server: /api/v1/edition, set by the admin in config\application.properties - see Make_Edition.bat).
     Only the Audience modes and narrator Styles of the edition are listed; an edition without "adults" has no Adults option at all (the server also filters the pages, so a
     faked age or the browser tools change nothing). A single mode hides the Audience list. */
  function applyEdition(e) {
    if (!e || !AUD) return;
    var sel = $('audienceSel'), i, o;   /* V5.3.1: , ss = $('styleSel') removed */
    if (sel && e.audiences && e.audiences.length) {
      for (i = sel.options.length - 1; i >= 0; i--) if (e.audiences.indexOf(sel.options[i].value) < 0) sel.removeChild(sel.options[i]);
      audience = e.audiences.indexOf(e.defaultAudience) >= 0 ? e.defaultAudience : sel.options[0].value; sel.value = audience;
      document.body.classList.toggle('aud-elders', !!audMode().big);
      if (sel.options.length < 2 && sel.parentNode) sel.parentNode.style.display = 'none';
      if (e.audiences.indexOf('adults') < 0) window.PDFVOICE_NO_ADULTS = true;
    }
    /* V5.3.1: edition styles are not applied (no Style drop-down). V5.3.0 lines:
    if (ss && e.styles && e.styles.length) for (i = ss.options.length - 1; i >= 0; i--) if (e.styles.indexOf(ss.options[i].value) < 0) ss.removeChild(ss.options[i]);
    if (ss && e.defaultStyle) for (i = 0; i < ss.options.length; i++) if (ss.options[i].value === e.defaultStyle) { ss.value = e.defaultStyle; fire(ss); }
    */
    st.edition = e.name || 'general';
    if (st.doc) { renderLinks(); if (!st.playing) render(); }
  }
  function onTargetChange() {
    setOp('Choose language');
    noteLanguage(targetCode());                                          // V4.4.4.4.2: the robot learns the language pattern and warms the likely next ones
    st.warnedFallback = false; st.warnedVoice = false;
    /* V4.4.4.4.1: coming back to a language retries its failed pages AT ONCE (a failure was kept 15 s, so Persian looked hung after a few quick clicks) */
    Object.keys(st.trans).forEach(function (k) { if (st.trans[k] && !st.trans[k].ok) delete st.trans[k]; });
    st.wait = null;
    if (packs) packs.prefer(targetCode());
    if (coastalUi) coastalUi.update({ target: targetCode() });
    fillAccents().then(function () { fillVoices(); if (st.doc) gotoPage(st.page, true); });
  }

  /* the School panel hands a school PDF to the reader: it goes through the normal Analyze flow (text, JSON, translation, voices) */
  window.WN_loadFile = function (file) {
    try { var dt = new DataTransfer(); dt.items.add(file); $('pdfFile').files = dt.files; } catch (e) { /* the file name just is not shown in the chooser - the PDF itself is passed on below */ }
    upload(file);
  };

  /* A link such as /?material=7&lang=ta&kid=1 (the student screen's "Listen" button) loads that school PDF and chooses the language.
     kid=1 switches to the simple reader: only the language, voice and the big Play button. */
  function openFromLink() {
    var q; try { q = new URLSearchParams(window.location.search); } catch (e) { return; }
    if (q.get('kid') === '1') document.body.classList.add('kid');
    var id = q.get('material'), lg = q.get('lang');
    if (!id || !/^\d+$/.test(id)) return;
    if (lg && langByCode(lg)) { $('targetSel').value = lg; onTargetChange(); }
    status('Opening your book...');
    fetch('/school/files/material/' + id, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function (b) {
      var f = new File([b], 'school-book-' + id + '.pdf', { type: 'application/pdf' });
      upload(f);
      if (document.body.classList.contains('kid')) setTimeout(function () { status('Press the big Play button to listen \uD83D\uDD0A'); }, 400);
    }).catch(function (e) {
      status('');
      notice('warning', 'MISSING_FILE', 'The book could not be opened', e.message, 'Go back to the student screen, log in again, and press Listen once more.');
    });
  }

  /* V4.4.1: the top bar is fixed; on a narrow or zoomed window it gets taller. The page is pushed down by its REAL height, so the
     heading and the Analyze row are never hidden underneath it (a hidden button cannot be clicked). */
  function syncTopbarSpace() {
    var bar = document.querySelector('.topbar'); if (!bar) return;
    function apply() { var h = Math.ceil(bar.getBoundingClientRect().height || 0); if (h > 0) document.documentElement.style.setProperty('--topbar-h', (h + 8) + 'px'); }
    apply();
    if (window.ResizeObserver) new ResizeObserver(apply).observe(bar); else window.addEventListener('resize', apply);
  }
  /* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
  /* V5.0.1 - READ-ONLY HOOKS for the new helper js/v501-ops.js (Analyze / Translate take turns, auto-analyze before Translate, the chosen-language JSON board,
     auto-play after a language pick). Nothing above is changed by them; cancelTranslations() only does what "Original JSON" already does, plus stops the background run. */
  window.PDFVOICE_hooks = {
    docInfo: function () { return st.doc ? { documentId: st.doc.documentId, fp: st.fp || null, fileName: st.doc.fileName || '', detected: st.doc.detectedLanguage || 'en' } : null; },   // V5.2.2: for js/v53-prewarm.js
    state: function () {
      var f = $('pdfFile') && $('pdfFile').files && $('pdfFile').files[0], d = st.doc;
      var same = !!(d && f && st.file && (st.file === f || (st.file.name === f.name && st.file.size === f.size && st.file.lastModified === f.lastModified)));
      return { hasDoc: !!d, readable: d ? (d.readablePages || 0) : 0, partial: !!(d && d.partial), fileChosen: !!f, sameFile: same,
               garbled: d ? garbledPages().length : 0, ocrBusy: !!st.ocrBusy,            // V5.3.3.1: pages that can only be read by picture, and whether that job runs
               playing: !!st.playing, target: targetCode(), page: st.page, jsonBusy: !!($('jsonTransBtn') && $('jsonTransBtn').disabled), bgBusy: bgRunning() };
    },
    languageName: function (code) { var l = langByCode(code || targetCode()); return (l && (l.englishName + (l.nativeName && l.nativeName !== l.englishName ? ' - ' + l.nativeName : ''))) || code || ''; },
    translatedPages: function () {
      var out = [], code = targetCode(); if (!st.doc || code === 'orig') return out;
      for (var i = 0; i < st.doc.pages.length; i++) {
        if (!isReadable(i)) continue;
        var t = st.trans[transKey(i)];
        out.push({ page: i + 1, current: i === st.page, ok: !!(t && t.ok && !t.same), same: !!(t && t.ok && t.same), failed: !!(t && !t.ok), text: t && t.ok && !t.same ? t.text : '' });
      }
      return out;
    },
    /* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
    /* for js/camel-feed.js (Camel JSON services): the readable pages of the document in the wanted order - the page on screen first, then the pages after it,
       then the ones before - with the SAME text the reader translates (anchoredText), the language pair and the reader settings (accent + mode). */
    feedPages: function () {
      var out = [], code = targetCode(); if (!st.doc || code === 'orig') return null;
      var cur = st.page, idx = [];
      for (var i = 0; i < st.doc.pages.length; i++) if (isReadable(i)) idx.push(i);
      idx.sort(function (a, b) { return (a >= cur ? 0 : 1) - (b >= cur ? 0 : 1) || a - b; });
      idx.forEach(function (pi) { var t = st.trans[transKey(pi)]; out.push({ page: pi + 1, text: anchoredText(pi), have: !!(t && t.ok) }); });
      return { source: st.doc.detectedLanguage || 'en', target: code, variant: ($('accentSel').value || '') + '|' + ($('modeSel').value || ''), docId: st.doc.documentId, pages: out };
    },
    /* Changes only for the new Camel document page cache microservice (V5.0.2): READ-ONLY, for js/camel-doccache.js - the readable pages of the analysed document in the
       document's own language (the same cleaned text the reader shows), and the chosen file. Changes nothing. */
    docPages: function () {
      if (!st.doc) return null;
      var out = [];
      for (var i = 0; i < st.doc.pages.length; i++) if (isReadable(i)) out.push({ page: i + 1, text: pageText(i) });
      return { docId: st.doc.documentId, pages: out, partial: !!st.doc.partial, total: st.doc.pages.length };
    },
    /* a page translated by the Camel services (cache / language hub) is put where the reader looks for it - only when the reader has no translation for it yet */
    prefill: function (page, text, engine, docId, code) {
      if (!st.doc || st.doc.documentId !== docId || targetCode() !== code || !text) return false;
      var i = page - 1, k; if (!isReadable(i)) return false;
      k = transKey(i);
      if (st.trans[k] && st.trans[k].ok) return false;
      st.trans[k] = { ok: true, text: text, engine: engine || 'camel-json', same: false, at: Date.now() };
      if (i === st.page && !st.playing) render();
      return true;
    },
    /* V5.3.1: "Translate all pages in background" is silent now - it runs by itself after "Translate JSON & speak" (js/v531-silent-bg.js). One page at a time, never while the
       page being read still waits for its own translation, stops at once when the file / language changes or Stop / Analyze is pressed. No button, no label, no notice. */
    silentBackground: function () {
      if (!st.doc || targetCode() === 'orig') return false;
      var my = ++st.bgRun, doc0 = st.doc, code0 = targetCode(), idx = [];
      for (var i = 0; i < st.doc.pages.length; i++) if (isReadable(i)) idx.push(i);
      var todo = idx.filter(function (pi) { var t = st.trans[transKey(pi)]; return !(t && t.ok); });
      if (!todo.length) return false;
      var n = 0;
      (function next() {
        if (my !== st.bgRun || st.doc !== doc0 || targetCode() !== code0 || n >= todo.length) return;
        var pi = todo[n++], cur = st.trans[transKey(st.page)];
        if (st.playing && !(cur && cur.ok)) { n--; setTimeout(next, 800); return; }     // the page being read first
        ensureTranslation(pi, true).then(function () { setTimeout(next, 250); }, function () { setTimeout(next, 250); });
      })();
      return true;
    },
    /* V5.3.3.1 - DARCL forward: Analyze hands old-font / picture pages to the picture reader (OCR) by itself, instead of pressing Play on nothing.
       Returns true when a picture job was started (or already runs). */
    readByPicture: function () {
      if (!st.doc || st.ocrBusy) return !!st.ocrBusy;
      var g = garbledPages(); if (!g.length || !st.file) return false;
      if (g.length === 1) { ocrPage(g[0]); return true; }
      ocrAll(); return true;
    },
    cancelTranslations: function () {
      showOriginalJson(); st.bgRun++; st.autoMode = (st.autoMode || 0) + 1;
      if ($('pretransBtn') && !retired($('pretransBtn'))) $('pretransBtn').disabled = false; if ($('bgProgress')) $('bgProgress').textContent = '';   // V5.2.5: a retired button stays as it is
    }
  };
  /* V5.2.5 - THE "ANALYZE LOCKED / PRESS TWICE / Translation was stopped" BUG: since V5.2.3 "Translate all pages in background" is retired - kept in the page hidden AND disabled.
     state().bgBusy read "the button is disabled" as "the background translation is running", so from the first second js/v501-ops.js locked Analyze
     ("A translation is running - press twice"), and the second press "stopped" a translation that never ran. Nothing was reading on its own.
     A retired (hidden) button is never "busy"; a visible one keeps the old meaning. Old line kept:
     bgBusy: !!($('pretransBtn') && $('pretransBtn').disabled) */
  function retired(b) { return !!(b && (b.hidden || (b.className || '').indexOf('wn-retired') >= 0)); }
  function bgRunning() { var b = $('pretransBtn'); return !!(b && b.disabled && !retired(b)); }

  function safely(name, fn) { try { fn(); } catch (e) { if (window.console) console.error('[startup] ' + name + ' failed - the rest of the page keeps working', e); } }
  function init() {
    /* V4.4.1: the main buttons are wired FIRST, so a problem in any optional feature below can never leave Analyze / Play dead. */
    $('analyzeBtn').addEventListener('click', function () { upload(); });
    $('playBtn').addEventListener('click', play);
    $('stopBtn').addEventListener('click', stop);
    $('pdfFile').addEventListener('change', function () { var b = $('analyzeBtn'); b.disabled = false; if (!b.classList.contains('busy')) b.textContent = 'Analyze'; b.classList.add('ready'); });
    syncTopbarSpace();
    safely('visual errors', function () { VisualErrors.load(); });
    getJson('/api/greeting').then(function (g) { $('greeting').textContent = g.greeting; }).catch(function () { /* optional */ });
    Promise.all([getJson('/api/languages'), getJson('/api/v1/voice/voices')]).then(function (r) {
      st.languages = r[0].concat(window.Coastal ? window.Coastal.languages() : []); st.catalog = r[1]; fillTargets(); fillVoices(); openFromLink();
      /* V4.4.4.4.1: the saved language could not be chosen before this list existed (a race after a refresh: the language fell back to Original) */
      if (st.wantChoices && $('targetSel').value === 'orig' && st.wantChoices.targetSel && st.wantChoices.targetSel !== 'orig') setChoice('targetSel', st.wantChoices.targetSel);
    }).catch(function () { notice('error', 'NETWORK', 'Cannot load languages', 'The server did not answer.', 'Check that the application is running.'); });
    configureFlow(); refreshEngine(); var flowTimer = setInterval(updateFlowInfo, 1500); window.addEventListener('pagehide', function () { clearInterval(flowTimer); }); setTimeout(function () { tcache.prune(3000); }, 4000);
    getJson('/api/v1/cloud/status').then(function (c) { st.cloud = c; if (voiceRouter) voiceRouter.applyServer(c && c.voiceBreaker); fillVoices(); }).catch(function () { /* cloud engines are optional */ });
    if (voiceRouter) safely('voice router', function () { voiceRouter.onChange(function () { fillVoices(); }); });
    safely('reading along', initFollow);
    safely('coastal languages', initCoastal);
    getJson('/api/v1/coastal/status').then(function (h) {            // V4.4.4: the AI framework behind the local-AI translation, read from the hub
      if (h && h.engines && !st.hubEngines) st.hubEngines = h.engines.filter(function (e) { return e.configured; }).map(function (e) { return e.id; });   // V4.4.4.4.1: known in every Mode (hand-off + model-download fallback)
      if (h && h.ai && $('vbAi')) { $('vbAi').textContent = h.ai.framework + ' ' + h.ai.version; $('vbAi').title = h.ai.localAi || ''; }
    }).catch(function () { /* the hub is optional: the badge keeps its built-in text */ });
    safely('language packs', function () {
      if (!window.LangPacks || !$('langPacks')) return;
      packs = window.LangPacks.create({ win: window, mount: $('langPacks'),
        onReady: function (code) { if (code !== targetCode() || !st.doc) return; Object.keys(st.trans).forEach(function (k) { if (!st.trans[k].ok) delete st.trans[k]; }); st.pullKey = ''; if (isReadable(st.page)) ensureTranslation(st.page, false).then(function () { if (!st.playing) render(); }); schedulePull(); },
        /* V5.3.3.3 (owner, 4 Dec 2026: "Telugu / Persian chips need repeated clicking - sometimes no action, no life"): a click on the chip of the language that is
           ALREADY chosen did nothing at all - and when the voice had stopped (the Check-voices freeze) the page looked dead. Now that click starts the reading again
           (Play) when the voice is not reading; a language switch is unchanged. Old line:
        onPick: function (code) { var sel = $('targetSel'); if (sel.value === code || !sel.querySelector('option[value="' + code + '"]')) return; sel.value = code; sel.dispatchEvent(new Event('change')); } }); */
        onPick: function (code) {
          var sel = $('targetSel'); if (!sel.querySelector('option[value="' + code + '"]')) return;
          if (sel.value === code) { if (st.doc && !st.playing && /^(Play|Resume)$/.test(($('playBtn').textContent || '').trim())) $('playBtn').click(); return; }
          sel.value = code; sel.dispatchEvent(new Event('change'));
        } });
      packs.init();
    });
    if (speaker.onVoicesChanged) speaker.onVoicesChanged(function () { updateVoiceInfo(); });           // V4.4.4.1: voices that arrive later (Edge adds its Natural voices in steps)
    speaker.ready().then(function () { updateVoiceInfo(); if (!speaker.supported() || !speaker.voices().length) { if (window.VoiceDoctor && !st.doctorShown) { st.doctorShown = true; window.VoiceDoctor.flag(window, 'This browser has not listed a voice yet - click to check the voices'); } } });
    if (!/Edg\//.test(navigator.userAgent)) {
      notice('info', 'EDGE', 'Use Microsoft Edge for the free Natural voices', 'This browser may not have the Kannada/Tamil/Telugu/Malayalam/Hindi/Urdu/Marathi Natural voices.', 'Open http://localhost:8089 in Microsoft Edge.');
    }
    var rapidTarget = Flow.rapid(onTargetChange, 400);                                  // random language changes: the first is immediate, a burst becomes ONE trailing change
    $('targetSel').addEventListener('change', function () { flow.newEpoch('language'); rapidTarget(); });
    if ($('audienceSel') && AUD) {                                                                  // V4.4.4.4.2
      if (window.PDFVOICE_NO_ADULTS === true) { var ad = $('audienceSel').querySelector('option[value="adults"]'); if (ad) ad.parentNode.removeChild(ad); }
      if (!AUD.MODES[audience]) audience = 'students';
      $('audienceSel').value = audience; document.body.classList.toggle('aud-elders', !!audMode().big);
      $('audienceSel').addEventListener('change', onAudience);
      AUD.loadWords().then(function (n) { if (n && st.doc) { renderLinks(); if (!st.playing) render(); } });         // the school's own words (static/config/blocked-words.txt)
      if (window.fetch) fetch('/api/v1/edition').then(function (r) { return r.ok ? r.json() : null; }).then(applyEdition).catch(function () { /* an older server: every mode, as before */ });
    }
    ['accentSel', 'modeSel'].forEach(function (id) { $(id).addEventListener('change', function () { st.warnedFallback = false; if (st.doc) gotoPage(st.page, true); }); });
    ['voiceSel'].forEach(function (id) {   /* V5.3.1: 'styleSel' removed - V5.3.0: ['voiceSel', 'styleSel'] */
     $(id).addEventListener('change', function () { st.voiceFallbackNote = ''; if (id === 'voiceSel') st.voiceByLang[(cloudVoiceActive() ? 'sarvam:' : '') + readLangCode()] = $('voiceSel').value; updateVoiceInfo(); if (st.playing) startPlayback(); }); });
    $('engineChip').addEventListener('click', function () { st.warnedFallback = false; if (engineMode() === 'translate' && !EdgeTranslate.supported()) { notice('warning', 'EDGE_TRANSLATOR_MISSING', 'Edge translator not enabled', 'This Microsoft Edge does not offer the built-in Translator API.', EdgeTranslate.HOW_TO_ENABLE); } refreshEngine().then(function () { if (st.doc) { Object.keys(st.trans).forEach(function (k) { if (!st.trans[k].ok) delete st.trans[k]; }); gotoPage(st.page, true); } }); });
    $('engineChip').title = 'Click to re-check the translation engine and retry';
    $('modeSel').addEventListener('change', function () { st.warnedFallback = false; flow.newEpoch('mode'); configureFlow(); refreshEngine(); });
    $('ttsSel').addEventListener('change', function () {
      st.warnedVoice = false; fillVoices(); if (st.playing) startPlayback();
      if ($('ttsSel').value !== 'sarvam') return;
      loadCloudStatus().then(function () {                                            // V4.4.2: find out NOW whether the server has a Sarvam key
        fillVoices(); updateVoiceInfo();
        if (sarvamKeyMissing()) notice('warning', 'CLOUD_KEY_MISSING', 'Sarvam Bulbul v3 is not activated', 'The server has no Sarvam API key, so the free Edge voice reads instead.', 'Get a key at dashboard.sarvam.ai, put it in config/cloud-secret.properties as  sarvam.api-key=YOUR_KEY  and restart the application.');
      });
    });
    $('pretransBtn').addEventListener('click', pretranslate);
    if ($('pdfFile')) $('pdfFile').addEventListener('change', warmUp);              // V4.4.4.5
    $('jsonTransBtn').addEventListener('click', translateJson);
    // V5.3.1: "Original JSON" is a hidden shadow control now - listener kept so internal code can use it ($('jsonOrigBtn').click()); never shown to the user:
    if ($('jsonOrigBtn')) $('jsonOrigBtn').addEventListener('click', showOriginalJson);
    $('selfTestBtn').addEventListener('click', selfTest);
    $('prevBtn').addEventListener('click', function () { step(-1); });
    $('nextBtn').addEventListener('click', function () { step(1); });
    /* Dragging the bar only moves the page number; the page (and its translation) is loaded once the bar settles. */
    function seekNow() {
      clearTimeout(st.seekTimer); st.seekTimer = null;
      if (!st.doc) return;
      var i = parseInt($('progressBar').value, 10) - 1, n = isReadable(i) ? i : (firstReadable(i, 1) >= 0 ? firstReadable(i, 1) : firstReadable(i, -1));
      if (n >= 0) gotoPage(n, true);
    }
    $('progressBar').addEventListener('input', function () {
      if (!st.doc) return;
      $('currentPage').textContent = this.value;
      clearTimeout(st.seekTimer); st.seekTimer = setTimeout(seekNow, 350);
    });
    $('progressBar').addEventListener('change', seekNow);
    /* V4.4.4.2: a refresh while translations are running must not leave the old page's requests hanging (the browser allows only 6 connections per host - hung ones made the new page load half-way and look dim). */
    function releaseConnections() { try { stopSpeech(); } catch (e) { /* closing */ } try { flow.newEpoch('page-refresh'); } catch (e) { /* closing */ } st.bgRun++; st.pullRun = (st.pullRun || 0) + 1; clearTimeout(st.pullTimer); }
    CHOICE_IDS.forEach(function (id) { if ($(id)) $(id).addEventListener('change', keepChoices); });
    restoreSession();
    window.addEventListener('beforeunload', releaseConnections);
    window.addEventListener('pagehide', releaseConnections);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
