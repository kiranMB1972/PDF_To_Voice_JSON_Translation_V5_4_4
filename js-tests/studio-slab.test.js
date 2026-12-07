'use strict';
// V4.4.4.4.4 - the Edition Studio slab: admin-only (?studio=1), one window, handle slides it, "not running" notice.
const test = require('node:test'), assert = require('node:assert');
const { JSDOM } = require('jsdom'); const path = require('path'), fs = require('fs');
const code = fs.readFileSync(path.join(__dirname, '..', 'src/main/resources/static/js/studio-slab.js'), 'utf8');
const opened = []; test.after(() => opened.forEach(w => w.close()));      // stops the page's 6-second Studio check
async function page(url, fetchImpl, width) {
  const dom = new JSDOM('<!DOCTYPE html><body><button id="schoolTab">School</button></body>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.fetch = fetchImpl || (() => Promise.resolve({})); w.innerWidth = width || 1600;
  opened.push(w); w.eval(code); await new Promise(r => setTimeout(r, 25)); return w;      // the script starts when the page has finished loading
}
test('a normal page (no ?studio=1) never shows the slab - client editions are untouched', async () => {
  const w = await page('http://localhost:8089/'); assert.equal(w.document.getElementById('studioSlab'), null);
});
test('?studio=1 docks ONE slab on the right with the Studio iframe (embed mode) and a handle', async () => {
  const w = await page('http://localhost:8089/?studio=1'); const s = w.document.getElementById('studioSlab');
  assert.ok(s); assert.equal(w.document.querySelectorAll('#studioSlab').length, 1);
  assert.match(w.document.getElementById('studioFrame').src, /^http:\/\/localhost:8100\/\?embed=1$/);
  assert.ok(w.document.getElementById('studioHandle'));
});
test('the choice is remembered for the tab (a later page without the parameter still shows it)', async () => {
  const w = await page('http://localhost:8089/?studio=1'); assert.equal(w.StudioSlab.wanted(w), true);
  assert.equal(w.sessionStorage.getItem('pdfvoice.studio'), '1');
});
test('the handle slides the slab away and back', async () => {
  const w = await page('http://localhost:8089/?studio=1'); const s = w.document.getElementById('studioSlab'), h = w.document.getElementById('studioHandle');
  assert.ok(!/closed/.test(s.className)); h.onclick(); assert.ok(/closed/.test(s.className)); assert.equal(h.getAttribute('aria-expanded'), 'false'); h.onclick(); assert.ok(!/closed/.test(s.className));
});
test('a narrow screen starts with the slab slid away', async () => {
  const w = await page('http://localhost:8089/?studio=1', null, 900); assert.ok(/closed/.test(w.document.getElementById('studioSlab').className));
});
test('when Studio is not running the slab says so', async () => {
  const w = await page('http://localhost:8089/?studio=1', () => Promise.reject(new Error('down'))); await new Promise(r => setTimeout(r, 30));
  assert.ok(/off/.test(w.document.getElementById('studioSlab').className));
});
test('the School tab is above the slab and the top bar is above both (z-index order)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src/main/resources/static/css/studio-slab.css'), 'utf8');
  const school = fs.readFileSync(path.join(__dirname, '..', 'src/main/resources/static/school/school.css'), 'utf8');
  assert.equal(+/#studioSlab \{[^}]*z-index:(\d+)/.exec(css)[1], 30); assert.equal(+/\.school-tab \{[^}]*z-index:(\d+)/.exec(school)[1], 40);
});
