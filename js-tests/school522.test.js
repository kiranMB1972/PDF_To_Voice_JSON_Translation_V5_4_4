// V5.2.2 SCHOOL EDITION - the private-edition mode and its styles are not reachable in any way
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..'), STATIC = path.join(ROOT, 'src/main/resources/static');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const WORDS = /adult|18\+\)|\(18\+|deep voiced|sultry|syrup|husky/i;

test('V5.2.2 SCHOOL: the page (comments removed) has no such option, style, script or word, and the mode is switched off before app.js runs', () => {
  const h = read('src/main/resources/static/index.html'), live = h.replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(live, /value="adults"|value="deepfemale"/);
  assert.doesNotMatch(live, /deep-female\.js|adults-lock\.js|admin-features\.js/);
  assert.doesNotMatch(live.replace(/<script>window\.PDFVOICE_NO_ADULTS = true;<\/script>/, ''), WORDS);
  assert.ok(live.indexOf('window.PDFVOICE_NO_ADULTS = true') < live.indexOf('js/app.js'), 'switched off before app.js');
});

test('V5.2.2 SCHOOL: the switched-off scripts are not in the web folder (cannot be loaded by a browser)', () => {
  for (const f of ['js/deep-female.js', 'js/adults-lock.js', 'school/admin-features.js']) assert.ok(!fs.existsSync(path.join(STATIC, f)), f);
  assert.ok(fs.existsSync(path.join(ROOT, 'disabled-private-edition/deep-female.js')), 'kept outside the web folder');
});

test('V5.2.2 SCHOOL: server defaults and edition files never offer the mode; help files and docs do not mention it', () => {
  assert.match(read('src/main/java/com/org/pdfplatform/edition/EditionConfig.java'), /filter\(a -> !"adults"\.equals\(a\)\)/);
  assert.match(read('src/main/java/com/org/pdfplatform/features/FeatureFlags.java'), /deep-female-adults:false/);
  for (const f of ['general', 'school', 'elders', 'youth']) assert.doesNotMatch(read('config/editions/' + f + '.properties'), WORDS, f);
  for (const f of ['README.md', 'HELPME.md', 'DeveloperInstructions.md', 'CHANGES.md', 'EditionStudio/README.md']) assert.doesNotMatch(read(f), WORDS, f);
});

test('V5.2.2 SCHOOL: audience modes are Students, Elders and Youth only', () => {
  global.window = undefined;
  const A = require(path.join(STATIC, 'js/audience.js'));
  assert.deepStrictEqual(Object.keys(A.MODES), ['students', 'elders', 'youth']);
  assert.ok(Object.values(A.MODES).every(m => m.filter === true), 'every mode uses the family-friendly filter');
});
