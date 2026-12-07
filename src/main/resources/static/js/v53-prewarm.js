/* V5.2.2 - NEW file (ES5, old Edge). The browser side of the START-UP PRE-TRANSLATION job (server: /api/v1/prewarm, package com.org.pdfplatform.prewarm).
   Problem: on a slow / 8 GB PC Edge needs minutes to load a language into memory, so "Reading now" stayed empty for the first page.
   Now: when the application starts, DARCL (the server job) translates the first 2 readable pages of the LAST PDF used (or the heaviest recent PDF in
   Downloads) into the last 2 languages used, and keeps them on this PC. When that same file is opened again, those pages are on screen at once.
   This file does three small things only:
     1. page(fp, lang, i)   - app.js asks for a pre-translated page (ONE request per file + language, never waits more than 0.7 s)
     2. tells the server which language was chosen (so the next start pre-translates the right ones)
     3. tells the server which PDF was analysed (so the next start uses it)
   No server job = nothing happens (every call quietly returns null). Reads nothing from the page except PDFVOICE_hooks.docInfo(). */
(function (root) {
  'use strict';
  var doc = root.document, BASE = '/api/v1/prewarm', WAIT_MS = 700, MISS_TTL = 20000;
  var memo = {}, off = false, lastDoc = '';

  function f(url, opt) { return root.fetch ? root.fetch(url, opt) : Promise.reject(new Error('no fetch')); }
  function post(path, body) {
    if (off) return Promise.resolve(null);
    return f(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { if (r.status === 404 || r.status === 405) off = true; return r.ok ? r.json() : null; }, function () { return null; });   // a bonus only
  }
  /* the server keeps only the newest few uploads, and not every reading path keeps the file: then the chosen file is handed over once (this PC -> this PC, no internet) */
  function sendFile(fp) {
    var inp = doc.getElementById('pdfFile'), file = inp && inp.files && inp.files[0];
    if (!file || !root.FormData || file.size > 300 * 1024 * 1024) return;
    var fd = new root.FormData(); fd.append('file', file); fd.append('fp', fp);
    f(BASE + '/remember-file', { method: 'POST', body: fd }).then(function () { /* a bonus only */ }, function () { /* a bonus only */ });
  }

  /* every pre-translated page of one file + language, fetched once (a miss is asked again after 20 s - the start-up job may still be running) */
  function bucket(fp, lang) {
    var k = fp + '|' + lang, m = memo[k];
    if (m && (m.hit || Date.now() - m.at < MISS_TTL)) return m.ready;
    m = memo[k] = { at: Date.now(), hit: false, ready: null };
    m.ready = new Promise(function (resolve) {
      var t = root.setTimeout(function () { resolve({}); }, WAIT_MS);            // never holds a translation up
      f(BASE + '/pages?fp=' + encodeURIComponent(fp) + '&lang=' + encodeURIComponent(lang)).then(function (r) {
        if (r.status === 404 || r.status === 405) off = true;
        return r.ok ? r.json() : null;
      }).then(function (j) {
        root.clearTimeout(t);
        var p = (j && j.pages) || {};
        for (var x in p) if (p.hasOwnProperty(x)) { m.hit = true; break; }
        resolve(p);
      }, function () { root.clearTimeout(t); resolve({}); });
    });
    return m.ready;
  }

  function page(fp, lang, i) {
    if (off || !fp || !lang || lang === 'orig') return Promise.resolve(null);
    return bucket(fp, lang).then(function (pages) { var v = pages && pages[String(i)]; return v && v.text ? v : null; });
  }

  function hooks() { return root.PDFVOICE_hooks || null; }
  function target() { var s = doc.getElementById('targetSel'); return s ? s.value : ''; }

  function watchDoc() {
    if (doc.hidden || off) return;
    var h = hooks(), d = h && h.docInfo ? h.docInfo() : null;
    if (!d || !d.documentId || !d.fp) return;
    var k = d.documentId + '|' + d.fp;
    if (k === lastDoc) return;
    lastDoc = k;
    post('/remember', { documentId: d.documentId, fp: d.fp, fileName: d.fileName, lang: target() }).then(function (j) { if (j && j.needFile) sendFile(d.fp); });
  }

  function start() {
    var s = doc.getElementById('targetSel');
    if (s) s.addEventListener('change', function () { var c = s.value; if (c && c !== 'orig') post('/language', { lang: c }); });
    root.setInterval(watchDoc, 2000);                                           // cheap: one function call, a request only when a NEW document arrived
  }

  root.PDFVOICE_prewarm = { page: page, _memo: function () { return memo; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PDFVOICE_prewarm;
  if (doc) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start(); }
})(typeof window !== 'undefined' ? window : this);
