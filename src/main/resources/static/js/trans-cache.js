/* TransCache - remembers translated pages in the browser (IndexedDB) so that switching back to a language you already used is instant,
 * also after a reload. Writes are batched and done a moment later (write-behind), reads never block the screen.
 * Key = <pdf fingerprint>|<page>|<language>|<accent>|<mode>. Where IndexedDB is missing (some private windows) it quietly does nothing. */
(function (root) {
  'use strict';
  var DB = 'pvg-translations', STORE = 'tr';

  function fingerprint(file) {
    var base = [file && file.name, file && file.size, file && file.lastModified].join('|');
    try {
      var cr = root.crypto || (typeof globalThis !== 'undefined' ? globalThis.crypto : null), subtle = cr && cr.subtle;
      if (!subtle || !file || !file.slice || !file.slice(0, 1).arrayBuffer) return Promise.resolve(base);
      return file.slice(0, 262144).arrayBuffer().then(function (buf) { return subtle.digest('SHA-256', buf); }).then(function (d) {
        return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 24) + '-' + (file.size || 0);
      }).catch(function () { return base; });
    } catch (e) { return Promise.resolve(base); }
  }

  function create(env) {
    env = env || {};
    var idb = env.indexedDB !== undefined ? env.indexedDB : root.indexedDB;
    var later = env.setTimeout || function (f, ms) { return setTimeout(f, ms); };
    var flushMs = env.flushMs == null ? 300 : env.flushMs;
    var counters = { hits: 0, misses: 0, writes: 0 };

    if (!idb) {
      return { available: false, get: function () { return Promise.resolve(null); }, put: function () { }, flush: function () { return Promise.resolve(); },
               prune: function () { return Promise.resolve(0); }, clear: function () { return Promise.resolve(); }, stats: function () { return counters; } };
    }

    var dbp = null, pending = {}, timer = null;

    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (resolve, reject) {
        var rq = idb.open(DB, 1);
        rq.onupgradeneeded = function () { var s = rq.result.createObjectStore(STORE, { keyPath: 'k' }); s.createIndex('at', 'at'); };
        rq.onsuccess = function () { resolve(rq.result); };
        rq.onerror = function () { reject(rq.error); };
        rq.onblocked = function () { reject(new Error('blocked')); };
      });
      dbp.catch(function () { dbp = null; });
      return dbp;
    }
    function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
    function store(mode) { return open().then(function (db) { return db.transaction(STORE, mode).objectStore(STORE); }); }

    function get(k) {
      if (pending[k]) { counters.hits++; return Promise.resolve(pending[k]); }
      return store('readonly').then(function (s) { return req(s.get(k)); }).then(
        function (v) { if (v) counters.hits++; else counters.misses++; return v || null; },
        function () { counters.misses++; return null; });
    }

    function flush() {
      timer = null;
      var batch = pending; pending = {};
      var keys = Object.keys(batch);
      if (!keys.length) return Promise.resolve();
      return open().then(function (db) {
        return new Promise(function (resolve) {
          var t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE);
          keys.forEach(function (k) { s.put(batch[k]); });
          t.oncomplete = function () { counters.writes += keys.length; resolve(); };
          t.onerror = t.onabort = function () { resolve(); };
        });
      }, function () { /* the cache is optional */ });
    }

    function put(k, value) {
      pending[k] = { k: k, text: value.text, engine: value.engine || '', same: !!value.same, at: Date.now() };
      if (!timer) timer = later(flush, flushMs);
    }

    /** Keeps the newest `max` entries (oldest are deleted); returns how many were removed. */
    function prune(max) {
      return flush().then(function () { return store('readwrite'); }).then(function (s) {
        return req(s.count()).then(function (n) {
          var extra = n - max;
          if (extra <= 0) return 0;
          return new Promise(function (resolve) {
            var removed = 0, cur = s.index('at').openCursor();
            cur.onsuccess = function () {
              var c = cur.result;
              if (c && removed < extra) { c.delete(); removed++; c.continue(); } else resolve(removed);
            };
            cur.onerror = function () { resolve(removed); };
          });
        });
      }).catch(function () { return 0; });
    }

    function clear() { pending = {}; return store('readwrite').then(function (s) { return req(s.clear()); }).then(function () { }, function () { }); }

    return { available: true, get: get, put: put, flush: flush, prune: prune, clear: clear, stats: function () { return counters; } };
  }

  var api = { create: create, fingerprint: fingerprint };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TransCache = api;
})(typeof window !== 'undefined' ? window : this);
