/* Browser compatibility guard (V4.4.4 round 2) - plain ES5 on purpose: it must run even in browsers too old for the rest of the page.
 *
 * Why it exists: on a Windows 10 PC that has only the OLD Microsoft Edge ("Edge Legacy", EdgeHTML, the one with the pen and share icons),
 * a single modern-JavaScript construct in edge-translate.js was a SyntaxError for that engine. The script died, `EdgeTranslate` did not exist,
 * start-up stopped half-way (empty accent list, "Translation engine: checking...", no translation) and the voice then read the untranslated text with
 * the wrong voice. The syntax is fixed, and this file makes sure that:
 *   1. an engine that really cannot run the app says so in plain words, with the fix, instead of half-working;
 *   2. if the translator script is missing for any reason, a harmless stand-in is installed so the rest of the page still starts.
 * The app itself does not depend on Windows, macOS or Linux - only on the BROWSER ENGINE (Chromium: Edge, Chrome, Brave, Opera; or recent Safari / Firefox
 * for the parts they support) and on the voices that browser/OS offers. */
(function (w) {
  'use strict';
  var ua = (w.navigator && w.navigator.userAgent) || '';
  var legacyEdge = /\bEdge\/\d+/.test(ua) && !/\bEdg\//.test(ua);          // "Edge/18" = EdgeHTML; the new Chromium Edge says "Edg/"
  var noPromise = typeof w.Promise === 'undefined', noFetch = typeof w.fetch === 'undefined', noSpeech = !('speechSynthesis' in w);
  w.PDFVOICE_BROWSER = { legacyEdge: legacyEdge, supported: !(legacyEdge || noPromise || noFetch), speech: !noSpeech };

  if (!w.EdgeTranslate) {                                                   // the translator script did not load: harmless stand-in
    var miss = function () { var e = new Error('This browser does not offer the built-in Translator API'); e.code = 'EDGE_TRANSLATOR_MISSING'; e.hint = 'Use the new Microsoft Edge or Google Chrome (version 143 or later).'; return e; };
    w.EdgeTranslate = {
      supported: function () { return false; }, availability: function () { return Promise.resolve('missing'); },
      translate: function () { return Promise.reject(miss()); }, prepare: function () { return Promise.reject(miss()); },
      checkAll: function () { return Promise.resolve([]); }, split: function (t) { return [String(t)]; },
      name: function (c) { return c; }, HOW_TO_ENABLE: 'Use the new Microsoft Edge or Google Chrome (version 143 or later).', TARGETS: []
    };
  }

  function banner() {
    if (w.PDFVOICE_BROWSER.supported && !noSpeech) return;
    var d = w.document, b = d.createElement('div');
    b.id = 'browserBanner'; b.setAttribute('role', 'alert');
    b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#8a1c1c;color:#fff;padding:12px 16px;font:15px/1.4 Segoe UI,Arial,sans-serif;box-shadow:0 -2px 8px rgba(0,0,0,.4)';
    var msg = legacyEdge
      ? 'This is the OLD Microsoft Edge (Edge Legacy). It cannot run this page properly (no translation, no Indian voices). Open http://localhost:8089 in the NEW Microsoft Edge (blue-green icon, free from microsoft.com/edge) or in Google Chrome.'
      : (noSpeech ? 'This browser cannot speak text aloud. Open http://localhost:8089 in the new Microsoft Edge or Google Chrome.'
                  : 'This browser is too old for this page. Open http://localhost:8089 in the new Microsoft Edge or Google Chrome.');
    b.appendChild(d.createTextNode(msg + ' '));
    var x = d.createElement('button'); x.type = 'button'; x.appendChild(d.createTextNode('Close'));
    x.style.cssText = 'margin-left:8px;padding:2px 10px;cursor:pointer';
    x.onclick = function () { if (b.parentNode) b.parentNode.removeChild(b); };
    b.appendChild(x);
    (d.body || d.documentElement).appendChild(b);
  }
  if (w.document.readyState === 'loading') w.document.addEventListener('DOMContentLoaded', banner); else banner();
})(window);
