/* V5.4 - NEW file (ES5, old Edge). "LOG CHECK" - the Admin / developer link beside the top buttons (owner, 4 Dec 2026):
   "a separate link to the logging check - failures at a client's PC - and the logger screen to share by e-mail offline; it must contain EVERY single
    microservice running in the background; nothing should be hidden".
   Talks only to its own service, /api/v1/logcheck (LogCheckService: the page log, every service the DARCL robot starts, DARCL, Edition Studio, Cosmos,
   the vault / hook / JUnit / prerequisite scripts). It only READS logs - the voice, the player, the language list and the previews are never touched.
   Shown in the Admin window (Run_All.bat opens 8089 with ?studio=1). On any other PC (a client's) Ctrl + Shift + L shows it for that tab - for the
   Admin visiting a school. Never shown on the student screen. One top tool at a time: it closes the others, the others close it (js/v5333-top-one.js).
   "Save report" downloads ONE .txt file (works offline) to attach to an e-mail; "E-mail" opens the PC's mail program with the summary (attach the saved file). */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var API = '/api/v1/logcheck', btn = null, box = null, state = { day: '', source: 'all', failures: true }, busy = false;
  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function admin() {
    try { if (/[?&]studio=1(&|$)/.test(root.location.search) || root.sessionStorage.getItem('pdfvoice.studio') === '1' || root.sessionStorage.getItem('pdfvoice.logcheck') === '1') return true; } catch (e) { /* private window */ }
    return false;
  }
  function getJson(u) { return root.fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }); }
  function getText(u) { return root.fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : 'The Log check service did not answer (' + r.status + ') - is the application up to date (V5.4)?'; }); }

  function makeButton() {
    if (btn || !admin()) return;
    var bar = doc.querySelector('.gamesbox'); if (!bar) return;
    btn = el('button', 'vd-top wn-logcheck-btn', '🧾 Log check'); btn.type = 'button'; btn.id = 'logCheckBtn';
    btn.title = 'Admin / developer: the logs of EVERY service of this application - failures, the whole day, a report to e-mail (works offline)';
    var after = $('darclChip'); if (after && after.parentNode === bar) bar.insertBefore(btn, after.nextSibling); else bar.appendChild(btn);
    btn.addEventListener('click', function () { if (box && !box.hidden) close(); else open(); });
  }

  function build() {
    box = el('section', ''); box.id = 'wnLogCheck'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Log check'); box.hidden = true;
    box.innerHTML =
      '<div class="lc-bar"><b>🧾 Log check - every service of this application</b><button type="button" class="lc-x" aria-label="Close" title="Close (Esc)">✕</button></div>' +
      '<div class="lc-tools">' +
        '<label>Day <select class="lc-day"></select></label>' +
        '<label>Service <select class="lc-src"><option value="all">All services</option></select></label>' +
        '<span class="lc-seg"><button type="button" class="lc-f on" data-f="1">Failures only</button><button type="button" class="lc-f" data-f="0">Everything</button></span>' +
        '<button type="button" class="lc-btn lc-ref" title="Read the logs again">↻ Refresh</button>' +
      '</div>' +
      '<div class="lc-svc" aria-label="Services"></div>' +
      '<pre class="lc-txt">Loading...</pre>' +
      '<div class="lc-foot">' +
        '<a class="lc-btn lc-save" href="#" download>💾 Save report (.txt)</a>' +
        '<button type="button" class="lc-btn lc-copy">📋 Copy</button>' +
        '<button type="button" class="lc-btn lc-mail">✉ E-mail</button>' +
        '<span class="lc-note">Save the report, then attach it to the e-mail - no internet needed to save it.</span>' +
      '</div>';
    doc.body.appendChild(box);
    box.querySelector('.lc-x').onclick = close;
    box.querySelector('.lc-ref').onclick = function () { load(true); };
    box.querySelector('.lc-day').onchange = function () { state.day = this.value; load(true); };
    box.querySelector('.lc-src').onchange = function () { state.source = this.value; text(); };
    var seg = box.querySelectorAll('.lc-f');
    for (var i = 0; i < seg.length; i++) seg[i].onclick = function () { state.failures = this.getAttribute('data-f') === '1'; for (var k = 0; k < seg.length; k++) seg[k].className = 'lc-f' + (seg[k] === this ? ' on' : ''); text(); };
    box.querySelector('.lc-copy').onclick = function () {
      var t = box.querySelector('.lc-txt').textContent, b = this;
      var done = function () { b.textContent = '✔ Copied'; root.setTimeout(function () { b.textContent = '📋 Copy'; }, 1500); };
      try { if (root.navigator.clipboard && root.navigator.clipboard.writeText) { root.navigator.clipboard.writeText(t).then(done, function () { legacyCopy(t); done(); }); return; } } catch (e) { /* old Edge */ }
      legacyCopy(t); done();
    };
    box.querySelector('.lc-mail').onclick = mail;
  }
  function legacyCopy(t) { var a = doc.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; doc.body.appendChild(a); a.select(); try { doc.execCommand('copy'); } catch (e) { /* ignore */ } doc.body.removeChild(a); }

  var lastSources = [];
  function load(keepDay) {
    if (busy) return; busy = true;
    var daySel = box.querySelector('.lc-day');
    getJson(API + '/days').then(function (days) {
      days = days || [];
      if (!keepDay || !state.day) state.day = days[0] || '';
      daySel.innerHTML = ''; days.forEach(function (d) { var o = el('option', '', d); o.value = d; if (d === state.day) o.selected = true; daySel.appendChild(o); });
      return getJson(API + '/sources?day=' + encodeURIComponent(state.day));
    }).then(function (list) {
      lastSources = list || []; services(); text();
      box.querySelector('.lc-save').href = API + '/report?day=' + encodeURIComponent(state.day);
    })['catch'](function () { box.querySelector('.lc-txt').textContent = 'The Log check service is not answering - the application (8089) may be stopping or older than V5.4.'; })
      .then(function () { busy = false; });
  }
  function services() {
    var wrap = box.querySelector('.lc-svc'), sel = box.querySelector('.lc-src'), keep = state.source;
    wrap.innerHTML = ''; sel.innerHTML = '<option value="all">All services</option>';
    lastSources.forEach(function (s) {
      var st = s.state || '', cls = st === 'running' ? 'up' : st === 'stopped' ? 'down' : st === 'not started' ? 'off' : 'log';
      var b = el('button', 'lc-s ' + cls + (s.failures ? ' bad' : ''));
      b.type = 'button'; b.title = (s.what || '') + '\n' + (s.file || '') + (s.lastWrite ? '\nlast written ' + s.lastWrite : '') + '\n' + (s.lines || 0) + ' lines this day';
      b.appendChild(el('i', 'lc-dot')); b.appendChild(el('span', 'lc-n', s.name + (s.port > 0 ? ' :' + s.port : '')));
      b.appendChild(el('span', 'lc-c', s.failures ? s.failures + ' ⚠' : '✔'));
      b.onclick = function () { state.source = s.name.indexOf('page') === 0 ? 'page' : s.name; sel.value = state.source; text(); };
      wrap.appendChild(b);
      var o = el('option', '', s.name + ' (' + st + ')'); o.value = s.name.indexOf('page') === 0 ? 'page' : s.name; sel.appendChild(o);
    });
    sel.value = keep; if (sel.value !== keep) { sel.value = 'all'; state.source = 'all'; }
  }
  function text() {
    var pre = box.querySelector('.lc-txt'); pre.textContent = 'Loading...';
    getText(API + '/view?day=' + encodeURIComponent(state.day) + '&source=' + encodeURIComponent(state.source) + '&failures=' + (state.failures ? 'true' : 'false') + '&lines=3000')
      .then(function (t) { pre.textContent = t; pre.scrollTop = 0; })['catch'](function () { pre.textContent = 'The log could not be read.'; });
  }
  function mail() {
    var down = 0, fails = 0, lines = [];
    lastSources.forEach(function (s) { fails += s.failures || 0; if (s.state === 'stopped') down++; lines.push('- ' + s.name + (s.port > 0 ? ' (' + s.port + ')' : '') + ': ' + s.state + ', ' + (s.failures || 0) + ' failure line(s)'); });
    var subject = 'WebNine PDF Voice - log report ' + state.day + (fails ? ' - ' + fails + ' failure line(s)' : ' - no failures');
    var body = 'Log report of ' + state.day + ' (PDF/JSON to Voice Translator).\n\nServices:\n' + lines.join('\n') +
      '\n\nThe full report file is attached (saved with "Save report" - WebNine_Log_<PC>_' + state.day + '.txt).\n';
    root.location.href = 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body.slice(0, 1800));
  }

  function open() {
    if (!box) build();
    try { if (root.WNTopOne && root.WNTopOne.closeOthers) root.WNTopOne.closeOthers('logcheck'); } catch (e) { /* the others stay */ }
    box.hidden = false; if (btn) btn.classList.add('on'); load(false);
  }
  function close() { if (box) box.hidden = true; if (btn) btn.classList.remove('on'); }
  function isOpen() { return !!box && !box.hidden; }

  function init() {
    makeButton();
    var n = 0, t = root.setInterval(function () { makeButton(); if (btn || ++n > 20) root.clearInterval(t); }, 500);   // the top bar is completed by other scripts a little later
    doc.addEventListener('keydown', function (e) {
      if ((e.key === 'Escape' || e.keyCode === 27) && isOpen()) { close(); return; }
      if (e.ctrlKey && e.shiftKey && (e.key === 'L' || e.key === 'l' || e.keyCode === 76)) {             // the Admin at a client's PC
        e.preventDefault(); try { root.sessionStorage.setItem('pdfvoice.logcheck', '1'); } catch (x) { /* private window */ }
        makeButton(); open();
      }
    });
  }
  root.WNLogCheck = { open: open, close: close, isOpen: isOpen };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
