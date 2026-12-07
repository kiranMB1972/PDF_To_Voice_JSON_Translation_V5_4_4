// V5.0.3 - the "Load time 7:59" loop: a model that is LOADING (no progress events) must never be aborted and loaded again from zero.
const test = require('node:test');
const assert = require('node:assert');
const ET = require('../src/main/resources/static/js/edge-translate.js');

test('V5.0.3: a model already on disk that loads slower than the stall time is NOT given up', async () => {
  let creates = 0;
  global.Translator = { availability: async () => 'available',
    create: async () => { creates++; await new Promise(r => setTimeout(r, 400)); return { translate: async t => '[kn] ' + t }; } };
  ET._reset(); ET._stall(120);
  try {
    assert.strictEqual(await ET.translate('Hello.', 'en', 'kn'), '[kn] Hello.');
    assert.strictEqual(creates, 1, 'the model was loaded ONCE - never aborted and loaded again');
  } finally { ET._stall(60000); }
});

test('V5.0.3: after the download finishes, the silent loading phase is not cut off by the no-progress guard', async () => {
  let creates = 0;
  global.Translator = { availability: async () => 'downloadable', create: async ({ monitor }) => {
    creates++; const l = []; monitor({ addEventListener: (n, f) => l.push(f) });
    await new Promise(r => setTimeout(r, 30)); l.forEach(f => f({ loaded: 1, total: 1 }));          // download done
    await new Promise(r => setTimeout(r, 400));                                                     // loading into memory: no events
    return { translate: async t => '[ta] ' + t };
  } };
  ET._reset(); ET._stall(120);
  try {
    assert.strictEqual(await ET.translate('Hello.', 'en', 'ta'), '[ta] Hello.');
    assert.strictEqual(creates, 1);
  } finally { ET._stall(60000); }
});
