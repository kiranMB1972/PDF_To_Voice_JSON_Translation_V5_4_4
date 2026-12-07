/* V5.3 - NEW file (ES5, old Edge). SPLIT-WORD PRE-CLEAN for the TRANSLATOR INPUT only.
   Some PDFs store English with broken spacing ("Is this y o ur wallet", "s t anding", "rig h t"). No translator recognises those as words, so they stayed in
   English inside the translated text (seen with Sanskrit, the same for every language). Before a page goes to ANY translator (Edge, the language hub, a cloud
   engine) the letters that belong together are joined again: "y o ur" -> "your", "s t anding" -> "standing", "rig h t" -> "right".
   Careful by design - it only joins around a LONE LOWER-CASE letter ("a" / "i" only inside 3+ spelled-out letters - alone they are real words; never capitals, so initials like "J K Rowling" stay),
   and a word before it is only joined when it is not a common short English word ("the h ouse" stays). The "Original" panel still shows the PDF text exactly
   as it is; only what the translator receives is cleaned. Pure text work, no timers, a few microseconds per page. */
(function (root) {
  'use strict';
  var COMMON = ' a i am an as at be by do go he if in is it me my no of oh on or so to up us we and are but can did for get had has her him his how its may new not now old one our out see she the too two use was way who why yes you all any few let man men own put run say set sit ten top try any off big end far got lot red sun day eat ';
  function lone(t) { return t.length === 1 && t >= 'b' && t <= 'z' && t !== 'i'; }          // a single lower-case letter that is not a word by itself
  function frag(t) { return /^[a-z][A-Za-z]*$/.test(t); }                                     // starts lower-case (a word piece)
  function joinRun(tokens) {
    var out = [], i = 0;
    while (i < tokens.length) {
      var run = 0; while (i + run < tokens.length && /^[a-z]$/.test(tokens[i + run])) run++;   // single lower-case letters in a row (a / i included)
      var spell = run >= 3;                                                                    // 3 or more in a row = a spelled-out word ("p o l i c e"), a / i belong to it
      if (!lone(tokens[i]) && !spell) { out.push(tokens[i]); i++; continue; }
      var w = '', j = i, before = false;
      // "I a m happy": a lone letter right after a single "a" / "i" that together make a short common word (am, is, it, at, an, in, if, as) is that word
      if (!spell && out.length && /^[ai]$/.test(out[out.length - 1]) && COMMON.indexOf(' ' + out[out.length - 1] + tokens[i] + ' ') >= 0) { out.push(out.pop() + tokens[i]); i++; continue; }
      // the piece before: only when it is a lower-case fragment of at most 3 letters that is not a common word ("rig" h t, not "the" h ouse)
      if (out.length && /^[A-Za-z][a-z]{0,2}$/.test(out[out.length - 1]) && COMMON.indexOf(' ' + out[out.length - 1].toLowerCase() + ' ') < 0) { w = out.pop(); before = true; }   // "rig" h t, "Ka" n n a d a
      if (spell) { w += tokens.slice(j, j + run).join(''); j += run; } else while (j < tokens.length && lone(tokens[j])) { w += tokens[j]; j++; }   // the letters
      // the piece after ("ur", "anding", "ouse"): only when the word did not already start before the letters, and never a common word ("y o u are" -> "you are")
      if (!before && j < tokens.length && frag(tokens[j]) && COMMON.indexOf(' ' + tokens[j] + ' ') < 0) { w += tokens[j]; j++; }
      out.push(w); i = j;
    }
    return out;
  }
  function fix(text) {
    if (!text || typeof text !== 'string' || !/ [b-hj-z] /.test(' ' + text + ' ')) return text;   // nothing to do (the usual case) - no work at all
    return text.replace(/[A-Za-z]+(?: [A-Za-z]+)+/g, function (run) {
      var t = run.split(' ');
      for (var k = 0; k < t.length; k++) if (lone(t[k])) return joinRun(t).join(' ');
      return run;
    });
  }
  var api = { fix: fix };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WNSplitWords = api;
})(typeof window !== 'undefined' ? window : this);
