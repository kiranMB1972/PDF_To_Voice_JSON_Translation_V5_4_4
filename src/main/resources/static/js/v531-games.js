/* GAMES V1.0 (V5.3.1) - NEW file. A "Games V1.0" button beside the Entertainment list opens a small window with three BROWSER games for children (plain HTML / JS - no Java applet,
   no plug-in, nothing to install, no server): 1. Typing Racer (a car races as you type a sentence), 2. Akshara Catch (catch the falling letter that is asked for),
   3. Memory Match (find the pairs). Stars and a confetti burst reward every finish.
   PERFORMANCE: nothing runs until a game is opened. Typing Racer and Memory Match only react to clicks / keys; Akshara Catch uses ONE requestAnimationFrame loop that is
   cancelled when the window closes or the tab is hidden. Messages go to the Messages window / activity log through the "wn-message" event. ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, modal = null, body = null, raf = 0, stopFn = null, SENT = [
    'The sun rises in the east.', 'Reading every day makes me smart.', 'Water is precious so save every drop.', 'My teacher helps me learn new words.',
    'A good friend shares and cares.', 'India is a land of many languages.', 'Plants need light and water to grow.', 'Kindness is the best prize.'];
  var LET = { kn: 'ಅ ಆ ಇ ಈ ಉ ಊ ಎ ಏ ಒ ಕ ಗ ಚ ಜ ತ ದ ನ ಪ ಬ ಮ ಯ ರ ಲ ವ ಸ ಹ'.split(' '), hi: 'अ आ इ ई उ ऊ ए ऐ ओ क ग च ज त द न प ब म य र ल व स ह'.split(' '),
              ta: 'அ ஆ இ ஈ உ ஊ எ ஏ ஒ க ங ச ஞ ட ண த ந ப ம ய ர ல வ'.split(' '), te: 'అ ఆ ఇ ఈ ఉ ఊ ఎ ఏ ఒ క గ చ జ త ద న ప బ మ య ర ల వ స హ'.split(' ') };
  function say(t, k) { try { doc.dispatchEvent(new root.CustomEvent('wn-message', { detail: { source: 'games', text: t, kind: k || 'info' } })); } catch (e) { /* optional */ } }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function stars(n) { var s = ''; for (var i = 0; i < 3; i++) s += i < n ? '★' : '☆'; return s; }
  function party() { try { var c = doc.getElementById('gv-card').getBoundingClientRect(); if (root.WNV530 && root.WNV530.confetti) root.WNV530.confetti(c.left + c.width / 2, c.top + c.height / 3, 40); } catch (e) { /* decoration only */ } }
  function stop() { if (raf) { root.cancelAnimationFrame(raf); raf = 0; } if (stopFn) { try { stopFn(); } catch (e) { /* ignore */ } stopFn = null; } }

  function build() {
    if (modal) return;
    modal = el('div', ''); modal.id = 'gv-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-label', 'Games V1.0'); modal.hidden = true;
    var card = el('div', ''); card.id = 'gv-card';
    var bar = el('div', 'gv-bar'), t = el('b', '', '🎮 Games V1.0'), home = el('button', 'gv-btn', 'Menu'), x = el('button', 'gv-btn', '✕');
    home.type = x.type = 'button'; x.setAttribute('aria-label', 'Close games'); home.onclick = menu; x.onclick = close;
    bar.appendChild(t); bar.appendChild(home); bar.appendChild(x);
    body = el('div', 'gv-body'); card.appendChild(bar); card.appendChild(body); modal.appendChild(card); doc.body.appendChild(modal);
    modal.addEventListener('mousedown', function (e) { if (e.target === modal) close(); });
    doc.addEventListener('keydown', function (e) { if (!modal.hidden && (e.key === 'Escape' || e.keyCode === 27)) close(); });
    doc.addEventListener('visibilitychange', function () { if (doc.hidden && raf) { root.cancelAnimationFrame(raf); raf = 0; } });   /* a hidden tab draws nothing */
  }
  function open() { build(); modal.hidden = false; doc.body.classList.add('gv-open'); say('Games V1.0 opened.'); menu(); }
  function close() { stop(); if (modal) modal.hidden = true; doc.body.classList.remove('gv-open'); say('Games V1.0 closed.'); }
  function menu() {
    stop(); body.innerHTML = '';
    body.appendChild(el('p', 'gv-hint', 'Choose a game. Reading, typing and thinking make you stronger!'));
    var row = el('div', 'gv-menu');
    [['🚗 Typing Racer', 'Type the sentence - your car races ahead', typing], ['🪣 Akshara Catch', 'Catch the letter you are asked for', catchGame], ['🃏 Memory Match', 'Find every matching pair', memory]].forEach(function (g) {
      var b = el('button', 'gv-tile'); b.type = 'button'; b.appendChild(el('b', '', g[0])); b.appendChild(el('span', '', g[1])); b.onclick = function () { stop(); body.innerHTML = ''; say('Game started: ' + g[0].replace(/^\S+\s/, '')); g[2](); }; row.appendChild(b);
    });
    body.appendChild(row);
  }
  function over(title, n, again) {
    var b = el('div', 'gv-over'); b.appendChild(el('div', 'gv-stars', stars(n))); b.appendChild(el('b', '', title));
    var a = el('button', 'gv-btn', 'Play again'); a.type = 'button'; a.onclick = function () { stop(); body.innerHTML = ''; again(); }; b.appendChild(a); body.appendChild(b); party();
    say('Game finished: ' + title + ' (' + n + ' of 3 stars)', 'ok');
  }

  /* 1. Typing Racer */
  function typing() {
    var s = SENT[Math.floor(Math.random() * SENT.length)], t0 = 0, done = false;
    var info = el('div', 'gv-hint', 'Type this sentence exactly:'), line = el('div', 'gv-sent', s), track = el('div', 'gv-track'), car = el('span', 'gv-car', '🚗'), inp = el('input', 'gv-in');
    track.appendChild(car); inp.type = 'text'; inp.setAttribute('autocomplete', 'off'); inp.setAttribute('spellcheck', 'false'); inp.setAttribute('aria-label', 'Type the sentence here');
    body.appendChild(info); body.appendChild(line); body.appendChild(track); body.appendChild(inp);
    inp.oninput = function () {
      if (done) return; if (!t0) t0 = Date.now();
      var v = inp.value, ok = 0; while (ok < v.length && v.charAt(ok) === s.charAt(ok)) ok++;
      inp.className = 'gv-in' + (ok === v.length ? '' : ' bad'); car.style.left = Math.round(88 * ok / s.length) + '%';
      line.innerHTML = ''; line.appendChild(el('span', 'gv-ok', s.substring(0, ok))); line.appendChild(doc.createTextNode(s.substring(ok)));
      if (ok === s.length) { done = true; var sec = Math.max(1, (Date.now() - t0) / 1000), wpm = Math.round((s.split(' ').length / sec) * 60); inp.disabled = true; over(wpm + ' words per minute', wpm >= 25 ? 3 : wpm >= 12 ? 2 : 1, typing); }
    };
    root.setTimeout(function () { inp.focus(); }, 50);
  }

  /* 2. Akshara Catch (one animation loop, only while this game is on screen) */
  function catchGame() {
    var langs = ['kn', 'hi', 'ta', 'te'], set = LET[langs[Math.floor(Math.random() * langs.length)]], want = set[Math.floor(Math.random() * set.length)], score = 0, miss = 0, W = 460, H = 280, items = [], last = 0, x = W / 2, spawn = 0;
    var info = el('div', 'gv-hint', ''), cv = doc.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'gv-cv'; var g = cv.getContext('2d');
    function head() { info.textContent = 'Catch the letter  ' + want + '   ★ ' + score + '   ✖ ' + miss + '/3  (move the mouse or use ← →)'; }
    body.appendChild(info); body.appendChild(cv); head();
    function move(e) { var r = cv.getBoundingClientRect(); x = Math.max(30, Math.min(W - 30, (e.clientX - r.left) * W / r.width)); }
    cv.onmousemove = move; cv.ontouchmove = function (e) { if (e.touches[0]) move(e.touches[0]); e.preventDefault(); };
    function key(e) { var k = e.keyCode; if (k === 37) x = Math.max(30, x - 28); if (k === 39) x = Math.min(W - 30, x + 28); }
    doc.addEventListener('keydown', key); stopFn = function () { doc.removeEventListener('keydown', key); };
    function frame(ts) {
      var dt = last ? Math.min(50, ts - last) : 16; last = ts; spawn -= dt;
      if (spawn <= 0) { spawn = 700; items.push({ c: Math.random() < 0.35 ? want : set[Math.floor(Math.random() * set.length)], x: 20 + Math.random() * (W - 40), y: -10, v: 0.07 + Math.random() * 0.05 }); }
      g.clearRect(0, 0, W, H); g.fillStyle = '#0d2b52'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffd700'; g.fillRect(x - 30, H - 16, 60, 10);
      g.font = '28px "Segoe UI", Nirmala UI, sans-serif'; g.textAlign = 'center';
      for (var i = items.length - 1; i >= 0; i--) {
        var it = items[i]; it.y += it.v * dt; g.fillStyle = '#fff'; g.fillText(it.c, it.x, it.y);
        if (it.y > H - 26 && Math.abs(it.x - x) < 36) { if (it.c === want) { score++; if (score % 5 === 0) want = set[Math.floor(Math.random() * set.length)]; } else miss++; items.splice(i, 1); head(); }
        else if (it.y > H + 10) { if (it.c === want) miss++; items.splice(i, 1); head(); }
      }
      if (miss >= 3 || score >= 15) { raf = 0; over(score + ' letters caught', score >= 12 ? 3 : score >= 6 ? 2 : 1, catchGame); return; }
      raf = root.requestAnimationFrame(frame);
    }
    raf = root.requestAnimationFrame(frame);
  }

  /* 3. Memory Match (clicks only) */
  function memory() {
    var em = ['🐘', '🦁', '🦚', '🐯', '🐠', '🦋'], deck = em.concat(em), open1 = null, lock = false, pairs = 0, moves = 0, i, j, tmp;
    for (i = deck.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp; }
    var info = el('div', 'gv-hint', 'Moves: 0'), grid = el('div', 'gv-grid'); body.appendChild(info); body.appendChild(grid);
    deck.forEach(function (c) {
      var b = el('button', 'gv-card2', '?'); b.type = 'button';
      b.onclick = function () {
        if (lock || b.className.indexOf('on') >= 0) return; b.className += ' on'; b.textContent = c;
        if (!open1) { open1 = b; return; }
        moves++; info.textContent = 'Moves: ' + moves;
        if (open1.textContent === c) { pairs++; open1 = null; if (pairs === em.length) over(moves + ' moves', moves <= 9 ? 3 : moves <= 14 ? 2 : 1, memory); }
        else { lock = true; var a = open1; open1 = null; root.setTimeout(function () { a.className = 'gv-card2'; a.textContent = '?'; b.className = 'gv-card2'; b.textContent = '?'; lock = false; }, 700); }
      };
      grid.appendChild(b);
    });
  }

  /* V5.3.3.3 (owner: "combine Games and Entertainment Games as one list"): no separate "Games V1.0" button any more - the three games are a group in the ONE games
     list (js/games-menu.js), and they work even when the games service is not running. OLD init(): a "🎲 Games V1.0" button inserted after #gamesSel.
     WNGamesV1.play('typing' | 'catch' | 'memory') opens the window straight in that game; WNGamesV1.open() shows its menu. */
  var GAMES = { typing: ['🚗 Typing Racer', typing], 'catch': ['🪣 Akshara Catch', catchGame], memory: ['🃏 Memory Match', memory] };
  function play(id) {
    var g = GAMES[id]; if (!g) { open(); return; }
    build(); modal.hidden = false; doc.body.classList.add('gv-open'); stop(); body.innerHTML = ''; say('Game started: ' + g[0].replace(/^\S+\s/, '')); g[1]();
  }
  root.WNGamesV1 = { open: open, play: play, close: close, list: [['typing', '🚗 Typing Racer'], ['catch', '🪣 Akshara Catch'], ['memory', '🃏 Memory Match']] };
})(window);
