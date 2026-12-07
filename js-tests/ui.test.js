// Browser-level test of the home page: real index.html + speech.js + app.js + games-corner.js in jsdom,
// with a simulated Microsoft Edge speechSynthesis and a simulated server.   Run: npm install && npm test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const STATIC = path.join(__dirname, '../src/main/resources/static');
const HTML = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(' hidden disabled tabindex="-1" aria-hidden="true">Translate all pages', '>Translate all pages');   // V5.2.3: the retired button is switched on again so the older tests still exercise its (unchanged) code
const SRC = n => fs.readFileSync(path.join(STATIC, 'js', n), 'utf8');

const V = (name, lang) => ({ name, lang, localService: false });
const EDGE_VOICES = [
  V('Microsoft Sapna Online (Natural) - Kannada (India)', 'kn-IN'), V('Microsoft Gagan Online (Natural) - Kannada (India)', 'kn-IN'),
  V('Microsoft Neerja Online (Natural) - English (India)', 'en-IN'), V('Microsoft Prabhat Online (Natural) - English (India)', 'en-IN'),
  V('Microsoft Gul Online (Natural) - Urdu (India)', 'ur-IN'), V('Microsoft Elvira Online (Natural) - Spanish (Spain)', 'es-ES'),
  V('Microsoft Dilara Online (Natural) - Persian (Iran)', 'fa-IR'), V('Microsoft Aria Online (Natural) - English (United States)', 'en-US'),   // V4.4.4.4.2: Persian voice + a FOREIGN English voice that must never be used
  V('Microsoft Pallavi Online (Natural) - Tamil (India)', 'ta-IN'), V('Microsoft Shruti Online (Natural) - Telugu (India)', 'te-IN'), V('Microsoft Sobhana Online (Natural) - Malayalam (India)', 'ml-IN'),
  V('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN'), V('Microsoft Aarohi Online (Natural) - Marathi (India)', 'mr-IN'), V('Microsoft Denise Online (Natural) - French (France)', 'fr-FR'),
];
const LANGS = [
  ['kn', 'kn-IN', 'Kannada', 'SOUTH_INDIAN', 'South Indian Languages', ['kn-IN']], ['ta', 'ta-IN', 'Tamil', 'SOUTH_INDIAN', 'South Indian Languages', ['ta-IN']],
  ['te', 'te-IN', 'Telugu', 'SOUTH_INDIAN', 'South Indian Languages', ['te-IN']], ['ur', 'ur-IN', 'Urdu', 'SOUTH_INDIAN', 'South Indian Languages', ['ur-IN']],
  ['ml', 'ml-IN', 'Malayalam', 'SOUTH_INDIAN', 'South Indian Languages', ['ml-IN']], ['hi', 'hi-IN', 'Hindi', 'OTHER_INDIAN', 'Other Indian Languages', ['hi-IN']],
  ['mr', 'mr-IN', 'Marathi', 'OTHER_INDIAN', 'Other Indian Languages', ['mr-IN']], ['en', 'en-IN', 'English', 'ENGLISH', 'English (Indian PDF text to English)', ['en-IN']],
  ['es', 'es-ES', 'Spanish', 'INTERNATIONAL', 'International Languages', ['es-ES']], ['fr', 'fr-FR', 'French', 'INTERNATIONAL', 'International Languages', ['fr-FR']],
].map(([code, bcp47, englishName, family, familyLabel, voiceLocales]) => ({ code, bcp47, englishName, nativeName: englishName, family, familyLabel, voiceLocales }));
const CATALOG = [
  ['kn-IN-SapnaNeural', 'Sapna - Kannada (India)'], ['kn-IN-GaganNeural', 'Gagan - Kannada (India)'],
  ['en-IN-NeerjaNeural', 'Neerja - English (India)'], ['en-IN-PrabhatNeural', 'Prabhat - English (India)'],
  ['ur-IN-GulNeural', 'Gul - Urdu (India)'], ['fa-IR-DilaraNeural', 'Shamma - Persian (India)'], ['fa-IR-FaridNeural', 'Farid - Persian (India)'],
  ['hi-IN-SwaraNeural', 'Swara - Hindi (India)'], ['hi-IN-MadhurNeural', 'Madhur - Hindi (India)'], ['mr-IN-AarohiNeural', 'Aarohi - Marathi (India)'],
  ['es-ES-ElviraNeural', 'Elvira - Spanish (Spain)'], ['es-ES-AlvaroNeural', 'Alvaro - Spanish (Spain)'], ['fr-FR-DeniseNeural', 'Denise - French (France)'], ['fr-FR-HenriNeural', 'Henri - French (France)'],
].map(([name, label]) => ({ name, lang: name.slice(0, 5), gender: 'x', label }));
const GAMES = [
  { id: 'maze', name: 'Hotstuff Fire Maze', group: 'Hotstuff & Princess Charmaine', icon: 'F', file: 'hotstuff-fire-maze.html', blurb: 'b', controls: 'c' },
  { id: 'memory', name: 'Charmaine Memory Flip', group: 'Hotstuff & Princess Charmaine', icon: 'C', file: 'charmaine-memory-flip.html', blurb: 'b', controls: 'c' },
  { id: 'highway-racer', name: 'Gold Highway Racer', group: 'Cars & Bikes', icon: 'R', file: 'highway-racer.html', blurb: 'b', controls: 'c' },
];
const P1 = 'Good morning children. Today we learn about trees.';
const P3 = 'Trees give us shade and fruit. We must protect them.';
const DOC = { documentId: 'doc1', fileName: 'a.pdf', totalPages: 3, readablePages: 2, detectedLanguage: 'en', truncated: false, extractedChars: 100,
  skippedContent: ['1 of 3 page(s) are pictures or scans with no text and are skipped when reading aloud'],
  pages: [{ sequence: 1, readable: true, blocks: [{ type: 'TEXT', content: P1 }] }, { sequence: 2, readable: false, blocks: [{ type: 'IMAGE_ONLY', content: '' }] },
          { sequence: 3, readable: true, blocks: [{ type: 'TEXT', content: P3 }] }] };

const OPEN_WINDOWS = [];
test.after(() => OPEN_WINDOWS.forEach(w => { try { w.close(); } catch (e) { /* ignore */ } }));   // stop the clock's setInterval so node can exit

async function boot(cfg = {}) {
  const dom = new JSDOM(HTML, { url: cfg.pageUrl || 'http://localhost:8089/', pretendToBeVisual: true, runScripts: 'outside-only' });
  const w = dom.window; OPEN_WINDOWS.push(w);
  w.PDFVOICE_DOC_PICKER = cfg.docPicker !== false;           // V4.4.4.4: the "This PDF is written in" drop-down is off in the shipped page; the older tests of its logic switch it on
  w.PDFVOICE_SCRIPT_PICKER = true;           // V5.2.3: the script list is off in the shipped school page; the older tests of its logic switch it on
  w.PDFVOICE_NATURAL_VOICE = cfg.naturalVoice === true;       /* V5.0.1 natural voice (not a button change) */
  // V5.0.1: the natural breaths between sentences (js-tests/v501.test.js) are off here - these tests count pieces spoken in fixed times
  if (cfg.pre) cfg.pre(w);                                   // hook: stub geolocation, freeze Date ...
  Object.defineProperty(w.navigator, 'userAgent', { value: 'Mozilla/5.0 Chrome/130 Safari/537.36 Edg/130.0', configurable: true });
  const calls = { translate: [], fetched: [], cloud: [], tts: [], polls: 0, cloudActive: 0, cloudMax: 0, ocr: [], ocrPolls: 0 }, spoken = [], audios = [];
  // Microsoft Edge's built-in Translator API (fake): engineUp:false = an Edge that does not have it (stable channel)
  const unavailable = new Set(cfg.edgeUnavailable || []);
  let sessionsCreated = 0, transientLeft = cfg.transientFailures || 0, inFlight = 0;
  calls.maxParallel = 0; calls.created = 0;
  const fakeTranslator = {
    availability: async ({ sourceLanguage, targetLanguage }) => unavailable.has(sourceLanguage + '>' + targetLanguage) ? 'unavailable' : 'available',
    create: async ({ sourceLanguage, targetLanguage }) => {
      if (cfg.edgeNeedsClick) { const e = new Error('needs a user gesture'); e.name = 'NotAllowedError'; throw e; }
      const idx = sessionsCreated++; calls.created = sessionsCreated; let used = 0; (calls.pairs = calls.pairs || []).push(sourceLanguage + '>' + targetLanguage);
      return { translate: async (text, o2) => {
        inFlight++; calls.maxParallel = Math.max(calls.maxParallel, inFlight); calls.signals = (calls.signals || 0) + (o2 && o2.signal ? 1 : 0);
        try {
          await new Promise((res, rej) => {
            const t = setTimeout(res, cfg.translateMs || 1);
            if (o2 && o2.signal) o2.signal.addEventListener('abort', () => { clearTimeout(t); calls.aborted = (calls.aborted || 0) + 1; const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
          });
          if (cfg.breakFirstSession && idx === 0 && ++used > 1) { const e = new Error('The translator was destroyed'); e.name = 'InvalidStateError'; e.code = 11; throw e; }   // a DOMException has a NUMBER code
          if (transientLeft > 0) { transientLeft--; throw new Error('translator hiccup'); }
          if (cfg.failText && text.includes(cfg.failText)) throw new Error('this page always fails');
          calls.translate.push({ text, source: sourceLanguage, target: targetLanguage });
          return (targetLanguage === 'kn' ? 'ಅನುವಾದ: ' : 'TR-' + targetLanguage + ': ') + text.slice(0, 12);
        } finally { inFlight--; }
      } };
    }
  };
  if (cfg.engineUp !== false) w.Translator = fakeTranslator;
  const synth = {
    _v: cfg.voicesLate ? [] : EDGE_VOICES, listeners: [],
    getVoices() { return this._v; }, addEventListener(e, f) { this.listeners.push(f); }, cancel() { this.cancelled = (this.cancelled || 0) + 1; },
    speak(u) {
      spoken.push(u);
      const failing = cfg.failVoice && u.voice && u.voice.name.includes(cfg.failVoice);
      setTimeout(() => {
        if (failing) { u.onerror && u.onerror({ error: 'synthesis-failed' }); return; }
        u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), cfg.speakMs || 8);   // V4.4.4.4.2: speakMs = a slower simulated voice
      }, 3);
    },
  };
  if (cfg.voicesLate) setTimeout(() => { synth._v = EDGE_VOICES; synth.listeners.forEach(f => f()); }, cfg.voicesLate);
  if (cfg.idb) w.indexedDB = cfg.idb;
  if (cfg.ls) Object.defineProperty(w, 'localStorage', { value: cfg.ls, configurable: true });
  w.speechSynthesis = synth;
  w.Audio = class { constructor(src) { this.src = src; audios.push(this); } play() { setTimeout(() => { this.onplay && this.onplay(); setTimeout(() => this.onended && this.onended(), 8); }, 3); return Promise.resolve(); } pause() { this.paused = true; } };
  w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), json: async () => body });
  w.fetch = async (url, init = {}) => {
    calls.fetched.push(url);
    if (url.startsWith('/api/greeting')) return json(200, { greeting: 'Good morning' });
    if (url === '/api/languages') return json(200, LANGS);
    if (url.startsWith('/api/v1/voice/voices')) return json(200, CATALOG);
    if (url.startsWith('/api/accents') && /langCode=(hi|mr|es|fr|en)/.test(url)) { const lc = url.split('langCode=')[1]; return json(200, [{ code: 'standard', displayName: 'Standard', description: 'neutral', voiceLocales: [{ hi: 'hi-IN', mr: 'mr-IN', es: 'es-ES', fr: 'fr-FR', en: 'en-IN' }[lc]] }]); }
    if (url.startsWith('/api/accents')) { const loc = { kn: 'kn-IN', ta: 'ta-IN', te: 'te-IN', ml: 'ml-IN', ur: 'ur-IN' }[(url.split('langCode=')[1] || 'kn').slice(0, 2)] || 'kn-IN';
      return json(200, [{ code: 'mysuru', displayName: 'Mysuru', description: 'calm', voiceLocales: [loc] }, { code: 'standard', displayName: 'Standard', description: 'neutral', voiceLocales: [loc] }]); }
    if (url === '/api/v1/translate/status') return json(200, { available: cfg.engineUp !== false, model: 'llama3.1', hint: 'x' });
    if (url === '/api/v1/translate') {
      const body = JSON.parse(init.body); calls.translate.push(body);
      if (cfg.engineUp === false) return json(503, { code: 'TRANSLATION_ENGINE_OFFLINE', error: 'The translation engine (Ollama) is not running', userGuidance: 'Start it: ollama serve' });
      return json(200, { translation: (body.target === 'kn' ? 'ಅನುವಾದ: ' : 'TR-' + body.target + ': ') + body.text.slice(0, 12), engine: 'ollama:llama3.1', chunks: 1, sameLanguage: false, sourceLanguage: 'en', target: body.target });
    }
    if (url === '/api/v1/ocr/page') {
      const fd = init.body; calls.ocr.push({ page: fd.get('page'), lang: fd.get('lang'), file: fd.get('file') && fd.get('file').name });
      if (cfg.ocrOffline) return json(503, { code: 'LANG_SERVICE_OFFLINE', error: 'The language service is not running', userGuidance: 'Start it with docker compose', guide: { code: 'LANG_SERVICE_OFFLINE', category: 'TRANSLATION', emoji: '\uD83D\uDD0C', headline: 'The language service is not running', reason: 'Start it with docker compose', steps: ['Start it', 'Press the button again'], tip: 'The reader keeps working.' } });
      if (cfg.ocrEmpty) return json(200, { page: +fd.get('page'), text: '   ', lang: fd.get('lang'), dictionaryHitRate: 0 });
      return json(200, { page: +fd.get('page'), text: '\u0CB8\u0CC2\u0CB0\u0CCD\u0CAF \u0CAC\u0CC6\u0CB3\u0C97\u0CCD\u0C97\u0CC6 \u0CAE\u0CC2\u0CA1\u0CC1\u0CA4\u0CCD\u0CA4\u0CBE\u0CA8\u0CC6 \u0CAA\u0C95\u0CCD\u0CB7\u0CBF ' + fd.get('page'), lang: 'kan', dictionaryHitRate: cfg.ocrLow ? 0.2 : 0.95, millis: 7 });
    }
    if (url === '/api/v1/ocr/job') { const fd = init.body; calls.ocrJob = { pages: fd.get('pages'), lang: fd.get('lang'), file: fd.get('file') && fd.get('file').name }; return json(202, { jobId: 'oj1', status: 'QUEUED', queue: 'rabbitmq', pages: fd.get('pages').split(',').length }); }
    if (url.startsWith('/api/v1/jobs/oj1')) {
      calls.ocrPolls++; const since = +(url.split('since=')[1] || 0), pages = calls.ocrJob.pages.split(',').map(Number);
      const upTo = calls.ocrPolls === 1 ? 1 : pages.length;
      const items = pages.slice(since, upTo).map(pg => ({ page: pg, ok: true, text: 'job read page ' + pg, lang: 'kan', dictionaryHitRate: 0.9 }));
      return json(200, { jobId: 'oj1', status: upTo >= pages.length ? 'DONE' : 'RUNNING', queue: 'rabbitmq', type: 'OCR_DOC', progress: { done: upTo, total: pages.length, failed: 0, next: upTo, items } });
    }
    if (url === '/school/files/material/7') return { ok: true, status: 200, blob: async () => new w.Blob(['%PDF-1.4']), text: async () => '' };
    if (url === '/api/v1/cloud/status') return json(200, { engines: [
      { id: 'azure', label: 'Azure Translator', enabled: cfg.cloudKey !== false, translate: true, tts: false, note: 'fast', howToEnable: cfg.cloudKey === false ? 'Set AZURE_TRANSLATOR_KEY.' : '' },
      { id: 'sarvam', label: 'Sarvam', enabled: cfg.cloudKey !== false, translate: true, tts: true, note: 'indian', howToEnable: cfg.cloudKey === false ? 'Set SARVAM_API_KEY.' : '' }],
      maxParallel: 6, sarvamSpeakers: ['priya', 'roopa', 'shubh'], sarvamDefaultSpeaker: 'priya', sarvamVoiceLanguages: ['kn', 'ta', 'te', 'ml', 'hi', 'mr', 'en'],
      voiceBreaker: cfg.voiceBreaker || { provider: 'CLOUD', epoch: 0, reason: '', retryInSeconds: 0 } });
    if (url === '/api/v1/cloud/translate') {
      const body = JSON.parse(init.body); calls.cloud.push(body);
      if (cfg.cloudKey === false) return json(503, { code: 'CLOUD_KEY_MISSING', error: 'Azure Translator has no key', userGuidance: 'Set AZURE_TRANSLATOR_KEY and restart the app.' });
      calls.cloudActive++; calls.cloudMax = Math.max(calls.cloudMax, calls.cloudActive);
      await wait(cfg.cloudMs || 15); calls.cloudActive--;
      return json(200, { translation: 'CL-' + body.target + ': ' + body.text.slice(0, 12), engine: body.engine, pieces: 1, sameLanguage: false, sourceLanguage: 'en', target: body.target });
    }
    if (url === '/api/v1/cloud/tts') {
      const body = JSON.parse(init.body); calls.tts.push(body);
      if (cfg.ttsFails) return json(503, { code: 'CLOUD_KEY_MISSING', error: 'Sarvam has no API key', userGuidance: 'Set SARVAM_API_KEY and restart the app.' });
      if (cfg.ttsFailFrom != null && calls.tts.length > cfg.ttsFailFrom) return json(429, { code: 'CLOUD_RATE_LIMIT', error: 'Too many requests', userGuidance: 'Wait a minute.' });
      return json(200, { audio: 'UklGRg==', mime: 'audio/wav', engine: 'sarvam-bulbul-v3', speaker: body.speaker, language: 'kn-IN' });
    }
    if (url === '/api/v1/cloud/jobs') { calls.jobBody = JSON.parse(init.body); return json(202, { jobId: 'cj1', status: 'QUEUED', queue: 'rabbitmq', total: calls.jobBody.pages.length }); }
    if (url.startsWith('/api/v1/jobs/cj1')) {
      calls.polls++; const since = +(url.split('since=')[1] || 0), pages = calls.jobBody.pages;
      const upTo = calls.polls === 1 ? Math.ceil(pages.length / 2) : pages.length;
      const items = pages.slice(since, upTo).map(p => ({ page: p.page, ok: true, translation: 'JOB-' + p.page + (cfg.tagJobs ? '[' + (calls.jobBody.target || calls.jobBody.targetLanguage) + ']' : '') + ': ' + p.text.slice(0, 8) }));
      return json(200, { jobId: 'cj1', status: upTo >= pages.length ? 'DONE' : 'RUNNING', queue: 'rabbitmq', type: 'TRANSLATE_DOC', progress: { done: upTo, total: pages.length, failed: 0, next: upTo, items } });
    }
    if (url === '/api/v1/edition') return cfg.edition ? json(200, cfg.edition) : json(404, { code: 'NOT_FOUND' });   // V4.4.4.4.2
    if (url === '/api/v1/jobs/info') return cfg.jobs ? json(200, cfg.jobs) : json(404, { code: 'NOT_FOUND' });
    if (url === '/api/v1/jobs/analyze' && cfg.queueDown) return json(503, { code: 'QUEUE_UNAVAILABLE', error: 'RabbitMQ is not reachable' });
    if (url === '/api/v1/jobs/analyze') { calls.jobsPosted = (calls.jobsPosted || 0) + 1; return json(202, { jobId: 'job-1', status: 'QUEUED', queue: cfg.jobs.rabbitmqEnabled ? 'rabbitmq' : 'local', fileName: 'a.pdf' }); }
    if (url === '/api/v1/jobs/job-1') {
      calls.jobPolls = (calls.jobPolls || 0) + 1;
      if (cfg.jobStuck) return json(200, { jobId: 'job-1', status: 'QUEUED', queue: 'rabbitmq' });
      if (cfg.jobFails) return json(200, { jobId: 'job-1', status: 'FAILED', queue: 'local', error: { code: 'INVALID_PDF', message: 'The file is not a PDF', guidance: 'Choose a real PDF', guide: null } });
      return calls.jobPolls < 2 ? json(200, { jobId: 'job-1', status: calls.jobPolls === 1 ? 'QUEUED' : 'RUNNING' }) : json(200, { jobId: 'job-1', status: 'DONE', queue: 'rabbitmq', result: DOC });
    }
    if (url === '/api/v1/documents/analyze-sync') { calls.syncPosted = (calls.syncPosted || 0) + 1; return json(200, cfg.doc || DOC); }
    if (url === '/api/config') return json(200, { gamesServiceUrl: cfg.gamesDown ? 'http://localhost:9' : 'http://localhost:8095' });
    if (url === 'http://localhost:8095/api/games') return json(200, GAMES);
    if (url.startsWith('http://localhost:8095/api/ai/recommend')) return json(200, { recommendedGameId: 'memory' });
    if (url.startsWith('http://localhost:9')) throw new Error('connection refused');
    if (url === '/api/v1/coastal/translate') {
      const body = JSON.parse(init.body); (calls.coastal = calls.coastal || []).push(body);
      if (cfg.coastalDown) return json(503, { code: 'COASTAL_SERVICE_OFFLINE', error: 'The Coastal Language service is not running', userGuidance: 'Start it with ApplicationRun.bat' });
      return json(200, { translation: 'CO-' + body.target + ': ' + body.text.slice(0, 12), engine: 'sarvam', experimental: false, warnings: cfg.coastalWarn || [], fallbackLanguage: null });
    }
    if (url === '/api/v1/coastal/translate-batch') {
      const body = JSON.parse(init.body); (calls.coastalBatch = calls.coastalBatch || []).push(body);
      if (cfg.batchDown) return json(503, { code: 'COASTAL_SERVICE_OFFLINE', error: 'The language hub is not running', userGuidance: 'Start it' });
      return json(200, { elapsedMs: 120, results: body.pages.map(p => ({ page: p.page, ok: true, translation: 'BT-' + body.target + ': ' + p.text.slice(0, 10), engine: 'sarvam', warnings: [] })) });
    }
    if (url === '/api/v1/coastal/status') return cfg.hubDown ? json(503, { code: 'COASTAL_SERVICE_OFFLINE' }) : json(200, { engines: [{ id: 'sarvam', configured: true }, { id: 'azure', configured: false }, { id: 'google', configured: true }], ai: { framework: 'Spring AI', version: '1.1.7', localAi: 'Spring AI + Ollama (model llama3.1)' } });
    return json(404, {});
  };
  w.eval(SRC('visual-errors.js')); w.eval(SRC('edge-translate.js')); w.eval(SRC('lang-packs.js')); w.eval(SRC('coastal-langs.js')); w.eval(SRC('flow.js')); w.eval(SRC('trans-cache.js')); w.eval(SRC('session-keep.js')); w.eval(SRC('speech.js')); w.eval(SRC('cloud-voice.js')); w.eval(SRC('voice-router.js')); w.eval(SRC('voice-gender.js')); w.eval(SRC('gender-anchor.js')); w.eval(SRC('audience.js')); w.eval(SRC('app.js')); w.eval(SRC('hud.js')); w.eval(SRC('games-menu.js'));
  await w.document.readyState; await wait(40);
  const ctx = { w, d: w.document, calls, spoken, audios, synth, installEdge: () => { w.Translator = fakeTranslator; }, $: id => w.document.getElementById(id) };
  ACTIVE.push(ctx);
  return ctx;
}
const ACTIVE = [];
// After EVERY test: stop the speech, tell the page it is being left (its timers stop), let pending promises finish, then close the window.
// Without this a still-running page timer would touch a closed window after the test ended.
test.afterEach(async () => {
  const list = ACTIVE.splice(0);
  for (const c of list) { try { c.$('stopBtn').click(); c.w.dispatchEvent(new c.w.Event('pagehide')); } catch (e) { /* page already gone */ } }
  await new Promise(r => setTimeout(r, 120));
  for (const c of list) { try { c.w.close(); } catch (e) { /* ignore */ } }
});
const wait = ms => new Promise(r => setTimeout(r, ms));
async function analyze(ctx) {
  Object.defineProperty(ctx.$('pdfFile'), 'files', { value: [new ctx.w.File(['%PDF'], 'a.pdf', { lastModified: 1700000000000 })], configurable: true });
  ctx.$('analyzeBtn').click(); await wait(60);
}
async function choose(ctx, id, value) { ctx.$(id).value = value; ctx.$(id).dispatchEvent(new ctx.w.Event('change')); await wait(60); }

