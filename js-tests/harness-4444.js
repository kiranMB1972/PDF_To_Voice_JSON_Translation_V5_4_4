// V4.4.4.4: the page harness of ui.test.js, shared with v4444.test.js (generated copy of its first part - keep in step with ui.test.js).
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
  ['ur-IN-GulNeural', 'Gul - Urdu (India)'],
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
      const idx = sessionsCreated++; calls.created = sessionsCreated; let used = 0;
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
    _v: cfg.voicesLate ? [] : (cfg.voices || EDGE_VOICES), listeners: [],
    getVoices() { return this._v; }, addEventListener(e, f) { this.listeners.push(f); }, cancel() { this.cancelled = (this.cancelled || 0) + 1; },
    speak(u) {
      spoken.push(u);
      const failing = cfg.failVoice && u.voice && u.voice.name.includes(cfg.failVoice);
      setTimeout(() => {
        if (failing) { u.onerror && u.onerror({ error: 'synthesis-failed' }); return; }
        u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 8);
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
      { id: 'azure', label: 'Azure Translator', enabled: cfg.cloudKey !== false && cfg.azureKey !== false, translate: true, tts: false, note: 'fast', howToEnable: cfg.cloudKey === false ? 'Set AZURE_TRANSLATOR_KEY.' : '' },
      { id: 'sarvam', label: 'Sarvam', enabled: cfg.cloudKey !== false && cfg.sarvamKey !== false, translate: true, tts: true, note: 'indian', howToEnable: cfg.cloudKey === false ? 'Set SARVAM_API_KEY.' : '' }],
      maxParallel: 6, sarvamSpeakers: ['priya', 'roopa', 'shubh'], sarvamDefaultSpeaker: 'priya', sarvamVoiceLanguages: ['kn', 'ta', 'te', 'ml', 'hi', 'mr', 'en'],
      voiceBreaker: cfg.voiceBreaker || { provider: 'CLOUD', epoch: 0, reason: '', retryInSeconds: 0 } });
    if (url === '/api/v1/cloud/translate') {
      const body = JSON.parse(init.body); calls.cloud.push(body);
      if (cfg.cloudKey === false || cfg.cloudTranslate503) return json(503, { code: 'CLOUD_KEY_MISSING', error: 'Azure Translator has no key', userGuidance: 'Set AZURE_TRANSLATOR_KEY and restart the app.' });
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
      const items = pages.slice(since, upTo).map(p => ({ page: p.page, ok: true, translation: 'JOB-' + p.page + ': ' + p.text.slice(0, 8) }));
      return json(200, { jobId: 'cj1', status: upTo >= pages.length ? 'DONE' : 'RUNNING', queue: 'rabbitmq', type: 'TRANSLATE_DOC', progress: { done: upTo, total: pages.length, failed: 0, next: upTo, items } });
    }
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


module.exports = { boot, analyze, choose, wait, STATIC, SRC, DOC, EDGE_VOICES, CATALOG, LANGS, V };
