/* V5.0.1: JSON buttons after a file is chosen, Analyze / Translate one at a time, chosen-language JSON board, Camel feed, deep female combo,
   natural translation input + natural prosody, shipped markup. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const STATIC = path.join(__dirname, '..', 'src/main/resources/static');
const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');
function load(w, f) { w.eval(fs.readFileSync(path.join(STATIC, f), 'utf8')); }
const wait = ms => new Promise(r => setTimeout(r, ms));
const OPEN = []; test.after(() => OPEN.forEach(w => { try { w.close(); } catch (e) { /* closed */ } }));
function keep(w) { OPEN.push(w); return w; }

const PAGE = '<!DOCTYPE html><body><header><div class="gamesbox"><select id="gamesSel"></select></div></header>' +
  '<input type="file" id="pdfFile"><button id="analyzeBtn">Analyze</button><select id="targetSel"><option value="orig">Original</option><option value="kn">Kannada</option></select>' +
  '<div id="jsonActions"><button id="jsonTransBtn">Translate JSON &amp; speak</button><button id="pretransBtn" class="ghost">Translate all pages in background</button><button id="jsonOrigBtn" class="ghost">Original JSON</button></div>' +
  '<button id="playBtn">Play</button><button id="stopBtn">Stop</button><span id="jsonLangTag"></span><div id="jsonLangPanel"></div></body>';

function page(stateInit) {
  const d = new JSDOM(PAGE, { url: 'http://localhost:8089/', runScripts: 'outside-only', pretendToBeVisual: true }), w = keep(d.window);
  const s = Object.assign({ hasDoc: false, readable: 0, partial: false, fileChosen: true, sameFile: false, playing: false, target: 'kn', page: 0, jsonBusy: false, bgBusy: false }, stateInit);
  const calls = { json: 0, bg: 0, analyze: 0, cancel: 0 };
  w.PDFVOICE_hooks = { state: () => Object.assign({}, s), languageName: () => 'Kannada - ಕನ್ನಡ', translatedPages: () => s.pages || [], cancelTranslations: () => { calls.cancel++; s.jsonBusy = false; } };
  w.document.getElementById('jsonTransBtn').addEventListener('click', () => { calls.json++; });
  w.document.getElementById('pretransBtn').addEventListener('click', () => { calls.bg++; });
  w.document.getElementById('analyzeBtn').addEventListener('click', () => {
    calls.analyze++; const b = w.document.getElementById('analyzeBtn'); b.classList.add('busy');
    setTimeout(() => { s.hasDoc = true; s.readable = 3; s.sameFile = true; b.classList.remove('busy'); }, 150);
  });
  load(w, 'js/v501-ops.js'); w.V501Ops.init();
  return { w, s, calls, $: id => w.document.getElementById(id) };
}

test('V5.0.1 "Translate JSON & speak" right after choosing a file: the file is analyzed first, then the button runs by itself (no "Nothing to translate yet")', async () => {
  const p = page({});
  p.$('jsonTransBtn').click();
  assert.strictEqual(p.calls.json, 0, 'the old handler is not reached before the file is read');
  assert.strictEqual(p.calls.analyze, 1, 'Analyze was pressed for the person');
  await wait(700);
  assert.strictEqual(p.calls.json, 1, 'the JSON translation started as soon as the first pages were ready');
});

test('V5.0.1 "Translate all pages in background" after a NEW file was chosen: that file is analyzed first', async () => {
  const p = page({ hasDoc: true, readable: 5, sameFile: false });
  p.$('pretransBtn').click();
  assert.strictEqual(p.calls.analyze, 1); assert.strictEqual(p.calls.bg, 0);
  await wait(700);
  assert.strictEqual(p.calls.bg, 1);
});

test('V5.0.1 one at a time: while Analyze reads, a JSON press waits (queued) and the buttons look locked', async () => {
  const p = page({ hasDoc: true, readable: 2, sameFile: true });
  p.$('analyzeBtn').click();                                              // busy now
  await wait(10); p.w.V501Ops.sync();
  assert.ok(p.$('jsonTransBtn').classList.contains('op-locked'));
  p.$('jsonTransBtn').click();
  assert.strictEqual(p.calls.json, 0);
  await wait(700);
  assert.strictEqual(p.calls.json, 1, 'the remembered press ran after Analyze');
  p.w.V501Ops.sync(); assert.ok(!p.$('jsonTransBtn').classList.contains('op-locked'));
});

