/* VoiceDoctor (V4.4.4 round 2) - "Check voices": an audition of the voices of this browser, and the way to fix what does not work.
 *
 * What a web page CAN do: list the voices the browser offers, make each language speak a short sample, notice whether the voice STARTED, ENDED or FAILED,
 * show exactly what is missing, reload the voice list, and open the right Windows / Edge screens (Speech settings, Edge update, download of the new Edge).
 * What NO web page (or Java program) may do: install a Windows voice pack, a sound driver or a browser update by itself - Windows and the browser ask the
 * person for that. So the doctor shows the shortest, correct steps and one-click links. A page cannot hear the loudspeaker either: "started + ended" is the
 * proof the voice engine ran; the person confirms by ear ("Did you hear it?").
 * Plain ES5, no dependencies on the rest of the page except an optional speaker (EdgeSpeech) passed in. */
(function (root) {
  'use strict';
  var SAMPLES = {
    kn: ['kn-IN', 'ನಮಸ್ಕಾರ, ನೀವು ಹೇಗಿದ್ದೀರಿ?'],
    ta: ['ta-IN', 'வணக்கம், நீங்கள் எப்படி இருக்கிறீர்கள்?'],
    te: ['te-IN', 'నమస్కారం, మీరు ఎలా ఉన్నారు?'],
    ml: ['ml-IN', 'നമസ്കാരം, സുഖമാണോ?'],
    ur: ['ur-IN', 'آداب، آپ کیسے ہیں؟'],
    hi: ['hi-IN', 'नमस्ते, आप कैसे हैं?'],
    mr: ['mr-IN', 'नमस्कार, तुम्ही कसे आहात?'],
    en: ['en-IN', 'Hello, this is a voice check.'],
    es: ['es-ES', 'Hola, esta es una prueba de voz.'],
    fr: ['fr-FR', 'Bonjour, ceci est un test de la voix.']
  };
  var ORDER = ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'en', 'es', 'fr'];
  var NAMES = { kn: 'Kannada', ta: 'Tamil', te: 'Telugu', ml: 'Malayalam', ur: 'Urdu', hi: 'Hindi', mr: 'Marathi', en: 'English', es: 'Spanish', fr: 'French' };
  var LINKS = {
    speech: 'ms-settings:speech', language: 'ms-settings:regionlanguage', sound: 'ms-settings:sound', update: 'ms-settings:windowsupdate',
    newEdge: 'https://www.microsoft.com/edge/download', edgeUpdate: 'edge://settings/help', chrome: 'https://www.google.com/chrome/'
  };

  function norm(l) { return String(l || '').replace('_', '-').toLowerCase(); }
  function prim(l) { return norm(l).split('-')[0]; }

  /* The voices that could speak `code` with the wanted accent. exact = the wanted locale; other = same language, other country. */
  function voicesFor(voices, code) {
    var want = norm((SAMPLES[code] || [code])[0]), exact = [], other = [];
    (voices || []).forEach(function (v) {
      var l = norm(v.lang);
      if (l === want) exact.push(v); else if (prim(l) === prim(want)) other.push(v);
    });
    return { want: want, exact: exact, other: other };
  }

  function browserInfo(nav) {
    var ua = (nav && nav.userAgent) || '';
    var legacy = /\bEdge\/\d+/.test(ua) && !/\bEdg\//.test(ua);
    var edge = /\bEdg\//.test(ua), chrome = /\bChrome\//.test(ua) && !edge && !/\bOPR\//.test(ua);
    var m = /\b(?:Edg|Chrome)\/(\d+)/.exec(ua);
    var os = /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux|X11/.test(ua) ? 'Linux' : /Android/.test(ua) ? 'Android' : 'unknown';
    return { legacyEdge: legacy, edge: edge, chrome: chrome, version: m ? parseInt(m[1], 10) : 0, os: os, windows: /Windows/.test(ua), online: nav ? nav.onLine !== false : true };
  }

  /* Pure diagnosis: what is wrong and the steps, from facts only (testable without a browser). */
  function diagnose(facts) {
    var out = [], b = facts.browser, total = (facts.voices || []).length;
    if (!facts.speechApi) out.push({ level: 'error', text: 'This browser cannot speak text aloud.', fix: 'Open the page in the new Microsoft Edge or Google Chrome.', links: [['Get the new Edge', LINKS.newEdge], ['Get Chrome', LINKS.chrome]] });
    var missing = (facts.languages || []).filter(function (r) { return r.status === 'no-voice'; }).length;
    if (b.chrome && missing) out.push({ level: 'warn', text: 'This is Google Chrome. It only has Google voices for a few languages (here ' + missing + ' language(s) have no voice).', fix: 'This application is made for Microsoft Edge: its free Natural voices cover Kannada, Tamil, Telugu, Malayalam, Urdu, Hindi and Marathi. Open http://localhost:8089 in the NEW Microsoft Edge (ApplicationRun.bat opens it for you).', links: [['Get the new Edge', LINKS.newEdge]] });
    if (b.legacyEdge) out.push({ level: 'error', text: 'This is the OLD Microsoft Edge (Edge Legacy). It cannot run this page properly.', fix: 'Install / open the NEW Microsoft Edge (free, same Windows 10 PC) and open http://localhost:8089 there.', links: [['Get the new Edge', LINKS.newEdge]] });
    if (facts.speechApi && !total) out.push({ level: 'warn', text: 'The browser has not listed any voice yet.', fix: 'Press "Reload voices". Online Natural voices need internet; Windows voices need a language pack.', links: b.windows ? [['Windows Speech settings', LINKS.speech]] : [] });
    if (!b.online) out.push({ level: 'warn', text: 'No internet connection: the free Natural voices of Edge are ONLINE voices.', fix: 'Connect to the internet, then press "Reload voices".', links: [] });
    if (b.chrome && b.version && b.version < 143) out.push({ level: 'info', text: 'Chrome ' + b.version + ': the built-in translator needs version 143 or later (reading aloud still works).', fix: 'Update Chrome (menu > Help > About Google Chrome).', links: [['Get Chrome', LINKS.chrome]] });
    if (b.edge && b.version && b.version < 143) out.push({ level: 'info', text: 'Edge ' + b.version + ': the built-in translator needs version 143 or later (reading aloud still works).', fix: 'Update Edge: paste edge://settings/help into the address bar.', links: [['Download the newest Edge', LINKS.newEdge]] });
    (facts.languages || []).forEach(function (r) {
      var n = NAMES[r.code] || r.code;
      if (r.status === 'ok') return;
      if (r.status === 'no-voice') {
        var steps = b.windows ? 'Windows: Settings > Time & Language > Speech > "Manage voices" > Add voices > ' + n + '; or in Edge use the free online Natural voice (needs internet). Then press "Reload voices".' : 'Install a ' + n + ' voice in the system speech settings, or use the new Microsoft Edge (free online Natural voices).';
        out.push({ level: 'error', text: 'No ' + n + ' (' + r.want + ') voice is installed in this browser.', fix: steps, links: b.windows ? [['Windows Speech settings', LINKS.speech], ['Language settings', LINKS.language]] : [] });
      } else if (r.status === 'other-accent') {
        out.push({ level: 'warn', text: n + ': no ' + r.want + ' voice, but a ' + n + ' voice of another country exists (' + r.used + ').', fix: 'It will be used so you are not left with silence. For the exact accent install the ' + r.want + ' voice (Edge Natural voices are free online).', links: b.windows ? [['Windows Speech settings', LINKS.speech]] : [] });
      } else if (r.status === 'silent') {
        out.push({ level: 'error', text: n + ': the voice "' + r.used + '" never started speaking.', fix: 'Check: 1) volume is not muted (taskbar speaker) and the right speakers are chosen; 2) other sound plays (try youtube.com); 3) internet is on (Natural voices are online); 4) press "Reload voices" and audition again.', links: b.windows ? [['Sound settings', LINKS.sound], ['Windows Update (sound drivers)', LINKS.update]] : [] });
      } else if (r.status === 'error') {
        out.push({ level: 'error', text: n + ': the voice "' + r.used + '" reported "' + r.error + '".', fix: r.error === 'not-allowed' ? 'Click once anywhere on the page, then audition again (browsers block sound until a click).' : r.error === 'audio-hardware' || r.error === 'audio-busy' ? 'Close apps that use the speakers, check the sound device in Windows Sound settings, update the sound driver through Windows Update.' : 'Reload voices and audition again; update the browser.', links: b.windows ? [['Sound settings', LINKS.sound], ['Windows Update (sound drivers)', LINKS.update]] : [] });
      }
    });
    return out;
  }

  /* Audition one language: resolves { code, status: ok|no-voice|other-accent|silent|error, used, want, error }. */
  function audition(env, code, opts) {
    opts = opts || {};
    var synth = env.synth, Utter = env.Utterance, setT = env.setTimeout || setTimeout, clearT = env.clearTimeout || clearTimeout;
    var sample = SAMPLES[code] || ['en-IN', 'Voice check.'], found = voicesFor(synth.getVoices(), code);
    var pick = found.exact[0] || null, other = !pick && found.other[0] ? found.other[0] : null, v = pick || other;
    return new Promise(function (resolve) {
      if (!v) { resolve({ code: code, status: 'no-voice', want: found.want }); return; }
      var done = false, started = false, timer;
      function fin(status, extra) { if (done) return; done = true; clearT(timer); var r = { code: code, status: status, used: v.name, want: found.want }; if (extra) r.error = extra; if (status === 'ok' && other) { r.status = 'other-accent'; } resolve(r); }
      var u = new Utter(sample[1]); u.voice = v; u.lang = v.lang; u.volume = opts.volume == null ? 1 : opts.volume; u.rate = 1;
      u.onstart = function () { started = true; if (opts.onStart) opts.onStart(code, v); };
      u.onend = function () { fin(started ? 'ok' : 'silent'); };
      u.onerror = function (e) { var c = e && e.error; if (c === 'canceled' || c === 'interrupted') { fin(started ? 'ok' : 'silent'); return; } fin('error', c || 'synthesis-failed'); };
      timer = setT(function () { try { synth.cancel(); } catch (e) { /* ignore */ } fin(started ? 'ok' : 'silent'); }, opts.timeoutMs || 9000);
      try { synth.cancel(); synth.speak(u); } catch (e) { fin('error', 'synthesis-failed'); }
    });
  }

  function run(env, codes, opts) {
    opts = opts || {};
    var results = [];
    return codes.reduce(function (p, c) {
      return p.then(function () { if (opts.stopped && opts.stopped()) return null; if (opts.onNext) opts.onNext(c); return audition(env, c, opts); })   // V5.3.3.3: a closed panel plays no more samples
        .then(function (r) { if (!r) return; results.push(r); if (opts.onResult) opts.onResult(r); });
    }, Promise.resolve()).then(function () { return results; });
  }

  /* ---------------------------------------------------------------- the panel */
  function open(env) {
    env = env || {};
    var w = env.win || root, d = w.document, synth = env.synth || w.speechSynthesis, Utter = env.Utterance || w.SpeechSynthesisUtterance;
    var old = d.getElementById('voiceDoctor'); if (old) old.parentNode.removeChild(old);
    var box = d.createElement('div'); box.id = 'voiceDoctor'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Voice check');
    box.style.cssText = 'position:fixed;top:70px;right:16px;width:min(560px,94vw);max-height:80vh;overflow:auto;z-index:99998;background:#0e3a66;color:#fff;border:2px solid #ffd700;border-radius:10px;padding:14px;font:14px/1.45 Segoe UI,Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)';
    d.body.appendChild(box);
    function el(tag, text, css) { var e = d.createElement(tag); if (text) e.appendChild(d.createTextNode(text)); if (css) e.style.cssText = css; return e; }
    function btn(text, fn) { var b = el('button', text, 'margin:4px 6px 4px 0;padding:4px 12px;cursor:pointer'); b.type = 'button'; b.onclick = fn; return b; }
    function link(text, href) { var a = el('a', text, 'color:#ffd700;margin-right:12px'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; }
    var nav = w.navigator, info = browserInfo(nav), results = [], busy = false;

    function paint() {
      while (box.firstChild) box.removeChild(box.firstChild);
      var h = el('div', 'Voice check - ' + (info.legacyEdge ? 'old Edge' : info.edge ? 'Microsoft Edge ' + info.version : info.chrome ? 'Chrome ' + info.version : 'this browser') + ' on ' + info.os, 'font-weight:bold;font-size:16px;color:#ffd700');
      box.appendChild(h);
      var voices = synth ? (synth.getVoices() || []) : [];
      box.appendChild(el('div', voices.length + ' voice(s) listed by the browser. The page cannot hear your speakers: after each language says its sample, YOU confirm by ear.', 'margin:6px 0'));
      var row = el('div');
      row.appendChild(btn(busy ? 'Auditioning...' : 'Audition all languages', function () { if (!busy) start(ORDER); }));
      row.appendChild(btn('Reload voices', function () { if (synth) { try { synth.getVoices(); } catch (e) { /* ignore */ } } setTimeout(paint, 700); }));
      /* V5.3.3.3 (owner, 4 Dec 2026): Close cancelled ALL speech - also the page being read aloud, which then froze until the panel was gone. Close now stops only
         a sample that is still playing and gives the voice back to the reader (it continues the same sentence by itself). Old line:
      row.appendChild(btn('Close', function () { try { synth.cancel(); } catch (e) { } if (box.parentNode) box.parentNode.removeChild(box); })); */
      row.appendChild(btn('Close', close));
      box.appendChild(row);
      var table = el('div', '', 'margin-top:6px');
      ORDER.forEach(function (c) {
        var f = voicesFor(voices, c), r = results.filter(function (x) { return x.code === c; })[0];
        var st = r ? ({ ok: 'OK - started and finished', 'other-accent': 'spoke, but not with the ' + f.want + ' accent', silent: 'did NOT start', error: 'error: ' + r.error, 'no-voice': 'no voice' })[r.status] : (f.exact.length ? 'voice found: ' + f.exact[0].name : f.other.length ? 'only other-country voice: ' + f.other[0].name : 'no voice found');
        var good = r ? r.status === 'ok' : f.exact.length > 0;
        var line = el('div', '', 'display:flex;gap:8px;align-items:center;margin:2px 0');
        line.appendChild(el('span', (good ? '✔ ' : '✖ ') + NAMES[c], 'width:110px;color:' + (good ? '#9be39b' : '#ff9d9d')));
        line.appendChild(el('span', st, 'flex:1;font-size:13px'));
        line.appendChild(btn('Hear', function () { if (!busy) start([c]); }));
        table.appendChild(line);
      });
      box.appendChild(table);
      /* every language is judged: the audition result when there is one, else what the voice list shows (an audition of ONE language must not hide the others' problems) */
      var langs = ORDER.map(function (c) {
        var r = results.filter(function (x) { return x.code === c; })[0]; if (r) return r;
        var f = voicesFor(voices, c); return { code: c, want: f.want, status: f.exact.length ? 'ok' : f.other.length ? 'other-accent' : 'no-voice', used: (f.exact[0] || f.other[0] || {}).name };
      });
      var items = diagnose({ browser: info, speechApi: !!synth && !!Utter, voices: voices, languages: langs });
      if (items.length) {
        box.appendChild(el('div', 'What to do', 'margin-top:10px;font-weight:bold;color:#ffd700'));
        items.forEach(function (it) {
          var card = el('div', '', 'margin:6px 0;padding:6px 8px;border-left:4px solid ' + (it.level === 'error' ? '#ff6b6b' : it.level === 'warn' ? '#ffb347' : '#7ec8ff') + ';background:rgba(255,255,255,.07)');
          card.appendChild(el('div', it.text, 'font-weight:600'));
          card.appendChild(el('div', it.fix, 'font-size:13px;margin:2px 0'));
          it.links.forEach(function (l) { card.appendChild(link(l[0], l[1])); });
          box.appendChild(card);
        });
        box.appendChild(el('div', 'Windows / the browser must ask you before installing a voice pack, a sound driver or a browser update - this page cannot do that silently. The links open the exact screen.', 'font-size:12px;opacity:.85;margin-top:6px'));
      } else box.appendChild(el('div', 'Everything looks fine. If you still hear nothing: raise the volume, choose the right speakers (taskbar speaker icon) and update the sound driver in Windows Update.', 'margin-top:10px'));
    }
    /* V5.3.3.3: while a sample plays, the page reader waits (window.__wnVoiceHold) instead of being cut off for good; it carries on when the samples end or
       the panel is closed. */
    function hold(on) { try { w.__wnVoiceHold = !!on; } catch (e) { /* ignore */ } }
    function close() {
      if (busy) { busy = false; try { synth.cancel(); } catch (e) { /* ignore */ } }      // only a sample is cut; the reader resumes (js/speech.js)
      hold(false);
      if (box.parentNode) box.parentNode.removeChild(box);
    }
    function start(codes) {
      busy = true; hold(true); results = results.filter(function (r) { return codes.indexOf(r.code) < 0; }); paint();
      run({ synth: synth, Utterance: Utter }, codes, { stopped: function () { return !box.parentNode; }, onResult: function (r) { if (box.parentNode) { results.push(r); paint(); } } }).then(function () { busy = false; hold(false); if (box.parentNode) paint(); });
    }
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.keyCode === 27) close(); });
    try { w.__wnVoiceDoctor = { close: close, isOpen: function () { return !!box.parentNode; } }; } catch (e) { /* V5.3.3.3: js/v5333-top-one.js closes it when another top tool opens */ }
    if (synth && synth.addEventListener) synth.addEventListener('voiceschanged', function () { if (!busy && box.parentNode) paint(); });
    paint();
    return { box: box, start: start, close: close, results: function () { return results.slice(); } };
  }

  /* The "Check voices" link sits at the top right, beside the Entertainment Games drop-down (index.html).
     V4.4.4.3 update: the voice check never opens by itself any more (it used to pop out over the page and wait there). When a voice needs attention the LINK glows
     and says why; the window opens only when the person clicks the link, and the glow stops. */
  function unflag(b) { if (b && b.__vdText) { b.className = String(b.className).replace(/\s*vd-attn/g, ''); b.textContent = b.__vdText; b.__vdText = null; } }
  function flag(w, why) {
    var b = w && w.document && w.document.getElementById('voiceDoctorBtn');
    if (!b) return false;
    if (!b.__vdText) { b.__vdText = b.textContent; b.className = String(b.className) + ' vd-attn'; }
    b.textContent = 'Check voices - needs a look';   // V5: no speaker icon
    if (why) b.title = why;
    return true;
  }
  function wire(w) {
    var b = w.document && w.document.getElementById('voiceDoctorBtn');
    if (b && !b.__vd) { b.__vd = true; b.onclick = function (e) { if (e && e.preventDefault) e.preventDefault(); unflag(b); open({ win: w }); return false; }; }
  }
  if (typeof window !== 'undefined' && window.document) { if (window.document.readyState === 'loading') window.document.addEventListener('DOMContentLoaded', function () { wire(window); }); else wire(window); }

  var api = { open: open, flag: flag, audition: audition, run: run, diagnose: diagnose, voicesFor: voicesFor, browserInfo: browserInfo, SAMPLES: SAMPLES, LINKS: LINKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VoiceDoctor = api;
})(typeof window !== 'undefined' ? window : this);
