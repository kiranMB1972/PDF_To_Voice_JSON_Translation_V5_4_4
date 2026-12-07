/* VoiceGender (V4.4.4.4) - NEW file. Gender rules for every voice of every language (Indian languages, Arabic / Persian read with the Urdu (India) voice, English, Spanish, French).
 *
 * Why "the female voice was never played" (reproduced by js-tests/voice-gender.test.js):
 *   Edge on a PC whose language is Kannada / Tamil / Hindi ... shows the Indian voices with their NATIVE-SCRIPT names ("Microsoft ಗಗನ್ Online (Natural) - Kannada (India)").
 *   The page looked for the Latin name "Sapna" / "Gagan" inside those names, found nothing, and the voices were then ranked by name order - which put the MALE voice first.
 *   Spanish and French voices are shown with Latin names (Elvira, Denise ...), so they always matched: that is why only they played female.
 * What this file does (it only ADDS; js/speech.js and the translation code are untouched):
 *   1. knows the gender of every voice by its Latin name AND by the native-script spelling Edge may show;
 *   2. when a language has two voices and only one of them is recognised, the other is the opposite gender (elimination);
 *   3. orders voices female-first (the default) and keeps the voice's gender when another voice has to take over;
 *   4. lists voices the browser has installed for the language that are not in the catalogue (e.g. Windows "Kalpana", "Heera") as extra choices;
 *   5. knows which Sarvam Bulbul v3 speakers are female.
 * Written in ES5 on purpose (old Edge). */
