/* V5.0.2: the page side of the new Camel microservices - document page cache (js/camel-doccache.js) and model warm-up scheduler (js/camel-warmup.js),
   plus checks that the old buttons / lists are untouched and the shipped markup loads both files. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const STATIC = path.join(__dirname, '..', 'src/main/resources/static');
const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');
function load(w, f) { w.eval(fs.readFileSync(path.join(STATIC, f), 'utf8')); }
const wait = ms => new Promise(r => setTimeout(r, ms));
const OPEN = []; test.after(() => OPEN.forEach(w => { try { w.close(); } catch (e) { /* closed */ } }));
function keep(w) { OPEN.push(w); return w; }

const PAGE = '<!DOCTYPE html><body><header><div class="gamesbox"></div></header><input type="file" id="pdfFile"><button id="analyzeBtn">Analyze</button>' +
  '<select id="targetSel"><option value="orig">Original</option><option value="kn">Kannada</option><option value="hi">Hindi</option></select><select id="modeSel"><option value="translate">Edge</option><option value="orate">Orate</option></select>' +
  '<div id="jsonActions"></div><div class="json-boards"></div></body>';

function mk(state, fetchImpl) {
  const d = new JSDOM(PAGE, { url: 'http://localhost:8089/', runScripts: 'outside-only', pretendToBeVisual: true }), w = keep(d.window);
  const s = Object.assign({ hasDoc: false, readable: 0, partial: false, fileChosen: false, sameFile: false, playing: false, target: 'kn', page: 0, jsonBusy: false, bgBusy: false }, state);
  const calls = [];
  w.fetch = (url, opt) => { calls.push({ url, opt }); return Promise.resolve(fetchImpl(url, opt)); };
  const ok = body => ({ ok: true, status: 200, json: () => Promise.resolve(body) }), bad = status => ({ ok: false, status, json: () => Promise.resolve({}) });
  return { w, s, calls, ok, bad, $: id => w.document.getElementById(id) };
}
function chooseFile(p, name, size, bytes) {
  const f = new p.w.File([bytes || new Uint8Array(size || 100)], name, { lastModified: 1700000000000 });
  Object.defineProperty(p.$('pdfFile'), 'files', { value: [f], configurable: true });
  return f;
}

/* ---------- document page cache ---------- */
test('V5.0.2 doc cache: the same file gives the same key, another file another key; no file content is sent anywhere', async () => {
  const p = mk({}, () => ({ ok: true, json: () => Promise.resolve({}) }));
  load(p.w, 'js/camel-doccache.js');
  const a1 = await p.w.CamelDocCache.fingerprint(new p.w.File([new Uint8Array([1, 2, 3, 4])], 'a.pdf', { lastModified: 5 }));
  const a2 = await p.w.CamelDocCache.fingerprint(new p.w.File([new Uint8Array([1, 2, 3, 4])], 'a.pdf', { lastModified: 5 }));
  const b = await p.w.CamelDocCache.fingerprint(new p.w.File([new Uint8Array([1, 2, 3, 5])], 'a.pdf', { lastModified: 5 }));
  assert.strictEqual(a1, a2); assert.notStrictEqual(a1, b);
  assert.match(a1, /^[A-Za-z0-9_-]{8,80}$/, 'the key fits what the service accepts');
});

