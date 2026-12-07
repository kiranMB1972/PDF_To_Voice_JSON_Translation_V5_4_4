/* V5.3.3.2 - NEW file (ES5, old Edge). TALKING SPEED bar, beside the volume bar (owner, 3 Dec 2026: "the voices became very slow - give a speed controller").
   A second gold bar left of the volume bar: 0.85x (slow) ... 1.00x (as before) ... 1.35x (quick). Default 1.10x = a little quicker than before, still easy to follow.
   It multiplies the speed of every voice: Edge voices (speechSynthesis - also the online Natural voices, they honour the speed) and cloud voices (audio elements).
   The language / narrator profiles stay exactly as they are; this only scales them. Remembered on this PC. The next sentence uses the new speed.
   Drag, click, mouse wheel, arrow keys; double-click the label = back to 1.10x. Nothing runs while nobody touches it. */
(function (root) {
  'use strict';
  var doc = root.document, KEY = 'pdfvoice.talkSpeed', MIN = 0.85, MAX = 1.35, DEF = 1.10, factor = DEF, bar, fil, knb, lab;

  function load() { try { var v = parseFloat(root.localStorage.getItem(KEY)); if (v >= MIN && v <= MAX) factor = v; } catch (e) { /* private window */ } }
  function save() { try { root.localStorage.setItem(KEY, String(factor)); } catch (e) { /* ignore */ } }
  function clamp(v) { return Math.max(MIN, Math.min(MAX, Math.round(v * 100) / 100)); }
  function paint() {
    if (!bar) return;
    var pc = Math.round((factor - MIN) / (MAX - MIN) * 100);
    fil.style.height = pc + '%'; knb.style.bottom = pc + '%';
    lab.textContent = factor.toFixed(2).replace(/0$/, '') + 'x';
    bar.setAttribute('aria-valuenow', String(Math.round(factor * 100)));
    bar.title = 'Talking speed ' + factor.toFixed(2) + 'x  (1x = as before; drag, click, mouse wheel or arrow keys; double-click the number = 1.10x)';
    var a = doc.getElementsByTagName('audio'); for (var i = 0; i < a.length; i++) { try { a[i].playbackRate = factor; } catch (e) { /* ignore */ } }
  }
  function set(v) { factor = clamp(v); save(); paint(); }

  /* scale the speed of every sentence once, on its way to the speech engine */
  function hook() {
    var ss = root.speechSynthesis;
    if (ss && ss.speak && !ss.__wnSpd) {
      var orig = ss.speak;
      ss.speak = function (u) {
        try { if (u) { if (u.__wnRateBase == null) u.__wnRateBase = (u.rate == null ? 1 : u.rate); u.rate = Math.max(0.1, Math.min(10, u.__wnRateBase * factor)); } } catch (e) { /* keep going */ }
        return orig.call(ss, u);
      };
      ss.__wnSpd = true;
    }
    var P = root.HTMLMediaElement && root.HTMLMediaElement.prototype;
    if (P && P.play && !P.__wnSpd) {
      var op = P.play;
      P.play = function () { try { this.playbackRate = factor; } catch (e) { /* ignore */ } return op.apply(this, arguments); };
      P.__wnSpd = true;
    }
  }

  function build() {
    var wrap = doc.querySelector('.bm-wrap'); if (!wrap || doc.getElementById('wnSpd')) return;
    bar = doc.createElement('div'); bar.id = 'wnSpd'; bar.tabIndex = 0;
    bar.setAttribute('role', 'slider'); bar.setAttribute('aria-label', 'Talking speed'); bar.setAttribute('aria-valuemin', String(MIN * 100)); bar.setAttribute('aria-valuemax', String(MAX * 100)); bar.setAttribute('aria-orientation', 'vertical');
    bar.innerHTML = '<span class="lab"></span><div class="trk"><div class="fil"></div><div class="knb"></div></div><span class="cap">Speed</span>';
    wrap.appendChild(bar);
    lab = bar.querySelector('.lab'); var trk = bar.querySelector('.trk'); fil = bar.querySelector('.fil'); knb = bar.querySelector('.knb');
    function fromY(y) { var r = trk.getBoundingClientRect(); set(MIN + (1 - (y - r.top) / Math.max(1, r.height)) * (MAX - MIN)); }
    var drag = false;
    trk.addEventListener('pointerdown', function (e) { drag = true; try { trk.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } fromY(e.clientY); e.preventDefault(); e.stopPropagation(); });
    trk.addEventListener('pointermove', function (e) { if (drag) { fromY(e.clientY); e.preventDefault(); } });
    function up() { drag = false; }
    trk.addEventListener('pointerup', up); trk.addEventListener('pointercancel', up);
    lab.addEventListener('dblclick', function (e) { set(DEF); e.stopPropagation(); });
    bar.addEventListener('wheel', function (e) { set(factor + (e.deltaY < 0 ? 0.05 : -0.05)); e.preventDefault(); });
    bar.addEventListener('keydown', function (e) {
      var k = e.key || e.keyCode, d = 0;
      if (k === 'ArrowUp' || k === 'Up' || k === 38 || k === 'ArrowRight' || k === 39) d = 0.05; else if (k === 'ArrowDown' || k === 'Down' || k === 40 || k === 'ArrowLeft' || k === 37) d = -0.05;
      else if (k === 'Home' || k === 36) { set(MAX); e.preventDefault(); return; } else if (k === 'End' || k === 35) { set(MIN); e.preventDefault(); return; }
      if (d) { set(factor + d); e.preventDefault(); e.stopPropagation(); }
    });
    paint();
  }

  var api = { get: function () { return factor; }, set: set, MIN: MIN, MAX: MAX, DEF: DEF, _hook: hook, _load: load };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.WNSpeed = api;
  /* V5.4.2 (owner, 4 Dec 2026): "remove the 2 control boxes under the School Login marker, comment out their logic". The speed BAR is no longer built; the
     speed itself stays at the default 1.10x (the speed the owner asked for when the voices became slow), so no voice gets slower. A speed saved by the old bar is
     not used any more (there is no bar left to change it back). Old lines:
  load(); hook();
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', build); else build(); */
  hook();
})(typeof window !== 'undefined' ? window : this);
