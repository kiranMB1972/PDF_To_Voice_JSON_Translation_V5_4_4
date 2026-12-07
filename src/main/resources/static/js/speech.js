/* EdgeSpeech - the one speech engine for the whole app (Microsoft Edge "Natural" voices through the Web Speech API).
 *
 * Why the earlier builds were silent:
 *   1. the chosen voice was never put on the utterance (only utter.lang), so Edge used its default voice;
 *   2. getVoices() was read once, before Edge had finished loading its (asynchronous) voice list;
 *   3. text was cut to 600-800 characters, and long single utterances are dropped by online voices;
 *   4. there were no error / start-watchdog handlers, so a failed voice stayed silent with no explanation;
 *   5. the "translation" that got spoken was a placeholder label, not the page text.
 * Every one of those is handled here and covered by js-tests/speech.test.js.
 */
(function (root) {
  'use strict';

  function normLang(l) { return String(l || '').replace('_', '-').toLowerCase(); }
  function primary(l) { return normLang(l).split('-')[0]; }

  /* V4.4.4 round 2: what is really handed to the voice. A piece that holds only symbols (- . + * & ^ % ...) has nothing to say: online Natural voices
     skip it, but the voices of some PCs / browsers read every symbol aloud (and nothing else, when the text is in a language they do not speak).
     Such pieces are skipped, and runs of decoration symbols inside a piece are dropped. No \p{L} on purpose - older browsers cannot even parse it. */
  var HAS_WORD = /[0-9A-Za-z\u00AA\u00B5\u00BA\u00C0-\u02AF\u0370-\u03FF\u0400-\u052F\u0590-\u06FF\u0750-\u077F\u0900-\u0DFF\u0E00-\u0EFF\u1E00-\u1FFF]/;
  function speakable(text) {
    var t = String(text == null ? '' : text).replace(/[*^~#_|\\<>{}\[\]=]+/g, ' ').replace(/[-\u2013\u2014.\u2026]{2,}/g, '. ').replace(/\s+/g, ' ').trim();
    return HAS_WORD.test(t) ? t : '';
  }

  /* ---------------------------------------------------------------- text -> speakable chunks */
  var SENTENCE_END = /([.!?\u0964\u0965\u06D4\u061F\u2026]+["')\]]*)\s+/g;

  /* V5.3.3.3: joins the printed line wraps of one sentence (see chunkText). A line of 28+ characters (shorter lines are headings) that ends without a sentence
     mark or a colon, followed by ONE line break and more text, is the same sentence. A word cut with a hyphen at the line end is joined back. */
  var LINE_END_MARK = /[.!?:;\u0964\u0965\u06D4\u061F\u2026"')\]]$/;
  function softWraps(t) {
    if (t.indexOf('\n') < 0) return t;
    var lines = t.split('\n'), out = lines[0];
    for (var k = 1; k < lines.length; k++) {
      var prev = lines[k - 1].replace(/\s+$/, ''), cur = lines[k];
      var join = prev.length >= 28 && cur.trim() !== '' && !LINE_END_MARK.test(prev) && /\S/.test(prev);
      if (join && /[A-Za-z]-$/.test(prev) && /^[a-z]/.test(cur)) out = out.replace(/-\s*$/, '') + cur;   // "educa-\ntion" -> "education"
      else out += (join ? ' ' : '\n') + cur;
    }
    return out;
  }

  function chunkText(text, max) {
    max = max || 220;
    var clean = String(text == null ? '' : text).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').replace(/[ \t]+/g, ' ').trim();
    if (!clean) return [];
    /* V5.3.3.3 (owner, 4 Dec 2026 - "make the voices more realistic and human"): a PDF breaks a sentence over several printed lines. Each line used to be spoken
       as its own sentence, so the Natural voice stopped, took a breath and started a new tune in the middle of a sentence - the "machine reading lines" sound.
       A SINGLE line break inside a sentence (the line before it is not a heading and does not end with . ? ! | etc.) is now a space, so the voice hears the
       whole sentence and gives it one natural rise and fall. Blank lines (paragraphs), headings and real sentence ends stay breaks exactly as before. Old line:
    var sentences = clean.replace(/\r/g, '').replace(/\n+/g, '\u0001').replace(SENTENCE_END, '$1\u0001').split('\u0001'); */
    var sentences = softWraps(clean.replace(/\r/g, '')).replace(/\n+/g, '\u0001').replace(SENTENCE_END, '$1\u0001').split('\u0001');
    var out = [], cur = '', s, i;
    function push(p) { p = p.trim(); if (p) out.push(p); }
    for (i = 0; i < sentences.length; i++) {
      s = sentences[i].trim();
      if (!s) continue;
      if (s.length > max) {                                    // a very long sentence: split at commas, then spaces, then hard
        if (cur) { push(cur); cur = ''; }
        splitLong(s, max).forEach(push);
        continue;
      }
      if (cur && (cur.length + 1 + s.length) > max) { push(cur); cur = s; }
      else cur = cur ? cur + ' ' + s : s;
    }
    if (cur) push(cur);
    return out;
  }

  /* V5.3.3.1 - ENGLISH INSIDE ANOTHER LANGUAGE. A Kannada / Tamil ... Natural voice that meets an English word (or a short piece like "TB-1", "ED") switches to its own
     built-in English - that is the FOREIGN accent the owner heard. The piece is now cut into runs: the Indian-language words stay with the page's voice, the English words
     go to the chosen English voice (South Indian = an Indian English voice, or the Philippine female voice). Digits and punctuation stay with the run they are in.
     Returns [{ latin: true|false, text: '...' }] in reading order; a piece without English (or only English) is one run. */
  var LATIN_LETTER = /[A-Za-z\u00C0-\u024F]/, OTHER_LETTER = /[\u0370-\u03FF\u0400-\u052F\u0590-\u06FF\u0750-\u077F\u0900-\u0DFF\u0E00-\u0EFF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  function scriptRuns(text) {
    var toks = String(text == null ? '' : text).split(/(\s+)/), runs = [], cur = null;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i]; if (!t) continue;
      var kind = OTHER_LETTER.test(t) ? 'o' : LATIN_LETTER.test(t) ? 'l' : '';       // '' = spaces, digits, punctuation: belongs to the run it is in
      if (!kind || !cur || cur.kind === kind) { if (!cur) cur = { kind: kind || 'o', text: '' }; cur.text += t; continue; }
      runs.push(cur); cur = { kind: kind, text: t };
    }
    if (cur) runs.push(cur);
    return runs.map(function (r) { return { latin: r.kind === 'l', text: r.text.trim() }; }).filter(function (r) { return r.text; });
  }

  /* V5.3.3.1 - letter names (array of 26, page script) for English letters and short / broken pieces when no English voice can read them: "TB-1" -> "ಟಿ ಬಿ-1".
     Only pieces of 1-3 letters or capitals up to 6 letters are spelled; longer words stay as they are. */
  function spellShortLatin(text, names) {
    if (!names || names.length !== 26) return text;
    return String(text).replace(/[A-Za-z]+/g, function (w) {
      if (!(w.length <= 3 || (w.length <= 6 && w === w.toUpperCase()))) return w;
      return w.toUpperCase().split('').map(function (c) { return names[c.charCodeAt(0) - 65]; }).join(' ');
    });
  }

  /* V5.0.1 - NATURAL PROSODY (additive, only when the caller passes natural:true - the reader does). A real narrator does not read every sentence on the same
     note with the same speed: a question rises, an exclamation lifts, a sentence end gets a breath, a comma a short one, and the voice moves a little from
     sentence to sentence. `expressive` (1 = gentle, 1.6 = passionate) scales all of it. Returns multipliers for rate / pitch and the extra pause (ms) after the piece. */
  function prosody(text, i, expressive) {
    var e = expressive == null ? 1 : Math.max(0, Math.min(2.5, +expressive || 0)), t = String(text || '').replace(/["')\]\s]+$/, ''), last = t.charAt(t.length - 1);
    /* V5.3.3.3 (owner: "more human pitched"): every sentence used to swing 1.5 % up / down by turns (a sing-song a real narrator never makes) - an ordinary
       sentence now keeps the voice's OWN natural pitch with only a 0.4 % breath of movement; questions and exclamations still rise. Old line:
    var rate = 1, pitch = 1 + (i % 2 ? -0.015 : 0.015) * e, pause = 0; */
    var rate = 1, pitch = 1 + (i % 2 ? -0.004 : 0.004) * e, pause = 0;
    if (last === '?' || last === '\u061F') { pitch += 0.04 * e; rate -= 0.02 * e; pause = 260; }
    else if (last === '!') { pitch += 0.05 * e; rate += 0.02 * e; pause = 240; }
    else if (/[.\u0964\u0965\u06D4\u2026]/.test(last)) { pause = 200; }
    else if (/[,;:\u060C]/.test(last)) { pause = 90; }
    if (t.length > 160) rate -= 0.02 * e;                       // a long sentence is read a touch slower
    return { rate: Math.max(0.85, Math.min(1.15, rate)), pitch: Math.max(0.85, Math.min(1.15, pitch)), pause: Math.round(pause * Math.min(e, 1.8)) };
  }

  function splitLong(s, max) {
    var parts = [], rest = s, cut;
    while (rest.length > max) {
      var lim = max - 1;                                          // index of the last character that still fits
      cut = Math.max(rest.lastIndexOf(',', lim), rest.lastIndexOf(';', lim), rest.lastIndexOf('\u060C', lim));
      if (cut < max * 0.4) cut = rest.lastIndexOf(' ', lim);
      if (cut < max * 0.3) cut = lim;                          // scripts without spaces: hard cut
      parts.push(rest.slice(0, cut + 1));
      rest = rest.slice(cut + 1);
    }
    if (rest.trim()) parts.push(rest);
    return parts;
  }

  /* ---------------------------------------------------------------- voice selection */
  /* opts: { locales: ['kn-IN'], names: ['Sapna','Gagan'], preferNatural: true } -> ranked candidates (best first) */
  function rankVoices(voices, opts) {
    opts = opts || {};
    var locales = (opts.locales || []).map(normLang);
    var names = (opts.names || []).map(function (n) { return String(n).toLowerCase(); });
    var prim = locales.length ? primary(locales[0]) : '';
    var indianOnly = opts.indianOnly !== false;                  // house rule: South Indian / Indian accents ONLY (never en-US, ur-PK, ta-LK, es-ES ...)
    var ranked = [];
    (voices || []).forEach(function (v) {
      var l = normLang(v.lang), score = 100, li = locales.indexOf(l), why = [];
      if (indianOnly && !/-in$/.test(l)) return;
      if (li >= 0) { score = li * 2; why.push('locale'); }
      else if (prim && primary(l) === prim) { score = locales.length * 2 + 4; why.push('language'); }
      else return;                                               // never pick a voice of another language
      var lname = String(v.name || '').toLowerCase();
      for (var i = 0; i < names.length; i++) {
        if (names[i] && lname.indexOf(names[i]) >= 0) { score -= 10 - Math.min(i, 5); why.push('name'); break; }
      }
      if (opts.preferNatural !== false && /natural|online/i.test(v.name || '')) { score -= 3; why.push('natural'); }
      /* Changes only for the HD voice upgrade (V5.0.2, Microsoft Edge only): js/hd-voice.js sets PDFVOICE_HD_VOICE=true in Edge. An HD ("Natural") voice of the FIRST-choice country (li === 0) is then
         ranked above an older offline voice of that same country - never another country's voice (Spanish stays Spain, French stays France, Indian languages stay Indian). Off everywhere else. */
      if (root.PDFVOICE_HD_VOICE === true && li === 0 && /natural/i.test(v.name || '')) { score -= 20; why.push('hd'); }
      ranked.push({ voice: v, score: score, why: why });
    });
    ranked.sort(function (a, b) { return a.score - b.score || String(a.voice.name).localeCompare(String(b.voice.name)); });
    return ranked;
  }

  /* opts.allowOtherAccent (V4.4.4 round 2): when the Indian-only rule leaves NO voice at all for the language (e.g. a PC without any Indian English voice),
     a voice of the SAME language from another country is used - flagged with otherAccent - instead of leaving the child with silence. Never another language. */
  function pickVoice(voices, opts) {
    var r = rankVoices(voices, opts), other = false;
    if (!r.length && opts && opts.allowOtherAccent && opts.indianOnly !== false) {
      r = rankVoices(voices, { locales: opts.locales, names: opts.names, preferNatural: opts.preferNatural, indianOnly: false });
      other = r.length > 0;
    }
    if (!r.length) return { voice: null, exact: false, candidates: [], otherAccent: false };
    return { voice: r[0].voice, exact: !other && r[0].why.indexOf('name') >= 0 && r[0].why.indexOf('locale') >= 0, candidates: r.map(function (x) { return x.voice; }), otherAccent: other };
  }

  /* ---------------------------------------------------------------- friendly errors */
  var ERRORS = {
    'not-allowed': 'The browser blocks sound until you click a button on the page. Click Play again.',
    'network': 'Natural voices are online voices and need internet. Check the connection, or pick an offline voice.',
    'synthesis-failed': 'The voice engine failed to produce sound.',
    'synthesis-unavailable': 'The voice engine is not available in this browser.',
    'audio-busy': 'The sound device is busy. Close other apps that are playing audio.',
    'audio-hardware': 'No sound output device was found.',
    'language-unavailable': 'No voice for this language is installed.',
    'voice-unavailable': 'The selected voice is not available.',
    'no-start': 'The voice never started speaking (online voices need internet and a moment to load).',
    'no-voice': 'No voice for this language is installed. Open the app in Microsoft Edge to get the free Natural voices.',
    'unsupported': 'This browser cannot speak. Open the app in Microsoft Edge.'
  };
  function friendlyError(code) { return ERRORS[code] || ('The voice reported: ' + code); }

  /* ---------------------------------------------------------------- the speaker */
  function create(env) {
    env = env || {};
    var synth = env.synth || (typeof window !== 'undefined' ? window.speechSynthesis : null);
    var Utter = env.Utterance || (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
    var setT = env.setTimeout || setTimeout, clearT = env.clearTimeout || clearTimeout;
    var startTimeoutMs = env.startTimeoutMs || 6000, onlineStartMs = env.startTimeoutMs || 15000, cancelGapMs = env.cancelGapMs == null ? 60 : env.cancelGapMs, maxChunk = env.maxChunk || 220;
    var token = 0, active = null, selfCancelAt = 0;
    /* V5.3.3.3 (owner, 4 Dec 2026: "after Check voices / Close the live voice translation froze"): another part of the page (the voice check) called
       speechSynthesis.cancel() while a page was being read. The cancelled sentence reported "canceled", which this speaker took for its OWN stop and so it
       never went on - the reading stood still. A cancel that did not come from this speaker now restarts the SAME sentence a moment later; while the voice
       check is auditioning a sample (window.__wnVoiceHold) the reading waits and then continues by itself. Stop / Pause / a new page are unchanged. */
    function outsideCancel(my, again) {
      if (Date.now() - selfCancelAt < 900) return false;               // our own cancel (English-voice fallback) - not from outside
      if (active && active.watchdog) clearT(active.watchdog);
      var waited = 0;
      (function later() {
        if (my !== token) return;                                       // Stop / a new page meanwhile: nothing to resume
        var held = false; try { held = typeof window !== 'undefined' && !!window.__wnVoiceHold; } catch (e) { held = false; }
        if (held && waited < 120000) { waited += 300; setT(later, 300); return; }
        again();
      })();
      return true;
    }

    function supported() { return !!(synth && Utter); }

    function voices() { return supported() ? (synth.getVoices() || []) : []; }

    /* Resolves with the voice list as soon as Edge has loaded it (or after timeoutMs with whatever there is). */
    function ready(timeoutMs) {
      timeoutMs = timeoutMs == null ? 3000 : timeoutMs;
      return new Promise(function (resolve) {
        if (!supported()) { resolve([]); return; }
        if (voices().length) { resolve(voices()); return; }
        var done = false, poll, limit;
        function finish() { if (done) return; done = true; clearT(poll); clearT(limit); resolve(voices()); }
        function tick() { if (voices().length) finish(); else poll = setT(tick, 150); }
        if (synth.addEventListener) synth.addEventListener('voiceschanged', function h() { if (voices().length) finish(); });
        else synth.onvoiceschanged = function () { if (voices().length) finish(); };
        poll = setT(tick, 150);
        limit = setT(finish, timeoutMs);
      });
    }

    function stop() {
      token++;
      if (active && active.watchdog) clearT(active.watchdog);
      active = null;
      if (supported()) synth.cancel();
    }

    /* opts: { voice, fallbacks:[voice...], lang, rate, pitch, volume, startChunk, onChunk(i,n,text), onEnd(), onError({code,message}) }
       startChunk (V4.4): begin at that piece of the SAME text - used to continue exactly where a cloud voice stopped, or to start
       from the piece the child clicked. Piece numbers stay those of the whole text, so the highlight never jumps. */
    function speak(text, opts) {
      opts = opts || {};
      if (!supported()) { if (opts.onError) opts.onError({ code: 'unsupported', message: friendlyError('unsupported') }); return { cancel: stop }; }
      var chunks = chunkText(text, maxChunk);
      stop();
      var my = token;
      if (!chunks.length) { if (opts.onEnd) setT(function () { if (my === token) opts.onEnd(); }, 0); return { cancel: stop }; }
      var queue = [opts.voice].concat(opts.fallbacks || []).filter(Boolean), vIdx = 0, tried = 0, kicked = false;
      /* V5.3.3.3: Edge's speech engine can be left PAUSED or stuck after an outside cancel (owner: after "Check voices" > Close no language spoke again until
         the page was reloaded). A new reading first wakes a paused engine. */
      try { if (synth.paused && synth.resume) synth.resume(); } catch (e) { /* ignore */ }

      function failed(code) {
        if (my !== token) return;
        if (active && active.watchdog) clearT(active.watchdog);
        /* V5.3.3.3: a voice that never started gets ONE engine kick first (cancel + resume + the same sentence again) - a stuck Edge queue needs exactly
           this; only if it still does not start is the next voice tried (as before) */
        if (code === 'no-start' && !kicked) {
          kicked = true; selfCancelAt = Date.now();
          try { synth.cancel(); if (synth.resume) synth.resume(); } catch (e) { /* ignore */ }
          var at = active ? active.i : 0;
          setT(function () { if (my === token) run(at, true); }, cancelGapMs + 120);
          return;
        }
        if (vIdx + 1 < queue.length && tried < 3) {
          var from = queue[vIdx]; vIdx++; tried++;
          if (opts.onFallback) { try { opts.onFallback({ from: from, to: queue[vIdx], code: code }); } catch (e) { /* the page's business */ } }   // V4.4.4.1: never switch voice silently
          run(active ? active.i : 0, true); return;
        }
        stop();
        if (opts.onError) opts.onError({ code: code, message: friendlyError(code) });
      }

      function run(i, isRetry) {
        if (my !== token) return;
        if (i >= chunks.length) { if (opts.onEnd) opts.onEnd(); return; }
        var say = speakable(chunks[i]);
        if (!say) { run(i + 1, false); return; }                      // symbols only: nothing to say, go on (the highlight simply moves past it)
        /* V5.3.3.1: English words go to the chosen English voice (opts.englishVoice) - inside an Indian-language piece always, a whole English piece only when
           opts.englishAll (the Philippine voice reads English documents too). Same voice as the page = nothing changes. */
        var ev = opts.englishVoice && opts.englishVoice !== queue[vIdx] ? opts.englishVoice : null;
        if (ev) {
          var runs = scriptRuns(say), hasLatin = false, hasOther = false;
          /* V5.3.3.2 (owner: "the voices became very slow"): every voice switch costs a start-up pause, so a SHORT English piece ("TB", "ED", "NCERT")
             inside an Indian-language piece is spelled by the page voice in its own script instead of switching voices; neighbouring runs are joined again.
             Only pieces made of letters / abbreviations (1-3 letters, or capitals up to 6) - a real word ("Good") keeps the English voice. */
          if (opts.letterNames && !opts.englishAll) {
            var merged = [];
            for (var q = 0; q < runs.length; q++) {
              var rq = runs[q];
              if (rq.latin) { var sp = spellShortLatin(rq.text, opts.letterNames); if (!/[A-Za-z]/.test(sp)) rq = { latin: false, text: sp }; }   // only letters / abbreviations - real words keep the English voice
              var prev = merged[merged.length - 1];
              if (prev && prev.latin === rq.latin) prev.text += ' ' + rq.text; else merged.push({ latin: rq.latin, text: rq.text });
            }
            runs = merged;
            if (runs.length === 1 && !runs[0].latin) say = runs[0].text;
          }
          for (var r = 0; r < runs.length; r++) { if (runs[r].latin) hasLatin = true; else hasOther = true; }
          if (hasLatin && (hasOther || opts.englishAll)) { runMixed(i, runs, ev); return; }
        } else if (opts.letterNames && !opts.englishAll) { say = spellShortLatin(say, opts.letterNames); }   // V5.3.3.1: no English voice on this PC - letters in the page's own accent
        var u = new Utter(say);
        var v = queue[vIdx];
        if (v) { u.voice = v; u.lang = v.lang; } else if (opts.lang) { u.lang = opts.lang; }
        u.rate = opts.rate || 1; u.pitch = opts.pitch || 1; u.volume = opts.volume == null ? 1 : opts.volume;
        var pr = opts.natural ? prosody(say, i, opts.expressive) : null;                 // V5.0.1: natural narration (see prosody)
        if (pr) { u.rate = Math.max(0.1, Math.min(10, u.rate * pr.rate)); u.pitch = Math.max(0, Math.min(2, u.pitch * pr.pitch)); }
        var started = false;
        active = { i: i, u: u, watchdog: null };
        /* V4.4.4.1: an online Natural voice (Sapna, Neerja ...) needs a moment for its first connection - 6 s made it lose to the next voice (the male one) before it could start */
        active.watchdog = setT(function () { if (!started) failed('no-start'); }, v && /natural|online/i.test(v.name || '') ? onlineStartMs : startTimeoutMs);
        u.onstart = function () { if (my !== token) return; started = true; clearT(active.watchdog); if (opts.onChunk) opts.onChunk(i, chunks.length, chunks[i]); };
        u.onend = function () {
          if (my !== token) return; clearT(active.watchdog);
          var gap = opts.gapMs | 0;                                    // V4.4.4.4.2: a calm pause between sentences (the bedtime styles); 0 = straight on, as before
          if (pr) gap += pr.pause;                                     // V5.0.1: a breath after a sentence, a shorter one after a comma
          if (gap > 0) setT(function () { if (my === token) run(i + 1, false); }, gap); else run(i + 1, false);
        };
        u.onerror = function (e) {
          if (my !== token) return;
          var code = e && e.error ? e.error : 'synthesis-failed';
          if (code === 'canceled' || code === 'interrupted') {           // our own stop() - not an error (stop() changes the token, so we never get here for it)
            outsideCancel(my, function () { setT(function () { if (my === token) run(i, false); }, cancelGapMs + 120); });   // V5.3.3.3: someone else cancelled - the same sentence again
            return;
          }
          failed(code);
        };
        synth.speak(u);
      }

      /* V5.3.3.1: one piece spoken as several runs (page voice / English voice) - the piece starts with its first run (highlight) and ends after its last run.
         If the English voice cannot start (an online voice without internet), opts.englishFallback takes over (never a foreign voice), else the page voice reads the run. */
      function runMixed(i, runs, ev) {
        var k = 0, startedPiece = false, pr = opts.natural ? prosody(chunks[i], i, opts.expressive) : null;
        active = { i: i, u: null, watchdog: null };
        function next() {
          if (my !== token) return;
          if (k >= runs.length) {
            var gap = (opts.gapMs | 0) + (pr ? pr.pause : 0);
            if (gap > 0) setT(function () { if (my === token) run(i + 1, false); }, gap); else run(i + 1, false);
            return;
          }
          var piece = runs[k], latin = piece.latin && !!ev, voice = latin ? ev : queue[vIdx];
          var txt = speakable(piece.latin && !ev ? spellShortLatin(piece.text, opts.letterNames) : piece.text); k++;
          if (!txt) { next(); return; }
          var u = new Utter(txt), started = false;
          if (voice) { u.voice = voice; u.lang = voice.lang; } else if (opts.lang) { u.lang = opts.lang; }
          u.rate = latin && opts.englishRate ? opts.englishRate : (opts.rate || 1);
          u.pitch = latin && opts.englishPitch ? opts.englishPitch : (opts.pitch || 1);
          u.volume = opts.volume == null ? 1 : opts.volume;
          if (pr) { u.rate = Math.max(0.1, Math.min(10, u.rate * pr.rate)); u.pitch = Math.max(0, Math.min(2, u.pitch * pr.pitch)); }
          active.u = u;
          active.watchdog = setT(function () {
            if (started || my !== token) return;
            if (latin) { ev = opts.englishFallback && opts.englishFallback !== ev ? opts.englishFallback : null; k--; selfCancelAt = Date.now(); try { synth.cancel(); } catch (e) { /* ignore */ } setT(next, cancelGapMs); return; }
            failed('no-start');
          }, voice && /natural|online/i.test(voice.name || '') ? onlineStartMs : startTimeoutMs);
          u.onstart = function () { if (my !== token) return; started = true; clearT(active.watchdog); if (!startedPiece) { startedPiece = true; if (opts.onChunk) opts.onChunk(i, chunks.length, chunks[i]); } };
          u.onend = function () { if (my !== token) return; clearT(active.watchdog); next(); };
          u.onerror = function (e) {
            if (my !== token) return;
            var code = e && e.error ? e.error : 'synthesis-failed';
            if (code === 'canceled' || code === 'interrupted') {         // V5.3.3.3: a cancel from outside - this run of the piece again
              outsideCancel(my, function () { k--; setT(function () { if (my === token) next(); }, cancelGapMs + 120); });
              return;
            }
            clearT(active.watchdog);
            if (latin) { ev = opts.englishFallback && opts.englishFallback !== ev ? opts.englishFallback : null; k--; next(); return; }   // the English voice failed: next best, never silence
            failed(code);
          };
          synth.speak(u);
        }
        next();
      }

      var first = Math.max(0, Math.min(chunks.length, (opts.startChunk | 0)));
      var startFn = function () { if (my === token) run(first, false); };
      if (cancelGapMs > 0) setT(startFn, cancelGapMs); else startFn();   // Edge drops an utterance spoken right after cancel()
      return { cancel: stop };
    }

    function describe(locales) {
      var all = voices(), want = (locales || []).map(normLang), prim = want.length ? primary(want[0]) : '';
      var same = all.filter(function (v) { return prim && primary(v.lang) === prim; });
      return {
        supported: supported(), total: all.length,
        natural: all.filter(function (v) { return /natural/i.test(v.name); }).length,
        sameLanguage: same.map(function (v) { return v.name + ' (' + v.lang + ')'; })
      };
    }

    /* V4.4.4.1: Edge loads its online Natural voices in several steps - the callback runs each time the list grows (ready() only waits for the first batch). */
    function onVoicesChanged(fn) {
      if (!supported() || typeof fn !== 'function') return;
      if (synth.addEventListener) synth.addEventListener('voiceschanged', function () { fn(voices()); });
      else { var prev = synth.onvoiceschanged; synth.onvoiceschanged = function () { if (prev) prev(); fn(voices()); }; }
    }

    return { supported: supported, voices: voices, ready: ready, speak: speak, stop: stop, describe: describe, onVoicesChanged: onVoicesChanged,
             pause: function () { if (supported()) synth.pause(); }, resume: function () { if (supported()) synth.resume(); } };
  }

  var api = { scriptRuns: scriptRuns, spellShortLatin: spellShortLatin, speakable: speakable, chunkText: chunkText, prosody: prosody, rankVoices: rankVoices, pickVoice: pickVoice, friendlyError: friendlyError, create: create, normLang: normLang };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.EdgeSpeech = api;
})(typeof window !== 'undefined' ? window : this);