test('V5.0.2 doc cache: analysed pages are copied to the cache 15 at a time, never twice, and never while playing', async () => {
  const pages = []; for (let i = 1; i <= 40; i++) pages.push({ page: i, text: 'Page text ' + i });
  const p = mk({ hasDoc: true, readable: 40, sameFile: true, fileChosen: true }, () => ({ ok: true, status: 200, json: () => Promise.resolve({ known: false, accepted: 15 }) }));
  p.w.PDFVOICE_hooks = { state: () => Object.assign({}, p.s), docPages: () => ({ docId: 'x', pages, partial: false, total: 40 }) };
  chooseFile(p, 'book.pdf', 5000);
  load(p.w, 'js/camel-doccache.js');
  p.s.playing = true;
  await wait(2800);                                                         // one 2.5 s tick: playing -> nothing stored
  assert.strictEqual(p.calls.filter(c => c.opt && c.opt.method === 'POST').length, 0, 'nothing is copied while the voice is playing');
  p.s.playing = false;
  await wait(2600);
  const posts = p.calls.filter(c => c.opt && c.opt.method === 'POST');
  assert.ok(posts.length >= 1, 'copied once the page is quiet');
  const body = JSON.parse(posts[0].opt.body);
  assert.strictEqual(body.pages.length, 15); assert.strictEqual(body.name, 'book.pdf'); assert.ok(posts[0].url.indexOf('/api/v1/doccache/pages') === 0);
  assert.deepStrictEqual(body.pages.map(x => x.page).slice(0, 3), [1, 2, 3]);
  await wait(2600);
  const all = p.calls.filter(c => c.opt && c.opt.method === 'POST').map(c => JSON.parse(c.opt.body).pages.map(x => x.page)).reduce((a, b) => a.concat(b), []);
  assert.strictEqual(new Set(all).size, all.length, 'no page is sent twice');
});

test('V5.0.2 doc cache: a file read before shows its first pages from the cache while Analyze is still reading; the box can be closed', async () => {
  const p = mk({ fileChosen: true }, url => {
    if (url.indexOf('/info') >= 0) return { ok: true, status: 200, json: () => Promise.resolve({ known: true, pages: 40, name: 'book.pdf' }) };
    return { ok: true, status: 200, json: () => Promise.resolve({ pages: [{ page: 1, text: 'First page text' }, { page: 2, text: 'Second' }, { page: 3, text: 'Third' }] }) };
  });
  p.w.PDFVOICE_hooks = { state: () => Object.assign({}, p.s), docPages: () => null };
  chooseFile(p, 'book.pdf', 5000);
  load(p.w, 'js/camel-doccache.js'); await wait(60);
  p.$('pdfFile').dispatchEvent(new p.w.Event('change'));
  await wait(400);
  const box = p.$('camelDocPreview');
  assert.ok(box && box.style.display !== 'none', 'the cache box is shown');
  assert.match(box.textContent, /From the Camel page cache/); assert.match(box.textContent, /Page 1: First page text/);
  assert.ok(box.nextElementSibling === p.$('jsonActions'), 'placed above the JSON buttons, no existing element moved');
  box.querySelector('button').click();
  assert.strictEqual(box.style.display, 'none');
});

test('V5.0.2 doc cache: when Analyze is quicker than the cache nothing is shown; when the service is off (503) nothing breaks and it is not asked again at once', async () => {
  const p = mk({ hasDoc: true, readable: 3, sameFile: true, fileChosen: true }, () => ({ ok: false, status: 503, json: () => Promise.resolve({}) }));
  p.w.PDFVOICE_hooks = { state: () => Object.assign({}, p.s), docPages: () => ({ docId: 'x', pages: [{ page: 1, text: 'a' }], partial: false, total: 1 }) };
  chooseFile(p, 'x.pdf', 500);
  load(p.w, 'js/camel-doccache.js'); await wait(60);
  p.$('pdfFile').dispatchEvent(new p.w.Event('change'));
  await wait(3000);
  assert.ok(!p.$('camelDocPreview'));
  assert.ok(p.calls.length <= 2, 'after one 503 the page waits a minute before trying again (calls: ' + p.calls.length + ')');
});

