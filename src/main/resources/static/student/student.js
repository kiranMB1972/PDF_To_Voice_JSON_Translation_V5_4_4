/* Student screen - a friendly front door for the children (Admin keeps the main screen and the Admin Console).
   Uses the same secure School API as the rest of the app (login, tests, PDFs, live class, games, marks); nothing here can see answers or other children's data. */
(function (root) {
  'use strict';
  var S = root.School, el = S.el, doc = root.document, $ = function (id) { return doc.getElementById(id); };
  var LANGS = [['kn', 'ಕನ್ನಡ', 'Kannada'], ['ta', 'தமிழ்', 'Tamil'], ['te', 'తెలుగు', 'Telugu'], ['ml', 'മലയാളം', 'Malayalam'], ['ur', 'اردو', 'Urdu'], ['hi', 'हिन्दी', 'Hindi'], ['mr', 'मराठी', 'Marathi'], ['en', 'English', 'English']];
  var GAMES = [['math-sprint', '➕', 'Math Sprint', '60 seconds of quick sums'], ['memory-match', '🧠', 'Memory Match', 'Find the pairs'], ['word-unscramble', '🔤', 'Word Fix', 'Put the letters in order'], ['quiz-blitz', '⚡', 'Quiz Blitz', 'Fast questions']];
  var me = null, lang = 'kn';
  var spark = root.Sparkle ? root.Sparkle.create() : { celebrate: function () { }, attach: function () { }, setEnabled: function () { }, burst: function () { }, enabled: false };
  try { lang = root.localStorage.getItem('student.lang') || 'kn'; } catch (e) { /* private mode */ }

  /* ---------- friendly words: no codes, no scary cards */
  function friendly(err) {
    var j = err && err.json, code = j && j.code, st = err && err.status;
    if (code === 'LOGIN_FAILED') return 'Oops! The name or the secret word is not right. Look carefully and try again. 🙂';
    if (code === 'TOO_MANY_ATTEMPTS') return 'That was a lot of tries. Please wait a little, then ask your teacher to help you. 🤗';
    if (code === 'ACCOUNT_DISABLED') return 'Your login is switched off for now. Please ask your teacher. 🤗';
    if (code === 'WRONG_PORTAL') return 'This door is for children. Teachers: please use the Admin screen on the main page. 👩‍🏫';
    if (code === 'SCHOOL_DB_OFFLINE' || st === 503) return 'The school computer is taking a nap. 😴 Please wait a moment and press the button again.';
    if (code === 'TEST_NOT_OPEN') return 'This test is not open today. Come back on the test day! 📅';
    if (st === 401) return 'Please log in again. 🔑';
    if (!st) return 'I cannot reach the school computer. Is the internet on? 📡 Try again in a moment.';
    return 'Something did not work. Please try again, or ask your teacher. 🤗';
  }
  function say(node, text, good) { node.hidden = false; node.className = 'bubble' + (good ? ' good' : ''); node.textContent = text; }

  /* ---------- login */
  function showLogin(j) {
    me = null; $('top').hidden = true; $('homeCard').hidden = true; $('loginCard').hidden = false;
    $('schoolTitle').textContent = (j && j.schoolName) || 'My School';
    $('uPass').value = '';
  }
  function login() {
    var msg = $('loginMsg'), u = $('uName').value.trim(), p = $('uPass').value;
    if (!u || !p) { say(msg, 'Please type your name and your secret word. ✍️'); return; }
    $('goBtn').disabled = true; say(msg, 'Opening the door... 🚪', true);
    S.login(u, p, 'STUDENT').then(function (j) { $('goBtn').disabled = false; msg.hidden = true; spark.celebrate(4); enter(j); })
      .catch(function (e) { $('goBtn').disabled = false; say(msg, friendly(e)); var c = $('loginCard'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); });
  }
  function enter(j) {
    me = j; $('loginCard').hidden = true; $('top').hidden = false; $('homeCard').hidden = false;
    $('helloName').textContent = 'Hello, ' + (j.name || j.username) + '! 👋';
    $('helloClass').textContent = j.classLevel ? 'Class ' + j.classLevel : '';
    if (j.mustChangePassword) secret(true); else home();
  }

  /* ---------- home */
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function mount(title, content, withBack) {
    var box = $('homeCard'); clear(box);
    var card = el('div', { class: 'card' }, [
      withBack ? el('p', null, [el('button', { type: 'button', class: 'back small', text: '⬅ Back', onclick: home })]) : null,
      title ? el('h2', { text: title }) : null, content]);
    box.appendChild(card); try { root.scrollTo(0, 0); } catch (e) { /* jsdom */ }
  }
  function tile(ico, label, sub, fn, extra) {
    return el('button', { type: 'button', class: 'tile', onclick: fn }, [el('span', { class: 'ico', text: ico, 'aria-hidden': 'true' }), el('span', { text: label }), sub ? el('small', { text: sub }) : null, extra || null]);
  }
  function langChips(onChange) {
    var wrap = el('div', { class: 'langs', role: 'group', 'aria-label': 'Choose the language to listen in' });
    LANGS.forEach(function (l) {
      var b = el('button', { type: 'button', class: 'lang', lang: l[0], text: l[1], title: l[2], 'aria-pressed': String(l[0] === lang), onclick: function () {
        lang = l[0]; try { root.localStorage.setItem('student.lang', lang); } catch (e) { /* ignore */ }
        Array.prototype.forEach.call(wrap.children, function (c) { c.setAttribute('aria-pressed', String(c === b)); });
        if (onChange) onChange(lang);
      } });
      wrap.appendChild(b);
    });
    return wrap;
  }
  function home() {
    S.api('GET', '/school/api/student/home').then(function (h) {
      var open = (h.tests || []).filter(function (t) { return t.status === 'OPEN' || t.status === 'IN_PROGRESS'; }).length;
      var grid = el('div', { class: 'tiles' }, [
        tile('📖', 'My books', (h.materials || 0) + ' to read and listen', books),
        tile('📝', 'My tests', open ? open + ' ready today!' : 'See my tests', tests),
        tile('🎥', 'Live class', h.liveActive ? 'My teacher is live now!' : 'Join when it starts', function () { go('/school/live.html', 'schoollive', 1180, 820); }, h.liveActive ? el('span', { class: 'dot', text: '● LIVE' }) : null),
        tile('🎮', 'Games', 'Play and learn', games),
        tile('⭐', 'My marks', 'See how I did', marks),
        tile('🔑', 'My secret word', 'Change it', function () { secret(false); })]);
      mount(null, el('div', null, [el('h2', { text: 'I want to listen in:' }), langChips(), grid]), false);
    }).catch(function (e) { problem(e); });
  }
  function go(url, name, w, h) { S.popout(url, name, w, h); }
  function problem(e) {
    if (e && e.status === 401) { showLogin(null); say($('loginMsg'), 'Please log in again. 🔑'); return; }
    mount('Oh no!', el('p', { class: 'bubble', text: friendly(e) }), true);
  }

  /* ---------- my books: Listen opens the reader in the chosen South Indian language */
  function books() {
    S.api('GET', '/school/api/student/materials').then(function (list) {
      var box = el('div', { class: 'list' });
      list.forEach(function (m) {
        box.appendChild(el('div', { class: 'item' }, [el('div', null, [el('b', { text: '📘 ' + m.title }), el('small', { text: m.subject + (m.targetStudentId ? ' • for me' : '') })]),
          el('div', { class: 'acts' }, [
            el('button', { type: 'button', class: 'small', text: '🔊 Listen', onclick: function () { go('/?material=' + m.id + '&lang=' + encodeURIComponent(lang) + '&kid=1', 'schoolreader', 1200, 860); } }),
            el('button', { type: 'button', class: 'small back', text: '👀 Read', onclick: function () { go('/school/files/material/' + m.id, 'schoolpdf', 1000, 800); } })])]));
      });
      if (!list.length) box.appendChild(el('p', { class: 'empty', text: 'No books yet. Your teacher will add some soon! 📚' }));
      mount('My books', el('div', null, [el('p', { text: 'Listen in:' }), langChips(), box]), true);
    }).catch(problem);
  }

  /* ---------- my tests */
  function tests() {
    S.api('GET', '/school/api/student/home').then(function (h) {
      var box = el('div', { class: 'list' });
      (h.tests || []).forEach(function (t) {
        var acts = [];
        if (t.status === 'OPEN' || t.status === 'IN_PROGRESS') acts.push(el('button', { type: 'button', class: 'small', text: t.status === 'IN_PROGRESS' ? '▶ Keep going' : '▶ Start', onclick: function () { go('/school/test.html?id=' + t.id, 'schooltest', 1000, 800); } }));
        if (t.status === 'DONE') acts.push(el('button', { type: 'button', class: 'small back', text: '⭐ ' + t.score + ' / ' + t.total, onclick: function () { go('/school/test.html?id=' + t.id + '&result=1', 'schooltest', 1000, 800); } }));
        var word = { OPEN: 'Ready today', IN_PROGRESS: 'Started', DONE: 'Finished', UPCOMING: 'Coming soon', MISSED: 'Missed' }[t.status] || t.status;
        box.appendChild(el('div', { class: 'item' }, [el('div', null, [el('b', { text: '📝 ' + t.title }), el('small', { text: t.subject + ' • ' + t.dateDMY + ' • ' + t.durationMinutes + ' minutes' }), el('span', { class: 'pill ' + t.status, text: word })]), el('div', { class: 'acts' }, acts)]));
      });
      if (!(h.tests || []).length) box.appendChild(el('p', { class: 'empty', text: 'No tests for you right now. Enjoy! 🎈' }));
      mount('My tests', box, true);
    }).catch(problem);
  }

  /* ---------- games */
  function games() {
    var box = el('div', { class: 'list' });
    GAMES.forEach(function (g) {
      box.appendChild(el('div', { class: 'item' }, [el('div', null, [el('b', { text: g[1] + ' ' + g[2] }), el('small', { text: g[3] })]),
        el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'small', text: '▶ Play', onclick: function () { go('/school/games/' + g[0] + '.html', 'game-' + g[0], 980, 820); } })])]));
    });
    mount('Games', box, true);
  }

  /* ---------- my marks */
  function marks() {
    S.api('GET', '/school/api/student/results').then(function (list) {
      var box = el('div', { class: 'list' });
      list.forEach(function (r) {
        var pct = r.total ? Math.round(100 * r.score / r.total) : 0, stars = pct >= 90 ? 5 : pct >= 75 ? 4 : pct >= 60 ? 3 : pct >= 40 ? 2 : 1;
        box.appendChild(el('div', { class: 'item' }, [el('div', null, [el('b', { text: r.title }), el('small', { text: r.subject + ' • ' + r.date })]),
          el('div', null, [el('b', { text: r.score + ' / ' + r.total }), el('span', { class: 'stars', 'aria-label': stars + ' stars', text: '⭐'.repeat(stars) })])]));
      });
      if (!list.length) box.appendChild(el('p', { class: 'empty', text: 'No marks yet. Your first test will show up here! 🌟' }));
      mount('My marks', box, true);
    }).catch(problem);
  }

  /* ---------- my secret word */
  function secret(first) {
    var o = el('input', { type: 'password', id: 'oldPw', placeholder: 'my old secret word', autocomplete: 'current-password' }), n = el('input', { type: 'password', id: 'newPw', placeholder: 'my new secret word (6 or more)', autocomplete: 'new-password' });
    var msg = el('p', { class: 'bubble', hidden: true, role: 'alert' });
    var form = el('div', null, [first ? el('p', { class: 'lead', text: 'Please make your own secret word. Only you should know it! 🤫' }) : null,
      el('label', { for: 'oldPw', text: 'My old secret word' }), o, el('label', { for: 'newPw', text: 'My new secret word' }), n,
      el('button', { type: 'button', class: 'big go', text: 'Save my new secret word ✅', onclick: function () {
        if ((n.value || '').length < 6) { say(msg, 'Your new secret word needs 6 or more letters or numbers. ✍️'); return; }
        S.api('POST', '/school/api/auth/change-password', { oldPassword: o.value, newPassword: n.value }).then(function () { me.mustChangePassword = false; home(); })
          .catch(function (e) { say(msg, e && e.json && /current/i.test(e.message || '') ? 'The old secret word is not right. Try again. 🙂' : friendly(e)); });
      } }), msg]);
    mount('My secret word', form, !first);
  }

  function logout() { S.logout().then(function () { showLogin(null); S.loadMe().then(showLogin); }).catch(function () { showLogin(null); }); }

  function init() {
    spark.attach(doc);
    var tg = el('button', { type: 'button', id: 'sparkToggle', class: 'spark-toggle small back', 'data-sparkle': 'off', 'aria-pressed': String(!!spark.enabled), title: 'Sparkles on / off', text: spark.enabled ? '\u2728 Sparkles: on' : '\u2728 Sparkles: off',
      onclick: function () { spark.setEnabled(!spark.enabled); tg.setAttribute('aria-pressed', String(!!spark.enabled)); tg.textContent = spark.enabled ? '\u2728 Sparkles: on' : '\u2728 Sparkles: off'; if (spark.enabled) spark.burst(tg.getBoundingClientRect().left + 20, tg.getBoundingClientRect().top, { big: true }); } });
    doc.body.appendChild(tg);
    $('goBtn').addEventListener('click', login);
    $('uPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
    $('uName').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('uPass').focus(); });
    $('eyeBtn').addEventListener('click', function () { var p = $('uPass'); p.type = p.type === 'password' ? 'text' : 'password'; });
    $('byeBtn').addEventListener('click', logout);
    S.loadMe().then(function (j) {
      if (j && j.loggedIn && j.role === 'STUDENT') enter(j);
      else showLogin(j);
    }).catch(function () { showLogin(null); say($('loginMsg'), 'I cannot reach the school computer yet. 📡 Please wait a moment and press "Let\'s go!" again.'); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
