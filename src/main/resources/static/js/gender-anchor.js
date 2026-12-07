/* GenderAnchor (V4.4.4.4) - NEW file. Keeps the person in a narration the SAME gender from the first sentence to the last, in every language.
 *
 * The bug (sample "Manasa is a good girl. Manasa is studying in 10th standard ... Manasa respects her parents and teachers ..."):
 *   the translator takes ONE sentence at a time and has no memory. "Manasa is a good girl" carries the word "girl", so it is translated as a girl.
 *   "Manasa respects her parents and teachers" carries only a NAME. In Kannada, Tamil, Telugu, Hindi, Marathi, Urdu, Arabic, Spanish, French ... the verb / adjective / possessive
 *   must agree with the gender, a name such as "Manasa" does not say it, and the translator falls back to its default (masculine): "... gauravisuttane" (he respects) instead of
 *   "... gauravisuttale" (she respects). Nothing in the voice or the page changed the gender - the translator guessed again at every sentence.
 * The fix (an INPUT step only; the translators themselves - Edge, Azure, Sarvam, Ollama, the language hub - are not touched):
 *   1. read the whole document once and learn who is a girl / woman and who is a boy / man (only from plain evidence: "<Name> is a good girl", "<Name> respects her ...");
 *   2. before a page goes to the translator, a sentence that begins with that name gets the gender spelled out in the way every translator understands:
 *        "Manasa respects her parents."  ->  "She respects her parents."      (or "Manasa, she respects ..." when it is the first sentence of the page and nothing introduced her)
 *        "Manasa's favorite food is..."  ->  "Her favorite food is..."
 *      A sentence that already says it ("Manasa is a good girl.") is left exactly as it is. Names that are NOT learnt are never touched.
 * Only English source text is anchored (the pronoun words are English). Switch off with window.PDFVOICE_GENDER_ANCHOR = false. Written in ES5 (old Edge). */
(function (root) {
  'use strict';

  var FEM_NOUN = 'girl|woman|lady|daughter|sister|mother|mom|mommy|mum|aunt|aunty|grandmother|grandma|queen|princess|heroine|actress|bride|niece|wife|schoolgirl|madam';
  var MAS_NOUN = 'boy|man|gentleman|son|brother|father|dad|daddy|uncle|grandfather|grandpa|king|prince|hero|actor|groom|nephew|husband|schoolboy|sir';
  /* words that begin a sentence but are not a person's name, and words that cannot follow a name (so "Today we ..." / "Then she ..." are never read as a person) */
  var NOT_NAME = ' the a an this that these those it he she they we i you in on at my our his her their its there here when then after before but and so if as one some every each all today tomorrow yesterday now later soon first next finally however also sometimes often always never please let look come go read write mr mrs ms miss dr sir madam what why how who which where while once because since although though during with without for from by of to up down yes no ';
  var NOT_AFTER = ' we you they i he she it the a an and or but of to in on at as if when then than that this these those his her their its our my your ';

  function low(s) { return String(s).toLowerCase(); }
  function isName(w) { return /^[A-Z][a-z]{2,}$/.test(w) && NOT_NAME.indexOf(' ' + low(w) + ' ') < 0; }

  /* Calls fn(lead, body, end, start) for every sentence of the text; the pieces between sentences (spaces, line ends) are never changed. */
  function eachSentence(text, fn) {
    return String(text).replace(/([^.!?।\n]+)([.!?।]*)/g, function (m, body, end, offset) {
      var lead = /^\s*/.exec(body)[0];
      return fn(lead, body.slice(lead.length), end, offset);
    });
  }

  var RX_INTRO_F = new RegExp("^([A-Z][a-z]{2,})\\s+(?:is|was|became|becomes)\\s+(?:an?|the|our|my|his|her)\\s+(?:[A-Za-z-]+\\s+){0,3}?(" + FEM_NOUN + ")\\b", 'i');
  var RX_INTRO_M = new RegExp("^([A-Z][a-z]{2,})\\s+(?:is|was|became|becomes)\\s+(?:an?|the|our|my|his|her)\\s+(?:[A-Za-z-]+\\s+){0,3}?(" + MAS_NOUN + ")\\b", 'i');
  var RX_SUBJ = /^([A-Z][a-z]{2,})(?:['’]s)?\s+([A-Za-z]+)/;

  /** Learns the gender of the names in the document. pages: array of page texts. Returns { Name: 'f' | 'm' } - only names with clear and consistent evidence. */
  function build(pages) {
    var ev = {}, subj = {};
    function add(n, g, strong) { var e = ev[n] || (ev[n] = { f: 0, m: 0, strong: 0 }); e[g]++; if (strong) e.strong++; }
    (pages || []).forEach(function (t) {
      eachSentence(t || '', function (lead, body) {
        var m = RX_SUBJ.exec(body), n, f, mm;
        if (!m) return body;
        n = m[1];
        if (!isName(n) || NOT_AFTER.indexOf(' ' + low(m[2]) + ' ') >= 0) return body;
        subj[n] = (subj[n] || 0) + 1;
        f = RX_INTRO_F.exec(body); mm = RX_INTRO_M.exec(body);
        if (f && f[1] === n) add(n, 'f', true);
        else if (mm && mm[1] === n) add(n, 'm', true);
        else {
          var rest = body.slice(n.length);
          if (/\b(her|hers|herself)\b/i.test(rest) && !/\b(him|his|himself)\b/i.test(rest)) add(n, 'f', false);
          else if (/\b(his|him|himself)\b/i.test(rest) && !/\b(her|hers|herself)\b/i.test(rest)) add(n, 'm', false);
        }
        return body;
      });
    });
    var map = {};
    Object.keys(ev).forEach(function (n) {
      var e = ev[n];
      if (e.f && e.m) return;                                             // conflicting evidence: never guess
      if (!e.strong && subj[n] < 2) return;                               // a name seen once, with only a "her" - not enough
      map[n] = e.f ? 'f' : 'm';
    });
    return map;
  }

  /** The text a translator should receive. map = build(...). With an empty map (or an unknown name) the text is returned unchanged. */
  function apply(text, map) {
    if (!map) return text;
    var any = false, k; for (k in map) if (Object.prototype.hasOwnProperty.call(map, k)) { any = true; break; }
    if (!any || !text) return text;
    var introduced = {};                                                      // names already present on this page (by a sentence that says the gender, or kept once with it)
    return eachSentence(text, function (lead, body, end) {
      var m = RX_SUBJ.exec(body);
      if (!m || !map[m[1]]) return lead + body + end;
      var n = m[1], g = map[n], possessive = /^[A-Z][a-z]{2,}['’]s/.test(body);
      if (NOT_AFTER.indexOf(' ' + low(m[2]) + ' ') >= 0 && !possessive) return lead + body + end;
      var intro = g === 'f' ? RX_INTRO_F.exec(body) : RX_INTRO_M.exec(body);
      if (intro && intro[1] === n) { introduced[n] = true; return lead + body + end; }   // "Manasa is a good girl." - it already says it
      var pron = g === 'f' ? 'She' : 'He', poss = g === 'f' ? 'Her' : 'His';
      var rest = body.slice(n.length);
      if (possessive) return lead + poss + rest.replace(/^['’]s/, '') + end;
      if (!introduced[n]) { introduced[n] = true; return lead + n + ', ' + pron.toLowerCase() + rest + end; }   // nothing before it introduced the person on this page: keep the name, add the gender
      return lead + pron + rest + end;
    });
  }

  var api = { build: build, apply: apply, eachSentence: eachSentence };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GenderAnchor = api;
})(typeof window !== 'undefined' ? window : this);
