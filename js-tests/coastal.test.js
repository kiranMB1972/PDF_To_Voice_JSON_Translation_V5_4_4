// Unit tests of js/coastal-langs.js (no browser needed).   Run: npm run test:js
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const C = require(path.join(__dirname, '../src/main/resources/static/js/coastal-langs.js'));

const SARVAM_VERSE_DEVA = '\u0938\u0930\u094D\u0935\u0947 \u092D\u0935\u0928\u094D\u0924\u0941 \u0938\u0941\u0916\u093F\u0928\u0903';
const SARVAM_VERSE_KNDA = '\u0CB8\u0CB0\u0CCD\u0CB5\u0CC7 \u0CAD\u0CB5\u0CA8\u0CCD\u0CA4\u0CC1 \u0CB8\u0CC1\u0C96\u0CBF\u0CA8\u0C83';
const win = () => { const m = {}; return { localStorage: { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } } }; };

test('the same Sanskrit verse converts exactly like the Java service (shared test vector)', () => {
  assert.strictEqual(C.devaToKnda(SARVAM_VERSE_DEVA), SARVAM_VERSE_KNDA);
  assert.strictEqual(C.kndaToDeva(SARVAM_VERSE_KNDA), SARVAM_VERSE_DEVA);
  assert.strictEqual(C.devaToKnda('\u0950'), '\u0C93\u0C82');
  assert.strictEqual(C.devaToKnda('\u0967\u0968\u0969'), '\u0CE7\u0CE8\u0CE9');
  assert.strictEqual(C.devaToKnda('\u0967', false), '\u0967');
  assert.strictEqual(C.devaToKnda('\u0915\u0964'), '\u0C95\u0964');
  assert.strictEqual(C.devaToKnda('\u095B'), '\u0C9C');
  const verse = SARVAM_VERSE_DEVA + ' \u0967\u0968';
  assert.strictEqual(C.kndaToDeva(C.devaToKnda(verse)), verse, 'round trip');
  const short = '\u0C8E\u0C92\u0CC6\u0CCA';
  assert.strictEqual(C.devaToKnda(C.kndaToDeva(short)), short, 'Dravidian short vowels survive');
  assert.strictEqual(C.devaToKnda('Hello \u0627'), 'Hello \u0627');
});

test('voices are STRICTLY Indian: every language is read by an existing Kannada / Hindi / Marathi / Urdu voice, every locale ends in -IN', () => {
  for (const l of C.languages()) assert.ok(l.voiceLocales.length && l.voiceLocales.every(x => /-IN$/.test(x) || (l.code === 'fa' && x === 'fa-IR')), l.code + ' ' + l.voiceLocales);   // V4.4.4.4.2: Persian is read with its own Persian voice (asked for)
  const w = win();
  assert.strictEqual(C.voiceLang('tcy', w), 'kn');
  assert.strictEqual(C.voiceLang('ar', w), 'ur'); assert.strictEqual(C.voiceLang('fa', w), 'fa');   // V4.4.4.4.2: Persian has its own voice now (Shamma - Persian (India))
  // OLD: assert.strictEqual(C.voiceLang('sa', w), 'kn');   V5.3: Sanskrit = Devanagari + Hindi HD voice (the script list is hidden, an old saved choice is not used)
  assert.strictEqual(C.voiceLang('sa', w), 'hi'); assert.strictEqual(C.voiceLang('kok', w), 'kn');
  C.setScriptPref('sa', 'knda', w); assert.strictEqual(C.voiceLang('sa', w), 'hi', 'V5.3: no picker = Devanagari even with an old saved Kannada choice');
  C.setScriptPref('sa', 'deva', w); C.setScriptPref('kok', 'deva', w);
  assert.strictEqual(C.voiceLang('sa', w), 'hi'); assert.strictEqual(C.voiceLang('kok', w), 'mr');
  assert.strictEqual(C.voiceLang('en', w), null, 'existing languages are not handled here');
  for (const l of C.LANGS) for (const v of Object.values(l.voices)) assert.ok(['kn', 'hi', 'mr', 'ur', 'fa'].includes(v), v);   // V4.4.4.4.2: + Persian's own voice
});

