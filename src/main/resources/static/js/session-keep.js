/* SessionKeep (V4.4.4.3) - keeps the analysed PDF (and the PDF file itself, for "Read by picture") plus the person's choices in THIS browser (IndexedDB / localStorage),
   so that a refresh - even Ctrl+F5, which only bypasses the HTTP cache - brings the same file, the same language and the same page back.
   Nothing leaves the PC. Written in ES5 (old Edge). */
(function (root) {
  'use strict';
  var DB = 'pdfvoice-session', STORE = 'kv';

  function create(env) {
    env = env || {};
    var idb = env.indexedDB !== undefined ? env.indexedDB : root.indexedDB;
    var ls = null;
    try { ls = env.localStorage !== undefined ? env.localStorage : root.localStorage; } catch (e) { ls = null; }
    var dbp = null;

    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (resolve, reject) {
        if (!idb) { reject(new Error('no-idb')); return; }
        var r;
        try { r = idb.open(DB, 1); } catch (e) { reject(e); return; }
        r.onupgradeneeded = function () { try { r.result.createObjectStore(STORE); } catch (e) { /* exists */ } };
        r.onsuccess = function () { resolve(r.result); };
        r.onerror = function () { reject(r.error || new Error('idb')); };
        r.onblocked = function () { reject(new Error('blocked')); };
      });
      dbp['catch'](function () { dbp = null; });
      return dbp;
    }
    function tx(mode, fn) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE)), out;
          if (q) q.onsuccess = function () { out = q.result; };
          t.oncomplete = function () { resolve(out); };
          t.onerror = t.onabort = function () { reject(t.error || new Error('idb')); };
        });
      });
    }
    function put(key, value) { return tx('readwrite', function (s) { return s.put(value, key); })['catch'](function () { return null; }); }
    function get(key) { return tx('readonly', function (s) { return s.get(key); })['catch'](function () { return null; }); }
    function del(key) { return tx('readwrite', function (s) { return s['delete'](key); })['catch'](function () { return null; }); }

    function saveChoices(obj) { try { if (ls) ls.setItem('pdfvoice.choices', JSON.stringify(obj)); } catch (e) { /* private mode */ } }
    function loadChoices() { try { var s = ls && ls.getItem('pdfvoice.choices'); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
    return { available: !!idb, put: put, get: get, del: del, saveChoices: saveChoices, loadChoices: loadChoices };
  }

  var api = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SessionKeep = api;
})(typeof window !== 'undefined' ? window : this);