test('page loads with Indian + international languages, engine chip and gold page ids intact', async () => {
  const c = await boot();
  assert.ok(c.$('targetSel').querySelectorAll('option').length >= 6);
  assert.match(c.$('engineChip').textContent, /Microsoft Edge/);
  assert.strictEqual(c.$('greeting').textContent, 'Good morning');
  for (const id of ['pdfFile', 'progressBar', 'readingPreview', 'currentPage', 'totalPages', 'playBtn']) assert.ok(c.$(id), id);
});

test('PLAY reads the real page text with the Natural voice for the language - and moves on past the picture page', async () => {
  const c = await boot(); await analyze(c);
  assert.strictEqual(c.$('totalPages').textContent, '3');
  assert.match(c.$('skipInfo').textContent, /pictures or scans/);
  c.$('playBtn').click(); await wait(400);
  assert.ok(c.spoken.length >= 2, 'spoke ' + c.spoken.length);
  assert.strictEqual(c.spoken[0].text, P1);
  assert.match(c.spoken[0].voice.name, /Sapna/, 'the voice must be SET on the utterance (old builds never did)');      // V4.4.4.4.2: English is read by a South Indian voice (was Neerja)
  assert.ok(c.spoken.some(u => u.text === P3), 'page 3 spoken after skipping the picture page');
  assert.ok(!c.spoken.some(u => /Scanned|Translation|Human/i.test(u.text)), 'no placeholder text is ever spoken');
  assert.strictEqual(c.$('playBtn').textContent, 'Play');
});

test('translation: page text goes to the engine and the TRANSLATION is spoken with the Kannada voice', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  assert.ok(c.$('accentWrap').style.display !== 'none');
  c.$('playBtn').click(); await wait(500);
  assert.ok(c.calls.translate.length >= 1);
  assert.deepStrictEqual([c.calls.translate[0].text, c.calls.translate[0].target, c.calls.translate[0].source], [P1, 'kn', 'en']);
  const first = c.spoken[0];
  assert.match(first.text, /^ಅನುವಾದ/); assert.match(first.voice.name, /Sapna/); assert.strictEqual(first.lang, 'kn-IN');
  assert.match(c.$('readingPreview').textContent, /ಅನುವಾದ/);
  assert.match(c.$('transTag').textContent, /Kannada/);
});

test('the voice picked in the list is the voice that speaks', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await choose(c, 'voiceSel', 'Gagan');
  c.$('playBtn').click(); await wait(300);
  assert.match(c.spoken[0].voice.name, /Gagan/);
});

test('engine offline: the ORIGINAL page text is read (never fake translation text) and the user is told why', async () => {
  const c = await boot({ engineUp: false }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(400);
  assert.strictEqual(c.spoken[0].text, P1);
  assert.match(c.spoken[0].voice.name, /Sapna|Gagan|Pallavi|Shruti|Sobhana|Neerja|Prabhat/, 'English text keeps the English reading voice (V4.4.4.4.2: South Indian accent), never the Kannada TRANSLATION path');
  assert.match(c.$('notice').textContent, /original text/i);
  assert.match(c.$('notice').textContent, /edge:\/\/flags\/#edge-translation-api/, 'the card tells exactly how to switch the Edge translator on');
  assert.match(c.$('notice').textContent, /EDGE_TRANSLATOR_MISSING/);
});

test('clicking the engine chip explains how to switch Edge translation on, and retries once it is on', async () => {
  const c = await boot({ engineUp: false }); await analyze(c);
  await choose(c, 'targetSel', 'hi'); await wait(100);
  assert.match(c.$('transTag').textContent, /not translated/);
  assert.match(c.$('engineChip').textContent, /not (enabled|ready)/);
  c.$('engineChip').click(); await wait(100);
  assert.match(c.$('notice').textContent, /Edge translator not enabled/);
  c.installEdge();                                                   // the person switched the flag on and restarted
  c.$('engineChip').click(); await wait(300);
  assert.ok(c.calls.translate.length >= 1, 'the page asked Edge for the translation again');
  assert.match(c.$('readingPreview').textContent, /TR-hi/);
  assert.match(c.$('engineChip').textContent, /Microsoft Edge/);
});


test('voices that load late (Edge loads them asynchronously) still get used', async () => {
  const c = await boot({ voicesLate: 250 }); await analyze(c);
  c.$('playBtn').click(); await wait(700);
  assert.ok(c.spoken.length >= 1);
  assert.ok(c.spoken[0].voice, 'a voice was set even though the list was empty at click time');
});

test('a failing voice falls back to another voice of the language and speech continues', async () => {
  const c = await boot({ failVoice: 'Sapna' }); await analyze(c);                 // V4.4.4.4.2: Sapna (South Indian) is the first English voice now (was Neerja)
  c.$('playBtn').click(); await wait(500);
  assert.ok(c.spoken.some(u => u.voice && !/Sapna/.test(u.voice.name) && /-IN$/.test(u.voice.lang)), 'another Indian voice took over');
  assert.strictEqual(c.$('notice').hidden, true);
});

test('V4.4.2: "Hear sample", "Voice check" and the Speed list are gone; Style sits in the tool row and the voice keeps the former default pace', async () => {
  const c = await boot(); await analyze(c);
  for (const id of ['sampleBtn', 'checkBtn', 'speedSel']) assert.strictEqual(c.$(id), null, id + ' is removed');
  assert.ok(!/Hear sample|Voice check|>Speed/.test(c.d.body.innerHTML.replace(/<!--[\s\S]*?-->/g, '')), 'the three controls only remain as HTML comments');
  const html = require('fs').readFileSync(require('path').join(__dirname, '../src/main/resources/static/index.html'), 'utf8');
  assert.ok(/<!--[^]*?id="sampleBtn"[^]*?id="checkBtn"[^]*?id="speedSel"[^]*?-->/.test(html), 'Hear sample, Voice check and Speed are physically commented out in index.html');
  assert.strictEqual(c.$('styleSel'), null, 'V5.3.1: the Style list is removed (commented out in index.html)');
  assert.strictEqual(c.d.querySelector('.panel').nextElementSibling.className, 'player', 'the player follows the tool block directly');
  c.$('playBtn').click(); await wait(300);
  assert.strictEqual(c.spoken[0].rate, 0.92, 'the former default speed ("Easy")');
  c.$('stopBtn').click();
});   // V5.3.1: the Style "Nila" part of this test went with the Style list

test('V4.4.2: language chips - one per language, all ready in an Edge that has the models, and a chip switches the language', async () => {
  const c = await boot(); await wait(40);
  const chips = [...c.d.querySelectorAll('#langPacks .lp-chip')];
  assert.deepStrictEqual(chips.map(b => b.getAttribute('data-code')), ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr', 'ar', 'fa']);
  assert.ok(chips.every(b => b.classList.contains('lp-ready')));
  assert.match(c.$('lpAllBtn').textContent, /11 languages ready/);
  assert.strictEqual(c.calls.created, 0, 'nothing is downloaded or created when every model is already there');
  await analyze(c);
  chips.find(b => b.getAttribute('data-code') === 'kn').click(); await wait(150);
  assert.strictEqual(c.$('targetSel').value, 'kn');
  assert.match(c.$('readingPreview').textContent, /ಅನುವಾದ/, 'the chip went through the normal language change: the page is translated');
});

test('V4.4.2: an Edge without the translator and no language service shows no chip strip (nothing to report)', async () => {
  const c = await boot({ engineUp: false }); await wait(40);
  assert.strictEqual(c.$('langPacks').hidden, true);
});

test('page links, Pause / Resume and Stop work', async () => {
  const c = await boot(); await analyze(c);
  assert.strictEqual(c.$('pageLinks').querySelectorAll('button').length, 3);
  c.$('pageLinks').querySelectorAll('button')[2].click(); await wait(40);
  assert.strictEqual(c.$('currentPage').textContent, '3');
  c.$('playBtn').click(); await wait(20); assert.strictEqual(c.$('playBtn').textContent, 'Pause');
  c.$('playBtn').click(); await wait(20); assert.strictEqual(c.$('playBtn').textContent, 'Resume');
  c.$('stopBtn').click(); assert.strictEqual(c.$('playBtn').textContent, 'Play');
});

test('language drop-down is grouped: South Indian, Other Indian (Hindi, Marathi), English, International Languages', async () => {
  const c = await boot();
  const groups = [...c.$('targetSel').querySelectorAll('optgroup')].map(g => g.label);
  assert.deepStrictEqual(groups.slice(0, 4), ['South Indian Languages', 'Other Indian Languages', 'English (Indian PDF text to English)', 'International Languages'], 'the four existing groups, unchanged');
  assert.strictEqual(groups.length, 5, 'plus ONE new group for Tulu, Sanskrit, Konkani, Arabic, Persian (V4.4.3)');
  assert.deepStrictEqual([...c.$('targetSel').querySelectorAll('optgroup')[4].querySelectorAll('option')].map(o => o.value), ['tcy', 'sa', 'kok', 'ar', 'fa']);
  const other = [...c.$('targetSel').querySelectorAll('optgroup')[1].querySelectorAll('option')].map(o => o.value);
  assert.deepStrictEqual(other, ['hi', 'mr']);
  const intl = [...c.$('targetSel').querySelectorAll('optgroup')[3].querySelectorAll('option')].map(o => o.value);
  assert.deepStrictEqual(intl, ['es', 'fr']);
  const all = [...c.$('targetSel').querySelectorAll('option')].map(o => o.value);
  assert.ok(all.includes('kn') && all.includes('ta') && all.includes('te') && all.includes('ur') && all.includes('ml') && all.includes('hi') && all.includes('mr'));
});

test('left-aligned layout: the page content sits in .shell beside an empty right-hand dock', () => {
  const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');
  assert.ok(/<div class="page">[\s\S]*<main class="shell">[\s\S]*<\/main>\s*(?:<!--[\s\S]*?-->\s*)*<aside class="right-dock[^"]*"[^>]*>[\s\S]*?<\/aside>/.test(html));      // V5: the aside is the School Login door and holds the bookmark tab
  const css = fs.readFileSync(path.join(STATIC, 'css/gold.css'), 'utf8');
  assert.ok(/\.shell \{[^}]*margin: 0;/.test(css) && !/\.shell \{[^}]*margin: 0 auto/.test(css));
});

test('accent box shows only South Indian accents and disappears for Spanish/French (no overseas accents)', async () => {
  const c = await boot();
  await choose(c, 'targetSel', 'kn');
  assert.notStrictEqual(c.$('accentWrap').style.display, 'none');
  const accents = [...c.$('accentSel').querySelectorAll('option')].map(o => o.textContent);
  assert.ok(accents.some(a => /Mysuru/.test(a)) && !accents.some(a => /Doha|Dubai|Mumbai|Mexico|Quebec/.test(a)));
});

test('top-right "Entertainment Games" drop-down lists the games microservice, opens one in a pop-out, Esc closes', async () => {
  const c = await boot(); await wait(60);
  const sel = c.$('gamesSel');
  assert.strictEqual(c.d.querySelector('label[for=gamesSel]'), null, 'V4.4.2: the heading is gone - the words are only on the drop-down');
  assert.strictEqual(sel.getAttribute('aria-label'), 'Entertainment Games', 'V5: the words moved to aria-label / title, the pill shows game icons');
  assert.ok(!/Entertainment Games/.test(c.d.querySelector('.topbar').textContent), 'V5: no heading text on the top bar');
  assert.match(sel.options[0].textContent, /\uD83C\uDFAE/, 'icons in the pill');
  assert.match(c.d.querySelector('a[href="/workbench/"]').textContent, /^Non text contents view$/);
  const groups = [...sel.querySelectorAll('optgroup')].map(g => g.label);
  assert.deepStrictEqual(groups, ['Hotstuff & Princess Charmaine', 'Cars & Bikes']);
  assert.ok([...sel.querySelectorAll('option')].some(o => /Surprise me/.test(o.textContent)));
  sel.value = 'hotstuff-fire-maze.html'; sel.dispatchEvent(new c.w.Event('change'));
  const modal = c.d.getElementById('gm-modal'); assert.ok(modal.classList.contains('open'));
  assert.strictEqual(modal.querySelector('iframe').getAttribute('src'), 'http://localhost:8095/games/hotstuff-fire-maze.html');
  assert.strictEqual(sel.value, '', 'drop-down resets so the same game can be chosen again');
  c.d.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: 'Escape' })); assert.ok(!modal.classList.contains('open'));
  sel.value = 'highway-racer.html'; sel.dispatchEvent(new c.w.Event('change'));
  c.w.dispatchEvent(new c.w.MessageEvent('message', { data: { type: 'close-game' } })); assert.ok(!modal.classList.contains('open'));
});

