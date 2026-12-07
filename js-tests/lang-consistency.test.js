// V4.4.4.4.2 - LANGUAGE TABLES MUST AGREE. Going from 11 to 22 languages should be "add a row", never "hunt for the list nobody updated".
// This test names exactly which table is missing a language.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'src', 'main');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const SCHEDULED_22 = ['as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur', 'mai'];
const ELEVEN = ['kn', 'ta', 'te', 'ml', 'ur', 'hi', 'mr', 'es', 'fr', 'ar', 'fa'];

test('the Java language list (AppLanguage) and the voice table (AccentControlService) agree for every offered language', () => {
  const langs = read('java/com/org/pdfplatform/model/AppLanguage.java'), voices = read('java/com/org/pdfplatform/service/AccentControlService.java');
  const rows = [...langs.matchAll(/\("([a-z]+)", "([a-z]+-[A-Z]+)"/g)].map(m => ({ code: m[1], bcp47: m[2] }));
  assert.ok(rows.length >= 10, 'AppLanguage rows found: ' + rows.length);
  const missing = rows.filter(r => r.code !== 'en' && !voices.includes('"' + r.bcp47 + '-')).map(r => r.code + ' (' + r.bcp47 + ')');
  assert.deepStrictEqual(missing, [], 'languages with no voice in AccentControlService: ' + missing);
});

test('the Edge translator list (EdgeTranslate.TARGETS) is a subset of the Java language list', () => {
  const langs = read('java/com/org/pdfplatform/model/AppLanguage.java');
  const javaCodes = [...langs.matchAll(/\("([a-z]+)", "[a-z]+-[A-Z]+"/g)].map(m => m[1]);
  const ET = require(path.join(root, 'resources/static/js/edge-translate.js'));
  const missing = ET.TARGETS.filter(c => !javaCodes.includes(c));
  assert.deepStrictEqual(missing, [], 'in EdgeTranslate.TARGETS but not in AppLanguage.java: ' + missing);
});

test('the robot\'s region groups know all 22 scheduled languages and the 11 of this release', () => {
  const app = read('resources/static/js/app.js');
  const m = app.match(/var GROUPS = (\{[\s\S]*?\});/); assert.ok(m, 'GROUPS table found');
  const groups = eval('(' + m[1] + ')'), all = new Set(Object.values(groups).flat());
  const lacking = SCHEDULED_22.concat(ELEVEN).filter(c => !all.has(c));
  assert.deepStrictEqual(lacking, [], 'no region group for: ' + lacking);
});

test('every language in the drop-down of the page is also known to the robot (so a new language gets neighbours at once)', async () => {
  const html = read('resources/static/index.html');
  assert.ok(/id="targetSel"/.test(html));
  const hub = read('resources/static/js/coastal-langs.js');
  const hubCodes = [...hub.matchAll(/code: '([a-z]+)'/g)].map(x => x[1]);
  const app = read('resources/static/js/app.js'), groups = eval('(' + app.match(/var GROUPS = (\{[\s\S]*?\});/)[1] + ')'), all = new Set(Object.values(groups).flat());
  const lacking = hubCodes.filter(c => !all.has(c));
  assert.deepStrictEqual(lacking, [], 'hub languages without a region group: ' + lacking);
});
