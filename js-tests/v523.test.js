// V5.2.3 - Tulu / Sanskrit / Konkani never loop when the language hub cannot answer: Edge translates the page into Kannada, the panel says so, nothing is saved as the real translation.
const test = require('node:test');
const assert = require('node:assert');
const { boot, analyze, choose, wait } = require('./harness-4444.js');

test('hub down: Tulu page comes out in Kannada (Edge), labelled, not cached as Tulu', async () => {
  const c = await boot({ coastalDown: true });
  await analyze(c);
  await choose(c, 'targetSel', 'tcy'); await wait(400);
  const read = c.$('readingPreview').textContent;
  assert.ok(/ಅನುವಾದ/.test(read), 'Kannada text from Edge is shown: ' + read);
  assert.ok(!/Translating to|is late/.test(read), 'no waiting / late text');
  assert.ok(/Kannada instead of Tulu/.test(c.$('transTag').textContent), 'the tag says what happened: ' + c.$('transTag').textContent);
  assert.ok(c.calls.translate.some(t => t.target === 'kn'), 'Edge was asked for Kannada');
  assert.ok(c.calls.coastal.length >= 1, 'the hub was tried first');
  assert.ok(/not available right now/.test(c.$('notice').textContent || c.d.body.textContent), 'a notice explains it');
});

test('hub down: the hub is not hammered - one try per page, no endless retry', async () => {
  const c = await boot({ coastalDown: true });
  await analyze(c);
  await choose(c, 'targetSel', 'sa'); await wait(800);
  const hubTries = c.calls.coastal.length;
  await wait(800);
  assert.ok(c.calls.coastal.length === hubTries, 'no further hub calls once the page is shown (' + hubTries + ')');
  assert.ok(/ಅನುವಾದ/.test(c.$('readingPreview').textContent));
});

test('hub working: the real translation is used, no fallback', async () => {
  const c = await boot({});
  await analyze(c);
  await choose(c, 'targetSel', 'kok'); await wait(400);
  assert.ok(/^CO-kok/.test(c.$('readingPreview').textContent.trim()) || /CO-kok/.test(c.$('readingPreview').textContent), c.$('readingPreview').textContent);
  assert.ok(!/instead of/.test(c.$('transTag').textContent));
});

test('"Test translation" still shows the hub\'s real error (no silent stand-in)', async () => {
  const c = await boot({ coastalDown: true });
  await analyze(c);
  await choose(c, 'targetSel', 'tcy'); await wait(300);
  c.$('selfTestBtn').disabled = false;   // V5.3: retired from the screen (hidden + disabled); the code behind it is unchanged
  c.$('selfTestBtn').click(); await wait(400);
  assert.ok(/could not translate|not running|Coastal/i.test(c.d.body.textContent));
});

test('Sanskrit, Tulu and Konkani get their own chips beside the others, and a click switches the language', async () => {
  const { JSDOM } = require('jsdom'); const fs = require('fs');
  const dom = new JSDOM('<select id="targetSel"><option value="orig">o</option><option value="sa">sa</option><option value="tcy">tcy</option><option value="kok">kok</option></select><div id="langPacks"><div class="lp-row"></div></div>', { runScripts: 'outside-only', url: 'http://localhost:8089/' });
  dom.window.eval(fs.readFileSync(__dirname + '/../src/main/resources/static/js/v522-layout.js', 'utf8'));
  await wait(1800);
  const d = dom.window.document;
  ['sa', 'tcy', 'kok'].forEach(c => assert.ok(d.querySelector('.lp-row .wn-chip-' + c), 'chip for ' + c));
  let changed = 0; d.getElementById('targetSel').addEventListener('change', () => changed++);
  d.querySelector('.wn-chip-tcy').click();
  assert.strictEqual(d.getElementById('targetSel').value, 'tcy'); assert.strictEqual(changed, 1);
  dom.window.close();                                  // stops the page's own timers so the test run can end
});
