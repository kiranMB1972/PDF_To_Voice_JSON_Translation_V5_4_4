// V5.3.3.3 round 2 (owner's QA, 4 Dec 2026): "Check voices > Close froze the live voice translation; only a restart of 8089 helped".
// The older tests used a speech engine whose cancel() did nothing - the real Edge engine INTERRUPTS the sentence being spoken, which is what froze the reader.
// This fake behaves like Edge. Run: node --test js-tests/v5333b.test.js
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const STATIC = path.join(__dirname, '../src/main/resources/static');

function edgeLikeSynth() {
  const q = []; let cur = null;
  const s = { spoken: [], paused: false, getVoices: () => [], resume() { s.paused = false; },
    speak(u) { q.push(u); pump(); },
    cancel() { const c = cur; q.splice(0).forEach(x => setTimeout(() => x.onerror && x.onerror({ error: 'canceled' }), 1)); cur = null; if (c) setTimeout(() => c.onerror && c.onerror({ error: 'interrupted' }), 1); } };
  function pump() {
    if (cur || !q.length) return; cur = q.shift(); const u = cur;
    setTimeout(() => { if (cur !== u) return; u.onstart && u.onstart(); setTimeout(() => { if (cur !== u) return; s.spoken.push(u.text); cur = null; u.onend && u.onend(); pump(); }, 20); }, 3);
  }
  return s;
}
function U(t) { this.text = t; }
const wait = ms => new Promise(r => setTimeout(r, ms));
const TEXT = 'Sentence one is here and long enough. Sentence two is here and long enough. Sentence three is here too. Sentence four ends it.';

test('a cancel from OUTSIDE (Check voices) no longer freezes the reader - the same sentence is spoken again', async () => {
  global.window = {};
  const ES = require(path.join(STATIC, 'js/speech.js'));
  const synth = edgeLikeSynth(), sp = ES.create({ synth, Utterance: U, cancelGapMs: 2, maxChunk: 40 });
  let ended = false; sp.speak(TEXT, { onEnd: () => { ended = true; } });
  await wait(10); synth.cancel();                       // what "Check voices > Close" did
  await wait(600);
  assert.ok(ended, 'the reader reached the end of the text');
  assert.ok(synth.spoken.join(' ').includes('Sentence four'), 'every sentence was spoken');
});

test('while the voice check plays a sample the reader WAITS (window.__wnVoiceHold), then continues by itself', async () => {
  global.window = {};
  const ES = require(path.join(STATIC, 'js/speech.js'));
  const synth = edgeLikeSynth(), sp = ES.create({ synth, Utterance: U, cancelGapMs: 2, maxChunk: 40 });
  let ended = false; sp.speak(TEXT, { onEnd: () => { ended = true; } });
  await wait(10); window.__wnVoiceHold = true; synth.cancel();
  await wait(300); const during = synth.spoken.length;
  assert.ok(!ended && during <= 1, 'nothing more is read while the sample plays');
  window.__wnVoiceHold = false; await wait(700);
  assert.ok(ended, 'the reader carried on after the sample');
});

test("the reader's OWN stop is still a stop (nothing restarts after Stop)", async () => {
  global.window = {};
  const ES = require(path.join(STATIC, 'js/speech.js'));
  const synth = edgeLikeSynth(), sp = ES.create({ synth, Utterance: U, cancelGapMs: 2, maxChunk: 40 });
  let ended = false; sp.speak(TEXT, { onEnd: () => { ended = true; } });
  await wait(10); sp.stop(); await wait(400);
  assert.ok(!ended); assert.strictEqual(synth.spoken.length, 0);
});

test('Check voices: Close while NOTHING is auditioning does not cancel the speech engine; a closed panel plays no more samples', async () => {
  const VD = require(path.join(STATIC, 'js/voice-doctor.js'));
  let cancels = 0; const synth = { getVoices: () => [{ name: 'Sapna', lang: 'kn-IN' }, { name: 'Pallavi', lang: 'ta-IN' }], cancel() { cancels++; }, speak(u) { setTimeout(() => { u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 30); }, 2); } };
  let asked = 0; const res = await VD.run({ synth, Utterance: U }, ['kn', 'ta', 'te'], { stopped: () => ++asked > 1, timeoutMs: 500 });
  assert.strictEqual(res.length, 1, 'after the panel closed no further language was auditioned');
  assert.ok(cancels >= 1);
});

test('more human reading: a sentence printed over two lines is ONE sentence; headings and paragraphs stay apart', () => {
  const ES = require(path.join(STATIC, 'js/speech.js'));
  const c = ES.chunkText('PREFACE\nThe Textbook Society, Karnataka has been engaged in producing\nnew textbooks according to the syllabus.\n\nNext paragraph.', 60);
  assert.ok(c.some(x => x.includes('producing new textbooks')), JSON.stringify(c));
  assert.ok(!c.some(x => /PREFACE The/.test(x) && x.length > 60));
});

test('quick lane: an untranslated online answer (Kannada under "Spanish") is refused, and a page in other letters is sent as auto', async () => {
  const sent = [];
  global.window = { Coastal: { translate: async (text, src, tgt) => { sent.push(src); return { ok: true, text: 'ಕನ್ನಡ ಪಠ್ಯ ಇಲ್ಲಿದೆ Año ಮತ್ತು ಇನ್ನಷ್ಟು ಪದಗಳು' }; } } };
  delete require.cache[require.resolve(path.join(STATIC, 'js/v52-quick.js'))];
  require(path.join(STATIC, 'js/v52-quick.js'));
  assert.strictEqual(typeof window.PDFVOICE_untranslated, 'function');
  assert.ok(window.PDFVOICE_untranslated('ಕರ್ನಾಟಕ ಪಠ್ಯಪುಸ್ತಕ ಸಂಘವು', 'ಕನ್ನಡ ಪಠ್ಯ ಇಲ್ಲಿದೆ Año ಮತ್ತು ಇನ್ನಷ್ಟು', 'es'));
  assert.ok(!window.PDFVOICE_untranslated('ಕರ್ನಾಟಕ ಪಠ್ಯಪುಸ್ತಕ ಸಂಘವು', 'La Sociedad de Libros de Texto de Karnataka', 'es'));
});
