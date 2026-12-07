'use strict';
/* every script of the 11 active languages AND the 22 scheduled Indian languages: words survive, junk goes, and it is fast. */
var test = require('node:test'), assert = require('node:assert'), T = require('../src/main/resources/static/js/text-only.js');
var S = {
  en: 'The quick brown fox jumps over the lazy dog.', es: 'El niño comí piña y café.', fr: 'Le garçon écrit à l’école.',
  kn: 'ನನ್ನ ಹೆಸರು ಕಿರಣ್.', ta: 'நான் பள்ளிக்கு செல்கிறேன்.',
  te: 'నా పేరు కిరణ్.', ml: 'എന്റെ പേര് കിരണ്്‍.',
  hi: 'मेरा नाम किरण है।', mr: 'माझे नाव किरण आहे.',
  ur: 'میرا نام کرن ہے۔', ar: 'اسمي كيران.', fa: 'نام من کیران است.',
  tcy: 'ಎನ್ನ ಪೆದರ್ ಕಿರಣ್.', sa: 'मम नाम किरणः।', kok: 'मी किरण तूं।',
  bn: 'আমার নাম কিরণ।', gu: 'મારું નામ કિરણ છે.', pa: 'ਮੇਰਾ ਨਾં ਕਿਰਣ ਹੈ।',
  or: 'ମୋ ନାମ କିରଣ।', as: 'মোৰ নাম কিৰণ।', ne: 'मेरो नाम किरण हो।',
  sd: 'مونجو نالو کرن.', ks: 'مٰسون ناو کرن.', doi: 'मेरा नां किरण।',
  mai: 'हमर नाम किरण अछि।', sat: 'ᱚᱟᱱᱛᱟᱲ ᱚᱤᱨᱟᱳ.', brx: 'आंनाय मुं किरण।',
  mni: 'ꯃꯤꯛꯔꯤ ꯑꯃꯤꯛ.'
};
var JUNK = '★→■ │──── ======= 😀 • .......... ';
Object.keys(S).forEach(function (k) {
  test(k + ': text kept exactly, junk dropped', function () {
    var o = T.clean(JUNK + '\n+-----+-----+\n' + S[k] + '\n│ │\nR TB\n');
    assert.strictEqual(o, S[k]);
  });
});
test('speed: 1 MB of mixed-script text is cleaned in well under a second', function () {
  var big = '', ks = Object.keys(S), i; for (i = 0; i < 6000; i++) big += JUNK + S[ks[i % ks.length]] + '\n';
  var t0 = Date.now(); T.clean(big); var ms = Date.now() - t0; console.log('# clean ' + big.length + ' chars in ' + ms + ' ms');
  assert.ok(ms < 1000);
});