test('"Surprise me" asks the games microservice for an AI pick and opens it', async () => {
  const c = await boot(); await wait(60);
  c.$('gamesSel').value = '__recommend'; c.$('gamesSel').dispatchEvent(new c.w.Event('change')); await wait(60);
  assert.match(c.d.querySelector('#gm-modal iframe').getAttribute('src'), /charmaine-memory-flip\.html$/);
});

test('games microservice offline: the drop-down says how to start it instead of failing silently', async () => {
  const c = await boot({ gamesDown: true }); await wait(60);
  assert.match(c.$('gamesSel').title, /games service is not running/);      // V5: the pill shows icons; the instructions are in the tooltip and the message window
});

test('clock shows HH:MM:SS DD/Mon/Year and ticks every second', async () => {
  const c = await boot();
  const t1 = c.$('clock').textContent;
  assert.match(t1, /^\d{2}:\d{2}:\d{2} \d{2}\/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\/\d{4}$/);
  await wait(1150); assert.notStrictEqual(c.$('clock').textContent, t1);
});

test('compass follows a (simulated) phone sensor and says when there is none', async () => {
  const c = await boot();
  const ev = new c.w.Event('deviceorientationabsolute'); ev.alpha = 270; c.w.dispatchEvent(ev);        // alpha 270 = facing east (90 deg)
  await wait(60);
  assert.match(c.$('compassText').textContent, /90\u00B0 E/);
  assert.match(c.$('compassRose').style.transform, /rotate\(-90/);
  const d = await boot(); await wait(2700);
  assert.match(d.$('compassText').textContent, /no compass sensor/i);
  assert.match(d.$('compassText').textContent, /No compass sensor on this PC - click to set$/i);   // V5.0.3: "where your screen faces" removed
});

test('the main page and its styles never use black', () => {
  const css = fs.readFileSync(path.join(STATIC, 'css/gold.css'), 'utf8').toLowerCase();
  assert.ok(!/#000(000)?\b/.test(css) && !/rgba\(0,\s*0,\s*0/.test(css) && !/#111\b|#0f0f0f|#1e1e1e|:\s*black/.test(css));
  assert.ok(css.includes('--sky-1:#0b3a68'));
});

test('Hindi, Marathi, Spanish and French: preview shows the translation and an Natural voice speaks it (Indian accent for hi/mr, Spain for es, France for fr)', async () => {
  const want = { hi: /Swara/, mr: /Aarohi/, es: /Elvira|Ximena|Alvaro|Helena|Laura/, fr: /Denise|Henri|Eloise|Hortense|Julie/ }, loc = { hi: 'hi-IN', mr: 'mr-IN', es: 'es-ES', fr: 'fr-FR' };   // V5.3.1: Spanish = Spain, French = France again (V5.3.0 had South Indian)   // V4.4.4 round 2: Spanish = Spain voices, French = France voices
  for (const code of ['hi', 'mr', 'es', 'fr']) {
    const c = await boot(); await analyze(c);
    await choose(c, 'targetSel', code);
    assert.strictEqual(c.$('accentSel').value, 'standard', code + ' accent');
    c.$('playBtn').click(); await wait(500);
    assert.strictEqual(c.calls.translate[0].target, code);
    assert.match(c.$('readingPreview').textContent, new RegExp('TR-' + code), code + ' preview shows the translation');
    assert.match(c.$('transTag').textContent, /edge-translator/, code + ' tag');
    assert.ok(c.spoken.length >= 1, code + ' spoke');
    assert.match(c.spoken[0].text, new RegExp('^TR-' + code));
    assert.match(c.spoken[0].voice.name, want[code], code + ' voice');
    assert.strictEqual(c.spoken[0].lang, loc[code]);
  }
});

test('Translate JSON button: translates every readable page into the chosen language, shows the translated JSON and speaks it with the language voice', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('jsonTransBtn').click(); await wait(700);
  const j = JSON.parse(c.$('jsonContainer').textContent);
  assert.strictEqual(j.translatedTo.language, 'Kannada');
  assert.strictEqual(j.translatedPageCount, 2);
  assert.deepStrictEqual(j.translatedPages.map(p => p.page), [1, 3]);
  assert.match(j.translatedPages[0].text, /^ಅನುವಾದ/);
  assert.match(c.$('jsonTag').textContent, /translated to Kannada, 2 pages/);
  assert.ok(c.spoken.length >= 1, 'the translated JSON is spoken');
  assert.match(c.spoken[0].text, /^ಅನುವಾದ/); assert.match(c.spoken[0].voice.name, /Sapna/);
  c.$('jsonOrigBtn').click();
  assert.match(c.$('jsonContainer').textContent, /previewPages/); assert.ok(!/translatedPages/.test(c.$('jsonContainer').textContent));
});

test('Translate JSON with Hindi / Marathi / Spanish / French uses an Indian-accent voice (Spain / France voices for es / fr)', async () => {
  for (const [code, voice] of [['hi', /Swara/], ['mr', /Aarohi/], ['es', /Elvira|Ximena|Alvaro|Helena|Laura/], ['fr', /Denise|Henri|Eloise|Hortense|Julie/]]) {   // V5.3.1: Spain / France voices again
    const c = await boot(); await analyze(c);
    await choose(c, 'targetSel', code);
    c.$('jsonTransBtn').click(); await wait(700);
    const j = JSON.parse(c.$('jsonContainer').textContent);
    assert.strictEqual(j.translatedTo.code, code); assert.match(j.translatedPages[0].text, new RegExp('^TR-' + code));
    assert.match(c.spoken[0].voice.name, voice, code);
  }
});

test('Translate JSON without a chosen language explains what to do; a failing engine is reported, not faked', async () => {
  const c = await boot(); await analyze(c);
  c.$('jsonTransBtn').click(); await wait(40);
  assert.match(c.$('notice').textContent, /Choose a language first/);
  const d = await boot({ engineUp: false }); await analyze(d);
  await choose(d, 'targetSel', 'hi');
  d.$('jsonTransBtn').click(); await wait(300);
  assert.match(d.$('notice').textContent, /could not be translated/);
  assert.ok(!/translatedPages/.test(d.$('jsonContainer').textContent), 'no fake translated JSON');
  assert.strictEqual(d.spoken.length, 0);
});

test('Test translation: Edge downloads the model for the chosen language, translates a sample and lists the nine languages', async () => {
  const c = await boot(); await choose(c, 'targetSel', 'hi');
  /* V5.3: "Test translation" is retired from the screen (hidden + disabled) and its "Edge translates to <Language>" notice is switched off. Old lines:
  c.$('selfTestBtn').click(); await wait(150);
  const t = c.$('notice').textContent;
  assert.match(t, /Edge translates to Hindi/); assert.match(t, /Kannada: available/); assert.match(t, /French: available/); assert.match(t, /TR-hi/);
  */
  assert.ok(c.$('selfTestBtn').hidden && c.$('selfTestBtn').disabled, 'retired: hidden + disabled');
  c.$('selfTestBtn').disabled = false; c.$('selfTestBtn').click(); await wait(150);      // the code behind it still runs (nothing breaks) ...
  const t = c.$('notice').textContent;
  assert.ok(!/Edge translates to/.test(t), '... but the success notice is not shown any more');
  assert.ok(!/google|bing|mymemory/i.test(t));
});

test('Test translation on an Edge without the Translator API shows the exact steps', async () => {
  const c = await boot({ engineUp: false }); await choose(c, 'targetSel', 'ta');
  c.$('selfTestBtn').disabled = false;   // V5.3: retired (hidden + disabled) - the warnings behind it are unchanged
  c.$('selfTestBtn').click(); await wait(100);
  const t = c.$('notice').textContent;
  assert.match(t, /Edge translator not enabled/); assert.match(t, /Edge Dev or Canary|Edge Dev\/Canary/); assert.match(t, /Experimental translation API/);
});

test('Edge needs a click to download a model: the card says press Test translation', async () => {
  const c = await boot({ edgeNeedsClick: true }); await analyze(c);
  await choose(c, 'targetSel', 'te');
  c.$('playBtn').click(); await wait(400);
  assert.match(c.$('notice').textContent, /EDGE_MODEL_DOWNLOAD/); assert.match(c.$('notice').textContent, /chip/);   // V5.3 - was /Test translation/ (button retired)
  assert.strictEqual(c.spoken[0].text, P1);                          // the original is read, never a fake translation
});

test('a language pair Edge has no model for is reported, not faked; a pair without direct model goes through English', async () => {
  const c = await boot({ edgeUnavailable: ['en>mr'] }); await analyze(c);
  await choose(c, 'targetSel', 'mr');
  c.$('playBtn').click(); await wait(400);
  assert.match(c.$('notice').textContent, /EDGE_PAIR_UNAVAILABLE/);
});

test('Orate / Teach / Translate with Ollama still use the local Ollama server; the Edge mode never calls the server', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(400);
  assert.ok(c.calls.fetched.every(u => !/api\/v1\/translate$/.test(String(u))), 'Edge mode does not post to /api/v1/translate');
  const d = await boot(); await analyze(d);
  await choose(d, 'modeSel', 'translate-ollama'); await choose(d, 'targetSel', 'kn');
  d.$('playBtn').click(); await wait(400);
  assert.match(d.spoken[0].text, /^ಅನುವಾದ/);
  assert.ok(d.calls.translate.length >= 1 && d.calls.translate.every(x => x.mode === 'translate'), 'the request went to the Ollama server (it carries a mode), not to the Edge translator');
});

const orient = (c, alpha, extra = {}) => { const ev = new c.w.Event('deviceorientationabsolute'); ev.alpha = alpha; Object.assign(ev, extra); c.w.dispatchEvent(ev); };
const roseDeg = c => parseFloat(/rotate\((-?[\d.]+)deg\)/.exec(c.$('compassRose').style.transform)[1]);

test('compass never spins the long way when the heading crosses north', async () => {
  const c = await boot();
  const seen = [];
  for (const alpha of [10, 6, 3, 359, 356, 353, 356, 359, 3, 6, 10]) { orient(c, alpha); await wait(30); seen.push(roseDeg(c)); }
  for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i] - seen[i - 1]) < 25, 'jump of ' + (seen[i] - seen[i - 1]).toFixed(1) + ' degrees at step ' + i + ': ' + seen.join(' '));
  assert.match(c.$('compassText').textContent, /\(live\)/);
});

test('compass: a tilted phone held upright points to where its back faces; screen rotation is applied when flat', async () => {
  const c = await boot();
  orient(c, 270, { beta: 90, gamma: 0 }); await wait(60);                      // upright, facing east
  assert.match(c.$('compassText').textContent, /90\u00B0 E/);
});

test('desktop PC without a sensor: the person sets where the screen faces and the dial follows; a real sensor would win', async () => {
  const c = await boot(); await wait(2700);
  c.$('compass').click(); await wait(20);
  const menu = c.d.querySelector('.compass-menu'); assert.ok(menu && !menu.hidden, 'the menu opens');
  const sel = c.d.getElementById('faceSel'); sel.value = '90'; sel.dispatchEvent(new c.w.Event('change')); await wait(60);
  assert.match(c.$('compassText').textContent, /Screen faces 90\u00B0 E \(set by you\)/);
  assert.strictEqual(roseDeg(c), -90);
  assert.strictEqual(c.w.localStorage.getItem('wn.compass.facing'), '90');
  orient(c, 180); await wait(60);                                                // a real reading arrives later: it takes over
  assert.match(c.$('compassText').textContent, /\(live\)/);
  assert.strictEqual(Math.round(roseDeg(c)), -180);
});

test('Sun calibration: "Sun is on my right" sets the screen direction from the real Sun azimuth', async () => {
  const FIXED = Date.UTC(2026, 9, 29, 6, 30, 0);                                // Mysuru, 12:00 IST: Sun due south (176 deg), 64 deg high
  const c = await boot({ pre: w => {
    const D = w.Date; w.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(FIXED); } static now() { return FIXED; } };
    w.navigator.geolocation = { getCurrentPosition: ok => ok({ coords: { latitude: 12.2958, longitude: 76.6394 } }) };
    // V5.4.2: the exact position is used only when Edge already allows it (no location prompt ever)
    Object.defineProperty(w.navigator, 'permissions', { configurable: true, value: { query: () => Promise.resolve({ state: 'granted' }) } });
  } });
  await wait(2700);
  assert.match(c.$('sunText').textContent, /Sun 17\d\u00B0 S, 6\d\u00B0 high/);
  c.$('compass').click(); await wait(20);
  const right = c.d.querySelector('[data-sun="90"]'); assert.ok(!right.disabled);
  right.click(); await wait(60);
  assert.match(c.$('compassText').textContent, /Screen faces 8\d\u00B0 E/);          // 176 - 90 = 86
});

test('RabbitMQ on: the PDF is analysed as a background job (queued, running, done) and the document appears', async () => {
  const c = await boot({ jobs: { asyncThresholdMb: 8, rabbitmqEnabled: true, rabbitmqConnected: true, queue: 'pdf-voice.jobs' } });
  await analyze(c); await wait(2600);
  assert.strictEqual(c.calls.jobsPosted, 1);
  assert.ok(!c.calls.syncPosted, 'the synchronous endpoint was not used');
  assert.ok(c.calls.jobPolls >= 2, 'the page polled the job');
  assert.strictEqual(c.$('totalPages').textContent, '3');
  assert.strictEqual(c.$('analyzeBtn').textContent, 'Analyze');
  assert.ok(!c.$('analyzeBtn').disabled);
});

test('a failed background job is shown as the visual error card with its own reason', async () => {
  const c = await boot({ jobs: { asyncThresholdMb: 8, rabbitmqEnabled: true, rabbitmqConnected: true, queue: 'q' }, jobFails: true });
  await analyze(c); await wait(1400);
  assert.match(c.$('notice').textContent, /The PDF could not be read/); assert.match(c.$('notice').textContent, /not a PDF/); assert.match(c.$('notice').textContent, /INVALID_PDF/);
  assert.ok(!c.$('analyzeBtn').disabled);
});

test('RabbitMQ off and a small PDF: the normal synchronous path is used; a PDF over the threshold goes to the background queue', async () => {
  const small = await boot({ jobs: { asyncThresholdMb: 8, rabbitmqEnabled: false, queue: 'local' } });
  await analyze(small); await wait(80);
  assert.strictEqual(small.calls.syncPosted, 1); assert.ok(!small.calls.jobsPosted);
  const big = await boot({ jobs: { asyncThresholdMb: 0, rabbitmqEnabled: false, queue: 'local' } });          // threshold 0 MB: every file counts as big
  await analyze(big); await wait(2600);
  assert.strictEqual(big.calls.jobsPosted, 1); assert.ok(!big.calls.syncPosted);
  assert.strictEqual(big.$('totalPages').textContent, '3');
});

test('an app without the jobs endpoint still analyses synchronously', async () => {
  const c = await boot(); await analyze(c); await wait(80);
  assert.strictEqual(c.calls.syncPosted, 1);
});


/* ---------------------------------------------------------------- big PDFs: dragging the progress bar must never break the language */
const bigDoc = n => ({ documentId: 'big', fileName: 'big.pdf', totalPages: n, readablePages: n, detectedLanguage: 'en', truncated: false, extractedChars: n * 40, skippedContent: [],
  pages: Array.from({ length: n }, (_, i) => ({ sequence: i + 1, readable: true, blocks: [{ type: 'TEXT', content: `Page ${i + 1}. Trees give us shade number ${i + 1}.` }] })) });
const drag = async (c, from, to, gap = 4) => { for (let k = from; k <= to; k++) { c.$('progressBar').value = k; c.$('progressBar').dispatchEvent(new c.w.Event('input')); await wait(gap); } };
const release = async (c, ms = 700) => { c.$('progressBar').dispatchEvent(new c.w.Event('change')); await wait(ms); };

