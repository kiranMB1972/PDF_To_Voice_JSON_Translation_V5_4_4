/* V4.4.4.4.2 - SCREEN SETTINGS (taken from MallStockAudit V3.0, made simple for this project): the screen background can be
     - Classic blue   : the screen as it always was (the default - nothing changes unless somebody chooses)
     - Nature screen  : the animated nature background with gold bubbles (bg/gold-bubbles.html, supplied by the project owner); "Play with bubbles" hides the
                        reader for a moment so the bubble controls can be used (Esc or the button brings the reader back)
     - Plain colour   : a calm colour from the list (Violet ... Light Green)
   The choice is kept in this browser only (no server, no sign-in, no extra port). People whose PC asks for less motion get no animation.
   The 6 MB animation is loaded only when it is chosen, and only after the page is on screen. Written in ES5 for old Edge. */
(function () {
  'use strict';
  var KEY = 'pdfvoice.screen', SRC = { nature: 'bg/nature-hd3.html?v=5.2',   /* V5.2: realistic layered 3D scene, light on slow PCs; the old scene stays in bg/nature-hd.html (was: bg/nature-hd.html?v=4.4.4.4.4) */ bubbles: 'bg/gold-bubbles.html?v=4.4.4.4.4' };   // nature = the HD nature scene drawn by code; bubbles = the owner's IT-tool bubbles page
  var PRESETS = [
    { id: 'violet', label: 'Violet', swatch: '#8f00ff', background: '#ece3fb', edge: '#d3bff3' },
    { id: 'indigo', label: 'Indigo', swatch: '#4b0082', background: '#e2def3', edge: '#bdb3e3' },
    { id: 'blue', label: 'Blue', swatch: '#1f5fd6', background: '#dcebfb', edge: '#b2d2f4' },
    { id: 'green', label: 'Green', swatch: '#1e9e3a', background: '#dcf3df', edge: '#b1e1b8' },
    { id: 'yellow', label: 'Yellow', swatch: '#f2c500', background: '#fbf6c8', edge: '#efe38c' },
    { id: 'orange', label: 'Orange', swatch: '#f57c00', background: '#fde5cd', edge: '#f7c898' },
    { id: 'red', label: 'Red', swatch: '#d32f2f', background: '#fbdcdc', edge: '#f1b0b0' },
    { id: 'lightgold', label: 'Light Gold', swatch: '#e6c76a', background: '#f8efc9', edge: '#ecd999' },
    { id: 'lightgreen', label: 'Light Green', swatch: '#9be09b', background: '#e3f6e1', edge: '#bfe8bd' }];
  var scene, frame, playBtn, panel, playing = false;

  function load() { try { var v = JSON.parse(window.localStorage.getItem(KEY)); return v && v.mode ? v : null; } catch (e) { return null; } }
  function save(v) { try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private window: the choice lasts until the page closes */ } }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function preset(id) { for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i]; return PRESETS[8]; }
  var cur = load() || { mode: 'classic', color: 'lightgreen' };

  function apply() {
    var root = document.documentElement, p = preset(cur.color), mode = cur.mode === 'bubbles' && reduced() ? 'simple' : cur.mode;     // the HD nature scene stands still by itself when less motion is asked
    var anim = mode === 'nature' || mode === 'bubbles';
    root.style.setProperty('--st-bg', p.background); root.style.setProperty('--st-edge', p.edge);
    root.className = root.className.replace(/\s*st-(classic|nature|bubbles|simple|anim)/g, '') + ' st-' + mode + (anim ? ' st-anim' : '');
    if (!document.body || !scene) return;
    if (frame && frame.getAttribute('data-mode') !== mode) unmount();
    if (anim) mountSoon(mode); else unmount();
    if (playBtn) playBtn.style.display = anim ? '' : 'none';
    showSoundBtn();
    if (playBtn) playBtn.innerHTML = playing ? '&#8592; Back to the reader' : (mode === 'bubbles' ? '&#129767; Play with bubbles' : '&#127800; Watch the nature screen');
    if (!anim && playing) setPlaying(false);
    sync();
  }
  function mountSoon(mode) {
    if (frame) return;
    var go = function () { setTimeout(function () { if (cur.mode === mode && !frame) mount(mode); }, 300); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
  }
  function mount(mode) {
    frame = document.createElement('iframe'); frame.setAttribute('data-mode', mode); frame.title = 'Animated nature background'; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true');
    frame.onload = function () { scene.className = 'ready'; hidePanelInFrame(); try { if (window.PDFVOICE_bgTune) window.PDFVOICE_bgTune(frame); } catch (e) { /* V5.2 tune is optional */ } };
    frame.src = SRC[mode]; scene.appendChild(frame);
  }
  function unmount() { if (scene) scene.className = ''; if (frame && frame.parentNode) frame.parentNode.removeChild(frame); frame = null; }   // frees the memory the animation used
  function hidePanelInFrame() {                                                    // the bubble controls inside the animation show only while "playing"
    try { var d = frame.contentDocument, s = d.getElementById('stHide'); if (!s) { s = d.createElement('style'); s.id = 'stHide'; s.textContent = '.side-panel{visibility:hidden!important}'; d.head.appendChild(s); } s.disabled = playing; } catch (e) { /* not ready */ }
  }
  function setPlaying(v) {
    playing = !!v;
    document.body.className = document.body.className.replace(/\s*st-play/g, '') + (playing ? ' st-play' : '');
    if (playBtn) { playBtn.innerHTML = playing ? '&#8592; Back to the reader' : (cur.mode === 'bubbles' ? '&#129767; Play with bubbles' : '&#127800; Watch the nature screen'); }
    if (frame) hidePanelInFrame();
  }
  function choose(mode, color) { cur = { mode: mode, color: color || cur.color }; save(cur); apply(); }

  function sync() {
    if (!panel) return;
    panel.querySelector('#stMode').value = cur.mode;
    var dots = panel.querySelectorAll('.st-dot');
    for (var i = 0; i < dots.length; i++) dots[i].className = 'st-dot' + (dots[i].getAttribute('data-c') === cur.color && cur.mode === 'simple' ? ' on' : '');
    panel.querySelector('#stNote').textContent = reduced() ? 'This PC asks for less motion: the HD nature screen stands still and the bubble screen is shown as a plain colour.' : '';
  }
  function buildPanel() {
    panel = document.createElement('section'); panel.id = 'stPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Screen settings'); panel.hidden = true;
    var dots = PRESETS.map(function (p) { return '<button type="button" class="st-dot" data-c="' + p.id + '" title="' + p.label + '" aria-label="' + p.label + '" style="background:' + p.swatch + '"></button>'; }).join('');
    panel.innerHTML = '<div class="st-bar">&#127912; Screen settings <button type="button" class="st-x" id="stClose" aria-label="Close">&#10005;</button></div>' +
      '<label class="st-l" for="stMode">Screen background</label>' +
      '<select id="stMode"><option value="classic">Classic blue (as always)</option><option value="nature">Nature screen - HD (bubbles burst into flowers and fruits)</option><option value="bubbles">Nature screen - IT tool bubbles</option><option value="simple">Plain colour</option></select>' +
      '<div class="st-l">Colour</div><div class="st-sw">' + dots + '</div><div class="st-note tiny" id="stNote"></div>' +
      /* V5.3.3.3: the Nature screens now move while you read (js/v52-saver.js). Old note: "Nature screens show at once when chosen; while you read they rest (no CPU) and come back when the PC is idle." */
      '<div class="st-note tiny">Nature screens move behind the reader; they stand still while you type or a page is being prepared (no CPU) and move again a moment later. Kept on this PC only.</div>';
    document.body.appendChild(panel);
    panel.querySelector('#stClose').onclick = function () { panel.hidden = true; };
    panel.querySelector('#stMode').onchange = function () { choose(this.value); if (this.value === 'nature' || this.value === 'bubbles') { panel.hidden = true; setPlaying(true); } };   /* V5.2.3: choosing a nature screen SHOWS it at once (a deliberate choice; "Back to the reader" / Esc returns). Before, it stayed hidden until the PC was idle 45 s (css/v52-saver.js) and looked disabled. */
    var d = panel.querySelectorAll('.st-dot');
    for (var i = 0; i < d.length; i++) d[i].onclick = function () { choose('simple', this.getAttribute('data-c')); };
  }
  function start() {
    if (document.getElementById('stScene')) return;
    scene = document.createElement('div'); scene.id = 'stScene'; scene.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(scene, document.body.firstChild);
    playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.id = 'stPlay';
    playBtn.onclick = function () { setPlaying(!playing); }; document.body.appendChild(playBtn);
    var open = document.createElement('button'); open.type = 'button'; open.id = 'stOpen'; open.className = 'vd-top'; open.innerHTML = '&#127912; Screen';
    open.title = 'Screen settings: classic blue, the nature screen with bubbles, or a plain colour';
    open.onclick = function () { panel.hidden = !panel.hidden; sync(); };
    var spot = document.querySelector('[data-wn-logo-top]');
    if (spot && spot.parentNode) spot.parentNode.insertBefore(open, spot.nextSibling); else { open.className += ' st-float'; document.body.appendChild(open); }
    buildPanel();
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.keyCode === 27) { if (playing) setPlaying(false); else if (!panel.hidden) panel.hidden = true; } });
    setPlaying(false); apply(); showSoundBtn();
  }
  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  /* V4.4.4.4.2 - nature SPLASH SOUNDS: a soft pop and a little chime when a bubble bursts into flowers and fruits. OFF until somebody turns them on
     (the reading voice must never be covered), with their own button beside "Watch the nature screen"; the choice is kept on this PC. */
  var sound = { on: false, ctx: null, last: 0 };
  /* V5.4.1 (owner, 4 Dec 2026): the "Nature sounds: off" and "Watch the nature screen" buttons are REMOVED from the screen (css/v541.css). With no button left
     to switch them off, the splash sounds stay OFF (a choice saved by an older version is ignored). Old line:
  try { sound.on = window.localStorage.getItem('pdfvoice.natureSound') === '1'; } catch (e) { } */
  sound.on = false;
  function soundBtnText() { return sound.on ? '&#128266; Nature sounds: on' : '&#128263; Nature sounds: off'; }
  function splash() {
    if (!sound.on || cur.mode !== 'nature') return;
    var now = Date.now(); if (now - sound.last < 250) return; sound.last = now;               // never a noisy burst of sounds
    try {
      if (!sound.ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return; sound.ctx = new A(); }
      var a = sound.ctx, t = a.currentTime, notes = [880, 1046, 1175, 1318, 1568];
      var o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.12);
      g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.14); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.16);
      var c = a.createOscillator(), h = a.createGain(); c.type = 'triangle'; c.frequency.setValueAtTime(notes[Math.floor(Math.random() * notes.length)], t + 0.05);
      h.gain.setValueAtTime(0.0008, t); h.gain.linearRampToValueAtTime(0.03, t + 0.08); h.gain.exponentialRampToValueAtTime(0.0008, t + 0.7); c.connect(h); h.connect(a.destination); c.start(t + 0.05); c.stop(t + 0.75);
    } catch (e) { /* sound is a bonus */ }
  }
  function soundButton() {
    var b = document.createElement('button'); b.type = 'button'; b.id = 'stSound'; b.innerHTML = soundBtnText();
    b.onclick = function () {
      sound.on = !sound.on; try { window.localStorage.setItem('pdfvoice.natureSound', sound.on ? '1' : '0'); } catch (e) { /* ignore */ }
      if (sound.on) { try { if (!sound.ctx) { var A = window.AudioContext || window.webkitAudioContext; if (A) sound.ctx = new A(); } if (sound.ctx && sound.ctx.resume) sound.ctx.resume(); } catch (e) { /* ignore */ } }
      b.innerHTML = soundBtnText();
    };
    document.body.appendChild(b); return b;
  }
  var soundBtn = null;
  function showSoundBtn() { if (!soundBtn && document.body) soundBtn = soundButton(); if (soundBtn) soundBtn.style.display = cur.mode === 'nature' ? '' : 'none'; }
  window.ScreenTheme = { current: function () { return { mode: cur.mode, color: cur.color }; }, choose: choose, splash: splash, soundOn: function () { return sound.on; } };
})();
