/* V5.3.3.1 - English accent choice (South Indian / Philippines female, never foreign) and English runs inside Indian-language pieces. */
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const ES = require(path.join(__dirname, '../src/main/resources/static/js/speech.js'));
const EA = require(path.join(__dirname, '../src/main/resources/static/js/v5331-english-accent.js'));

const V = (name, lang) => ({ name, lang });
const sapna = V('Microsoft Sapna Online (Natural) - Kannada (India)', 'kn-IN');
const neerja = V('Microsoft Neerja Online (Natural) - English (India)', 'en-IN');
const prabhat = V('Microsoft Prabhat Online (Natural) - English (India)', 'en-IN');
const rosa = V('Microsoft Rosa Online (Natural) - English (Philippines)', 'en-PH');
const james = V('Microsoft James Online (Natural) - English (Philippines)', 'en-PH');
const blessica = V('Microsoft Blessica Online (Natural) - Filipino (Philippines)', 'fil-PH');
const aria = V('Microsoft Aria Online (Natural) - English (United States)', 'en-US');

function fakeSynth() {
  const spoken = [];
  return { spoken, synth: { speak(u) { spoken.push({ text: u.text, voice: u.voice && u.voice.name, rate: u.rate, pitch: u.pitch }); setTimeout(() => { u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 1); }, 1); },
    cancel() {}, getVoices() { return []; }, pause() {}, resume() {} } };
}
function Utter(t) { this.text = t; }

test('a Kannada piece is cut into Kannada and English runs (digits and brackets stay with their run)', () => {
  const r = ES.scriptRuns('ಡಾ. ರಾಮಚಂದ್ರ (Mysore University) 2026, ಕನ್ನಡ TB-1 ಮತ್ತು');
  assert.deepStrictEqual(r.map((x) => x.latin), [false, true, false, true, false]);
  assert.strictEqual(r[1].text, '(Mysore University) 2026,');
  assert.deepStrictEqual(ES.scriptRuns('only English here').map((x) => x.latin), [true]);
  assert.deepStrictEqual(ES.scriptRuns('ಕನ್ನಡ ಮಾತ್ರ 9').map((x) => x.latin), [false]);
});

test('English words inside a Kannada page are read by the chosen English voice, the Kannada by the page voice', async () => {
  const f = fakeSynth();
  const sp = ES.create({ synth: f.synth, Utterance: Utter, cancelGapMs: 0 });
  await new Promise((done) => sp.speak('ನಮಸ್ಕಾರ Good morning ಮಕ್ಕಳೇ.', { voice: sapna, englishVoice: neerja, onEnd: done }));
  assert.deepStrictEqual(f.spoken.map((s) => s.voice), [sapna.name, neerja.name, sapna.name]);
  assert.deepStrictEqual(f.spoken.map((s) => s.text), ['ನಮಸ್ಕಾರ', 'Good morning', 'ಮಕ್ಕಳೇ.']);
});

test('without an English voice nothing changes (one utterance per piece, as before)', async () => {
  const f = fakeSynth();
  const sp = ES.create({ synth: f.synth, Utterance: Utter, cancelGapMs: 0 });
  await new Promise((done) => sp.speak('ನಮಸ್ಕಾರ Good morning ಮಕ್ಕಳೇ.', { voice: sapna, onEnd: done }));
  assert.strictEqual(f.spoken.length, 1);
});

test('South Indian choice: an Indian English voice of the same gender - never a foreign one', () => {
  EA.setMode('south');
  assert.strictEqual(EA._indianEnglish(false, [aria, neerja, prabhat]), neerja);
  assert.strictEqual(EA._indianEnglish(true, [aria, neerja, prabhat]), prabhat);
  assert.strictEqual(EA._indianEnglish(false, [aria]), null, 'no Indian English voice: no English voice at all, never Aria');
});

test('Philippines choice: Rosa (female) first, Blessica next, James and foreign voices never', () => {
  assert.strictEqual(EA._philippine([aria, james, rosa, blessica]), rosa);
  assert.strictEqual(EA._philippine([aria, james, blessica]), blessica);
  assert.strictEqual(EA._philippine([aria, james]), null);
  assert.deepStrictEqual(EA.PH_PROFILE, { rate: 0.88, pitch: 1.03, gap: 260 }, 'her own pace - near Sobhana (0.86 / 1.00 / 280) but not the same');
});