test('V5.0.1 one at a time: while a JSON translation runs, Analyze is locked; a second press within 6 s stops the translation and analyzes', () => {
  const p = page({ hasDoc: true, readable: 2, sameFile: true, jsonBusy: true });
  p.w.V501Ops.sync(); assert.ok(p.$('analyzeBtn').classList.contains('op-locked'));
  p.$('analyzeBtn').click();
  assert.strictEqual(p.calls.analyze, 0, 'first press: only a message');
  p.$('analyzeBtn').click();
  assert.strictEqual(p.calls.cancel, 1); assert.strictEqual(p.calls.analyze, 1);
});

test('V5.0.1 ready document: the JSON button runs at once (no Camel services -> no waiting)', () => {
  const p = page({ hasDoc: true, readable: 2, sameFile: true });
  p.$('jsonTransBtn').click();
  assert.strictEqual(p.calls.json, 1); assert.strictEqual(p.calls.analyze, 0);
  assert.match(p.$('jsonActions').className, /seq-run/, 'gold spray / gold fill started');
});

test('V5.0.1 JSON text board: only the chosen language text, the page being read marked, waiting pages counted', () => {
  const p = page({ hasDoc: true, readable: 3, sameFile: true, page: 1, pages: [
    { page: 1, ok: true, text: 'ಮೊದಲ ಪುಟ', current: false }, { page: 2, ok: true, text: 'ಎರಡನೇ ಪುಟ', current: true }, { page: 3, ok: false, text: '' }] });
  p.w.V501Ops.langBoard();
  const b = p.$('jsonLangPanel');
  assert.match(b.textContent, /ಮೊದಲ ಪುಟ/); assert.match(b.textContent, /ಎರಡನೇ ಪುಟ/);
  assert.strictEqual(b.querySelectorAll('.jl-page').length, 2);
  assert.strictEqual(b.querySelector('.jl-page.now').getAttribute('data-page'), '2');
  assert.match(b.textContent, /1 more page is being translated/);
  assert.match(p.$('jsonLangTag').textContent, /Kannada/);
});

// V5.4.1: the Messages button is REMOVED from the top line (the message panel flashes by itself). Old test:
//   const b = p.$('msgTopBtn'); assert.ok(b); assert.strictEqual(b.previousElementSibling.id, 'gamesSel');
test('V5.4.1 no Messages button in the top line any more', () => {
  const p = page({});
  assert.strictEqual(p.$('msgTopBtn'), null);
});

test('V5.0.1 Camel feed: cache hits go into the reader at once; services offline = no error, no second wait for a minute', async () => {
  const d = new JSDOM('<body></body>', { url: 'http://localhost:8089/', runScripts: 'outside-only' }), w = keep(d.window);
  const pre = [];
  w.PDFVOICE_hooks = { state: () => ({ target: 'kn' }), languageName: () => 'Kannada',
    feedPages: () => ({ source: 'en', target: 'kn', variant: 'standard|translate', docId: 'D1', pages: [{ page: 2, text: 'two', have: false }, { page: 3, text: 'three', have: false }] }),
    translatedPages: () => [], prefill: (pg, t, e, doc, code) => { pre.push([pg, t, e, doc, code]); return true; } };
  let polls = 0;
  w.fetch = (url, opt) => {
    if (url === '/api/v1/feed/jobs' && opt.method === 'POST') { const b = JSON.parse(opt.body); assert.deepStrictEqual(b.pages.map(x => x.page), [2, 3]); return Promise.resolve({ ok: true, json: () => Promise.resolve({ jobId: 'J', total: 2 }) }); }
    if (url.indexOf('/api/v1/feed/jobs/J') === 0) { polls++; return Promise.resolve({ ok: true, json: () => Promise.resolve({ items: [{ page: 3, status: 'CACHED', translation: 'ಮೂರು' }, { page: 2, status: 'EDGE' }], next: 2, done: true }) }); }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  };
  load(w, 'js/camel-feed.js');
  await w.CamelFeed.run('jsonTransBtn');
  assert.deepStrictEqual(pre, [[3, 'ಮೂರು', 'camel-cache', 'D1', 'kn']]);
  w.CamelFeed.stop(); w.CamelFeed._reset();
  w.fetch = () => Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({}) });
  assert.strictEqual(await w.CamelFeed.run('jsonTransBtn'), false);
  assert.strictEqual(w.CamelFeed.available(), false, 'not asked again for a minute');
});

