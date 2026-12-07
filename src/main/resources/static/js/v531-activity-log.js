/* V5.3.1 - ACTIVITY LOG (own file + own Java service /api/v1/activity). Writes every internal activity into logs/activity-yyyy-MM-dd.log on this PC:
     INPUT  - what the child did: buttons pressed, lists changed, games opened / chosen
     RESULT - what the application answered: server calls (method, path, status, milliseconds - never the content), messages shown in the Messages window
     ACTION - what the application did by itself: status lines, games messages, errors of the page
   It READS the page (events, no changes) and wraps fetch only to note the call. The lines wait in memory and travel in ONE small call every 5 s - and only when
   something happened - or when the page closes (sendBeacon). A "Log" link in the Messages window opens today's file. Nothing here can stop a page feature. ES5. */
(function (root) {
  'use strict';
  var doc = root.document, pending = [], timer = null, MAX = 300, URL = '/api/v1/activity', quiet = /\/api\/v1\/(activity|volume|darcl\/status)/;
  function add(type, source, text) {
    if (!text) return;
    pending.push({ type: type, source: source, text: String(text).replace(/\s+/g, ' ').substring(0, 300) });
    if (pending.length > MAX) pending.shift();
    if (!timer) timer = root.setTimeout(flush, 5000);
  }
  function flush(useBeacon) {
    timer = null; if (!pending.length) return;
    var batch = pending.splice(0, pending.length), body = JSON.stringify({ entries: batch });
    try {
      if (useBeacon === true && root.navigator && root.navigator.sendBeacon) { root.navigator.sendBeacon(URL, new root.Blob([body], { type: 'application/json' })); return; }
      if (raw) raw(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).then(function (r) { if (!r.ok) { /* 403 / old server: drop silently */ } }, function () { /* offline: drop, never loop */ });
    } catch (e) { /* the log must never hurt the page */ }
  }

  /* server calls: method, path, status, ms */
  var raw = root.fetch ? root.fetch.bind(root) : null;
  if (raw) {
    root.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '', m = ((init && init.method) || (input && input.method) || 'GET').toUpperCase(), t0 = Date.now(), p = url.replace(/^https?:\/\/[^\/]+/, '').split('?')[0];
      var out = raw(input, init);
      if (!quiet.test(p) && /^\/api\//.test(p)) {
        out.then(function (r) { add('RESULT', 'server', m + ' ' + p + ' -> ' + r.status + ' (' + (Date.now() - t0) + ' ms)'); }, function () { add('ERROR', 'server', m + ' ' + p + ' -> no answer'); });
      }
      return out;
    };
  }

  /* what the child does */
  var BUTTONS = { analyzeBtn: 'Analyze', prevBtn: 'Prev', playBtn: 'Play / Pause', stopBtn: 'Stop', nextBtn: 'Next', jsonTransBtn: 'Translate JSON & speak', voiceDoctorBtn: 'Check voices', msgChip: 'Messages opened', darclChip: 'DARCL chip' };
  var SELECTS = { targetSel: 'Language', accentSel: 'Accent', modeSel: 'Mode', ttsSel: 'Voice engine', voiceSel: 'Voice', audienceSel: 'Audience', gamesSel: 'Games list' };
  doc.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b || e.isTrusted === false) return;
    if (BUTTONS[b.id]) add('INPUT', 'button', BUTTONS[b.id] + ' pressed');
    else if (b.closest && b.closest('#gm-modal')) add('INPUT', 'games', 'Games window: "' + (b.getAttribute('aria-label') || b.textContent || 'button').replace(/\s+/g, ' ').trim().substring(0, 40) + '" pressed');
    else if (b.closest && b.closest('.gamesbox')) add('INPUT', 'games', 'Entertainment bar: "' + (b.title || b.textContent || 'button').replace(/\s+/g, ' ').trim().substring(0, 40) + '" pressed');
  }, true);
  doc.addEventListener('change', function (e) {
    var t = e.target; if (!t || !SELECTS[t.id] || e.isTrusted === false) return;
    var o = t.options && t.options[t.selectedIndex]; add('INPUT', 'list', SELECTS[t.id] + ' = ' + ((o && o.text) || t.value));
  }, true);
  var f = doc.getElementById('pdfFile');
  doc.addEventListener('change', function (e) { var t = e.target; if (t && t.id === 'pdfFile' && t.files && t.files[0]) add('INPUT', 'file', 'PDF chosen: ' + t.files[0].name + ' (' + Math.round(t.files[0].size / 1024) + ' KB)'); }, true);

  /* what the application says and does (Messages window, Games) */
  doc.addEventListener('wn-message', function (e) {
    var d = e && e.detail; if (!d || !d.text) return;
    add(d.kind === 'err' ? 'ERROR' : d.kind === 'warn' ? 'WARN' : (d.source === 'games' ? 'ACTION' : 'RESULT'), d.source || 'message', d.text);
  });
  root.addEventListener('error', function (e) { add('ERROR', 'page', (e && e.message) || 'script error'); });
  root.addEventListener('unhandledrejection', function (e) { add('ERROR', 'page', 'unhandled: ' + ((e && e.reason && (e.reason.message || e.reason)) || 'promise rejected')); });
  doc.addEventListener('visibilitychange', function () { if (doc.hidden) flush(true); });
  root.addEventListener('pagehide', function () { flush(true); });

  root.PDFVOICE_activityFlush = function () { flush(); };   // V5.3.3.3: js/v5333-top-one.js shows the log inside the page and asks for the newest lines first
  /* the "Log" link inside the Messages window */
  function link() {
    var bar = doc.querySelector('#msgWin .mw-bar'); if (!bar) return false;
    if (bar.querySelector('.mw-log')) return true;
    var a = doc.createElement('button'); a.type = 'button'; a.className = 'mw-btn mw-log'; a.textContent = 'Log'; a.title = 'Open today\'s activity log';
    a.onclick = function () { flush(); root.setTimeout(function () { root.open(URL + '?lines=500', '_blank'); }, 400); };
    bar.insertBefore(a, bar.querySelector('.mw-btn')); return true;
  }
  var n = 0, w = root.setInterval(function () { if (link() || ++n > 20) root.clearInterval(w); }, 500);
  add('ACTION', 'page', 'Page opened (' + (root.navigator && root.navigator.userAgent ? root.navigator.userAgent.replace(/.*(Edg\/[\d.]+).*/, '$1').substring(0, 30) : 'browser') + ')');
})(window);
