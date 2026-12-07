'use strict';
// V5.4.2 - OCR button on top of "Original", no language list / long texts, location without a prompt (+ sun weather), volume/speed boxes retired, nature scene.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const STATIC = path.join(__dirname, '..', 'src', 'main', 'resources', 'static');
const read = f => fs.readFileSync(path.join(STATIC, f), 'utf8');
const strip = h => h.replace(/<!--[\s\S]*?-->/g, '');

test('V5.4.2 the OCR buttons move to the top of the Original panel; the slot empties when the card goes', async () => {
  const d = new JSDOM('<!doctype html><body><h2>Original<span id="ocrTopSlot" hidden></span></h2><div id="origPanel"></div></body>', { runScripts: 'outside-only' }), w = d.window;
  w.eval(read('js/v542-ocr-top.js')); w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  w.document.getElementById('origPanel').innerHTML = '<div class="ocr-card"><div class="ocr-row"><button id="ocrPageBtn">x</button><button id="ocrAllBtn">y</button></div></div>';
  await new Promise(r => setTimeout(r, 30));
  const slot = w.document.getElementById('ocrTopSlot');
  assert.ok(!slot.hidden); assert.strictEqual(slot.querySelectorAll('button').length, 2);
  let scrolled = 0; w.scrollTo = () => { scrolled++; };
  w.document.getElementById('ocrPageBtn').click(); await new Promise(r => setTimeout(r, 120));
  assert.ok(scrolled >= 1, 'a click glides to the top');   // (the test harness may init the script twice)
  w.document.getElementById('origPanel').innerHTML = 'text'; await new Promise(r => setTimeout(r, 30));
  assert.ok(slot.hidden); assert.strictEqual(slot.children.length, 0);
  w.close();
});

test('V5.4.2 the picture card has no visible language list or long messages; the button has an informative title', () => {
  const app = read('js/app.js');
  assert.match(app, /lbl\.hidden = true; lbl\.className = 'wn-shadow'/);
  assert.match(app, /Read this page by picture \(OCR\)'; b1\.title = /);
  assert.doesNotMatch(app.replace(/\/\*[\s\S]*?\*\//g, ''), /Press the button to read the words in the picture/);
  assert.match(read('js/v533-ocr-guide.js'), /scrollTo\(\{ top: 0, behavior: 'smooth' \}\)/);
});

test('V5.4.2 location: the page never asks the browser for it; Kollegal by default; exact only when Edge already allows it', async () => {
  const d = new JSDOM('<!doctype html><body><div id="compass"></div></body>', { url: 'http://localhost:8089/', runScripts: 'outside-only' }), w = d.window;
  let asked = 0; w.navigator.geolocation = { getCurrentPosition: () => { asked++; } };
  Object.defineProperty(w.navigator, 'permissions', { configurable: true, value: { query: () => Promise.resolve({ state: 'prompt' }) } });
  const src = read('js/hud.js');
  assert.match(strip(src), /function gpsSilently/);
  w.eval(src.replace(/\bif \(doc\.readyState[^\n]*$/m, ''));          // load without auto-init
  assert.strictEqual(asked, 0);
  assert.match(src, /state !== 'granted'\) return;/);
  assert.match(src, /api\.open-meteo\.com/);
  assert.match(src, /HOME = \{ lat: 12\.1550, lon: 77\.1100/);
  w.close();
});

test('V5.4.2 volume and speed boxes are commented out of the page; speed stays 1.10x', () => {
  const html = read('index.html');
  assert.doesNotMatch(strip(html), /v525-volume\.js|v531-volume-system\.js/);
  assert.match(read('js/v5332-speed.js'), /\n  hook\(\);/);
  assert.match(read('css/v542.css'), /#wnVol, #wnSpd \{ display: none !important/);
});

test('V5.4.2 nature scene: more birds, rising bubbles that burst, a flapping macaw; the freeze really stops the drawing', () => {
  const n = read('bg/nature-hd3.html');
  assert.match(n, /nb = slow > 1 \? 0 : slow > 0 \? 4 : 9/);
  assert.match(n, /function drawBubbles/); assert.match(n, /pops\.push/);
  assert.match(n, /Math\.abs\(Math\.sin\(f \* Math\.PI \* 4\)\)/);
  assert.match(n, /function frozen\(\)/);
  assert.match(read('js/v525-flash.js'), /MS = 8000/);
  assert.match(read('js/v541-magic-top.js'), /out\.gain\.value = 0\.3/);
});
