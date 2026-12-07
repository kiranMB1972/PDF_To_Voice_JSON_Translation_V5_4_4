/* V5.3.1 - HUMAN VOICE PROFILES (own file; ES5). Why the voices sounded "AI": the default reading used the voice at pitch 1.1 (lifts a woman's voice into a thin, bright register),
   one speed for every language and NO pause between sentences, so Microsoft's neural voices read like a machine reading a list. Edge's speech engine accepts only speed, pitch and volume
   (no SSML), so the human feel is made the way a narrator does it: a speed that suits the language, the voice's own natural pitch, a breath between sentences (longer after a full stop,
   shorter after a comma) and the V5.0.1 natural prosody (a question rises, an exclamation lifts, the voice moves a little from sentence to sentence).
   app.js opts(lang) asks PDFVOICE_humanFor(lang); a language that is not listed gets the "all" profile. Nothing else changes: the voice is still chosen the same way (female Natural voice first).
   Tune without touching the code:  window.PDFVOICE_HUMAN.es.rate = 0.9   (rate 0.6-1.2, pitch 0.85-1.15, gap = pause in ms, e = expressiveness 0-2).   window.PDFVOICE_HUMAN_OFF = true brings the old reading back. */
(function (root) {
  'use strict';
  var P = {
    all: { rate: 0.90, pitch: 1.00, gap: 230, e: 1.1 },
    es:  { rate: 0.90, pitch: 1.00, gap: 250, e: 1.3 },    /* Spanish runs fast: slower, melodic */
    fr:  { rate: 0.90, pitch: 1.00, gap: 270, e: 1.3 },    /* French: a breath at every phrase end */
    ar:  { rate: 0.82, pitch: 1.00, gap: 330, e: 1.2 },    /* Arabic / Persian / Urdu: clear and unhurried, no thin high pitch */
    fa:  { rate: 0.84, pitch: 1.00, gap: 330, e: 1.2 },
    ur:  { rate: 0.84, pitch: 1.00, gap: 330, e: 1.2 },
    hi:  { rate: 0.88, pitch: 1.00, gap: 260, e: 1.2 },
    mr:  { rate: 0.88, pitch: 1.00, gap: 260, e: 1.2 },
    kn:  { rate: 0.88, pitch: 1.00, gap: 260, e: 1.2 },
    ta:  { rate: 0.87, pitch: 1.00, gap: 260, e: 1.2 },
    te:  { rate: 0.88, pitch: 1.00, gap: 260, e: 1.2 },
    ml:  { rate: 0.86, pitch: 1.00, gap: 280, e: 1.2 },
    sa:  { rate: 0.82, pitch: 0.99, gap: 400, e: 1.3 },    /* Sanskrit (read by the Hindi voice): slow and even, like a recitation */
    /* V5.3.3.3 (owner, 4 Dec 2026: "Tulu and Konkani sound as though the text is read in a hurry"): a little slower with a longer breath. Old lines:
    tcy: { rate: 0.88, pitch: 1.00, gap: 260, e: 1.2 },
    kok: { rate: 0.88, pitch: 1.00, gap: 260, e: 1.2 }, */
    tcy: { rate: 0.80, pitch: 1.00, gap: 330, e: 1.2 },    /* Tulu / Konkani / Arebhashe are read by the Kannada voice */
    kok: { rate: 0.80, pitch: 1.00, gap: 330, e: 1.2 },
    en:  { rate: 0.92, pitch: 1.00, gap: 220, e: 1.0 }
  };
  /* MASCULINE profiles - commanding and human: lower and slower than the voice's default (pitch 0.92-0.95), a longer breath, a firm falling end at every full stop (js side: the
     Java male service shapes the sentences; here the speed / pitch / pause only). A man's voice read at the default pitch with no breath is what sounded rash and "AI". */
  var M = {
    all: { rate: 0.86, pitch: 0.93, gap: 280, e: 0.9 },
    es:  { rate: 0.86, pitch: 0.93, gap: 300, e: 1.0 },  fr: { rate: 0.86, pitch: 0.93, gap: 320, e: 1.0 },
    ar:  { rate: 0.80, pitch: 0.92, gap: 380, e: 0.9 },  fa: { rate: 0.82, pitch: 0.92, gap: 380, e: 0.9 },  ur: { rate: 0.82, pitch: 0.92, gap: 380, e: 0.9 },
    hi:  { rate: 0.85, pitch: 0.93, gap: 300, e: 0.9 },  mr: { rate: 0.85, pitch: 0.93, gap: 300, e: 0.9 },  kn: { rate: 0.85, pitch: 0.93, gap: 300, e: 0.9 },
    ta:  { rate: 0.84, pitch: 0.93, gap: 300, e: 0.9 },  te: { rate: 0.85, pitch: 0.93, gap: 300, e: 0.9 },  ml: { rate: 0.83, pitch: 0.93, gap: 320, e: 0.9 },
    sa:  { rate: 0.80, pitch: 0.92, gap: 450, e: 1.0 },
    /* V5.3.3.3: Tulu / Konkani slower (was rate 0.85, gap 300) */  tcy: { rate: 0.78, pitch: 0.93, gap: 370, e: 0.9 }, kok: { rate: 0.78, pitch: 0.93, gap: 370, e: 0.9 },
    en:  { rate: 0.88, pitch: 0.95, gap: 260, e: 0.9 }
  };
  root.PDFVOICE_HUMAN = P; root.PDFVOICE_HUMAN_MALE = M;
  /* the Java human-voice services are the masters: /api/v1/voice/human/female/profiles and /male/profiles. When one answers, its profiles replace the built-in copy above, language by
     language (once, at start). When it does not answer (older server, offline) nothing happens - the built-in copy keeps reading. */
  function pull(url, table) {
    try {
      if (root.fetch) root.fetch(url, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j) return;
        for (var k in j) if (Object.prototype.hasOwnProperty.call(j, k) && j[k] && j[k].rate > 0.5 && j[k].rate < 1.3) table[k] = { rate: j[k].rate, pitch: j[k].pitch, gap: j[k].gap | 0, e: j[k].expressive, preferred: j[k].preferred || [] };
      })['catch'](function () { /* built-in profiles stay */ });
    } catch (e) { /* built-in profiles stay */ }
  }
  pull('/api/v1/voice/human/female/profiles', P);
  pull('/api/v1/voice/human/male/profiles', M);
  root.PDFVOICE_humanFor = function (lang, gender) {
    if (root.PDFVOICE_HUMAN_OFF === true) return null;
    var k = String(lang || '').toLowerCase().split('-')[0], T = gender === 'male' ? M : P;
    return T[k] || T.all;
  };
})(window);