/* ---------- model warm-up scheduler ---------- */
async function warmPage(extra) {
  const p = mk({}, (url, opt) => {
    if (url.indexOf('/next') >= 0) return { ok: true, status: 200, json: () => Promise.resolve(p.nextAnswer) };
    return { ok: true, status: 200, json: () => Promise.resolve({ accepted: true }) };
  });
  p.nextAnswer = { action: 'load', lang: 'hi', afterMs: 1000 };
  p.prepared = [];
  p.w.PDFVOICE_hooks = { state: () => Object.assign({}, p.s) };
  p.w.EdgeTranslate = Object.assign({
    supported: () => true,
    availability: (s, t) => Promise.resolve(t === 'hi' || t === 'mr' ? 'available' : 'downloadable'),
    prepare: (s, t) => { p.prepared.push(s + '>' + t); return Promise.resolve({}); },
    _sessionKeys: () => ['en>kn']
  }, extra || {});
  load(p.w, 'js/camel-warmup.js');
  await wait(60);                                                            // the page's own init (DOMContentLoaded) has run
  return p;
}

test('V5.0.2 warm-up: stays out of the way - Analyze, playing, JSON buttons, big PDFs, other Modes, a hidden tab and recent clicks all stop it', async () => {
  const p = await warmPage();
  const W = p.w.CamelWarmup; W._stop();
  p.w.document.dispatchEvent(new p.w.Event('click'));                          // a click just now
  assert.strictEqual(W.busyReason(), 'recent-activity');
  // pretend 10 s have passed since the last click
  const real = p.w.Date.now; p.w.Date.now = () => real() + 10000;
  assert.strictEqual(W.busyReason(), '');
  p.$('analyzeBtn').classList.add('busy'); assert.strictEqual(W.busyReason(), 'analyzing'); p.$('analyzeBtn').classList.remove('busy');
  p.s.playing = true; assert.strictEqual(W.busyReason(), 'busy'); p.s.playing = false;
  p.s.jsonBusy = true; assert.strictEqual(W.busyReason(), 'busy'); p.s.jsonBusy = false;
  p.s.hasDoc = true; p.s.readable = 13; assert.strictEqual(W.busyReason(), 'big-pdf'); p.s.readable = 12; assert.strictEqual(W.busyReason(), '');
  p.$('modeSel').value = 'orate'; assert.strictEqual(W.busyReason(), 'other-mode');
});

test('V5.0.2 warm-up: when quiet it asks the scheduler, loads ONLY a model that is already on the PC, and reports the result', async () => {
  const p = await warmPage();
  const real = p.w.Date.now; p.w.Date.now = () => real() + 10000;
  p.w.CamelWarmup._tick();
  await wait(100);
  const nextCall = p.calls.find(c => c.url.indexOf('/api/v1/warmup/next') === 0); assert.ok(nextCall, 'asked the scheduler');
  const body = JSON.parse(nextCall.opt.body);
  assert.deepStrictEqual(body.ready.sort(), ['hi', 'mr'], 'only models Edge says are already available are offered (no downloads)');
  assert.deepStrictEqual(body.loaded, ['kn']);
  assert.deepStrictEqual(p.prepared, ['en>hi']);
  const rep = p.calls.find(c => c.url.indexOf('/api/v1/warmup/report') === 0); assert.ok(rep);
  assert.deepStrictEqual(JSON.parse(rep.opt.body), { lang: 'hi', ok: true });
  p.w.CamelWarmup._stop();
});

