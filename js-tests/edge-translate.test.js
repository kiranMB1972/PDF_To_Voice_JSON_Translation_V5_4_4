const test = require('node:test');
const assert = require('node:assert');
const ET = require('../src/main/resources/static/js/edge-translate.js');

function installTranslator(opts = {}) {
  const log = { created: [], translated: [] };
  global.Translator = {
    availability: async ({ sourceLanguage, targetLanguage }) => (opts.unavailable || []).includes(sourceLanguage + '>' + targetLanguage) ? 'unavailable' : (opts.state || 'available'),
    create: async ({ sourceLanguage, targetLanguage, monitor }) => {
      log.created.push(sourceLanguage + '>' + targetLanguage);
      if (opts.notAllowed) { const e = new Error('gesture'); e.name = 'NotAllowedError'; throw e; }
      if (monitor) { const listeners = []; monitor({ addEventListener: (n, f) => listeners.push(f) }); listeners.forEach(f => { f({ loaded: 0.5, total: 1 }); f({ loaded: 1, total: 1 }); }); }
      return { translate: async t => { log.translated.push(sourceLanguage + '>' + targetLanguage + ':' + t.length); return '[' + targetLanguage + '] ' + t; } };
    }
  };
  ET._reset();
  return log;
}
test.afterEach(() => { delete global.Translator; ET._reset(); });

test('without the API the error says exactly how to switch it on', async () => {
  delete global.Translator;
  assert.strictEqual(ET.supported(), false);
  await assert.rejects(ET.translate('Hello', 'en', 'kn'), e => e.code === 'EDGE_TRANSLATOR_MISSING' && /edge:\/\/flags\/#edge-translation-api/.test(e.hint) && /Dev or Canary/.test(e.hint));
  assert.strictEqual(await ET.availability('en', 'kn'), 'missing');
});

test('same language is returned unchanged without touching Edge', async () => {
  const log = installTranslator();
  assert.strictEqual(await ET.translate('Namaste', 'hi', 'hi'), 'Namaste');
  assert.deepStrictEqual(log.created, []);
});

test('translates, keeps one session per pair, and reports model download progress', async () => {
  const log = installTranslator(); const progress = [];
  assert.strictEqual(await ET.translate('Good morning.', 'en', 'mr', { onProgress: p => progress.push(p) }), '[mr] Good morning.');
  await ET.translate('Again.', 'en', 'mr');
  assert.deepStrictEqual(log.created, ['en>mr']);
  assert.deepStrictEqual(progress, [50, 100]);
});

test('long text is cut into chunks at line and sentence ends and joined again in order', async () => {
  const log = installTranslator();
  const sentence = 'This is one sentence of normal length for the test. ';
  const text = Array.from({ length: 60 }, (_, i) => sentence + i).join(' ') + '\nShort second paragraph.';
  const out = await ET.translate(text, 'en', 'fr');
  assert.ok(log.translated.length >= 3, 'several chunks: ' + log.translated.length);
  assert.ok(log.translated.every(x => +x.split(':')[1] <= 900));
  assert.ok(out.includes('[fr] ') && out.endsWith('Short second paragraph.'));
  assert.ok(out.indexOf(' 0') < out.indexOf(' 59'), 'order kept');
});

test('split(): lines are grouped, very long words are still cut, nothing is lost', () => {
  const parts = ET.split('a\n\nb\n  c  ', 900); assert.deepStrictEqual(parts, ['a\nb\nc']);
  const long = 'x'.repeat(2500); const cut = ET.split(long, 900);
  assert.strictEqual(cut.join(''), long); assert.ok(cut.every(p => p.length <= 900));
  assert.deepStrictEqual(ET.split('', 900), ['']);
});

test('a pair without a direct model is translated through English', async () => {
  const log = installTranslator({ unavailable: ['kn>ta'] });
  const out = await ET.translate('Namaskara', 'kn', 'ta');
  assert.deepStrictEqual(log.created, ['kn>en', 'en>ta']);
  assert.strictEqual(out, '[ta] [en] Namaskara');
});

test('an impossible pair is reported with its own error code', async () => {
  installTranslator({ unavailable: ['en>mr'] });
  await assert.rejects(ET.translate('Hello', 'en', 'mr'), e => e.code === 'EDGE_PAIR_UNAVAILABLE' && /English to Marathi/.test(e.message));
  installTranslator({ unavailable: ['kn>ta', 'kn>en'] });
  await assert.rejects(ET.translate('x', 'kn', 'ta'), e => e.code === 'EDGE_PAIR_UNAVAILABLE');
});

test('Edge refusing the model download without a click becomes EDGE_MODEL_DOWNLOAD', async () => {
  installTranslator({ notAllowed: true });
  await assert.rejects(ET.translate('Hello', 'en', 'te'), e => e.code === 'EDGE_MODEL_DOWNLOAD' && /chip/.test(e.hint));   // V5.3 - was /Test translation/ (button retired; the language chip starts the download)
});

test('checkAll lists the nine languages with their availability', async () => {
  installTranslator({ unavailable: ['en>ur'], state: 'downloadable' });
  const rows = await ET.checkAll();
  assert.strictEqual(rows.length, 9);
  assert.strictEqual(rows.find(r => r.code === 'ur').availability, 'unavailable');
  assert.strictEqual(rows.find(r => r.code === 'kn').availability, 'downloadable');
  assert.strictEqual(rows[0].name, 'Kannada');
});


test('concurrent requests share ONE session and run one at a time per pair', async () => {
  let creates = 0, active = 0, maxActive = 0;
  global.Translator = {
    availability: async () => 'available',
    create: async () => { creates++; await new Promise(r => setTimeout(r, 5)); return { translate: async t => { active++; maxActive = Math.max(maxActive, active); await new Promise(r => setTimeout(r, 5)); active--; return '[kn] ' + t; } }; }
  };
  ET._reset();
  const out = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map(t => ET.translate(t, 'en', 'kn')));
  assert.deepStrictEqual(out, ['[kn] a', '[kn] b', '[kn] c', '[kn] d', '[kn] e', '[kn] f']);
  assert.strictEqual(creates, 1, 'one create() for six simultaneous pages');
  assert.strictEqual(maxActive, 1, 'translate() never overlaps');
});

