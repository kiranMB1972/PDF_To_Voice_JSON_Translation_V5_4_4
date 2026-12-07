/* V5.3.1 - NEW file (ES5, old Edge). Makes the volume bar control the REAL sound level of the PC through the new system-volume service (GET / POST /api/v1/volume).
   Why: the bar only scaled the next spoken sentence in the browser, and the Edge online "Natural" voices ignore that - the bar looked dead.
   It does not change the bar: it listens to it (aria-valuenow), sends the level to the PC (a short pause after the last move, so dragging stays smooth) and, on
   start, reads the PC's level back so the bar shows the truth. If the service says "not supported" (a server without a sound card, or Linux) or does not answer,
   the old in-browser level keeps working exactly as before. Works with WNVolume (js/v525-volume.js); nothing else is touched. */
(function (root) {
  'use strict';
  var doc = root.document, URL = '/api/v1/volume', sending = null, lastSent = -1, last = -1, supported = false, pollTimer = null, bar = null;

  function http(method, body, done) {
    try {
      var x = new root.XMLHttpRequest(); x.open(method, URL, true); x.timeout = 6000;
      if (body) x.setRequestHeader('Content-Type', 'application/json');
      x.onload = function () { var j = null; try { j = JSON.parse(x.responseText); } catch (e) { /* not json */ } done(x.status === 200 ? j : null); };
      x.onerror = x.ontimeout = function () { done(null); };
      x.send(body ? JSON.stringify(body) : null);
    } catch (e) { done(null); }
  }
  function useSystem(on) { var was = !!root.__wnSysVol; root.__wnSysVol = !!on; if (was !== !!on && root.WNVolume && root.WNVolume.repaint) root.WNVolume.repaint(); }

  function push(pc) {
    if (!supported || pc === lastSent) return;
    lastSent = pc;
    http('POST', { level: pc }, function (j) {
      if (!j || j.supported === false) { supported = false; useSystem(false); }     // fall back to the browser level
      else last = j.level;
    });
  }
  function onMove() {
    if (!bar) return;
    var pc = parseInt(bar.getAttribute('aria-valuenow'), 10);
    if (isNaN(pc) || pc === last) return;
    if (sending) root.clearTimeout(sending);
    sending = root.setTimeout(function () { sending = null; push(pc); }, 60);
  }

  /* what the PC says now (also when the keyboard's own volume keys were used): the bar follows, only while nobody is dragging it */
  function readBack() {
    if (doc.hidden || sending) return;
    http('GET', null, function (j) {
      if (!j || j.supported === false) { if (supported) { supported = false; useSystem(false); } return; }
      var pc = j.muted ? 0 : j.level;
      if (pc !== last && root.WNVolume && !sending) { last = pc; lastSent = pc; if (!j.muted) root.WNVolume.set(j.level / 100); else root.WNVolume.repaint(); }
    });
  }

  function start() {
    bar = doc.getElementById('wnVol');
    if (!bar || !root.WNVolume) return;
    http('GET', null, function (j) {
      if (!j || j.supported !== true) return;                   // keep the browser-level volume
      supported = true; useSystem(true);
      last = lastSent = j.muted ? 0 : j.level;
      if (!j.muted) root.WNVolume.set(j.level / 100); else root.WNVolume.repaint();
      if (root.MutationObserver) new root.MutationObserver(onMove).observe(bar, { attributes: true, attributeFilter: ['aria-valuenow'] });
      pollTimer = root.setInterval(readBack, 5000);
    });
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { _http: http, _start: start }; return; }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { root.setTimeout(start, 300); }); else root.setTimeout(start, 300);
})(typeof window !== 'undefined' ? window : this);