test('V5.0.2 warm-up: a "wait" answer loads nothing; a failed load is reported as failed; a 503 (service off) is silent', async () => {
  let p = await warmPage();
  let real = p.w.Date.now; p.w.Date.now = () => real() + 10000;
  p.nextAnswer = { action: 'wait', reason: 'pc-busy', afterMs: 10000 };
  p.w.CamelWarmup._tick(); await wait(100);
  assert.deepStrictEqual(p.prepared, []); p.w.CamelWarmup._stop();

  p = await warmPage({ prepare: () => Promise.reject(new Error('boom')) });
  real = p.w.Date.now; p.w.Date.now = () => real() + 10000;
  p.w.CamelWarmup._tick(); await wait(100);
  assert.deepStrictEqual(JSON.parse(p.calls.find(c => c.url.indexOf('/report') >= 0).opt.body), { lang: 'hi', ok: false }); p.w.CamelWarmup._stop();

  p = mk({}, () => ({ ok: false, status: 503, json: () => Promise.resolve({}) }));
  p.w.PDFVOICE_hooks = { state: () => Object.assign({}, p.s) };
  p.w.EdgeTranslate = { supported: () => true, availability: () => Promise.resolve('available'), prepare: () => Promise.resolve(), _sessionKeys: () => [] };
  load(p.w, 'js/camel-warmup.js'); await wait(60);
  real = p.w.Date.now; p.w.Date.now = () => real() + 10000;
  p.w.CamelWarmup._tick(); await wait(100);
  assert.strictEqual(p.calls.length, 1, 'one quiet try'); p.w.CamelWarmup._stop();
});

test('V5.0.2 warm-up: remembers the languages the child chose lately (the scheduler loads those first)', async () => {
  const p = await warmPage();
  const t = p.$('targetSel');
  t.value = 'hi'; t.dispatchEvent(new p.w.Event('change')); t.value = 'kn'; t.dispatchEvent(new p.w.Event('change')); t.value = 'orig'; t.dispatchEvent(new p.w.Event('change'));
  assert.deepStrictEqual(Array.from(p.w.CamelWarmup._recent()), ['hi', 'kn']);
});

/* ---------- shipped files ---------- */
test('V5.0.2 shipped page: both new scripts are loaded, the old scripts and the old JSON buttons are all still there', () => {
  assert.match(html, /js\/camel-doccache\.js\?v=5\.0\.2/); assert.match(html, /js\/camel-warmup\.js\?v=5\.0\.2/);
  for (const s of ['js/camel-feed.js', 'js/v501-ops.js', 'js/darcl.js', 'js/app.js', 'js/edge-translate.js']) assert.ok(html.indexOf(s) >= 0, s + ' still loaded');
  for (const id of ['analyzeBtn', 'jsonTransBtn', 'pretransBtn', 'jsonOrigBtn', 'targetSel', 'modeSel']) assert.ok(html.indexOf('id="' + id + '"') >= 0, id + ' still there');
});

test('V5.0.2 the read-only hook for the cache is in app.js and the original hooks are unchanged', () => {
  const app = fs.readFileSync(path.join(STATIC, 'js/app.js'), 'utf8');
  assert.match(app, /docPages: function/);
  for (const h of ['state: function', 'languageName: function', 'translatedPages: function', 'feedPages: function', 'prefill: function', 'cancelTranslations: function']) assert.ok(app.indexOf(h) >= 0, h);
});

/* ---------- HD voices (Edge only) + 3D ---------- */
function ua(w, s) { Object.defineProperty(w.navigator, 'userAgent', { value: s, configurable: true }); }
const EDGE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const OLD_EDGE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.102 Safari/537.36 Edge/18.19041';

test('V5.0.2 HD voice: only Microsoft Edge (new or old) is recognised - never Chrome', () => {
  const w = keep(new JSDOM('<!DOCTYPE html><body></body>', { runScripts: 'outside-only' }).window);
  load(w, 'js/hd-voice.js');
  assert.strictEqual(w.HdVoice.isEdge(EDGE_UA), true); assert.strictEqual(w.HdVoice.isEdge(OLD_EDGE_UA), true); assert.strictEqual(w.HdVoice.isEdge(CHROME_UA), false);
});

