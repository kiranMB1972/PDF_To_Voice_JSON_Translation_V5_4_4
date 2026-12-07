const test = require('node:test');
const assert = require('node:assert');
const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
const TC = require('../src/main/resources/static/js/trans-cache.js');

let n = 0;
const fresh = (extra = {}) => { const idb = new (require('fake-indexeddb').IDBFactory)(); return TC.create(Object.assign({ indexedDB: idb, flushMs: 5 }, extra)); };
const wait = ms => new Promise(r => setTimeout(r, ms));

test('without IndexedDB it quietly does nothing', async () => {
  const c = TC.create({ indexedDB: null });
  assert.strictEqual(c.available, false);
  c.put('a', { text: 'x' }); assert.strictEqual(await c.get('a'), null); await c.flush(); assert.strictEqual(await c.prune(10), 0);
});

test('a page written is found again - at once from the write-behind buffer, and after the flush from the database', async () => {
  const c = fresh();
  assert.strictEqual(await c.get('doc|3|kn|standard|translate'), null);
  c.put('doc|3|kn|standard|translate', { text: 'ಅನುವಾದ', engine: 'edge-translator' });
  assert.strictEqual((await c.get('doc|3|kn|standard|translate')).text, 'ಅನುವಾದ');
  await wait(40);
  const v = await c.get('doc|3|kn|standard|translate');
  assert.strictEqual(v.text, 'ಅನುವಾದ'); assert.strictEqual(v.engine, 'edge-translator');
  assert.ok(c.stats().writes >= 1 && c.stats().hits >= 2 && c.stats().misses >= 1);
});

test('it survives a "reload": a new cache object on the same database still has the pages', async () => {
  const idb = new (require('fake-indexeddb').IDBFactory)();
  const a = TC.create({ indexedDB: idb, flushMs: 1 });
  a.put('k1', { text: 'one' }); await a.flush();
  const b = TC.create({ indexedDB: idb });
  assert.strictEqual((await b.get('k1')).text, 'one');
});

test('many puts are written in ONE batch, not one transaction each', async () => {
  const c = fresh({ flushMs: 20 });
  for (let i = 0; i < 25; i++) c.put('p' + i, { text: 't' + i });
  await wait(80);
  assert.strictEqual(c.stats().writes, 25);
  assert.strictEqual((await c.get('p24')).text, 't24');
});

test('prune keeps the newest entries and removes the oldest', async () => {
  const c = fresh({ flushMs: 1 });
  for (let i = 0; i < 10; i++) { c.put('e' + i, { text: String(i) }); await c.flush(); await wait(2); }
  assert.strictEqual(await c.prune(4), 6);
  assert.strictEqual(await c.get('e0'), null); assert.strictEqual((await c.get('e9')).text, '9');
  await c.clear(); assert.strictEqual(await c.get('e9'), null);
});

test('the fingerprint of a file is stable and differs for different content', async () => {
  const mk = (txt, name = 'a.pdf') => ({ name, size: txt.length, lastModified: 1, slice: () => ({ arrayBuffer: async () => new TextEncoder().encode(txt).buffer }) });
  const a1 = await TC.fingerprint(mk('hello world')), a2 = await TC.fingerprint(mk('hello world')), b = await TC.fingerprint(mk('hello there'));
  assert.strictEqual(a1, a2); assert.notStrictEqual(a1, b); assert.match(a1, /^[0-9a-f]{24}-11$/);
});