/* V5.2.2 SCHOOL EDITION: switched off (private edition only) - the tested file is not part of this edition
test('V5.0.1 Deep Voiced Female: combo with Adults (18+) - on together, off together, disabled by the admin or without Adults', () => {
  const d = new JSDOM('<body><div class="gamesbox"><select id="gamesSel"></select></div><select id="audienceSel"><option value="students">Students</option><option value="adults">Adults (18+)</option></select>' +
    '<select id="styleSel"><option value="warm">Warm</option><option value="mother">Mother</option><option value="deepfemale" hidden>Deep</option></select></body>', { runScripts: 'outside-only' }), w = keep(d.window);
  w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ deepFemaleAdults: true }) });
  load(w, 'js/deep-female.js'); w.DeepFemale.init();
  const $ = id => w.document.getElementById(id), btn = $('deepFemaleBtn');
  btn.click();
  assert.strictEqual($('audienceSel').value, 'adults'); assert.strictEqual($('styleSel').value, 'deepfemale'); assert.ok(w.DeepFemale.isOn());
  btn.click();
  assert.strictEqual($('audienceSel').value, 'students'); assert.ok(!w.DeepFemale.isOn());
  $('audienceSel').value = 'adults'; $('audienceSel').dispatchEvent(new w.Event('change'));
  assert.strictEqual($('styleSel').value, 'deepfemale', 'choosing Adults turns the combo on');
  w.DeepFemale._setEnabled(false); assert.ok(btn.disabled);
  w.DeepFemale._setEnabled(true); $('audienceSel').removeChild($('audienceSel').querySelector('option[value="adults"]'));
  w.document.dispatchEvent(new w.Event('x')); w.DeepFemale._setEnabled(true); assert.ok(btn.disabled, 'no Adults mode in this edition');
});
*/

test('V5.0.1 natural translation: printed line breaks inside a sentence are joined, headings and sentence ends kept', () => {
  const d = new JSDOM('<body></body>', { runScripts: 'outside-only' }), w = keep(d.window); load(w, 'js/edge-translate.js');
  const t = 'Chapter 1\nThe little girl walked to the river with her\nmother and her brother, and they sang a trans-\nlation song together.\nThen they went home.';
  const out = w.EdgeTranslate.naturalJoin(t);
  assert.strictEqual(out, 'Chapter 1\nThe little girl walked to the river with her mother and her brother, and they sang a translation song together.\nThen they went home.');
  w.PDFVOICE_NATURAL_JOIN = false; assert.strictEqual(w.EdgeTranslate.naturalJoin(t), t);
});

test('V5.0.1 natural prosody: a question rises, sentences get a breath, the deep female voice is more expressive', () => {
  const ES = require(path.join(STATIC, 'js/speech.js'));
  const q = ES.prosody('Where is the river?', 0, 1), s = ES.prosody('They went home.', 1, 1), c = ES.prosody('They went home,', 1, 1), deep = ES.prosody('Where is the river?', 0, 1.7);
  assert.ok(q.pitch > s.pitch); assert.ok(s.pause > c.pause && c.pause > 0);
  assert.ok(deep.pitch > q.pitch && deep.pause > q.pause);
  [q, s, c, deep].forEach(p => { assert.ok(p.rate >= 0.85 && p.rate <= 1.15); assert.ok(p.pitch >= 0.85 && p.pitch <= 1.15); });
});

test('V5.0.1 shipped page: favicon, new scripts, JSON boards, Deeper voice 1/2 switched off, deep female only as a hidden option', () => {
  const h = html.replace(/<!--[\s\S]*?-->/g, '');
  assert.match(h, /<link rel="icon" type="image\/png" href="brand\/webnine-favicon.png/);
  assert.ok(fs.existsSync(path.join(STATIC, 'brand/webnine-favicon.png')));
  ['js/camel-feed.js', 'js/v501-ops.js', 'js/darcl.js', 'css/v501.css'].forEach(f => assert.ok(h.indexOf(f) > 0, f));   // V5.2.2 SCHOOL EDITION: two private-edition scripts are not loaded
  assert.doesNotMatch(h, /value="deep1"|value="deep2"/);
  assert.doesNotMatch(h, /value="deepfemale"|value="adults"|deep-female\.js|adults-lock\.js|admin-features\.js/);   // V5.2.2 SCHOOL EDITION: was assert.match(h, /<option value="deepfemale" hidden>/)
  assert.match(h, /id="jsonLangPanel"/);
  assert.match(h, /section class="jsonbox two signboards json-boards"[\s\S]*id="jsonContainer"[\s\S]*id="jsonLangPanel"/);
  ['jsonTransBtn', 'pretransBtn', 'jsonOrigBtn', 'jsonDetails', 'jsonTag', 'analyzeBtn', 'playBtn', 'stopBtn'].forEach(id => assert.strictEqual((h.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id));
});
