// V5.2.2 - language switch fix (cold model -> online engine at once) and the start-up pre-translation (js/v53-prewarm.js)
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const Quick = require(path.join(__dirname, '../src/main/resources/static/js/v52-quick.js'));

function lane(opts) {
  const calls = [];
  const q = Quick.create(Object.assign({
    status: () => Promise.resolve({ engines: [{ id: 'google', configured: true }] }),
    translate: (text, src, tgt) => { calls.push({ text, tgt, at: Date.now() }); return new Promise(r => setTimeout(() => r({ ok: true, text: tgt + ':' + text }), 20)); },
    nowMs: 3000, nextMs: 5000
  }, opts || {}));
  return { q, calls };
}
const slowEdge = () => new Promise(() => {});          // Edge still loading its model (never answers in this test)

test('V5.2.2 a COLD model (new language after a switch): the page being read goes to the online engine at once, not after 3 s', async () => {
  const { q, calls } = lane();
  const t0 = Date.now();
  const r = await q.race(slowEdge, { text: 'Page three', src: 'en', tgt: 'ta', lane: 'now', cold: true });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.text, 'ta:Page three');
  assert.ok(Date.now() - t0 < 1000, 'answered within a second, took ' + (Date.now() - t0) + ' ms');
  assert.strictEqual(calls.length, 1);
});

test('V5.2.2 a WARM model keeps the old timing: Edge answers first and the online engine is never asked', async () => {
  const { q, calls } = lane({ nowMs: 300 });
  const r = await q.race(() => Promise.resolve({ ok: true, text: 'edge', engine: 'edge-translator' }), { text: 'x', src: 'en', tgt: 'kn', lane: 'now', cold: false });
  assert.strictEqual(r.text, 'edge');
  await new Promise(res => setTimeout(res, 400));
  assert.strictEqual(calls.length, 0);
});

test('V5.2.2 a failed online answer is remembered for the hourglass card (it says why instead of counting minutes)', async () => {
  const q = Quick.create({ status: () => Promise.resolve({ engines: [{ id: 'google', configured: true }] }),
    translate: () => Promise.resolve({ ok: false, code: 'KEY_INVALID', message: 'Google refused the key' }) });
  const p = q.race(slowEdge, { text: 'x', src: 'en', tgt: 'ta', lane: 'now', cold: true });
  await new Promise(res => setTimeout(res, 100));
  const s = q.stats();
  assert.strictEqual(s.engine, 'google');
  assert.strictEqual(s.lastFail.code, 'KEY_INVALID');
  void p;
});

test('V5.2.2 no key on this PC: stats say so (probed, no engine) - the card explains GOOGLE_API_KEY', async () => {
  const q = Quick.create({ status: () => Promise.resolve({ engines: [{ id: 'google', configured: false }] }), translate: () => Promise.reject(new Error('never')) });
  await q.ready();
  const s = q.stats();
  assert.strictEqual(s.probed, true);
  assert.strictEqual(s.engine, null);
});

test('V5.2.2 pre-translated pages: ONE request per file + language, page found by its number, a missing server costs nothing', async () => {
  const requests = [];
  global.window = { setTimeout, clearTimeout, setInterval: () => 0, fetch: (url) => { requests.push(url); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ pages: { 1: { text: 'முன்னுரை', engine: 'darcl-google' } } }) }); } };
  delete require.cache[require.resolve('../src/main/resources/static/js/v53-prewarm.js')];
  global.document = undefined;
  // load as a browser script (window = this)
  const fs = require('fs'), vm = require('vm');
  const src = fs.readFileSync(path.join(__dirname, '../src/main/resources/static/js/v53-prewarm.js'), 'utf8');
  const ctx = { setTimeout, clearTimeout, setInterval: () => 0, fetch: global.window.fetch, document: null };
  ctx.window = ctx;
  vm.runInNewContext(src.replace(/\}\)\(typeof window !== 'undefined' \? window : this\);\s*$/, '})(window);'), ctx);
  const P = ctx.PDFVOICE_prewarm;
  assert.ok(P, 'PDFVOICE_prewarm is there');
  const a = await P.page('abc12345-10', 'ta', 1);
  const b = await P.page('abc12345-10', 'ta', 2);
  assert.strictEqual(a.text, 'முன்னுரை');
  assert.strictEqual(b, null);
  assert.strictEqual(requests.length, 1, 'one request for both pages');
  assert.strictEqual(await P.page('abc12345-10', 'orig', 1), null, 'no request for the original language');
  assert.strictEqual(requests.length, 1);
  delete global.window;
});
