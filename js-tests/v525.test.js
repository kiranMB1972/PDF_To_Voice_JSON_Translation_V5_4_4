'use strict';
// V5.2.5 - message lane (5 s), retired-button Analyze lock fix, Arebhashe word list. Same file in the school and PV editions.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const STATIC = path.join(__dirname, '..', 'src', 'main', 'resources', 'static');
const read = f => fs.readFileSync(path.join(STATIC, f), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));

function dom(extraHtml) {
  const d = new JSDOM('<!doctype html><body><div class="page"><main class="shell" style="width:600px"></main></div><div id="notice" class="notice vx info" hidden></div>' + (extraHtml || '') + '</body>',
    { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = d.window; w.eval(read('js/v525-flash.js')); return d;
}

test('V5.2.5 a flash card appears in the lane and removes itself after 7 seconds (V5.3.1); the same text twice shows once', async () => {
  const d = dom(); const w = d.window;
  assert.strictEqual(w.WNFlash.MS, 8000);   // V5.4.1: 8 seconds (V5.3.1: 7000, was 5000)
  const c = w.WNFlash.show({ text: 'hello' }); assert.ok(c);
  assert.strictEqual(w.WNFlash.show({ text: 'hello' }), null, 'duplicate within 5 s is ignored');
  assert.strictEqual(w.document.querySelectorAll('.wn-flash').length, 1);
  assert.ok(w.document.getElementById('wnFlashLane'));
  c.close(); await wait(400);
  assert.strictEqual(w.document.querySelectorAll('.wn-flash').length, 0);
  w.close();
});

test('V5.2.5 at most 3 cards at once', () => {
  const w = dom().window;
  for (let i = 0; i < 6; i++) w.WNFlash.show({ text: 'm' + i });
  assert.strictEqual(w.document.querySelectorAll('.wn-flash').length, 3);
  w.close();
});

test('V5.2.5 the shipped page loads the lane + Arebhashe scripts and the version is 5.2.6 (V5.3: 5.3)', () => {
  const html = read('index.html');
  assert.match(html, /js\/v525-flash\.js/); assert.match(html, /js\/v525-arebhashe\.js/); assert.match(html, /css\/v525\.css/);
  // OLD V5.2.6: assert.match(html, /Version 5\.2\.6/);
  assert.match(html, /Version 5\.(3|4)/);   // V5.3 (V5.4: also 5.4)
});

test('V5.2.5 a retired (hidden) "Translate all pages in background" button never counts as a running translation', () => {
  const app = read('js/app.js');
  assert.match(app, /bgBusy: bgRunning\(\)/);
  assert.match(app, /function retired\(b\)/);
  assert.match(read('index.html'), /id="pretransBtn"[^>]*wn-retired[^>]*hidden[^>]*disabled/);
});

test('V5.2.5 Arebhashe: longest phrase first, only with Kannada + the Arebhashe accent', () => {
  const w = new JSDOM('<!doctype html><select id="targetSel"><option value="kn">kn</option></select><select id="accentSel"><option value="arebhashe">a</option></select>', { runScripts: 'outside-only' }).window;
  w.eval(read('js/v525-arebhashe.js'));
  const G = w.ArebhasheGlossary;
  G._build([['ab', 'X'], ['abc', 'Y']]);
  assert.strictEqual(G.swap('abc ab'), 'Y X');
  w.document.getElementById('targetSel').value = 'kn'; w.document.getElementById('accentSel').value = 'arebhashe';
  assert.strictEqual(G.apply({ ok: true, text: 'ab' }).text, 'X');
  assert.strictEqual(G.apply({ ok: true, text: 'ab', same: true }).text, 'ab');
  w.document.getElementById('accentSel').value = 'arebhashe'; w.document.getElementById('targetSel').innerHTML = '<option value="ta" selected>ta</option>';
  assert.strictEqual(G.apply({ ok: true, text: 'ab' }).text, 'ab', 'other languages untouched');
  w.close();
});
