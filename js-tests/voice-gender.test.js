// V4.4.4.4 - gender rules for voices (js/voice-gender.js) and gender of the narration (js/gender-anchor.js). Run: npm run test:js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../src/main/resources/static/js/voice-gender.js');
const A = require('../src/main/resources/static/js/gender-anchor.js');

const V = (name, lang) => ({ name, lang, localService: false });
// Edge on a PC whose language is Kannada shows the voices with NATIVE-SCRIPT names
const NATIVE_KN = [V('Microsoft ಗಗನ್ Online (Natural) - Kannada (India)', 'kn-IN'), V('Microsoft ಸಪ್ನಾ Online (Natural) - Kannada (India)', 'kn-IN')];

test('a native-script voice name is recognised: Sapna is female, Gagan is male', () => {
  assert.strictEqual(G.genderOfName(NATIVE_KN[0].name), 'male');
  assert.strictEqual(G.genderOfName(NATIVE_KN[1].name), 'female');
  assert.strictEqual(G.genderOfName('Microsoft Sapna Online (Natural) - Kannada (India)'), 'female');
  assert.strictEqual(G.genderOfName('Microsoft Ramana Online'), '', 'a whole word only: "rana" is not inside "Ramana"');
});

test('elimination: of two voices of a language, when only one is recognised the other is the opposite gender', () => {
  const g = G.classifier([V('Microsoft ಗಗನ್ Online (Natural) - Kannada (India)', 'kn-IN'), V('Microsoft Unknown Voice - Kannada (India)', 'kn-IN')]);
  assert.strictEqual(g(V('Microsoft Unknown Voice - Kannada (India)', 'kn-IN')), 'female');
});

test('female first: the wanted gender leads, nothing is dropped, order kept', () => {
  const g = G.classifier(NATIVE_KN);
  const out = G.preferGender([NATIVE_KN[0], NATIVE_KN[1]], 'female', g);
  assert.deepStrictEqual(out.map(v => v.name), [NATIVE_KN[1].name, NATIVE_KN[0].name]);
  assert.deepStrictEqual(G.preferGender([NATIVE_KN[0], NATIVE_KN[1]], 'male', g).map(v => v.name), [NATIVE_KN[0].name, NATIVE_KN[1].name]);
});

test('the names to look for include the native spellings, the chosen name first', () => {
  const n = G.expandNames(['Sapna', 'Gagan']);
  assert.strictEqual(n[0], 'Sapna'); assert.ok(n.indexOf('ಸಪ್ನಾ') === 1);
  assert.ok(n.indexOf('Gagan') > n.indexOf('ಸಪ್ನ'));
});

test('every Indian, Middle-East-read and European catalogue voice has a known gender; Sarvam speakers are marked', () => {
  for (const s of ['Sapna', 'Gagan', 'Pallavi', 'Valluvar', 'Shruti', 'Mohan', 'Sobhana', 'Midhun', 'Swara', 'Madhur', 'Aarohi', 'Manohar', 'Gul', 'Salman', 'Neerja', 'Prabhat', 'Elvira', 'Alvaro', 'Ximena', 'Denise', 'Henri', 'Eloise', 'Kalpana', 'Heera'])
    assert.ok(G.genderOfShort(s), s);
  assert.strictEqual(G.genderOfShort('priya'), 'female'); assert.strictEqual(G.genderOfShort('shubh'), 'male'); assert.strictEqual(G.genderOfShort('nobody'), '');
});

test('extra voices the browser really has (Windows Kalpana, Heera) are offered; catalogue voices under native names are not listed twice', () => {
  const voices = [V('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN'), V('Microsoft Kalpana - Hindi (India)', 'hi-IN'), V('Microsoft Madhur Online (Natural) - Hindi (India)', 'hi-IN'), V('Microsoft Zira - English (United States)', 'en-US')];
  voices[1].localService = true;
  const x = G.extraInstalled(voices, 'hi', ['Swara', 'Madhur'], ['hi-IN']);
  assert.deepStrictEqual(x.map(e => [e.value, e.gender]), [['Kalpana', 'female']]);
  assert.deepStrictEqual(G.extraInstalled(NATIVE_KN, 'kn', ['Sapna', 'Gagan'], ['kn-IN']), []);
});

test('the Voice list is arranged: female first, each marked, the first female is the default unless the person chose', () => {
  const { JSDOM } = require('jsdom'); const d = new JSDOM('<select id="s"><option value="Gagan">Gagan - Kannada</option><option value="Sapna">Sapna - Kannada</option></select>').window.document;
  const s = d.getElementById('s');
  G.arrange(s, {}, '');
  assert.deepStrictEqual([...s.options].map(o => o.value), ['Sapna', 'Gagan']); assert.strictEqual(s.value, 'Sapna'); assert.match(s.options[0].textContent, /^♀ /); assert.match(s.options[1].textContent, /^♂ /);
  G.arrange(s, {}, 'Gagan'); assert.strictEqual(s.value, 'Gagan', 'the person\'s own choice is kept');
  assert.doesNotMatch(s.options[0].textContent, /♀ ♀/, 'a mark is never added twice');
});

/* ---------------------------------------------------------------- gender of the narration */
const SAMPLE = fs.readFileSync(path.join(__dirname, 'fixtures', 'manasa.txt'), 'utf8');

test('the Manasa narration: after "Manasa is a good girl" every sentence that starts with the name says SHE, the possessive says HER', () => {
  const map = A.build([SAMPLE]);
  assert.deepStrictEqual(map, { Manasa: 'f' });
  const out = A.apply(SAMPLE, map);
  assert.match(out, /^\s*Manasa is a good girl\./, 'the introducing sentence is left exactly as it is');
  assert.match(out, /She respects her parents and teachers\./);
  assert.match(out, /She is well mannered\./);
  assert.match(out, /Her favorite food is Masala Dose\./);
  assert.doesNotMatch(out.replace(/^\s*Manasa is a good girl\./, ''), /Manasa/, 'no later sentence is left with a bare name');
});

test('a page that starts in the middle keeps the name once, with the gender: "Manasa, she respects ..."', () => {
  assert.strictEqual(A.apply('Manasa respects her parents. Manasa is well mannered.', { Manasa: 'f' }), 'Manasa, she respects her parents. She is well mannered.');
  assert.strictEqual(A.apply('Ravi plays cricket. Ravi loves his bat.', { Ravi: 'm' }), 'Ravi, he plays cricket. He loves his bat.');
});

test('names that are not learnt, and words that only look like names, are never changed', () => {
  const text = 'Today we learn about her. Then she went home. Anil plays. Anil is a boy. Maya sings.';
  const map = A.build([text]);
  assert.deepStrictEqual(map, { Anil: 'm' });
  assert.strictEqual(A.apply(text, map), 'Today we learn about her. Then she went home. Anil, he plays. Anil is a boy. Maya sings.');
  assert.strictEqual(A.apply('Maya sings.', {}), 'Maya sings.');
  assert.strictEqual(A.apply('Maya sings.', null), 'Maya sings.');
});

test('conflicting evidence is never guessed; spaces and line ends are kept', () => {
  assert.deepStrictEqual(A.build(['Kiran is a boy. Kiran is a girl. Kiran runs.']), {});
  const t = 'Asha is a girl.\n\nAsha sings.   Asha dances.\nAsha rests.';
  assert.strictEqual(A.apply(t, A.build([t])), 'Asha is a girl.\n\nShe sings.   She dances.\nShe rests.');
});
