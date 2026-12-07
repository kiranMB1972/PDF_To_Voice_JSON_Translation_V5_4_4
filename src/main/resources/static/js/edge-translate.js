/* Translation with Microsoft Edge's OWN free, on-device Translator API (no web service, no key, no quota, works offline once the
   language model is downloaded). Nothing is sent to Google, Bing or any other server.
   Documentation: learn.microsoft.com/microsoft-edge/web-platform/translator-api
   The API is an experimental developer preview: Edge Canary / Dev, version 143 or later, flag edge://flags/#edge-translation-api = Enabled.
   Language models are downloaded the first time a language pair is used (needs a button click) and are shared by all sites. */
(function (root) {
  'use strict';
  var CHUNK = 900;
  var NAMES = { kn: 'Kannada', ta: 'Tamil', te: 'Telugu', ml: 'Malayalam', ur: 'Urdu', hi: 'Hindi', mr: 'Marathi', es: 'Spanish', fr: 'French', en: 'English', ar: 'Arabic', fa: 'Persian', sa: 'Sanskrit', kok: 'Konkani', tcy: 'Tulu' };
  var TARGETS = ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr'];
  var sessions = {};      // 'en>kn' -> Promise of a Translator (a creation in progress is shared, so one model is never created twice)
  var MAX_SESSIONS = 4;   // least-recently-used sessions beyond this are destroyed (a pair through English needs two); models stay on disk, only memory is released
  var busy = {};          // 'en>kn' -> number of translate() calls using that session right now (never evicted while busy)
  var queues = {};        // 'en>kn' -> Promise chain: only ONE translate() runs at a time per language pair
  var memo = {}, memoKeys = [], MEMO_MAX = 800;   // V4.4.4.3 update: pieces already translated in this page session ('en>kn|text' -> translation). A page that was paused for the page
                                                  // being read continues where it stopped, and a repeated paragraph (headers, footers) costs nothing.
  function remember(k, t) { if (memo[k] === undefined) { memoKeys.push(k); if (memoKeys.length > MEMO_MAX) delete memo[memoKeys.shift()]; } memo[k] = t; }
  var PIECE_MS = 45000;   // V4.4.4.4.1: one piece that gets NO answer for this long is given up, the session is replaced and the queue moves on (a hung piece used to block that language for ever)
  var FIRST_CHUNK = 380;  // V4.4.4.4.1: the first piece of a page is small, so the first half of the page is on screen within seconds; the rest follows in the background
  var creating = {};      // V4.4.4.4.1: 'en>fa' -> true while Edge is still building / downloading that model (never evicted then)
  var STALL_MS = 60000;   // V4.4.4: a model download that sends NO progress for this long is given up (the page used to wait for ever at "0%")
  /* V5.0.3 SPEED FIX - the "Load time 7:59" loop. After a model is downloaded (or when it is already on disk) Edge LOADS it into memory and sends NO progress events
     while it does. On a slow / 8 GB PC that takes longer than 60 s, the stall guard gave up, ABORTED the load and the next try started the load from zero again - for ever.
     Now: the 60 s no-progress guard watches only a real DOWNLOAD; loading gets LOAD_MS, and a load still running is never aborted - the next try simply joins it. */
  var LOAD_MS = 240000;
  var pendingCreate = {}; // V5.0.3: 'en>kn' -> the T.create() promise still running (re-used by the next try instead of a new load)
  /* V5.2.2 - LANGUAGE SWITCH FIX: 'en>ta' -> true once that model has been LOADED into memory in this window. A model that is not warm takes minutes to load on a slow /
     8 GB PC; the quick lane (js/v52-quick.js) then asks the online translator AT ONCE instead of waiting 3 s for Edge first. Read only - changes nothing in Edge's flow. */
  var warm = {};
  function isWarm(src, tgt) {
    if (src === tgt) return true;
    if (warm[src + '>' + tgt]) return true;
    return src !== 'en' && tgt !== 'en' && !!warm[src + '>en'] && !!warm['en>' + tgt];         // a pair through English needs both halves
  }
  var fresh = {};         // V5.0.3: 'en>kn' -> true until the first piece of a newly loaded model has come back (that first piece gets 3x PIECE_MS)

  function api() {
    var T = root.Translator;
    return T && typeof T.create === 'function' && typeof T.availability === 'function' ? T : null;
  }
  function supported() { return !!api(); }
  function name(code) { return NAMES[code] || code; }
  function fail(code, message, hint) { var e = new Error(message); e.code = code; e.hint = hint; return e; }

  var HOW_TO_ENABLE = 'Use Microsoft Edge Dev or Canary (version 143 or later). Open edge://flags/#edge-translation-api in the address bar, set "Experimental translation API" to Enabled, press Restart. The first translation of each language downloads a small model.';

  function missing() {
    return fail('EDGE_TRANSLATOR_MISSING', 'This Microsoft Edge does not offer the built-in Translator API', HOW_TO_ENABLE);
  }

  /** 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'missing' */
  function availability(src, tgt) {
    var T = api();
    if (!T) return Promise.resolve('missing');
    return Promise.resolve().then(function () { return T.availability({ sourceLanguage: src, targetLanguage: tgt }); }).catch(function () { return 'unavailable'; });
  }

  /* A guidance error made by this file has a STRING code (EDGE_...). Browser errors (DOMException) carry a NUMBER code - those are not ours. */
  function isKnown(e) { return !!e && typeof e.code === 'string'; }

  /* one session per language pair (the model stays loaded); the promise is cached so two pages asking at once share one create() */
  function session(src, tgt, onProgress, signal) {
    var key = src + '>' + tgt;
    if (sessions[key]) return waitOrAbort(sessions[key], signal);
    var T = api();
    if (!T) return Promise.reject(missing());
    /* V5.0.3: a model that is NOT on this PC yet ('downloadable' / 'downloading') may only be fetched by Edge right after a person's tap.
       Calling create() without one made Edge refuse ("needs a button click") and the error card flashed again and again. When js/v503-prefetch.js
       is on the page, we wait quietly for the download it starts on the first tap (all 11 languages), then go on as 'available'. */
    var p = availability(src, tgt).then(function (av) {
      var pf = root.V503Prefetch;
      if ((av === 'downloadable' || av === 'downloading') && pf && typeof pf.wait === 'function') return pf.wait(src, tgt, onProgress);
      return av;
    }).then(function (av) {
      if (av === 'unavailable') {
        throw fail('EDGE_PAIR_UNAVAILABLE', 'Edge has no on-device model for ' + name(src) + ' to ' + name(tgt),
          'Update Edge Dev/Canary to the newest version, or choose another language. (Orate / Teach modes can use Ollama.)');
      }
      var last = Date.now(), timer = null, giveUp = null, started = Date.now();
      var dl = av === 'downloadable' || av === 'downloading';               // V5.0.3: only a real download is watched for "no progress"
      var guard = new Promise(function (resolve, reject) { giveUp = reject; });
      timer = setInterval(function () {
        if (!dl) {                                                        // V5.0.3: loading into memory - no progress events exist, only an overall ceiling
          if (Date.now() - started < LOAD_MS) return;
          clearInterval(timer);
          giveUp(fail('EDGE_MODEL_STALLED', 'Edge is still loading the ' + name(tgt) + ' model after ' + Math.round(LOAD_MS / 60000) + ' minutes',
            'Close other programs (the PC is short of memory), or press the language chip to try again.'));
          return;
        }
        if (Date.now() - last < STALL_MS) return;
        clearInterval(timer);
        giveUp(fail('EDGE_MODEL_STALLED', 'Edge sent nothing for the ' + name(tgt) + ' model for ' + Math.round(STALL_MS / 1000) + ' seconds',
          'Press \"Get all ready\" (or the language chip) to try again, or choose another Mode: Translate - Azure Translator, Translate - Sarvam or Ollama.'));
      }, Math.max(20, Math.min(2000, Math.floor(STALL_MS / 4))));
      /* V4.4.4.4.1 - ROOT CAUSE of the Persian hang: the session was created with the signal of the FIRST page that asked for it. Edge DESTROYS a translator when the signal
         given to create() is aborted - so the moment the child clicked another language, the shared Persian session was destroyed, and every later Persian piece waited
         on a dead translator for ever. The session now has its OWN signal (never aborted by a page); a page that is cancelled just stops waiting (see waitOrAbort). */
      var own = typeof AbortController !== 'undefined' ? new AbortController() : null;
      creating[key] = true;
      if (pendingCreate[key]) {                                           // V5.0.3: a load of this model is still running - join it, never start it again from zero
        dl = false; started = Date.now();                                 // joining a running load: no progress events will come
        return Promise.race([pendingCreate[key], guard]).then(function (sess) { clearInterval(timer); delete creating[key]; fresh[key] = true; return sess; }, function (e) { clearInterval(timer); delete creating[key]; throw e; });
      }
      var made = T.create({
        sourceLanguage: src, targetLanguage: tgt, signal: own ? own.signal : undefined,
        monitor: function (m) {
          if (m && m.addEventListener) {
            m.addEventListener('downloadprogress', function (e) { last = Date.now(); if (e && (e.total ? e.loaded >= e.total : e.loaded >= 1)) { dl = false; started = Date.now(); }   // V5.0.3: download done - now it loads (no events)
              if (onProgress && e && e.total) onProgress(Math.round(100 * e.loaded / e.total)); else if (onProgress && e && e.loaded <= 1) onProgress(Math.round(100 * e.loaded)); });
          }
        }
      });
      pendingCreate[key] = made;                                          // V5.0.3
      made.then(function () { if (pendingCreate[key] === made) delete pendingCreate[key]; }, function () { if (pendingCreate[key] === made) delete pendingCreate[key]; });
      return Promise.race([made, guard]).then(function (sess) { clearInterval(timer); delete creating[key]; fresh[key] = true; return sess; }, function (e) {
        clearInterval(timer); delete creating[key];
        if (!(e && e.code === 'EDGE_MODEL_STALLED' && !dl)) {             // V5.0.3: a model still LOADING is not aborted - the next try joins it;
          if (pendingCreate[key] === made) delete pendingCreate[key];        // a dead DOWNLOAD (or any other failure) is dropped - the next try starts fresh
          try { if (own) own.abort(); } catch (x) { /* ignore */ } }
        throw e; });
    }).catch(function (e) {
      if (isKnown(e) || isAbort(e)) throw e;
      if (e && e.name === 'NotAllowedError') {
        throw fail('EDGE_MODEL_DOWNLOAD', 'Edge needs a button click before it may download the ' + name(tgt) + ' model',
          'Click this language\'s chip (or "Get all ready") once - it downloads the model - then press Play again.'   /* V5.3 (Test translation retired) - was: Press "Test translation" once for this language (it downloads the model), then press Play again. */);
      }
      throw fail('TRANSLATION_FAILED', (e && e.message) || 'The Edge translator failed', 'Press Play again; the Messages window shows what Edge reports.'   /* V5.3 - was: Press "Test translation" to see what Edge reports. */);
    });
    sessions[key] = p;
    p.then(function () { if (sessions[key] === p) warm[key] = true; }, function () { /* see below */ });   // V5.2.2: the model is IN MEMORY now (see isWarm)
    p.catch(function () { delete creating[key]; if (sessions[key] === p) delete sessions[key]; });     // a failed creation is never kept
    return waitOrAbort(p, signal);
  }

  /* V4.4.4.4.1: the caller stops waiting the moment its own signal is aborted - the shared promise (session, queue) is NOT cancelled for the others. */
  function waitOrAbort(p, signal) {
    if (!signal) return p;
    if (signal.aborted) return Promise.reject(abortError());
    return new Promise(function (resolve, reject) {
      function onAbort() { reject(abortError()); }
      signal.addEventListener('abort', onAbort);
      p.then(function (v) { signal.removeEventListener('abort', onAbort); resolve(v); }, function (e) { signal.removeEventListener('abort', onAbort); reject(e); });
    });
  }
  /* V4.4.4.4.1: a promise that rejects with EDGE_SLOW when there is no answer within ms */
  function watchdog(p, ms, onTimeout) {
    var t = null;
    var limit = new Promise(function (resolve, reject) { t = setTimeout(function () { try { if (onTimeout) onTimeout(); } catch (e) { /* ignore */ } reject(fail('EDGE_SLOW', 'Edge gave no answer for ' + Math.round(ms / 1000) + ' seconds', 'The translator was restarted - the page is tried again automatically.')); }, ms); });
    return Promise.race([p, limit]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }

  /* Throws a (possibly broken) session away so the next call builds a fresh one. */
  function forget(key) {
    var p = sessions[key];
    delete sessions[key]; delete warm[key];                           // V5.2.2
    if (p) p.then(function (s) { try { if (s && typeof s.destroy === 'function') s.destroy(); } catch (e) { /* ignore */ } }, function () { /* ignore */ });
  }

  function abortError() { var e = new Error('The translation was cancelled'); e.name = 'AbortError'; return e; }
  function isAbort(e) { return !!e && e.name === 'AbortError'; }

  /* Marks a session as just used and destroys the oldest idle ones beyond MAX_SESSIONS. */
  function touch(key) {
    var p = sessions[key];
    if (!p) return;
    delete sessions[key]; sessions[key] = p;                          // object keys keep insertion order: the last key is the most recently used
    var keys = Object.keys(sessions);
    for (var i = 0; keys.length > MAX_SESSIONS && i < keys.length; i++) {
      if (keys[i] !== key && !busy[keys[i]] && !creating[keys[i]]) { forget(keys[i]); keys.splice(i--, 1); }      // V4.4.4.4.1: + never a model that is still downloading
    }
  }

  function inQueue(key, job) {
    var prev = queues[key] || Promise.resolve();
    var next = prev.then(job, job);
    queues[key] = next.catch(function () { /* the chain must never stay rejected */ });
    return next;
  }

  /* One piece of text through one language pair. A session that has gone bad (Edge can drop it when many requests arrive at once)
     is replaced and the piece is tried once more - so one bad moment can never leave a language broken until the page is reloaded. */
  function piece(src, tgt, text, onProgress, attempt, signal) {
    var key = src + '>' + tgt;
    if (signal && signal.aborted) return Promise.reject(abortError());
    return session(src, tgt, onProgress, signal).then(function (s) {
      touch(key);
      busy[key] = (busy[key] || 0) + 1;
      /* V4.4.4.4.1: (1) a page that is cancelled while it WAITS in the queue leaves at once (it used to wait for the piece in front of it);
                     (2) a piece with no answer within PIECE_MS is given up: the queue of that language is cleared and the session replaced, so the next page never waits behind it. */
      var queued = inQueue(key, function () {
        if (signal && signal.aborted) throw abortError();
        var firstOne = !!fresh[key];                                       // V5.0.3: the first piece of a just-loaded model gets 3x the time (a slow PC warms the model up on it)
        return watchdog(Promise.resolve(s.translate(text, signal ? { signal: signal } : undefined)), firstOne ? PIECE_MS * 3 : PIECE_MS, function () { delete queues[key]; delete fresh[key]; if (sessions[key]) forget(key); })
          .then(function (t) { delete fresh[key]; return t; });
      });
      return waitOrAbort(queued, signal).then(function (t) { busy[key]--; return t; }, function (e) { busy[key]--; throw e; });
    }).catch(function (e) {
      if (e && e.code === 'EDGE_SLOW' && !(signal && signal.aborted)) { if (attempt >= 1) throw e; return piece(src, tgt, text, onProgress, attempt + 1, signal); }      // V4.4.4.4.1: one more try on a fresh session
      if (isKnown(e) || isAbort(e) || (signal && signal.aborted)) throw (isAbort(e) ? e : (signal && signal.aborted ? abortError() : e));   // guidance errors are final; a cancel is never a failure
      if (attempt >= 1) throw fail('TRANSLATION_FAILED', (e && e.message) || 'The Edge translator failed', 'Press Play again; if it repeats, click the language\'s chip once (it reloads the model).'   /* V5.3 - was: ... if it repeats press "Test translation". */);
      forget(key);
      return piece(src, tgt, text, onProgress, attempt + 1, signal);
    });
  }

  /** Groups lines into chunks of at most `max` characters; a very long line is cut at sentence ends.
      V4.4.4.5: `firstMax` (optional, smaller than max) limits only the FIRST chunk - the page being read shows its first lines sooner. */
  function split(text, max, firstMax) {
    var lines = String(text).split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean), out = [], cur = '';
    var top = max;
    var small = firstMax > 0 && firstMax < top;
    function capCur() { return small && !out.length ? firstMax : top; }              // the chunk being filled is the first one
    function cap() { return small && !out.length && !cur ? firstMax : top; }         // a new piece: small only while nothing has been collected yet
    function push(piece) {
      if (cur && cur.length + 1 + piece.length > capCur()) { out.push(cur); cur = ''; }
      cur = cur ? cur + '\n' + piece : piece;
    }
    lines.forEach(function (l) {
      max = cap();
      if (l.length <= max) { push(l); return; }
      var sentences = l.replace(/([.!?\u0964\u06D4\u061F])\s+/g, '$1\u0001').split('\u0001'), acc = '';      // V4.4.4 compat: no look-behind regex (a SyntaxError in old Edge / Safari < 16.4 that killed the whole page)
      sentences.forEach(function (s) {
        while (s.length > max) { var cut = s.lastIndexOf(' ', max); if (cut < max / 3) cut = max; if (acc) { push(acc); acc = ''; } push(s.slice(0, cut)); s = s.slice(cut).trim(); }
        max = cap();
        if (acc && acc.length + 1 + s.length > max) { push(acc); acc = ''; }
        acc = acc ? acc + ' ' + s : s;
      });
      if (acc) push(acc);
    });
    if (cur) out.push(cur);
    return out.length ? out : [String(text).trim()];
  }

  /* V4.4.4.4.1: runs of 4+ dots / middle dots (table-of-contents leaders) become " ... " - nothing is lost, the translator gets far less to chew on */
  /* V5.0.1 - NATURAL TRANSLATION (additive). A PDF breaks every sentence at the end of each printed line; the translator got each line as a separate sentence, so the
     translation (and then the voice) sounded chopped and mechanical. A line that does not end a sentence is joined with the next line (and "transla-" + "tion" is joined back),
     so the translator sees whole sentences. Headings (short lines) and lines that end with . ! ? : ; danda etc. keep their line break. Switch off: window.PDFVOICE_NATURAL_JOIN = false */
  var SENT_END = /[.!?:;\u0964\u0965\u06D4\u061F"'\u201D\u2019)\]]$/;
  function naturalJoin(text) {
    if (typeof root !== 'undefined' && root && root.PDFVOICE_NATURAL_JOIN === false) return String(text == null ? '' : text);
    var lines = String(text == null ? '' : text).split('\n'), out = [], i;
    for (i = 0; i < lines.length; i++) {
      var l = lines[i].replace(/\s+$/, ''), prev = out.length ? out[out.length - 1] : null, pt = prev == null ? '' : prev.trim();
      if (prev != null && pt && l.trim() && pt.length >= 25 && !SENT_END.test(pt)) {
        if (/[A-Za-z]-$/.test(pt) && /^\s*[a-z]/.test(l)) out[out.length - 1] = pt.slice(0, -1) + l.trim();
        else out[out.length - 1] = pt + ' ' + l.trim();
        continue;
      }
      out.push(l);
    }
    return out.join('\n');
  }
  function tidy(text) { return String(text == null ? '' : text).replace(/(?:[ \t]*[.\u00B7\u2026][ \t]*){4,}/g, ' ... '); }
  /* V4.4.4.4.1: the first piece is cut to FIRST_CHUNK characters, so the first half of a page is translated and shown in a few seconds */
  function firstSmall(chunks) {
    if (!chunks.length || chunks[0].length <= FIRST_CHUNK * 1.4) return chunks;
    var head = split(chunks[0], FIRST_CHUNK), out = head.concat(chunks.slice(1)), glue = {};
    for (var g = 0; g < head.length - 1; g++) if (chunks[0].indexOf(head[g] + '\n') < 0) glue[g] = true;    // a line cut in two is joined back with a space (the layout of the page stays the same)
    out.glue = glue;
    return out;
  }
  function joinOut(out, glue) { var r = ''; for (var i = 0; i < out.length; i++) r += (i ? (glue && glue[i - 1] ? ' ' : '\n') : '') + out[i]; return r; }

  function run(src, tgt, chunks, opts) {
    var out = [];
    return chunks.reduce(function (p, c, i) {
      var mk = src + '>' + tgt + '|' + c;
      return p.then(function () { return memo[mk] !== undefined ? memo[mk] : piece(src, tgt, c, opts.onProgress, 0, opts.signal).then(function (t) { if (t && String(t).trim()) remember(mk, t); return t; }); })
        .then(function (t) { out.push(t); if (opts.onChunk) opts.onChunk(i + 1, chunks.length, joinOut(out, chunks.glue)); });
    }, Promise.resolve()).then(function () { return joinOut(out, chunks.glue); });
  }

  /** Translates text from src to tgt (language codes such as "en", "kn"). Resolves to the translated text. */
  function translate(text, src, tgt, opts) {
    opts = opts || {};
    src = src || 'en';
    if (src === tgt) return Promise.resolve(text);
    if (!supported()) return Promise.reject(missing());
    text = tidy(text);                                                   // V4.4.4.4.1: dot leaders (table-of-contents pages) made translation slow
    text = naturalJoin(text);                                            // V5.0.1: whole sentences for the translator (natural, not line-by-line)
    var chunks = firstSmall(split(text, CHUNK, opts.firstChunk > 0 ? opts.firstChunk : 0));     // V4.4.4.5: a short first piece for the page being read
    return availability(src, tgt).then(function (av) {
      if (av === 'unavailable' && src !== 'en' && tgt !== 'en') {                       // no direct model: go through English
        return Promise.all([availability(src, 'en'), availability('en', tgt)]).then(function (r) {
          if (r[0] === 'unavailable' || r[1] === 'unavailable') throw fail('EDGE_PAIR_UNAVAILABLE', 'Edge has no on-device model for ' + name(src) + ' to ' + name(tgt), 'Choose English as the PDF language or another target.');
          var leg1 = { onProgress: opts.onProgress, signal: opts.signal };                // the English in-between text is never shown as "translated so far"
          return run(src, 'en', chunks, leg1).then(function (mid) { return run('en', tgt, split(mid, CHUNK), opts); });
        });
      }
      return run(src, tgt, chunks, opts);
    }).then(function (t) {
      if (!t || !String(t).trim()) throw fail('TRANSLATION_FAILED', 'Edge returned an empty translation', 'Try the page again.');
      return t;
    });
  }

  /** Status of English -> every target language: [{code, name, availability}] */
  function checkAll() {
    return Promise.all(TARGETS.map(function (c) { return availability('en', c).then(function (a) { return { code: c, name: name(c), availability: a }; }); }));
  }

  /** Downloads / loads the model for a pair (call from a button click). */
  function prepare(src, tgt, onProgress) {
    if (!supported()) return Promise.reject(missing());
    return session(src, tgt, onProgress);
  }

  var apiOut = { supported: supported, availability: availability, translate: translate, checkAll: checkAll, prepare: prepare, split: split, name: name, HOW_TO_ENABLE: HOW_TO_ENABLE, TARGETS: TARGETS, _stall: function (ms) { STALL_MS = ms; }, _reset: function () { warm = {}; sessions = {}; queues = {}; busy = {}; memo = {}; memoKeys = []; creating = {}; pendingCreate = {}; fresh = {}; }, _pieceMs: function (ms) { PIECE_MS = ms; }, tidy: tidy, naturalJoin: naturalJoin, _setMaxSessions: function (n) { MAX_SESSIONS = n; }, _sessionKeys: function () { return Object.keys(sessions); }, isWarm: isWarm };   // V5.2.2: + isWarm
  if (typeof module !== 'undefined' && module.exports) module.exports = apiOut; else root.EdgeTranslate = apiOut;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
