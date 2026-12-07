/* V5.4.1 - NEW file (ES5, old Edge). THE MAGIC TOP BAR (owner, 4 Dec 2026):
   "Remove the top-most buttons Screen, Check voices, Messages and DARCL On. When the mouse hovers over Games or Log check, a magical gas with tiny colourful
    stars fills the empty space and the 3 missing buttons appear; when the mouse moves off, they disappear the same way. The gas must stay inside the top bar -
    between its gold line and the compass (it may reach the compass, never past it). A very soft tinkling bell when the gas spreads."
   - Messages is gone for good: the message panel flashes by itself (js/msg-window.js).
   - Screen (#stOpen), Check voices (#voiceDoctorBtn) and DARCL (#darclChip) keep their ids, their own scripts and the one-tool-at-a-time rule
     (js/v5333-top-one.js); they are only MOVED into a slot box (#wnMagicSlots) beside Games, which is invisible until the magic shows it. Their places are kept,
     so nothing on the bar jumps when they come and go.
   - The gas is a canvas (#wnMagicGas) inside the top bar, clipped to it (overflow hidden): left edge = the compass, right edge = the end of the bar,
     top / bottom = the bar itself (above its gold line). It draws ONLY while the magic is on screen and stops completely when it has faded (no CPU when idle).
     Slow PC (html.wn-lite) or "less motion": fewer stars / no moving gas - the buttons just fade in.
   Nothing here touches the voice, the player, the language list or the previews. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var IDS = ['stOpen', 'voiceDoctorBtn', 'darclChip'], TRIGGER = '#gamesSel, #logCheckBtn';
  var bar = null, slots = null, gasBox = null, cv = null, g = null, on = false, hideT = null, raf = 0, parts = [], t0 = 0, fadeFrom = 0, lastDraw = 0, origin = { x: 0, y: 0 };
  function $(id) { return doc.getElementById(id); }
  function lite() { return (doc.documentElement.className || '').indexOf('wn-lite') >= 0; }
  function reduced() { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function now() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }
  var rAF = root.requestAnimationFrame ? function (f) { return root.requestAnimationFrame(f); } : function (f) { return root.setTimeout(function () { f(now()); }, 33); };
  var cAF = root.cancelAnimationFrame ? function (id) { root.cancelAnimationFrame(id); } : function (id) { root.clearTimeout(id); };

  /* ---------- 1. the 3 buttons go into the hidden slot box ---------- */
  function gather() {
    var box = doc.querySelector('.gamesbox'), games = $('gamesSel'); if (!box || !games) return false;
    if (!slots) {
      slots = doc.createElement('span'); slots.id = 'wnMagicSlots'; slots.className = 'wn-magic-slots'; slots.setAttribute('aria-label', 'More tools (hover Games or Log check)');
      box.insertBefore(slots, games);
    }
    var all = true;
    IDS.forEach(function (id) { var b = $(id); if (b && b.parentNode !== slots) { slots.appendChild(b); } if (!b) all = false; });
    // keep the order Screen, Check voices, DARCL whatever order they were created in
    IDS.forEach(function (id) { var b = $(id); if (b && b.parentNode === slots) slots.appendChild(b); });
    var mb = $('msgTopBtn'); if (mb && mb.parentNode) mb.parentNode.removeChild(mb);    // V5.4.1: the Messages button is removed (an older v501-ops.js may still make it)
    return all;
  }

  /* ---------- 2. the gas box, clipped to the bar between the compass and the right end ---------- */
  function ensureGas() {
    bar = bar || doc.querySelector('header.topbar'); if (!bar) return false;
    if (!gasBox) {
      gasBox = doc.createElement('div'); gasBox.id = 'wnMagicGas'; gasBox.setAttribute('aria-hidden', 'true');
      cv = doc.createElement('canvas'); gasBox.appendChild(cv); bar.insertBefore(gasBox, bar.firstChild);
      try { g = cv.getContext('2d'); } catch (e) { g = null; }
    }
    var br = bar.getBoundingClientRect(), comp = $('compass'), left = comp ? Math.max(0, comp.getBoundingClientRect().left - br.left) : 0;
    gasBox.style.left = Math.round(left) + 'px';
    var w = Math.max(10, Math.round(br.width - left)), h = Math.max(10, Math.round(bar.clientHeight)), dpr = Math.min(root.devicePixelRatio || 1, 1.5);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    return true;
  }

  /* ---------- 3. gas puffs + tiny stars ---------- */
  var HUES = [300, 270, 190, 48, 330, 160, 210];
  function seed() {
    parts = [];
    if (!g || reduced()) return;
    var W = parseFloat(cv.style.width) || 600, H = parseFloat(cv.style.height) || 60, nP = lite() ? 8 : 16, nS = lite() ? 28 : 70, i;
    for (i = 0; i < nP; i++) {
      var tx = (i + 0.5) / nP * W, ty = H * (0.25 + Math.random() * 0.5);    // every puff settles somewhere along the bar: the whole space fills
      parts.push({ k: 'p', x: origin.x, y: origin.y, tx: tx + (Math.random() - 0.5) * 40, ty: ty, r0: 6, r: 22 + Math.random() * 26, h: HUES[i % HUES.length], d: Math.random() * 220, ph: Math.random() * 6.3 });
    }
    for (i = 0; i < nS; i++) {
      parts.push({ k: 's', x: origin.x, y: origin.y, tx: Math.random() * W, ty: 4 + Math.random() * (H - 8), s: 0.8 + Math.random() * 1.9, h: HUES[(i * 3) % HUES.length], d: 120 + Math.random() * 700, ph: Math.random() * 6.3, tw: 2 + Math.random() * 4 });
    }
  }
  function ease(t) { return t >= 1 ? 1 : 1 - Math.pow(1 - t, 3); }
  function star(x, y, s, a, col) {
    g.globalAlpha = a; g.fillStyle = col;
    g.beginPath(); g.moveTo(x, y - s * 2.2); g.lineTo(x + s * 0.55, y - s * 0.55); g.lineTo(x + s * 2.2, y); g.lineTo(x + s * 0.55, y + s * 0.55);
    g.lineTo(x, y + s * 2.2); g.lineTo(x - s * 0.55, y + s * 0.55); g.lineTo(x - s * 2.2, y); g.lineTo(x - s * 0.55, y - s * 0.55); g.closePath(); g.fill();
  }
  function frame(ts) {
    raf = 0;
    if (!g || doc.hidden) { stopLoop(); return; }
    var el = ts - t0, settled = el > 1900;
    if (settled && on && ts - lastDraw < 66) { raf = rAF(frame); return; }      // once the bar is filled: a calm 15 frames a second of twinkling, nothing more
    lastDraw = ts;
    var fade = on ? 1 : Math.max(0, 1 - (ts - fadeFrom) / 650);
    var W = parseFloat(cv.style.width) || 600, H = parseFloat(cv.style.height) || 60;
    g.clearRect(0, 0, W, H);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], k = ease(Math.max(0, (el - p.d) / 1100)), back = on ? 1 : ease(fade), x, y;
      x = origin.x + (p.tx - origin.x) * k; y = origin.y + (p.ty - origin.y) * k;
      if (!on) { x = origin.x + (x - origin.x) * (0.55 + 0.45 * back); y = origin.y + (y - origin.y) * (0.55 + 0.45 * back); }   // leaving: drawn back towards the button
      if (p.k === 'p') {
        x += Math.sin(ts / 1400 + p.ph) * 6; y += Math.cos(ts / 1700 + p.ph) * 2;
        var r = p.r0 + (p.r - p.r0) * k, gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'hsla(' + p.h + ',95%,80%,' + (0.42 * fade) + ')'); gr.addColorStop(0.55, 'hsla(' + p.h + ',90%,72%,' + (0.20 * fade) + ')'); gr.addColorStop(1, 'hsla(' + p.h + ',90%,65%,0)');
        g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
      } else if (k > 0) {
        var tw = 0.45 + 0.55 * Math.abs(Math.sin(ts / 1000 * p.tw + p.ph));
        star(x, y, p.s * (0.6 + 0.4 * k), tw * fade * Math.min(1, k * 2), 'hsl(' + p.h + ',100%,' + (75 + 15 * tw) + '%)');
      }
    }
    g.globalAlpha = 1;
    if (!on && fade <= 0) { g.clearRect(0, 0, W, H); stopLoop(); gasBox.className = ''; return; }
    raf = rAF(frame);
  }
  function startLoop() { if (!raf && g && parts.length) raf = rAF(frame); }
  function stopLoop() { if (raf) cAF(raf); raf = 0; }

  /* ---------- 4. the very soft bell ---------- */
  var ac = null, lastBell = 0;
  function bell() {
    var t = Date.now(); if (t - lastBell < 1200) return; lastBell = t;
    try {
      if (!ac) { var A = root.AudioContext || root.webkitAudioContext; if (!A) return; ac = new A(); }
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      var c = ac, s = c.currentTime + 0.02, notes = [2093, 2637, 3136, 2794, 3520], out = c.createGain();
      out.gain.value = 0.3; out.connect(c.destination);   /* V5.4.2 (owner: "reduce the tinkling by 2 numbers - it's nice"): 2 steps softer, 0.5 -> 0.3 */
      for (var i = 0; i < 4; i++) {
        var f = notes[(i + Math.floor(Math.random() * 2)) % notes.length], at = s + i * 0.085 + Math.random() * 0.02;
        [[1, 0.022], [2.76, 0.006]].forEach(function (h) {                      // a bell = its note + a faint metallic overtone
          var o = c.createOscillator(), v = c.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(f * h[0], at);
          v.gain.setValueAtTime(0.0001, at); v.gain.linearRampToValueAtTime(h[1], at + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, at + 1.3);
          o.connect(v); v.connect(out); o.start(at); o.stop(at + 1.35);
        });
      }
    } catch (e) { /* sound is a bonus */ }
  }

  /* ---------- 5. show / hide ---------- */
  function show(from) {
    root.clearTimeout(hideT); hideT = null;
    gather();
    if (on) return;
    if (!ensureGas()) return;
    on = true;
    var br = bar.getBoundingClientRect(), gl = parseFloat(gasBox.style.left) || 0, fr = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null;
    origin = fr ? { x: fr.left + fr.width / 2 - br.left - gl, y: fr.top + fr.height / 2 - br.top } : { x: (parseFloat(cv.style.width) || 600) - 60, y: bar.clientHeight / 2 };
    if (bar.className.indexOf('wn-magic-on') < 0) bar.className += ' wn-magic-on';
    gasBox.className = 'on';
    t0 = now(); lastDraw = 0; seed(); stopLoop(); startLoop();
    bell();
  }
  function hide() {
    hideT = null; if (!on) return;
    on = false; fadeFrom = now();
    bar.className = bar.className.replace(/\s*wn-magic-on/g, '');
    if (!parts.length || !g) { if (gasBox) gasBox.className = ''; }
    startLoop();
  }
  function later(ms) { root.clearTimeout(hideT); hideT = root.setTimeout(hide, ms); }

  function zone(t) { return t && t.closest ? (t.closest(TRIGGER) || (on && t.closest('#wnMagicSlots'))) : null; }
  function init() {
    var n = 0, timer = root.setInterval(function () { if ((gather() && $('logCheckBtn')) || ++n > 40) root.clearInterval(timer); }, 250);   // the buttons are made a little later by their own scripts
    gather();
    doc.addEventListener('mouseover', function (e) {
      var z = zone(e.target);
      if (z) { if (z.matches && z.matches(TRIGGER)) show(z); else { root.clearTimeout(hideT); hideT = null; } return; }
      if (on && !hideT) later(450);                                          // off the 2 buttons (and off the 3 magic ones): they disappear
    }, true);
    doc.addEventListener('mouseout', function (e) { if (on && !e.relatedTarget) later(450); }, true);   // the mouse left the window
    doc.addEventListener('touchstart', function (e) { var z = zone(e.target); if (z && z.matches && z.matches(TRIGGER)) { show(z); later(6000); } }, true);
    doc.addEventListener('focusin', function (e) { var z = zone(e.target); if (z && z.matches && z.matches(TRIGGER)) show(z); }, true);
    doc.addEventListener('keydown', function (e) { if ((e.key === 'Escape' || e.keyCode === 27) && on) hide(); });
    root.addEventListener('resize', function () { if (gasBox) ensureGas(); });
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) { stopLoop(); } else if (gasBox && gasBox.className) startLoop(); });
  }
  root.WNMagicTop = { show: show, hide: hide, isOn: function () { return on; }, _gather: gather };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