test('text is shown and read in the script chosen; Tulu is always Kannada; Arabic and Persian are left alone', () => {
  const w = win();
  // OLD: assert.strictEqual(C.forReading('sa', SARVAM_VERSE_DEVA, w), SARVAM_VERSE_KNDA);   V5.3: Sanskrit is shown in Devanagari
  assert.strictEqual(C.forReading('sa', SARVAM_VERSE_DEVA, w), SARVAM_VERSE_DEVA);
  C.setScriptPref('sa', 'deva', w);
  assert.strictEqual(C.forReading('sa', SARVAM_VERSE_KNDA, w), SARVAM_VERSE_DEVA);
  assert.strictEqual(C.forReading('tcy', SARVAM_VERSE_DEVA, w), SARVAM_VERSE_KNDA);
  assert.strictEqual(C.forReading('ar', '\u0627\u0644\u0639\u0631\u0628\u064A\u0629', w), '\u0627\u0644\u0639\u0631\u0628\u064A\u0629');
  assert.strictEqual(C.forReading('hi', SARVAM_VERSE_DEVA, w), SARVAM_VERSE_DEVA, 'existing languages untouched');
  assert.strictEqual(C.rtl('ar'), true); assert.strictEqual(C.rtl('fa'), true); assert.strictEqual(C.rtl('ur'), false, 'Urdu keeps its old behaviour');
});

const ARABIC = '\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0647\u064A \u0644\u063A\u0629 \u062C\u0645\u064A\u0644\u0629 \u0641\u064A \u0627\u0644\u0639\u0627\u0644\u0645';
const PERSIAN = '\u0627\u06CC\u0646 \u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u0627\u0633\u062A \u06A9\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0646\u0648\u0634\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A';
const URDU = '\u06CC\u06C1 \u0627\u06CC\u06A9 \u06A9\u062A\u0627\u0628 \u06C1\u06D2 \u062C\u0648 \u0628\u0686\u0648\u06BA \u06A9\u06D2 \u0644\u06CC\u06D2 \u0644\u06A9\u06BE\u06CC \u06AF\u0626\u06CC \u06C1\u06D2';

test('Arabic, Persian and Urdu are told apart from the letters (same rules as the server)', () => {
  assert.strictEqual(C.detectArabicScript(ARABIC).language, 'ar');
  assert.strictEqual(C.detectArabicScript(PERSIAN).language, 'fa');
  assert.strictEqual(C.detectArabicScript(URDU).language, 'ur');
  assert.strictEqual(C.detectArabicScript('\u0627\u0644').language, 'unknown');
  assert.strictEqual(C.refineArabicScript('ur', ARABIC), 'ar'); assert.strictEqual(C.refineArabicScript('ur', PERSIAN), 'fa');
  assert.strictEqual(C.refineArabicScript('ur', URDU), 'ur'); assert.strictEqual(C.refineArabicScript('ur', '\u0627\u0644 \u0628\u0627'), 'ur', 'unclear: Urdu stays');
  assert.strictEqual(C.refineArabicScript('kn', ARABIC), 'kn', 'other scripts are never touched');
});

