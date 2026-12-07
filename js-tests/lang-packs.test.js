// V4.4.2 - language packs (js/lang-packs.js): all Edge translator models are fetched together on a user gesture, progress is shown per language,
// a refused download waits for the next click, and the server side is warmed by one background job.   Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const LangPacks = require(path.join(__dirname, '../src/main/resources/static/js/lang-packs.js'));

const wait = ms => new Promise(r => setTimeout(r, ms));
const CODES = ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr', 'ar', 'fa'];
const WINDOWS = [];
test.after(() => WINDOWS.forEach(w => { try { w.close(); } catch (e) { /* ignore */ } }));

/* A fake Edge: `have` = models already on the PC; a create() outside a gesture is refused like the real one; downloads report progress. */
function edge(cfg = {}) {
  const have = new Set(cfg.have || []), log = { created: [], destroyed: 0, refused: 0, active: 0, peak: 0 };
  const T = {
    gesture: false,
    availability: async ({ targetLanguage }) => (cfg.availHang || []).includes(targetLanguage) ? new Promise(() => { /* never answers */ }) : (cfg.unavailable || []).includes(targetLanguage) ? 'unavailable' : have.has(targetLanguage) ? 'available' : 'downloadable',
    create: async ({ targetLanguage, monitor }) => {
      if (!have.has(targetLanguage) && !T.gesture) { log.refused++; const e = new Error('Requires a user gesture'); e.name = 'NotAllowedError'; throw e; }
      if ((cfg.hang || []).includes(targetLanguage)) { log.created.push(targetLanguage); return new Promise(() => { /* stuck at 0%: no progress, no answer */ }); }
      if ((cfg.late || []).includes(targetLanguage)) { log.created.push(targetLanguage); return new Promise(res => setTimeout(() => { have.add(targetLanguage); res({ destroy() { } }); }, cfg.lateMs || 300)); }
      log.created.push(targetLanguage); log.active++; log.peak = Math.max(log.peak, log.active);
      const listeners = []; if (monitor) monitor({ addEventListener: (n, f) => listeners.push(f) });
      try {
        for (const loaded of [0, 0.5, 1]) { await wait(cfg.stepMs || 8); listeners.forEach(f => f({ loaded, total: 1 })); if (cfg.onStep) cfg.onStep(targetLanguage, loaded); }
        if ((cfg.broken || []).includes(targetLanguage)) throw new Error('network error');
        have.add(targetLanguage);
        return { destroy() { log.destroyed++; } };
      } finally { log.active--; }
    }
  };
  return { T, log, have, cfg };
}
function page(T, extra = {}) {
  const dom = new JSDOM('<div id="langPacks" hidden></div><button id="any">x</button>', { url: 'http://localhost:8089/', pretendToBeVisual: true });
  const w = dom.window; WINDOWS.push(w);
  if (T) w.Translator = T;
  const picked = [], readyEvents = [];
  const packs = LangPacks.create(Object.assign({ win: w, mount: w.document.getElementById('langPacks'), server: false, onPick: c => picked.push(c), onReady: c => readyEvents.push(c) }, extra));
  /* a real click: Edge allows downloads only while the click is being handled */
  const click = el => { if (T) T.gesture = true; el.click(); if (T) T.gesture = false; };
  return { w, d: w.document, packs, picked, readyEvents, click, chip: c => w.document.querySelector('.lp-chip[data-code=' + c + ']') };
}

test('the waiting line is lively: greeting in the language, a moving verb, the percentage and a fact - not "Downloading the Spanish model for Edge..."', () => {
  const s = LangPacks.line('es', 40);
  assert.match(s, /¡Hola! Spanish is on its way\.\.\. 40%/); assert.match(s, /more than 20 countries/);
  assert.doesNotMatch(s, /Downloading the/);
  assert.notStrictEqual(LangPacks.line('es', 5), LangPacks.line('es', 95).replace('95%', '5%'), 'the wording moves with the progress');
  for (const c of CODES) assert.ok(LangPacks.line(c, 10).length > 30, c);
  assert.match(LangPacks.line('xx', 10), /Getting the language ready/);
  const full = LangPacks.line('kn', 100);
  assert.match(full, /loading it into memory/); assert.doesNotMatch(full, /almost here/, 'at 100% the line says what is happening now');
});

