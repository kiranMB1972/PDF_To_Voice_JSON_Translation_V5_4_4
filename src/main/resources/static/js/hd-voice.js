/* HdVoice (V5.0.2) - NEW file. HD VOICES FOR THE TRANSLATOR VOICES - MICROSOFT EDGE ONLY.
   What "HD" means here: the Microsoft "Online (Natural)" neural voices that Edge offers free through the Web Speech API (Kannada Sapna / Gagan, Tamil Pallavi / Valluvar,
   Hindi Swara / Madhur, Malayalam Sobhana / Midhun, Telugu Shruti / Mohan, Urdu, Marathi, Spanish, French, Arabic, Persian ...). They sound far fuller and more human than the
   small offline voices. This file
     1. switches on  PDFVOICE_HD_VOICE  - js/speech.js then ranks an HD voice of the language's FIRST-choice country above an older offline voice of the same country
        (never another country's voice: Spanish stays Spain, French stays France, the Indian languages stay Indian);
     2. shows a small gold 3D "HD" badge on the "Voice: ..." line whenever the voice in use is an HD voice;
     3. says once, in the message window, which of the 11 languages have no HD voice on this PC yet and how to get one (the best other voice is used meanwhile).
   In any other browser it does nothing at all. The Mode, the engines, the reader and the language lists are not touched. ES5 (old Edge). */
(function (root) {
  'use strict';
  var doc = root.document, nav = root.navigator;
  /* V5.3: all 15 language chips - Sanskrit, Tulu, Konkani and Arebhashe have no voice of their own anywhere; Sanskrit (Devanagari) is read by the Hindi HD voice, the others by the Kannada HD voice (3rd field = the voice's language).
     OLD V5.0.2 (11): [['kn', 'Kannada'], ['ta', 'Tamil'], ['te', 'Telugu'], ['ml', 'Malayalam'], ['ur', 'Urdu'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['es', 'Spanish'], ['fr', 'French'], ['ar', 'Arabic'], ['fa', 'Persian']] */
  var LANGS = [['kn', 'Kannada'], ['ta', 'Tamil'], ['te', 'Telugu'], ['ml', 'Malayalam'], ['ur', 'Urdu'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['es', 'Spanish'], ['fr', 'French'], ['ar', 'Arabic'], ['fa', 'Persian'],
               ['sa', 'Sanskrit', 'hi'], ['tcy', 'Tulu', 'kn'], ['kok', 'Konkani', 'kn'], ['kn-arebhashe', 'Arebhashe', 'kn']];
  var said = false, badgeBusy = false;

  /* "Edg/" (Chromium Edge) or "Edge/" (the old Edge); never Chrome, Opera or Firefox */
  function isEdge(ua) { ua = ua == null ? ((nav && nav.userAgent) || '') : ua; return /\bEdge?\//.test(ua) && !/OPR\//.test(ua); }

  function voices() { try { return root.speechSynthesis && root.speechSynthesis.getVoices ? root.speechSynthesis.getVoices() || [] : []; } catch (e) { return []; } }
  function isHd(v) { return !!v && /natural/i.test(String(v.name || '')); }
  function missing(list) {
    var out = [];
    LANGS.forEach(function (l) {
      var has = (list || []).some(function (v) { return isHd(v) && String(v.lang || '').toLowerCase().replace('_', '-').split('-')[0] === (l[2] || l[0]); });   // V5.3: + l[2]
      if (!has) out.push(l[1]);
    });
    return out;
  }

  function msg(text, kind) { try { if (root.WNMessages && root.WNMessages.post) root.WNMessages.post('HD voice', text, kind || 'info'); } catch (e) { /* optional */ } }
  function sayOnce() {
    if (said) return; var list = voices(); if (!list.length) return; said = true;
    var m = missing(list);
    if (!m.length) { msg('HD voices (Microsoft Natural) are ready for all ' + LANGS.length + ' languages.'   /* V5.3: was "all 11 languages" */, 'ok'); return; }
    msg('No HD (Natural) voice on this PC yet for: ' + m.join(', ') + '. The best other voice is used meanwhile. Get one: Windows Settings > Time & Language > Speech > Manage voices > Add voices, or stay online - Edge brings its free online Natural voices by itself.', 'info');
  }

  /* the gold "HD" badge on the Voice line - added again after every rewrite of that line (the reader rewrites its text) */
  function badge() {
    var info = doc.getElementById('voiceInfo'); if (!info || badgeBusy) return;
    badgeBusy = true;
    try {
      var old = info.querySelector('.hd-badge'), hd = /natural/i.test(info.textContent || '');
      if (hd && !old) { var b = doc.createElement('span'); b.className = 'hd-badge'; b.textContent = 'HD'; b.title = 'HD voice: Microsoft Natural (neural) voice, free in Edge (online)'; info.appendChild(b); }
      else if (!hd && old) old.parentNode.removeChild(old);
    } finally { badgeBusy = false; }
  }

  function init() {
    if (!isEdge()) return;                                   // Edge only
    root.PDFVOICE_HD_VOICE = true;
    var info = doc.getElementById('voiceInfo');
    if (info && root.MutationObserver) { new root.MutationObserver(function () { if (!badgeBusy) badge(); }).observe(info, { childList: true, characterData: true, subtree: true }); }
    badge();
    try { if (root.speechSynthesis) root.speechSynthesis.addEventListener('voiceschanged', function () { root.setTimeout(sayOnce, 3000); }); } catch (e) { /* older Edge: the timer below covers it */ }
    root.setTimeout(sayOnce, 8000);
  }
  var api = { isEdge: isEdge, isHd: isHd, missing: missing, _badge: badge, LANGS: LANGS };   // V5.3: + LANGS (js/v53-hd.js marks the chips)
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HdVoice = api;
  if (doc) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init(); }
})(typeof window !== 'undefined' ? window : this);
