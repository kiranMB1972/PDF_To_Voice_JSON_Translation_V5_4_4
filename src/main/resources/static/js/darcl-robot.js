/* V5.2.0 - the animated DARCL robot (new design). NEW file, ES5, CSS animation only (css/v52.css). Sits at the bottom-left of the window, pointer-friendly, never covers a control.
   Idle: it bobs, blinks and its antenna pulses. DARCL On: green eyes, waves now and then. DARCL Off: grey, eyes closed, no wave. While the reader is speaking: it walks to and fro. Click: a short speech bubble. */
(function (root) {
  'use strict';
  var doc = root.document, bot = null, bubble = null, lastOn = null, lastPlay = null;
  /* V5.2.3 - 3D / HD depth, drawn ONCE as vector art (gradients, rim light, glossy highlights, ground shadow). Nothing here is animated per frame:
     the moving parts are the same cheap transforms as before, so the depth costs no extra CPU. */
  var SVG = '<svg viewBox="0 0 64 84" width="64" height="84" aria-hidden="true" focusable="false">' +
    '<defs>' +
    '<linearGradient id="drBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5aa2f0"/><stop offset=".45" stop-color="#1d5fb4"/><stop offset="1" stop-color="#0d3a7a"/></linearGradient>' +
    '<linearGradient id="drGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset=".5" stop-color="#e6b830"/><stop offset="1" stop-color="#9a6b0c"/></linearGradient>' +
    '<linearGradient id="drLimb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f1cf62"/><stop offset=".55" stop-color="#c99a1c"/><stop offset="1" stop-color="#7d5a08"/></linearGradient>' +
    '<radialGradient id="drScreen" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#1a4f94"/><stop offset="1" stop-color="#06193a"/></radialGradient>' +
    '<radialGradient id="drEyeG" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#eafff2"/><stop offset=".5" stop-color="#7dffb0"/><stop offset="1" stop-color="#1fae63"/></radialGradient>' +
    '<radialGradient id="drShadow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
    '</defs>' +
    '<ellipse cx="32" cy="81" rx="21" ry="3.2" fill="url(#drShadow)"/>' +
    '<line x1="32" y1="4" x2="32" y2="14" stroke="url(#drLimb)" stroke-width="3" stroke-linecap="round"/><circle class="dr-ant" cx="32" cy="4" r="4" fill="url(#drGold)"/><circle cx="30.8" cy="2.8" r="1.2" fill="#fff" opacity=".85"/>' +
    '<rect x="14" y="14" width="36" height="28" rx="9" fill="url(#drBody)" stroke="url(#drGold)" stroke-width="2.5"/>' +
    '<path d="M19 18 Q32 13.5 45 18" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>' +
    '<rect x="19" y="21" width="26" height="13" rx="6" fill="url(#drScreen)" stroke="#0b2a55" stroke-width="1"/>' +
    '<ellipse class="dr-eye" cx="26" cy="27.5" rx="3.4" ry="4" fill="url(#drEyeG)"/><ellipse class="dr-eye" cx="38" cy="27.5" rx="3.4" ry="4" fill="url(#drEyeG)"/>' +
    '<path d="M21 23 Q32 21 43 23" fill="none" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".25"/>' +
    '<rect x="18" y="44" width="28" height="22" rx="7" fill="url(#drBody)" stroke="url(#drGold)" stroke-width="2.5"/>' +
    '<path d="M22 47 Q32 44.5 42 47" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".35"/>' +
    '<circle cx="32" cy="55" r="5" fill="url(#drGold)" stroke="#7d5a08" stroke-width=".8"/><text x="32" y="57.6" font-size="6.4" text-anchor="middle" fill="#0b2a55" font-weight="bold">D</text>' +
    '<g class="dr-arm-l"><rect x="8" y="46" width="9" height="5" rx="2.5" fill="url(#drGold)"/><rect x="5" y="49" width="6" height="12" rx="3" fill="url(#drLimb)"/></g>' +
    '<g class="dr-arm-r"><rect x="47" y="46" width="9" height="5" rx="2.5" fill="url(#drGold)"/><rect x="53" y="49" width="6" height="12" rx="3" fill="url(#drLimb)"/></g>' +
    '<rect class="dr-leg-l" x="21" y="66" width="8" height="12" rx="3" fill="url(#drLimb)"/><rect class="dr-leg-r" x="35" y="66" width="8" height="12" rx="3" fill="url(#drLimb)"/>' +
    '</svg>';
  function state() { var h = root.PDFVOICE_hooks; try { return h ? h.state() : null; } catch (e) { return null; } }
  function say(t) {
    if (!bubble) return; bubble.textContent = t; bubble.className = 'darcl-bubble show';
    root.clearTimeout(say.t); say.t = root.setTimeout(function () { bubble.className = 'darcl-bubble'; }, 4200);
  }
  function tick() {
    if (!bot) return;
    var chip = doc.getElementById('darclChip'), on = !!(chip && /\bon\b/.test(chip.className));
    var s = state(), play = !!(s && s.playing);
    if (on !== lastOn) { bot.className = 'darcl-bot ' + (on ? 'on' : 'off') + (play ? ' walking' : ''); lastOn = on; lastPlay = play; }
    else if (play !== lastPlay) { bot.className = 'darcl-bot ' + (on ? 'on' : 'off') + (play ? ' walking' : ''); lastPlay = play; }
  }
  function init() {
    if (doc.getElementById('darclBot')) return;
    bot = doc.createElement('div'); bot.id = 'darclBot'; bot.className = 'darcl-bot off'; bot.setAttribute('role', 'img'); bot.setAttribute('aria-label', 'DARCL robot');
    /* V5.3: the robot stood still on most PCs (the slow-PC 'lite' mode and Windows 'animation effects off' stopped every animation). The picture now sits in its own
       layer (.dr-body) so that the whole-robot moves (bob, sway, walk) are plain GPU transforms that keep running there at no CPU cost. OLD V5.2.3: bot.innerHTML = SVG; */
    bot.innerHTML = '<span class="dr-body">' + SVG + '</span>'; bubble = doc.createElement('div'); bubble.className = 'darcl-bubble'; bot.appendChild(bubble);
    bot.addEventListener('click', function () {
      var chip = doc.getElementById('darclChip');
      say(chip && /\bon\b/.test(chip.className) ? 'DARCL is on - I am watching the servers for you!' : 'DARCL is off - start Run_All.bat so I can watch the servers.');
    });
    doc.body.appendChild(bot); tick(); root.setInterval(tick, 1000);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
