/* Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices */
/* CamelFeed (V5.0.1) - NEW file. The browser side of the CAMEL JSON SERVICES (folder camel-json-services: gateway 8098, translator 8099, cache 8101),
   reached through the main application at /api/v1/feed/... It is used ONLY when "Translate JSON & speak" or "Translate all pages in background" is pressed
   (js/v501-ops.js calls run()); Analyze, Play, Prev/Next, Test translation and the lists never call it.
   What it adds to the two buttons:
     1. one job with every page in the wanted order (page on screen first); pages already translated earlier (by either button, any tab) come back from the
        Camel cache in milliseconds and are put straight into the reader - the JSON and the voice no longer wait for them;
     2. when the language hub has a translation engine set up, the Camel translator translates several pages side by side meanwhile;
     3. pages the free Edge translator finishes in the browser are sent back to the Camel cache, so the next press (or the other button) gets them at once.
   When the Camel services are not running the buttons work exactly as before (nothing waits longer than 0.6 s for them, and only once a minute). ES5 (old Edge). */
(function (root) {
  'use strict';
  var BASE = '/api/v1/feed', OFFLINE_RETRY_MS = 60000, FIRST_WAIT_MS = 600;
  var offlineUntil = 0, job = null, saved = {}, saveTimer = null;

  function hooks() { return root.PDFVOICE_hooks || null; }
  function f(url, opt) { return root.fetch ? root.fetch(url, opt) : Promise.reject(new Error('no fetch')); }
  function json(r) { if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }
  function post(url, body) { return f(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(json); }
  function msg(text, kind) { try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('Camel', text, kind || 'info'); } catch (e) { /* optional */ } }
  function available() { return Date.now() >= offlineUntil; }

  function stop() {
    if (!job) return;
    var j = job; job = null; j.stopped = true;
    if (j.id) f(BASE + '/jobs/' + encodeURIComponent(j.id), { method: 'DELETE' }).catch(function () { /* gone anyway */ });
  }

  /* pages the reader translated (Edge in the browser) go to the Camel cache - a few at a time, never the same page twice */
  function saveBack() {
    var h = hooks(); if (!h || !job || !available()) return;
    var fp = h.feedPages(), tp = h.translatedPages(); if (!fp || !tp) return;
    var text = {}, items = [];
    fp.pages.forEach(function (p) { text[p.page] = p.text; });
    tp.forEach(function (p) {
      var k = fp.docId + '|' + fp.target + '|' + fp.variant + '|' + p.page;
      if (p.ok && p.text && text[p.page] && !saved[k] && items.length < 40) { saved[k] = true; items.push({ text: text[p.page], translation: p.text }); }
    });
    if (items.length) post(BASE + '/cache', { source: fp.source, target: fp.target, variant: fp.variant, items: items }).catch(function () { /* cache off: nothing kept */ });
  }

  /* starts the Camel job for a button press; resolves when the first answer is in (cache hits already in the reader) or after FIRST_WAIT_MS */
  function run(button) {
    var h = hooks(); if (!h || !available()) return Promise.resolve(false);
    var fp = h.feedPages(); if (!fp || !fp.pages.length) return Promise.resolve(false);
    var want = fp.pages.filter(function (p) { return !p.have; });
    stop();
    var my = job = { id: null, since: 0, docId: fp.docId, target: fp.target, variant: fp.variant, got: 0, started: Date.now(), stopped: false };
    if (!saveTimer) saveTimer = root.setInterval(saveBack, 3000);
    if (!want.length) { saveBack(); return Promise.resolve(true); }
    var first = new Promise(function (resolve) {
      var done = false; function fin(v) { if (!done) { done = true; resolve(v); } }
      root.setTimeout(function () { fin(true); }, FIRST_WAIT_MS);
      post(BASE + '/jobs', { source: fp.source, target: fp.target, variant: fp.variant, button: button, pages: want.map(function (p) { return { page: p.page, text: p.text }; }) })
        .then(function (o) {
          if (my.stopped) { fin(false); return; }
          my.id = o.jobId; msg('Camel JSON services: ' + o.total + ' page(s) queued for ' + (h.languageName(fp.target) || fp.target) + ' (page on screen first).', 'info');
          poll(my, fin);
        })
        .catch(function (e) { offlineUntil = Date.now() + OFFLINE_RETRY_MS; if (job === my) job = null; fin(false); if (e && e.status === 503) msg('Camel JSON services are not running - the Edge translator does every page (as before).', 'warn'); });
    });
    return first;
  }

  function poll(my, firstDone) {
    if (my.stopped || job !== my) return;
    var h = hooks(), s = h && h.state();
    if (!s || s.target !== my.target) { stop(); return; }                 // the language changed: this job is of no use any more
    f(BASE + '/jobs/' + encodeURIComponent(my.id) + '?since=' + my.since).then(json).then(function (o) {
      if (my.stopped || job !== my) return;
      var used = 0;
      (o.items || []).forEach(function (it) {
        if ((it.status === 'CACHED' || it.status === 'HUB') && it.translation) {
          if (h.prefill(it.page, it.translation, it.status === 'CACHED' ? 'camel-cache' : (it.engine || 'camel-hub'), my.docId, my.target)) used++;
        }
      });
      my.since = o.next || my.since; my.got += used;
      if (firstDone && (o.items || []).length) firstDone(true);
      if (o.done) {
        if (my.got) msg('Camel JSON services: ' + my.got + ' page(s) were ready at once (cache / language hub) in ' + Math.round((Date.now() - my.started) / 100) / 10 + ' s; Edge translates the rest.', 'ok');
        if (firstDone) firstDone(true);
        return;                                                           // the job stays "current" so the browser's own translations keep going to the cache
      }
      root.setTimeout(function () { poll(my, firstDone); }, 400);
    }).catch(function (e) {
      if (firstDone) firstDone(false);
      if (e && (e.status === 404 || e.status === 503)) { if (job === my) job = null; my.stopped = true; if (e.status === 503) offlineUntil = Date.now() + OFFLINE_RETRY_MS; return; }   // job expired / services stopped
      if (!my.stopped) root.setTimeout(function () { poll(my, null); }, 2000);
    });
  }

  var api = { run: run, stop: stop, saveBack: saveBack, available: available, _reset: function () { offlineUntil = 0; job = null; saved = {}; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CamelFeed = api;
})(typeof window !== 'undefined' ? window : this);
