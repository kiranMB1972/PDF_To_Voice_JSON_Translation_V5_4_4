'use strict';
// V5.2.5 round 2 - volume bar, swish sound, Nature screen as a window background, look rules, single-window guards. Same file in the school and PV editions.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), STATIC = path.join(ROOT, 'src', 'main', 'resources', 'static');
const read = f => fs.readFileSync(path.join(STATIC, f), 'utf8');

function dom() {
  const d = new JSDOM('<!doctype html><body><aside id="schoolPanel"><div class="bm-wrap"><button id="schoolTab" class="school-tab" aria-expanded="false"></button></div></aside></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
  return d;
}

test('V5.2.5b the volume bar is built under the School Login bookmark and scales speech', () => {
  const d = dom(), w = d.window, spoken = [];
  w.speechSynthesis = { speak: u => spoken.push(u.volume) };
  w.eval(read('js/v525-volume.js')); w.WNVolume.init();
  const bar = w.document.querySelector('.bm-wrap #wnVol'); assert.ok(bar, 'bar inside .bm-wrap');
  assert.strictEqual(bar.getAttribute('role'), 'slider');
  w.WNVolume.set(0.5); w.speechSynthesis.speak({ volume: 0.8 });
  assert.ok(Math.abs(spoken[0] - 0.4) < 1e-9, 'utterance volume 0.8 x master 0.5 = 0.4, got ' + spoken[0]);
  w.WNVolume.set(0); w.speechSynthesis.speak({ volume: 1 }); assert.strictEqual(spoken[1], 0);
  w.WNVolume.set(1.7); assert.strictEqual(w.WNVolume.level(), 1, 'clamped');
  w.close();
});

test('V5.2.5b the swish plays only after the page was used and is very quiet', () => {
  const d = dom(), w = d.window; let made = 0, peak = 0;
  const node = () => ({ connect() {}, start() {}, stop() {}, type: '', Q: {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    buffer: null, gain: { setValueAtTime() {}, linearRampToValueAtTime(v) { peak = Math.max(peak, v); }, exponentialRampToValueAtTime() {} } });
  w.AudioContext = function () { made++; this.state = 'running'; this.sampleRate = 8000; this.currentTime = 0; this.destination = {};
    this.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(n) }); this.createBufferSource = node; this.createBiquadFilter = node; this.createGain = node; };
  w.eval(read('js/v525-swish.js'));
  w.WNSwish.swish(true); assert.strictEqual(made, 0, 'silent in the first 2.5 s (page not used yet)');
  const real = w.Date.now; w.Date.now = () => real() + 3000;
  w.WNSwish.swish(true); assert.strictEqual(made, 1); assert.ok(peak > 0 && peak <= 0.04, 'very soft: ' + peak);
  w.close();
});

test('V5.2.5b choosing a Nature screen no longer takes over the window', () => {
  const d = dom(), w = d.window; w.document.body.className = '';
  w.document.body.insertAdjacentHTML('beforeend', '<section id="stPanel" hidden></section><select id="stMode"><option value="classic">c</option><option value="nature">n</option></select><button id="stPlay"></button>');
  const sel = w.document.getElementById('stMode'), panel = w.document.getElementById('stPanel'), btn = w.document.getElementById('stPlay');
  let toggled = 0; btn.onclick = () => { toggled++; w.document.body.className = w.document.body.className.replace(/\s*st-play/g, ''); };
  sel.onchange = function () { panel.hidden = true; w.document.body.className += ' st-play'; };          // what screen-theme.js does
  w.eval(read('js/v525-nature.js')); w.WNNature.wrap(sel); sel.value = 'nature'; sel.onchange();
  assert.ok(!/st-play/.test(w.document.body.className), 'full-screen play mode is switched off again');
  assert.strictEqual(panel.hidden, false); assert.strictEqual(toggled, 1);
  w.close();
});

test('V5.2.5b look rules: wide scroll bar, hidden voice text, metal strips, still Nature backdrop; page links the new files', () => {
  const css = read('css/v525-look.css'), html = read('index.html');
  assert.match(css, /::-webkit-scrollbar[^{]*\{\s*width:\s*22px/);
  assert.match(css, /#voiceInfo[^{]*\{\s*display:\s*none\s*!important/);
  assert.match(css, /\.hero h1\.gold-3d/); assert.match(css, /\.school-tab\s*\{/); assert.match(css, /html\.st-nature\.wn-saver-off/);
  ['css/v525-look.css', 'js/v525-volume.js', 'js/v525-swish.js', 'js/v525-nature.js'].forEach(f => assert.ok(html.indexOf(f) > 0, f + ' linked'));
  // OLD V5.2.6: assert.match(html, /Version\s*5\.2\.6/);
  assert.match(html, /Version\s*5\.(3|4)/);   // V5.3 (V5.4: also 5.4)
});

test('V5.2.5b one Edge window only: launchers and the robot check for an open window', () => {
  const bat = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  ['Application_run.bat', 'Application_run_with_RabbitMQ.bat', 'open 8089PortBrowserWindow.bat'].forEach(f => assert.match(bat(f), /Edge_Window_Open\.ps1/, f));
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts', 'Edge_Window_Open.ps1')));
  assert.match(bat('Run_All.bat'), /rem OLD V5\.1\.0:.*Edge language packs/);
  assert.match(bat('robot/src/com/org/robot/Robot.java'), /edgeWindowOpen\(\)/);
});

test('V5.2.5b Analyze is locked only by a visible, running translate button', () => {
  assert.match(read('js/v501-ops.js'), /function shown\(id\)/);
});
