const test = require('node:test');
const assert = require('node:assert');
const CV = require('../src/main/resources/static/js/cloud-voice.js');
const ES = require('../src/main/resources/static/js/speech.js');

function setup(opts = {}) {
  const log = { fetched: [], audios: [] };
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body); log.fetched.push(body.text);
    if (opts.delay) await new Promise(r => setTimeout(r, opts.delay(body.text)));
    if (opts.fail && opts.fail(body.text)) return { ok: false, status: 503, text: async () => JSON.stringify({ code: 'CLOUD_KEY_MISSING', error: 'no key', userGuidance: 'set it' }) };
    return { ok: true, status: 200, text: async () => JSON.stringify({ audio: Buffer.from(body.text).toString('base64'), mime: 'audio/wav' }) };
  };
  class FakeAudio { constructor(src) { this.src = src; log.audios.push(this); } play() { setTimeout(() => { this.onplay && this.onplay(); setTimeout(() => this.onended && this.onended(), 5); }, 2); return Promise.resolve(); } pause() { this.paused = true; } }
  return { log, cv: CV.create({ fetch: fetchFn, Audio: FakeAudio, EdgeSpeech: ES, ahead: opts.ahead, maxChunk: 40 }) };
}
const TEXT = 'First sentence is here. Second sentence follows. Third one now. Fourth and last sentence.';

test('plays every piece in order, reports each piece, then ends', async () => {
  const { cv, log } = setup(); const chunks = []; let ended = false;
  cv.speak(TEXT, { lang: 'kn', speaker: 'priya', onChunk: (i, n, t) => chunks.push([i, n, t]), onEnd: () => { ended = true; } });
  await new Promise(r => setTimeout(r, 300));
  assert.ok(ended); assert.strictEqual(chunks.length, log.audios.length);
  assert.deepStrictEqual(chunks.map(c => c[0]), chunks.map((_, i) => i));
  assert.strictEqual(chunks.map(c => c[2]).join(' ').replace(/\s+/g, ' '), TEXT);
});

test('the next pieces are synthesised WHILE the current one plays (no gap between pieces)', async () => {
  const { cv, log } = setup({ ahead: 2 });
  cv.speak(TEXT, { lang: 'kn' });
  await new Promise(r => setTimeout(r, 12));
  assert.ok(log.fetched.length >= 3, 'piece 0 plus two ahead were requested before the first piece ended: ' + log.fetched.length);
  cv.stop();
});

test('stop() silences at once and nothing more is played', async () => {
  const { cv, log } = setup({ delay: () => 20 });
  cv.speak(TEXT, { lang: 'kn' });
  await new Promise(r => setTimeout(r, 30));
  cv.stop(); const n = log.audios.length;
  await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(log.audios.length, n);
});

test('a failure before any sound says started=false (so the page can switch to the Edge voice); after sound, started=true', async () => {
  let a = setup({ fail: () => true }); let err;
  a.cv.speak(TEXT, { lang: 'kn', onError: e => { err = e; } }); await new Promise(r => setTimeout(r, 60));
  assert.strictEqual(err.started, false); assert.strictEqual(err.code, 'CLOUD_KEY_MISSING'); assert.strictEqual(err.hint, 'set it');
  let b = setup({ fail: t => !t.startsWith('First') }); let err2;
  b.cv.speak(TEXT, { lang: 'kn', onError: e => { err2 = e; } }); await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(err2.started, true);
});
