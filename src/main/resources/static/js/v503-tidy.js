/* V5.0.3 - NEW file (ES5, old Edge). Screen tidy-up only - no service, list or button logic is changed.
   1. Games drop-down = a measured width (on this PC); a duplicate button (none in the school edition) is taken out of the top line.
   2. The "Nature" bubble-controls panel (inside the animated screen, bg/gold-bubbles.html) starts TUCKED (folded) at the right window edge,
      half an inch below the "School Login" bookmark strip, so the bookmark never hides it. */
(function (root) {
  'use strict';
  var doc = root.document;
  function $(id) { return doc.getElementById(id); }

  /* ---------- 1. Games width ---------- */
  function measure(el) { var r = el.getBoundingClientRect(); return Math.round(r.width || el.offsetWidth || 0); }
  function tidyTopLine() {
    var games = $('gamesSel'), box = doc.querySelector('.gamesbox'); if (!games || !box) return;
    var dvf = $('deepFemaleBtn'), w = 0;
    if (dvf) w = measure(dvf);
    if (!w) {                                                             // no button on this edition: measure an invisible copy
      var probe = doc.createElement('button'); probe.type = 'button'; probe.className = 'vd-top';
      probe.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;padding:4px 10px;font:bold .8rem Georgia,"Segoe UI",serif;line-height:1.35;border:2px solid;white-space:nowrap';
      probe.textContent = '🎙 Gentle Storyteller';   /* V5.2.2 SCHOOL EDITION: same width, neutral words */ box.appendChild(probe); w = measure(probe); box.removeChild(probe);
    }
    if (w > 60) games.style.width = w + 'px';
    if (dvf && dvf.parentNode) dvf.parentNode.removeChild(dvf);            // V5.2.2 SCHOOL EDITION: no such button in this edition
  }

  /* ---------- 2. Nature (bubble controls) panel: tucked, half an inch under the School Login bookmark ---------- */
  var HALF_INCH = 48;                                                     // CSS pixels (96 per inch)
  function placeFor(frame) {
    var d; try { d = frame.contentDocument; } catch (e) { return; }
    if (!d || !d.head) return;
    var panel = d.querySelector('.side-panel');
    var bm = doc.querySelector('#schoolPanel .bm-wrap'), top = 0;
    if (bm) { var r = bm.getBoundingClientRect(); top = Math.round(r.bottom) + HALF_INCH; }
    if (!top) { var bar = doc.querySelector('.topbar'); top = (bar ? Math.round(bar.getBoundingClientRect().height) : 72) + 320; }
    if (panel) {
      var h = panel.getBoundingClientRect().height || 30, max = (root.innerHeight || 700) - h - 8;
      if (top > max) top = Math.max(8, max);                              // small window: never below the bottom edge
    }
    var s = d.getElementById('v503Tuck');
    if (!s) { s = d.createElement('style'); s.id = 'v503Tuck'; d.head.appendChild(s); }
    var css = '.side-panel{top:' + top + 'px!important;right:0!important;-webkit-transform:none!important;transform:none!important;border-top-right-radius:0!important;border-bottom-right-radius:0!important}';
    if (s.textContent !== css) s.textContent = css;
    if (panel && !frame.__v503Tucked) {                                    // fold it once per load of the animated screen
      frame.__v503Tucked = true;
      if (!/\bis-collapsed\b/.test(panel.className)) { var b = panel.querySelector('.collapse-btn'); if (b) { try { b.click(); } catch (e) { /* ignore */ } } }
    }
  }
  var timer = null;
  function watch() {
    var f = doc.querySelector('#stScene iframe');
    if (!f) return;
    if (!f.__v503Hooked) {
      f.__v503Hooked = true;
      f.addEventListener('load', function () { f.__v503Tucked = false; placeFor(f); root.setTimeout(function () { placeFor(f); }, 800); root.setTimeout(function () { placeFor(f); }, 2500); });
    }
    placeFor(f);
  }
  function init() {
    try { tidyTopLine(); } catch (e) { /* appearance only */ }
    watch();
    if (!timer) timer = root.setInterval(watch, 2000);                     // tiny check: only reads two positions while the animated screen is on
    root.addEventListener('resize', watch);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  root.V503Tidy = { tidyTopLine: tidyTopLine, watch: watch };
})(window);
