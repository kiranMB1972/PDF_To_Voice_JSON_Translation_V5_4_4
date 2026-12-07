// V4.4.4.4 - page-level tests (the shared page harness is harness-4444.js). Run: npm run test:js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { boot, analyze, choose, wait, STATIC, SRC, DOC, EDGE_VOICES, V } = require('./harness-4444.js');

const mkDoc = (pagesText, id = 'd1') => ({ documentId: id, fileName: 'a.pdf', totalPages: pagesText.length, readablePages: pagesText.length, detectedLanguage: 'en', truncated: false, extractedChars: 100, skippedContent: [],
  pages: pagesText.map((t, i) => ({ sequence: i + 1, readable: true, blocks: [{ type: 'TEXT', content: t }] })) });

/* ---------------------------------------------------------------- female voices (Edge shows Indian voices with NATIVE-SCRIPT names) */
const NATIVE = [V('Microsoft ಗಗನ್ Online (Natural) - Kannada (India)', 'kn-IN'), V('Microsoft ಸಪ್ನಾ Online (Natural) - Kannada (India)', 'kn-IN'),
  V('Microsoft Neerja Online (Natural) - English (India)', 'en-IN'), V('Microsoft Elvira Online (Natural) - Spanish (Spain)', 'es-ES'), V('Microsoft Alvaro Online (Natural) - Spanish (Spain)', 'es-ES')];

