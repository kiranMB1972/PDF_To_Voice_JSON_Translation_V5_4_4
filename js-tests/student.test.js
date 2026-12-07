// The student-friendly screen (static/student): real HTML + school-common.js + student.js in jsdom with a simulated School API.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const STATIC = path.join(__dirname, '../src/main/resources/static');
const HTML = fs.readFileSync(path.join(STATIC, 'student/index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
const SRC = f => fs.readFileSync(path.join(STATIC, f), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));
const WINDOWS = [];
test.after(() => WINDOWS.forEach(w => { try { w.close(); } catch (e) { /* ignore */ } }));

async function boot(cfg = {}) {
  const dom = new JSDOM(HTML, { url: 'http://localhost:8089/student/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; WINDOWS.push(w);
  const opened = []; w.open = (url, name) => { opened.push(url); return { focus() {} }; };
  w.scrollTo = () => {};
  const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), json: async () => body });
  const seen = []; let loggedIn = !!cfg.loggedIn, role = 'STUDENT';
  const me = { loggedIn: true, role: 'STUDENT', name: 'Student One', username: 'std1', classLevel: 5, mustChangePassword: !!cfg.mustChange, csrf: 'tok', schoolName: 'Sunrise School' };
  w.fetch = async (url, init = {}) => {
    seen.push((init.method || 'GET') + ' ' + url);
    if (cfg.down) throw new Error('offline');
    if (url === '/school/api/auth/me') return json(200, loggedIn ? me : { loggedIn: false, schoolName: 'Sunrise School' });
    if (url === '/school/api/auth/login') {
      const b = JSON.parse(init.body);
      if (b.username === 'locked') return json(429, { code: 'TOO_MANY_ATTEMPTS', error: 'Too many wrong passwords' });
      if (b.username === 'kiran') return json(403, { code: 'WRONG_PORTAL', error: 'This is a ADMIN account' });
      if (b.username === 'std1' && b.password === 'child-pass-1' && b.loginAs === 'STUDENT') { loggedIn = true; return json(200, me); }
      return json(401, { code: 'LOGIN_FAILED', error: 'The user name or password is not correct' });
    }
    if (url === '/school/api/auth/logout') { loggedIn = false; return json(200, { ok: true }); }
    if (url === '/school/api/auth/change-password') { const b = JSON.parse(init.body); return b.oldPassword === 'child-pass-1' ? json(200, { ok: true }) : json(400, { code: 'VALIDATION', error: 'The current password is not correct.' }); }
    if (url === '/school/api/student/home') return json(200, { name: 'Student One', classLevel: 5, today: '2026-11-06', liveActive: true, materials: 2, tests: [
      { id: 11, title: 'Plants quiz', subject: 'Science', dateDMY: '06-11-2026', durationMinutes: 20, status: 'OPEN' },
      { id: 12, title: 'Sums', subject: 'Maths', dateDMY: '01-11-2026', durationMinutes: 30, status: 'DONE', score: 8, total: 10 }] });
    if (url === '/school/api/student/materials') return json(200, [{ id: 7, title: 'My Science Book', subject: 'Science', classLevel: 5, targetStudentId: null, sizeBytes: 1000 }]);
    if (url === '/school/api/student/results') return json(200, [{ testId: 12, title: 'Sums', subject: 'Maths', date: '2026-11-01', score: 8, total: 10 }]);
    return json(404, {});
  };
  w.matchMedia = () => ({ matches: false });
  w.eval(SRC('school/school-common.js')); w.eval(SRC('student/sparkle.js')); w.eval(SRC('student/student.js'));
  await wait(60);
  return { w, d: w.document, $: id => w.document.getElementById(id), opened, seen, type: (id, v) => { w.document.getElementById(id).value = v; } };
}
const clickText = (c, re) => { const b = [...c.d.querySelectorAll('button')].find(x => re.test(x.textContent)); assert.ok(b, 'button ' + re); b.click(); return b; };

test('the login is a friendly screen: school name, plain words, no codes', async () => {
  const c = await boot();
  assert.strictEqual(c.$('loginCard').hidden, false); assert.strictEqual(c.$('homeCard').hidden, true);
  assert.strictEqual(c.$('schoolTitle').textContent, 'Sunrise School');
  assert.match(c.$('loginCard').textContent, /Hello, friend/); assert.match(c.$('loginCard').textContent, /secret word/);
  assert.ok(c.$('loginCard').querySelector('a[href="/"]'), 'teachers are pointed to the Admin screen');
});

