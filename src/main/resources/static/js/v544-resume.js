/* V5.4.4 - RESUME WATCHER (NEW file, ES5 for old Edge, every call in try/catch). Partner of js/v544-awake.js.
   Owner, 7 Dec 2026: "If the user switches back to the 8089 window, instead of flashing 'The server does not answer', refresh the screen and carry on from
   where the user had left the usage ... a light watcher that is constantly watching only http://localhost:8089/?studio=1".
   1. WATCH (light): every 4 s, only while the page is visible and only when something changed, the place of the user is written to this TAB's sessionStorage:
      PDF name, page, language, mode, voice engine, voice, audience, whether it was reading aloud. No timer runs while the tab is hidden; nothing leaves the PC.
   2. RESUME: when the page is loaded again in the SAME tab (Edge discarded/refreshed it, or the guard refreshed it after the server was restarted) the lists are
      put back, silently. When the user chooses the same PDF again the reader goes straight to the saved page (and carries on reading aloud if it was reading).
   3. FRESH START KEPT: sessionStorage belongs to one tab - a NEW launch of the application (new Edge window, Run_All.bat) has none, so it starts fresh exactly
      as before ("the last read document must not continue from the buffer"). The place is also forgotten after 12 hours and when the user presses Stop.
   4. REFRESH: WNResume.reloadWhenBack() - called by the awake guard when the server process really was gone and is back: one reload (never twice within
      2 minutes), after the place was saved. Nothing is shown to the user.
   Nothing here changes Analyze / Play / Translate / voices: it only sets lists and the page bar the way the user's own hand would. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc || root.WNResume) return;
  var KEY = 'wn.resume.v1', RELOAD = 'wn.resume.reloaded', LISTS = ['targetSel', 'accentSel', 'modeSel', 'ttsSel', 'voiceSel', 'audienceSel'], MAX_AGE = 12 * 3600000;
  var last = '', saved = null, applied = false, pendingFile = null, tries = 0;

  function ss(k, v) { try { if (v === null) root.sessionStorage.removeItem(k); else if (v === undefined) return root.sessionStorage.getItem(k); else root.sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }
  function $(id) { return doc.getElementById(id); }
  function hooks() { return root.PDFVOICE_hooks || null; }
  function state() { try { var h = hooks(); return h && h.state ? h.state() : null; } catch (e) { return null; } }

  /* 1. watch */
  function snapshot() {
    var s = state(), h = hooks(), info = null, f = $('pdfFile'), name = '';
    try { info = h && h.docInfo ? h.docInfo() : null; } catch (e) { info = null; }
    try { name = (f && f.files && f.files[0] && f.files[0].name) || (info && info.fileName) || ''; } catch (e2) { name = ''; }
    var o = { t: new Date().getTime(), file: name, page: s ? s.page : 0, playing: !!(s && s.playing), lists: {} }, i, el;
    for (i = 0; i < LISTS.length; i++) { el = $(LISTS[i]); if (el && el.value) o.lists[LISTS[i]] = el.value; }
    return o;
  }
  function save() {
    if (doc.hidden || !state()) return;
    var o = snapshot(), sig = JSON.stringify({ f: o.file, p: o.page, l: o.lists, y: o.playing });
    if (sig === last) return;
    last = sig; ss(KEY, JSON.stringify(o));
  }
  function forget() { last = ''; ss(KEY, null); saved = null; }

  /* 2. resume */
  function load() {
    var raw = ss(KEY), o = null;
    try { o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    if (!o || !o.t || new Date().getTime() - o.t > MAX_AGE) { ss(KEY, null); return null; }
    return o;
  }
  function setList(id, value) {
    var el = $(id); if (!el || !value || el.value === value) return true;
    var ok = false, i;
    for (i = 0; i < el.options.length; i++) if (el.options[i].value === value) ok = true;
    if (!ok) return false;                                   // the option is not there yet (voices are filled later) - tried again
    el.value = value;
    try { var ev = doc.createEvent('Event'); ev.initEvent('change', true, true); el.dispatchEvent(ev); } catch (e) { /* old */ }
    return true;
  }
  function putListsBack() {
    if (!saved || applied) return;
    var order = ['audienceSel', 'modeSel', 'ttsSel', 'accentSel', 'targetSel', 'voiceSel'], i, all = true;
    for (i = 0; i < order.length; i++) if (saved.lists[order[i]] && !setList(order[i], saved.lists[order[i]])) all = false;
    tries++;
    if (all || tries >= 6) { applied = true; pendingFile = saved.file || null; if (pendingFile) root.setInterval(goToPageWhenReady, 1500); }
    else root.setTimeout(putListsBack, 2000);
  }
  var jumped = false;
  function goToPageWhenReady() {                              // the same PDF analysed again -> back to the saved page
    if (jumped || !saved || !pendingFile) return;
    var s = state(), f = $('pdfFile'), name = f && f.files && f.files[0] ? f.files[0].name : '';
    if (!s || !s.hasDoc || s.readable < 1 || name !== pendingFile) return;
    jumped = true;
    var bar = $('progressBar'), want = Math.max(1, (saved.page || 0) + 1);
    if (!bar || want <= 1 || s.page + 1 === want) return;
    try {
      bar.value = want;
      var ev = doc.createEvent('Event'); ev.initEvent('change', true, true); bar.dispatchEvent(ev);   // the reader's own seek - same as dragging the bar
    } catch (e) { /* old */ }
    if (saved.playing) root.setTimeout(function () { try { var p = $('playBtn'); var st2 = state(); if (p && st2 && !st2.playing) p.click(); } catch (e2) { /* none */ } }, 1800);
  }

  /* 4. one refresh after the server process was really gone */
  function reloadWhenBack() {
    var at = parseInt(ss(RELOAD) || '0', 10) || 0, n = new Date().getTime();
    var cnt = parseInt(ss(RELOAD + '.n') || '0', 10) || 0;
    if (n - at < 600000 || cnt >= 3) return false;            // never a reload loop: once in 10 minutes, 3 times per tab at most
    var s0 = state(); if (s0 && s0.playing) return false;     // never in the middle of reading aloud
    save(); ss(RELOAD, String(n)); ss(RELOAD + '.n', String(cnt + 1));
    try { root.location.reload(); return true; } catch (e) { return false; }
  }

  function init() {
    saved = load();
    if (saved) root.setTimeout(putListsBack, 2500);          // after the page has built its lists
    root.setInterval(save, 4000);                            // one cheap comparison; a write only when something changed; nothing while hidden
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) { try { last = ''; var s = state(); if (s) ss(KEY, JSON.stringify(snapshot())); } catch (e) { /* none */ } } });
    root.addEventListener('pagehide', function () { try { if (state()) ss(KEY, JSON.stringify(snapshot())); } catch (e) { /* none */ } });
    doc.addEventListener('click', function (e) {              // Stop = the user is finished: forget the place
      var b = e && e.target && e.target.closest ? e.target.closest('#stopBtn') : null;
      if (b) { forget(); }
    }, true);
  }

  root.WNResume = { reloadWhenBack: reloadWhenBack, saved: function () { return saved; }, forget: forget };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
