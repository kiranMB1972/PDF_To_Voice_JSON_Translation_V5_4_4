/* Sparkle - tiny sparklers and firecracker bursts when a child presses a button.
 * Pure DOM + CSS keyframes (no library, no canvas): every particle is a small fixed <span> that flies out and fades, then removes itself.
 * Safe by design: honours "reduce motion", can be switched off with the Sparkles button (remembered), never blocks clicks (pointer-events: none),
 * and never keeps more than MAX particles on the screen at once. */
(function (root) {
  'use strict';
  var COLORS = ['#ffd23f', '#ff6fb5', '#55d98f', '#69b7f2', '#ffffff', '#ff9f43', '#b388ff'];
  var GLYPHS = ['\u2726', '\u2727', '\u2605', '\u2736', '\u2022', '\u2728'];
  var MAX = 140;

  function create(env) {
    env = env || {};
    var doc = env.document || root.document, win = env.window || root;
    var layer = null, live = 0, enabled = true, bursts = 0;
    var rnd = env.random || Math.random, later = env.setTimeout || function (f, ms) { return setTimeout(f, ms); };
    try { if (win.localStorage && win.localStorage.getItem('student.sparkles') === 'off') enabled = false; } catch (e) { /* private mode */ }

    function reduced() { try { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
    function ensureLayer() {
      if (layer && layer.parentNode) return layer;
      layer = doc.createElement('div'); layer.id = 'sparkLayer'; layer.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(layer);
      return layer;
    }
    function pick(a) { return a[Math.floor(rnd() * a.length) % a.length]; }

    function particle(x, y, o) {
      if (live >= MAX) return;
      var el = doc.createElement('span'), ang = o.angle != null ? o.angle : rnd() * Math.PI * 2, dist = o.min + rnd() * (o.max - o.min), dur = o.dur * (0.75 + rnd() * 0.5);
      el.className = 'spark ' + o.kind;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      el.style.setProperty('--dy', Math.round(Math.sin(ang) * dist + (o.gravity || 0)) + 'px');
      el.style.setProperty('--rot', Math.round((rnd() - 0.5) * 540) + 'deg');
      el.style.setProperty('--len', Math.round(o.len || 0) + 'px');
      el.style.color = o.color || pick(COLORS);
      el.style.animationDuration = Math.round(dur) + 'ms';
      if (o.kind === 'star') { el.textContent = pick(GLYPHS); el.style.fontSize = (10 + Math.round(rnd() * 12)) + 'px'; }
      if (o.kind === 'streak') el.style.transform = 'rotate(' + Math.round(ang * 180 / Math.PI) + 'deg)';
      ensureLayer().appendChild(el); live++;
      later(function () { if (el.parentNode) el.parentNode.removeChild(el); live--; }, dur + 80);
    }

    /** A small pop at (x, y): stars, thin firecracker streaks and a flash ring. big = more, wider and a delayed second pop. */
    function burst(x, y, opts) {
      opts = opts || {};
      if (!enabled || reduced()) return 0;
      bursts++;
      var big = !!opts.big, stars = big ? 26 : 12, streaks = big ? 12 : 6, n = 0, i;
      var ring = doc.createElement('span'); ring.className = 'spark ring'; ring.style.left = x + 'px'; ring.style.top = y + 'px';
      if (live < MAX) { ensureLayer().appendChild(ring); live++; later(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); live--; }, 520); n++; }
      for (i = 0; i < stars; i++) { particle(x, y, { kind: 'star', min: big ? 40 : 24, max: big ? 140 : 80, dur: 800, gravity: 26 }); n++; }
      for (i = 0; i < streaks; i++) { particle(x, y, { kind: 'streak', angle: (i / streaks) * Math.PI * 2 + rnd() * 0.3, min: big ? 50 : 30, max: big ? 120 : 70, len: big ? 16 : 11, dur: 520 }); n++; }
      if (big) later(function () { burst(x + (rnd() - 0.5) * 80, y - 30 - rnd() * 40, { big: false }); }, 220);      // the second crack of a firecracker
      return n;
    }

    /** A celebration (successful login, a finished test): several big bursts across the top of the screen. */
    function celebrate(count) {
      if (!enabled || reduced()) return;
      var w = win.innerWidth || 800, h = win.innerHeight || 600;
      for (var i = 0; i < (count || 4); i++) {
        (function (k) { later(function () { burst(w * (0.15 + rnd() * 0.7), h * (0.18 + rnd() * 0.3), { big: true }); }, k * 260); })(i);
      }
    }

    /** Burst from a click: at the pointer, or at the middle of the button when it was pressed with the keyboard. */
    function fromEvent(e, opts) {
      var x = e.clientX, y = e.clientY;
      if (!x && !y && e.target && e.target.getBoundingClientRect) { var r = e.target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      return burst(x || 0, y || 0, opts);
    }

    /** Every button / link-button on the page sparkles when pressed; elements with data-sparkle="off" are skipped, data-sparkle="big" pops bigger. */
    function attach(target) {
      (target || doc).addEventListener('click', function (e) {
        var el = e.target && e.target.closest ? e.target.closest('button, [role=button]') : null;
        if (!el || el.disabled || el.getAttribute('data-sparkle') === 'off' || el.id === 'sparkToggle') return;
        fromEvent(e, { big: el.getAttribute('data-sparkle') === 'big' });
      }, true);
    }

    function setEnabled(on) { enabled = !!on; try { win.localStorage.setItem('student.sparkles', enabled ? 'on' : 'off'); } catch (e) { /* ignore */ } }

    return { burst: burst, celebrate: celebrate, attach: attach, fromEvent: fromEvent, setEnabled: setEnabled, get enabled() { return enabled; }, get live() { return live; }, get bursts() { return bursts; } };
  }

  var api = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sparkle = api;
})(typeof window !== 'undefined' ? window : this);