test('a PDF language is only SUGGESTED, from letters and common words', () => {
  const verse = '\u0927\u0930\u094D\u092E\u0915\u094D\u0937\u0947\u0924\u094D\u0930\u0947 \u0915\u0941\u0930\u0941\u0915\u094D\u0937\u0947\u0924\u094D\u0930\u0947 \u0938\u092E\u0935\u0947\u0924\u093E \u092F\u0941\u092F\u0941\u0924\u094D\u0938\u0935\u0903 \u0964 \u092E\u093E\u092E\u0915\u093E\u0903 \u092A\u093E\u0923\u094D\u0921\u0935\u093E\u0936\u094D\u091A\u0948\u0935 \u0915\u093F\u092E\u0915\u0941\u0930\u094D\u0935\u0924 \u0938\u091E\u094D\u091C\u092F \u0965';
  assert.strictEqual(C.suggest(verse, 'hi').code, 'sa');
  const marathi = '\u092E\u093E\u091D\u093E \u0926\u0947\u0936 \u092D\u093E\u0930\u0924 \u0906\u0939\u0947 \u0906\u0923\u093F \u092E\u0932\u093E \u092E\u093E\u091D\u094D\u092F\u093E \u0926\u0947\u0936\u093E\u091A\u093E \u0916\u0942\u092A \u0905\u092D\u093F\u092E\u093E\u0928 \u0906\u0939\u0947';
  assert.strictEqual(C.suggest(marathi, 'mr'), null);
  const konkani = '\u0939\u093E\u0902\u0935 \u0936\u093E\u0933\u0947\u0902 \u0935\u0924\u093E\u0902 \u0924\u0941\u092E\u0940 \u0915\u0938\u0932\u0947\u0902 \u0915\u0930\u0924\u093E\u0924 \u0906\u0928\u0940 \u0924\u0941\u092E\u0940 \u0915\u0947\u0928\u094D\u0928\u093E \u0906\u0938\u093E\u0924 \u0916\u0902\u092F \u0906\u0938\u093E';
  assert.strictEqual(C.suggest(konkani, 'mr').code, 'kok');
  const tulu = '\u0C87\u0CA6\u0CC1 \u0CAA\u0CC1\u0CB8\u0CCD\u0CA4\u0C95 \u0C89\u0C82\u0CA1\u0CC1 \u0CAE\u0CCA\u0CA6\u0CB2\u0CCD \u0CAA\u0CC1\u0CB8\u0CCD\u0CA4\u0C95 \u0C87\u0C9C\u0CCD\u0C9C\u0CBF \u0CAC\u0CCA\u0C95\u0CCD\u0C95 \u0C89\u0C82\u0CA1\u0CC1';
  assert.strictEqual(C.suggest(tulu, 'kn').code, 'tcy');
  assert.strictEqual(C.suggest('short', 'hi'), null);
  assert.strictEqual(C.suggest(marathi, 'en'), null);
});

test('translation goes to /api/v1/coastal/translate and the answer is mapped for the reader', async () => {
  const seen = [];
  const fetch = async (url, init) => { seen.push({ url, body: JSON.parse(init.body) }); return { ok: true, status: 200, text: async () => JSON.stringify({ translation: 'T', engine: 'azure', experimental: false, warnings: ['w'], fallbackLanguage: 'kn' }) }; };
  const r = await C.translate('Hello', 'en', 'tcy', { fetch, engine: 'ollama' });
  assert.deepStrictEqual(seen[0], { url: '/api/v1/coastal/translate', body: { text: 'Hello', source: 'en', target: 'tcy', engine: 'ollama' } });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'T'); assert.strictEqual(r.engine, 'coastal-azure'); assert.deepStrictEqual(r.warnings, ['w']); assert.strictEqual(r.fallbackLanguage, 'kn');
  const bad = await C.translate('x', 'en', 'sa', { fetch: async () => ({ ok: false, status: 503, text: async () => JSON.stringify({ code: 'COASTAL_NO_ENGINE', error: 'none', userGuidance: 'set a key' }) }) });
  assert.deepStrictEqual([bad.ok, bad.code, bad.message, bad.hint], [false, 'COASTAL_NO_ENGINE', 'none', 'set a key']);
  const down = await C.translate('x', 'en', 'sa', { fetch: async () => { throw new Error('refused'); } });
  assert.strictEqual(down.code, 'NETWORK');
  const abort = await C.translate('x', 'en', 'sa', { fetch: async () => { const e = new Error('a'); e.name = 'AbortError'; throw e; } });
  assert.strictEqual(abort.aborted, true);
});