test('Philippine narrator reads a whole English page in her own voice and profile; offline she hands over to the Indian English voice', async () => {
  const f = fakeSynth();
  const sp = ES.create({ synth: f.synth, Utterance: Utter, cancelGapMs: 0 });
  await new Promise((done) => sp.speak('Once upon a time.', { voice: sapna, englishVoice: rosa, englishAll: true, englishRate: 0.88, englishPitch: 1.03, onEnd: done }));
  assert.strictEqual(f.spoken[0].voice, rosa.name);
  assert.strictEqual(f.spoken[0].rate, 0.88); assert.strictEqual(f.spoken[0].pitch, 1.03);
  // Rosa fails (no internet): the fallback voice reads the same words, nothing is skipped
  const g = { spoken: [] };
  const synth = { speak(u) { g.spoken.push(u.voice.name); setTimeout(() => { if (u.voice === rosa) { u.onerror({ error: 'network' }); } else { u.onstart(); setTimeout(() => u.onend(), 1); } }, 1); }, cancel() {} };
  const sp2 = ES.create({ synth, Utterance: Utter, cancelGapMs: 0 });
  await new Promise((done) => sp2.speak('ಕಥೆ Once upon a time.', { voice: sapna, englishVoice: rosa, englishFallback: neerja, onEnd: done }));
  assert.deepStrictEqual(g.spoken, [sapna.name, rosa.name, neerja.name]);
});

test('no Indian English voice on the PC: short / broken English is spelled in the page script, never the voice\'s US English', () => {
  const kn = EA._letterNames(sapna);
  assert.strictEqual(ES.spellShortLatin('ಭಾಗ TB-1 ED', kn), 'ಭಾಗ ಟಿ ಬಿ-1 ಇ ಡಿ');
  assert.strictEqual(ES.spellShortLatin('ಕನ್ನಡ morning', kn), 'ಕನ್ನಡ morning', 'a real word is not spelled');
});

test('the English voice fails and there is no fallback: the run is spelled by the page voice, the reading goes on', async () => {
  const g = [];
  const synth = { speak(u) { g.push([u.voice && u.voice.name, u.text]); setTimeout(() => { if (u.voice === rosa) u.onerror({ error: 'network' }); else { u.onstart(); setTimeout(() => u.onend(), 1); } }, 1); }, cancel() {} };
  const sp = ES.create({ synth, Utterance: Utter, cancelGapMs: 0 });
  await new Promise((done) => sp.speak('ಭಾಗ TB-Robot ಒಂದು', { voice: sapna, englishVoice: rosa, letterNames: EA._letterNames(sapna), onEnd: done }));
  assert.deepStrictEqual(g.map((x) => x[1]), ['ಭಾಗ', 'TB-Robot', 'ಟಿ ಬಿ-Robot', 'ಒಂದು']);
  assert.strictEqual(g[2][0], sapna.name);
});

test('V5.3.3.2: a short English piece does not switch voices (no start-up pause) - the page voice spells it', async () => {
  const f = fakeSynth();
  const sp = ES.create({ synth: f.synth, Utterance: Utter, cancelGapMs: 0 });
  await new Promise((done) => sp.speak('ಭಾಗ TB ಒಂದು Good morning ಮಕ್ಕಳೇ', { voice: sapna, englishVoice: neerja, letterNames: EA._letterNames(sapna), onEnd: done }));
  assert.deepStrictEqual(f.spoken.map((s) => s.voice), [sapna.name, neerja.name, sapna.name]);
  assert.strictEqual(f.spoken[0].text, 'ಭಾಗ ಟಿ ಬಿ ಒಂದು');
  const g = fakeSynth();
  const sp2 = ES.create({ synth: g.synth, Utterance: Utter, cancelGapMs: 0 });
  await new Promise((done) => sp2.speak('ಭಾಗ TB ಒಂದು', { voice: sapna, englishVoice: neerja, letterNames: EA._letterNames(sapna), onEnd: done }));
  assert.strictEqual(g.spoken.length, 1, 'one utterance, one voice');
});

test('V5.3.3.2: the speed bar multiplies every voice speed (default 1.10x, 0.85x - 1.35x)', () => {
  const SPD = require(path.join(__dirname, '../src/main/resources/static/js/v5332-speed.js'));
  assert.strictEqual(SPD.DEF, 1.1); SPD.set(5); assert.strictEqual(SPD.get(), 1.35); SPD.set(0); assert.strictEqual(SPD.get(), 0.85); SPD.set(1.1);
});
