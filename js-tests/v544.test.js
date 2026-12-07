'use strict';
// V5.4.4 - AWAKE GUARD (js/v544-awake.js): a mouse move wakes the server + Camel at once, waking is never shown, no click is lost, a dead server is told once.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const STATIC = path.join(__dirname, '..', 'src', 'main', 'resources', 'static');
const read = f => fs.readFileSync(path.join(STATIC, f), 'utf8');
const later = ms => new Promise(r => setTimeout(r, ms));

function page(fetchImpl) {
  const listeners = {}, flashes = [], bot = { cls: new Set(['darcl-bot', 'on']), classList: null, offsetWidth: 1 };
  bot.classList = { add: c => bot.cls.add(c), remove: c => bot.cls.delete(c), contains: c => bot.cls.has(c) };
  const doc = {
    readyState: 'complete', hidden: false,
    addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
    getElementById: id => (id === 'darclBot' ? bot : null)
  };
  const intervals = [];
  const w = {
    document: doc, Date, Promise, JSON, AbortController, setTimeout, clearTimeout, encodeURIComponent, String,
    setInterval: (f, ms) => { intervals.push(f); return intervals.length; }, clearInterval: () => {},
    location: { host: 'localhost:8089' }, navigator: {},
    addEventListener: (t, f) => { (listeners['w:' + t] = listeners['w:' + t] || []).push(f); },
    fetch: fetchImpl,
    WNFlash: { show: o => flashes.push(o) }
  };
  w.window = w;
  vm.createContext(w); vm.runInContext(read('js/v544-awake.js'), w);
  const fire = (t, e) => (listeners[t] || []).forEach(f => f(e || {}));
  return { w, fire, flashes, bot, beat: () => intervals[0] && intervals[0]() };
}
const json = j => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(j) });

test('V5.4.4 a mouse move over the page after a rest wakes the server and Camel at once, and DARCL waves', async () => {
  const calls = [];
  const p = page((url, init) => {
    calls.push([init && init.method, url]);
    if (/awake\/ping/.test(url)) return json({ ok: true, resting: true });            // the server rested by itself (no page activity for long)
    return json({ ok: true, woke: true, camelAwake: 6, camel: { 8098: true }, kong: 'UP' });
  });
  p.beat(); await later(10);
  assert.strictEqual(p.w.WNAwake.state().resting, true);
  calls.length = 0;
  p.fire('mousemove');
  await later(20);
  const wake = calls.find(c => /\/api\/v1\/awake\/wake/.test(c[1]));
  assert.ok(wake, 'wake called on mouse move: ' + JSON.stringify(calls));
  assert.strictEqual(wake[0], 'POST');
  assert.ok(/reason=mouse/.test(wake[1]));
  assert.ok(p.bot.classList.contains('wn-awake'), 'the robot shows the awakened response');
  assert.strictEqual(p.w.WNAwake.state().resting, false);
  assert.strictEqual(p.flashes.length, 0, 'no message - the robot is the only sign');
});

test('V5.4.4 the idle state is NEVER shown: a slow first answer gives no message at all', async () => {
  let n = 0;
  const p = page((url, init) => {
    n++;
    if (n === 1) return new Promise(() => {});           // first try hangs (paged-out server) - the guard gives up on it after 3 s
    return json({ ok: true, woke: true });
  });
  p.w.WNAwake.wake('tab back');
  await later(4200);
  assert.strictEqual(p.flashes.length, 0, 'no "waking" / "server does not answer" card: ' + JSON.stringify(p.flashes));
  assert.strictEqual(p.w.WNAwake.busy(), false);
});

test('V5.4.4 fix 13:22: a SLOW first answer (busy server) does NOT refresh the page - that was the flicker loop', async () => {
  let n = 0, reloads = 0;
  const p = page((url) => { n++; return n === 1 ? new Promise(() => {}) : json({ ok: true, woke: true }); });
  p.w.WNResume = { reloadWhenBack: () => { reloads++; return true; } };
  p.w.WNAwake.wake('window switched back');
  await later(4200);
  assert.strictEqual(reloads, 0, 'no reload for a slow answer'); assert.strictEqual(p.flashes.length, 0);
});

test('V5.4.4 the server answers the first try -> NO refresh (the PDF on screen is kept)', async () => {
  let reloads = 0;
  const p = page(() => json({ ok: true, woke: true }));
  p.w.WNResume = { reloadWhenBack: () => { reloads++; return true; } };
  p.w.WNAwake.wake('window switched back');
  await later(50);
  assert.strictEqual(reloads, 0);
});