test('a session that went bad (DOMException with a numeric code) is dropped and rebuilt once', async () => {
  let creates = 0;
  global.Translator = {
    availability: async () => 'available',
    create: async () => { const mine = ++creates; return { translate: async t => { if (mine === 1) { const e = new Error('destroyed'); e.name = 'InvalidStateError'; e.code = 11; throw e; } return '[ok' + mine + '] ' + t; } }; }
  };
  ET._reset();
  assert.strictEqual(await ET.translate('Hello', 'en', 'ta'), '[ok2] Hello');
  assert.strictEqual(await ET.translate('Again', 'en', 'ta'), '[ok2] Again', 'the rebuilt session is kept');
  assert.strictEqual(creates, 2);
});

test('a session that stays broken ends in TRANSLATION_FAILED, and the next call starts a fresh session', async () => {
  let creates = 0, healthy = false;
  global.Translator = {
    availability: async () => 'available',
    create: async () => { creates++; return { translate: async t => { if (!healthy) throw new Error('boom'); return '[fine] ' + t; } }; }
  };
  ET._reset();
  await assert.rejects(ET.translate('Hello', 'en', 'te'), e => e.code === 'TRANSLATION_FAILED' && /Play again/.test(e.hint));
  healthy = true;
  assert.strictEqual(await ET.translate('Hello', 'en', 'te'), '[fine] Hello');
  assert.ok(creates >= 2);
});