(function (root) {
  'use strict';

  /* key = lower-case Latin short name as Edge / Azure write it; g = 'female' | 'male'; a = spellings in the language's own script (Edge may show these instead) */
  var T = {
    /* Kannada */ sapna: { g: 'female', a: ['ಸಪ್ನಾ', 'ಸಪ್ನ'] }, gagan: { g: 'male', a: ['ಗಗನ್', 'ಗಗನ'] },
    /* Tamil */ pallavi: { g: 'female', a: ['பல்லவி'] }, valluvar: { g: 'male', a: ['வள்ளுவர்'] },
    /* Telugu */ shruti: { g: 'female', a: ['శ్రుతి', 'శ్రుతీ'] }, mohan: { g: 'male', a: ['మోహన్'] },
    /* Malayalam */ sobhana: { g: 'female', a: ['ശോഭന'] }, midhun: { g: 'male', a: ['മിധുൻ', 'മിധുന്'] },
    /* Hindi */ swara: { g: 'female', a: ['स्वरा'] }, madhur: { g: 'male', a: ['मधुर'] },
    kalpana: { g: 'female', a: ['कल्पना'] }, hemant: { g: 'male', a: ['हेमंत', 'हेमन्त'] },
    /* Marathi */ aarohi: { g: 'female', a: ['आरोही'] }, manohar: { g: 'male', a: ['मनोहर'] },
    /* Urdu (India) - also reads Arabic and Persian text (Indian accent only) */ gul: { g: 'female', a: ['گل'] }, salman: { g: 'male', a: ['سلمان'] },
    /* English (India) */ neerja: { g: 'female', a: [] }, prabhat: { g: 'male', a: [] }, heera: { g: 'female', a: ['हीरा'] }, ravi: { g: 'male', a: ['रवि'] },
    /* Spanish (Spain) */ elvira: { g: 'female', a: [] }, alvaro: { g: 'male', a: [] }, ximena: { g: 'female', a: [] },
    /* French (France) */ denise: { g: 'female', a: [] }, henri: { g: 'male', a: [] }, eloise: { g: 'female', a: [] },
    /* Arabic / Persian voices of Microsoft (used only if a PC offers them and the Indian-only rule is lifted; gender known for the rules) */
    zariyah: { g: 'female', a: [] }, hamed: { g: 'male', a: [] }, salma: { g: 'female', a: [] }, shakir: { g: 'male', a: [] }, fatima: { g: 'female', a: [] }, hamdan: { g: 'male', a: [] },
    rana: { g: 'female', a: [] }, bassel: { g: 'male', a: [] }, sana: { g: 'female', a: [] }, taim: { g: 'male', a: [] }, noura: { g: 'female', a: [] }, fahed: { g: 'male', a: [] },
    layla: { g: 'female', a: [] }, rami: { g: 'male', a: [] }, amal: { g: 'female', a: [] }, moaz: { g: 'male', a: [] }, dilara: { g: 'female', a: [] }, farid: { g: 'male', a: [] }
  };
  var KEYS = Object.keys(T);

  /* Sarvam Bulbul v3 speakers by gender (a speaker not listed here has no gender mark - nothing is guessed) */
  var SARVAM_FEMALE = ['priya', 'ritu', 'neha', 'pooja', 'simran', 'kavya', 'ishita', 'shreya', 'roopa', 'tanya', 'shruti', 'suhani', 'kavitha', 'rupali'];
  var SARVAM_MALE = ['shubh', 'aditya', 'rahul', 'rohan', 'amit', 'dev', 'ratan', 'varun', 'manan', 'sumit', 'kabir', 'aayan', 'ashutosh', 'advait', 'anand', 'tarun', 'sunny', 'mani', 'gokul', 'vijay', 'mohit', 'rehan', 'soham'];

  function low(s) { return String(s == null ? '' : s).toLowerCase(); }
  function normLang(l) { return String(l || '').replace('_', '-').toLowerCase(); }
  function marker(g) { return g === 'female' ? '♀' : g === 'male' ? '♂' : ''; }

  /** The gender of a catalogue short name ("Sapna") or of a Sarvam speaker ("priya"); '' when unknown. */
  function genderOfShort(short) {
    var k = low(short);
    if (T[k]) return T[k].g;
    if (SARVAM_FEMALE.indexOf(k) >= 0) return 'female';
    if (SARVAM_MALE.indexOf(k) >= 0) return 'male';
    return '';
  }

  /** The gender of a browser voice by its NAME alone (Latin name or native-script spelling); '' when the name tells nothing. */
  function hasKey(n, key) { return new RegExp('(^|[^a-z])' + key + '(?=[^a-z]|neural|$)').test(n); }     // a whole Latin word ("rana" must not match "Ramana")
  function keyOf(name) {
    var n = low(name), i, j;
    for (i = 0; i < KEYS.length; i++) {
      if (hasKey(n, KEYS[i])) return KEYS[i];
      for (j = 0; j < T[KEYS[i]].a.length; j++) if (name && String(name).indexOf(T[KEYS[i]].a[j]) >= 0) return KEYS[i];
    }
    return '';
  }
  function genderOfName(name) { var k = keyOf(name); return k ? T[k].g : ''; }

  /** The names to look for in a browser voice name for a catalogue short name: the Latin name first, then the native-script spellings. */
  function aliasesFor(short) {
    var k = low(short), out = [short];
    if (T[k]) T[k].a.forEach(function (x) { out.push(x); });
    return out;
  }

  /** names ['Sapna','Gagan'] -> ['Sapna', 'ಸಪ್ನಾ', 'ಸಪ್ನ', 'Gagan', 'ಗಗನ್', ...] (every name keeps its place, its aliases follow it; the FIRST name's aliases all rank before the second name) */
  function expandNames(names) {
    var out = [];
    (names || []).forEach(function (n, i) { aliasesFor(n).forEach(function (a) { if (out.indexOf(a) < 0) out.push(a); }); });
    return out;
  }

  /** Gender of every voice in a list, with elimination: when a locale has exactly two voices and one is known, the other is the opposite gender.
      Returns a function(voice) -> 'female' | 'male' | ''. */
  function classifier(voices) {
    var byLocale = {}, known = {};
    (voices || []).forEach(function (v) { var l = normLang(v.lang); (byLocale[l] = byLocale[l] || []).push(v); });
    Object.keys(byLocale).forEach(function (l) {
      var g = byLocale[l];
      g.forEach(function (v) { var x = genderOfName(v.name); if (x) known[v.name] = x; });
      if (g.length === 2) {
        var a = g[0], b = g[1];
        if (known[a.name] && !known[b.name]) known[b.name] = known[a.name] === 'female' ? 'male' : 'female';
        else if (known[b.name] && !known[a.name]) known[a.name] = known[b.name] === 'female' ? 'male' : 'female';
      }
    });
    return function (v) { return (v && known[v.name]) || ''; };
  }

  /** Stable re-order: voices of the wanted gender first, the rest after (their order kept). Nothing is dropped. */
  function preferGender(candidates, want, genderFn) {
    if (!want) return candidates.slice();
    var first = [], rest = [];
    (candidates || []).forEach(function (v) { (genderFn(v) === want ? first : rest).push(v); });
    return first.concat(rest);
  }

  /** Voices the browser has for this language (Indian locale) that the catalogue does not list: [{value: 'Kalpana', label: '...', gender}] - extra choices, never invented. */
  function extraInstalled(voices, langCode, catalogShorts, locales) {
    var seen = {}, out = [], loc = (locales || []).map(normLang), cls = classifier(voices);
    (catalogShorts || []).forEach(function (s) { seen[low(s)] = 1; });
    (voices || []).forEach(function (v) {
      var l = normLang(v.lang);
      if (l.split('-')[0] !== langCode) return;
      if (loc.length && loc.indexOf(l) < 0) return;
      var m = /^(?:Microsoft\s+)?(\S+)/.exec(String(v.name || '')); if (!m) return;
      var short = m[1], k = low(short), known = shortOfKnown(v.name);
      if (seen[k] || (known && seen[low(known)])) return;          // listed already (also when Edge shows it under its native-script name)
      seen[k] = 1;
      out.push({ value: known || short, label: (known || short) + ' - ' + l + (v.localService ? ' (installed on this PC)' : ' (this browser)'), gender: cls(v) || '' });
    });
    return out;
  }
  function shortOfKnown(name) { var k = keyOf(name); return k ? k.charAt(0).toUpperCase() + k.slice(1) : ''; }

  /** Re-arranges the options of a <select> (the Voice list): female voices first, a mark on each option, and - unless the person already chose a voice - the first female voice selected.
      meta: { 'Sapna': 'female', ... } (gender by option value, from the catalogue / this file). Returns the number of female options. */
  function arrange(sel, meta, keepValue) {
    var opts = [], i, females = 0;
    for (i = 0; i < sel.options.length; i++) opts.push(sel.options[i]);
    opts.forEach(function (o) {
      var g = (meta && meta[o.value]) || genderOfShort(o.value);
      o.setAttribute('data-gender', g || '');
      if (g && o.textContent.indexOf('♀') !== 0 && o.textContent.indexOf('♂') !== 0) o.textContent = marker(g) + ' ' + o.textContent;
      if (g === 'female') females++;
    });
    var ordered = opts.filter(function (o) { return o.getAttribute('data-gender') === 'female'; }).concat(opts.filter(function (o) { return o.getAttribute('data-gender') !== 'female'; }));
    var before = sel.value;
    if (opts.length > 1) ordered.forEach(function (o) { sel.appendChild(o); });
    var want = keepValue === undefined ? before : keepValue;     // '' = nothing chosen yet: the first female voice
    var chosen = null;
    for (i = 0; i < sel.options.length; i++) if (sel.options[i].value === want && want) chosen = sel.options[i];
    if (!chosen && sel.options.length) chosen = sel.options[0];
    if (chosen) sel.value = chosen.value;
    return females;
  }

  var api = { genderOfShort: genderOfShort, genderOfName: genderOfName, aliasesFor: aliasesFor, expandNames: expandNames, classifier: classifier, preferGender: preferGender,
              extraInstalled: extraInstalled, arrange: arrange, marker: marker, SARVAM_FEMALE: SARVAM_FEMALE.slice(), SARVAM_MALE: SARVAM_MALE.slice(), TABLE: T };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VoiceGender = api;
})(typeof window !== 'undefined' ? window : this);