test('the control bar: shown for a PDF, script list only for Sanskrit / Konkani, choices reported and remembered', () => {
  const dom = new JSDOM('<div id="m" hidden></div>', { url: 'http://localhost:8089/' }); const d = dom.window.document;
  dom.window.PDFVOICE_SCRIPT_PICKER = true;      // V5.2.3: the script list is off in the shipped school page
  dom.window.PDFVOICE_DOC_PICKER = true;           // V4.4.4.4: the "This PDF is written in" drop-down is off in the shipped page; this older test covers its logic
  const events = [];
  const ui = C.ui({ win: dom.window, doc: d, mount: d.getElementById('m'), onScript: (c, s) => events.push(['script', c, s]), onDocLanguage: c => events.push(['doc', c]) });
  ui.update({ hasDoc: false, target: 'orig' });
  assert.strictEqual(d.getElementById('m').hidden, true);
  ui.update({ hasDoc: true, detected: 'mr', sample: '', target: 'orig' });
  assert.strictEqual(d.getElementById('m').hidden, false);
  assert.strictEqual(d.getElementById('coastalScriptSel').parentNode.style.display, 'none', 'Marathi: no script choice');
  ui.update({ target: 'sa' });
  assert.notStrictEqual(d.getElementById('coastalScriptSel').parentNode.style.display, 'none');
  assert.deepStrictEqual([...d.getElementById('coastalScriptSel').options].map(o => o.value), ['deva', 'knda']);   // V5.3: was ['knda', 'deva'] (Devanagari first for Sanskrit)
  assert.match(d.getElementById('coastalInfo').textContent, /Hindi HD voice/);   // V5.3: was /nearest Indian voice/
  const sel = d.getElementById('coastalScriptSel'); sel.value = 'deva'; sel.dispatchEvent(new dom.window.Event('change'));
  assert.deepStrictEqual(events[0], ['script', 'sa', 'deva']);
  assert.strictEqual(C.scriptPref('sa', dom.window), 'deva', 'remembered in this browser');
  const doc = d.getElementById('coastalDocSel'); doc.value = 'tcy'; doc.dispatchEvent(new dom.window.Event('change'));
  assert.deepStrictEqual(events[1], ['doc', 'tcy']);
  ui.update({ target: 'ar' });
  assert.match(d.getElementById('coastalInfo').textContent, /Urdu \(India\) voice/);
  // choosing the language of the PDF by hand must offer the script list at once (Konkani has two scripts)
  ui.update({ target: 'orig', detected: 'mr' });
  const doc2 = d.getElementById('coastalDocSel'); doc2.value = 'kok'; doc2.dispatchEvent(new dom.window.Event('change'));
  assert.deepStrictEqual([...d.getElementById('coastalScriptSel').options].map(o => o.value), ['knda', 'deva']);
});

test('V4.4.4.4: "This PDF is written in" drop-down is gone from the shipped page, and an empty bar takes no room', () => {
  const dom = new JSDOM('<div id="m" hidden></div>', { url: 'http://localhost:8089/' }); const d = dom.window.document;
  const ui = C.ui({ win: dom.window, doc: d, mount: d.getElementById('m') });
  ui.update({ hasDoc: true, detected: 'hi', sample: '', target: 'orig' });
  assert.strictEqual(d.getElementById('coastalDocSel'), null, 'no drop-down on the page');
  assert.ok(!/written in/.test(d.getElementById('m').textContent));
  assert.strictEqual(d.getElementById('m').hidden, true, 'nothing to show: the bar stays hidden');
  ui.update({ target: 'sa' });
  // V5.2.3 (old: hidden === false, Sanskrit script list / voice note): both are switched off in the school page, so the bar stays hidden
  assert.strictEqual(d.getElementById('m').hidden, true, 'V5.2.3: script list and note are off');
});