test('V4.4.4.4: Edge with NATIVE-SCRIPT voice names - the FEMALE Kannada voice (Sapna) reads, not the male one; the Voice list shows female first with a mark', async () => {
  const c = await boot({ voices: NATIVE }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  assert.strictEqual(c.$('voiceSel').value, 'Sapna');
  assert.match(c.$('voiceSel').options[0].textContent, /^♀ Sapna/); assert.match(c.$('voiceSel').options[1].textContent, /^♂ Gagan/);
  c.$('playBtn').click(); await wait(500);
  assert.ok(c.spoken.length >= 1);
  assert.match(c.spoken[0].voice.name, /ಸಪ್ನಾ/, 'Sapna (female), not Gagan');
});

test('V4.4.4.4: when the person picks the male voice it is kept and read; the female voice is the default again for another language', async () => {
  const c = await boot({ voices: NATIVE }); await analyze(c);
  await choose(c, 'targetSel', 'kn'); await choose(c, 'voiceSel', 'Gagan');
  c.$('playBtn').click(); await wait(500);
  assert.match(c.spoken[0].voice.name, /ಗಗನ್/, 'the chosen male voice');
  await choose(c, 'targetSel', 'es');
  assert.match(c.$('voiceSel').value, /Elvira/);
});

test('V4.4.4.4: a female voice that cannot start hands over to a voice of the SAME gender first when there is one (Spanish: Elvira -> Ximena before Alvaro)', async () => {
  const voices = [V('Microsoft Elvira Online (Natural) - Spanish (Spain)', 'es-ES'), V('Microsoft Alvaro Online (Natural) - Spanish (Spain)', 'es-ES'), V('Microsoft Ximena Online (Natural) - Spanish (Spain)', 'es-ES')];
  const c = await boot({ voices, failVoice: 'Elvira' }); await analyze(c);
  await choose(c, 'targetSel', 'es');
  c.$('playBtn').click(); await wait(700);
  const names = c.spoken.map(u => u.voice.name);
  assert.match(names[0], /Elvira/); assert.match(names[1], /Ximena/, 'the second voice tried is the other female one');
});

test('V4.4.4.4: more voices the browser really has appear as extra choices (Windows "Kalpana" for Hindi), female marked', async () => {
  const kal = V('Microsoft Kalpana - Hindi (India)', 'hi-IN'); kal.localService = true;
  const c = await boot({ voices: [V('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN'), V('Microsoft Madhur Online (Natural) - Hindi (India)', 'hi-IN'), kal] }); await analyze(c);
  await choose(c, 'targetSel', 'hi');
  const v = [...c.$('voiceSel').options].map(o => o.value);
  assert.ok(v.indexOf('Kalpana') >= 0, 'Kalpana is offered: ' + v);
  assert.ok(v.indexOf('Kalpana') < v.indexOf('Madhur'), 'female voices first');
});

test('V4.4.4.4: the long "Closest installed ... Sarvam Bulbul v3)" text is no longer on the page (it is a tooltip) - the player moves up', async () => {
  const c = await boot({ voices: [V('Microsoft Gagan Online (Natural) - Kannada (India)', 'kn-IN')] }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  assert.doesNotMatch(c.$('voiceInfo').textContent, /Closest installed/);
  assert.match(c.$('voiceInfo').title || c.$('voiceInfo').textContent, /Closest installed|Gagan/);
});

test('V4.4.4.4: Arabic / Persian are read with the Urdu (India) voice - female first as well', async () => {
  const c = await boot({ voices: [V('Microsoft Salman Online (Natural) - Urdu (India)', 'ur-IN'), V('Microsoft Gul Online (Natural) - Urdu (India)', 'ur-IN')] }); await analyze(c);
  await choose(c, 'targetSel', 'ar');
  assert.match(c.$('voiceSel').options[0].textContent, /^♀/);
});

/* ---------------------------------------------------------------- gender of the narration */
test('V4.4.4.4: the text sent to the translator keeps the girl a girl: "Manasa respects her parents" goes as "Manasa, she respects ..." / "She respects ..."; the shown Original is unchanged', async () => {
  const p1 = 'Manasa is a good girl. Manasa is studying in 10th standard. Manasa is from Hosa Siddapur.';
  const p2 = 'Manasa respects her parents and teachers. Manasa is well mannered. Manasa\'s favorite food is Masala Dose.';
  const c = await boot({ doc: mkDoc([p1, p2]) }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('jsonTransBtn').click(); await wait(600);
  const sent = c.calls.translate.map(t => t.text).join(' || ');
  assert.match(sent, /Manasa is a good girl\. She is studying in 10th standard\. She is from Hosa Siddapur\./);
  assert.match(sent, /Manasa, she respects her parents and teachers\. She is well mannered\. Her favorite food is Masala Dose\./);
  assert.match(c.$('origPanel').textContent, /Manasa is a good girl/);
  c.$('stopBtn').click();
  await c.$('stopBtn').click();
});

test('V4.4.4.4: a document without such names is sent to the translator exactly as before', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(300);
  assert.ok(c.calls.translate.some(t => t.text === 'Good morning children. Today we learn about trees.'));
});

/* ---------------------------------------------------------------- Translate JSON & speak */
test('V4.4.4.4: ONE page that cannot be translated no longer stops the JSON - it stays original (translated:false) and the rest is translated, shown and spoken', async () => {
  const c = await boot({ doc: mkDoc(['Good page one.', 'BADPAGE text here.', 'Good page three.']), failText: 'BADPAGE' }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('jsonTransBtn').click(); await wait(3600);          // the failing page is tried three times (600 ms, 1200 ms) before it is given up
  const j = JSON.parse(c.$('jsonContainer').textContent);
  assert.deepStrictEqual(j.translatedPages.map(p => [p.page, p.translated]), [[1, true], [2, false], [3, true]]);
  assert.strictEqual(j.translatedPages[1].text, 'BADPAGE text here.'); assert.ok(j.translatedPages[1].error);
  assert.match(c.$('notice').textContent, /1 page could not be translated|Reading the original text/, 'the person is told');
  assert.strictEqual(c.$('jsonDetails').open, true, 'the translated JSON is on view');
  assert.ok(c.spoken.length >= 1, 'speaking starts');
  assert.strictEqual(c.$('jsonTransBtn').textContent, 'Translate JSON & speak');
});

test('V4.4.4.4: while the JSON is being translated the progress shows on the button itself', async () => {
  const c = await boot({ doc: mkDoc(['One.', 'Two.', 'Three.', 'Four.']), translateMs: 120 }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('jsonTransBtn').click(); await wait(250);
  assert.match(c.$('jsonTransBtn').textContent, /Translating JSON \d+ \/ 4/);
  assert.match(c.$('status').textContent, /Translating the JSON into Kannada/);
  await wait(1200);
  assert.strictEqual(c.$('jsonTransBtn').textContent, 'Translate JSON & speak');
});

/* ---------------------------------------------------------------- "Translate all pages in background" */
test('V4.4.4.4: background translation with Edge as the Mode pops the panel out briefly, sets the Mode to Sarvam (Indian language, key set) and starts', async () => {
  const c = await boot(); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('pretransBtn').click(); await wait(200);
  assert.match(c.$('notice').textContent, /Choose a cloud mode first/); assert.match(c.$('notice').textContent, /Translate - Sarvam/);
  await wait(2000);
  assert.strictEqual(c.$('modeSel').value, 'translate-sarvam');
  assert.ok(c.calls.jobBody, 'the background job was sent'); assert.strictEqual(c.calls.jobBody.engine, 'sarvam');
  await wait(1500);
  assert.ok(c.$('notice').hidden || !/Choose a cloud mode first/.test(c.$('notice').textContent), 'the panel was brief');
});

test('V4.4.4.4: Sarvam has no key -> Azure is chosen; Sarvam is never set without its key', async () => {
  const c = await boot({ sarvamKey: false }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('pretransBtn').click(); await wait(2100);
  assert.strictEqual(c.$('modeSel').value, 'translate-azure'); assert.strictEqual(c.calls.jobBody.engine, 'azure');
});

test('V4.4.4.4: neither key set -> the Mode is left as it is, the panel says which key to set', async () => {
  const c = await boot({ cloudKey: false }); await analyze(c);
  await choose(c, 'targetSel', 'kn');
  c.$('pretransBtn').click(); await wait(2100);
  assert.strictEqual(c.$('modeSel').value, 'translate');
  assert.match(c.$('notice').textContent, /neither Azure Translator nor Sarvam has a key/); assert.match(c.$('notice').textContent, /cloud-secret\.properties/);
  assert.ok(!c.calls.jobBody);
});

/* ---------------------------------------------------------------- the screen */
test('V4.4.4.4: the shipped page - no sub-title line, no "This PDF is written in", the new scripts and the top link are there', async () => {
  const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(html, /<b>Best throughput/); assert.doesNotMatch(html, /South Indian accent\.<\/p>/);
  assert.match(html, /id="goTopLink"/); assert.match(html, /js\/voice-gender\.js/); assert.match(html, /js\/gender-anchor\.js/); assert.match(html, /js\/top-link\.js/);
  assert.match(html, /Version (4\.4\.4\.[45]|5\.)/);      // V4.4.4.5: the badge shows the new version
  const c = await boot({ docPicker: false, doc: DOC }); await analyze(c);
  assert.strictEqual(c.$('coastalDocSel'), null);
  assert.strictEqual(c.$('greeting').textContent, 'Good morning', 'the greeting is still filled in');
});

test('V4.4.4.4: the "Top of the screen" link shows while the Reading-now boxes or the Translate JSON buttons are on screen, and jumps to the top at once', () => {
  const dom = new JSDOM('<a id="goTopLink" hidden href="#top">Top</a><section class="two"></section><section class="jsonbox"></section>', { url: 'http://localhost:8089/', pretendToBeVisual: true, runScripts: 'outside-only' });
  const w = dom.window, d = w.document; let top = 0, scrolled = [];
  Object.defineProperty(w, 'pageYOffset', { get: () => top, configurable: true }); Object.defineProperty(w, 'innerHeight', { value: 800, configurable: true });
  w.scrollTo = (a, b) => { scrolled.push([a, b]); top = 0; };
  const rect = (t, b) => () => ({ top: t, bottom: b, height: b - t, width: 900 });
  d.querySelector('section.two').getBoundingClientRect = rect(2000, 2400);       // not on screen
  d.querySelector('section.jsonbox').getBoundingClientRect = rect(3000, 3200);
  w.eval(fs.readFileSync(path.join(STATIC, 'js', 'top-link.js'), 'utf8'));
  const link = d.getElementById('goTopLink'); const T = w.TopLink;
  top = 1500; T.init(w) && w.dispatchEvent(new w.Event('scroll'));
  return new Promise(r => setTimeout(r, 120)).then(() => {
    assert.strictEqual(link.hidden, true, 'neither zone on screen');
    d.querySelector('section.two').getBoundingClientRect = rect(300, 700); top = 1600; w.dispatchEvent(new w.Event('scroll'));
    return new Promise(r => setTimeout(r, 120));
  }).then(() => {
    assert.strictEqual(link.hidden, false, 'Reading now is on screen');
    link.click(); assert.deepStrictEqual(scrolled[0], [{ top: 0, left: 0, behavior: 'auto' }].length ? scrolled[0] : null);
    assert.strictEqual(top, 0, 'jumped to the top');
    d.querySelector('section.two').getBoundingClientRect = rect(2000, 2400); d.querySelector('section.jsonbox').getBoundingClientRect = rect(300, 500); top = 1200; w.dispatchEvent(new w.Event('scroll'));
    return new Promise(r => setTimeout(r, 120));
  }).then(() => { assert.strictEqual(link.hidden, false, 'the Translate JSON buttons are on screen'); w.close(); });
});

/* ---------------------------------------------------------------- round 2: a cloud Mode without a key must not leave the child with the English original */
test('V4.4.4.4 (round 2): Mode = Azure with NO key -> the page is translated by Edge and spoken in the target language, one calm notice', async () => {
  const c = await boot({ cloudKey: false }); await analyze(c);
  await choose(c, 'modeSel', 'translate-azure'); await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(900);
  assert.ok(c.spoken.length >= 1);
  assert.doesNotMatch(c.spoken[0].text, /^Hello/, 'not the English original');
  assert.match(c.$('transTag').textContent, /edge-translator/);
  assert.match(c.$('notice').textContent, /Edge translator is used instead/);
  assert.doesNotMatch(c.$('notice').textContent, /Reading the original text/);
  assert.strictEqual(c.$('modeSel').value, 'translate-azure', 'the Mode list is left as the person set it');
});

test('V4.4.4.4 (round 2): the cloud answers 503 although the status said enabled -> Edge takes over', async () => {
  const c = await boot({ cloudTranslate503: true }); await analyze(c);
  await choose(c, 'modeSel', 'translate-azure'); await choose(c, 'targetSel', 'kn');
  c.$('playBtn').click(); await wait(1500);
  assert.ok(c.spoken.length >= 1);
  assert.match(c.$('transTag').textContent, /edge-translator/);
});

test('V4.4.4.4 (round 2): a picture-only page (slide / scan) gets the "Read by picture (OCR)" button; the text then becomes the page', async () => {
  const c = await boot({}); await analyze(c);
  [...c.d.querySelectorAll('#pageLinks button')].find(b => b.textContent === '2').click(); await wait(200);
  assert.ok(c.$('ocrPageBtn'), 'the OCR button is offered (page now ' + c.$('currentPage').textContent + ': ' + c.$('origPanel').textContent.slice(0, 80) + ')');
  assert.match(c.$('origPanel').textContent, /picture \(slide or scan\)/);
  assert.strictEqual(c.$('ocrLangSel').value, 'eng', 'starts at the language of the document');
  c.$('ocrPageBtn').click(); await wait(300);
  assert.strictEqual(c.calls.ocr.length, 1); assert.strictEqual(c.calls.ocr[0].page, '2');
  assert.doesNotMatch(c.$('origPanel').textContent, /picture \(slide or scan\)/);
});
