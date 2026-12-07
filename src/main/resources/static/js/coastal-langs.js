/* V4.4.3 - Coastal languages: Tulu, Sanskrit, Konkani, Arabic, Persian (for the children of South Canara and for Arabic / Persian readers).
   The nine languages the reader already has are NOT touched: this file only ADDS five entries to the language list and answers a few questions for app.js:
     - which voice reads a language (STRICTLY Indian-accent Edge Natural voices: Kannada, Hindi, Marathi, Urdu (India) - never a Gulf / Iranian / foreign accent),
     - in which script the text is shown and read (Sanskrit and Konkani: Devanagari <-> Kannada letter for letter),
     - which language a PDF is written in when the writing system cannot say (Arabic / Persian / Urdu, Sanskrit, Konkani, Tulu: letters and common words, a SUGGESTION only),
     - translation through the Coastal Language microservice (through this application: /api/v1/coastal/...).
   Nothing here speaks or translates by itself: js/speech.js, js/edge-translate.js and the other engines are untouched. */
(function (root) {
  'use strict';
  var FAMILY = 'Coastal Karnataka, Sanskrit, Arabic, Persian (new)';
  /* voices: which script the text must be in -> the voice language it is read with (an existing language of the app) */
  var LANGS = [
    { code: 'tcy', englishName: 'Tulu',     nativeName: '\u0CA4\u0CC1\u0CB3\u0CC1',                                         rtl: false, scripts: ['knda'], def: 'knda', voices: { knda: 'kn' }, locales: ['kn-IN'] },
    /* V5.3: Sanskrit is shown in DEVANAGARI (its standard script, the same letters as the chip संस्कृतम्) and read by the Hindi HD voice (Swara).
       The preview was in Kannada letters while the chip was in Devanagari - confusing. OLD V4.4.x line:
    { code: 'sa',  englishName: 'Sanskrit', ..., scripts: ['knda', 'deva'], def: 'knda', voices: { knda: 'kn', deva: 'hi' }, locales: ['kn-IN', 'hi-IN'] }, */
    { code: 'sa',  englishName: 'Sanskrit', nativeName: '\u0938\u0902\u0938\u094D\u0915\u0943\u0924\u092E\u094D',             rtl: false, scripts: ['deva', 'knda'], def: 'deva', voices: { knda: 'kn', deva: 'hi' }, locales: ['hi-IN', 'kn-IN'] },
    { code: 'kok', englishName: 'Konkani',  nativeName: '\u0C95\u0CCA\u0C82\u0C95\u0CA3\u0CBF',                              rtl: false, scripts: ['knda', 'deva'], def: 'knda', voices: { knda: 'kn', deva: 'mr' }, locales: ['kn-IN', 'mr-IN'] },
    { code: 'ar',  englishName: 'Arabic',   nativeName: '\u0627\u0644\u0639\u0631\u0628\u064A\u0629',                       rtl: true,  scripts: ['arab'], def: 'arab', voices: { arab: 'ur' }, locales: ['ur-IN'] },
    { code: 'fa',  englishName: 'Persian',  nativeName: '\u0641\u0627\u0631\u0633\u06CC',                                   rtl: true,  scripts: ['arab'], def: 'arab', voices: { arab: 'fa' }, locales: ['fa-IR', 'ur-IN'] }   // V4.4.4.4.2: its own Persian voice ("Shamma - Persian (India)"); the Urdu (India) voice only when no Persian voice is installed
  ];
  var VOICE_NOTE = {
    tcy: 'Tulu is written in the Kannada script - the Kannada (India) voice reads it.',
    sa: 'No voice speaks Sanskrit - it is shown in Devanagari (its standard script) and the Hindi HD voice reads it.',   /* V5.3 - was: ... (Kannada voice with the Kannada script, or Hindi voice with Devanagari). */
    kok: 'No voice speaks Konkani - the nearest Indian voice reads it (Kannada voice with the Kannada script, or Marathi voice with Devanagari).',
    ar: 'Indian accent only: the Urdu (India) voice reads the Arabic letters. It is not a Quran recitation voice.',
    fa: 'Persian is read with the Persian voice Shamma (Persian accent). If this PC has no Persian voice, the Urdu (India) voice reads it.'
  };

  function byCode(c) { for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === c) return LANGS[i]; return null; }
  function handles(c) { return !!byCode(c); }

  /** The entries app.js appends to the language list (same shape as the server's list). */
  function languages() {
    return LANGS.map(function (l) { return { code: l.code, bcp47: l.code, englishName: l.englishName, nativeName: l.nativeName, family: 'COASTAL', familyLabel: FAMILY, voiceLocales: l.locales.slice() }; });
  }

  /* ---------------------------------------------------------------- script conversion (Devanagari <-> Kannada), letter for letter */
  var OFF = 0x0380;
  function devaToKnda(text, digits) {
    var out = '';
    text = String(text == null ? '' : text);
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i), r;
      if (c < 0x0900 || c > 0x097F) { out += text.charAt(i); continue; }
      if (c >= 0x0966 && c <= 0x096F) { out += digits === false ? text.charAt(i) : String.fromCharCode(c - 0x0966 + 0x0CE6); continue; }
      switch (c) {
        case 0x0904: r = 0x0C85; break; case 0x090D: r = 0x0C8E; break; case 0x0911: r = 0x0C92; break;
        case 0x0929: r = 0x0CA8; break; case 0x0931: r = 0x0CB0; break; case 0x0934: r = 0x0CDE; break;
        case 0x0945: r = 0x0CC6; break; case 0x0949: r = 0x0CCA; break;
        case 0x093C: case 0x094E: case 0x094F: case 0x0951: case 0x0952: case 0x0953: case 0x0954: r = -1; break;   // nukta, Devanagari-only signs, Vedic marks: dropped
        case 0x0950: out += '\u0C93\u0C82'; r = -1; break;
        case 0x0958: r = 0x0C95; break; case 0x0959: r = 0x0C96; break; case 0x095A: r = 0x0C97; break; case 0x095B: r = 0x0C9C; break;
        case 0x095C: r = 0x0CA1; break; case 0x095D: r = 0x0CA2; break; case 0x095E: r = 0x0CAB; break; case 0x095F: r = 0x0CAF; break;
        case 0x0964: case 0x0965: case 0x0970: case 0x0971: r = c; break;
        default: r = c + OFF;
      }
      if (r >= 0) out += String.fromCharCode(r);
    }
    return out;
  }
  function kndaToDeva(text, digits) {
    var out = '';
    text = String(text == null ? '' : text);
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i), r;
      if (c < 0x0C80 || c > 0x0CFF) { out += text.charAt(i); continue; }
      if (c >= 0x0CE6 && c <= 0x0CEF) { out += digits === false ? text.charAt(i) : String.fromCharCode(c - 0x0CE6 + 0x0966); continue; }
      switch (c) {
        case 0x0CBC: r = 0x093C; break; case 0x0CDE: r = 0x0934; break;
        case 0x0C8E: r = 0x090E; break; case 0x0C92: r = 0x0912; break; case 0x0CC6: r = 0x0946; break; case 0x0CCA: r = 0x094A; break;
        case 0x0CD5: case 0x0CD6: case 0x0CF1: case 0x0CF2: r = -1; break;
        default:
          r = (c === 0x0C84 || c === 0x0C8D || c === 0x0C91 || c === 0x0CA9 || c === 0x0CB4 || c === 0x0CC5 || c === 0x0CC9 || c > 0x0CE3) ? c : c - OFF;
      }
      if (r >= 0) out += String.fromCharCode(r);
    }
    return out;
  }
  function hasDeva(s) { return /[\u0900-\u097F]/.test(s); }
  function hasKnda(s) { return /[\u0C80-\u0CFF]/.test(s); }

  /* ---------------------------------------------------------------- Arabic / Persian / Urdu from the letters (same rules as the server) */
  var URDU_ONLY = '\u0679\u0688\u0691\u06BA\u06D2\u06C1\u06BE\u06D3', ARABIC_ONLY = '\u0643\u064A\u0649\u0629\u0623\u0625\u0640', PERSIAN_URDU = '\u06A9\u06CC\u067E\u0686\u0698\u06AF';
  var AR_WORDS = ['\u0641\u064A', '\u0645\u0646', '\u0639\u0644\u0649', '\u0625\u0644\u0649', '\u0647\u0630\u0627', '\u0627\u0644\u062A\u064A', '\u0627\u0644\u0630\u064A', '\u0647\u0630\u0647'];
  var FA_WORDS = ['\u06A9\u0647', '\u0627\u06CC\u0646', '\u0627\u0633\u062A', '\u0628\u0631\u0627\u06CC', '\u0631\u0627', '\u0627\u0632', '\u0628\u0627', '\u0648'];
  function detectArabicScript(text) {
    text = String(text == null ? '' : text);
    var letters = 0, ur = 0, ar = 0, fa = 0, i;
    for (i = 0; i < text.length; i++) {
      var c = text.charAt(i), cc = text.charCodeAt(i);
      if (((cc >= 0x0600 && cc <= 0x06FF) || (cc >= 0x0750 && cc <= 0x077F) || (cc >= 0xFB50 && cc <= 0xFDFF) || (cc >= 0xFE70 && cc <= 0xFEFF)) && /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(c)) letters++;
      if (URDU_ONLY.indexOf(c) >= 0) ur += 3; else if (ARABIC_ONLY.indexOf(c) >= 0) ar += 2; else if (PERSIAN_URDU.indexOf(c) >= 0) fa += 1;
    }
    text.split(/[\s.,;:!?()\[\]"'\u060C\u061B\u061F\u06D4]+/).forEach(function (t) {
      if (AR_WORDS.indexOf(t) >= 0) ar += 3;
      if (FA_WORDS.indexOf(t) >= 0) fa += 3;
      if (t.length > 3 && t.indexOf('\u0627\u0644') === 0) ar += 1;
    });
    var lang;
    if (letters < 10) lang = 'unknown';
    else if (ur > 0 && ur * 2 >= ar && ur >= fa / 2) lang = 'ur';
    else if (ar >= 3 && ar > fa * 0.7 && ar > ur) lang = 'ar';
    else if (fa >= 3 && fa >= ar && ur === 0) lang = 'fa';
    else lang = 'unknown';
    return { language: lang, arabic: ar, persian: fa, urdu: ur, letters: letters };
  }
  /** The language the reader should call an Arabic-script document: ar / fa, else the given one (ur stays ur). */
  function refineArabicScript(code, text) {
    if (code !== 'ur' && code !== 'ar' && code !== 'fa') return code;
    var l = detectArabicScript(text).language;
    return l === 'ar' || l === 'fa' ? l : code;
  }

  /* ---------------------------------------------------------------- which language is this PDF? (a suggestion, never forced) */
  var WORDS = {
    hi: ['\u0939\u0948', '\u0939\u0948\u0902', '\u0915\u093E', '\u0915\u0940', '\u0915\u0947', '\u092E\u0947\u0902', '\u0914\u0930', '\u0915\u094B', '\u0938\u0947', '\u092F\u0939', '\u0935\u0939', '\u0928\u0939\u0940\u0902', '\u0925\u093E', '\u0925\u0940', '\u0915\u093F'],
    mr: ['\u0906\u0939\u0947', '\u0906\u0939\u0947\u0924', '\u0906\u0923\u093F', '\u092E\u0927\u094D\u092F\u0947', '\u091A\u094D\u092F\u093E', '\u0928\u093E\u0939\u0940', '\u0939\u094B\u0924\u0947', '\u0939\u094B\u0924\u093E', '\u0915\u093E\u092F', '\u092E\u0940'],
    kok: ['\u0906\u0938\u093E', '\u0906\u0938\u093E\u0924', '\u0939\u093E\u0902\u0935', '\u0906\u092E\u0940', '\u0924\u0941\u092E\u0940', '\u092E\u094D\u0939\u091C\u094B', '\u092E\u094D\u0939\u091C\u0940', '\u092E\u094D\u0939\u091C\u0947\u0902', '\u0924\u0941\u091C\u094B', '\u0915\u093F\u0924\u0947\u0902', '\u0916\u0902\u092F', '\u0906\u0928\u0940', '\u091C\u093E\u0932\u094D\u092F\u093E\u0930'],
    sa: ['\u0905\u0938\u094D\u0924\u093F', '\u0907\u0924\u093F', '\u092D\u0935\u0924\u093F', '\u090F\u0935', '\u0924\u0938\u094D\u092F', '\u092F\u0938\u094D\u092F', '\u0924\u0924\u094D', '\u092F\u0924\u094D', '\u0938\u0903', '\u0905\u092A\u093F'],
    tcy: ['\u0C89\u0C82\u0CA1\u0CC1', '\u0C87\u0C9C\u0CCD\u0C9C\u0CBF', '\u0CAC\u0CCA\u0C95\u0CCD\u0C95', '\u0CAA\u0C82\u0CA1\u0CCD']
  };
  function hits(tokens, list) { var n = 0; tokens.forEach(function (t) { if (list.indexOf(t) >= 0) n++; }); return n; }
  /** { code, why } or null. detected = the writing-system language the server found (hi / mr / kn ...). */
  function suggest(text, detected) {
    text = String(text == null ? '' : text);
    if (text.length < 40) return null;
    var tokens = text.split(/[\s.,;:!?()\[\]"'\u0964\u0965\u2013\u2014-]+/).filter(Boolean);
    if (detected === 'hi' || detected === 'mr') {
      var vis = (text.match(/\u0903/g) || []).length, av = (text.match(/\u093D/g) || []).length, dd = (text.match(/\u0965/g) || []).length;
      var devaLetters = (text.match(/[\u0900-\u097F]/g) || []).length || 1;
      var sa = vis * 2 + av * 3 + dd * 2 + hits(tokens, WORDS.sa) * 2, others = hits(tokens, WORDS.hi) + hits(tokens, WORDS.mr) + hits(tokens, WORDS.kok);
      var k = hits(tokens, WORDS.kok), m = hits(tokens, WORDS.mr), h = hits(tokens, WORDS.hi);
      if (k >= 2 && k > m && k > h) return { code: 'kok', why: 'common Konkani words (asa, hanv, tumi ...)' };
      if (sa >= 4 && vis / devaLetters > 0.004 && others <= 1) return { code: 'sa', why: 'visarga, avagraha or verse marks and no Hindi / Marathi function words' };
      return null;
    }
    if (detected === 'kn') {
      if (hits(tokens, WORDS.tcy) >= 2) return { code: 'tcy', why: 'common Tulu words (undu, ijji, bokka ...)' };
    }
    return null;
  }

  /* ---------------------------------------------------------------- choices kept in this browser */
  function store(win, k, v) { try { if (v === undefined) return win.localStorage.getItem(k); win.localStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }
  function scriptPref(code, win) {
    var l = byCode(code); if (!l) return null;
    var v = store(win || root, 'pdfvoice.coastal.script.' + code);
    if (code === 'sa' && (win || root).PDFVOICE_SCRIPT_PICKER !== true) return l.def;   // V5.3: the script list is hidden since V5.2.2, so an old saved 'knda' could never be changed - Devanagari
    return v && l.scripts.indexOf(v) >= 0 ? v : l.def;
  }
  function setScriptPref(code, v, win) { var l = byCode(code); if (l && l.scripts.indexOf(v) >= 0) store(win || root, 'pdfvoice.coastal.script.' + code, v); }

  /** The existing language whose voice reads this language - according to the script chosen. null when the language is not a coastal one. */
  function voiceLang(code, win) {
    var l = byCode(code); if (!l) return null;
    return l.voices[scriptPref(code, win)] || l.voices[l.def];
  }
  /** The text as it is shown AND read: Sanskrit / Konkani in the chosen script, Tulu always in the Kannada script, Arabic / Persian as they are. */
  function forReading(code, text, win) {
    var l = byCode(code); if (!l || !text) return text;
    var want = l.scripts.length === 1 ? l.scripts[0] : scriptPref(code, win);
    if (want === 'knda' && hasDeva(text)) return devaToKnda(text, true);
    if (want === 'deva' && hasKnda(text)) return kndaToDeva(text, true);
    return text;
  }
  function rtl(code) { var l = byCode(code); return !!(l && l.rtl); }
  function voiceNote(code) { return VOICE_NOTE[code] || ''; }

  /* ---------------------------------------------------------------- translation through the microservice (via this application) */
  function translate(text, source, target, o) {
    o = o || {};
    var f = o.fetch || (root.fetch ? root.fetch.bind(root) : null);
    if (!f) return Promise.resolve({ ok: false, code: 'NETWORK', message: 'This browser cannot reach the server.', hint: 'Use Microsoft Edge.' });
    var init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, source: source || 'auto', target: target, engine: o.engine || null }) };
    var timedOut = false, timer = null;                               // V4.4.4.2: a hub that does not answer must not hold the page for ever
    if (root.AbortController && o.timeoutMs !== 0) {
      var ac = new root.AbortController(); init.signal = ac.signal;
      timer = setTimeout(function () { timedOut = true; ac.abort(); }, o.timeoutMs || 120000);
      if (o.signal) { if (o.signal.aborted) ac.abort(); else o.signal.addEventListener('abort', function () { ac.abort(); }); }
    } else if (o.signal) init.signal = o.signal;
    return Promise.resolve().then(function () { return f('/api/v1/coastal/translate', init); }).then(function (r) {
      clearTimeout(timer);
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not JSON */ } return { r: r, j: j }; });
    }).then(function (o2) {
      if (o2.r.ok && o2.j && o2.j.translation) return { ok: true, text: o2.j.translation, same: false, engine: 'coastal-' + (o2.j.engine || 'service'), experimental: !!o2.j.experimental, warnings: o2.j.warnings || [], fallbackLanguage: o2.j.fallbackLanguage || null, pivot: !!o2.j.pivot };
      return { ok: false, code: (o2.j && o2.j.code) || 'COASTAL_ENGINE_ERROR', message: (o2.j && o2.j.error) || ('HTTP ' + o2.r.status), hint: o2.j && o2.j.userGuidance };
    }).catch(function (e) {
      clearTimeout(timer);
      if (timedOut) return { ok: false, code: 'COASTAL_TIMEOUT', message: 'The language hub took too long to answer.', hint: 'It may be loading its local AI model. Put an Azure or Sarvam key in config/cloud-secret.properties for fast answers.' };
      if (e && e.name === 'AbortError') return { ok: false, aborted: true, code: 'ABORTED', message: 'Cancelled.' };
      return { ok: false, code: 'NETWORK', message: 'The translation request failed.', hint: 'Check that the application is running.' };
    });
  }

  /** Many pages at once (the hub translates them in parallel with CompletableFuture + virtual threads): [{page, text}] -> {ok, results:[{page, ok, text, engine, code, message}]} */
  function translateBatch(pages, source, target, o) {
    o = o || {};
    var f = o.fetch || (root.fetch ? root.fetch.bind(root) : null);
    if (!f) return Promise.resolve({ ok: false, code: 'NETWORK', message: 'This browser cannot reach the server.' });
    var init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: pages, source: source || 'auto', target: target, engine: o.engine || null }) };
    if (o.signal) init.signal = o.signal;
    return Promise.resolve().then(function () { return f('/api/v1/coastal/translate-batch', init); }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not JSON */ } return { r: r, j: j }; });
    }).then(function (o2) {
      if (!o2.r.ok || !o2.j || !o2.j.results) return { ok: false, code: (o2.j && o2.j.code) || 'COASTAL_ENGINE_ERROR', message: (o2.j && o2.j.error) || ('HTTP ' + o2.r.status), hint: o2.j && o2.j.userGuidance };
      return { ok: true, elapsedMs: o2.j.elapsedMs, results: o2.j.results.map(function (x) {
        return { page: x.page, ok: !!x.ok, text: x.translation, engine: x.engine ? 'coastal-' + x.engine : 'coastal', code: x.code, message: x.message, hint: x.userGuidance, warnings: x.warnings || [], pivot: !!x.pivot };
      }) };
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return { ok: false, aborted: true, code: 'ABORTED', message: 'Cancelled.' };
      return { ok: false, code: 'NETWORK', message: 'The translation request failed.', hint: 'Check that the application is running.' };
    });
  }

  /* ---------------------------------------------------------------- the small control bar under the language lists */
  var DOC_CHOICES = [['', 'Detected automatically'], ['mr', 'Marathi'], ['hi', 'Hindi'], ['kn', 'Kannada'], ['ur', 'Urdu'], ['tcy', 'Tulu'], ['sa', 'Sanskrit'], ['kok', 'Konkani'], ['ar', 'Arabic'], ['fa', 'Persian']];
  var SCRIPT_NAMES = { knda: 'Kannada script (recommended for South Canara)', deva: 'Devanagari script' };

  function ui(opts) {
    opts = opts || {};
    var win = opts.win || root, doc = opts.doc || win.document, mount = opts.mount;
    var els = {}, state = { hasDoc: false, detected: 'en', target: 'orig', sample: '', override: '' };
    function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function build() {
      if (!mount || mount.getAttribute('data-built')) return;
      mount.setAttribute('data-built', '1'); mount.textContent = '';
      var l1 = el('label', null, 'This PDF is written in '); els.doc = el('select'); els.doc.id = 'coastalDocSel';
      DOC_CHOICES.forEach(function (c) { var o = el('option', null, c[1]); o.value = c[0]; els.doc.appendChild(o); });
      /* V4.4.4.4: the "This PDF is written in" drop-down is switched off for now (reason: not needed; the screen is shorter without it). The two lines below were the original
         lines; they now run only when window.PDFVOICE_DOC_PICKER === true (set it in index.html to bring the drop-down back). The select still exists, detached, so the rest of this file works as before.
      l1.appendChild(els.doc); mount.appendChild(l1);   <- the original, un-conditional lines */
      if (win.PDFVOICE_DOC_PICKER === true) { l1.appendChild(els.doc); mount.appendChild(l1); }
      els.scriptWrap = el('label', null, 'Script for reading '); els.script = el('select'); els.script.id = 'coastalScriptSel'; els.scriptWrap.appendChild(els.script);
      /* V5.2.2 (layout round): the "Script for reading" drop-down is switched off (not deleted) so the boards move up. The select still exists, detached, so the rest of this file works
         as before (the saved / default script is used). Bring it back with window.PDFVOICE_SCRIPT_PICKER = true in index.html. The original line was:
         mount.appendChild(els.scriptWrap);   */
      if (win.PDFVOICE_SCRIPT_PICKER === true) mount.appendChild(els.scriptWrap);
      els.suggest = el('span', 'coastal-suggest'); els.suggest.id = 'coastalSuggest'; mount.appendChild(els.suggest);
      els.info = el('div', 'tiny coastal-info'); els.info.id = 'coastalInfo';
      /* V5.2.2 (layout round): the note line under "Script for reading" ("No voice speaks Sanskrit - the nearest Indian voice reads it ...") is switched off with it. Original line:
         mount.appendChild(els.info);   */
      if (win.PDFVOICE_SCRIPT_PICKER === true) mount.appendChild(els.info);
      els.doc.addEventListener('change', function () { state.override = els.doc.value; refresh(); if (opts.onDocLanguage) opts.onDocLanguage(els.doc.value); });
      els.script.addEventListener('change', function () {
        var code = active(); if (code) setScriptPref(code, els.script.value, win);
        if (opts.onScript) opts.onScript(code, els.script.value);
        refresh();
      });
    }
    function active() { return handles(state.target) ? state.target : handles(state.override || state.detected) ? (state.override || state.detected) : null; }
    function refresh() {
      build(); if (!mount) return;
      var code = active(), l = byCode(code);
      mount.hidden = !(state.hasDoc || handles(state.target));
      els.doc.value = state.override;
      var showScript = !!l && l.scripts.length > 1;
      els.scriptWrap.style.display = showScript ? '' : 'none';
      if (showScript) {
        els.script.textContent = '';
        l.scripts.forEach(function (s) { var o = el('option', null, SCRIPT_NAMES[s] || s); o.value = s; els.script.appendChild(o); });
        els.script.value = scriptPref(code, win);
      }
      els.info.textContent = l ? voiceNote(code) : '';
      els.scriptWrap.setAttribute('data-shown', showScript ? '1' : '');
      els.suggest.textContent = '';
      if (state.hasDoc && !state.override) {
        var s = suggest(state.sample, state.detected);
        if (s) {
          els.suggest.appendChild(doc.createTextNode('This PDF looks like ' + byCode(s.code).englishName + ' (' + s.why + ')  '));
          var b = el('button', 'ghost', 'Use ' + byCode(s.code).englishName); b.type = 'button'; b.id = 'coastalUseBtn';
          b.addEventListener('click', function () { state.override = s.code; refresh(); if (opts.onDocLanguage) opts.onDocLanguage(s.code); });
          els.suggest.appendChild(b);
          /* V5.4.1 (owner, 4 Dec 2026): the bar with this text and its "Use ..." button is no longer drawn on the main screen (css/v541.css hides #coastalBar).
             The same suggestion flashes in the message panel at the top right; a click on that message does what the button did. */
          var sig = s.code + '|' + s.why;
          if (state.flashed !== sig && doc.dispatchEvent && win.CustomEvent) {
            state.flashed = sig;
            try {
              doc.dispatchEvent(new win.CustomEvent('wn-message', { detail: { source: 'coastal-suggest', label: 'Document language', icon: '🔤', kind: 'act',
                text: 'This PDF looks like ' + byCode(s.code).englishName + ' (' + s.why + '). Click this message to read it as ' + byCode(s.code).englishName + '.',
                action: function () { var u = doc.getElementById('coastalUseBtn'); if (u) u.click(); } } }));
            } catch (e) { /* the message panel is optional */ }
          }
        }
      }
      if (win.PDFVOICE_DOC_PICKER !== true && !(win.PDFVOICE_SCRIPT_PICKER === true && (showScript || els.info.textContent)) && !els.suggest.textContent) mount.hidden = true;   // V5.2.2: with the script drop-down and its note gone, only the "This PDF looks like ..." suggestion can keep the bar open   // V4.4.4.4: with the drop-down gone an empty bar would only take room - it stays hidden until it has something to show
    }
    return {
      update: function (s) { for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) state[k] = s[k]; refresh(); },
      reset: function () { state.override = ''; state.hasDoc = false; state.flashed = ''; refresh(); },   /* V5.4.1: a new document may flash its suggestion again */
      override: function () { return state.override; }
    };
  }

  var api = { LANGS: LANGS, FAMILY: FAMILY, handles: handles, languages: languages, devaToKnda: devaToKnda, kndaToDeva: kndaToDeva, detectArabicScript: detectArabicScript, refineArabicScript: refineArabicScript,
              suggest: suggest, scriptPref: scriptPref, setScriptPref: setScriptPref, voiceLang: voiceLang, forReading: forReading, rtl: rtl, voiceNote: voiceNote, translate: translate, translateBatch: translateBatch, ui: ui };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Coastal = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