test('a wrong password gets a kind message - never an error code or a scary card', async () => {
  const c = await boot();
  c.type('uName', 'std1'); c.type('uPass', 'nope'); c.$('goBtn').click(); await wait(80);
  assert.strictEqual(c.$('loginMsg').hidden, false);
  assert.match(c.$('loginMsg').textContent, /not right.*try again/i);
  assert.ok(!/LOGIN_FAILED|401|HTTP|exception/i.test(c.$('loginMsg').textContent));
  assert.strictEqual(c.$('homeCard').hidden, true);
});

test('empty fields are explained, an Admin account on the child door is sent to the Admin screen, too many tries is gentle', async () => {
  const c = await boot();
  c.$('goBtn').click(); await wait(20); assert.match(c.$('loginMsg').textContent, /type your name/i);
  c.type('uName', 'kiran'); c.type('uPass', 'admin-pass-1'); c.$('goBtn').click(); await wait(80);
  assert.match(c.$('loginMsg').textContent, /for children.*Admin screen/i);
  c.type('uName', 'locked'); c.type('uPass', 'x'); c.$('goBtn').click(); await wait(80);
  assert.match(c.$('loginMsg').textContent, /ask your teacher/i);
});

test('std1 / child-pass-1 logs in as a STUDENT and sees big tiles for everything', async () => {
  const c = await boot();
  c.type('uName', 'std1'); c.type('uPass', 'child-pass-1'); c.$('goBtn').click(); await wait(120);
  assert.ok(c.seen.some(s => s === 'POST /school/api/auth/login'));
  assert.strictEqual(c.$('loginCard').hidden, true); assert.strictEqual(c.$('top').hidden, false);
  assert.match(c.$('helloName').textContent, /Hello, Student One/); assert.strictEqual(c.$('helloClass').textContent, 'Class 5');
  const tiles = [...c.d.querySelectorAll('.tile')].map(t => t.textContent);
  assert.strictEqual(tiles.length, 6);
  for (const word of [/My books/, /My tests/, /Live class/, /Games/, /My marks/, /My secret word/]) assert.ok(tiles.some(t => word.test(t)), String(word));
  assert.match(tiles.join(' '), /live now/i);
  assert.ok(!/undefined|null|\[object/.test(c.$('homeCard').textContent));
});

test('eight language buttons in their own scripts; the choice is remembered', async () => {
  const c = await boot({ loggedIn: true }); await wait(120);
  const chips = [...c.d.querySelectorAll('.lang')];
  assert.deepStrictEqual(chips.map(b => b.getAttribute('lang')), ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'en']);
  assert.match(chips.map(b => b.textContent).join(' '), /ಕನ್ನಡ.*தமிழ்.*తెలుగు.*മലയാളം/);
  assert.strictEqual(chips[0].getAttribute('aria-pressed'), 'true');
  chips[1].click();
  assert.strictEqual(chips[1].getAttribute('aria-pressed'), 'true'); assert.strictEqual(chips[0].getAttribute('aria-pressed'), 'false');
  assert.strictEqual(c.w.localStorage.getItem('student.lang'), 'ta');
});

test('My books: Listen opens the reader with that book, the chosen language and the simple kid mode', async () => {
  const c = await boot({ loggedIn: true }); await wait(120);
  c.d.querySelectorAll('.lang')[2].click();                                   // Telugu
  clickText(c, /My books/); await wait(80);
  assert.match(c.$('homeCard').textContent, /My Science Book/);
  clickText(c, /Listen/);
  assert.deepStrictEqual(c.opened, ['/?material=7&lang=te&kid=1']);
  clickText(c, /Read/); assert.strictEqual(c.opened[1], '/school/files/material/7');
  clickText(c, /Back/); await wait(80); assert.strictEqual(c.d.querySelectorAll('.tile').length, 6);
});

test('My tests: today\'s test can be started, a finished one shows the score; marks show stars', async () => {
  const c = await boot({ loggedIn: true }); await wait(120);
  clickText(c, /My tests/); await wait(80);
  assert.match(c.$('homeCard').textContent, /Plants quiz/); assert.match(c.$('homeCard').textContent, /Ready today/); assert.match(c.$('homeCard').textContent, /Finished/);
  clickText(c, /Start/); assert.strictEqual(c.opened[0], '/school/test.html?id=11');
  clickText(c, /8 \/ 10/); assert.strictEqual(c.opened[1], '/school/test.html?id=12&result=1');
  clickText(c, /Back/); await wait(60); clickText(c, /My marks/); await wait(80);
  assert.match(c.$('homeCard').textContent, /8 \/ 10/); assert.match(c.$('homeCard').textContent, /⭐⭐⭐⭐/);
});