test('V5.4.4 a page request during a wake waits for it instead of failing (no lost clicks)', async () => {
  let up = false;
  const seen = [];
  const p = page((url) => {
    seen.push(url);
    if (/awake\/wake/.test(url)) return new Promise(r => setTimeout(() => { up = true; r({ ok: true, json: () => Promise.resolve({ ok: true }) }); }, 60));
    return up ? json({ ok: true, page: 1 }) : Promise.reject(new TypeError('Failed to fetch'));
  });
  p.w.WNAwake.wake('mouse');
  const r = await p.w.fetch('/api/v1/pdf/analyze-status');
  const j = await r.json();
  assert.strictEqual(j.page, 1);
  assert.ok(seen.indexOf('/api/v1/pdf/analyze-status') > seen.findIndex(u => /awake\/wake/.test(u)), 'sent after the wake');
});

test('V5.4.4 a GET that fails with a network error after a rest is sent again once the server answers', async () => {
  let fails = 1;
  const p = page((url) => {
    if (/awake\/wake/.test(url)) return json({ ok: true });
    if (fails-- > 0) return Promise.reject(new TypeError('Failed to fetch'));
    return json({ ok: true, again: true });
  });
  const j = await (await p.w.fetch('/api/v1/darcl/status')).json();
  assert.strictEqual(j.again, true);
});

test('V5.4.4 calls that are not the page\'s /api/ (or are aborted) are never touched', async () => {
  const p = page(() => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })));
  await assert.rejects(p.w.fetch('/api/v1/pdf/x'), e => e.name === 'AbortError');
  let n = 0; const q = page(() => { n++; return Promise.reject(new TypeError('Failed')); });
  await assert.rejects(q.w.fetch('https://translate.example.org/x'));
  assert.strictEqual(n, 1, 'no retry for a foreign address');
});

test('V5.4.4 a hidden page asks the server to rest after 5 minutes; no heartbeat while hidden', async () => {
  const calls = [];
  const p = page((url, init) => { calls.push(url); return json({ ok: true }); });
  p.w.document.hidden = true; p.fire('visibilitychange');
  const realNow = Date.now; const t0 = realNow();
  p.w.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(t0 + 6 * 60000); } };
  p.beat(); await later(10);
  assert.ok(calls.some(u => /awake\/rest\?reason=page%20hidden/.test(u)), JSON.stringify(calls));
  assert.ok(!calls.some(u => /awake\/ping/.test(u)));
});

test('V5.4.4 shipped scripts: the idle guard posts ONE card and uses the awake guard; DARCL says "waking", not Off', () => {
  const g = read('js/v531-idle-guard.js');
  assert.ok(/WNAwake\.ready/.test(g));
  assert.ok(/root\.WNFlash\.show\(\{ kind: kind, title: title, text: text, ms: ms \}\); return;/.test(g), 'one card only');
  assert.ok(/DARCL waking/.test(read('js/darcl.js')));
  const html = read('index.html');
  assert.ok(html.indexOf('js/v544-awake.js') > 0 && html.indexOf('js/v544-awake.js') < html.indexOf('js/v531-idle-guard.js'));
});

// ---- RESUME WATCHER (js/v544-resume.js) ----
function resumePage(store, hookState) {
  const listeners = {}, els = {}, changes = [];
  const mkSel = (id, opts, val) => { const e = { id, value: val || '', options: opts.map(v => ({ value: v })), files: null, click() { changes.push(id + ':click'); } }; els[id] = e; return e; };
  mkSel('targetSel', ['kn', 'ta', 'hi'], 'kn'); mkSel('modeSel', ['translate', 'orate'], 'translate'); mkSel('voiceSel', ['v1', 'v2'], 'v1');
  mkSel('pdfFile', [], ''); els.pdfFile.files = [{ name: 'book.pdf' }];
  els.progressBar = { id: 'progressBar', value: 1, dispatchEvent: e => changes.push('bar:' + els.progressBar.value) };
  mkSel('playBtn', [], '');
  const doc = {
    readyState: 'complete', hidden: false, getElementById: id => els[id] || null,
    addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
    createEvent: () => ({ initEvent() {} })
  };
  Object.values(els).forEach(e => { if (e.options) e.dispatchEvent = () => changes.push(e.id + '=' + e.value); });
  const timers = [];
  const w = {
    document: doc, Date, JSON, parseInt, String,
    setTimeout: (f) => { timers.push(f); return timers.length; }, setInterval: (f) => { timers.push(f); return timers.length; },
    sessionStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    addEventListener: (t, f) => { (listeners['w:' + t] = listeners['w:' + t] || []).push(f); },
    location: { reload() { changes.push('reload'); } },
    PDFVOICE_hooks: { state: () => hookState, docInfo: () => ({ fileName: 'book.pdf' }) }
  };
  w.window = w;
  vm.createContext(w); vm.runInContext(read('js/v544-resume.js'), w);
  return { w, els, changes, store, timers, fire: (t, e) => (listeners[t] || []).forEach(f => f(e || {})) };
}