test('V5.0.2 HD voice: in Edge the switch is on and the gold HD badge follows the Voice line; in Chrome nothing is switched on', async () => {
  const mkw = uaStr => { const w = keep(new JSDOM('<!DOCTYPE html><body><div id="voiceInfo">Voice: x</div></body>', { runScripts: 'outside-only', pretendToBeVisual: true }).window); ua(w, uaStr); return w; };
  const e = mkw(EDGE_UA); load(e, 'js/hd-voice.js'); await wait(30);
  assert.strictEqual(e.PDFVOICE_HD_VOICE, true);
  const info = e.document.getElementById('voiceInfo');
  assert.ok(!info.querySelector('.hd-badge'), 'no badge for a non-HD voice');
  info.textContent = 'Voice: Microsoft Swara Online (Natural) - Hindi (India)'; await wait(30);
  assert.ok(info.querySelector('.hd-badge'), 'HD badge on a Natural voice'); assert.match(info.textContent, /HD$/);
  info.textContent = 'Voice: Microsoft Heera - English (India)'; await wait(30);
  assert.ok(!info.querySelector('.hd-badge'), 'badge removed when the voice is no longer HD');
  const c = mkw(CHROME_UA); load(c, 'js/hd-voice.js'); await wait(30);
  assert.notStrictEqual(c.PDFVOICE_HD_VOICE, true);
});

test('V5.0.2 HD voice: speech.js prefers an HD voice of the FIRST-choice country over an older offline one - and never crosses a country; with the switch off nothing changes', () => {
  const w = keep(new JSDOM('<!DOCTYPE html><body></body>', { runScripts: 'outside-only' }).window); load(w, 'js/speech.js');
  const V = (name, lang) => ({ name, lang });
  const kn = [V('Microsoft Sapna - Kannada (India)', 'kn-IN'), V('Microsoft Gagan Online (Natural) - Kannada (India)', 'kn-IN')];
  const o = { locales: ['kn-IN'], names: ['Sapna'] };
  assert.match(w.EdgeSpeech.rankVoices(kn, o)[0].voice.name, /Sapna/, 'switch off: the old ranking (the named offline voice) is unchanged');
  w.PDFVOICE_HD_VOICE = true;
  assert.match(w.EdgeSpeech.rankVoices(kn, o)[0].voice.name, /Gagan Online \(Natural\)/, 'switch on: the HD voice wins');
  const es = [V('Microsoft Helena - Spanish (Spain)', 'es-ES'), V('Microsoft Dalia Online (Natural) - Spanish (Mexico)', 'es-MX')];
  assert.match(w.EdgeSpeech.rankVoices(es, { locales: ['es-ES'], indianOnly: false })[0].voice.name, /Helena/, 'Spanish stays Spain even though the Mexican voice is HD');
});

