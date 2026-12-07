/* MessageWindow (V5) - NEW file. A small floating window, separate from the main screen, that shows the text messages the person needs to see about what he just did:
   the file he chose, the drop-downs he changed, the buttons he pressed, and the status lines the app writes (JSON progress, background pages, voice, page loading, engine, notices...).
   The main screen is only READ here (MutationObserver) - nothing in the working logic was changed. One row per source: a source that talks again updates its row (no scrolling spam),
   the newest row is on top. The title bar drags the window; "_" folds it into a small "Messages" chip. Other scripts can write to it:
       document.dispatchEvent(new CustomEvent('wn-message', { detail: { source: 'games', text: '...', kind: 'info' | 'ok' | 'warn' | 'err' } }))   or   WNMessages.post(source, text, kind)
   ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, win, list, countEl, chip, rows = {}, order = [], MAX = 9, unread = 0, folded = false;
  /* V5.4.1 (owner, 4 Dec 2026): FLASH PANEL. The "Messages" button is gone. Whatever is done on the main screen (a button, a list, a file) flashes its message
     in THIS panel at the top right; the panel stays 8 seconds (mouse over it = it waits) and then leaves in a confetti burst (the X does the same at once).
     The panel shows only the messages of that flash; the status lines the app writes are still mirrored, but they never open the panel by themselves.
     Everything is still written to the activity log (js/v531-activity-log.js) - nothing is lost. */
  var FLASH = true, FLASH_MS = 8000, session = [], fTimer = null, fLeft = 0, fStart = 0, fBar = null, fHover = false;

  /* mirrored status lines: element id -> [label, icon] */
  var WATCH = {
    jsonProgress: ['JSON', '📄'], bgProgress: ['Background pages', '🔄'], voiceInfo: ['Voice', '🔊'], readInfo: ['Page loading', '⚡'],
    status: ['Player', '▶️'], flowInfo: ['Translation flow', '🌐'], skipInfo: ['Skipped pages', '⏭️'], engineChip: ['Engine', '⚙️'],
    ocrBanner: ['Picture pages', '🖼️'], transTag: ['Reading now', '📖'], origTag: ['Original', '📃']
  };
  /* what the person does: drop-downs and buttons */
  var SELECTS = { targetSel: 'Language', accentSel: 'Accent', modeSel: 'Mode', ttsSel: 'Voice engine', voiceSel: 'Voice', audienceSel: 'Audience', gamesSel: 'Games' };   /* V5.3.1: styleSel: 'Style' removed (no Style drop-down) */
  var BUTTONS = { analyzeBtn: 'Analyze', prevBtn: 'Prev', playBtn: 'Play', stopBtn: 'Stop', nextBtn: 'Next', jsonTransBtn: 'Translate JSON & speak', pretransBtn: 'Translate all pages in background',
    jsonOrigBtn: 'Original JSON', selfTestBtn: 'Test translation', voiceDoctorBtn: 'Check voices' };

  function clean(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').replace(/^[\s•\-]+/, '').trim(); }
  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function now() { var d = new Date(); return two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()); }
  function mk(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function build() {
    if (doc.getElementById('msgWin')) return false;
    win = mk('section', ''); win.id = 'msgWin'; win.setAttribute('role', 'log'); win.setAttribute('aria-live', 'polite'); win.setAttribute('aria-label', 'Messages');
    var bar = mk('div', 'mw-bar'), title = mk('b', '', '💬 Messages'); countEl = mk('span', 'mw-count', '0');
    var fold = mk('button', 'mw-btn', '_'); fold.type = 'button'; fold.title = 'Fold into a small chip';
    /* V5.3.3.3 (owner, 4 Dec 2026: "the Messages close button (X) is not working"): the X only CLEARED the list, so the panel stayed open. The X now CLOSES the
       panel (the "Messages" button at the top opens it again, nothing is lost); clearing the list has its own small broom button. Old line:
    var clear = mk('button', 'mw-btn', '✕'); clear.type = 'button'; clear.title = 'Clear the messages'; */
    var clear = mk('button', 'mw-btn mw-clear', '🧹'); clear.type = 'button'; clear.title = 'Clear the messages';
    var shut = mk('button', 'mw-btn mw-close', '✕'); shut.type = 'button'; shut.title = 'Close the messages panel (the Messages button opens it again)'; shut.setAttribute('aria-label', 'Close');
    bar.appendChild(title); bar.appendChild(countEl); bar.appendChild(fold); bar.appendChild(clear); bar.appendChild(shut);
    list = mk('ul', 'mw-list'); list.appendChild(mk('li', 'mw-empty', 'What you do (files, lists, buttons) and what the app is doing shows here.'));
    win.appendChild(bar); win.appendChild(list);
    chip = mk('button', ''); chip.type = 'button'; chip.id = 'msgChip'; chip.textContent = '💬 Messages'; chip.hidden = true; chip.title = 'Open the message window';
    doc.body.appendChild(win); doc.body.appendChild(chip);
    fold.onclick = function () { setFolded(true); };
    chip.onclick = function () { setFolded(false); };
    clear.onclick = function () { rows = {}; order = []; unread = 0; render(); };
    shut.onclick = function () { autoFolded = false; if (FLASH) { flashOut(); return; } setFolded(true); };   /* V5.4.1: the X bursts the panel away at once */
    if (FLASH) {
      fold.hidden = true; clear.hidden = true; win.hidden = true; win.className = 'mw-flash';
      var track = mk('div', 'mw-track'); fBar = mk('div', 'mw-bar8'); track.appendChild(fBar); win.appendChild(track);
      win.addEventListener('mouseenter', function () { if (win.hidden) return; fHover = true; root.clearTimeout(fTimer); fLeft = Math.max(0, fLeft - (Date.now() - fStart)); freezeBar(); });
      win.addEventListener('mouseleave', function () { if (!fHover) return; fHover = false; runFlash(Math.min(Math.max(fLeft, 800), 2000)); });
    }
    dragify(win, bar);
    return true;
  }
  /* when the School Login door is open and the free space beside the blocks is too small for this window, it folds into its chip by itself and comes back when the door shuts */
  var autoFolded = false;
  function doorRoom() {
    var open = (doc.documentElement.className || '').indexOf('door-open') >= 0, shell = doc.querySelector('.shell'), door = doc.getElementById('schoolPanel');
    if (!win || !shell || !door || FLASH) return;   /* V5.4.1: the flash panel is never folded away */
    if (open) {
      var room = (root.innerWidth || 1400) - door.offsetWidth - 46 - shell.getBoundingClientRect().right;
      if (!folded && room < 250) { autoFolded = true; setFolded(true); }
    } else if (autoFolded) { autoFolded = false; setFolded(false); }
  }
  function setFolded(f) {
    if (FLASH) { folded = false; chip.hidden = true; return; }   /* V5.4.1: no chip, no folding - the panel only flashes */
    folded = f; win.hidden = f; chip.hidden = !f;
    if (!f) { unread = 0; chip.className = ''; }
  }

  /* drag the window by its title bar (pointer events; stays inside the screen) */
  function dragify(box, handle) {
    var st = null;
    handle.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.tagName === 'BUTTON') return;
      var r = box.getBoundingClientRect(); st = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    handle.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      var w = box.offsetWidth, h = box.offsetHeight, vw = root.innerWidth || 1200, vh = root.innerHeight || 700;
      var x = Math.max(4, Math.min(vw - w - 4, e.clientX - st.dx)), y = Math.max(4, Math.min(vh - 40, e.clientY - st.dy));
      box.style.left = x + 'px'; box.style.top = y + 'px'; box.style.right = 'auto'; box.style.bottom = 'auto';
      if (chip) { chip.style.left = x + 'px'; chip.style.top = y + 'px'; chip.style.right = 'auto'; chip.style.bottom = 'auto'; }
    });
    function end(e) { if (st && (!e || e.pointerId === st.id)) { try { handle.releasePointerCapture(st.id); } catch (err) { /* ignore */ } st = null; } }
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  }

  function render() {
    if (!list) return;
    while (list.firstChild) list.removeChild(list.firstChild);
    var show = FLASH ? order.filter(function (id) { return session.indexOf(id) >= 0; }) : order;
    if (FLASH) {
      show.forEach(function (id) { list.appendChild(rowEl(id)); });
      countEl.textContent = String(show.length);
      return;
    }
    if (!order.length) { list.appendChild(mk('li', 'mw-empty', 'What you do (files, lists, buttons) and what the app is doing shows here.')); countEl.textContent = '0'; return; }
    order.forEach(function (id) { list.appendChild(rowEl(id)); });
    countEl.textContent = String(order.length);
  }
  function rowEl(id) {
    var r = rows[id], li = mk('li', 'mw-row ' + (r.kind || 'info')), main = mk('div', 'mw-main'), src = mk('div', 'mw-src');
    src.appendChild(mk('span', '', r.label)); src.appendChild(mk('span', '', r.time));
    main.appendChild(src); main.appendChild(mk('div', 'mw-txt', r.text));
    li.appendChild(mk('span', 'mw-ico', r.icon || '💬')); li.appendChild(main);
    if (r.action) {                                                   // V5.4.1: a message that can do something (e.g. "read it as Sanskrit") - click it
      li.className += ' mw-click'; li.title = 'Click to do it';
      li.addEventListener('click', function () { var a = r.action; r.action = null; try { a(); } catch (e) { /* ignore */ } flashOut(); });
    }
    return li;
  }

  /* ---- V5.4.1: the 8-second flash ---- */
  function freezeBar() { if (!fBar) return; var w = fBar.getBoundingClientRect().width, p = fBar.parentNode.getBoundingClientRect().width; fBar.style.transition = 'none'; if (p) fBar.style.width = (100 * w / p) + '%'; }
  function runFlash(d) {
    root.clearTimeout(fTimer); fStart = Date.now(); fLeft = d;
    if (fBar) { fBar.style.transition = 'none'; fBar.style.width = (100 * d / FLASH_MS) + '%'; void fBar.offsetWidth; fBar.style.transition = 'width ' + d + 'ms linear'; fBar.style.width = '0%'; }
    fTimer = root.setTimeout(flashOut, d);
  }
  function flashIn(id) {
    if (!win) return;
    var at = session.indexOf(id); if (at >= 0) session.splice(at, 1); session.unshift(id); while (session.length > 4) session.pop();
    var was = win.hidden; win.hidden = false; render();
    if (was) { win.classList.remove('mw-in'); void win.offsetWidth; win.classList.add('mw-in'); }
    if (!fHover) runFlash(FLASH_MS); else fLeft = FLASH_MS;
  }
  function flashOut() {
    root.clearTimeout(fTimer); fTimer = null; fHover = false;
    if (!win || win.hidden) { session = []; return; }
    var r = win.getBoundingClientRect();
    win.hidden = true; session = []; render();
    try { if (r.width && root.WNV530 && root.WNV530.confetti) root.WNV530.confetti(r.left + r.width / 2, r.top + r.height / 2, null, { rect: r }); } catch (e) { /* confetti is a bonus */ }
  }

  /* put (or update) one row - id = the source, label / icon = how it is shown, kind = info | ok | warn | err | act */
  function post(id, text, kind, label, icon, quiet, action) {
    text = clean(text);
    if (!text || !win) return false;
    if (text.length > 220) text = text.slice(0, 217) + '...';
    var r = rows[id];
    if (r && r.text === text && (kind || 'info') === r.kind && (quiet || !FLASH)) return false;           // nothing new (V5.4.1: the same button pressed again flashes again)
    if (!kind) kind = /fail|error|cannot|could not|not running|not available|stopped/i.test(text) ? 'err' : /warn|waiting|slow|missing|needs/i.test(text) ? 'warn' : /ready|done|all \d+ pages|saved|finished|ok\b/i.test(text) ? 'ok' : 'info';
    rows[id] = { text: text, kind: kind, label: label || (r && r.label) || id, icon: icon || (r && r.icon) || '💬', time: now(), action: action || null };
    var at = order.indexOf(id); if (at >= 0) order.splice(at, 1);
    order.unshift(id); while (order.length > MAX) delete rows[order.pop()];
    if (FLASH) { if (!quiet) flashIn(id); else if (!win.hidden && session.indexOf(id) >= 0) render(); return true; }   /* V5.4.1: status lines never open the panel */
    if (folded && kind !== 'act') { unread++; chip.className = 'unread'; }
    render();
    return true;
  }

  /* ---- read the main screen ---- */
  function readNode(id) { var n = doc.getElementById(id); return n ? clean(n.textContent) : ''; }
  function watch() {
    if (!root.MutationObserver) return;
    var timers = {};
    Object.keys(WATCH).forEach(function (id) {
      var n = doc.getElementById(id); if (!n) return;
      function push() { timers[id] = null; var t = readNode(id); if (!t) return; post(id, t, null, WATCH[id][0], WATCH[id][1], true); }   /* V5.4.1: quiet - a status line alone never flashes the panel */
      new root.MutationObserver(function () { if (!timers[id]) timers[id] = root.setTimeout(push, 180); }).observe(n, { childList: true, characterData: true, subtree: true });
      if (readNode(id) && id !== 'engineChip') push();
    });
    /* error / notice cards: the one-line headline */
    var nt = doc.getElementById('notice');
    if (nt) new root.MutationObserver(function () {
      doc.body.classList.toggle('notice-up', !nt.hidden && /\bvx\b/.test(nt.className));
      if (nt.hidden) return;
      var h = nt.querySelector && nt.querySelector('h3'), t = h ? clean(h.textContent) : clean(nt.textContent).slice(0, 140);
      if (t) post('notice', t, /\binfo\b/.test(nt.className) ? 'info' : /warning/.test(nt.className) ? 'warn' : 'err', 'Notice', '⚠️');
    }).observe(nt, { childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  }

  function opt(sel) { var o = sel.options && sel.options[sel.selectedIndex]; return o ? clean(o.textContent) : clean(sel.value); }
  function actions() {
    var f = doc.getElementById('pdfFile');
    if (f) f.addEventListener('change', function () {
      var x = f.files && f.files[0]; if (!x) return;
      var kb = x.size >= 1048576 ? (x.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(x.size / 1024)) + ' KB';
      post('pdfFile', 'File chosen: ' + x.name + ' (' + kb + '). Press Analyze to read it.', 'act', 'Upload', '📂');
    });
    Object.keys(SELECTS).forEach(function (id) {
      var s = doc.getElementById(id);
      if (s) s.addEventListener('change', function () { var t = opt(s); if (t && id !== 'gamesSel') post(id, SELECTS[id] + ': ' + t, 'act', SELECTS[id], '🎯'); });
    });
    Object.keys(BUTTONS).forEach(function (id) {
      var b = doc.getElementById(id);
      if (b) b.addEventListener('click', function () { post(id, BUTTONS[id] + ' pressed', 'act', 'Button', '🖱️'); });
    });
    /* V5.4.1: EVERY other button of the main screen (page numbers, language chips, the top tools ...) flashes a short message too - "whatever main screen
       button is clicked, only flash a related text message in the notification panel". One delegated listener, nothing added per button. */
    doc.addEventListener('click', function (e) {
      var t = e.target, b = t && t.closest ? t.closest('button, .lp-chip, a[role="button"], #pageLinks a') : null;
      if (!b || !b.closest('.page, .topbar') || BUTTONS[b.id] || b.id === 'schoolTab' || b.id === 'darclChip' || b.disabled) return;
      var name = clean(b.getAttribute('aria-label') || b.textContent || b.title || '').replace(/[✓✔•]/g, '').trim();
      if (!name) return;
      if (/^\d+$/.test(name) && b.closest('#pageLinks')) { post('pageLink', 'Page ' + name + ' chosen', 'act', 'Page', '📄'); return; }
      if (b.closest('#langPacks')) { post('langChip', 'Language chip: ' + name, 'act', 'Language', '🌐'); return; }
      if (name.length > 40) name = name.slice(0, 38) + '...';
      post('btn:' + (b.id || name), name + ' pressed', 'act', 'Button', '🖱️');
    }, false);
    var sb = doc.getElementById('schoolTab');
    if (sb) sb.addEventListener('click', function () { /* the door decides open / shut: say which */ root.setTimeout(function () {
      var o = root.SchoolDoor && root.SchoolDoor.position && root.SchoolDoor.position() > 0.5; post('schoolTab', o ? 'School Login door opened' : 'School Login door closed', 'act', 'School Login', '🎓'); }, 700); });
  }

  function init() {
    if (!doc || !doc.body || !build()) return null;
    doc.body.classList.add('msgwin-on');
    doc.addEventListener('wn-message', function (e) { var d = e && e.detail || {}; post(d.source || 'app', d.text, d.kind || 'info', d.label || d.source || 'App', d.icon, !!d.quiet, typeof d.action === 'function' ? d.action : null); });
    watch(); actions();
    if (root.MutationObserver) new root.MutationObserver(function () { root.setTimeout(doorRoom, 560); }).observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (!FLASH && (root.innerWidth || 1400) < 1360) setFolded(true);   /* V5.4.1: the flash panel is hidden until a message comes */          // a narrow screen has no empty side: start folded into the chip
    return { win: win };
  }

  var api = { init: init, post: function (s, t, k) { return post(s, t, k, s); }, flash: function (s, t, k, label, icon) { return post(s, t, k, label || s, icon); }, close: function () { flashOut(); }, FLASH_MS: FLASH_MS, rows: function () { return order.map(function (id) { return { id: id, text: rows[id].text, kind: rows[id].kind }; }); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WNMessages = api;
  if (doc && !(typeof module !== 'undefined' && module.exports)) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : this);
