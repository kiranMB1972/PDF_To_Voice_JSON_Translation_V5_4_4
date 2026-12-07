/* V5.3.3.3 - traceability for the owner's reports of 3 Dec 2026 (Telugu 3+ minutes, BooksRepo samples, Hindi voices that never start, size over 1 GB). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const app = read('src/main/resources/static/js/app.js');

test('MANDATORY RULE: an Edge language never waits more than a few seconds for the language hub (was 60 s, Telugu 3+ minutes)', () => {
  const m = /var HUB_STANDIN_MS = (\d+);/.exec(app);
  assert.ok(m, 'HUB_STANDIN_MS exists');
  assert.ok(Number(m[1]) <= 10000, 'stand-in at most 10 s');
  assert.match(app, /timeoutMs: HUB_STANDIN_MS/);
  assert.match(app, /packs\.fetchModel\(code\)/, 'the Edge model is loaded at once, not after the hub gave up');
});

test('MANDATORY RULE: Auto mode warms Edge translators too (before: only the Edge mode did)', () => {
  const warm = app.slice(app.indexOf('function warmUp()'), app.indexOf('function warmUp()') + 900);
  assert.match(warm, /isAuto\(\)/);
  const next = app.slice(app.indexOf('function warmNext()'), app.indexOf('function warmNext()') + 900);
  assert.match(next, /isAuto\(\)/);
});

test('the offline model ZIP is restored on EVERY start, also for one missing language, from every vault place', () => {
  const mh = read('Models_Home.bat');
  assert.ok(!/^if not exist "%MH_HOME%\\EdgeTranslateKitLanguagePack" if exist/m.test(mh), 'no longer only when the whole folder is gone');
  const rv = read('scripts/Restore_From_Vault.ps1');
  assert.match(rv, /WebNine_Vault_Edge-Models_\*\.zip/);
  assert.match(rv, /\.webnine-vault/);
  assert.match(rv, /WebNine\\Vault/);
});

test('a book without any text gets its OCR language from its file name ("10th std Kannada Maths")', () => {
  const src = app.slice(app.indexOf('var NAME_OCR'), app.indexOf('function ocrLangFor(i)'));
  const fn = new Function(src + '; return ocrLangFromName;')();
  assert.strictEqual(fn('10th std Kannada Maths 2026-27_1782114255.pdf'), 'kan');
  assert.strictEqual(fn('10th std Kannada SS 2026-27.pdf'), 'kan');
  assert.strictEqual(fn('LKG English 2026-27.pdf'), 'eng');
  assert.strictEqual(fn('Hindi Kannada bilingual.pdf'), 'hin+mar', 'the language named first');
  assert.strictEqual(fn('scan_001.pdf'), null);
});

test('a voice that never starts (Edge lists 9 Hindi HD voices, only Swara and Madhur speak) goes to the end of the list', () => {
  assert.match(app, /function silentVoice\(v\)/);
  assert.match(app, /noteSilentVoice\(f\.from\)/);
  assert.match(app, /okV\.concat\(cands\.filter\(silentVoice\)\)/);
});

test('Excel workbooks (.xlsx) can be chosen', () => {
  assert.match(read('src/main/resources/static/index.html'), /accept="[^"]*\.xlsx/);
});

test('SIZE: big vault parts are kept once outside the project folder, never as a second raw copy', () => {
  const v = read('scripts/WebNine_Vault.ps1');
  assert.match(v, /function Slim-Main/);
  assert.match(v, /function SkipMain/);
  assert.match(v, /'Bundle'\s+\{/);
  const gi = read('.gitignore');
  ['.webnine-vault/', 'offline-bundle/', 'dist/'].forEach((d) => assert.ok(gi.includes(d), d));
});

test('owner 22:19 screenshot: no status text under Prev / Pause / Stop / Next - every line goes to the Messages panel at the top right', () => {
  const css = read('src/main/resources/static/css/v5333.css');
  ['#status', '#skipInfo', '#readInfo', '#flowInfo', '#lpLine'].forEach((id) => assert.ok(css.includes(id), id));
  assert.match(css, /display: none !important/);
  assert.match(read('src/main/resources/static/index.html'), /css\/v5333\.css/);
  const mw = read('src/main/resources/static/js/msg-window.js');
  ['status', 'skipInfo', 'readInfo', 'flowInfo'].forEach((id) => assert.match(mw, new RegExp(id + ': \\[')));
  assert.match(read('src/main/resources/static/js/lang-packs.js'), /source: 'languages'/);
});

test('ONE games list: the Games V1.0 games are a group of the games list, no separate button', async () => {
  const { JSDOM } = require('jsdom');
  const d = new JSDOM('<body><div class="gamesbox"><select id="gamesSel"></select></div></body>', { runScripts: 'outside-only' });
  d.window.fetch = () => Promise.reject(new Error('games service off'));
  d.window.eval(read('src/main/resources/static/js/games-menu.js'));
  d.window.eval(read('src/main/resources/static/js/v531-games.js'));
  await new Promise((r) => setTimeout(r, 30));
  const doc = d.window.document;
  assert.strictEqual(doc.getElementById('gv-open'), null, 'no "Games V1.0" button');
  const opts = [...doc.querySelectorAll('#gamesSel option')].map((o) => o.value);
  ['__gv_typing', '__gv_catch', '__gv_memory'].forEach((v) => assert.ok(opts.includes(v), v + ' in the list even with the service off'));
  const sel = doc.getElementById('gamesSel'); sel.value = '__gv_memory'; sel.dispatchEvent(new d.window.Event('change'));
  assert.strictEqual(doc.getElementById('gv-modal').hidden, false, 'the game window opened');
  assert.strictEqual(sel.value, '', 'the list is ready for the next choice');
});

test('Arabic / Persian Edge translators are warmed too (owner: Arabic took 48 s) - only Tulu / Sanskrit / Konkani are hub-only', () => {
  const warm = app.slice(app.indexOf('function warmUp()'), app.indexOf('function warmUp()') + 900);
  const line = warm.split('\n').find((l) => /^\s*if \(!window\.EdgeTranslate/.test(l)).split('//')[0];
  assert.match(line, /HUB_FALLBACK\[code\]/);
  assert.ok(!/coastalOn\(code\)/.test(line), 'Arabic / Persian are no longer skipped');
});
