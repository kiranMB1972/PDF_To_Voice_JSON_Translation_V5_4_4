/* V4.4 - cloud voice -> Edge voice: denial detection, circuit breaker, exact resume. */
const test = require('node:test');
const assert = require('node:assert');
const VR = require('../src/main/resources/static/js/voice-router.js');
const CV = require('../src/main/resources/static/js/cloud-voice.js');
const ES = require('../src/main/resources/static/js/speech.js');

function clock(start = 1000) { const c = { t: start, now: () => c.t }; return c; }

/* ------------------------------------------------------------------ VoiceRouter */
test('a refusal (no key, wrong key, rate limit, timeout, paused) switches to Edge at once', () => {
  for (const code of VR.DENIAL) {
    const r = VR.create();
    assert.strictEqual(r.failure(code), true, code);
    assert.strictEqual(r.snapshot().provider, 'EDGE');
    assert.strictEqual(r.allowCloud(), false);
    assert.strictEqual(r.peek(), false);
  }
});

test('ordinary failures switch only after the threshold; a success in between resets the count', () => {
  const r = VR.create({ threshold: 2 });
  assert.strictEqual(r.failure('CLOUD_ENGINE_ERROR'), false);
  r.success();
  assert.strictEqual(r.failure('CLOUD_ENGINE_ERROR'), false);
  assert.strictEqual(r.failure('NETWORK'), true);
});

test('problems that are not the cloud\'s fault never switch (sound blocked, language without a cloud voice, bad request)', () => {
  const r = VR.create({ threshold: 1 });
  for (const code of VR.IGNORED) assert.strictEqual(r.failure(code), false, code);
  assert.strictEqual(r.snapshot().provider, 'CLOUD');
});

test('after the cool-down exactly ONE probe may try the cloud; success returns to the cloud, failure pauses again', () => {
  const c = clock(), r = VR.create({ now: c.now, cooldownMs: 1000 });
  r.failure('CLOUD_RATE_LIMIT');
  c.t += 999; assert.strictEqual(r.allowCloud(), false);
  c.t += 1;   assert.strictEqual(r.allowCloud(), true, 'probe');
  assert.strictEqual(r.allowCloud(), false, 'only one probe at a time');
  assert.strictEqual(r.peek(), false);
  r.failure('CLOUD_ENGINE_ERROR');                                   // a failed probe pauses again at once
  assert.strictEqual(r.snapshot().provider, 'EDGE');
  c.t += 1000; assert.strictEqual(r.allowCloud(), true);
  r.success();
  assert.strictEqual(r.snapshot().provider, 'CLOUD');
  assert.strictEqual(r.allowCloud(), true);
});

test('a probe that never reports back (child pressed Stop) frees itself, so the cloud is never locked out for ever', () => {
  const c = clock(), r = VR.create({ now: c.now, cooldownMs: 10, probeTimeoutMs: 500 });
  r.failure('CLOUD_TIMEOUT'); c.t += 10;
  assert.strictEqual(r.allowCloud(), true);
  assert.strictEqual(r.allowCloud(), false);
  c.t += 500;
  assert.strictEqual(r.peek(), true);
  assert.strictEqual(r.allowCloud(), true);
});

test('every change of provider increases the epoch and tells the listeners once', () => {
  const r = VR.create(), seen = [];
  r.onChange(s => seen.push(s.provider + s.epoch));
  r.failure('CLOUD_KEY_MISSING'); r.failure('CLOUD_KEY_MISSING');      // already EDGE: no second event
  r.reset();
  assert.deepStrictEqual(seen, ['EDGE1', 'CLOUD2']);
});

test('server breaker: newer epochs are applied, stale or repeated ones are ignored (no race can undo a newer decision)', () => {
  const c = clock(), r = VR.create({ now: c.now });
  assert.strictEqual(r.applyServer({ provider: 'EDGE', epoch: 5, reason: 'CLOUD_RATE_LIMIT', retryInSeconds: 60 }), true);
  assert.strictEqual(r.snapshot().provider, 'EDGE');
  assert.strictEqual(r.applyServer({ provider: 'CLOUD', epoch: 4 }), false, 'stale');
  assert.strictEqual(r.applyServer({ provider: 'CLOUD', epoch: 5 }), false, 'repeated');
  assert.strictEqual(r.snapshot().provider, 'EDGE');
  assert.ok(r.snapshot().retryInMs > 59000);
  assert.strictEqual(r.applyServer(null), false);
});

test('listener errors never break the switch', () => {
  const r = VR.create();
  r.onChange(() => { throw new Error('boom'); });
  assert.strictEqual(r.failure('CLOUD_KEY_INVALID'), true);
  assert.strictEqual(r.snapshot().provider, 'EDGE');
});

