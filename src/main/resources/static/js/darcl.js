/* DarclChip (V5.0.1) - NEW file. "DARCL On / Off" in the top line: is the robot (robot.jar, started by Run_All.bat) watching the services?
   Asks /api/v1/darcl/status (the robot's heartbeat file) every 10 s. Click = the details in the message window. ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, chip = null, last = null;
  function show(j) {
    if (!chip) return;
    var on = !!(j && j.on);
    chip.className = 'darcl-chip ' + (on ? 'on' : 'off');
    chip.textContent = '🤖 DARCL ' + (on ? 'On' : 'Off');
    chip.title = (j && j.hint) || 'DARCL status unknown (older server)';
    last = j;
  }
  function check() {
    if (!root.fetch) return;
    /* V5.4.4: while the AWAKE GUARD is waking the application up, a missed answer does not turn DARCL grey ("DARCL non-responsive", 7 Dec 2026) -
       the chip says "waking" and the next answer decides. OLD V5.0.1: ... .catch(function () { show(null); }); */
    root.fetch('/api/v1/darcl/status').then(function (r) { return r.ok ? r.json() : null; }).then(show).catch(function () {
      if (chip && root.WNAwake && root.WNAwake.busy && root.WNAwake.busy()) { chip.textContent = '🤖 DARCL waking ...'; chip.title = 'The application is waking up after a rest - one moment.'; return; }
      show(null);
    });
  }
  root.WNDarcl = { check: check };                                                     // V5.4.4: the awake guard asks again the moment the server answers
  function init() {
    var box = doc.querySelector('.gamesbox'); if (!box || doc.getElementById('darclChip')) return;
    chip = doc.createElement('button'); chip.type = 'button'; chip.id = 'darclChip'; chip.className = 'darcl-chip off'; chip.textContent = '🤖 DARCL ...';
    box.appendChild(chip);
    chip.addEventListener('click', function () {
      var t = last ? (last.hint + (last.services && last.services.length ? ' Services: ' + last.services.join(', ') : '') + (last.actions && last.actions.length ? ' Last action: ' + last.actions[last.actions.length - 1] : '')) : 'DARCL status unknown.';   /* V5.4.4: + what DARCL did lately */
      try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('DARCL', t, last && last.on ? 'ok' : 'warn'); } catch (e) { /* optional */ }
      check();
    });
    check(); root.setInterval(check, 10000);
    /* V5.2: while it still says Off, ask again after 1.5 / 4 / 8 s (the shadow DARCL inside the application beats within a second of the start) - On shows up at once, not after 10 s */
    [1500, 4000, 8000].forEach(function (ms) { root.setTimeout(function () { if (!last || !last.on) check(); }, ms); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
