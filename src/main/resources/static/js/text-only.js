/* V4.4.4.4.5 - TEXT ONLY. Pictures' own text (OCR) is kept; everything that is not reading text is dropped BEFORE translating or speaking:
   grids / rules / table borders (box-drawing, ---- ==== ||||), symbols, dingbats, arrows, emoji, private-use icon glyphs, marks, bullets, lines with no letter or digit at all.
   Fewer characters = faster translation and no "voice reading junk". ES5, no Unicode property escapes (old Edge). */
(function (root) {
  'use strict';
  var JUNK = /[\u2190-\u23FF\u2400-\u24FF\u2500-\u27BF\u2900-\u2BFF\uE000-\uF8FF\uFFF0-\uFFFF\u00A4-\u00A9\u00AC\u00AE\u00B1\u00B6\u00D7\u00F7\u2020-\u2027\u2030-\u205E]|[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200E\u200F\u2028\u2029\uFEFF\uFFFD]/g;
  var RUNS = /([\-_=*~#|\\\/+<>^.\u00B7\u2022]\s*){3,}/g;           // ---- ==== ||||  ....  (dot leaders too)
  var HAS_WORD = /[A-Za-z0-9\u00C0-\u024F\u0370-\u1FFF\u2C00-\uD7FF]/;
  var SHORT_LATIN = /^[A-Za-z0-9@ ]{1,4}$/;                       // a lone 'R TB', 'ED', '5' - watermark pieces and page numbers
  function TINY_TOKENS(l) { var t = l.split(/\s+/), i; if (t.length < 2 || l.length > 7) return false; for (i = 0; i < t.length; i++) if (t[i].length > 2) return false; return true; }
  function clean(text) {
    var s = String(text == null ? '' : text).replace(JUNK, ' ').replace(RUNS, ' ');
    var lines = s.split(/\r?\n/), out = [], i, l;
    for (i = 0; i < lines.length; i++) {
      l = lines[i].replace(/[ \t]{2,}/g, ' ').replace(/^[ \t\-_|:;,.]+|[ \t|]+$/g, '');
      if (l && HAS_WORD.test(l) && !SHORT_LATIN.test(l) && !TINY_TOKENS(l)) out.push(l);      // also drops diagonal watermark fragments (N / O / T / TO BE @K / R TB ...)
    }
    return out.join('\n');
  }
  var api = { clean: clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TextOnly = api;
}(typeof window !== 'undefined' ? window : this));