test('the abort signal reaches Edge: create() and translate() get it, and a cancel is not a failure (the session is kept)', async () => {
  let createdWith = null, translatedWith = null, creates = 0;
  global.Translator = { availability: async () => 'available',
    create: async o => { creates++; createdWith = o.signal; return { translate: async (t, o2) => { translatedWith = o2 && o2.signal; if (o2 && o2.signal && o2.signal.aborted) { const e = new Error('x'); e.name = 'AbortError'; throw e; } return '[ok] ' + t; } }; } };
  ET._reset();
  const ctl = new AbortController();
  assert.strictEqual(await ET.translate('Hello', 'en', 'kn', { signal: ctl.signal }), '[ok] Hello');
  /* V4.4.4.4.1: create() gets the session's OWN signal, never the page's - Edge destroys a translator when the signal given to create() is aborted, which left
     Persian hanging after a few quick language clicks. translate() still gets the page's signal. Old line:
     assert.strictEqual(createdWith, ctl.signal); assert.strictEqual(translatedWith, ctl.signal); */
  assert.notStrictEqual(createdWith, ctl.signal); assert.strictEqual(translatedWith, ctl.signal);
  ctl.abort();
  assert.strictEqual(createdWith.aborted, false, 'cancelling a page never aborts the shared session');
  await assert.rejects(ET.translate('Again', 'en', 'kn', { signal: ctl.signal }), e => e.name === 'AbortError');
  assert.strictEqual(creates, 1, 'a cancel never throws the session away');
  assert.strictEqual(await ET.translate('Fine', 'en', 'kn'), '[ok] Fine');
});

test('a translation aborted in the middle ends as AbortError and is not retried', async () => {
  let calls = 0;
  global.Translator = { availability: async () => 'available',
    create: async () => ({ translate: (t, o) => { calls++; return new Promise((_, rej) => o.signal.addEventListener('abort', () => { const e = new Error('stop'); e.name = 'AbortError'; rej(e); })); } }) };
  ET._reset();
  const ctl = new AbortController(); const p = ET.translate('Hello', 'en', 'ta', { signal: ctl.signal });
  await new Promise(r => setTimeout(r, 20)); ctl.abort();
  await assert.rejects(p, e => e.name === 'AbortError'); assert.strictEqual(calls, 1);
});

test('least-recently-used sessions are destroyed beyond the limit; a busy one is never evicted', async () => {
  const destroyed = []; let n = 0;
  global.Translator = { availability: async () => 'available',
    create: async o => { const id = o.targetLanguage; return { translate: async t => '[' + id + '] ' + t, destroy: () => destroyed.push(id) }; } };
  ET._reset(); ET._setMaxSessions(2);
  try {
    for (const l of ['kn', 'ta', 'te', 'ml']) await ET.translate('Hi', 'en', l);
    assert.deepStrictEqual(ET._sessionKeys(), ['en>te', 'en>ml']);
    assert.deepStrictEqual(destroyed.sort(), ['kn', 'ta']);
    await ET.translate('again', 'en', 'te');                                       // te becomes the most recent
    await ET.translate('x', 'en', 'hi');
    assert.deepStrictEqual(ET._sessionKeys().sort(), ['en>hi', 'en>te'], 'ml (oldest) went, te (recent) stayed');
  } finally { ET._setMaxSessions(4); }
});

test('V4.4.4: a model download that sends no progress is given up with guidance (the page used to wait for ever at "0%")', async () => {
  global.Translator = { availability: async () => 'downloadable', create: async () => new Promise(() => { /* stuck: no progress, no answer */ }) };
  ET._reset(); ET._stall(120);
  try {
    const t0 = Date.now();
    await assert.rejects(ET.translate('Hello.', 'en', 'ur'), e => e.code === 'EDGE_MODEL_STALLED' && /Urdu/.test(e.message) && /Azure|Sarvam|Ollama/.test(e.hint));
    assert.ok(Date.now() - t0 < 2000, 'it gave up quickly');
    global.Translator.create = async () => ({ translate: async t => '[ur] ' + t });                       // Edge is fine again: nothing stays broken
    assert.strictEqual(await ET.translate('Hello.', 'en', 'ur'), '[ur] Hello.');
  } finally { ET._stall(60000); }
});

test('V4.4.4: a slow download that keeps reporting progress is NOT given up', async () => {
  global.Translator = { availability: async () => 'downloadable', create: async ({ monitor }) => {
    const l = []; monitor({ addEventListener: (n, f) => l.push(f) });
    for (const loaded of [0.2, 0.4, 0.6, 0.8, 1]) { await new Promise(r => setTimeout(r, 60)); l.forEach(f => f({ loaded, total: 1 })); }
    return { translate: async t => '[ur] ' + t };
  } };
  ET._reset(); ET._stall(150);
  try { assert.strictEqual(await ET.translate('Hello.', 'en', 'ur'), '[ur] Hello.'); } finally { ET._stall(60000); }
});

