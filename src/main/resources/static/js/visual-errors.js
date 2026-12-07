/* Visual errors for every screen: a coloured, animated card with the reason, the steps that fix it, an out-of-the-box idea
   and a tip made from what the person was doing (which button, which language / voice was selected).
   The texts come from the server catalogue (GET /api/error-guides) so pages, popups and server error pages all agree;
   a small built-in copy keeps the card useful even when the server cannot be reached. */
(function (root) {
  'use strict';
  var THEME = { FILE: ['#6a11cb', '#2575fc'], NETWORK: ['#0f9b8e', '#1fd1f9'], TRANSLATION: ['#b4207a', '#7b2ff7'], VOICE: ['#f7971e', '#ff512f'],
    SECURITY: ['#cb2d3e', '#ef473a'], DATABASE: ['#1d4ed8', '#06b6d4'], INPUT: ['#e58a1f', '#e8c13a'], NOTFOUND: ['#7f00ff', '#e100ff'],
    SERVER: ['#b91d47', '#ff5f6d'], SCHOOL: ['#11998e', '#38ef7d'], INFO: ['#2193b0', '#6dd5ed'] };
  var FALLBACK = {
    NETWORK: { code: 'NETWORK', category: 'NETWORK', emoji: '\uD83D\uDD0C', headline: 'The app cannot be reached', reason: 'The page could not talk to the server - it may have stopped.',
      steps: ['Check that the black window "PDF Voice And Games (8089)" is open.', 'If not, double-click Application_run.bat.', 'Reload this page.'], tip: 'The first red line in the black window is the real reason.' },
    INTERNAL_ERROR: { code: 'INTERNAL_ERROR', category: 'SERVER', emoji: '\uD83D\uDEE0\uFE0F', headline: 'Something went wrong', reason: 'An unexpected problem happened.',
      steps: ['Try the same action again.', 'Try a different file or choice.'], tip: 'Quote the reference code below if you report it.' }
  };
  var VOICES = { kn: 'Sapna or Gagan', ta: 'Pallavi or Valluvar', te: 'Shruti or Mohan', ml: 'Sobhana or Midhun', ur: 'Gul or Salman', hi: 'Swara or Madhur',
    mr: 'Aarohi or Manohar', es: 'Elvira or Alvaro', fr: 'Denise or Henri', en: 'Neerja or Prabhat' };
  FALLBACK.EDGE_TRANSLATOR_MISSING = { code: 'EDGE_TRANSLATOR_MISSING', category: 'TRANSLATION', emoji: '\uD83E\uDDED', headline: 'Edge\'s built-in translator is not switched on',
    reason: 'This browser does not offer Microsoft Edge\'s on-device Translator API (an experimental developer preview).',
    steps: ['Install Microsoft Edge Dev or Canary (version 143 or later) - it is free.', 'Open edge://flags/#edge-translation-api, set "Experimental translation API" to Enabled, press Restart.', 'Open this page in that Edge and press "Test translation".'],
    tip: 'Nothing is sent to any web service: Edge translates on this PC.' };
  FALLBACK.CLOUD_KEY_MISSING = { code: 'CLOUD_KEY_MISSING', category: 'TRANSLATION', emoji: '\uD83D\uDD11', headline: 'This cloud engine has no key yet',
    reason: 'Azure Translator and Sarvam only work after you put your own key into the app.',
    steps: ['Get a key: Azure portal (Translator, free tier) or dashboard.sarvam.ai.', 'Set AZURE_TRANSLATOR_KEY (+ AZURE_TRANSLATOR_REGION) or SARVAM_API_KEY, then restart the app.', 'Click the engine chip to re-check.'],
    tip: 'The free Microsoft Edge translator and Edge Natural voices always stay available.' };
  FALLBACK.CLOUD_UNSUPPORTED = { code: 'CLOUD_UNSUPPORTED', category: 'TRANSLATION', emoji: '\uD83C\uDF0D', headline: 'This engine does not do that',
    reason: 'The chosen cloud engine does not cover this language or action.', steps: ['Azure Translator handles all ten languages.', 'Sarvam handles the Indian languages and Bulbul voices for kn, ta, te, ml, hi, mr, en.', 'Change Mode or Voice engine.'],
    tip: 'Urdu, Spanish and French voices come from the free Edge Natural voices.' };
  ['CLOUD_KEY_INVALID', 'CLOUD_RATE_LIMIT', 'CLOUD_ENGINE_ERROR', 'CLOUD_UNREACHABLE', 'CLOUD_BAD_REQUEST', 'CLOUD_VOICE_FALLBACK'].forEach(function (c) {
    FALLBACK[c] = { code: c, category: 'TRANSLATION', emoji: '\u2601\uFE0F', headline: c === 'CLOUD_VOICE_FALLBACK' ? 'The cloud voice is not available - the Edge voice is used' : 'The cloud engine had a problem',
      reason: 'The cloud service did not accept or answer the request.', steps: ['Press Play again.', 'Check the key, the quota and the internet connection.', 'Or switch to the free Edge translator / Edge voice.'],
      tip: 'Nothing is lost: the free engines work without any key.' };
  });
  var guides = null, loading = null;

  function load() {
    if (guides) return Promise.resolve(guides);
    if (loading) return loading;
    loading = root.fetch('/api/error-guides').then(function (r) { return r.ok ? r.json() : null; }).then(function (g) { guides = g; return g; }).catch(function () { return null; });
    return loading;
  }
  function guideFor(code, given) {
    return given || (guides && guides[code]) || FALLBACK[code] || (guides && guides.INTERNAL_ERROR) || FALLBACK.INTERNAL_ERROR;
  }
  function colors(g) { var t = THEME[g.category] || THEME.INFO; return [g.color1 || t[0], g.color2 || t[1]]; }

  /* A tip made from the situation: the button, the chosen language, the voice, the file. ctx = {op, lang, langCode, voice, fileName, fileMb, page}. */
  function instanceTip(code, ctx) {
    ctx = ctx || {};
    var lang = ctx.lang || 'the chosen language', v = VOICES[ctx.langCode] || null;
    switch (code) {
      case 'NO_VOICE': return v ? 'For ' + lang + ' Edge needs the Natural voice ' + v + '. Windows: Settings, Time & Language, Speech, Manage voices, Add voices. Then restart Edge.' : null;
      case 'TRANSLATION_ENGINE_OFFLINE': case 'TRANSLATION_FAILED': case 'TRANSLATION_TIMEOUT':
        return 'You were translating into ' + lang + (ctx.op ? ' with "' + ctx.op + '"' : '') + '. Click the ' + lang + ' chip once: it checks Edge\'s translator and downloads the ' + lang + ' model.';   /* V5.3 (Test translation retired) - was: Press "Test translation": it checks ... */
      case 'EDGE_TRANSLATOR_MISSING': return 'Edge Dev or Canary installs next to your normal Edge - nothing is replaced. Links to edge:// pages cannot be clicked, so copy edge://flags/#edge-translation-api and paste it into the address bar.';
      case 'EDGE_MODEL_DOWNLOAD': return 'The ' + lang + ' model downloads once (a few minutes on a slow line) and then works offline. Keep this tab open while it downloads.';
      case 'EDGE_PAIR_UNAVAILABLE': return 'Edge has no ' + lang + ' model on this PC yet. "Translate - Ollama (local)" in the Mode list can translate ' + lang + ' meanwhile.';
      case 'CHOOSE_LANGUAGE': return 'The list "Read in" is empty. For voices of South India choose Kannada, Tamil, Telugu, Malayalam or Urdu.';
      case 'FILE_TOO_LARGE': return ctx.fileMb ? 'Your file is ' + ctx.fileMb + ' MB; the limit is 50 MB. Split it into ' + Math.ceil(ctx.fileMb / 40) + ' parts of about 40 MB.' : null;
      case 'NO_TEXT': case 'EMPTY_TEXT': return ctx.page ? 'Page ' + ctx.page + ' is a picture. Pages with text keep their number bright under the progress bar - tap one of those.' : null;
      case 'MISSING_FILE': return 'You pressed "' + (ctx.op || 'Analyze') + '" before choosing a file. The Choose file button is just above it.';
      case 'NETWORK': return ctx.op ? 'The "' + ctx.op + '" action did not reach the server. Nothing was lost - press it again after the server is back.' : null;
      default: return null;
    }
  }

  var curDoc = root.document;
  function el(tag, cls, text) { var e = curDoc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* opts: {sev, code, title, message, hint, op, ctx, guide} */
  /* V5.1.0: waiting for an Edge language model is normal, not an error. The same wait/stall message is shown ONCE (small, information style), then kept quiet for 10 minutes -
     it used to flash again and again while a model was loading. Every other message is unchanged. */
  var QUIET_CODES = { EDGE_MODEL_DOWNLOAD: 1, EDGE_MODEL_STALLED: 1, EDGE_MODEL_WAIT: 1 }, lastQuiet = {};
  function render(box, opts) {
    curDoc = box.ownerDocument || root.document;
    if (opts && QUIET_CODES[opts.code]) {
      var nowMs = Date.now();
      if (lastQuiet[opts.code] && nowMs - lastQuiet[opts.code] < 600000) { box.hidden = true; return box; }
      lastQuiet[opts.code] = nowMs;
      var q = {}; Object.keys(opts).forEach(function (k) { q[k] = opts[k]; }); q.sev = 'info'; opts = q;
    }
    var g = guideFor(opts.code, opts.guide), c = colors(g), ctx = {};
    Object.keys(opts.ctx || {}).forEach(function (k) { ctx[k] = opts.ctx[k]; });
    if (!ctx.op) ctx.op = opts.op;
    box.className = 'notice vx ' + (opts.sev || 'error') + ' vx-' + String(g.category || 'INFO').toLowerCase();
    box.style.setProperty('--c1', c[0]); box.style.setProperty('--c2', c[1]);
    box.hidden = false; box.innerHTML = '';
    var ico = el('div', 'ico vx-ico', g.emoji || '\u26A0\uFE0F'); ico.setAttribute('aria-hidden', 'true');
    var body = el('div', 'vx-body');
    body.appendChild(el('h3', null, opts.title || g.headline));
    if (g.reason && opts.title !== g.headline && !(opts.sev === 'info' && opts.message)) body.appendChild(el('p', 'vx-why', g.reason));
    if (opts.message) { var m = el('div', 'vx-msg'); m.appendChild(el('span', null, 'Exact message')); m.appendChild(curDoc.createTextNode(opts.message)); body.appendChild(m); }
    if (opts.hint) body.appendChild(el('p', 'vx-hint', '\uD83D\uDCA1 ' + opts.hint));
    var doing = [];
    if (opts.op) doing.push('Doing: ' + opts.op);
    if (ctx.selection) doing.push('Selection: ' + ctx.selection);
    if (doing.length) body.appendChild(el('div', 'vx-ctx', doing.join('  \u2022  ')));
    var compact = opts.sev === 'info';                       // information is shown briefly; problems get the full how-to-fix card
    if (!compact && g.steps && g.steps.length) {
      body.appendChild(el('h4', null, 'How to fix it'));
      var ol = el('ol', 'vx-steps');
      g.steps.forEach(function (s, i) { var li = el('li', null, s); li.style.setProperty('--i', i + 1); ol.appendChild(li); });
      body.appendChild(ol);
    }
    var own = instanceTip(opts.code, ctx), tip = own || g.tip;
    if (tip && !compact) { var t = el('div', 'vx-tip'); t.appendChild(el('b', null, own ? '\uD83D\uDCA1 For this case' : '\uD83D\uDCA1 Out-of-the-box idea')); t.appendChild(el('span', null, tip)); body.appendChild(t); }
    var foot = el('div', 'vx-foot');
    foot.appendChild(el('span', 'ref', opts.code + ' \u00B7 ' + new Date().toLocaleTimeString()));
    var btns = el('span', 'vx-btns');
    if (box.ownerDocument === root.document && typeof root.open === 'function') {
      var pop = el('button', 'vx-pop', 'Pop out'); pop.type = 'button'; pop.title = 'Open this message in its own window';
      pop.addEventListener('click', function () { popOut(box); }); btns.appendChild(pop);
    }
    var x = el('button', 'vx-close', 'Dismiss'); x.type = 'button'; x.addEventListener('click', function () { box.hidden = true; });
    btns.appendChild(x); foot.appendChild(btns); body.appendChild(foot);
    var xb = el('button', 'vx-x', '\u2715'); xb.type = 'button'; xb.setAttribute('aria-label', 'Close message'); xb.addEventListener('click', function () { box.hidden = true; });
    box.appendChild(ico); box.appendChild(body); box.appendChild(xb);
    box.style.left = box.style.top = box.style.right = box.style.bottom = '';            // a new message returns to the corner
    makeDraggable(box, [ico, body.firstChild]);
    return box;
  }

  /* The card floats above the page (CSS: position fixed, bottom right) so it never pushes the translation blocks down. Drag it by its icon or title. */
  function makeDraggable(box, handles) {
    handles.forEach(function (h) {
      if (!h) return;
      h.style.cursor = 'move';
      h.addEventListener('pointerdown', function (e) {
        var r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        function move(ev) { box.style.left = Math.max(0, ev.clientX - dx) + 'px'; box.style.top = Math.max(0, ev.clientY - dy) + 'px'; box.style.right = 'auto'; box.style.bottom = 'auto'; }
        function up() { root.document.removeEventListener('pointermove', move); root.document.removeEventListener('pointerup', up); }
        root.document.addEventListener('pointermove', move); root.document.addEventListener('pointerup', up);
      });
    });
  }

  /* Moves the message into a real, separate browser window (a click allows it, so pop-up blockers do not interfere). Returns false when blocked. */
  function popOut(box) {
    var w = null;
    try { w = root.open('', 'pvgMessages', 'popup=yes,width=560,height=760'); } catch (e) { w = null; }
    if (!w || !w.document) return false;
    var base = root.location && root.location.origin ? root.location.origin : '';
    var d = w.document;
    d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><title>PDF Voice - message</title><link rel="stylesheet" href="' + base + '/css/gold.css"/><link rel="stylesheet" href="' + base + '/css/visual-errors.css"/>' +
            '<style>body{padding:14px;min-height:0}.notice.vx{position:static!important;width:auto!important;max-height:none!important;margin:0}.vx-x,.vx-pop{display:none}</style></head><body><div id="notice"></div></body></html>');
    d.close();
    var t = d.getElementById('notice');
    t.className = box.className; t.style.cssText = box.style.cssText; t.style.left = t.style.top = t.style.right = t.style.bottom = '';
    Array.prototype.forEach.call(box.childNodes, function (n) { t.appendChild(d.importNode(n, true)); });
    Array.prototype.forEach.call(t.querySelectorAll('.vx-close'), function (b) { if (/dismiss/i.test(b.textContent)) b.addEventListener('click', function () { w.close(); }); });
    box.hidden = true;
    try { w.focus(); } catch (e) { /* ignore */ }
    return true;
  }

  var api = { load: load, popOut: popOut, render: render, guideFor: guideFor, instanceTip: instanceTip, THEME: THEME };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VisualErrors = api;
})(typeof window !== 'undefined' ? window : this);
