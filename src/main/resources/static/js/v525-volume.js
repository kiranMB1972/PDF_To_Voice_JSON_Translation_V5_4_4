/* V5.2.5 round 2 - NEW file (ES5, old Edge). A vertical VOLUME bar under the "School Login" bookmark. It scales every voice (speechSynthesis) and every audio
   element by a master level 0..1 that is remembered on this PC. It does not touch speech.js / app.js: it only wraps speechSynthesis.speak().
   A sentence that is already being spoken keeps its level; the next sentence uses the new one. Drag, click, mouse wheel or Up / Down / PageUp / PageDown keys; the speaker icon mutes. */
(function (root) {
  'use strict';
  var doc = root.document, KEY = 'pdfvoice.masterVolume', level = 1, muted = false, bar, fil, knb, ico;

  function load() { try { var v = parseFloat(root.localStorage.getItem(KEY)); if (v >= 0 && v <= 1) level = v; } catch (e) { /* private window */ } }
  function save() { try { root.localStorage.setItem(KEY, String(level)); } catch (e) { /* ignore */ } }
  function get() { return muted ? 0 : level; }
  /* V5.3.1: when the PC's real sound level is moved by the system-volume service (js/v531-volume-system.js), the browser must NOT lower the voice a second time. */
  function eff() { return root.__wnSysVol ? 1 : get(); }

  function paint() {
    if (!bar) return;
    var pc = Math.round(get() * 100);
    fil.style.height = pc + '%'; knb.style.bottom = pc + '%';
    ico.innerHTML = pc === 0 ? '&#128263;' : pc < 50 ? '&#128265;' : '&#128266;';
    bar.setAttribute('aria-valuenow', String(pc)); bar.title = 'Volume ' + pc + '%  (drag, click, mouse wheel or arrow keys; click the speaker to mute)';
    var a = doc.getElementsByTagName('audio'); for (var i = 0; i < a.length; i++) { try { a[i].volume = eff(); } catch (e) { /* ignore */ } }
  }
  function set(v, keepMute) { level = Math.max(0, Math.min(1, v)); if (!keepMute) muted = false; save(); paint(); }

  /* wrap the speech engine and audio playback - once */
  function hook() {
    var ss = root.speechSynthesis;
    if (ss && ss.speak && !ss.__wnVol) {
      var orig = ss.speak;
      ss.speak = function (u) { try { if (u) { if (u.__wnBase == null) u.__wnBase = (u.volume == null ? 1 : u.volume); u.volume = Math.max(0, Math.min(1, u.__wnBase * eff())); } } catch (e) { /* keep going */ } return orig.call(ss, u); };
      ss.__wnVol = true;
    }
    var P = root.HTMLMediaElement && root.HTMLMediaElement.prototype;
    if (P && P.play && !P.__wnVol) {
      var op = P.play;
      P.play = function () { try { this.volume = eff(); } catch (e) { /* ignore */ } return op.apply(this, arguments); };
      P.__wnVol = true;
    }
  }

  function build() {
    var wrap = doc.querySelector('.bm-wrap'); if (!wrap || doc.getElementById('wnVol')) return;
    bar = doc.createElement('div'); bar.id = 'wnVol'; bar.tabIndex = 0;
    bar.setAttribute('role', 'slider'); bar.setAttribute('aria-label', 'Volume'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-orientation', 'vertical');
    bar.innerHTML = '<span class="ico"></span><div class="trk"><div class="fil"></div><div class="knb"></div></div>';
    wrap.appendChild(bar);
    ico = bar.querySelector('.ico'); var trk = bar.querySelector('.trk'); fil = bar.querySelector('.fil'); knb = bar.querySelector('.knb');
    function fromY(y) { var r = trk.getBoundingClientRect(); set(1 - (y - r.top) / Math.max(1, r.height)); }
    var drag = false;
    trk.addEventListener('pointerdown', function (e) { drag = true; try { trk.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } fromY(e.clientY); e.preventDefault(); e.stopPropagation(); });
    trk.addEventListener('pointermove', function (e) { if (drag) { fromY(e.clientY); e.preventDefault(); } });
    function up() { drag = false; }
    trk.addEventListener('pointerup', up); trk.addEventListener('pointercancel', up);
    ico.addEventListener('click', function (e) { muted = !muted; paint(); e.stopPropagation(); });
    bar.addEventListener('wheel', function (e) { set(level + (e.deltaY < 0 ? 0.05 : -0.05)); e.preventDefault(); });
    bar.addEventListener('keydown', function (e) {
      var k = e.key || e.keyCode, d = 0;
      if (k === 'ArrowUp' || k === 'Up' || k === 38 || k === 'ArrowRight' || k === 39) d = 0.05; else if (k === 'ArrowDown' || k === 'Down' || k === 40 || k === 'ArrowLeft' || k === 37) d = -0.05;
      else if (k === 'PageUp' || k === 33) d = 0.2; else if (k === 'PageDown' || k === 34) d = -0.2; else if (k === 'Home' || k === 36) { set(1); e.preventDefault(); return; } else if (k === 'End' || k === 35) { set(0); e.preventDefault(); return; }
      if (d) { set(level + d); e.preventDefault(); e.stopPropagation(); }
    });
    paint();
  }

  function init() { load(); hook(); build(); }
  var api = { get: get, set: set, repaint: function () { paint(); }, level: function () { return level; }, init: init, _hook: hook };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WNVolume = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) { load(); hook(); if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', build); else build(); }
})(typeof window !== 'undefined' ? window : this);