test('V5.4.4 resume: the place is saved in the TAB (PDF, page, language, voice) and only when it changed', () => {
  const store = {};
  const p = resumePage(store, { hasDoc: true, readable: 5, page: 3, playing: true });
  p.timers[0]();                                              // the 4-second watch (the only timer when there is no saved place)
  const o = JSON.parse(store['wn.resume.v1']);
  assert.strictEqual(o.file, 'book.pdf'); assert.strictEqual(o.page, 3); assert.strictEqual(o.playing, true);
  assert.strictEqual(o.lists.targetSel, 'kn'); assert.strictEqual(o.lists.voiceSel, 'v1');
  const before = store['wn.resume.v1']; p.timers[0]();
  assert.strictEqual(store['wn.resume.v1'], before, 'nothing written when nothing changed');
});

test('V5.4.4 resume: a refreshed tab gets its lists back silently, and the same PDF goes to the saved page and carries on', () => {
  const store = { 'wn.resume.v1': JSON.stringify({ t: Date.now(), file: 'book.pdf', page: 6, playing: true, lists: { targetSel: 'ta', modeSel: 'orate', voiceSel: 'v2' } }) };
  const hs = { hasDoc: false, readable: 0, page: 0, playing: false };
  const p = resumePage(store, hs);
  p.timers[0]();                                              // putListsBack (2.5 s after the load)
  assert.strictEqual(p.els.targetSel.value, 'ta'); assert.strictEqual(p.els.modeSel.value, 'orate'); assert.strictEqual(p.els.voiceSel.value, 'v2');
  Object.assign(hs, { hasDoc: true, readable: 10, page: 0 });  // the user chose the same PDF again and Analyze finished
  p.timers[p.timers.length - 1]();                            // goToPageWhenReady
  assert.ok(p.changes.indexOf('bar:7') >= 0, 'the reader is moved to page 7: ' + p.changes);
  p.timers[p.timers.length - 1]();                            // no second jump
  assert.strictEqual(p.changes.filter(c => c.indexOf('bar:') === 0).length, 1);
});

test('V5.4.4 resume: a NEW launch (empty tab storage) or a place older than 12 h starts fresh; Stop forgets the place', () => {
  const fresh = resumePage({}, { hasDoc: false, page: 0 });
  assert.strictEqual(fresh.w.WNResume.saved(), null);
  const old = resumePage({ 'wn.resume.v1': JSON.stringify({ t: Date.now() - 13 * 3600000, file: 'x.pdf', page: 2, lists: { targetSel: 'hi' } }) }, { hasDoc: false, page: 0 });
  assert.strictEqual(old.w.WNResume.saved(), null);
  const store = {}; const p = resumePage(store, { hasDoc: true, readable: 3, page: 1, playing: false });
  p.timers[0](); assert.ok(store['wn.resume.v1']);
  p.fire('click', { target: { closest: sel => (sel === '#stopBtn' ? {} : null) } });
  assert.ok(!store['wn.resume.v1'], 'Stop = finished: the place is forgotten');
});

test('V5.4.4 resume: ONE refresh after the server was gone, never a reload loop', () => {
  const store = {}; const p = resumePage(store, { hasDoc: true, readable: 3, page: 1, playing: false });
  assert.strictEqual(p.w.WNResume.reloadWhenBack(), true);
  assert.strictEqual(p.w.WNResume.reloadWhenBack(), false, 'a second one within 10 minutes is refused');
  assert.strictEqual(p.changes.filter(c => c === 'reload').length, 1);
  assert.ok(store['wn.resume.v1'], 'the place was saved first');
});