test('nothing is downloaded before the user touches the page; the FIRST click starts ALL missing models together, the chosen language first', async () => {
  const e = edge({ have: ['kn'], stepMs: 40 }), p = page(e.T);
  await p.packs.init(); await wait(30);
  assert.strictEqual(e.log.created.length, 0); assert.strictEqual(e.log.refused, 0, 'no create() without a gesture - Edge would refuse it');
  assert.ok(p.chip('kn').classList.contains('lp-ready')); assert.ok(p.chip('ta').classList.contains('lp-wait'));
  assert.match(p.d.getElementById('lpAllBtn').textContent, /Get all 10 ready/);
  p.packs.prefer('fr');
  p.click(p.d.getElementById('any'));                                   // any click on the page
  await wait(5);
  assert.strictEqual(e.log.created[0], 'fr', 'the chosen language goes first');
  assert.strictEqual(e.log.created.length, 10, 'all eight missing models were started by one click');
  assert.strictEqual(e.log.peak, 10, 'together, not one after the other');
  assert.ok(p.chip('ta').classList.contains('lp-down'));
  await wait(95);
  assert.match(p.chip('ta').querySelector('.lp-ico').textContent, /50%/, 'live progress on the chip');
  assert.match(p.d.getElementById('lpLine').textContent, /Bonjour! French/, 'the line talks about the chosen language');
  await wait(160);
  for (const c of CODES) assert.ok(p.chip(c).classList.contains('lp-ready'), c);
  assert.strictEqual(e.log.destroyed, 10, 'the helper sessions are released at once - the model stays on the PC, memory is given back');
  assert.match(p.d.getElementById('lpAllBtn').textContent, /11 languages ready/);
  assert.match(p.d.getElementById('lpLine').textContent, /All 11 languages are ready/);
  assert.deepStrictEqual(p.readyEvents.sort(), CODES.filter(c => c !== 'kn').sort());
});

test('a download Edge refuses (gesture used up) is not an error: the chip waits and the next click continues', async () => {
  const e = edge({ stepMs: 5 }), p = page(e.T);
  await p.packs.init();
  p.d.getElementById('any').click();                                    // a click Edge does not accept as a gesture
  await wait(30);
  assert.strictEqual(e.log.refused, 11);
  for (const c of CODES) assert.ok(p.chip(c).classList.contains('lp-wait'), c + ' waits, no failure shown');
  p.click(p.d.getElementById('any')); await wait(80);
  assert.strictEqual(p.packs.snapshot().ready, 11);
});

test('one model that cannot be downloaded does not hold the others back; its chip offers a retry', async () => {
  const broken = ['ml'], e = edge({ broken, stepMs: 4 }), p = page(e.T);
  await p.packs.init();
  for (let i = 0; i < 3; i++) { p.click(p.d.getElementById('any')); await wait(50); }
  const snap = p.packs.snapshot();
  assert.strictEqual(snap.ready, 10); assert.strictEqual(snap.langs.ml.state, 'fail');
  assert.match(p.chip('ml').title, /click to try again/);
  broken.length = 0;                                                     // the network is back
  p.click(p.chip('ml')); await wait(50);
  assert.strictEqual(p.packs.snapshot().langs.ml.state, 'ready');
});

