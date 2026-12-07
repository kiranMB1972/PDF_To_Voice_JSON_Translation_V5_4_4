/* CamelWarmup (V5.0.2) - NEW file. The browser side of the Camel MODEL WARM-UP SCHEDULER microservice (camel-json-services/camel-json-warmup, port 8104), reached through
   the main application at /api/v1/warmup/... Edge keeps a translator model in memory once it has been used; the first use after a language switch is the slow one.
   This file lets the scheduler pick ONE language whose model is ALREADY on this PC (never a download - Edge allows that only on a click) and load it while the page is quiet.
   It does nothing - and asks nothing - while Analyze runs, while playing, while a JSON button works, beside a big PDF (more than 12 readable pages), in any Mode other than the free
   Edge translation, in a hidden tab, or within 8 seconds of the last click or language change. The scheduler adds: the PC must not be busy (CPU, free memory), at most 3 models in
   Edge, 20 s between two loads, a failed model is left alone for 10 minutes. The reader's own warm-up (app.js) is untouched. When the service is off: nothing happens. ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, BASE = '/api/v1/warmup', OFFLINE_RETRY_MS = 60000, IDLE_MS = 8000, BIG_PDF = 12, CODES = ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr', 'ar', 'fa'];
  var offlineUntil = 0, lastActive = Date.now(), recent = [], timer = null, stopped = false;

  function hooks() { return root.PDFVOICE_hooks || null; }
  function $(id) { return doc.getElementById(id); }
  function ET() { return root.EdgeTranslate && root.EdgeTranslate.supported && root.EdgeTranslate.supported() ? root.EdgeTranslate : null; }
  function f(url, opt) { return root.fetch ? root.fetch(url, opt) : Promise.reject(new Error('no fetch')); }
  function json(r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }
  function post(path, body) { return f(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(json); }
  function again(ms) { if (stopped) return; root.clearTimeout(timer); timer = root.setTimeout(tick, Math.max(5000, Math.min(120000, ms || 15000))); }

  /* why the page must not be disturbed right now ('' = quiet) */
  function busyReason() {
    var h = hooks(), s = h && h.state ? h.state() : null, a = $('analyzeBtn'), mode = $('modeSel');
    if (!s) return 'no-page';
    if (doc.hidden) return 'hidden';
    if (a && a.classList.contains('busy')) return 'analyzing';
    if (s.playing || s.jsonBusy || s.bgBusy) return 'busy';
    if (s.hasDoc && s.readable > BIG_PDF) return 'big-pdf';
    if (mode && mode.value && mode.value !== 'translate') return 'other-mode';
    if (Date.now() - lastActive < IDLE_MS) return 'recent-activity';
    return '';
  }

  function readyModels(et) {
    return Promise.all(CODES.map(function (c) { return et.availability('en', c).then(function (a) { return a === 'available' ? c : ''; }, function () { return ''; }); }))
      .then(function (l) { return l.filter(function (c) { return !!c; }); });
  }
  function loadedModels(et) {
    var keys = et._sessionKeys ? et._sessionKeys() : [], out = [];
    keys.forEach(function (k) { var p = String(k).split('>'); if (p[0] === 'en' && p[1]) out.push(p[1]); });
    return out;
  }

  function tick() {
    if (stopped || Date.now() < offlineUntil) { again(OFFLINE_RETRY_MS); return; }
    var et = ET(); if (!et) { again(60000); return; }
    if (busyReason()) { again(6000); return; }
    readyModels(et).then(function (ready) {
      if (!ready.length) { again(60000); return; }
      return post('/next', { ready: ready, loaded: loadedModels(et), recent: recent.slice(-4), busy: false }).then(function (r) {
        if (!r || r.action !== 'load' || !r.lang) { again(r && r.afterMs); return; }
        if (busyReason()) { post('/report', { lang: r.lang, ok: true }).catch(function () { /* queued advice only */ }); again(6000); return; }   // the page got busy meanwhile: do not load
        return et.prepare('en', r.lang).then(function () { post('/report', { lang: r.lang, ok: true }).catch(function () { /* ignore */ }); again(20000); },
                                              function () { post('/report', { lang: r.lang, ok: false }).catch(function () { /* ignore */ }); again(20000); });
      });
    }).catch(function () { offlineUntil = Date.now() + OFFLINE_RETRY_MS; again(OFFLINE_RETRY_MS); });
  }

  function touch() { lastActive = Date.now(); }
  function init() {
    if (!doc) return;
    ['click', 'keydown', 'change'].forEach(function (e) { doc.addEventListener(e, touch, true); });
    var t = $('targetSel');
    if (t) t.addEventListener('change', function () { var c = t.value; if (c && c !== 'orig') { var i = recent.indexOf(c); if (i >= 0) recent.splice(i, 1); recent.push(c); if (recent.length > 6) recent.shift(); } });
    again(20000);                                                         // the first look is 20 s after the page opened - never during the first Analyze
  }
  var api = { busyReason: busyReason, _tick: tick, _stop: function () { stopped = true; root.clearTimeout(timer); }, _recent: function () { return recent.slice(); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CamelWarmup = api;
  if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else if (doc) init();
})(typeof window !== 'undefined' ? window : this);