test('dragging the bar across a 50-page PDF translates ONLY the page it lands on (no flood), still in Kannada', async () => {
  const c = await boot({ doc: bigDoc(50), translateMs: 15 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await wait(150);
  const before = c.calls.translate.length;
  await drag(c, 2, 40); await release(c);
  const asked = c.calls.translate.slice(before).map(x => x.text);
  assert.ok(asked.length >= 1 && /^Page 40\./.test(asked[0]), 'the page the bar landed on is translated FIRST (V4.4.4.2: the rest of the PDF then follows quietly in the background), got: ' + asked.join(' | '));
  assert.ok(c.calls.maxParallel <= 1, 'never more than one translation at a time, got ' + c.calls.maxParallel);
  assert.strictEqual(c.$('currentPage').textContent, '40');
  assert.match(c.$('readingPreview').textContent, /ಅನುವಾದ: Page 40/);
  c.$('playBtn').click(); await wait(500);
  assert.match(c.spoken[c.spoken.length - 1].text, /^ಅನುವಾದ/); assert.match(c.spoken[c.spoken.length - 1].voice.name, /Sapna/);
  assert.ok(c.spoken.every(u => !/^Page \d+\./.test(u.text)), 'English page text was never spoken');
});

test('the SAME holds for every one of the nine languages after a far jump', async () => {
  for (const lang of ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr']) {
    const c = await boot({ doc: bigDoc(50) }); await analyze(c);
    await choose(c, 'targetSel', lang);
    await drag(c, 2, 45, 1); await release(c, 300);
    assert.strictEqual(c.$('currentPage').textContent, '45', lang);
    assert.ok(/ಅನುವಾದ|TR-/.test(c.$('readingPreview').textContent), lang + ': page 45 is shown translated, got: ' + c.$('readingPreview').textContent);
    assert.ok(!/Trees give us shade/.test(c.$('readingPreview').textContent.replace(/(ಅನುವಾದ|TR-\w+): Page \d+/g, '')), lang + ': no English left');
  }
});

test('a Translator session that breaks in the middle is replaced - the language is not lost until reload', async () => {
  const c = await boot({ breakFirstSession: true }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(900);
  const spokenKn = c.spoken.filter(u => /^ಅನುವಾದ/.test(u.text));
  assert.ok(spokenKn.length >= 2, 'both readable pages were spoken in Kannada, spoken: ' + c.spoken.map(u => u.text).join(' | '));
  assert.ok(c.calls.created >= 2, 'a fresh session was created after the first one broke');
  assert.strictEqual(c.$('notice').hidden, true, 'no error card - the repair was silent');
});

test('a short translator hiccup is retried automatically instead of falling back to English', async () => {
  const c = await boot({ transientFailures: 3 }); await analyze(c);
  await choose(c, 'targetSel', 'hi');
  c.$('playBtn').click(); await wait(3500);
  assert.match(c.spoken[0].text, /^TR-hi/, 'spoke: ' + c.spoken.map(u => u.text).join(' | '));
  assert.match(c.spoken[0].voice.name, /Swara/);
  assert.strictEqual(c.$('notice').hidden, true);
});

test('one page that cannot be translated never leaves the NEXT pages on English (no sticky fallback)', async () => {
  const doc = { documentId: 'three', fileName: 'a.pdf', totalPages: 3, readablePages: 3, detectedLanguage: 'en', truncated: false, extractedChars: 100, skippedContent: [],
    pages: [1, 2, 3].map(n => ({ sequence: n, readable: true, blocks: [{ type: 'TEXT', content: `Part ${n}. Rivers flow to the sea ${n}.` }] })) };
  const c = await boot({ doc, failText: 'Part 2.' }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(7000);
  const names = c.spoken.map(u => u.voice && u.voice.name.replace(/ Online.*/, ''));
  const part1 = c.spoken.findIndex(u => /^ಅನುವಾದ: Part 1/.test(u.text)), part3 = c.spoken.findIndex(u => /^ಅನುವಾದ: Part 3/.test(u.text));
  assert.ok(part1 >= 0 && part3 > part1, 'page 1 and page 3 were spoken in Kannada: ' + c.spoken.map(u => u.text).join(' | '));
  assert.match(c.spoken[part3].voice.name, /Sapna|Gagan/, 'the Kannada voice is back for page 3, voices: ' + names.join(', '));
}, { timeout: 20000 });


/* ---------------------------------------------------------------- cloud engines, cloud voice, background job, floating messages */
const doc6 = bigDoc(6);

test('Azure mode: pages are translated by the cloud engine, several at once, and the TRANSLATION is spoken', async () => {
  const c = await boot({ doc: doc6, cloudMs: 40 }); await analyze(c);
  await choose(c, 'modeSel', 'translate-azure'); await choose(c, 'targetSel', 'kn');
  assert.match(c.$('engineChip').textContent, /Azure Translator/);
  c.$('playBtn').click(); await wait(500);
  assert.ok(c.calls.cloud.length >= 3, 'current page + prefetched pages: ' + c.calls.cloud.length);
  assert.ok(c.calls.cloud.every(x => x.engine === 'azure' && x.target === 'kn' && x.source === 'en'));
  assert.ok(c.calls.cloudMax >= 2 && c.calls.cloudMax <= 4, 'parallel, but bounded: ' + c.calls.cloudMax);
  assert.ok(c.calls.fetched.every(u => !/api\/v1\/translate$/.test(String(u))), 'Ollama was not asked');
  assert.match(c.spoken[0].text, /^CL-kn: Page 1\./); assert.match(c.spoken[0].voice.name, /Sapna/);
});

test('a cloud engine without a key: a clear card with the steps, the original is read, nothing fake', async () => {
  const c = await boot({ doc: doc6, cloudKey: false }); await analyze(c);
  await choose(c, 'modeSel', 'translate-sarvam'); await choose(c, 'targetSel', 'hi');
  /* V4.4.4.4 (round 2): behaviour changed on purpose - a cloud Mode without a key no longer leaves the child with the English original; the Edge translator takes over and the notice says so.
     (old expectations: chip "no key yet", spoken text = original "Page 1.") */
  c.$('playBtn').click(); await wait(500);
  assert.match(c.$('notice').textContent, /CLOUD_KEY_MISSING/); assert.match(c.$('notice').textContent, /Edge translator is used instead|no key yet|AZURE_TRANSLATOR_KEY|SARVAM_API_KEY/);
  assert.doesNotMatch(c.spoken[0].text, /^Page 1\./, 'the Edge translation is read, not the English original');
});

test('Sarvam Bulbul voice: speakers listed, audio fetched and played, pieces prefetched, Edge speech not used', async () => {
  const c = await boot({ doc: doc6 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await choose(c, 'ttsSel', 'sarvam');
  const names = [...c.$('voiceSel').options].map(o => o.value);
  assert.deepStrictEqual(names, ['priya', 'roopa', 'shubh']);
  assert.match(c.$('voiceInfo').textContent, /Sarvam Bulbul v3 - priya/);
  await choose(c, 'voiceSel', 'shubh');
  c.$('playBtn').click(); await wait(500);
  assert.ok(c.calls.tts.length >= 1 && c.calls.tts[0].lang === 'kn' && c.calls.tts[0].speaker === 'shubh');
  assert.ok(c.audios.length >= 1 && /^data:audio\/wav;base64,/.test(c.audios[0].src));
  assert.strictEqual(c.spoken.length, 0, 'the Edge voice stayed silent');
});

test('Sarvam voice that is not available: the SAME text is spoken with the Edge voice, with one explanation', async () => {
  const c = await boot({ doc: doc6, ttsFails: true }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await choose(c, 'ttsSel', 'sarvam');
  c.$('playBtn').click(); await wait(500);
  assert.ok(c.spoken.length >= 1, 'Edge speaks instead');
  assert.match(c.spoken[0].voice.name, /Sapna|Gagan/);
  assert.match(c.$('notice').textContent, /cloud voice|CLOUD_KEY_MISSING/);
  assert.strictEqual(c.audios.length, 0);
});

test('languages Bulbul has no voice for (Urdu, Spanish, French) keep the Edge voice', async () => {
  const c = await boot({ doc: doc6 }); await analyze(c);
  await choose(c, 'targetSel', 'ur'); await choose(c, 'ttsSel', 'sarvam');
  assert.match(c.$('voiceInfo').textContent, /Sarvam Bulbul has no Urdu voice/);
  c.$('playBtn').click(); await wait(400);
  assert.strictEqual(c.calls.tts.length, 0); assert.ok(c.spoken.length >= 1);
  assert.match(c.spoken[0].voice.name, /Gul/);
});

test('Translate all pages in background: ONE job, finished pages arrive in pieces, reading then needs no per-page request', async () => {
  const c = await boot({ doc: doc6 }); await analyze(c);
  await choose(c, 'modeSel', 'translate-azure'); await choose(c, 'targetSel', 'ta');
  c.$('pretransBtn').click(); await wait(2600);
  assert.strictEqual(c.calls.jobBody.engine, 'azure'); assert.strictEqual(c.calls.jobBody.target, 'ta'); assert.strictEqual(c.calls.jobBody.pages.length, 5, 'page 1 was already translated, so only the other five are sent');
  assert.ok(c.calls.polls >= 2, 'polled until finished: ' + c.calls.polls);
  assert.match(c.$('bgProgress').textContent, /finished: 5 pages/); assert.match(c.$('bgProgress').textContent, /RabbitMQ/);
  assert.strictEqual(c.$('pretransBtn').disabled, false);
  const before = c.calls.cloud.length;
  c.$('nextBtn').click(); await wait(100);
  assert.match(c.$('readingPreview').textContent, /JOB-2: Page 2\./);
  assert.strictEqual(c.calls.cloud.length, before, 'no page had to be translated again');
});

test('background translation needs a cloud mode and a language - and says so', async () => {
  const c = await boot({ doc: doc6 }); await analyze(c);
  c.$('pretransBtn').click(); await wait(50);
  assert.match(c.$('notice').textContent, /cloud mode/i);
});

test('messages are floating pop-overs: styled fixed, outside the tool blocks, and the text boxes come right after the controls', () => {
  const css = fs.readFileSync(path.join(STATIC, 'css/visual-errors.css'), 'utf8');
  assert.match(css, /\.notice\.vx \{[^}]*position:fixed/);
  const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8');
  const at = id => html.indexOf('id="' + id + '"');
  assert.ok(at('notice') < at('pdfFile'), 'the notice host sits above the tools but is taken out of the flow by CSS');
  assert.ok(at('pdfFile') < at('progressBar') && at('progressBar') < at('origPanel') && at('origPanel') < at('jsonContainer'), 'tools, player, text boxes, then the JSON preview');
  assert.match(html, /<details id="jsonDetails">/); assert.ok(!/<details id="jsonDetails" open/.test(html), 'JSON preview starts collapsed');
  assert.match(html, /id="appSlots"/);
});

test('"Pop out" moves the message into its own window; a blocked pop-up leaves it where it is', async () => {
  const c = await boot({ engineUp: false }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); c.$('playBtn').click(); await wait(400);
  assert.strictEqual(c.$('notice').hidden, false);
  const popBtn = c.$('notice').querySelector('.vx-pop'); assert.ok(popBtn);
  c.w.open = () => null; popBtn.click();
  assert.strictEqual(c.$('notice').hidden, false, 'blocked pop-up: the card stays');
  const pop = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:8089/' }).window;
  c.w.open = () => pop; popBtn.click();
  assert.strictEqual(c.$('notice').hidden, true, 'moved out of the page');
  assert.match(pop.document.getElementById('notice').textContent, /EDGE_TRANSLATOR_MISSING|original text/i);
  pop.document.querySelector('.vx-close').click();
});


test('house rule: Indian languages + English are spoken with Indian-accent voices only; Spanish = Spain, French = France (V4.4.4 round 2)', async () => {
  for (const code of ['kn', 'ta', 'te', 'ur', 'ml', 'hi', 'mr', 'en', 'es', 'fr']) {
    const c = await boot(); await analyze(c);
    await choose(c, 'targetSel', code);
    c.$('playBtn').click(); await wait(450);
    assert.ok(c.spoken.length >= 1, code + ' spoke');
    const own = /^(es|fr)$/.test(code) ? (code === 'es' ? /^es-ES$/ : /^fr-FR$/) : /-IN$/;   // V5.3.1: Spain / France for es / fr, Indian accent for the rest
    assert.match(c.spoken[0].voice.lang, own, code + ' spoke with the wrong accent: ' + c.spoken[0].voice.name);
    const okOpt = /India|Sapna|Gagan|Neerja|Prabhat|Gul|Swara|Madhur|Aarohi|Sobhana|Pallavi|Shruti|Automatic/;
    if (!/^(es|fr)$/.test(code)) for (const o of c.$('voiceSel').options) assert.match(o.value + ' ' + o.textContent, okOpt, code + ' voice option: ' + o.textContent);   // V5.3.0: es/fr lists may still show their own voices; the SPOKEN one is South Indian (checked above)
  }
});


test("the student screen's Listen link loads the school PDF, picks the language and shows the simple kid reader", async () => {
  const c = await boot({ pageUrl: 'http://localhost:8089/?material=7&lang=ta&kid=1' }); await wait(900);
  assert.ok(c.d.body.classList.contains('kid'), 'kid mode');
  assert.strictEqual(c.$('targetSel').value, 'ta');
  assert.ok(c.calls.fetched.includes('/school/files/material/7'), 'the book was fetched with the child\'s session');
  assert.strictEqual(c.calls.syncPosted, 1, 'and analysed like any PDF');
  assert.match(c.$('status').textContent, /big Play button/);
  assert.strictEqual(c.$('totalPages').textContent, '3');
});

test('a link without a valid book number does nothing, and a book that cannot be opened is explained', async () => {
  const a = await boot({ pageUrl: 'http://localhost:8089/?material=abc&lang=ta' }); await wait(150);
  assert.ok(!a.calls.fetched.some(u => /school\/files/.test(String(u))));
  const b = await boot({ pageUrl: 'http://localhost:8089/?material=99&lang=kn' }); await wait(300);
  assert.match(b.$('notice').textContent, /could not be opened/);
});


/* ---------------------------------------------------------------- Edge flow: random language changes, abort, saved translations */
const doc4 = bigDoc(4);

test('random language changes: the old language is ABORTED at once, only the last language is shown, Edge is never asked twice at the same time', async () => {
  const c = await boot({ doc: doc4, translateMs: 200 }); await analyze(c);
  c.$('targetSel').value = 'kn'; c.$('targetSel').dispatchEvent(new c.w.Event('change')); await wait(40);
  c.$('targetSel').value = 'ta'; c.$('targetSel').dispatchEvent(new c.w.Event('change')); await wait(20);
  c.$('targetSel').value = 'te'; c.$('targetSel').dispatchEvent(new c.w.Event('change')); await wait(20);
  c.$('targetSel').value = 'ml'; c.$('targetSel').dispatchEvent(new c.w.Event('change'));
  await wait(900);
  assert.ok((c.calls.aborted || 0) >= 1, 'translations of the old languages were cancelled: ' + c.calls.aborted);
  assert.ok(c.calls.signals >= 1, 'the abort signal is handed to Edge');
  assert.ok(c.calls.maxParallel <= 1, 'Edge translator: one at a time, got ' + c.calls.maxParallel);
  assert.match(c.$('readingPreview').textContent, /TR-ml: Page 1/, 'the last choice wins');
  assert.ok(c.calls.translate.every(t => t.target === 'ml' || t.target === 'kn' || t.target === 'ta' || t.target === 'te'));
  assert.ok(!/TR-(ta|te)|ಅನುವಾದ/.test(c.$('readingPreview').textContent), 'no old language on screen');
  assert.strictEqual(c.$('targetSel').value, 'ml');
});

test('a language change while the cloud engine is busy cancels the old requests and the slots are free for the new language', async () => {
  const c = await boot({ doc: doc4, cloudMs: 250 }); await analyze(c);
  await choose(c, 'modeSel', 'translate-azure');
  c.$('targetSel').value = 'kn'; c.$('targetSel').dispatchEvent(new c.w.Event('change')); await wait(60);
  c.$('playBtn').click(); await wait(60);
  c.$('targetSel').value = 'ta'; c.$('targetSel').dispatchEvent(new c.w.Event('change'));
  await wait(700);
  assert.match(c.$('readingPreview').textContent, /CL-ta: Page \d/);
  assert.ok(!/CL-kn/.test(c.$('readingPreview').textContent), 'no old language on screen');
  assert.ok(c.calls.cloud.some(x => x.target === 'ta'));
});

/* V4.4.4.5: the person asked for a FRESH START every time the application is opened - saved translations of the last session must NOT come back.
   (Until V4.4.4.4 this test said the opposite: "after a reload the same PDF and language need no translation request".) */
test('V4.4.4.5: FRESH START - after a reload the saved translations of the last session are gone and nothing says "saved"', async () => {
  const { IDBFactory } = require('fake-indexeddb');
  const idb = new IDBFactory();
  const a = await boot({ doc: doc4, idb }); await analyze(a);
  await choose(a, 'targetSel', 'kn'); await wait(500);
  assert.ok(a.calls.translate.length >= 1); assert.match(a.$('readingPreview').textContent, /ಅನುವಾದ: Page 1/);
  const b = await boot({ doc: doc4, idb }); await wait(200);                        // "reload": a new page, the same database
  assert.ok(b.calls.fetched.includes('/api/v1/page-cache'), 'the page cache on the hard drive is emptied too');
  await analyze(b); await choose(b, 'targetSel', 'kn'); await wait(400);
  assert.ok(b.calls.translate.length >= 1, 'the page is translated afresh');
  assert.match(b.$('readingPreview').textContent, /ಅನುವಾದ: Page 1/);
  assert.ok(!/saved/.test(b.$('transTag').textContent), 'not taken from the last session');
  assert.ok(!/saved/.test(b.$('flowInfo').textContent));
});

test('going back to a language already translated in this session is instant (no new request)', async () => {
  const c = await boot({ doc: doc4 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await wait(100);
  const n = c.calls.translate.length;
  await choose(c, 'targetSel', 'ta'); await wait(100);
  await choose(c, 'targetSel', 'kn'); await wait(100);
  assert.ok(c.calls.translate.filter(t => t.target === 'kn').length === 1, 'kn translated once: ' + c.calls.translate.filter(t => t.target === 'kn').length);
  assert.match(c.$('readingPreview').textContent, /ಅನುವಾದ: Page 1/);
});

test('cloud modes use more parallel slots than Edge, bounded and adaptive', async () => {
  const c = await boot({ doc: bigDoc(8), cloudMs: 60 }); await analyze(c);
  await choose(c, 'modeSel', 'translate-azure'); await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(600);
  assert.ok(c.calls.cloudMax >= 2 && c.calls.cloudMax <= 5, 'cloud parallelism: ' + c.calls.cloudMax);
});


/* ---------------------------------------------------------------- junk (legacy-font) pages: hidden, read by picture */
const junkDoc = () => ({ documentId: 'junk', fileName: 'old-kannada.pdf', totalPages: 5, readablePages: 2, detectedLanguage: 'en', truncated: false, extractedChars: 120,
  skippedContent: ['3 page(s) use an old non-Unicode font (legacy Nudi/Baraha-type fonts): their text layer is junk, so it is not shown or read. Press "Read by picture (OCR)" to read these pages from their image (language kan)'],
  pages: [1, 2, 3, 4, 5].map(n => (n === 2 || n === 4 || n === 5)
    ? { sequence: n, readable: false, blocks: [{ type: 'GARBLED_FONT', content: 'kan' }] }
    : { sequence: n, readable: true, blocks: [{ type: 'TEXT', content: `Clean page ${n}. Trees give us shade.` }] }) });
const gotoLink = async (c, n) => { [...c.d.querySelectorAll('#pageLinks button')].find(b => b.textContent === String(n)).click(); await wait(60); };

test('a junk page shows a calm card - never the junk - and the JSON preview leaves it out', async () => {
  const c = await boot({ doc: junkDoc() }); await analyze(c); await wait(60);
  assert.ok(!/GARBLED|[\u00C0-\u00FF\u25A1]/.test(c.$('jsonContainer').textContent), 'no junk in the JSON preview');
  assert.match(c.$('jsonContainer').textContent, /Clean page 1/); assert.ok(!/page": 2/.test(c.$('jsonContainer').textContent));
  await gotoLink(c, 2);
  assert.match(c.$('origPanel').textContent, /cannot be shown as text/); assert.match(c.$('origPanel').textContent, /Read this page by picture/);
  assert.strictEqual(c.$('ocrLangSel').value, 'kan', 'language taken from the junk analysis');
  assert.match(c.$('ocrAllBtn').textContent, /Read all 3 such pages/);
  assert.match(c.$('readingPreview').textContent, /Nothing to read yet/);
  assert.match(c.$('skipInfo').textContent, /text layer is junk/);
  assert.match(c.$('ocrBanner').textContent, /Read 3 pages by picture/);     // V5.3.3.1: no "junk" in the label
});

test('reading ONE junk page by picture: the PDF page goes to the server, the text becomes the page', async () => {
  const c = await boot({ doc: junkDoc() }); await analyze(c); await gotoLink(c, 2);
  c.$('ocrPageBtn').click(); await wait(150);
  assert.deepStrictEqual(c.calls.ocr, [{ page: '2', lang: 'kan', file: 'a.pdf' }]);
  assert.match(c.$('origPanel').textContent, /\u0CB8\u0CC2\u0CB0\u0CCD\u0CAF/); assert.ok(!/cannot be shown/.test(c.$('origPanel').textContent));
  assert.strictEqual(c.$('notice').hidden, true);
  assert.ok(c.d.querySelectorAll('#pageLinks button.dim').length === 2, 'two junk pages are left');
  assert.match(c.$('ocrBanner').textContent, /Read 2 pages by picture/);
});

test('a language chosen in the card is what the server is asked to read', async () => {
  const c = await boot({ doc: junkDoc() }); await analyze(c); await gotoLink(c, 4);
  c.$('ocrLangSel').value = 'tam'; c.$('ocrPageBtn').click(); await wait(120);
  assert.strictEqual(c.calls.ocr[0].lang, 'tam'); assert.strictEqual(c.calls.ocr[0].page, '4');
});

test('Read all junk pages in the background: ONE job, pages appear as they are read, status and finish message', async () => {
  const c = await boot({ doc: junkDoc() }); await analyze(c); await gotoLink(c, 2);
  c.$('ocrAllBtn').click(); await wait(2600);
  assert.deepStrictEqual(c.calls.ocrJob, { pages: '2,4,5', lang: 'kan', file: 'a.pdf' });
  assert.ok(c.calls.ocrPolls >= 2);
  assert.match(c.$('bgProgress').textContent, /Finished: 3 page\(s\) read by picture/); assert.match(c.$('bgProgress').textContent.length ? 'ok' : '', /ok/);
  assert.strictEqual(c.d.querySelectorAll('#pageLinks button.dim').length, 0, 'no junk page left');
  assert.ok(!/old non-Unicode font/.test(c.$('skipInfo').textContent), 'the warning goes away');
  assert.strictEqual(c.$('ocrBanner').textContent, '');
  await gotoLink(c, 4); assert.match(c.$('origPanel').textContent, /job read page 4/);
});

test('the banner button reads the junk pages without finding a page first', async () => {
  const c = await boot({ doc: junkDoc() }); await analyze(c); await wait(60);
  c.$('ocrBannerBtn').click(); await wait(2600);
  assert.strictEqual(c.calls.ocrJob.pages, '2,4,5');
});

test('language service not running: a readable card with the steps, the button works again afterwards', async () => {
  const c = await boot({ doc: junkDoc(), ocrOffline: true }); await analyze(c); await gotoLink(c, 2);
  c.$('ocrPageBtn').click(); await wait(150);
  assert.match(c.$('notice').textContent, /language service is not running/); assert.match(c.$('notice').textContent, /LANG_SERVICE_OFFLINE/);
  assert.strictEqual(c.$('ocrPageBtn').disabled, false, 'the button can be pressed again');
  assert.match(c.$('origPanel').textContent, /cannot be shown as text/, 'the page still shows the calm card, not junk');
});

test('a picture with no text at all is explained and the page stays hidden', async () => {
  const c = await boot({ doc: junkDoc(), ocrEmpty: true }); await analyze(c); await gotoLink(c, 2);
  c.$('ocrPageBtn').click(); await wait(150);
  assert.match(c.$('notice').textContent, /No text was found/); assert.match(c.$('origPanel').textContent, /cannot be shown as text/);
});

test('low dictionary confidence is flagged but the text is still used', async () => {
  const c = await boot({ doc: junkDoc(), ocrLow: true }); await analyze(c); await gotoLink(c, 2);
  c.$('ocrPageBtn').click(); await wait(150);
  assert.match(c.$('transTag').textContent, /low confidence/);
});

test('a PDF without junk pages shows no OCR banner', async () => {
  const c = await boot({ doc: doc4 }); await analyze(c); await wait(60);
  assert.strictEqual(c.$('ocrBanner').textContent, '');
});


/* ---------------------------------------------------------------- V4.4: instant cloud -> Edge switch, text follows the voice */
const SENT = k => `Sentence number ${k} tells the children a short and friendly story about trees, rivers and the warm sun in the village.`;
const longDoc = { documentId: 'long', fileName: 'long.pdf', totalPages: 2, readablePages: 2, detectedLanguage: 'en', truncated: false, extractedChars: 3000, skippedContent: [],
  pages: [1, 2].map(p => ({ sequence: p, readable: true, blocks: [{ type: 'TEXT', content: Array.from({ length: 8 }, (_, k) => SENT(p * 10 + k)).join(' ') }] })) };
const ESx = require('../src/main/resources/static/js/speech.js');

test('V4.4 cloud voice refused in the MIDDLE of a page: the Edge voice continues from the SAME piece, nothing repeated from the start', async () => {
  const c = await boot({ doc: longDoc, ttsFailFrom: 1 }); await analyze(c);
  await choose(c, 'targetSel', 'orig'); await choose(c, 'ttsSel', 'sarvam');
  c.$('playBtn').click(); await wait(700);
  const pieces = ESx.chunkText(longDoc.pages[0].blocks[0].content, 220);
  assert.ok(pieces.length >= 3, 'test page has several pieces');
  assert.ok(c.audios.length >= 1, 'the first piece was played by the cloud voice');
  assert.ok(c.spoken.length >= 1, 'Edge took over');
  assert.strictEqual(c.spoken[0].text, pieces[1], 'Edge starts at the piece the cloud could not play (piece 1), not at piece 0');
  assert.match(c.$('notice').textContent, /continues from the same sentence/);
  assert.deepStrictEqual(c.spoken.slice(0, pieces.length - 1).map(u => u.text), pieces.slice(1), 'the rest of the page is read, in order, without a gap');
});

test('V4.4 after a refusal the cloud is NOT asked again (circuit open): the next Play goes straight to Edge', async () => {
  const c = await boot({ doc: longDoc, ttsFails: true }); await analyze(c);
  await choose(c, 'targetSel', 'orig'); await choose(c, 'ttsSel', 'sarvam');
  c.$('playBtn').click(); await wait(400);
  const asked = c.calls.tts.length;
  assert.ok(asked >= 1 && c.spoken.length >= 1);
  c.$('stopBtn') ? c.$('stopBtn').click() : c.$('playBtn').click(); await wait(80);
  c.$('playBtn').click(); await wait(400);
  assert.strictEqual(c.calls.tts.length, asked, 'no new cloud request while the breaker is open');
  assert.match(c.$('voiceInfo').textContent, /Cloud voice paused \(CLOUD_KEY_MISSING\)/);
});

test('V4.4 the server breaker says EDGE: no cloud request at all, the Edge voice speaks from the first piece', async () => {
  const c = await boot({ doc: longDoc, voiceBreaker: { provider: 'EDGE', epoch: 3, reason: 'CLOUD_RATE_LIMIT', retryInSeconds: 240 } }); await analyze(c);
  await choose(c, 'targetSel', 'orig'); await choose(c, 'ttsSel', 'sarvam');
  c.$('playBtn').click(); await wait(400);
  assert.strictEqual(c.calls.tts.length, 0);
  assert.ok(c.spoken.length >= 1);
});

test('V4.4 the highlighted piece is scrolled into the middle of the box; scrolling by hand pauses following, the button resumes it', async () => {
  const c = await boot({ doc: longDoc }); await analyze(c);
  await choose(c, 'targetSel', 'orig');
  const box = c.$('readingPreview'), scrolls = [];
  Object.defineProperty(box, 'scrollHeight', { value: 2000, configurable: true });
  Object.defineProperty(box, 'clientHeight', { value: 200, configurable: true });
  box.scrollTo = o => scrolls.push(o);
  c.$('playBtn').click(); await wait(300);
  assert.ok(scrolls.length >= 1, 'followed the voice');
  assert.ok(scrolls.every(o => o.behavior === 'smooth'));
  box.dispatchEvent(new c.w.Event('wheel'));
  assert.strictEqual(c.$('followBtn').hidden, false, '"Back to reading" is offered');
  const n = scrolls.length; await wait(150);
  assert.strictEqual(scrolls.length, n, 'no automatic scrolling while the child scrolls');
  c.$('followBtn').click(); await wait(80);
  assert.strictEqual(c.$('followBtn').hidden, true);
});

test('V4.4 clicking a piece of the text makes the voice read from that piece; Resume continues from the same sentence', async () => {
  const c = await boot({ doc: longDoc }); await analyze(c);
  await choose(c, 'targetSel', 'orig');
  c.$('playBtn').click(); await wait(120);
  const pieces = ESx.chunkText(longDoc.pages[0].blocks[0].content, 220);
  const spans = c.$('readingPreview').querySelectorAll('.chunk');
  assert.ok(spans.length >= 3);
  const before = c.spoken.length;
  spans[2].dispatchEvent(new c.w.MouseEvent('click', { bubbles: true })); await wait(200);
  assert.strictEqual(c.spoken[before].text, pieces[2], 'the voice jumped to the clicked piece');
  c.$('playBtn').click(); await wait(60);                           // pause
  const at = c.spoken.length;
  c.$('playBtn').click(); await wait(120);                          // resume
  assert.notStrictEqual(c.spoken[at].text, pieces[0], 'Resume does not start the page again');
});


/* ---------------------------------------------------------------- V4.4.1: Analyze never stuck, games always reachable */
test('V4.4.1 a queue that never picks the job up (RabbitMQ without a worker) no longer hangs Analyze: it reads the PDF directly', async () => {
  const c = await boot({ jobs: { rabbitmqEnabled: true, asyncThresholdMb: 8 }, jobStuck: true });
  c.w.PDFVOICE_QUEUE_STALL_MS = 300;
  await analyze(c);
  assert.strictEqual(c.$('analyzeBtn').disabled, false, 'clickable while reading');
  assert.strictEqual(c.$('analyzeBtn').textContent, 'Reading...');
  await wait(1700);
  assert.strictEqual(c.calls.syncPosted, 1, 'fell back to the direct reading');
  assert.strictEqual(c.$('analyzeBtn').textContent, 'Analyze');
  assert.ok(c.$('readingPreview').textContent.length > 0, 'the document is shown');
});

test('V4.4.1 the queue answers 503 (RabbitMQ down): the PDF is read directly at once', async () => {
  const c = await boot({ jobs: { rabbitmqEnabled: true, asyncThresholdMb: 8 }, queueDown: true });
  await analyze(c); await wait(150);
  assert.strictEqual(c.calls.syncPosted, 1);
  assert.strictEqual(c.$('analyzeBtn').textContent, 'Analyze');
});

test('V4.4.1 clicking Analyze again while reading starts over; the older reading can never overwrite the newer one', async () => {
  const c = await boot({ jobs: { rabbitmqEnabled: true, asyncThresholdMb: 8 }, jobStuck: true });
  c.w.PDFVOICE_QUEUE_STALL_MS = 60000;
  await analyze(c);
  assert.strictEqual(c.calls.jobsPosted, 1);
  c.$('analyzeBtn').click(); await wait(80);
  assert.strictEqual(c.calls.jobsPosted, 2, 'the second click was accepted');
});

test('V4.4.1 choosing a file marks Analyze as ready', async () => {
  const c = await boot();
  Object.defineProperty(c.$('pdfFile'), 'files', { value: [new c.w.File(['%PDF'], 'b.pdf')], configurable: true });
  c.$('pdfFile').dispatchEvent(new c.w.Event('change'));
  assert.ok(c.$('analyzeBtn').classList.contains('ready'));
  assert.strictEqual(c.$('analyzeBtn').disabled, false);
});

test('V4.4.1 a game opens nearly full-window with Full screen + Close, the drop-down lets go of the keys, Esc closes', async () => {
  const c = await boot(); await wait(150);
  const sel = c.$('gamesSel'); const opt = [...sel.querySelectorAll('option')].find(o => o.value && o.value !== '__recommend');
  assert.ok(opt, 'games listed');
  sel.focus(); sel.value = opt.value; sel.dispatchEvent(new c.w.Event('change')); await wait(50);
  assert.ok(c.$('gm-modal').classList.contains('open'));
  assert.ok(c.$('gm-full') && c.$('gm-close'), 'Full screen and Close are on the title bar');
  assert.notStrictEqual(c.w.document.activeElement, sel, 'the drop-down no longer has the keyboard');
  assert.ok(c.w.document.body.classList.contains('gm-open'));
  assert.match(c.$('gm-box').querySelector('iframe').getAttribute('allow'), /fullscreen/);
  c.w.document.dispatchEvent(new c.w.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.ok(!c.$('gm-modal').classList.contains('open'));
  assert.ok(!c.w.document.body.classList.contains('gm-open'));
});

test('V4.4.1 pop-out windows always fit inside the visible screen (no part below the taskbar)', () => {
  const S = require('../src/main/resources/static/school/school-common.js');
  const laptop = { width: 1366, height: 768, availWidth: 1366, availHeight: 728, availLeft: 0, availTop: 0 };
  const f = S.popoutFeatures(980, 820, laptop);
  assert.ok(f.top + f.height + 70 <= 728, 'bottom stays above the taskbar: ' + JSON.stringify(f));
  assert.ok(f.left >= 0 && f.left + f.width <= 1366);
  const big = S.popoutFeatures(980, 820, { availWidth: 2560, availHeight: 1400, availLeft: 1920, availTop: 0 });
  assert.deepStrictEqual([big.width, big.height], [980, 820], 'big screens keep the requested size');
  assert.ok(big.left >= 1920, 'second monitor respected');
  assert.match(f.text, /resizable=yes/);
});


test('V4.4.2: Sarvam Bulbul v3 without a key on the server - the page says so at once and the Edge voice reads (no cloud request is made)', async () => {
  const c = await boot({ cloudKey: false }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await choose(c, 'ttsSel', 'sarvam'); await wait(200);
  assert.match(c.$('voiceInfo').textContent, /not activated.*cloud-secret\.properties/);
  assert.strictEqual(c.$('notice').hidden, false, 'a warning explains how to switch Sarvam on');
  c.$('playBtn').click(); await wait(400);
  assert.ok(c.spoken.length >= 1, 'the Edge voice reads');
});


/* ------------------------------------------------------------------------------------------------ V4.4.3: Tulu, Sanskrit, Konkani, Arabic, Persian (+ Marathi PDFs) */
const mk = (lang, texts) => ({ documentId: 'doc-' + lang, fileName: lang + '.pdf', totalPages: texts.length, readablePages: texts.length, detectedLanguage: lang, truncated: false, extractedChars: 200, skippedContent: [],
  pages: texts.map((t, i) => ({ sequence: i + 1, readable: true, blocks: [{ type: 'TEXT', content: t }] })) });
const MARATHI = '\u092E\u093E\u091D\u093E \u0926\u0947\u0936 \u092D\u093E\u0930\u0924 \u0906\u0939\u0947 \u0906\u0923\u093F \u092E\u0932\u093E \u092E\u093E\u091D\u094D\u092F\u093E \u0926\u0947\u0936\u093E\u091A\u093E \u0916\u0942\u092A \u0905\u092D\u093F\u092E\u093E\u0928 \u0906\u0939\u0947 \u0936\u093E\u0933\u093E \u0906\u0935\u0921\u0924\u0947.';
const ARABIC = '\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0647\u064A \u0644\u063A\u0629 \u062C\u0645\u064A\u0644\u0629 \u0641\u064A \u0627\u0644\u0639\u0627\u0644\u0645 \u0648\u0647\u064A \u0644\u063A\u0629 \u0627\u0644\u0642\u0631\u0622\u0646 \u0627\u0644\u0643\u0631\u064A\u0645.';
const PERSIAN = '\u0627\u06CC\u0646 \u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u0627\u0633\u062A \u06A9\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0646\u0648\u0634\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A.';
const SANSKRIT = '\u0927\u0930\u094D\u092E\u0915\u094D\u0937\u0947\u0924\u094D\u0930\u0947 \u0915\u0941\u0930\u0941\u0915\u094D\u0937\u0947\u0924\u094D\u0930\u0947 \u0938\u092E\u0935\u0947\u0924\u093E \u092F\u0941\u092F\u0941\u0924\u094D\u0938\u0935\u0903 \u0964\n\u092E\u093E\u092E\u0915\u093E\u0903 \u092A\u093E\u0923\u094D\u0921\u0935\u093E\u0936\u094D\u091A\u0948\u0935 \u0915\u093F\u092E\u0915\u0941\u0930\u094D\u0935\u0924 \u0938\u091E\u094D\u091C\u092F \u0965';

test('V4.4.3: the five new languages are in the list and the nine existing ones are untouched', async () => {
  const c = await boot();
  const values = [...c.$('targetSel').querySelectorAll('option')].map(o => o.value);
  for (const code of ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'en', 'es', 'fr']) assert.ok(values.includes(code), code + ' is still there');
  for (const code of ['tcy', 'sa', 'kok', 'ar', 'fa']) assert.ok(values.includes(code), code + ' is new');
  const grp = [...c.$('targetSel').querySelectorAll('optgroup')].map(g => g.label);
  assert.ok(grp.includes('South Indian Languages') && grp.some(l => /Coastal/.test(l)));
});

test('V4.4.3: Tulu - translated by the Coastal Language service, shown in the Kannada script and read by the Kannada (India) voice', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'tcy');
  c.$('playBtn').click(); await wait(600);
  assert.ok(c.calls.coastal && c.calls.coastal.length >= 1, 'the coastal service was asked');
  assert.strictEqual(c.calls.coastal[0].target, 'tcy'); assert.strictEqual(c.calls.coastal[0].source, 'en');
  assert.strictEqual(c.calls.translate.length, 0, 'the old translate API is not used for Tulu');
  assert.match(c.$('readingPreview').textContent, /CO-tcy/);
  assert.ok(c.spoken.length >= 1); assert.strictEqual(c.spoken[0].voice.lang, 'kn-IN', 'Indian accent only');
});

test('V4.4.3: Arabic target - Edge translates on this PC when it can, else the service does; the voice is the Urdu (India) voice, text runs right to left', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'ar'); await wait(200);
  assert.ok(!c.calls.coastal || c.calls.coastal.length === 0, 'Edge had the model: no service call');
  const d = await boot({ edgeUnavailable: ['en>ar'] }); await analyze(d);
  await choose(d, 'targetSel', 'ar'); await wait(300);
  assert.ok(d.calls.coastal && d.calls.coastal[0].target === 'ar', 'no Edge model: the service translates');
  assert.strictEqual(d.$('readingPreview').getAttribute('dir'), 'rtl');
  d.$('playBtn').click(); await wait(500);
  assert.strictEqual(d.spoken[0].voice.lang, 'ur-IN', 'never an Arabian voice');
});

test('V4.4.3: an Arabic PDF is read as Arabic - Urdu (India) voice, right to left; a Persian PDF likewise', async () => {
  for (const [lang, text] of [['ar', ARABIC], ['fa', PERSIAN]]) {
    const c = await boot({ doc: mk(lang, [text, text + ' 2']) }); await analyze(c);
    assert.strictEqual(c.$('origPanel').getAttribute('dir'), 'rtl', lang);
    assert.ok(c.$('coastalBar').hidden === false, 'the control bar is there for a loaded PDF');
    c.$('playBtn').click(); await wait(500);
    assert.strictEqual(c.spoken[0].voice.lang, lang === 'fa' ? 'fa-IR' : 'ur-IN', lang + ' voice');      // V4.4.4.4.2: Persian has its own voice (Shamma - Persian (India)); Arabic keeps the Urdu (India) voice
    assert.ok(c.spoken[0].text.includes(text.slice(0, 8)), 'the real text is spoken');
  }
});

test('V4.4.3: an old server that calls an Arabic PDF "Urdu" is corrected from the letters; a real Urdu PDF stays Urdu', async () => {
  const urdu = '\u06CC\u06C1 \u0627\u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u06C1\u06D2 \u062C\u0648 \u0628\u0686\u0648\u06BA \u06A9\u06D2 \u0644\u06CC\u06D2 \u0644\u06A9\u06BE\u06CC \u06AF\u0626\u06CC \u06C1\u06D2';
  const a = await boot({ doc: mk('ur', [ARABIC, ARABIC + ' 2']) }); await analyze(a);
  assert.strictEqual(a.$('origPanel').getAttribute('dir'), 'rtl', 'now Arabic');
  const u = await boot({ doc: mk('ur', [urdu, urdu + ' 2']) }); await analyze(u);
  assert.strictEqual(u.$('origPanel').getAttribute('dir'), null, 'Urdu keeps its old behaviour');
});

test('V4.4.3: Marathi PDF - analysed, read by the Marathi (India) voice and translated like before', async () => {
  const c = await boot({ doc: mk('mr', [MARATHI, MARATHI + ' 2']) }); await analyze(c);
  assert.match(c.$('origPanel').textContent, /\u092E\u093E\u091D\u093E/);
  assert.strictEqual(c.$('coastalSuggest').textContent, '', 'no Sanskrit / Konkani guess for ordinary Marathi');
  c.$('playBtn').click(); await wait(500);
  assert.strictEqual(c.spoken[0].voice.lang, 'mr-IN');
  c.$('stopBtn').click();
  await choose(c, 'targetSel', 'kn'); await wait(300);
  assert.ok(c.calls.coastal === undefined, 'Marathi -> Kannada does not involve the coastal service');
});

/* V5.3 round 3: Sanskrit is shown in DEVANAGARI by default (its standard script, like its chip) and read by the Hindi voice; Kannada letters + Kannada voice on request.
   OLD V4.4.3 test (Kannada script by default) kept as a comment:
   test('V4.4.3: Sanskrit PDF - suggested from the verse marks, shown in the Kannada script by default, Hindi voice + Devanagari on request', async () => {
     const c = await boot({ doc: mk('hi', [SANSKRIT, SANSKRIT + ' ']) }); await analyze(c);
     assert.match(c.$('coastalSuggest').textContent, /looks like Sanskrit/);
     c.$('coastalUseBtn').click(); await wait(200);
     assert.strictEqual(c.$('coastalDocSel').value, 'sa');
     assert.match(c.$('readingPreview').textContent, /\u0CA7\u0CB0\u0CCD\u0CAE/, 'Kannada script: the same letters, in the script the children know');
     assert.match(c.$('origPanel').textContent, /\u0927\u0930\u094D\u092E/, 'the original panel keeps the PDF as it is');
     c.$('playBtn').click(); await wait(500);
     assert.strictEqual(c.spoken[0].voice.lang, 'kn-IN');
     c.$('stopBtn').click();
     await choose(c, 'coastalScriptSel', 'deva'); await wait(150);
     assert.match(c.$('readingPreview').textContent, /\u0927\u0930\u094D\u092E/);
     c.$('playBtn').click(); await wait(500);
     assert.strictEqual(c.spoken[c.spoken.length - 1].voice.lang, 'hi-IN');
   });
   */
test('V5.3: Sanskrit PDF - suggested from the verse marks, shown in Devanagari by default (Hindi voice), Kannada script + Kannada voice on request', async () => {
  const c = await boot({ doc: mk('hi', [SANSKRIT, SANSKRIT + ' ']) }); await analyze(c);
  assert.match(c.$('coastalSuggest').textContent, /looks like Sanskrit/);
  c.$('coastalUseBtn').click(); await wait(200);
  assert.strictEqual(c.$('coastalDocSel').value, 'sa');
  assert.match(c.$('readingPreview').textContent, /\u0927\u0930\u094D\u092E/, 'Devanagari: the script of the chip');
  assert.match(c.$('origPanel').textContent, /\u0927\u0930\u094D\u092E/, 'the original panel keeps the PDF as it is');
  c.$('playBtn').click(); await wait(500);
  assert.strictEqual(c.spoken[0].voice.lang, 'hi-IN');
  c.$('stopBtn').click();
  await choose(c, 'coastalScriptSel', 'knda'); await wait(150);
  assert.match(c.$('readingPreview').textContent, /\u0CA7\u0CB0\u0CCD\u0CAE/);
  c.$('playBtn').click(); await wait(500);
  assert.strictEqual(c.spoken[c.spoken.length - 1].voice.lang, 'kn-IN');
});

test('V4.4.3: Konkani and Tulu can be chosen as the language of a PDF; Konkani then reads with the Kannada or Marathi voice', async () => {
  const c = await boot({ doc: mk('mr', [MARATHI, MARATHI + ' 2']) }); await analyze(c);
  await choose(c, 'coastalDocSel', 'kok'); await wait(200);
  c.$('playBtn').click(); await wait(500);
  assert.strictEqual(c.spoken[0].voice.lang, 'kn-IN', 'South Canara default: Kannada script + Kannada voice');
  c.$('stopBtn').click();
  await choose(c, 'coastalScriptSel', 'deva');
  c.$('playBtn').click(); await wait(500);
  assert.strictEqual(c.spoken[c.spoken.length - 1].voice.lang, 'mr-IN');
  c.$('stopBtn').click();
  await choose(c, 'coastalDocSel', ''); await wait(150);
  c.$('playBtn').click(); await wait(500);
  assert.strictEqual(c.spoken[c.spoken.length - 1].voice.lang, 'mr-IN', 'back to the detected language (Marathi)');
});

test('V4.4.3: translating a Sanskrit PDF into English goes to the Coastal Language service with source "sa"', async () => {
  const c = await boot({ doc: mk('hi', [SANSKRIT, SANSKRIT + ' ']) }); await analyze(c);
  await choose(c, 'coastalDocSel', 'sa');
  await choose(c, 'targetSel', 'en'); await wait(300);
  assert.ok(c.calls.coastal && c.calls.coastal[0].source === 'sa' && c.calls.coastal[0].target === 'en');
});

test('V4.4.3: when the Coastal Language service is not running the page says so and keeps reading the original', async () => {
  const c = await boot({ coastalDown: true }); await analyze(c);
  await choose(c, 'targetSel', 'sa'); await wait(500);
  assert.match(c.$('transTag').textContent, /original \(not translated\)/);
  assert.match(c.$('readingPreview').textContent, /Good morning children/, 'the original text is shown and read instead');
  c.$('playBtn').click(); await wait(500);
  assert.ok(c.spoken.length >= 1, 'it is read');
  assert.match(c.$('notice').textContent, /Coastal Language service|Start it with ApplicationRun\.bat/);
});

test('V4.4.3: "Translate all pages in background" for a coastal language works without a cloud mode - ONE batch call, translated in parallel by the hub', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'kok');
  c.$('pretransBtn').click(); await wait(800);
  assert.match(c.$('bgProgress').textContent, /Translated 2 of 2 pages/);
  assert.strictEqual(c.calls.coastalBatch.length, 1, 'one request for all remaining pages');
  assert.strictEqual(c.calls.coastalBatch[0].target, 'kok');
});

test('V4.4.3: if the hub cannot take the batch, the pages are translated one after the other', async () => {
  const c = await boot({ batchDown: true }); await analyze(c);
  await choose(c, 'targetSel', 'kok');
  c.$('pretransBtn').click(); await wait(1000);
  assert.match(c.$('bgProgress').textContent, /Translated 2 of 2 pages/);
  assert.ok(c.calls.coastal.length >= 2);
});


/* ------------------------------------------------------------------------------------------------ V4.4.4: files of the nine languages -> any other language; Auto mode; file types */
const KN = '\u0CA8\u0CAE\u0CB8\u0CCD\u0C95\u0CBE\u0CB0 \u0CAE\u0C95\u0CCD\u0C95\u0CB3\u0CC7. \u0C87\u0C82\u0CA6\u0CC1 \u0CA8\u0CBE\u0CB5\u0CC1 \u0CAE\u0CB0\u0C97\u0CB3 \u0CAC\u0C97\u0CCD\u0C97\u0CC6 \u0C95\u0CB2\u0CBF\u0CAF\u0CCB\u0CA3.';
const TA = '\u0BB5\u0BA3\u0B95\u0BCD\u0B95\u0BAE\u0BCD \u0B95\u0BC1\u0BB4\u0BA8\u0BCD\u0BA4\u0BC8\u0B95\u0BB3\u0BC7. \u0B87\u0BA9\u0BCD\u0BB1\u0BC1 \u0BA8\u0BBE\u0BAE\u0BCD \u0BAE\u0BB0\u0B99\u0BCD\u0B95\u0BB3\u0BC8\u0BAA\u0BCD \u0BAA\u0BB1\u0BCD\u0BB1\u0BBF \u0B95\u0BB1\u0BCD\u0BAA\u0BCB\u0BAE\u0BCD.';
const ML = '\u0D28\u0D2E\u0D38\u0D4D\u0D15\u0D3E\u0D30\u0D02 \u0D15\u0D41\u0D1F\u0D4D\u0D1F\u0D3F\u0D15\u0D33\u0D47. \u0D07\u0D28\u0D4D\u0D28\u0D4D \u0D28\u0D2E\u0D41\u0D15\u0D4D\u0D15\u0D4D \u0D2E\u0D30\u0D19\u0D4D\u0D19\u0D33\u0D46\u0D15\u0D4D\u0D15\u0D41\u0D31\u0D3F\u0D1A\u0D4D\u0D1A\u0D4D \u0D2A\u0D20\u0D3F\u0D15\u0D4D\u0D15\u0D3E\u0D02.';
const SPANISH = 'Buenos d\u00EDas, ni\u00F1os. Hoy aprendemos sobre los \u00E1rboles. Los \u00E1rboles nos dan sombra y frutos. Debemos protegerlos.';
const FRENCH = "Bonjour les enfants. Aujourd'hui nous apprenons sur les arbres. Les arbres nous donnent de l'ombre et des fruits. Nous devons les prot\u00E9ger.";

test('V4.4.4: the file chooser accepts PDF, Word (.docx), RTF and TXT', async () => {
  const c = await boot();
  const accept = c.$('pdfFile').getAttribute('accept');
  for (const x of ['.pdf', '.docx', '.rtf', '.txt']) assert.ok(accept.includes(x), x);
  assert.match(c.$('pdfFile').title, /Word/);
});

test('V4.4.4: Kannada text -> Tamil voice, Tamil -> Urdu, Malayalam -> Hindi: a file in one language is translated to another and read by THAT language\'s voice (Auto mode, Edge on this PC)', async () => {
  const cases = [[KN, 'kn', 'ta', 'ta-IN'], [TA, 'ta', 'ur', 'ur-IN'], [ML, 'ml', 'hi', 'hi-IN'], [KN, 'kn', 'mr', 'mr-IN']];
  for (const [text, from, to, voice] of cases) {
    const c = await boot({ doc: mk(from, [text, text + ' 2']) }); await analyze(c);
    await choose(c, 'modeSel', 'auto'); await choose(c, 'targetSel', to); await wait(300);
    c.$('playBtn').click(); await wait(700);
    assert.ok(c.spoken.length >= 1, from + ' -> ' + to + ' is spoken');
    assert.strictEqual(c.spoken[0].voice.lang, voice, from + ' text read by the ' + to + ' voice');
    assert.ok(!c.calls.coastal || c.calls.coastal.length === 0, 'Edge on this PC did it (through English when needed): no hub call');
    assert.ok(c.calls.translate.length >= 1 && c.spoken[0].text.startsWith('TR-' + to), 'Edge translated it (the fake Edge writes TR-<language>)');
  }
});

test('V4.4.4: Malayalam text -> French / Spanish voice, Spanish / French text -> Kannada: Auto uses the hub when Edge has no model for the pair', async () => {
  const c = await boot({ doc: mk('ml', [ML, ML + ' 2']), edgeUnavailable: ['ml>fr', 'ml>en', 'en>fr'] }); await analyze(c);
  await choose(c, 'modeSel', 'auto'); await choose(c, 'targetSel', 'fr'); await wait(400);
  assert.ok(c.calls.coastal && c.calls.coastal[0].source === 'ml' && c.calls.coastal[0].target === 'fr', 'the hub translated Malayalam -> French');
  c.$('playBtn').click(); await wait(600);
  assert.strictEqual(c.spoken[0].voice.lang, 'fr-FR', 'V5.3.1: French is read by its own France voice again');
  for (const [lang, text] of [['es', SPANISH], ['fr', FRENCH]]) {
    const d = await boot({ doc: mk(lang, [text, text + ' 2']), edgeUnavailable: [lang + '>kn', lang + '>en'] }); await analyze(d);
    await choose(d, 'modeSel', 'auto'); await choose(d, 'targetSel', 'kn'); await wait(400);
    assert.ok(d.calls.coastal && d.calls.coastal[0].source === lang && d.calls.coastal[0].target === 'kn', lang + ' -> Kannada through the hub');
    d.$('playBtn').click(); await wait(500);
    assert.strictEqual(d.spoken[0].voice.lang, 'kn-IN');
  }
});

test('V4.4.4: Auto - every one of the 90 ordered pairs of the nine languages + English finds a way (Edge, or the hub)', async () => {
  const codes = ['en', 'kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr'];
  const text = { kn: KN, ta: TA, ml: ML, es: SPANISH, fr: FRENCH };
  let n = 0;
  const c = await boot({ edgeUnavailable: [] });                                      // every Edge model is there
  const w = c.w;
  for (const from of codes) for (const to of codes) {
    if (from === to) continue;
    const d = await boot({ doc: mk(from, [text[from] || 'Sample text for the test of this language pair.', 'Second page of the sample text for the pair.']) }); await analyze(d);
    await choose(d, 'modeSel', 'auto'); await choose(d, 'targetSel', to); await wait(120);
    const t = d.$('readingPreview').textContent;
    assert.ok(t.length > 5 && !/could not be translated/.test(d.$('transTag').textContent), from + ' -> ' + to + ': ' + d.$('transTag').textContent);
    n++;
  }
  assert.strictEqual(n, 90);
});

test('V4.4.4: Auto with Edge but no model for the pair and the hub offline: the page says so and reads the original', async () => {
  const c = await boot({ edgeUnavailable: ['kn>ta', 'kn>en'], coastalDown: true, hubDown: true, doc: mk('kn', [KN, KN + ' 2']) }); await analyze(c);
  await choose(c, 'modeSel', 'auto'); await choose(c, 'targetSel', 'ta'); await wait(400);
  assert.match(c.$('transTag').textContent, /original \(not translated\)/);
  assert.match(c.$('engineChip').textContent, /no engine answered/);
});

test('V4.4.4: Auto mode names itself on the engine chip and lists the hub engines that have a key', async () => {
  const c = await boot(); await choose(c, 'modeSel', 'auto'); await wait(150);
  assert.match(c.$('engineChip').textContent, /Auto \(best available\)/);
  assert.match(c.$('engineChip').title, /sarvam, google/);
  const d = await boot({ hubDown: true }); await choose(d, 'modeSel', 'auto'); await wait(150);
  assert.match(d.$('engineChip').title, /language hub .* not running/);
});

test('V4.4.4: the home screen shows the version and the Spring AI version in gold 3D text', async () => {
  const c = await boot(); await wait(100);
  assert.match(c.$('versionBadge').textContent, /Version (4\.4\.4|5\.)/);      // V5: Version 5.0
  assert.ok(c.$('versionBadge').querySelector('.gold-3d'));
  assert.strictEqual(c.$('vbAi').textContent, 'Spring AI 1.1.7');
  assert.match(c.$('vbAi').title, /Ollama/);
});

test('V4.4.4 round 2: an OLD Edge (no Promise.finally, no Translator API) still finishes Analyze - the button returns to "Analyze"', async () => {
  const saved = Promise.prototype.finally;
  try {
    delete Promise.prototype.finally;                          // what Edge Legacy (EdgeHTML 18) is like
    const c = await boot({ engineUp: false }); delete c.w.Promise.prototype.finally;
    await analyze(c); await wait(400);
    assert.strictEqual(c.$('analyzeBtn').textContent, 'Analyze', 'Analyze must not stay on "Reading..."');
    assert.ok(!c.$('analyzeBtn').classList.contains('busy'));
    await choose(c, 'targetSel', 'kn'); await wait(400);
    assert.ok(!/Translating to Kannada/.test(c.$('readingPreview').textContent) || c.$('transTag').textContent !== '', 'the translation step does not hang');
  } finally { Promise.prototype.finally = saved; }
});

test('V4.4.4 round 2: the main screen has the same controls as before (Voice check is beside Entertainment Games, the Analyze row is as before)', async () => {
  const c = await boot();
  assert.strictEqual(c.$('voiceDoctorBtn').parentElement.className, 'gamesbox', 'Voice check sits beside the games drop-down (top right)');
  assert.ok(c.$('voiceDoctorBtn').nextElementSibling === c.$('gamesSel'));
  // V5.2.3 (old: ['pdfFile','analyzeBtn','engineChip','wbLink','selfTestBtn']): the three JSON buttons now follow "Test translation" in the same row
  assert.deepStrictEqual([...c.$('analyzeBtn').parentElement.children].map(e => e.id || e.tagName), ['pdfFile', 'analyzeBtn', 'engineChip', 'wbLink', 'selfTestBtn', 'jsonActions']);
  assert.ok(c.$('analyzeBtn').parentElement.id === 'analyzeRow' && c.$('wbLink'), 'V5: the row has an id and the link has an id (the gold sequence)');
  // V5.2.3 (old: Style and the JSON buttons shared one row): Style is in the drop-down row, the JSON buttons are in the Analyze row
  assert.ok(c.$('jsonTransBtn').closest('#analyzeRow') && !c.$('styleSel'), 'V5.2.3: JSON buttons follow Test translation (V5.3.1: the Style list is gone)');
  assert.ok(!/Check voices/.test('') && !/\uD83D\uDD0A/.test(c.$('voiceDoctorBtn').textContent), 'V5: no speaker icon on Check voices');
});

/* ------------------------------------------------------------------------------------------------ V4.4.4.2 */
test('V4.4.4.2: once a page is translated the rest of the PDF is pulled in by itself, one at a time, the page being read first', async () => {
  const c = await boot({ doc: bigDoc(5), translateMs: 10 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await wait(2500);
  const pages = new Set(c.calls.translate.map(x => (/^Page (\d+)\./.exec(x.text) || [])[1]));
  for (const n of ['1', '2', '3', '4', '5']) assert.ok(pages.has(n), 'page ' + n + ' was pulled in, got ' + [...pages].join(','));
  assert.ok(c.calls.maxParallel <= 1, 'one at a time, got ' + c.calls.maxParallel);
  assert.match(c.$('bgProgress').textContent, /All 5 pages are translated/);
});

/* ------------------------------------------------------------------------------------------------ V4.4.4.3 */
/* V4.4.4.5: reversed on request - "Project still retains last pdf read details ... Project must start fresh each time". (V4.4.4.3 kept the PDF, language and page through a refresh.) */
test('V4.4.4.5: opening the application again does NOT bring the last PDF back - it starts fresh, and what an older version kept is deleted', async () => {
  const { IDBFactory } = require('fake-indexeddb');
  const idb = new IDBFactory(), store = {}, ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  store['pdfvoice.choices'] = JSON.stringify({ targetSel: 'kn', page: 3 });                // left behind by V4.4.4.4
  const a = await boot({ doc: bigDoc(6), idb, ls }); await analyze(a);
  await choose(a, 'targetSel', 'kn'); a.w.document.getElementById('nextBtn').click(); await wait(1200);
  assert.ok(!('pdfvoice.choices' in store), 'the old choices are deleted at start and nothing new is kept');
  const b = await boot({ doc: bigDoc(6), idb, ls }); await wait(1200);                 // the refreshed page: a NEW window, same browser storage
  assert.notStrictEqual(b.$('totalPages').textContent, '6', 'the last file is NOT back');
  assert.ok(!/Welcome back/.test(b.$('status').textContent));
  assert.match(b.$('readingPreview').textContent, /Waiting/);
  assert.ok(!b.calls.translate.length, 'nothing of the last document is translated or read');
});

test('V4.4.4.3: the OCR button glows and the message names it', async () => {
  const garbled = { documentId: 'g1', fileName: 'g.pdf', totalPages: 2, readablePages: 1, detectedLanguage: 'en', truncated: false,
    skippedContent: ['1 page(s) use an old non-Unicode font (legacy Nudi/Baraha-type fonts): their text layer is junk, so it is not shown or read. Press "Read by picture (OCR)" to read these pages from their image'],
    pages: [{ sequence: 1, readable: true, blocks: [{ type: 'TEXT', content: 'Hello there. Good morning.' }] }, { sequence: 2, readable: false, blocks: [{ type: 'GARBLED_FONT', content: 'kan' }] }] };
  const c = await boot({ doc: garbled }); await analyze(c); await wait(100);
  assert.match(c.$('skipInfo').textContent, /GLOWING button/);
  assert.ok(c.$('ocrBannerBtn').classList.contains('ocr-glow'));
});

/* ------------------------------------------------------------------------------------------------ V4.4.4.3 update: page jumps, hard-drive page cache, voice link */
const jump = async (c, pageNo, ms = 0) => { c.$('progressBar').value = pageNo; c.$('progressBar').dispatchEvent(new c.w.Event('change')); if (ms) await wait(ms); };
const pagesAsked = (c, from) => c.calls.translate.slice(from).map(x => +(/^Page (\d+)\./.exec(x.text) || [])[1]);

test('V4.4.4.3 update: a page chosen at random is translated FIRST - pages chosen a moment ago and the background page are paused, not waited for', async () => {
  const c = await boot({ doc: bigDoc(50), translateMs: 120 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await wait(500);                       // page 1 is in, the background pull is busy with the next pages
  const before = c.calls.translate.length;
  await jump(c, 10, 15); await jump(c, 20, 15); await jump(c, 30, 15); await jump(c, 40);
  await wait(330);
  const asked = pagesAsked(c, before);
  assert.strictEqual(asked.filter(p => p >= 10)[0], 40, 'page 40 is the first of the chosen pages to be translated (10, 20, 30 used to be finished first), got ' + asked.join(','));
  assert.match(c.$('transTag').textContent, /Kannada/, 'page 40 is on screen in Kannada well inside the time one page used to wait for three others');
  assert.ok((c.calls.aborted || 0) >= 1, 'the running background / stale page was paused through its abort signal');
  assert.ok(c.calls.maxParallel <= 1, 'Edge is still asked one translation at a time, got ' + c.calls.maxParallel);
  await wait(700);
  const after = pagesAsked(c, before).filter(p => p !== 40 && p > 9);
  assert.deepStrictEqual(after.slice(0, 3), [41, 42, 43], 'the background then works FORWARD from the page being read, got ' + after.join(','));
  await jump(c, 42, 60);
  assert.match(c.$('readingPreview').textContent, /Page 42\./, 'a forward page that is already in shows at once');
  assert.match(c.$('transTag').textContent, /Kannada/);
});

test('V4.4.4.3 update: every page is still pulled in after jumps (paused pages come round again)', async () => {
  const c = await boot({ doc: bigDoc(8), translateMs: 25 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await wait(120);
  await jump(c, 6, 40); await jump(c, 3, 40); await wait(2500);
  const got = new Set(pagesAsked(c, 0));
  for (let n = 1; n <= 8; n++) assert.ok(got.has(n), 'page ' + n + ' is in, got ' + [...got].join(','));
  assert.match(c.$('bgProgress').textContent, /All 8 pages/);
});

test('V4.4.4.3 update: pages kept on the hard drive come back with ONE request and a random page shows without translating again', async () => {
  const c = await boot({ doc: bigDoc(50), translateMs: 60 });
  const orig = c.w.fetch, gets = [], puts = [];
  c.w.fetch = async (url, init = {}) => {
    if (!String(url).startsWith('/api/v1/page-cache/')) return orig(url, init);
    if ((init.method || 'GET') === 'PUT') { puts.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200, text: async () => '{"kept":true}' }; }
    gets.push(url);
    return { ok: true, status: 200, text: async () => JSON.stringify({ pages: { 39: { text: 'DISK page forty', same: false, engine: 'edge-translator' } } }) };
  };
  await analyze(c); await choose(c, 'targetSel', 'kn'); await wait(300);
  await jump(c, 40, 80);
  assert.match(c.$('readingPreview').textContent, /DISK page forty/, 'the page from the hard drive is shown');
  assert.match(c.$('transTag').textContent, /saved/);
  assert.ok(!pagesAsked(c, 0).includes(40), 'page 40 was not translated again');
  assert.strictEqual(new Set(gets).size, 1, 'one request per PDF + language, got ' + gets.join(' '));
  assert.ok(/^\/api\/v1\/page-cache\/[A-Za-z0-9._-]+$/.test(gets[0]), 'a safe folder name: ' + gets[0]);
  assert.ok(puts.some(p => /\/0$/.test(p.url) && /^ಅನುವಾದ/.test(p.body.text)), 'a freshly translated page is written to the hard drive');
  assert.ok(!puts.some(p => /\/39$/.test(p.url)), 'a page that came from the hard drive is not written back');
});

test('V4.4.4.3 update: an application without the page cache (older server) is asked once and never again', async () => {
  const c = await boot({ doc: bigDoc(6), translateMs: 5 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await wait(900);
  assert.strictEqual(c.calls.fetched.filter(u => String(u).startsWith('/api/v1/page-cache/')).length, 1);     // V4.4.4.5: '/' added - the one DELETE /api/v1/page-cache of the fresh start is not a page-cache question
  assert.match(c.$('transTag').textContent, /Kannada/);
});

test('V4.4.4.3 update: on a long page the part that is translated is shown while the rest is still coming', async () => {
  const line = k => ('Line ' + k + ' of a long page about trees and rivers. ').repeat(14).trim();                       // ~600 characters: one piece each
  const doc = bigDoc(3); doc.pages[2].blocks[0].content = [1, 2, 3, 4].map(line).join('\n');
  const c = await boot({ doc, translateMs: 150 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await wait(250);
  await jump(c, 3);
  let seen = '';
  for (let k = 0; k < 40 && !/part \d of \d is ready/.test(seen); k++) { await wait(25); seen = c.$('readingPreview').textContent; }
  assert.match(seen, /Translating to Kannada\.\.\. part \d of [45] is ready:/);      // V4.4.4.5: the page being read starts with a short first piece, so 4 or 5 parts
  assert.match(seen, /ಅನುವಾದ: Line 1/, 'the translated first part is readable while the page is still being translated');
  await wait(900);
  assert.match(c.$('transTag').textContent, /Kannada/);
  assert.ok(!/is ready:/.test(c.$('readingPreview').textContent), 'the finished page replaces the partial view');
});

test('V4.4.4.3 update: the voice check no longer opens by itself - its LINK at the top glows, and opens the check on a click', async () => {
  const c = await boot({ voicesLate: 3500 }); c.w.eval(SRC('voice-doctor.js'));
  const link = c.$('voiceDoctorBtn');
  assert.strictEqual(link.tagName, 'A', 'a link, at the top');
  assert.strictEqual(link.closest('header').className, 'topbar');
  await wait(3250);                                                                 // the browser lists no voice: this used to pop the voice check out over the page
  assert.strictEqual(c.$('voiceDoctor'), null, 'no window opened by itself');
  assert.ok(/vd-attn/.test(link.className), 'the link glows instead');
  assert.match(link.textContent, /Check voices - needs a look/);
  link.click();
  assert.ok(c.$('voiceDoctor'), 'the click opens the voice check');
  assert.ok(!/vd-attn/.test(link.className)); assert.match(link.textContent, /Check voices$/);
  await wait(400);
});

/* ------------------------------------------------------------------------------------------------ V4.4.4.5: first 2 pages at once, the rest in the background */
const pendingDoc = (n, ready) => { const full = bigDoc(n); return { ...full, documentId: 'prev-1', readablePages: ready, pages: full.pages.map((p, i) => i < ready ? p : { sequence: i + 1, readable: false, blocks: [{ type: 'PENDING', content: '' }] }) }; };
function withPreview(c, n, opts = {}) {
  const orig = c.w.fetch;
  c.jobPolls = 0;
  c.w.fetch = async (url, init = {}) => {
    const j = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
    if (url === '/api/v1/documents/preview') { c.calls.fetched.push(url); c.previewAt = Date.now(); return j(200, { complete: false, jobId: 'full-1', queue: 'rabbitmq', document: pendingDoc(n, 2) }); }
    if (url === '/api/v1/jobs/full-1') {
      c.jobPolls++;
      if (c.jobPolls < (opts.doneAfter || 3)) return j(200, { jobId: 'full-1', status: 'RUNNING', queue: 'rabbitmq' });
      return j(200, { jobId: 'full-1', status: 'DONE', queue: 'rabbitmq', result: { ...bigDoc(n), documentId: 'other-id' } });
    }
    return orig(url, init);
  };
}

test('V4.4.4.5: pages 1-2 are shown and translated at once - the rest of the book comes from RabbitMQ and is then pulled in the background', async () => {
  const c = await boot({ doc: bigDoc(10), translateMs: 20 });
  await choose(c, 'targetSel', 'kn');
  withPreview(c, 10);
  await analyze(c);
  assert.ok(c.calls.fetched.includes('/api/v1/documents/preview'), 'one upload: the quick preview');
  assert.ok(!c.calls.syncPosted, 'the whole-book read is NOT waited for');
  assert.strictEqual(c.$('totalPages').textContent, '10', 'the real page count is known at once');
  assert.match(c.$('readInfo').textContent, /First pages ready in [\d.]+ s - the other 8 pages are being read by RabbitMQ/);
  await wait(150);
  const early = new Set(c.calls.translate.map(x => +(/^Page (\d+)\./.exec(x.text) || [])[1]));
  assert.ok(early.has(1) && early.has(2), 'pages 1 AND 2 are translated before the rest of the book is in, got ' + [...early].join(','));
  assert.match(c.$('readingPreview').textContent, /ಅನುವಾದ: Page 1/);
  await wait(2500);
  const all = new Set(c.calls.translate.map(x => +(/^Page (\d+)\./.exec(x.text) || [])[1]));
  for (let n = 1; n <= 10; n++) assert.ok(all.has(n), 'page ' + n + ' translated in the background, got ' + [...all].join(','));
  assert.match(c.$('bgProgress').textContent, /All 10 pages are translated/);
  assert.strictEqual(c.calls.translate.filter(x => /^Page 1\./.test(x.text)).length, 1, 'page 1 was NOT translated twice when the whole book arrived');
});

test('V4.4.4.5: the voice reaching the end of the preview waits for the rest of the book and then goes on by itself', async () => {
  const c = await boot({ doc: bigDoc(5), translateMs: 1 });
  withPreview(c, 5, { doneAfter: 4 });
  await analyze(c);
  c.$('playBtn').click();
  await wait(2500);
  const said = c.spoken.map(u => u.text).join(' | ');
  assert.match(said, /Page 3\./, 'page 3 was read after the rest of the book arrived: ' + said.slice(0, 200));
  assert.ok(!/All pages have been read/.test(c.d.body.textContent) || /Page 5\./.test(said), 'never "all pages read" after only the preview');
});

test('V4.4.4.5: a page clicked while it is still being read says so, and shows its text once it arrives', async () => {
  const c = await boot({ doc: bigDoc(6), translateMs: 1 });
  withPreview(c, 6, { doneAfter: 4 });
  await analyze(c);
  const links = [...c.$('pageLinks').querySelectorAll('button')];
  links.find(b => b.textContent === '5').click(); await wait(30);
  assert.match(c.$('origPanel').textContent, /still being read in the background/);
  await wait(2000);
  assert.match(c.$('origPanel').textContent, /Page 5\./, 'page 5 is shown by itself');
});

test('V4.4.4.5: an older server without the preview still works the V4.4.4.4 way', async () => {
  const c = await boot({ doc: bigDoc(3) }); await analyze(c); await wait(100);
  assert.strictEqual(c.$('totalPages').textContent, '3');
  assert.strictEqual(c.calls.syncPosted, 1);
});

test('V4.4.4.5: EARLY VOICE - the voice starts with the first translated piece while the rest of the page is still being translated, and reads the whole page once', async () => {
  const line = k => ('Line ' + k + ' of a long page about trees and rivers. ').repeat(14).trim();
  const doc = bigDoc(2); doc.pages[0].blocks[0].content = [1, 2, 3].map(line).join('\n');
  const c = await boot({ doc, translateMs: 200 }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click();
  let firstSpokenAt = 0;
  for (let k = 0; k < 60 && !c.spoken.length; k++) await wait(20);
  firstSpokenAt = c.calls.translate.filter(x => x.target === 'kn').length;
  assert.ok(c.spoken.length >= 1, 'the voice started');
  assert.ok(firstSpokenAt < 4, 'it started before the whole page (4+ pieces) was translated - pieces done: ' + firstSpokenAt);
  await wait(1800);
  const said = c.spoken.map(u => u.text).join('\n');
  assert.ok(said.split('ಅನುವಾದ: Line 1').length - 1 <= 2, 'the first lines are not read twice');
  assert.match(said, /ಅನುವಾದ: Line 3/, 'the end of the page is read too');
});

/* ------------------------------------------------------------------------------------------------ V4.4.4.4.2 */
test('V4.4.4.4.2: ENGLISH is read with a SOUTH INDIAN accent - a South Indian female voice by default, never a foreign (en-US) voice', async () => {
  const c = await boot({ doc: DOC }); await analyze(c); await wait(100);
  const labels = [...c.$('voiceSel').options].map(o => o.textContent);
  assert.ok(labels.some(l => /Sapna - English, South Indian accent \(Kannada voice\)/.test(l)), labels.join(' | '));
  assert.ok(!labels.some(l => /Aria|United States/.test(l)), 'no foreign voice in the list');
  c.$('playBtn').click(); await wait(400);
  assert.ok(c.spoken.length >= 1);
  assert.match(c.spoken[0].voice.lang, /^(kn|ta|te|ml)-IN$/, 'read by ' + c.spoken[0].voice.name);
  assert.match(c.$('voiceInfo').textContent, /South Indian accent/);
});

test('V4.4.4.4.2: English with NO Indian voice on the PC still never falls back to an American voice', async () => {
  const c = await boot({ doc: DOC, pre: w => { } }); await analyze(c);
  c.w.speechSynthesis._v = [V('Microsoft Aria Online (Natural) - English (United States)', 'en-US')];
  c.$('playBtn').click(); await wait(400);
  assert.ok(!c.spoken.some(u => u.voice && /Aria/.test(u.voice.name)), 'Aria (en-US) was never used');
});

test('V4.4.4.4.2: PERSIAN is read by its own voice, shown as "Shamma - Persian (India)" (not "Gul - Urdu (India)")', async () => {
  const c = await boot({ doc: doc6 }); await analyze(c);
  await choose(c, 'targetSel', 'fa'); await wait(150);
  const opt = c.$('voiceSel').options[c.$('voiceSel').selectedIndex];
  assert.match(opt.textContent, /Shamma - Persian \(India\)/);
  assert.match(c.$('voiceInfo').textContent, /Voice: Shamma - Persian \(India\)/);
  c.$('playBtn').click(); await wait(500);
  const fa = c.spoken.filter(u => u.voice && /fa-IR/.test(u.voice.lang));
  assert.ok(fa.length >= 1, 'the Persian voice reads: ' + c.spoken.map(u => u.voice && u.voice.name).join(', '));
});

test('V4.4.4.4.2: the bedtime styles really differ - slower, softer, with pauses between sentences; no "private" wording', { skip: 'V5.3.1: the Style list was removed on request (code commented out) - these checks return if it comes back' }, async () => {
  const labels = [...(await boot({ doc: DOC })).$('styleSel').options].map(o => o.textContent);
  /* V5.0.1: "Deeper voice 1 / 2" are switched off (replaced by the Deep Voiced Female + Adults combo). Old line:
  assert.ok(labels.includes('Bed Time Story voice (slowest, softest, long pauses)') && labels.some(l => /^Deeper voice 1/.test(l)) && labels.some(l => /^Deeper voice 2/.test(l)) && labels.some(l => /^Warmer/.test(l))); */
  assert.ok(labels.includes('Bed Time Story voice (slowest, softest, long pauses)') && !labels.some(l => /^Deeper voice/.test(l)) && !labels.some(l => /^Deep Voiced/.test(l)) && labels.some(l => /^Warmer/.test(l)));   // V5.2.2 SCHOOL EDITION: the deep style is not in this edition
  assert.ok(!labels.some(l => /private/i.test(l)), labels.join(' | '));
  const rates = {};
  for (const style of ['warm', 'warmer', 'bedtime']) {          // V5.2.2 SCHOOL EDITION: was 'warm', 'warmer', 'deepfemale', 'bedtime'
    const c = await boot({ doc: DOC }); await analyze(c); await choose(c, 'styleSel', style);
    c.$('playBtn').click(); await wait(300);
    rates[style] = c.spoken[0].rate;
    if (style === 'bedtime') { assert.ok(c.spoken[0].volume < 0.8, 'softer'); }
  }
  assert.ok(rates.warm > rates.warmer && rates.warmer > rates.bedtime, JSON.stringify(rates));   // V5.2.2 SCHOOL EDITION
});

test('V4.4.4.4.2: Mode Auto - "Original - page N" shows the page EXACTLY as it is in the PDF (a picture of the page), the text is one click away', async () => {
  const c = await boot({ doc: DOC }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await choose(c, 'modeSel', 'auto'); await wait(200);
  const img = c.$('origPanel').querySelector('.orig-page img');
  assert.ok(img, 'a page picture'); assert.match(img.getAttribute('src'), /^\/api\/v1\/documents\/doc1\/pages\/1\/image\?w=\d+$/);
  c.$('origPanel').querySelector('.orig-page-bar a').click(); await wait(50);
  assert.ok(!c.$('origPanel').querySelector('.orig-page img'), 'text view'); assert.match(c.$('origPanel').textContent, /Good morning children/);
  await choose(c, 'modeSel', 'translate'); await wait(100);
  assert.ok(!c.$('origPanel').querySelector('.orig-page img'), 'other modes keep the text view as before');
});

test('V4.4.4.4.2 BUG FIX: after a sudden language change mid-reading, the "Reading now" highlight keeps following the voice', async () => {
  const line = k => ('Line ' + k + ' of a long page about trees and rivers. ').repeat(14).trim();
  const doc = bigDoc(2); doc.pages[0].blocks[0].content = [1, 2, 3].map(line).join('\n');
  const c = await boot({ doc, translateMs: 120, speakMs: 700 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); c.$('playBtn').click(); await wait(500);
  assert.strictEqual(c.$('playBtn').textContent, 'Pause', 'still reading when the language changes');
  await choose(c, 'targetSel', 'ta');                                        // a sudden change while the voice reads
  let seen = 0;
  for (let k = 0; k < 40; k++) { await wait(30); if (c.$('readingPreview').querySelector('.chunk.now')) seen++; }
  assert.ok(seen >= 12, 'the sentence being read is marked most of the time after the change (' + seen + ' of 40 checks)');
});

// V4.4.4.4.2 - ANY LANGUAGE TO ANY LANGUAGE (the 11 languages of this release): every ordered pair a -> b, both while idle and while the voice is reading.
// After a sudden change the screen must end in language b - never in a, never in the English original - and the voice must speak b.
const ELEVEN = ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr', 'ar', 'fa'];
const mark = l => (l === 'kn' ? /ಅನುವಾದ|JOB-\d+ ?\[?kn\]?/ : new RegExp('TR-' + l + ':|JOB-\\d+ ?\\[?' + l + '\\]?'));   // the voice text has the brackets of the test tag removed
test('V4.4.4.4.2 any-to-any: all 110 ordered pairs of the 11 languages, switched while idle', async () => {
  const bad = [];
  for (const a of ELEVEN) {
    const c = await boot({ doc: bigDoc(6), translateMs: 5 }); await analyze(c);
    for (const b of ELEVEN) {
      if (a === b) continue;
      await choose(c, 'targetSel', a); await choose(c, 'targetSel', b); await wait(120);
      for (let k = 0; k < 12 && !mark(b).test(c.$('readingPreview').textContent); k++) await wait(40);   // V5.3.3.3 test fix: a busy test PC gets up to 0.6 s more (the fake translator takes 5 ms - this test checks the RIGHT language, not the speed)
      const t = c.$('readingPreview').textContent;
      if (!mark(b).test(t)) bad.push(a + '->' + b + ' shows: ' + t.slice(0, 40));
      else if (mark(a).test(t) && !mark(b).test(t)) bad.push(a + '->' + b + ' still ' + a);
      if (/Trees give us shade/.test(t.replace(/(ಅನುವಾದ|TR-\w+): Page \d+/g, ''))) bad.push(a + '->' + b + ' English original on screen');
    }
    try { c.w.close(); } catch (e) { /* ignore */ }   // V5.3.3.3 test fix: the 11 pages of this test stayed open until its end and slowed the later rounds (flaky "hi->.." in the full run). The 0.12 s check is unchanged.
  }
  assert.deepStrictEqual(bad, []);
});
test('V4.4.4.4.2 any-to-any while the voice is reading: after a sudden change the voice and the screen are in the new language', async () => {
  const bad = [];
  for (let i = 0; i < ELEVEN.length; i++) {
    const a = ELEVEN[i], b = ELEVEN[(i * 4 + 3) % ELEVEN.length], b2 = ELEVEN[(i * 7 + 5) % ELEVEN.length];
    if (a === b) continue;
    const c = await boot({ doc: bigDoc(6), translateMs: 20, speakMs: 150, tagJobs: true }); await analyze(c);
    await choose(c, 'targetSel', a); c.$('playBtn').click(); await wait(250);
    await choose(c, 'targetSel', b); await choose(c, 'targetSel', b2 === b ? a : b2);       // two sudden changes in a row
    const last = b2 === b ? a : b2;
    await wait(700);
    const t = c.$('readingPreview').textContent;
    if (!mark(last).test(t)) bad.push(a + '->' + b + '->' + last + ' screen: ' + t.slice(0, 40));
    const spoken = c.spoken.filter(u => u.text), tail = spoken.length ? spoken[spoken.length - 1].text : '';
    if (spoken.length && !mark(last).test(tail)) bad.push(a + '->' + b + '->' + last + ' voice: ' + tail.slice(0, 40));
    c.$('stopBtn').click();
  }
  assert.deepStrictEqual(bad, []);
});

test('V4.4.4.4.2 robot guess: while idle, the translators of the 2 most likely next languages are warmed - never a download, never more than 2, never while the voice reads', async () => {
  const c = await boot({ doc: bigDoc(4), translateMs: 5 }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await choose(c, 'targetSel', 'ta'); await wait(3600);
  const pairs = c.calls.pairs;
  assert.ok(pairs.indexOf('en>te') >= 0, 'Telugu (a South Indian neighbour of Tamil) is warm: ' + pairs);
  assert.ok(pairs.indexOf('en>mr') < 0 && pairs.indexOf('en>fr') < 0, 'unrelated languages are not warmed: ' + pairs);
  assert.ok(pairs.filter(p => !/en>(kn|ta)$/.test(p)).length <= 2, 'at most 2 extra translators: ' + pairs);
  const d = await boot({ doc: bigDoc(4), translateMs: 5, speakMs: 3000 }); await analyze(d);
  await choose(d, 'targetSel', 'kn'); d.$('playBtn').click(); await wait(3600);
  assert.ok(d.calls.pairs.every(p => /en>kn$/.test(p)), 'nothing is warmed while the voice reads: ' + d.calls.pairs);
});

// V4.4.4.4.2 - INDIAN ACCENT EVERYWHERE (Spanish and French keep Spain / France). English words and numbers inside a translation are spoken by the Indian voice of that language;
// English itself follows the region of the PDF: Hindi / Urdu PDF = North, Marathi PDF = West, otherwise South.
test('V4.4.4.4.2 accent: English read from a Hindi / Marathi / Tamil PDF has a North / West / South Indian voice - never a foreign one', async () => {
  const want = { hi: ['hi-IN', 'North Indian'], mr: ['mr-IN', 'West Indian'], ta: ['ta-IN', 'South Indian'], kn: ['kn-IN', 'South Indian'] };
  for (const src of Object.keys(want)) {
    const doc = bigDoc(3); doc.detectedLanguage = src;
    const c = await boot({ doc }); await analyze(c);
    await choose(c, 'targetSel', 'en'); c.$('playBtn').click(); await wait(250);
    const opts = Array.from(c.$('voiceSel').options).map(o => o.textContent);
    assert.ok(opts.some(t => t.indexOf(want[src][1] + ' accent') >= 0), src + ': the list offers the ' + want[src][1] + ' voice: ' + opts.join(' | '));
    c.$('stopBtn').click(); c.spoken.length = 0; c.$('playBtn').click(); await wait(200);
    const u = c.spoken[0]; assert.ok(u, src + ': something was spoken');
    assert.ok(src === 'ta' || src === 'kn' ? /^(kn|ta|te|ml)-IN$/.test(u.voice.lang) : u.voice.lang === want[src][0], src + ': English is spoken by the ' + want[src][1] + ' voice, got ' + u.voice.lang + ' ' + u.voice.name);
    assert.ok(!/en-(US|GB|AU|CA)/.test(u.voice.lang), src + ': never a foreign English voice');
    c.$('stopBtn').click();
  }
});
test('V4.4.4.4.2 accent: every one of the 11 languages is spoken with its own Indian voice (Spain / France for Spanish / French) - English words inside included', async () => {
  const exp = { kn: /kn-IN/, ta: /ta-IN/, te: /te-IN/, ml: /ml-IN/, ur: /ur-IN/, hi: /hi-IN/, mr: /mr-IN/, es: /es-ES/, fr: /fr-FR/ };   // V5.3.1: Spain / France   // ar / fa: the Arabic / Persian voice of the language hub
  for (const lang of Object.keys(exp)) {
    const c = await boot({ doc: bigDoc(3), translateMs: 5 }); await analyze(c);
    await choose(c, 'targetSel', lang); c.$('playBtn').click(); await wait(300);
    const u = c.spoken.filter(x => x.text)[0]; assert.ok(u, lang + ': spoken');
    assert.match(u.voice.lang, exp[lang], lang + ': ' + u.voice.lang + ' ' + u.voice.name);        // the translation contains "Page 1" (English word + number)
    assert.ok(/Page|\d/.test(u.text), lang + ': the English word / number is inside the spoken text: ' + u.text);
    c.$('stopBtn').click();
  }
});

test('V4.4.4.4.2 more narrator styles for school and elders: every style is a real option with its own speech settings, and the words stay school-friendly', { skip: 'V5.3.1: the Style list was removed on request (code commented out) - these checks return if it comes back' }, async () => {
  const c = await boot(); await analyze(c);
  const opts = Array.from(c.$('styleSel').options).map(o => ({ v: o.value, t: o.textContent }));
  for (const k of ['lullaby', 'mother', 'storyteller', 'leader', 'clearloud']) assert.ok(opts.some(o => o.v === k), 'style ' + k + ' is offered');
  assert.ok(!opts.some(o => /private|naughty|moan|hot\b|sexy|submissive/i.test(o.t)), 'only school-friendly words: ' + opts.map(o => o.t).join(' | '));
  const seen = {};
  for (const k of ['warmer', 'deep1', 'deep2', 'bedtime', 'lullaby', 'mother', 'storyteller', 'leader', 'clearloud']) {
    await choose(c, 'styleSel', k); c.$('playBtn').click(); await wait(120);
    const u = c.spoken[c.spoken.length - 1]; assert.ok(u, k + ': spoken'); seen[k] = u;
    assert.ok(u.rate >= 0.5 && u.rate <= 1.2 && u.volume > 0 && u.volume <= 1, k + ': settings in range ' + u.rate + '/' + u.volume);
    c.$('stopBtn').click();
  }
  assert.strictEqual(seen.clearloud.volume, 1, 'the elders\' voice is the loudest the browser allows');
  assert.ok(seen.clearloud.rate < seen.leader.rate, 'elders: slower words than the leader voice');
  assert.ok(seen.lullaby.rate < seen.bedtime.rate && seen.lullaby.volume < seen.bedtime.volume, 'the lullaby is the softest and slowest');
  assert.ok(seen.storyteller.pitch > seen.mother.pitch, 'the storyteller is more expressive (higher pitch) than the mother voice');
});

// V4.4.4.4.2 - AUDIENCE MODES and EDITIONS
const naughtyDoc = () => { const d = bigDoc(3); d.pages[1].blocks[0].content = 'An erotic story with nude people. ' + d.pages[1].blocks[0].content; return d; };
test('V4.4.4.4.2 Students mode skips a page that is not family-friendly (not spoken, not translated); Adults (18+) asks first and then reads it', async () => {
  const c = await boot({ doc: naughtyDoc(), translateMs: 5 }); await analyze(c);
  assert.strictEqual(c.$('audienceSel').value, 'students', 'Students is the default');
  c.$('playBtn').click(); await wait(500);
  const spokenText = c.spoken.map(u => u.text).join(' | ');
  assert.ok(!/erotic/i.test(spokenText), 'the page was not spoken: ' + spokenText);
  assert.ok(/Page 1/.test(spokenText) && /Page 3/.test(spokenText), 'the other pages were read: ' + spokenText);
  c.$('stopBtn').click();
  /* V5.2.2 SCHOOL EDITION: switched off (private edition only)
  c.w.confirm = () => false; c.$('audienceSel').value = 'adults'; c.$('audienceSel').dispatchEvent(new c.w.Event('change')); await wait(60);
  assert.strictEqual(c.$('audienceSel').value, 'students', 'without the 18+ confirmation the mode does not change');
  c.w.confirm = () => true; c.$('audienceSel').value = 'adults'; c.$('audienceSel').dispatchEvent(new c.w.Event('change')); await wait(60);
  assert.strictEqual(c.$('audienceSel').value, 'adults');
  c.spoken.length = 0; c.$('playBtn').click(); await wait(500);
  assert.ok(/erotic/i.test(c.spoken.map(u => u.text).join(' ')), 'Adults mode reads every page');
  */
  assert.deepStrictEqual(Array.from(c.$('audienceSel').options).map(o => o.value), ['students', 'elders', 'youth'], 'V5.2.2 SCHOOL EDITION: that mode does not exist');
});
test('V4.4.4.4.2 each mode suggests its narrator Style (Elders: Clear and Loud + bigger text; Youth: Female Leader)', { skip: 'V5.3.1: the Style list was removed on request (code commented out) - these checks return if it comes back' }, async () => {
  const c = await boot(); await analyze(c);
  c.w.confirm = () => true;
  for (const [mode, style] of [['elders', 'clearloud'], ['youth', 'leader'], ['students', 'mother']]) {
    c.$('audienceSel').value = mode; c.$('audienceSel').dispatchEvent(new c.w.Event('change')); await wait(60);
    assert.strictEqual(c.$('styleSel').value, style, mode);
    assert.strictEqual(c.w.document.body.classList.contains('aud-elders'), mode === 'elders', mode + ' text size');
  }
});
test('V4.4.4.4.2 EDITION School: the server says "students only" - there is no Adults option and no Audience list at all; only the listed Styles', { skip: 'V5.3.1: the Style list was removed on request (code commented out) - these checks return if it comes back' }, async () => {
  const c = await boot({ doc: naughtyDoc(), edition: { name: 'school', audiences: ['students'], defaultAudience: 'students', forceFilter: true, styles: ['warm', 'mother', 'bedtime'], defaultStyle: 'mother' } }); await analyze(c);
  await wait(100);
  assert.ok(!c.$('audienceSel').querySelector('option[value="adults"]'), 'no Adults option in the School edition');
  assert.strictEqual(c.$('audienceSel').parentNode.style.display, 'none', 'a single mode: the list is hidden');
  assert.deepStrictEqual(Array.from(c.$('styleSel').options).map(o => o.value), ['warm', 'bedtime', 'mother']);
  assert.strictEqual(c.$('styleSel').value, 'mother');
  c.w.confirm = () => true; c.$('audienceSel').value = 'adults'; c.$('audienceSel').dispatchEvent(new c.w.Event('change')); await wait(60);
  assert.notStrictEqual(c.$('audienceSel').value, 'adults', 'a child cannot reach Adults by any means in this edition');
});
test('V4.4.4.4.2 EDITION General (or an older server without /edition): every mode and every Style as before', { skip: 'V5.3.1: the Style list was removed on request (code commented out) - these checks return if it comes back' }, async () => {
  const c = await boot(); await analyze(c); await wait(100);
  assert.deepStrictEqual(Array.from(c.$('audienceSel').options).map(o => o.value), ['students', 'elders', 'youth']);   // V5.2.2 SCHOOL EDITION: was [..., 'adults']
  assert.ok(c.$('styleSel').options.length >= 9, 'all styles: ' + c.$('styleSel').options.length);   // V5.2.2 SCHOOL EDITION: was >= 10 (the deep style is not in this edition)
});