/* ------------------------------------------------------------------ CloudVoice: resume + timeout + abort */
const TEXT = 'First sentence is here. Second sentence follows. Third one now. Fourth and last sentence.';
function cloud(opts = {}) {
  const log = { fetched: [], aborted: 0 };
  const fetchFn = (url, init) => new Promise((resolve, reject) => {
    const body = JSON.parse(init.body); log.fetched.push(body.text);
    if (init.signal) init.signal.addEventListener('abort', () => { log.aborted++; const e = new Error('aborted'); e.name = 'AbortError'; reject(e); });
    const ms = opts.delay ? opts.delay(body.text) : 1;
    setTimeout(() => {
      if (opts.fail && opts.fail(body.text)) resolve({ ok: false, status: 429, text: async () => JSON.stringify({ code: 'CLOUD_RATE_LIMIT', error: 'busy', retryInSeconds: 90 }) });
      else resolve({ ok: true, status: 200, text: async () => JSON.stringify({ audio: Buffer.from(body.text).toString('base64'), mime: opts.mime || 'audio/wav' }) });
    }, ms);
  });
  class FakeAudio { constructor(src) { this.src = src; } play() { setTimeout(() => { this.onplay && this.onplay(); setTimeout(() => this.onended && this.onended(), 5); }, 2); return Promise.resolve(); } pause() {} }
  return { log, cv: CV.create({ fetch: fetchFn, Audio: FakeAudio, EdgeSpeech: ES, maxChunk: 40, timeoutMs: opts.timeoutMs, AbortController, ahead: opts.ahead }) };
}

test('startChunk: the cloud voice starts at the given piece and reports the real piece numbers', async () => {
  const { cv } = cloud(); const got = [];
  cv.speak(TEXT, { lang: 'kn', startChunk: 2, onChunk: i => got.push(i) });
  await new Promise(r => setTimeout(r, 200));
  const n = ES.chunkText(TEXT, 40).length;
  assert.deepStrictEqual(got, Array.from({ length: n - 2 }, (_, k) => k + 2));
});

test('a refusal in the middle reports WHICH piece could not be played, the HTTP status and the server\'s pause', async () => {
  const { cv } = cloud({ fail: t => t.includes('Third') }); let err;
  cv.speak(TEXT, { lang: 'kn', onError: e => { err = e; } });
  await new Promise(r => setTimeout(r, 250));
  const pieces = ES.chunkText(TEXT, 40);
  assert.strictEqual(err.started, true);
  assert.strictEqual(err.chunk, 1); assert.ok(pieces[err.chunk].includes('Third'));
  assert.strictEqual(err.status, 429); assert.strictEqual(err.code, 'CLOUD_RATE_LIMIT'); assert.strictEqual(err.retryInMs, 90000);
});

test('a slow cloud is a refusal: CLOUD_TIMEOUT after timeoutMs, the request is aborted', async () => {
  const { cv, log } = cloud({ delay: () => 500, timeoutMs: 40, ahead: 0 }); let err;
  cv.speak(TEXT, { lang: 'kn', onError: e => { err = e; } });
  await new Promise(r => setTimeout(r, 150));
  assert.ok(err); assert.strictEqual(err.code, 'CLOUD_TIMEOUT'); assert.strictEqual(err.started, false); assert.strictEqual(err.chunk, 0);
  assert.ok(log.aborted >= 1);
});

test('stop() aborts the requests still running, so late audio of an old run can never play', async () => {
  const { cv, log } = cloud({ delay: () => 200, timeoutMs: 0 });
  cv.speak(TEXT, { lang: 'kn' });
  await new Promise(r => setTimeout(r, 20));
  cv.stop();
  assert.ok(log.aborted >= 1, 'in-flight requests aborted: ' + log.aborted);
});

test('an answer that is not audio is a refusal (CLOUD_EMPTY_AUDIO), never played', async () => {
  const { cv } = cloud({ mime: 'text/html' }); let err;
  cv.speak(TEXT, { lang: 'kn', onError: e => { err = e; } });
  await new Promise(r => setTimeout(r, 100));
  assert.strictEqual(err.code, 'CLOUD_EMPTY_AUDIO');
});

/* ------------------------------------------------------------------ EdgeSpeech: startChunk */
test('Edge voice startChunk: speaks from that piece with the whole text\'s piece numbers (highlight stays in step)', async () => {
  const spoken = [];
  const synth = { getVoices: () => [{ name: 'Microsoft Sapna Online (Natural) - Kannada (India)', lang: 'kn-IN' }], cancel() {},
    speak(u) { spoken.push(u.text); setTimeout(() => { u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 2); }, 1); } };
  const sp = ES.create({ synth, Utterance: class { constructor(t) { this.text = t; } }, cancelGapMs: 0, maxChunk: 40 });
  const idx = []; let done = false;
  sp.speak(TEXT, { startChunk: 1, onChunk: i => idx.push(i), onEnd: () => { done = true; } });
  await new Promise(r => setTimeout(r, 120));
  const pieces = ES.chunkText(TEXT, 40);
  assert.ok(done);
  assert.deepStrictEqual(spoken, pieces.slice(1));
  assert.deepStrictEqual(idx, pieces.slice(1).map((_, k) => k + 1));
});
