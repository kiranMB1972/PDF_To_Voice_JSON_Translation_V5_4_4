/* V5.3.3.3 - NEW file (ES5, old Edge). ONE TOP TOOL AT A TIME (owner, 4 Dec 2026, screenshot 12:36):
   "Screen's panel stays open while Check voices opens, and the others too - wrong. Any of the 5 top buttons must work ONE at a time: when another is clicked,
    the one that is open closes by itself. Worst: Messages > Log opened a window that covered everything while the preview panels were still open."
   The 5 top tools: Screen (#stOpen -> #stPanel), Check voices (#voiceDoctorBtn -> #voiceDoctor), Games (#gamesSel -> the game windows),
   Messages (#msgTopBtn -> #msgWin, + the Log panel), DARCL (#darclChip -> its details are shown in the Messages panel).
   Rules:
     - pressing one of them first closes whatever another one has open (capture phase, before that button's own handler runs);
     - Esc closes the open top tool;
     - "Log" in the Messages panel no longer opens a second Edge window / tab (never two Edge windows): today's log is shown in a small panel in the same
       top-right corner, in place of the Messages list, and closes like the others;
     - NONE of these touches the voice, the page being read or the text previews: closing Check voices only stops a sample (js/voice-doctor.js) and
       the reader goes on by itself (js/speech.js). Nothing else in this file calls the speech engine, the player or the language list.
   The tools' own files are unchanged apart from one line in voice-doctor.js (a close handle) and the Log button (js/v531-activity-log.js). */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  function $(id) { return doc.getElementById(id); }
  function shown(el) { return !!el && !el.hidden && el.style.display !== 'none'; }

  /* ---------- close each tool (only its own panel) ---------- */
  var CLOSE = {
    screen: function () { var p = $('stPanel'); if (shown(p)) p.hidden = true; },
    voices: function () { var d = root.__wnVoiceDoctor; if (d && d.isOpen && d.isOpen()) d.close(); else { var b = $('voiceDoctor'); if (b && b.parentNode) b.parentNode.removeChild(b); } },
    games: function () {
      var gm = $('gm-modal'); if (gm && /\bopen\b/.test(gm.className)) { var c = $('gm-close'); if (c) c.click(); }
      var gv = $('gv-modal'); if (shown(gv) && root.WNGamesV1 && root.WNGamesV1.close) root.WNGamesV1.close();
    },
    logcheck: function () { if (root.WNLogCheck && root.WNLogCheck.isOpen()) root.WNLogCheck.close(); },   // V5.4: the Admin's "Log check" (js/v54-logcheck.js) is the 6th
    /* V5.4.1: the Messages panel is no longer a top tool - it flashes 8 seconds by itself after each action (js/msg-window.js), so opening another tool
       must not burst it away. Only the in-page Log closes here. Old body:
      logClose(); var w = $('msgWin'); if (shown(w)) { var x = w.querySelector('.mw-close'); if (x) x.click(); else w.hidden = true; } */
    messages: function () { logClose(); }
  };
  function closeOthers(keep) { for (var k in CLOSE) if (k !== keep && Object.prototype.hasOwnProperty.call(CLOSE, k)) { try { CLOSE[k](); } catch (e) { /* a tool that is not on this page */ } } }

  function which(t) {
    if (!t || !t.closest) return null;
    if (t.closest('#stOpen')) return 'screen';
    if (t.closest('#voiceDoctorBtn')) return 'voices';
    if (t.closest('#gamesSel')) return 'games';
    if (t.closest('#msgTopBtn') || t.closest('#msgChip')) return 'messages';
    if (t.closest('#darclChip')) return 'darcl';
    if (t.closest('#logCheckBtn')) return 'logcheck';
    return null;
  }
  function onPress(e) {
    var k = which(e.target); if (!k) return;
    if (k === 'darcl') {                                                   // DARCL's details are written into the Messages panel: that is the one left open
      closeOthers('messages');
      /* V5.4.1: DARCL's details flash in the message panel by themselves (js/darcl.js posts them) - no Messages button any more. Old line:
      root.setTimeout(function () { var w = $('msgWin'); if (w && w.hidden) { var b = $('msgTopBtn'); if (b) b.click(); else w.hidden = false; } }, 60); */
      return;
    }
    closeOthers(k);
  }

  /* ---------- the Log, inside the page (no second Edge window) ---------- */
  var logBox = null;
  function logClose() { if (logBox) { logBox.hidden = true; } }
  function logOpen() {
    closeOthers('messages');
    var w = $('msgWin');
    if (!logBox) {
      logBox = doc.createElement('section'); logBox.id = 'wnLogPanel'; logBox.setAttribute('role', 'dialog'); logBox.setAttribute('aria-label', "Today's activity log");
      logBox.innerHTML = '<div class="wl-bar"><b>&#128221; Today\'s log</b><button type="button" class="wl-btn wl-back" title="Back to the messages">&#8592; Messages</button>' +
        '<button type="button" class="wl-btn wl-x" aria-label="Close" title="Close">&#10005;</button></div><pre class="wl-txt">Loading...</pre>';
      doc.body.appendChild(logBox);
      logBox.querySelector('.wl-x').onclick = function () { logClose(); };
      logBox.querySelector('.wl-back').onclick = function () { logClose(); var b = $('msgTopBtn'), m = $('msgWin'); if (m && m.hidden) { if (b) b.click(); else m.hidden = false; } };
    }
    if (shown(w)) { var x = w.querySelector('.mw-close'); if (x) x.click(); }   // the log takes the Messages panel's place, it never sits on top of it
    logBox.hidden = false;
    var pre = logBox.querySelector('.wl-txt'); pre.textContent = 'Loading...';
    if (!root.fetch) { pre.textContent = 'This browser cannot load the log.'; return; }
    root.fetch('/api/v1/activity?lines=500', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : 'The log could not be read (' + r.status + ').'; })
      .then(function (t) { var lines = String(t || '').split('\n'); pre.textContent = lines.reverse().join('\n') || 'Nothing written today yet.'; pre.scrollTop = 0; })   // newest first
      ['catch'](function () { pre.textContent = 'The log could not be read (server not answering).'; });
  }
  function wireLog() {
    var b = doc.querySelector('#msgWin .mw-log'); if (!b || b.__wnLog) return !!b;
    b.__wnLog = true;
    /* V5.3.3.3: was (js/v531-activity-log.js): a.onclick = function () { flush(); setTimeout(function () { root.open(URL + '?lines=500', '_blank'); }, 400); };
       the activity file is still written the same way; only HOW it is shown changed */
    var old = b.onclick;
    b.onclick = function () { try { if (root.PDFVOICE_activityFlush) root.PDFVOICE_activityFlush(); } catch (e) { /* ignore */ } root.setTimeout(logOpen, 400); };
    b.title = "Show today's activity log (inside this window)";
    return true;
  }

  function init() {
    doc.addEventListener('click', onPress, true);
    doc.addEventListener('mousedown', function (e) { if (which(e.target) === 'games') closeOthers('games'); }, true);   // the games list opens on mouse down
    doc.addEventListener('focusin', function (e) { if (which(e.target) === 'games') closeOthers('games'); }, true);
    doc.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.keyCode !== 27) return;
      if (logBox && !logBox.hidden) { logClose(); return; }
      if (root.__wnVoiceDoctor && root.__wnVoiceDoctor.isOpen && root.__wnVoiceDoctor.isOpen()) root.__wnVoiceDoctor.close();
    });
    var n = 0, t = root.setInterval(function () { if (wireLog() || ++n > 40) root.clearInterval(t); }, 500);
  }
  root.WNTopOne = { closeOthers: closeOthers, openLog: logOpen, closeLog: logClose };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