test('a language Edge does not offer is shown dimmed and never requested; pause stops new downloads', async () => {
  const e = edge({ unavailable: ['ur'], stepMs: 30 }), p = page(e.T, { burst: 2 });
  await p.packs.init();
  p.click(p.d.getElementById('any')); await wait(5);
  assert.strictEqual(e.log.created.length, 2, 'burst size 2: two at a time');
  assert.ok(p.chip('ur').classList.contains('lp-off'));
  const all = p.d.getElementById('lpAllBtn');
  assert.match(all.textContent, /Getting \d+ ready/);
  p.click(all);                                                          // pause
  await wait(150);
  p.click(p.d.getElementById('any')); await wait(100);
  assert.strictEqual(e.log.created.length, 2, 'paused: clicks no longer start downloads');
  assert.ok(!e.log.created.includes('ur'));
  assert.strictEqual(p.w.localStorage.getItem('pdfvoice.packs.auto'), '0', 'the choice is remembered');
  p.click(all); await wait(5);
  assert.strictEqual(e.log.created.length, 4, '"Get all ready" resumes');
});

test('the reader reports its own download progress and success to the chips; a chip click picks the language', async () => {
  const e = edge(), p = page(e.T);
  await p.packs.init();
  p.packs.progress('hi', 37);
  assert.ok(p.chip('hi').classList.contains('lp-down')); assert.match(p.chip('hi').querySelector('.lp-ico').textContent, /37%/);
  p.packs.markReady('hi');
  assert.ok(p.chip('hi').classList.contains('lp-ready'));
  p.click(p.chip('hi'));
  assert.deepStrictEqual(p.picked, ['hi']);
});

