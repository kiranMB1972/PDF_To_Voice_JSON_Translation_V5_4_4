/* V5.2.5 round 2 - NEW file (ES5, old Edge). A very soft "swish" when the School Login door and the Studio slab open or close.
   Made with the Web Audio API (a short band-passed breath of noise that sweeps up when opening and down when closing) - no sound files, no downloads.
   It is very quiet (peak gain 0.035, scaled by the volume bar), only plays after the person has used the page (browsers allow sound only then), and costs nothing between swishes. */
(function (root) {
  'use strict';
  var doc = root.document, ctx = null, buf = null, born = Date.now(), lastAt = 0;

  function vol() { return root.WNVolume ? root.WNVolume.get() : 1; }
  function ac() { if (ctx) return ctx; var C = root.AudioContext || root.webkitAudioContext; if (!C) return null; try { ctx = new C(); } catch (e) { ctx = null; } return ctx; }
  function noise(c) {
    if (buf) return buf;
    var n = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return (buf = b);
  }
  /* opening: the pitch of the breath rises; closing: it falls */
  function swish(opening) {
    var now = Date.now(); if (now - born < 2500 || now - lastAt < 250) return; lastAt = now;
    var v = vol(); if (v <= 0) return;
    var c = ac(); if (!c) return;
    try {
      if (c.state === 'suspended' && c.resume) c.resume();
      if (c.state !== 'running' && c.state !== undefined && c.state !== 'suspended') return;
      var t = c.currentTime, dur = 0.38, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noise(c); f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime(opening ? 500 : 2100, t); f.frequency.exponentialRampToValueAtTime(opening ? 2100 : 500, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035 * v, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(c.destination); s.start(t); s.stop(t + dur + 0.02);
    } catch (e) { /* sound is a nicety: never an error */ }
  }

  function watch(el, attr, test) {
    if (!el || !root.MutationObserver) return;
    var was = test(el);
    new root.MutationObserver(function () { var now = test(el); if (now !== was) { was = now; swish(now); } }).observe(el, { attributes: true, attributeFilter: [attr] });
  }
  function init() {
    watch(doc.getElementById('schoolTab'), 'aria-expanded', function (e) { return e.getAttribute('aria-expanded') === 'true'; });   // set only when the door is more than half open
    var tries = 0, w = root.setInterval(function () {                                                                              // the Studio slab exists only with ?studio=1 and is added a little later
      var s = doc.getElementById('studioSlab');
      if (s) { root.clearInterval(w); watch(s, 'class', function (e) { return (e.className || '').indexOf('closed') < 0; }); }
      else if (++tries > 10) root.clearInterval(w);
    }, 500);
  }
  var api = { swish: swish, init: init };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WNSwish = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init(); }
})(typeof window !== 'undefined' ? window : this);
