'use strict';
// V5.4.3 - PAGE-AHEAD: the page on screen speaks at once (server translates it + the next pages in parallel); offline = Edge exactly as before.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const STATIC = path.join(__dirname, '..', 'src', 'main', 'resources', 'static');
const read = f => fs.readFileSync(path.join(STATIC, f), 'utf8');

function load(fetchImpl) {
  const w = { Date, setTimeout, clearTimeout, Promise, JSON, AbortController, fetch: fetchImpl };
  w.window = w;
  vm.createContext(w); vm.runInContext(read('js/v543-page-ahead.js'), w);
  return w.PDFVOICE_ahead;
}
const reply = j => Promise.resolve({ ok: true, json: () => Promise.resolve(j) });
const later = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));

test('V5.4.3 a ready page comes from the server and Edge is never started', async () => {
  const calls = [];
  const AH = load((url, init) => { calls.push([url, JSON.parse(init.body)]); return reply({ ok: true, translation: 'नमस्ते', engine: 'ahead-gtx' }); });
  assert.ok(AH.usable('translate', 'kn', 'hi'));
  const r = await AH.first(AH.page('ನಮಸ್ತೆ', 'kn', 'hi'), 2500);
  assert.strictEqual(r.text, 'नमस्ते'); assert.strictEqual(r.engine, 'ahead-gtx'); assert.ok(r.ok && !r.same);
  assert.strictEqual(calls[0][0], '/api/v1/page-ahead/page'); assert.strictEqual(calls[0][1].target, 'hi');
});

test('V5.4.3 OFFLINE: answers null at once and stops asking for a while (Edge path unchanged)', async () => {
  let n = 0;
  const AH = load(() => { n++; return reply({ ok: false, code: 'OFFLINE' }); });
  assert.strictEqual(await AH.first(AH.page('x', 'kn', 'hi'), 2500), null);
  assert.strictEqual(AH.usable('translate', 'kn', 'hi'), false, 'steps aside');
  assert.strictEqual(n, 1);
});

test('V5.4.3 only the Edge / Auto modes, never the same language or the original', () => {
  const AH = load(() => reply({}));
  assert.ok(AH.usable('auto', 'kn', 'fa'));
  assert.ok(!AH.usable('translate-ollama', 'kn', 'hi')); assert.ok(!AH.usable('orate', 'kn', 'hi')); assert.ok(!AH.usable('translate-azure', 'kn', 'hi'));
  assert.ok(!AH.usable('translate', 'kn', 'kn')); assert.ok(!AH.usable('translate', 'kn', 'orig'));
});

test('V5.4.3 slow online answer: Edge starts, the first GOOD answer wins and the loser is cancelled', async () => {
  const AH = load(() => reply({}));
  let cancelled = 0;
  const onlineWins = await AH.either(later(80, { ok: true, text: 'edge' }), later(20, { ok: true, text: 'online' }), () => cancelled++);
  assert.strictEqual(onlineWins.text, 'online'); assert.strictEqual(cancelled, 1);
  const edgeWins = await AH.either(later(10, { ok: true, text: 'edge' }), later(60, { ok: true, text: 'online' }), () => cancelled++);
  assert.strictEqual(edgeWins.text, 'edge');
  const onlineFailed = await AH.either(later(40, { ok: false, code: 'MODEL_DOWNLOADING' }), later(5, null), () => cancelled++);
  assert.strictEqual(onlineFailed.code, 'MODEL_DOWNLOADING', 'Edge message shown as before');
  const changed = await AH.either(later(5, { superseded: true, aborted: true }), later(200, { ok: true, text: 'late' }), () => cancelled++);
  assert.ok(changed.superseded, 'a language change is not held up');
});

test('V5.4.3 round 2: a hung Edge page is cut at its ceiling (frees the lane) and answers EDGE_SLOW; a fast one passes through', async () => {
  const AH = load(() => reply({}));
  let cut = 0;
  const hung = await AH.ceiling(new Promise(() => {}), 30, () => cut++);
  assert.strictEqual(hung.code, 'EDGE_SLOW'); assert.strictEqual(cut, 1);
  const fast = await AH.ceiling(later(5, { ok: true, text: 'hi' }), 200, () => cut++);
  assert.strictEqual(fast.text, 'hi'); assert.strictEqual(cut, 1);
  assert.ok(AH.edgeMode('translate') && AH.edgeMode('auto') && !AH.edgeMode('translate-ollama') && !AH.edgeMode('teach'));
  assert.match(read('js/app.js'), /return AH\.ceiling\(viaFlow\(box\), ceil, cut\);/);
});

test('V5.4.3 the window is sent once per page position', async () => {
  const sent = [];
  const AH = load((url, init) => { sent.push(url); return reply({ started: 2 }); });
  AH.warm(['a', 'b'], 'kn', 'hi', 'doc|4|hi'); AH.warm(['a', 'b'], 'kn', 'hi', 'doc|4|hi'); AH.warm(['c'], 'kn', 'hi', 'doc|5|hi'); AH.warm([], 'kn', 'hi', 'doc|6|hi');
  assert.deepStrictEqual(sent, ['/api/v1/page-ahead/warm', '/api/v1/page-ahead/warm']);
});

test('V5.4.3 app.js keeps the old flow line (commented) and loads page-ahead from index.html', () => {
  const app = read('js/app.js'), html = read('index.html');
  assert.match(app, /OLD \(still the path when Page-Ahead is not usable\)/);
  assert.match(app, /if \(i === st\.page\) aheadWindow\(code\);/);
  assert.match(html, /js\/v543-page-ahead\.js/);
});
