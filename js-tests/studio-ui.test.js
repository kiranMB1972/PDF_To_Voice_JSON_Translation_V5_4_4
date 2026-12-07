const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'EditionStudio', 'src', 'main', 'resources', 'static', 'index.html'), 'utf8');
const store = { editions: [] };
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost:8100/', pretendToBeVisual: true, beforeParse(w) {
  w.fetch = (url, o) => { const m = (o && o.method) || 'GET'; let body = {}, st = 200;
    if (url.endsWith('/meta')) body = { audiences: ['students','elders','youth','adults'], styles: ['warm','mother','clearloud'], languages: [{code:'kn',name:'Kannada',active:true},{code:'gu',name:'Gujarati',active:false}], templateMissing: [], templateDir: 'x' };
    else if (url.endsWith('/editions') && m === 'POST') { const f = JSON.parse(o.body); const e = { slug: f.slug, clientName: f.clientName }; store.editions = [e]; body = e; }
    else if (url.endsWith('/editions')) body = store.editions;
    else if (url.endsWith('/builds')) body = [];
    return Promise.resolve({ status: st, json: () => Promise.resolve(body) }); };
  w.HTMLElement.prototype.scrollIntoView = function () { w.__scrolled = this.getAttribute('data-build'); };
  w.matchMedia = () => ({ matches: false });
} });
const w = dom.window, d = w.document, wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let ok = 0, bad = 0; const t = (c, n) => { console.log((c ? 'ok   ' : 'FAIL ') + n); c ? ok++ : bad++; };
  d.getElementById('pw').value = 'x'; w.login(); await wait(100);
  t(d.getElementById('app').style.display === 'flex', 'login opens the studio');
  d.getElementById('slug').value = 'kiran-k'; d.getElementById('client').value = 'Kiran';
  [...d.getElementsByName('aud')].forEach(e => e.checked = e.value === 'elders'); w.fill();
  [...d.getElementsByName('lang')].forEach(e => e.checked = e.value === 'kn');
  w.save(); await wait(200);
  const b = d.querySelector('[data-build="kiran-k"]');
  t(!!b, 'the Build ZIP button of the saved edition exists');
  t(b && /breathe/.test(b.className), 'the Build ZIP button breathes after saving');
  t(w.__scrolled === 'kiran-k', 'the page scrolls to that button');
  t(/glowing/.test(d.getElementById('msg').innerHTML), 'message points to the glowing button');
  await wait(4300); const b2 = d.querySelector('[data-build="kiran-k"]');
  t(b2 && /breathe/.test(b2.className), 'the glow survives the 4-second auto refresh');
  w.startBuild('kiran-k'); await wait(100);
  t(!/breathe/.test(d.querySelector('[data-build="kiran-k"]').className), 'pressing Build ZIP stops the breathing');
  w.scene('nature'); t(!!d.querySelector('#scene iframe'), 'nature screen mounts the animated background');
  w.scene('classic', '#fff4c2'); t(!d.querySelector('#scene iframe'), 'classic screen removes it again');
  console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
