/* V5.3 - NEW file (ES5, old Edge). HD VOICE MARK ON THE 15 LANGUAGE CHIPS.
   Since V5.2.6 the "Voice: ..." line (and its gold HD badge) is hidden, so nobody could see whether a language really speaks with an HD voice.
   Every language chip now carries a tiny gold "HD" corner when this PC's Microsoft Edge offers a Microsoft Natural (neural, human-sounding) voice for it,
   and its tooltip names that voice. Tulu, Konkani and Arebhashe are read by the Kannada HD voice, Sanskrit (Devanagari) by the Hindi HD voice (no voice of their own exists anywhere).
   Read-only: it never chooses a voice (js/speech.js + js/hd-voice.js do that: an HD voice is always ranked first in Edge). Runs on 'voiceschanged' and
   a few times in the first minute only - no timer after that (zero CPU). */
(function (root) {
  'use strict';
  var doc = root.document;
  /* chip code -> [voice language, preferred country] (Spanish stays Spain, French stays France, the Indian languages stay Indian) */
  var MAP = { kn: ['kn', 'IN'], ta: ['ta', 'IN'], te: ['te', 'IN'], ml: ['ml', 'IN'], ur: ['ur', 'IN'], hi: ['hi', 'IN'], mr: ['mr', 'IN'],
              es: ['es', 'ES'], fr: ['fr', 'FR'],   /* V5.3.1: rolled back - Spanish / French keep their own Spain / France HD voices (V5.3.0 had es: ['kn', 'IN'], fr: ['kn', 'IN']) */
              ar: ['ar', ''], fa: ['fa', ''], sa: ['hi', 'IN'], tcy: ['kn', 'IN'], kok: ['kn', 'IN'], 'kn-arebhashe': ['kn', 'IN'] };

  function voices() { try { return (root.speechSynthesis && root.speechSynthesis.getVoices && root.speechSynthesis.getVoices()) || []; } catch (e) { return []; } }
  function hdFor(code, list) {
    var m = MAP[code]; if (!m) return null;
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var v = list[i], l = String(v.lang || '').replace('_', '-').split('-');
      if (!/natural/i.test(String(v.name || '')) || String(l[0]).toLowerCase() !== m[0]) continue;
      if (!m[1] || String(l[1] || '').toUpperCase() === m[1]) return v;                      // the right country
      if (!best && m[1] !== 'IN') best = v;                                                    // es / fr: another country's HD voice only as a last resort
    }
    return best;
  }
  function mark() {
    var list = voices(); if (!list.length) return 0;
    var chips = doc.querySelectorAll('.lp-chip[data-code]'), n = 0;
    for (var i = 0; i < chips.length; i++) {
      var c = chips[i], code = c.getAttribute('data-code'), v = hdFor(code, list);
      if (!MAP[code]) continue;
      c.setAttribute('data-hd', v ? '1' : '0');
      var base = String(c.title || '').split('  |  HD voice:')[0].split('  |  No HD')[0].replace(/^(HD voice:|No HD).*$/, '');   // the chip's own text stays; only our part is replaced
      c.title = base + (base ? '  |  ' : '') + (v ? 'HD voice: ' + v.name : 'No HD (Natural) voice for this language on this PC yet - the best other voice reads (stay online: Edge brings its free Natural voices)');
      if (v) n++;
    }
    return n;
  }
  function init() {
    try { if (root.speechSynthesis && root.speechSynthesis.addEventListener) root.speechSynthesis.addEventListener('voiceschanged', function () { root.setTimeout(mark, 500); }); } catch (e) { /* old Edge */ }
    var k = 0, t = root.setInterval(function () { mark(); if (++k >= 12) root.clearInterval(t); }, 5000);   // the chips are built a little later; 12 x 5 s, then nothing
    mark();
  }
  var api = { hdFor: hdFor, mark: mark, MAP: MAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.WNHd15 = api; if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init(); }
})(typeof window !== 'undefined' ? window : this);