test('server side: ONE background job warms every language; chips get a dot per language as the job reports them, and it runs once per session', async () => {
  const e = edge({ have: CODES }), posts = [], polls = [];
  const all = CODES.concat('en').map((lang, i) => ({ lang, ok: lang !== 'mr', dictionary: true, ocr: i < 2, millis: 5, error: lang === 'mr' ? 'No worker answered in time' : undefined }));
  const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  const fetch = async (url, init) => {
    if (url === '/api/v1/language-packs/warmup') { posts.push(init.method); return json(202, { jobId: 'lp1', status: 'QUEUED', queue: 'rabbitmq', total: 10 }); }
    polls.push(url); const since = +url.split('since=')[1], upTo = polls.length === 1 ? 4 : 10;
    return json(200, { jobId: 'lp1', status: upTo === 10 ? 'DONE' : 'RUNNING', progress: { done: upTo, total: 10, failed: 1, next: upTo, items: all.slice(since, upTo) } });
  };
  const p = page(e.T, { server: true, fetch, pollMs: 5 });
  await p.packs.init();
  assert.deepStrictEqual(posts, ['POST']);
  assert.deepStrictEqual(polls, ['/api/v1/jobs/lp1?since=0', '/api/v1/jobs/lp1?since=4'], 'only what is new is asked for');
  assert.ok(p.chip('kn').querySelector('.lp-dot').classList.contains('on'));
  assert.ok(p.chip('mr').querySelector('.lp-dot').classList.contains('no'));
  assert.match(p.chip('kn').title, /Dictionary: ready, picture reading: installed/);
  assert.match(p.chip('mr').title, /Dictionary service: not running \(optional/);
  const again = LangPacks.create({ win: p.w, mount: null, fetch });
  await again.init();
  assert.strictEqual(posts.length, 1, 'a reload in the same session does not warm again');
});

test('a server without the endpoint (or switched off) is silent: no dots, no error, the chips still work', async () => {
  const e = edge({ have: CODES }), p = page(e.T, { server: true, fetch: async () => ({ ok: false, status: 404, text: async () => '{}' }) });
  await p.packs.init();
  assert.strictEqual(p.d.querySelectorAll('.lp-dot.on, .lp-dot.no').length, 0);
  assert.strictEqual(p.packs.snapshot().ready, 11);
  const q = page(edge({ have: CODES }).T, { server: true, fetch: async () => { throw new Error('offline'); } });
  await q.packs.init();
  assert.strictEqual(q.packs.snapshot().ready, 11);
});


/* ------------------------------------------------------------------------------------------------ V4.4.4: a stuck download must never freeze the page */
test('V4.4.4: a model stuck at 0% does not freeze the page - the watchdog gives up on it, the others finish, the button starts it again', async () => {
  const e = edge({ hang: ['ur'], stepMs: 5 }), p = page(e.T, { stallMs: 150 });
  await p.packs.init();
  p.click(p.d.getElementById('any')); await wait(60);
  assert.ok(p.chip('ur').classList.contains('lp-down'), 'Urdu is "downloading" - and stuck');
  await wait(450);
  assert.ok(p.chip('ur').classList.contains('lp-fail'), 'after the stall the chip says "try again"');
  assert.strictEqual(p.packs.snapshot().langs.kn.state, 'ready', 'the other eight finished normally');
  assert.match(p.d.getElementById('lpLine').textContent, /Edge stopped sending Urdu/);
  assert.match(p.chip('ur').title, /no progress/);
  const all = p.d.getElementById('lpAllBtn');
  assert.match(all.textContent, /Get all 1 ready/, 'the button is alive again, not stuck on "Getting ... ready"');
  e.cfg.hang.length = 0;                                                  // Edge is fine now
  p.click(all); await wait(80);
  assert.strictEqual(p.packs.snapshot().langs.ur.state, 'ready');
  assert.match(all.textContent, /11 languages ready/);
});

test('V4.4.4: slow but moving downloads are NOT given up on (any progress anywhere keeps the watchdog quiet)', async () => {
  const e = edge({ stepMs: 60 }), p = page(e.T, { stallMs: 150 });
  await p.packs.init();
  p.click(p.d.getElementById('any')); await wait(400);
  assert.strictEqual(p.packs.snapshot().ready, 11, 'all nine arrived although the whole download took longer than the stall time');
  assert.strictEqual(e.log.peak, 11, 'all nine were running at once');
});

test('V4.4.4: an availability check that never answers does not block the page - the language simply waits for the next click', async () => {
  const e = edge({ availHang: ['ta'] }), p = page(e.T, { checkMs: 60 });
  await p.packs.init();
  assert.ok(p.chip('ta').classList.contains('lp-wait'));
  p.click(p.d.getElementById('any')); await wait(80);
  assert.strictEqual(p.packs.snapshot().langs.ta.state, 'ready');
});

test('V4.4.4: a model that arrives after the watchdog gave up is still marked ready', async () => {
  const e = edge({ late: ['ur'], lateMs: 450 }), p = page(e.T, { stallMs: 100 });
  await p.packs.init();
  p.click(p.d.getElementById('any')); await wait(300);
  assert.ok(p.chip('ur').classList.contains('lp-fail'));
  await wait(400);
  assert.strictEqual(p.packs.snapshot().langs.ur.state, 'ready');
});

test('V4.4.4: the dictionary-service note is calm - no URL, no alarm colour, says it is optional', async () => {
  const e = edge({ have: CODES }), p = page(e.T);
  await p.packs.init();
  p.packs.progress('kn', 0);
  const fetch = async url => url === '/api/v1/language-packs/warmup' ? { ok: true, text: async () => JSON.stringify({ jobId: 'j1', queue: 'local' }) }
    : { ok: true, text: async () => JSON.stringify({ status: 'DONE', progress: { items: [{ lang: 'kn', ok: false, error: 'The language service is not running (http://localhost:8096/api/v1/lang)' }], next: 1 } }) };
  const q = page(e.T, { server: true, fetch, always: true, pollMs: 5 });
  await q.packs.init(); await wait(60);
  const tipText = q.chip('kn').title;
  assert.match(tipText, /Dictionary service: not running \(optional/);
  assert.doesNotMatch(tipText, /localhost:8096/);
});

/* ------------------------------------------------------------------------------------------------ V4.4.4.1: Arabic + Persian chips; the watchdog asks Edge before giving up */
test('V4.4.4.1: Arabic and Persian have their own chips', () => {
  const codes = LangPacks.LANGS.map(l => l.code);
  assert.ok(codes.includes('ar') && codes.includes('fa'));
});