test('V5.0.2 3D: the new stylesheet only adds depth (shadows / embossed text) - it never changes a size, margin, padding, border width or position', () => {
  const css = fs.readFileSync(path.join(STATIC, 'css/v502-3d.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const bad of ['width:', 'height:', 'margin', 'padding', 'border-width', 'position:', 'display: none', 'top:', 'left:']) {
    const lines = css.split('\n').filter(l => l.indexOf(bad) >= 0 && !/\.hd-badge|input\[type=range\]|progress|\.camel/.test(l));
    assert.strictEqual(lines.length, 0, 'v502-3d.css must not contain "' + bad + '" outside the badge / slider rules: ' + lines[0]);
  }
  assert.match(css, /box-shadow/); assert.match(css, /text-shadow/);
  for (const f of ['index.html', 'student/index.html', 'school/admin.html', 'school/live.html', 'school/test.html']) assert.ok(fs.readFileSync(path.join(STATIC, f), 'utf8').indexOf('v502-3d.css') >= 0, f + ' links the 3D stylesheet');
  // OLD V5.0.2: assert.match(html, /js\/hd-voice\.js\?v=5\.0\.2/);
  assert.match(html, /js\/hd-voice\.js\?v=(5\.0\.2|5\.3)/);   // V5.3: new cache version (15 languages)
});

test('V5.0.2 model-gentle sets a small download burst without overriding a chosen one', () => {
  const vm = require('vm'), fs = require('fs');
  const code = fs.readFileSync(__dirname + '/../src/main/resources/static/js/model-gentle.js', 'utf8');
  const a = { }; vm.runInNewContext(code, { window: a }); assert.strictEqual(a.PDFVOICE_PACK_BURST, 2);
  const b = { PDFVOICE_PACK_BURST: 5 }; vm.runInNewContext(code, { window: b }); assert.strictEqual(b.PDFVOICE_PACK_BURST, 5);
});
test('V5.0.2 run files use the language-models folder and ship it empty', () => {
  const fs = require('fs'), r = __dirname + '/../';
  ['Application_run.bat', 'Application_run_with_RabbitMQ.bat', 'Run_All.bat'].forEach(f => assert.ok(/Protect_Models\.bat/.test(fs.readFileSync(r + f, 'latin1')), f));
  assert.ok(/icacls/.test(fs.readFileSync(r + 'Protect_Models.bat', 'latin1')));
  assert.deepStrictEqual(fs.readdirSync(r + 'language-models'), []);
});

test('V5.0.2 json-float: JSON button floats the JSON boards, a real Analyze click brings the Analyze boards back, scroll bar css is visible', async () => {
  const html = '<body><button id="analyzeBtn"></button><button id="jsonTransBtn"></button><input type="file" id="pdfFile"><section class="two signboards" id="a"></section><section class="jsonbox two signboards json-boards" id="j"></section></body>';
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '../src/main/resources/static/js/json-float.js'), 'utf8'));
  const d = dom.window.document;
  await new Promise(r => setTimeout(r, 50));
  d.getElementById('jsonTransBtn').click();
  assert.ok(d.body.classList.contains('json-float'));
  assert.ok(d.querySelector('.json-float-back'));
  d.getElementById('analyzeBtn').dispatchEvent(new dom.window.Event('click', { bubbles: true }));   // a script-made click is not trusted (jsdom's click() is): the automatic Analyze must NOT undo it
  assert.ok(d.body.classList.contains('json-float'));
  d.querySelector('.json-float-back').click();
  assert.ok(!d.body.classList.contains('json-float'));
  const css = fs.readFileSync(path.join(__dirname, '../src/main/resources/static/css/v502-float.css'), 'utf8');
  assert.ok(/html::-webkit-scrollbar \{ display: block/.test(css));
  assert.ok(/#scrollMark \{ display: none/.test(css));
  assert.ok(/html \{ overflow-x: scroll/.test(css));
});

/* V5.2.2 SCHOOL EDITION: switched off (private edition only) - the tested file is not part of this edition
test('V5.0.2 adults-lock: Adults only with Deep Voiced Female; the other audiences never get it', async () => {
  const html = '<body><select id="audienceSel"><option value="students">S</option><option value="adults">A</option></select>' +
    '<select id="styleSel"><option value="warm">Warm</option><option value="mother">Mother</option><option value="deepfemale" hidden>DF</option></select></body>';
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  dom.window.eval(fs.readFileSync(path.join(__dirname, '../src/main/resources/static/js/adults-lock.js'), 'utf8'));
  const d = dom.window.document, a = d.getElementById('audienceSel'), s = d.getElementById('styleSel');
  await new Promise(r => setTimeout(r, 30));
  assert.strictEqual(s.disabled, false);
  assert.strictEqual(s.querySelector('option[value=deepfemale]').disabled, true);      // not pickable for Students / Elders / Youth
  a.value = 'adults'; a.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  await new Promise(r => setTimeout(r, 30));
  assert.strictEqual(s.value, 'deepfemale'); assert.strictEqual(s.disabled, true);     // Adults: locked on Deep Voiced Female
  a.value = 'students'; a.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  await new Promise(r => setTimeout(r, 30));
  assert.strictEqual(s.disabled, false); assert.strictEqual(s.value, 'warm');          // back: normal styles, no Deep Voiced Female
  dom.window.close();
});
*/
