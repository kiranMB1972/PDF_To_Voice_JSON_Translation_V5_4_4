/* Top-right "Entertainment Games" drop-down. The games live in the separate Games microservice (folder games-service,
   default http://localhost:8095); this file only lists them and opens one in a pop-out window (Esc closes). */
(function () {
  'use strict';
  var sel = document.getElementById('gamesSel');
  if (!sel) return;
  var base = '', frame = null, modal, box, closeBtn;

  /* V4.4.1: the game opens nearly full-window with a title bar (Full screen + Close always visible); the drop-down gives up the
     keyboard focus at once, so the arrow keys drive the GAME (before, they changed the drop-down and the game could not be reached). */
  var titleEl, fsBtn;
  function buildModal() {
    modal = document.createElement('div'); modal.id = 'gm-modal';
    box = document.createElement('div'); box.id = 'gm-box';
    var bar = document.createElement('div'); bar.id = 'gm-bar';
    titleEl = document.createElement('span'); titleEl.id = 'gm-title';
    fsBtn = document.createElement('button'); fsBtn.id = 'gm-full'; fsBtn.type = 'button'; fsBtn.textContent = '\u26F6 Full screen';
    closeBtn = document.createElement('button'); closeBtn.id = 'gm-close'; closeBtn.type = 'button'; closeBtn.textContent = 'Close (Esc)';
    bar.appendChild(titleEl); bar.appendChild(fsBtn); bar.appendChild(closeBtn);
    box.appendChild(bar); modal.appendChild(box); document.body.appendChild(modal);
    closeBtn.addEventListener('click', closeGame);
    fsBtn.addEventListener('click', toggleFull);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeGame(); });
    document.addEventListener('fullscreenchange', function () { if (fsBtn) fsBtn.textContent = document.fullscreenElement ? '\u2752 Window' : '\u26F6 Full screen'; focusGame(); });
  }
  function toggleFull() {
    try {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      if (box.requestFullscreen) box.requestFullscreen().catch(function () { /* not allowed here: the near-full window stays */ });
    } catch (e) { /* ignore */ }
  }
  function focusGame() { if (!frame) return; try { frame.focus(); frame.contentWindow.focus(); } catch (e) { /* cross-origin: frame.focus() is enough */ } }
  function openGame(file, title) {
    if (!modal) buildModal();
    if (frame) frame.remove();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // the drop-down must not keep the arrow keys
    frame = document.createElement('iframe'); frame.title = title; frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock');
    frame.setAttribute('allow', 'fullscreen; autoplay; gamepad'); frame.tabIndex = 0;
    frame.addEventListener('load', focusGame);
    frame.src = base + '/games/' + file; box.appendChild(frame);
    titleEl.textContent = '\uD83C\uDFAE ' + title;
    modal.classList.add('open'); document.body.classList.add('gm-open');
    setTimeout(focusGame, 300);
  }
  function closeGame() {
    if (document.fullscreenElement && document.exitFullscreen) { try { document.exitFullscreen(); } catch (e) { /* ignore */ } }
    if (modal) modal.classList.remove('open'); document.body.classList.remove('gm-open');
    if (frame) { frame.remove(); frame = null; }
  }

  /* V5: the gold pill shows game ICONS instead of the words "Entertainment Games" (the name stays in aria-label / title). The old texts (loading / start the games service)
     now go to the tooltip and to the floating message window (event "wn-message"). */
  var ICONS = '\uD83C\uDFAE \uD83D\uDD79\uFE0F \uD83C\uDFCE\uFE0F \uD83E\uDDE9 \uD83C\uDFB2 \uD83D\uDE80 \u25BE';
  function say(text, kind) { try { document.dispatchEvent(new CustomEvent('wn-message', { detail: { source: 'games', text: text, kind: kind || 'info' } })); } catch (e) { /* old browser: no message window */ } }
  function placeholder(text, disabled) {
    sel.innerHTML = ''; var o = document.createElement('option'); o.value = ''; o.textContent = ICONS; sel.appendChild(o); sel.disabled = !!disabled;
    sel.title = text ? 'Entertainment Games - ' + text : 'Entertainment Games';
    browserGames();
  }
  /* V5.3.3.3 - ONE games list (owner): the "Games V1.0" games (typing, letters, memory - they run in the browser, no service needed) are the first group of this
     list; the games of the games service follow. Before: a separate "Games V1.0" button beside this list. */
  function browserGames() {
    var v1 = window.WNGamesV1; if (!v1 || !v1.list) return;
    var grp = document.createElement('optgroup'); grp.label = '\uD83C\uDFB2 Games V1.0 (always ready)';
    v1.list.forEach(function (g) { var o = document.createElement('option'); o.value = '__gv_' + g[0]; o.textContent = g[1]; grp.appendChild(o); });
    sel.appendChild(grp);
    if (sel.disabled) sel.disabled = false;                              // the browser games can be played while the service list is still loading
  }
  function playBrowserGame(v) {
    if (v.indexOf('__gv_') !== 0 || !window.WNGamesV1) return false;
    window.WNGamesV1.play(v.slice(5)); sel.value = ''; sel.blur(); return true;
  }
  sel.addEventListener('change', function () { if (sel.value) playBrowserGame(sel.value); });
  /* js/v531-games.js loads after this file: its group is added as soon as the page is ready (the service list may still be loading) */
  function lateGroup() { if (!sel.querySelector('option[value^="__gv_"]')) browserGames(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lateGroup); else setTimeout(lateGroup, 0);

  function fill(list) {
    placeholder('', false);
    var rec = document.createElement('option'); rec.value = '__recommend'; rec.textContent = '\uD83E\uDD16 Surprise me (AI pick)'; sel.appendChild(rec);
    var groups = {}, order = [];
    list.forEach(function (g) {
      if (!groups[g.group]) { groups[g.group] = document.createElement('optgroup'); groups[g.group].label = g.group; order.push(g.group); }
      var o = document.createElement('option'); o.value = g.file; o.textContent = g.icon + '  ' + g.name; o.title = g.blurb + '  -  ' + g.controls; o.setAttribute('data-id', g.id);
      groups[g.group].appendChild(o);
    });
    order.forEach(function (k) { sel.appendChild(groups[k]); });
  }

  function recommend(list) {
    fetch(base + '/api/ai/recommend?mood=fun').then(function (r) { return r.json(); }).then(function (d) {
      var g = list.filter(function (x) { return x.id === d.recommendedGameId; })[0] || list[0];
      if (g) openGame(g.file, g.name);
    }).catch(function () { if (list[0]) openGame(list[0].file, list[0].name); });
  }

  function load() {
    placeholder('loading...', true);
    fetch('/api/config').then(function (r) { return r.json(); }).then(function (c) { base = c.gamesServiceUrl; return fetch(base + '/api/games'); })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (list) {
        fill(list);
        sel.onchange = function () {
          var v = sel.value; if (!v || v.indexOf('__gv_') === 0) return;   // V5.3.3.3: browser games are opened by the listener above
          if (v === '__recommend') recommend(list);
          else { var g = list.filter(function (x) { return x.file === v; })[0]; openGame(v, g ? g.name : 'Game'); }
          sel.value = '';                                              // ready for the next choice
          sel.blur();
        };
      })
      .catch(function () {
        placeholder('the games service is not running - run games-service\\RunGames.bat (port 8095), then click here to retry', false);
        say('The games are not available yet: run games-service\\RunGames.bat (port 8095), then click the games button to retry.', 'warn');
        sel.onfocus = function () { sel.onfocus = null; load(); };
      });
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeGame(); });
  window.addEventListener('message', function (e) { if (e.data && e.data.type === 'close-game') closeGame(); });
  load();
})();
