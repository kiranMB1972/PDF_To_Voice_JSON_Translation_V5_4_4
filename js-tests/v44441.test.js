/* V4.4.4.4.1 - engine gate: an engine / language whose ID is not set is dimmed in its own list */
const test = require('node:test');
const assert = require('node:assert');
const G = require('../src/main/resources/static/js/engine-gate.js');

test('no keys, no Ollama, no hub: cloud + Ollama modes, Sarvam voice and Tulu/Sanskrit/Konkani are off; Arabic/Persian stay on with Edge', () => {
  const off = G.decide({ azure: false, sarvam: false, ollama: false, hub: false, edge: true, ocr: false, ocrLangs: [] });
  assert.deepStrictEqual(Object.keys(off.mode).sort(), ['orate', 'teach', 'translate-azure', 'translate-ollama', 'translate-sarvam']);
  assert.ok(off.tts.sarvam);
  assert.deepStrictEqual(Object.keys(off.lang).sort(), ['kok', 'sa', 'tcy']);
  assert.ok(off.ocr['*'], 'no Tesseract: every OCR language is off');
});
test('without Edge translator and without hub engines Arabic and Persian are off too', () => {
  const off = G.decide({ azure: false, sarvam: false, ollama: false, hub: false, edge: false, ocr: null, ocrLangs: [] });
  assert.ok(off.lang.ar && off.lang.fa);
});
test('everything set: nothing is dimmed; Tesseract languages that are not installed are dimmed one by one', () => {
  const off = G.decide({ azure: true, sarvam: true, ollama: true, hub: true, edge: true, ocr: true, ocrLangs: ['eng', 'kan'] });
  assert.deepStrictEqual(off.mode, {}); assert.deepStrictEqual(off.tts, {}); assert.deepStrictEqual(off.lang, {});
  assert.ok(!off.ocr.eng && !off.ocr.kan && off.ocr.tam && !off.ocr['*']);
});
test('an unknown status (server did not answer) never dims anything', () => {
  const off = G.decide({ azure: null, sarvam: null, ollama: null, hub: null, edge: true, ocr: null, ocrLangs: [] });
  assert.deepStrictEqual(off, { mode: {}, tts: {}, lang: {}, ocr: {} });
});
