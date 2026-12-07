/* SingleTab (V4.4.4.3) - the application lives in ONE browser tab. A second tab of the same address (Edge restoring old tabs, a double click) asks the open one;
   if it answers, the new tab closes itself (or says so). A refresh is not a second tab: the old page is gone by then. Add ?multi=1 to allow more tabs. ES5.
   V5.3 - "TWO TABS, BOTH SAY 'already open in another tab'" (screenshot, http://localhost:8089/?studio=1): when two tabs start at the same moment (Edge restoring the
   last run's tab + the new one), EACH answered the other's "hello", so BOTH gave way. Now only the OLDER tab answers (start time, then id = tie-break), so exactly one tab stays.
   And when the newer tab is not allowed to close itself, it asks the older one: an older tab that is still fresh (opened in the last 90 s, nothing read yet) closes
   itself instead and the newer one simply carries on - so the person sees ONE tab, with nothing to click. A tab with work in it is never closed. */
(function (root) {
  'use strict';
  var FRESH_MS = 90000;
  function older(a, b) { return a.t < b.t || (a.t === b.t && String(a.id) < String(b.id)); }   // true = a started first
  function start(win) {
    win = win || root;
    var doc = win.document;
    if (!win.BroadcastChannel || /[?&]multi=1/.test(String(win.location && win.location.search))) return null;
    var ch, t0 = Date.now(), id = String(t0) + Math.random(), alone = true, closed = false, note = null;
    var me = { t: t0, id: id };
    try { ch = new win.BroadcastChannel('pdfvoice-single-tab'); } catch (e) { return null; }
    function fresh() { return (Date.now() - t0) < FRESH_MS && !(win.PDFVOICE_hooks && win.PDFVOICE_hooks.state && (function () { var x = win.PDFVOICE_hooks.state(); return x.hasDoc || x.fileChosen || x.playing; })()); }
    ch.onmessage = function (ev) {
      var m = ev.data || {};
      if (m.type === 'hello' && m.id !== id && !closed) {
        // OLD V4.4.4.3: ch.postMessage({ type: 'here', to: m.id });   (both tabs answered each other)
        if (older(me, { t: +m.t || 0, id: m.id })) ch.postMessage({ type: 'here', to: m.id, t: t0, from: id });          // only an OLDER tab answers a new one
        else { alone = false; duplicate(m.id); }                                                                         // an older tab said hello (my own hello may have been sent before it listened)
      }
      else if (m.type === 'here' && m.to === id) { alone = false; duplicate(m.from); }
      else if (m.type === 'yield' && m.to === id) {                                                                       // the newer tab could not close itself
        if (!fresh()) { ch.postMessage({ type: 'cannot', to: m.from }); return; }                                         // work in this tab: it stays, the newer one says so
        try { win.close(); } catch (e2) { /* ignore */ }
        setTimeout(function () { try { ch.postMessage({ type: 'cannot', to: m.from }); } catch (e4) { /* ignore */ } }, 200);   // still here = not allowed to close
      }
      else if (m.type === 'cannot' && m.to === id) { showNote(); }
    };
    function showNote() {
      if (note || !closed) return;
      var d = doc.createElement('div');
      d.id = 'singleTabNote';
      d.setAttribute('style', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:100000;background:#0b2a55;color:#ffd84a;display:flex;align-items:center;justify-content:center;text-align:center;font:20px/1.5 Segoe UI,Arial,sans-serif;padding:24px');
      d.innerHTML = '<div><b>This application is already open in another tab.</b><br>Please close this tab and continue in the first one.</div>';
      doc.body.appendChild(d); note = d;
    }
    function duplicate(other) {
      if (closed) return; closed = true;
      try { win.close(); } catch (e) { /* not allowed for this tab */ }
      setTimeout(function () {                                                                                // still open: the tab could not close itself
        try { ch.postMessage({ type: 'yield', to: other, from: id }); } catch (e3) { /* ignore */ }
        setTimeout(function () { if (!note) { closed = false; alone = true; } }, 1500);                       // no "cannot" = the older, fresh tab has closed: this one carries on
      }, 300);
    }
    ch.postMessage({ type: 'hello', id: id, t: t0 });
    return { channel: ch, id: id, isAlone: function () { return alone; } };
  }
  var api = { start: start, _older: older };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.SingleTab = api; try { api.start(root); } catch (e) { /* never in the way */ } }
})(typeof window !== 'undefined' ? window : this);
