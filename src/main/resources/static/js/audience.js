/* V4.4.4.4.2 - AUDIENCE MODES (Students / Elders / Youth / Adults 18+) and the family-friendly page filter ("School mode").
   ES5 for old Edge. Nothing is sent anywhere: the check runs in the browser on the page text only.
   - Students, Elders, Youth: a page that is not family-friendly is SKIPPED (not translated, not spoken) and the screen says so.
   - Adults (18+): no filter; the person must confirm "I am 18 or over" first (the school admin can remove this mode: window.PDFVOICE_NO_ADULTS = true).
   How a page is judged: ONE strong word (explicit) blocks it; WEAK words block only when 2 or more different ones are on the page (a biology page with "sexual reproduction"
   or a cookery page with "breast" is not blocked). The school adds words of any language, one per line, in static/config/blocked-words.txt - they count as STRONG. */
(function (root) {
  'use strict';
  var STRONG = ['porn', 'porno', 'pornography', 'erotic', 'erotica', 'orgasm', 'nude', 'nudes', 'naked', 'striptease', 'fetish', 'horny', 'seduce', 'seduction', 'molest', 'rapist', 'xxx'];
  var WEAK = ['sex', 'sexual', 'sexy', 'breast', 'breasts', 'nipple', 'nipples', 'genital', 'genitals', 'lust', 'lustful', 'kinky', 'sensual', 'aroused', 'moan', 'moaning', 'naughty', 'intercourse', 'rape', 'kiss', 'bedroom', 'undress', 'lingerie'];
  var extra = [];
  var MODES = {
    students: { label: 'Students', filter: true, style: 'mother', big: false },
    elders:   { label: 'Elders', filter: true, style: 'clearloud', big: true },
    youth:    { label: 'Youth', filter: true, style: 'leader', big: false }
    /* V5.2.2 SCHOOL EDITION: switched off (private edition only)
    adults:   { label: 'Adults (18+)', filter: false, style: 'warm', big: false, needs18: true }
    */
  };
  function isLatin(w) { return /^[a-z0-9' -]+$/.test(w); }
  function has(text, w) {
    if (!w) return false;
    if (isLatin(w)) return new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(text);
    return text.indexOf(w) >= 0;                                       // other scripts: the word as it is written
  }
  /** '' when the text is family-friendly, otherwise the word(s) that blocked it. */
  function check(text) {
    var t = String(text || '').toLowerCase(), i, hit = [], weak = [];
    for (i = 0; i < STRONG.length; i++) if (has(t, STRONG[i])) hit.push(STRONG[i]);
    for (i = 0; i < extra.length; i++) if (has(t, extra[i])) hit.push(extra[i]);
    if (hit.length) return hit.join(', ');
    for (i = 0; i < WEAK.length; i++) if (has(t, WEAK[i])) weak.push(WEAK[i]);
    return weak.length >= 2 ? weak.join(', ') : '';
  }
  function addWords(list) { (list || []).forEach(function (w) { w = String(w || '').trim().toLowerCase(); if (w && w.charAt(0) !== '#' && extra.indexOf(w) < 0) extra.push(w); }); }
  /** Loads static/config/blocked-words.txt (one word per line; # = comment). A missing file is fine. */
  function loadWords(fetchFn) {
    var f = fetchFn || (root.fetch ? root.fetch.bind(root) : null); if (!f) return Promise.resolve(0);
    return f('config/blocked-words.txt').then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) { addWords(String(t).split(/\r?\n/)); return extra.length; }).catch(function () { return 0; });
  }
  var api = { MODES: MODES, check: check, addWords: addWords, loadWords: loadWords, _extra: function () { return extra.slice(); }, _reset: function () { extra = []; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Audience = api;
})(typeof window !== 'undefined' ? window : this);
