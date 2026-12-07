/* V5.3.0 - NEW file (ES5, old Edge). LOADER for the optional Cosmos pass-time. It is the ONLY thing of Cosmos inside the reader, and it is tiny + asynchronous:
   1. one background fetch of /api/v1/features - Cosmos is OFF unless the Admin switched it on (Admin screen of the School panel);
   2. only then ONE fetch of the Cosmos service (own server, 127.0.0.1:8106, cosmos-service/) with a 2.5 s limit. No answer = nothing happens, the reader is not touched;
   3. the service's css / js are injected asynchronously (the page never waits). Switching it off (Admin) removes every trace again at once.
   Nothing of Cosmos is drawn on the main screen except one slim edge tab (hover / slide) - see cosmos-service/ui/cosmos.js. Never blocks, never throws. */
(function (root) {
  'use strict';
  var doc = root.document, BASE = root.PDFVOICE_COSMOS_URL || 'http://127.0.0.1:8106', loaded = false, loading = false, retries = 0, tm = null;
  function timed(url, ms) {
    return new Promise(function (ok, bad) {
      var t = root.setTimeout(function () { bad(new Error('timeout')); }, ms);
      root.fetch(url, { cache: 'no-store' }).then(function (r) { root.clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(ok, function (e) { root.clearTimeout(t); bad(e); });
    });
  }
  function add(tag, attrs) { return new Promise(function (ok) { var e = doc.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); e.onload = e.onerror = function () { ok(); }; doc.head.appendChild(e); }); }
  function load() {
    if (loaded || loading || !root.fetch || !root.Promise) return; loading = true;
    timed(BASE + '/cosmos/api/manifest', 2500).then(function (m) {
      root.WNCosmosBase = BASE;
      var css = (m.css || []).map(function (u) { return add('link', { rel: 'stylesheet', href: BASE + u + '?v=5.3.0' }); });
      return Promise.all(css).then(function () { return (m.js || []).reduce(function (p, u) { return p.then(function () { return add('script', { src: BASE + u + '?v=5.3.0', async: 'false' }); }); }, Promise.resolve()); });
    }).then(function () { loaded = true; loading = false; }, function () {
      loading = false;                                                       // the service is not running: try a few more times (it may still be starting), then stay quiet
      if (retries++ < 3) { root.clearTimeout(tm); tm = root.setTimeout(check, 60000 * retries); }
    });
  }
  function off() {
    try { if (root.WNCosmos && root.WNCosmos.destroy) root.WNCosmos.destroy(); } catch (e) { /* gone anyway */ }
    if (root.WNCosmos) root.WNCosmos._on = false; loaded = false;
  }
  function apply(j) {
    var on = !!(j && j.cosmosEnabled);
    if (on) { if (loaded && root.WNCosmos && !root.WNCosmos._on) root.WNCosmos.init(); else load(); } else if (loaded || (root.WNCosmos && root.WNCosmos._on)) off();
  }
  function check() { root.fetch('/api/v1/features', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(apply, function () { /* optional */ }); }
  function init() {
    root.setTimeout(check, 3000);                                            // after the reader is up: never competes with the first pages
    doc.addEventListener('wn-features', function (e) { retries = 0; apply(e && e.detail); });   // the Admin switch (school/admin-cosmos.js)
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { apply: apply };
  else if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