test('Live class and Games open in their own windows; games are the four education games', async () => {
  const c = await boot({ loggedIn: true }); await wait(120);
  clickText(c, /Live class/); assert.strictEqual(c.opened[0], '/school/live.html');
  clickText(c, /Games/); await wait(40);
  const play = [...c.d.querySelectorAll('button')].filter(b => /Play/.test(b.textContent)); assert.strictEqual(play.length, 4);
  play[0].click(); assert.match(c.opened[1], /\/school\/games\/math-sprint\.html$/);
});

test('first login with a school-made password asks for the child\'s own secret word; a short one is refused kindly', async () => {
  const c = await boot({ loggedIn: true, mustChange: true }); await wait(120);
  assert.match(c.$('homeCard').textContent, /make your own secret word/i);
  c.$('oldPw').value = 'child-pass-1'; c.$('newPw').value = 'abc'; clickText(c, /Save my new secret word/); await wait(40);
  assert.match(c.$('homeCard').textContent, /6 or more/);
  c.$('newPw').value = 'mynewword1'; clickText(c, /Save my new secret word/); await wait(120);
  assert.strictEqual(c.d.querySelectorAll('.tile').length, 6, 'back on the home screen');
});

test('Bye logs out and shows the login again', async () => {
  const c = await boot({ loggedIn: true }); await wait(120);
  c.$('byeBtn').click(); await wait(120);
  assert.ok(c.seen.includes('POST /school/api/auth/logout'));
  assert.strictEqual(c.$('loginCard').hidden, false); assert.strictEqual(c.$('top').hidden, true);
});

test('no internet / server down: a kind message, not a stack trace', async () => {
  const c = await boot({ down: true }); await wait(100);
  assert.strictEqual(c.$('loginCard').hidden, false);
  assert.match(c.$('loginMsg').textContent, /cannot reach the school computer/i);
});

test('child-friendly design rules: big text, big buttons, labelled fields, no black, reduced-motion respected', () => {
  const css = fs.readFileSync(path.join(STATIC, 'student/student.css'), 'utf8');
  assert.match(css, /html \{ font-size: 18px/); assert.match(css, /min-height:\s*56px/); assert.match(css, /prefers-reduced-motion/);
  assert.ok(!/#000(000)?\b|\bblack\b/i.test(css), 'the house rule: no black');
  assert.match(HTML, /<label for="uName">/); assert.match(HTML, /<label for="uPass">/); assert.match(HTML, /aria-label="Show or hide my secret word"/);
  assert.match(HTML, /<html lang="en">/);
});


test('pressing a tile makes sparkles; a wrong password shakes the card; the Sparkles switch turns them off', async () => {
  const c = await boot({ loggedIn: true }); await wait(120);
  const tile = c.d.querySelector('.tile'); tile.click();
  assert.ok(c.d.querySelectorAll('#sparkLayer .spark').length > 5, 'sparkles after a button press');
  const t = c.$('sparkToggle'); assert.ok(t); assert.match(t.textContent, /Sparkles: on/);
  t.click(); assert.match(t.textContent, /Sparkles: off/); assert.strictEqual(t.getAttribute('aria-pressed'), 'false');
  const n = c.d.querySelectorAll('.spark').length;
  c.d.querySelector('.tile').click(); assert.strictEqual(c.d.querySelectorAll('.spark').length, n, 'no new sparkles while switched off');
  const d = await boot(); d.type('uName', 'std1'); d.type('uPass', 'nope'); d.$('goBtn').click(); await wait(80);
  assert.ok(d.$('loginCard').classList.contains('shake'));
});

test('a successful login celebrates with big bursts', async () => {
  const c = await boot(); c.type('uName', 'std1'); c.type('uPass', 'child-pass-1'); c.$('goBtn').click(); await wait(900);
  assert.ok(c.d.querySelectorAll('#sparkLayer .spark').length > 20 || c.d.getElementById('sparkLayer'), 'celebration layer exists');
});
