'use strict';
// V5.4.1 - magic top bar, 8-second flash message panel, removed buttons / bars, darker Analyze block, version.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const STATIC = path.join(__dirname, '..', 'src', 'main', 'resources', 'static');
const read = f => fs.readFileSync(path.join(STATIC, f), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));

function topbar() {
  const d = new JSDOM('<!doctype html><body><header class="topbar" id="top"><div class="hud"><div class="compass" id="compass"></div></div>' +
    '<div class="gamesbox"><span data-wn-logo-top></span><button id="stOpen">Screen</button><a id="voiceDoctorBtn" role="button">Check voices</a>' +
    '<select id="gamesSel"><option>g</option></select><button id="msgTopBtn">Messages</button><button id="darclChip">DARCL</button><button id="logCheckBtn">Log check</button></div></header>' +
    '<div class="page"><main class="shell"></main></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = d.window; w.eval(read('js/v541-magic-top.js')); w.document.dispatchEvent(new w.Event('DOMContentLoaded')); return w;
}

test('V5.4.1 Screen / Check voices / DARCL go into the hidden magic slots before Games; Messages is removed', () => {
  const w = topbar(), $ = id => w.document.getElementById(id);
  const slots = $('wnMagicSlots'); assert.ok(slots);
  assert.deepStrictEqual([...slots.children].map(c => c.id), ['stOpen', 'voiceDoctorBtn', 'darclChip']);
  assert.strictEqual(slots.nextElementSibling.id, 'gamesSel');
  assert.strictEqual($('msgTopBtn'), null);
  assert.ok($('logCheckBtn'), 'Log check stays');
  w.close();
});

test('V5.4.1 hovering Games shows the magic (gas box inside the top bar); moving off hides it', async () => {
  const w = topbar(), $ = id => w.document.getElementById(id), bar = w.document.querySelector('header.topbar');
  $('gamesSel').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  assert.ok(w.WNMagicTop.isOn()); assert.match(bar.className, /wn-magic-on/);
  const gas = $('wnMagicGas'); assert.ok(gas); assert.strictEqual(gas.parentNode, bar, 'the gas lives INSIDE the top bar (clipped by it)');
  // moving onto a magic button keeps it
  $('stOpen').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })); await wait(600);
  assert.ok(w.WNMagicTop.isOn());
  // moving away hides it
  w.document.querySelector('main').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })); await wait(600);
  assert.ok(!w.WNMagicTop.isOn()); assert.doesNotMatch(bar.className, /wn-magic-on/);
  // Log check calls it too
  $('logCheckBtn').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  assert.ok(w.WNMagicTop.isOn());
  w.close();
});

test('V5.4.1 the gas is clipped to the bar (overflow hidden, no pointer events) and the slots are invisible until the magic is on', () => {
  const css = read('css/v541.css');
  assert.match(css, /#wnMagicGas \{[^}]*position: absolute;[^}]*overflow: hidden;[^}]*pointer-events: none/);
  assert.match(css, /\.wn-magic-slots > \* \{[^}]*visibility: hidden/);
  assert.match(css, /header\.topbar\.wn-magic-on \.wn-magic-slots > \* \{[^}]*visibility: visible/);
});

function msgDom() {
  const d = new JSDOM('<!doctype html><body><div class="page"><main class="shell"><button id="playBtn">Play</button><span id="status"></span><div id="pageLinks"><button>3</button></div></main></div><div id="notice" hidden></div></body>',
    { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = d.window; w.eval(read('js/msg-window.js')); w.document.dispatchEvent(new w.Event('DOMContentLoaded')); return w;
}

test('V5.4.1 the message panel is hidden until a button is pressed, then flashes; a status line alone never opens it', async () => {
  const w = msgDom(), $ = id => w.document.getElementById(id);
  const win = $('msgWin'); assert.ok(win); assert.ok(win.hidden, 'hidden at start');
  $('status').textContent = 'Reading page 2'; await wait(300);
  assert.ok(win.hidden, 'status lines are quiet');
  $('playBtn').click();
  assert.ok(!win.hidden); assert.match(win.textContent, /Play pressed/);
  assert.doesNotMatch(win.textContent, /Reading page 2/, 'only the messages of this flash');
  assert.strictEqual(w.WNMessages.FLASH_MS, 8000);
  w.document.querySelector('#pageLinks button').click();
  assert.match(win.textContent, /Page 3 chosen/);
  win.querySelector('.mw-close').click();
  assert.ok(win.hidden, 'X bursts it away at once');
  $('playBtn').click(); assert.ok(!win.hidden, 'the same button again flashes again');
  w.close();
});

test('V5.4.1 a message with an action (the Sanskrit suggestion) runs it when clicked', () => {
  const w = msgDom(); let done = 0;
  w.document.dispatchEvent(new w.CustomEvent('wn-message', { detail: { source: 'coastal-suggest', text: 'This PDF looks like Sanskrit. Click this message', kind: 'act', action: () => done++ } }));
  const row = w.document.querySelector('#msgWin .mw-row.mw-click'); assert.ok(row);
  row.click(); assert.strictEqual(done, 1);
  assert.ok(w.document.getElementById('msgWin').hidden);
  w.close();
});

test('V5.4.1 page: version 5.4.1, new css/js loaded last, nature buttons + Sanskrit bar hidden, darker Analyze block, sounds off', () => {
  const html = read('index.html');
  assert.match(html, /Version 5\.4\.\d+</);   // V5.4.2: the page now says 5.4.2
  assert.match(html, /css\/v541\.css/); assert.match(html, /js\/v541-magic-top\.js/);
  const css = read('css/v541.css');
  assert.match(css, /#stSound, #stPlay[^{]*\{ display: none !important; \}/);
  assert.match(css, /#coastalBar[^{]*\{ display: none !important; \}/);
  assert.match(css, /section\.panel\.compact \{[^}]*rgba\(14, 62, 112/);
  assert.match(read('js/screen-theme.js'), /\n  sound\.on = false;/);
  assert.match(read('js/v525-flash.js'), /var MS = 8000/);
});