test('V4.4.4.3 update: pieces already translated are not translated again (a paused page continues where it stopped), and the text so far is reported', async () => {
  const log = installTranslator();
  const page = ['First paragraph. '.repeat(40).trim(), 'Second paragraph. '.repeat(40).trim(), 'Third paragraph. '.repeat(40).trim()].join('\n');
  const ctl = new AbortController(), seen = [];
  await assert.rejects(ET.translate(page, 'en', 'kn', { signal: ctl.signal, onChunk: (done, total, soFar) => { seen.push([done, total, soFar.split('\n').length]); if (done === 2) ctl.abort(); } }), e => e.name === 'AbortError');
  /* V4.4.4.4.1: the first paragraph is now cut into two small pieces (the first half of a page shows within seconds), so the page has 4 pieces; the halves are
     joined back with a space. Old lines: [[1, 3, 1], [2, 3, 2]] and "only the missing third piece" (1). */
  assert.deepStrictEqual(seen, [[1, 4, 1], [2, 4, 1]]);
  const first = log.translated.length;
  assert.strictEqual(first, 2);
  const out = await ET.translate(page, 'en', 'kn', {});
  assert.strictEqual(log.translated.length - first, 2, 'only the two missing pieces are translated');
  assert.strictEqual(out.split('\n').length, 3);
  assert.ok(out.startsWith('[kn] First paragraph.'));
});

test('V4.4.4.4.1: a page cancelled while it WAITS behind another piece leaves at once; a piece with no answer is given up and the language works again', async () => {
  let n = 0;
  global.Translator = { availability: async () => 'available',
    create: async () => ({ translate: (t, o) => { n++; if (n === 1) return new Promise(() => {}); return new Promise((res, rej) => { const k = setTimeout(() => res('[fa] ' + t), 5); if (o && o.signal) o.signal.addEventListener('abort', () => { clearTimeout(k); const e = new Error('x'); e.name = 'AbortError'; rej(e); }); }); } }) };
  ET._reset(); ET._pieceMs(60);
  try {
    const hung = ET.translate('First', 'en', 'fa');                                     // never answered by "Edge"
    const ctl = new AbortController(); const waiting = ET.translate('Second', 'en', 'fa', { signal: ctl.signal });
    await new Promise(r => setTimeout(r, 10)); ctl.abort();
    await assert.rejects(waiting, e => e.name === 'AbortError');                        // left the queue at once
    assert.strictEqual(await hung, '[fa] First', 'the hung piece was given up, the session replaced and the piece tried again');
    assert.strictEqual(await ET.translate('Third', 'en', 'fa'), '[fa] Third');
  } finally { ET._pieceMs(45000); }
});

test('V4.4.4.4.1: table-of-contents dot leaders are squeezed before translating', () => {
  assert.strictEqual(ET.tidy('Create Table ........................ 10'), 'Create Table ... 10');
  assert.strictEqual(ET.tidy('Wait... what'), 'Wait... what');
});

test('V4.4.4.3 update: through English the in-between English text is never reported as "translated so far"', async () => {
  installTranslator({ unavailable: ['ta>kn'] });
  const seen = [];
  await ET.translate('ஒன்று. '.repeat(200).trim() + '\n' + 'இரண்டு. '.repeat(200).trim(), 'ta', 'kn', { onChunk: (d, t, s) => seen.push(s) });
  assert.ok(seen.length >= 1 && seen.every(s => s.startsWith('[kn] ')), 'only Kannada text is reported');
});

test('V4.4.4.5: split() with a short FIRST piece - the page being read shows its first lines sooner, nothing is lost, the rest keeps big pieces', () => {
  const text = 'One sentence here. '.repeat(120).trim() + '\nSecond line short.\n' + 'Another long line. '.repeat(60).trim();
  const pieces = ET.split(text, 900, 280);
  assert.ok(pieces[0].length <= 280, 'first piece ' + pieces[0].length);
  assert.ok(pieces[1].length > 280 && pieces.every(p => p.length <= 900), 'the next pieces are big again (as before)');
  assert.strictEqual(pieces.join(' ').replace(/\s+/g, ' '), text.replace(/\s+/g, ' '), 'every word is kept, in order');
  assert.deepStrictEqual(ET.split(text, 900), ET.split(text, 900, 0), 'without firstMax: exactly as before');
});
