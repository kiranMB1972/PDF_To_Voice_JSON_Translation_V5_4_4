/* CamelDocCache (V5.0.2) - NEW file. The browser side of the Camel DOCUMENT PAGE CACHE microservice (camel-json-services/camel-json-doccache, port 8103), reached through
   the main application at /api/v1/doccache/... It never touches Analyze, Play, Prev/Next or the language lists. It only
     1. copies the readable pages of an analysed document to the cache, a few at a time, in the background (never while the page is playing);
     2. when the SAME file is chosen again (same name, size, date and content fingerprint), shows its first pages at once in a small "From the Camel page cache" box
        above the JSON board - while Analyze is still reading. The box disappears when Analyze has the document, and can be closed with its X.
   When the service is not running nothing happens (one quiet try a minute). The cache lives on the local disk and is deleted when the service stops. ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, BASE = '/api/v1/doccache', OFFLINE_RETRY_MS = 60000, CHUNK = 15, SHOW = 3, SNIPPET = 500;
  var offlineUntil = 0, fp = null, fpFile = null, pushed = {}, preview = null, closed = false, previewKey = '';

  function hooks() { return root.PDFVOICE_hooks || null; }
  function $(id) { return doc.getElementById(id); }
  function available() { return Date.now() >= offlineUntil; }
  function f(url, opt) { return root.fetch ? root.fetch(url, opt) : Promise.reject(new Error('no fetch')); }
  function json(r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }
  function off() { offlineUntil = Date.now() + OFFLINE_RETRY_MS; }
  function msg(text, kind) { try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('Camel page cache', text, kind || 'info'); } catch (e) { /* optional */ } }

  /* a small fast hash (FNV-1a, 32 bit, two seeds) of the first and last 64 KB of the file + name + size + date: the same file gives the same key; no file content leaves the PC */
  function fnv(bytes, h) { for (var i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = (h * 16777619) >>> 0; } return h; }
  function read(blob) {
    return new Promise(function (resolve) {
      try { var r = new root.FileReader(); r.onload = function () { resolve(new Uint8Array(r.result)); }; r.onerror = function () { resolve(new Uint8Array(0)); }; r.readAsArrayBuffer(blob); } catch (e) { resolve(new Uint8Array(0)); }
    });
  }
  function fingerprint(file) {
    var n = 65536, head = file.slice(0, n), tail = file.size > n ? file.slice(file.size - n) : head;
    return Promise.all([read(head), read(tail)]).then(function (b) {
      var base = file.name + '|' + file.size + '|' + file.lastModified, h1 = 2166136261, h2 = 5381, i;
      for (i = 0; i < base.length; i++) { h1 ^= base.charCodeAt(i); h1 = (h1 * 16777619) >>> 0; }
      h1 = fnv(b[0], h1); h1 = fnv(b[1], h1); h2 = fnv(b[1], fnv(b[0], h2 ^ h1));
      return 'd' + ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8) + '-' + (file.size >>> 0).toString(36);
    });
  }

  function setFile() {
    var inp = $('pdfFile'), file = inp && inp.files && inp.files[0];
    if (!file || file === fpFile) return;
    fpFile = file; fp = null; pushed = {}; closed = false; hidePreview();
    fingerprint(file).then(function (k) { if (fpFile !== file) return; fp = k; lookup(file, k); });
  }

  function lookup(file, key) {
    if (!available()) return;
    f(BASE + '/info?key=' + encodeURIComponent(key)).then(json).then(function (inf) {
      if (fpFile !== file || !inf || !inf.known || !inf.pages) return;
      return f(BASE + '/pages?key=' + encodeURIComponent(key) + '&from=1&count=' + SHOW).then(json).then(function (r) {
        if (fpFile !== file || !r || !r.pages || !r.pages.length) return;
        var h = hooks(), s = h && h.state ? h.state() : null;
        if (s && s.hasDoc && s.sameFile) return;                 // Analyze was quicker than the cache: nothing to show
        showPreview(r.pages, inf, key);
      });
    }).catch(function () { off(); });
  }

  function showPreview(pages, inf, key) {
    if (closed) return;
    /* V5.2.5: the box no longer sits on the action panel (above "Translate JSON & speak") - it flashes for 5 seconds in the free side area (js/v525-flash.js),
       and it only says "Analyze is still reading" when Analyze really is reading. The old box below is kept for a page without the message lane. */
    if (root.WNFlash && root.WNFlash.show) {
      var ab = $('analyzeBtn'), reading = !!(ab && ab.classList.contains('busy'));
      root.WNFlash.show({ kind: 'info', title: 'Read before - from the page cache' + (inf && inf.name ? ': ' + inf.name : ''),
        text: reading ? 'Analyze is still reading this file - its first pages:' : 'Its first pages (press Analyze to open the whole file):',
        lines: pages.slice(0, 2).map(function (p) { var s = String(p.text || ''); return 'Page ' + p.page + ': ' + (s.length > 160 ? s.slice(0, 160) + '…' : s); }) });
      previewKey = key;
      return;
    }
    var anchor = $('jsonActions') || doc.querySelector('.json-boards');
    if (!anchor || !anchor.parentNode) return;
    if (!preview) {
      preview = doc.createElement('div'); preview.id = 'camelDocPreview'; preview.className = 'camel-doc-preview'; preview.setAttribute('role', 'status');
      preview.style.cssText = 'margin:8px 0;padding:8px 12px;border:1px solid #b88a1e;border-radius:8px;background:rgba(255,248,220,.96);color:#3a2a00;font:14px/1.45 "Segoe UI",Arial,sans-serif;max-height:220px;overflow:auto;position:relative';
      anchor.parentNode.insertBefore(preview, anchor);
    }
    previewKey = key; preview.innerHTML = '';
    var x = doc.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close the cache preview');
    x.style.cssText = 'position:absolute;right:6px;top:4px;border:0;background:transparent;cursor:pointer;font-size:16px;color:#3a2a00';
    x.addEventListener('click', function () { closed = true; hidePreview(); });
    var t = doc.createElement('strong'); t.textContent = 'From the Camel page cache' + (inf && inf.name ? ' – ' + inf.name : '') + ' (Analyze is still reading this file)';
    preview.appendChild(x); preview.appendChild(t);
    pages.forEach(function (p) {
      var d = doc.createElement('div'); d.style.marginTop = '4px';
      var txt = String(p.text || ''); if (txt.length > SNIPPET) txt = txt.slice(0, SNIPPET) + '…';
      d.textContent = 'Page ' + p.page + ': ' + txt; preview.appendChild(d);
    });
    preview.style.display = 'block';
    msg('This file was read before - its first pages are shown from the cache while Analyze finishes.', 'info');
  }
  function hidePreview() { if (preview) preview.style.display = 'none'; }

  /* background copy of the analysed pages: a few at a time, never while playing, never twice the same page */
  function store() {
    var h = hooks(); if (!h || !fp || !available()) return;
    var s = h.state(); if (!s || !s.hasDoc || !s.sameFile || !s.readable || s.playing) return;
    if (preview && preview.style.display !== 'none') hidePreview();            // Analyze has the document now
    var d = h.docPages(); if (!d || !d.pages.length) return;
    var items = [];
    for (var i = 0; i < d.pages.length && items.length < CHUNK; i++) { var p = d.pages[i]; if (p.text && !pushed[p.page]) items.push(p); }
    if (!items.length) return;
    var file = fpFile, body = { key: fp, name: file ? file.name : '', pages: items };
    items.forEach(function (p) { pushed[p.page] = true; });
    f(BASE + '/pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(json).catch(function () {
      items.forEach(function (p) { delete pushed[p.page]; }); off();
    });
  }

  function init() {
    var inp = $('pdfFile'); if (!inp) return;
    inp.addEventListener('change', setFile);
    root.setInterval(function () { setFile(); store(); }, 2500);
  }
  var api = { fingerprint: fingerprint, _state: function () { return { key: fp, pushed: Object.keys(pushed).length, previewShown: !!(preview && preview.style.display !== 'none') }; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CamelDocCache = api;
  if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else if (doc) init();
})(typeof window !== 'undefined' ? window : this);
