/* V5.3.3.1 - NEW file (ES5, old Edge). THE ENGLISH ACCENT CHOICE: South Indian or Philippines (female) - and nothing else.
   Bug (owner, 3 Dec 2026): an English word or a short English piece inside a Kannada / Tamil ... page was read with a FOREIGN accent - the page's Natural voice switches to its own
   built-in English for it. Now js/speech.js gives every English run to the voice chosen here:
     South Indian        - an Indian English voice (Neerja / Prabhat Natural, offline Heera / Ravi), the same gender as the page's voice
     Philippines (female) - Rosa (English, Philippines, Natural) in her OWN original Philippine accent - never Indianised; Blessica (Filipino) next.
                           She reads English documents too. Her pace sits in the same warm range as Sobhana (Malayalam) but is her own: speed 0.88, pitch 1.03, pause 260 ms.
   Never an American / British / Australian voice. Rosa and Blessica are Microsoft ONLINE voices: offline (or when they cannot start) the Indian English voice reads instead.
   Small select under "South Indian accent"; the choice is remembered in this browser. No timer, no polling: work happens only when a page is read. */
(function (root) {
  'use strict';
  var KEY = 'webnine.enAccent', MODES = [['south', 'English: South Indian'], ['ph', 'English: Philippines (female)']];
  var PH_PROFILE = { rate: 0.88, pitch: 1.03, gap: 260 };
  var MALE = /(gagan|valluvar|mohan|midhun|madhur|manohar|prabhat|ravi|hemant|salman|aarav|kunal|rehaan|prakash|dilip|james|angelo)/i;

  /* LAST resort when this PC has no Indian English voice at all (offline, no Indian English pack): English letters and short / broken pieces ("TB", "ED", "B")
     are turned into the letter names of the page's own script, so the page's Indian voice says them in its own accent - never its built-in US English. */
  var LETTERS = {
    kn: 'ಎ ಬಿ ಸಿ ಡಿ ಇ ಎಫ್ ಜಿ ಎಚ್ ಐ ಜೆ ಕೆ ಎಲ್ ಎಂ ಎನ್ ಒ ಪಿ ಕ್ಯೂ ಆರ್ ಎಸ್ ಟಿ ಯು ವಿ ಡಬ್ಲ್ಯು ಎಕ್ಸ್ ವೈ ಜೆಡ್',
    ta: 'ஏ பி சி டி ஈ எஃப் ஜி ஹெச் ஐ ஜே கே எல் எம் என் ஓ பி க்யூ ஆர் எஸ் டி யூ வி டபிள்யூ எக்ஸ் ஒய் இசட்',
    te: 'ఎ బి సి డి ఇ ఎఫ్ జి హెచ్ ఐ జె కె ఎల్ ఎం ఎన్ ఒ పి క్యూ ఆర్ ఎస్ టి యు వి డబ్ల్యు ఎక్స్ వై జెడ్',
    ml: 'എ ബി സി ഡി ഇ എഫ് ജി എച്ച് ഐ ജെ കെ എൽ എം എൻ ഒ പി ക്യു ആർ എസ് ടി യു വി ഡബ്ല്യു എക്സ് വൈ ഇസഡ്',
    hi: 'ए बी सी डी ई एफ़ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड'
  };
  LETTERS.mr = LETTERS.hi; LETTERS.sa = LETTERS.hi;
  function letterNames(pageVoice) { var l = lang(pageVoice).split('-')[0]; var t = LETTERS[l]; return t ? t.split(' ') : null; }

  function load() { try { var v = root.localStorage && root.localStorage.getItem(KEY); return v === 'ph' ? 'ph' : 'south'; } catch (e) { return 'south'; } }
  var mode = load();
  function save(v) { try { if (root.localStorage) root.localStorage.setItem(KEY, v); } catch (e) { /* private mode */ } }
  function voices() { try { return (root.speechSynthesis && root.speechSynthesis.getVoices()) || []; } catch (e) { return []; } }
  function lang(v) { return String((v && v.lang) || '').replace('_', '-').toLowerCase(); }
  function natural(v) { return /natural|online/i.test((v && v.name) || ''); }
  function best(list) { var n = list.filter(natural); return n[0] || list[0] || null; }

  function indianEnglish(male, all) {
    var en = all.filter(function (v) { return lang(v) === 'en-in'; });
    var same = en.filter(function (v) { return male ? MALE.test(v.name) : !MALE.test(v.name); });
    return best(same) || best(en);
  }
  function philippine(all) {
    var rosa = all.filter(function (v) { return lang(v) === 'en-ph' && !MALE.test(v.name); });          // female only (Rosa) - James is never used
    var fil = all.filter(function (v) { return /^fil-ph$|^tl-ph$/.test(lang(v)) && !MALE.test(v.name); });   // Blessica
    return best(rosa) || best(fil);
  }

  /* what js/app.js passes to the speaker for a page read by `pageVoice` in language `code` */
  function speakOptions(pageVoice, code) {
    var all = voices(), male = MALE.test((pageVoice && pageVoice.name) || '');
    var indian = indianEnglish(male, all);
    if (mode === 'ph') {
      var ph = philippine(all);
      if (ph) return { englishVoice: ph, englishFallback: indianEnglish(false, all), englishAll: code === 'en', englishRate: PH_PROFILE.rate, englishPitch: PH_PROFILE.pitch, gapMs: code === 'en' ? PH_PROFILE.gap : null, letterNames: letterNames(pageVoice) };
    }
    /* South Indian: English inside an Indian-language page goes to the Indian English voice; an English page keeps the existing South Indian reading (unchanged) */
    if (code === 'en' || lang(pageVoice).indexOf('en-') === 0) return {};
    return indian ? { englishVoice: indian, englishFallback: null, englishAll: false, letterNames: letterNames(pageVoice) } : { letterNames: letterNames(pageVoice) };
  }
  function femaleVoice() { return mode === 'ph' ? philippine(voices()) : null; }

  function build() {
    var wrap = root.document.getElementById('accentWrap'); if (!wrap || root.document.getElementById('enAccentSel')) return;
    var sel = root.document.createElement('select'); sel.id = 'enAccentSel'; sel.className = 'en-accent';
    sel.title = 'How English words are read: South Indian accent, or the Philippine female narrator (Rosa) in her own accent. Never an American / British voice.';
    MODES.forEach(function (m) { var o = root.document.createElement('option'); o.value = m[0]; o.textContent = m[1]; if (m[0] === mode) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', function () { mode = sel.value === 'ph' ? 'ph' : 'south'; save(mode); });
    wrap.appendChild(sel);
  }

  var api = { mode: function () { return mode; }, setMode: function (m) { mode = m === 'ph' ? 'ph' : 'south'; save(mode); }, speakOptions: speakOptions, femaleVoice: femaleVoice,
              _philippine: philippine, _indianEnglish: indianEnglish, _letterNames: letterNames, PH_PROFILE: PH_PROFILE };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.WNEnglishAccent = api;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', build); else build();
})(typeof window !== 'undefined' ? window : this);
