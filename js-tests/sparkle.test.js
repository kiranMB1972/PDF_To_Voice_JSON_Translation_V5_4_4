const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const Sparkle = require('../src/main/resources/static/student/sparkle.js');
const STATIC = path.join(__dirname, '../src/main/resources/static');

function page(opts = {}) {
  const dom = new JSDOM('<!doctype html><body><button id="b">Go</button><button id="off" data-sparkle="off">x</button><button id="big" data-sparkle="big">y</button><button id="d" disabled>z</button></body>', { url: 'http://localhost/', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = q => ({ matches: !!opts.reduce && /reduce/.test(q) });
  const timers = []; let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const sp = Sparkle.create({ document: w.document, window: w, random: rnd, setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; } });
  return { w, d: w.document, sp, timers, runTimers: () => { while (timers.length) timers.shift().f(); } };
}
const click = (w, el, x, y) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));

test('a burst creates stars, firecracker streaks and a flash ring that never block clicks', () => {
  const p = page(); const n = p.sp.burst(120, 80);
  assert.ok(n >= 19, 'particles: ' + n);
  const layer = p.d.getElementById('sparkLayer');
  assert.strictEqual(layer.getAttribute('aria-hidden'), 'true');
  assert.ok(layer.querySelectorAll('.spark.star').length >= 12); assert.ok(layer.querySelectorAll('.spark.streak').length >= 6); assert.strictEqual(layer.querySelectorAll('.spark.ring').length, 1);
  const s = layer.querySelector('.spark.star'); assert.strictEqual(s.style.left, '120px'); assert.strictEqual(s.style.top, '80px'); assert.ok(s.style.getPropertyValue('--dx') && s.style.getPropertyValue('--dy'));
  const css = fs.readFileSync(path.join(STATIC, 'student/student.css'), 'utf8');
  assert.match(css, /#sparkLayer \{[^}]*pointer-events: none/); assert.match(css, /\.spark \{[^}]*pointer-events: none/);
});

test('every particle removes itself when its animation is over', () => {
  const p = page(); p.sp.burst(50, 50, { big: true });
  assert.ok(p.sp.live > 30);
  p.runTimers();                                                    // includes the delayed second crack, which creates more particles
  p.runTimers();
  assert.strictEqual(p.sp.live, 0); assert.strictEqual(p.d.querySelectorAll('.spark').length, 0);
});

test('a big burst is larger and cracks a second time', () => {
  const a = page(), b = page();
  const small = a.sp.burst(10, 10), big = b.sp.burst(10, 10, { big: true });
  assert.ok(big > small * 1.8, big + ' vs ' + small);
  assert.ok(b.timers.some(t => t.ms === 220), 'the second pop is scheduled');
});

test('reduce motion: no particles at all', () => {
  const p = page({ reduce: true });
  assert.strictEqual(p.sp.burst(5, 5), 0); p.sp.celebrate(); p.runTimers();
  assert.strictEqual(p.d.querySelectorAll('.spark').length, 0);
  assert.match(fs.readFileSync(path.join(STATIC, 'student/student.css'), 'utf8'), /prefers-reduced-motion[^}]*\{[^}]*\.spark/s);
});

test('the Sparkles switch is remembered and silences everything', () => {
  const p = page(); assert.strictEqual(p.sp.enabled, true);
  p.sp.setEnabled(false); assert.strictEqual(p.w.localStorage.getItem('student.sparkles'), 'off'); assert.strictEqual(p.sp.burst(1, 1), 0);
  const q = Sparkle.create({ document: p.d, window: p.w }); assert.strictEqual(q.enabled, false, 'remembered after a reload');
  p.sp.setEnabled(true); assert.ok(p.sp.burst(1, 1) > 0);
});

test('never more than the cap of particles on screen', () => {
  const p = page(); for (let i = 0; i < 40; i++) p.sp.burst(i, i, { big: true });
  assert.ok(p.sp.live <= 140, 'live: ' + p.sp.live); assert.ok(p.d.querySelectorAll('.spark').length <= 140);
});

test('attach(): buttons sparkle where they were pressed; disabled, data-sparkle=off and the toggle do not; big ones pop bigger', () => {
  const p = page(); p.sp.attach(p.d);
  click(p.w, p.d.getElementById('b'), 200, 150);
  const first = p.d.querySelector('.spark.star'); assert.strictEqual(first.style.left, '200px'); assert.strictEqual(first.style.top, '150px');
  const normal = p.sp.bursts; assert.strictEqual(normal, 1);
  click(p.w, p.d.getElementById('off'), 1, 1); click(p.w, p.d.getElementById('d'), 1, 1); assert.strictEqual(p.sp.bursts, 1);
  const before = p.d.querySelectorAll('.spark').length; p.runTimers(); p.runTimers();
  click(p.w, p.d.getElementById('big'), 300, 100); assert.ok(p.d.querySelectorAll('.spark').length > before, 'bigger than the first');
});

test('a key press on a button (no pointer position) sparkles from the middle of the button', () => {
  const p = page(); p.sp.attach(p.d);
  const b = p.d.getElementById('b'); b.getBoundingClientRect = () => ({ left: 100, top: 40, width: 60, height: 20 });
  click(p.w, b, 0, 0);
  const s = p.d.querySelector('.spark.star'); assert.strictEqual(s.style.left, '130px'); assert.strictEqual(s.style.top, '50px');
});

test('celebrate(): several staggered big bursts', () => {
  const p = page(); p.sp.celebrate(4);
  assert.strictEqual(p.timers.length, 4);
  p.timers.slice().forEach(t => t.f());
  assert.ok(p.sp.bursts >= 4);
});

test('the student page loads the animation and the toggle is a real, labelled button', () => {
  const html = fs.readFileSync(path.join(STATIC, 'student/index.html'), 'utf8');
  assert.match(html, /<script src="sparkle\.js"><\/script>/); assert.match(html, /id="goBtn" class="big go" data-sparkle="big"/);
  const js = fs.readFileSync(path.join(STATIC, 'student/student.js'), 'utf8');
  assert.match(js, /id: 'sparkToggle'/); assert.match(js, /spark\.celebrate\(4\)/); assert.match(js, /classList\.add\('shake'\)/);
});
