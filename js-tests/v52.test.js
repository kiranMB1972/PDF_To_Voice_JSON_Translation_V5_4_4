// V5.2 - QUICK LANE (js/v52-quick.js): Edge first, an online engine with a key joins late, nothing happens without a key.
const test = require('node:test');
const assert = require('node:assert');
const QL = require('../src/main/resources/static/js/v52-quick.js');

function fakeClock() {
  let t = 1000, id = 0; const timers = [];
  return {
    now: () => t,
    setTimeout: (f, ms) => { const o = { id: ++id, at: t + ms, f }; timers.push(o); return o.id; },
    clearTimeout: (i) => { const k = timers.findIndex(x => x.id === i); if (k >= 0) timers.splice(k, 1); },
    advance: async (ms) => { const end = t + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const n = timers[0]; if (!n || n.at > end) break; timers.shift(); t = n.at; n.f(); await Promise.resolve(); await Promise.resolve(); } t = end; await Promise.resolve(); await Promise.resolve(); }
  };
}
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const withKey = { engines: [{ id: 'ollama', configured: true }, { id: 'google', configured: true }, { id: 'azure', configured: false }] };
const noKey = { engines: [{ id: 'google', configured: false }, { id: 'azure', configured: false }, { id: 'sarvam', configured: false }] };
const ctx = (o) => Object.assign({ text: 'Hello world', src: 'en', tgt: 'kn', lane: 'now', signal: new AbortController().signal }, o || {});

test('V5.2: without a key nothing leaves the PC - the result is exactly Edge\'s', async () => {
  const c = fakeClock(); let calls = 0;
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => noKey, translate: async () => { calls++; return { ok: true, text: 'X' }; } });
  let edgeResolve; const p = q.race(() => new Promise(r => { edgeResolve = r; }), ctx());
  await c.advance(60000); assert.strictEqual(calls, 0, 'no online call at all');
  edgeResolve({ ok: true, text: 'edge', engine: 'edge-translator' });
  assert.strictEqual((await p).text, 'edge');
});

test('V5.2: Edge answers within the wait - the online engine is never called', async () => {
  const c = fakeClock(); let calls = 0;
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => withKey, translate: async () => { calls++; return { ok: true, text: 'online' }; } });
  let edgeResolve; const p = q.race(() => new Promise(r => { edgeResolve = r; }), ctx());
  await c.advance(1500); edgeResolve({ ok: true, text: 'edge', engine: 'edge-translator' });
  const r = await p; assert.strictEqual(r.text, 'edge'); await c.advance(10000); assert.strictEqual(calls, 0);
});

test('V5.2: Edge is still loading its model after 3 s (page being read) - the online engine answers, Edge is cancelled for that page', async () => {
  const c = fakeClock(); let used = null, edgeSignal = null;
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => withKey, translate: async (t, s, g, eng) => { used = eng; return { ok: true, text: 'ಹಲೋ' }; } });
  const p = q.race((sig) => { edgeSignal = sig; return new Promise(r => sig.addEventListener('abort', () => r({ ok: false, aborted: true }))); }, ctx());
  await c.advance(2900); assert.strictEqual(used, null, 'not before 3 s');
  await c.advance(200);
  const r = await p;
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'ಹಲೋ'); assert.strictEqual(r.engine, 'quick-google'); assert.strictEqual(r.quick, true);
  assert.strictEqual(used, 'google', 'Google first');
  assert.strictEqual(edgeSignal.aborted, true, 'Edge stops for this page');
  assert.strictEqual(q.isSlow(), true, 'Edge is known to be slow now');
});

test('V5.2: once Edge is known to be slow the next page uses the online engine at once; a "next" page waits 5 s otherwise', async () => {
  const c = fakeClock(); let n = 0;
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => withKey, translate: async () => { n++; return { ok: true, text: 'T' + n }; } });
  const hang = (sig) => new Promise(r => sig.addEventListener('abort', () => r({ ok: false, aborted: true })));
  const p1 = q.race(hang, ctx({ lane: 'next' })); await c.advance(4900); assert.strictEqual(n, 0); await c.advance(200); assert.strictEqual((await p1).text, 'T1');
  const p2 = q.race(hang, ctx({ lane: 'next' })); await c.advance(50);
  assert.strictEqual((await p2).text, 'T2', 'no 5 s wait the second time');
});

test('V5.2: Edge fails (old Edge without the Translator API) - the online engine takes the page at once', async () => {
  const c = fakeClock();
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => withKey, translate: async () => ({ ok: true, text: 'online' }) });
  const r = await q.race(async () => ({ ok: false, code: 'EDGE_TRANSLATOR_MISSING', message: 'no api' }), ctx());
  assert.strictEqual(r.ok, true); assert.strictEqual(r.engine, 'quick-google');
});

test('V5.2: Edge fails and there is no key - Edge\'s own error is returned unchanged', async () => {
  const c = fakeClock();
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => noKey, translate: async () => ({ ok: true, text: 'x' }) });
  const r = await q.race(async () => ({ ok: false, code: 'EDGE_TRANSLATOR_MISSING', message: 'no api' }), ctx());
  assert.strictEqual(r.ok, false); assert.strictEqual(r.code, 'EDGE_TRANSLATOR_MISSING');
});

test('V5.2: both fail - Edge\'s message wins (it is the useful one)', async () => {
  const c = fakeClock();
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => withKey, translate: async () => ({ ok: false, code: 'CLOUD_RATE_LIMIT', message: 'busy' }) });
  const r = await q.race(async () => ({ ok: false, code: 'EDGE_MODEL_STALLED', message: 'still loading' }), ctx());
  assert.strictEqual(r.code, 'EDGE_MODEL_STALLED');
});

test('V5.2: a language change (abort) cancels both and returns the abort', async () => {
  const c = fakeClock(); const ac = new AbortController(); let quickAborted = false;
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => withKey,
    translate: (t, s, g, e, sig) => new Promise(r => sig.addEventListener('abort', () => { quickAborted = true; r({ ok: false, aborted: true }); })) });
  const p = q.race((sig) => new Promise(r => sig.addEventListener('abort', () => r({ ok: false, aborted: true }))), ctx({ signal: ac.signal }));
  await c.advance(3100); await flush(); ac.abort(); const r = await p;
  assert.strictEqual(r.aborted, true); assert.strictEqual(quickAborted, true);
});

test('V5.2: the per-session character budget stops the online lane (Edge alone after that)', async () => {
  const c = fakeClock(); let calls = 0;
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, maxChars: 15, status: async () => withKey, translate: async () => { calls++; return { ok: true, text: 'T' }; } });
  const hang = (sig) => new Promise(r => sig.addEventListener('abort', () => r({ ok: false, aborted: true })));
  const p1 = q.race(hang, ctx()); await c.advance(3100); await p1; assert.strictEqual(calls, 1);
  const p2 = q.race((sig) => new Promise(r => setImmediate(() => r({ ok: true, text: 'edge' }))), ctx());
  assert.strictEqual((await p2).text, 'edge'); assert.strictEqual(calls, 1, 'over budget: not called');
});

test('V5.2: the key is looked up again after 5 minutes when there was none', async () => {
  const c = fakeClock(); let asked = 0, status = noKey;
  const q = QL.create({ now: c.now, setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, status: async () => { asked++; return status; }, translate: async () => ({ ok: true, text: 'x' }) });
  assert.strictEqual(await q.ready(), null); await q.ready(); assert.strictEqual(asked, 1);
  status = withKey; await c.advance(301000); assert.strictEqual(await q.ready(), 'google'); assert.strictEqual(asked, 2);
});
