/* V5: message window, school door, gold sequence class, no speaker icon / no pull-progress text */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const STATIC = path.join(__dirname, '..', 'src/main/resources/static');
const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');
function dom() { return new JSDOM('<!DOCTYPE html><body><div class="shell"></div><span id="jsonProgress"></span><div id="notice" hidden></div><aside id="schoolPanel"><button id="schoolTab"></button></aside></body>', { url: 'http://localhost:8089/', runScripts: 'outside-only', pretendToBeVisual: true }); }
function load(w, f) { w.eval(fs.readFileSync(path.join(STATIC, f), 'utf8')); }

test('V5 message window: one row per source, newest on top, mirrors a status line, takes wn-message events', async () => {
  const d = dom(), w = d.window; load(w, 'js/msg-window.js'); w.WNMessages.init();
  w.WNMessages.post('a', 'first'); w.WNMessages.post('b', 'second'); w.WNMessages.post('a', 'first again');
  assert.strictEqual(JSON.stringify(w.WNMessages.rows().map(r => r.id + ':' + r.text)), JSON.stringify(['a:first again', 'b:second']));
  w.document.dispatchEvent(new w.CustomEvent('wn-message', { detail: { source: 'games', text: 'games are down', kind: 'warn' } }));
  assert.strictEqual(w.WNMessages.rows()[0].id, 'games');
  w.document.getElementById('jsonProgress').textContent = 'JSON ready'; await new Promise(r => setTimeout(r, 300));
  assert.ok(w.WNMessages.rows().some(r => r.id === 'jsonProgress' && r.text === 'JSON ready'));
  assert.ok(w.document.body.classList.contains('msgwin-on'));
});

test('V5 school door: set() slides to open / shut, html gets door-open and --door-p', async () => {
  const d = dom(), w = d.window; load(w, 'js/school-door.js'); w.SchoolDoor.init();
  w.SchoolDoor.set(true); await new Promise(r => setTimeout(r, 700));
  assert.strictEqual(w.SchoolDoor.position(), 1); assert.match(w.document.documentElement.className, /door-open/);
  w.SchoolDoor.set(false); await new Promise(r => setTimeout(r, 700));
  assert.strictEqual(w.SchoolDoor.position(), 0); assert.doesNotMatch(w.document.documentElement.className, /door-open/);
});

test('V5 shipped page: tab text, buttons moved, no speaker icon, pull-progress line switched off', () => {
  const h = html.replace(/<!--[\s\S]*?-->/g, '');
  assert.match(h, /<span class="bm-text">School Login<\/span>/);
  assert.ok(h.indexOf('id="jsonTransBtn"') < h.indexOf('id="progressBar"'), 'JSON buttons are above the player');
  assert.doesNotMatch(h, />\s*🔊 Check voices/);
  const app = fs.readFileSync(path.join(STATIC, 'js/app.js'), 'utf8');
  assert.doesNotMatch(app.replace(/\/\*[\s\S]*?\*\//g, ''), /Pulling the whole PDF/);
});

test('V5 gold sequence: Analyze puts seq-run on the row', () => {
  const d = new JSDOM('<body><div id="analyzeRow"><button id="analyzeBtn"></button></div></body>', { runScripts: 'outside-only' }), w = d.window;
  load(w, 'js/v5-ui.js'); w.V5UI.goldSequence(); w.document.getElementById('analyzeBtn').click();
  assert.match(w.document.getElementById('analyzeRow').className, /seq-run/);
});
