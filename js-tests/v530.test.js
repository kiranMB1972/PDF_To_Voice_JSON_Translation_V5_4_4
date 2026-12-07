// V5.3.0 - HD flare (no HD corner), robot loop, lighter heading, auto Analyze + language list, JSON-board highlight, confetti, swish, Cosmos Window, South Indian accent only.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), S = path.join(R, 'src', 'main', 'resources', 'static'), rd = f => fs.readFileSync(path.join(S, f), 'utf8'), rdc = f => fs.readFileSync(path.join(R, 'cosmos-service', f), 'utf8');
test('V5.3.0 the gold HD corner is gone; the flare + leaking HD text exist', () => {
  const css = rd('css/v530.css'); assert.match(css, /\.lp-chip\[data-hd="1"\]:after\s*\{\s*content:\s*none/); assert.match(css, /wnHdSweep/); assert.match(css, /wnHdLeak/);
});
test('V5.3.0 robot arms and legs loop for ever in every mode', () => {
  const css = rd('css/v530.css'); ['wnArmL', 'wnArmR', 'wnLeg'].forEach(k => assert.match(css, new RegExp('animation: ' + k + ' 1\\.1s ease-in-out infinite !important')));
  assert.match(css, /html\.wn-lite \.darcl-bot \*[^{]*\{[^}]*animation-iteration-count: infinite !important/);
});
test('V5.3.0 heading 3D is light (no 9-step extrusion)', () => { const m = /html \.hero h1\.gold-3d[^{]*\{([^}]*)\}/.exec(rd('css/v530.css')); assert.ok(m); assert.ok((m[1].match(/px/g) || []).length < 14); });
test('V5.3.0 core + cosmos load as modules and expose their API', () => {
  const c = require('../src/main/resources/static/js/v530-core.js'), k = require('../cosmos-service/ui/cosmos.js');
  ['confetti', 'swish', 'flare', 'openList'].forEach(n => assert.equal(typeof c[n], 'function')); assert.equal(k.topics.length, 14); assert.ok(k.facts.length >= 10);
  const m = k.moon(new Date(Date.UTC(2000, 0, 6, 18, 14))); assert.ok(m.illum < 0.01, 'new moon on 6 Jan 2000');
});
test('V5.3.0 every Cosmos topic has steps, a drawing and a quiz with a valid answer', () => {
  const k = require('../cosmos-service/ui/cosmos.js');
  k.topics.forEach(t => { assert.ok(t.steps.length >= 4, t.id); t.steps.forEach(s => assert.ok(s[0] === 'T' || s[0] === 'D')); assert.ok(t.q[2] >= 0 && t.q[2] < t.q[1].length, t.id); });
});
test('V5.3.0 index.html loads the new files, shows 5.3.0, swish replaced', () => {
  const h = rd('index.html'); assert.match(h, /css\/v530\.css/); assert.match(h, /js\/v530-core\.js/); assert.match(h, /js\/cosmos-loader\.js/); assert.match(h, /school\/admin-cosmos\.js/); assert.ok(!/v530-cosmos|cosmos\.css/.test(h.replace(/<!--[\s\S]*?-->/g, '')), 'Cosmos files are served by the Cosmos service, not by the reader'); assert.match(h, /Version 5\.(3\.[0-9](\.[0-9])?|4(\.[0-9])?)</);   /* V5.4.1 */   // V5.3.1 (V5.3.3.1: a fourth number is allowed)
  assert.ok(!/^\s*<script src="js\/v525-swish\.js/m.test(h.replace(/<!--[\s\S]*?-->/g, '')));
});
test('V5.3.1 Spanish and French are rolled back to their own Spain / France voices; Arabic / Persian / Urdu keep the South Indian accent', () => {
  const a = rd('js/app.js'); assert.match(a, /function southOnly\(\)/); assert.match(a, /function southEnglish\(code\) \{ return code === 'en' && window\.PDFVOICE_EN_SOUTH !== false; \}/); assert.match(a, /allowOtherAccent: indian && code0 !== 'en' && !southOnly\(\)/);
  const h = rd('js/v53-hd.js'); assert.match(h, /es: \['es', 'ES'\], fr: \['fr', 'FR'\]/);   // V5.3.1
});
test('SCHOOL edition holds no adult material at all (reader, Cosmos service, Java)', () => {
  const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]) : [];
  const files = walk(S).concat(walk(path.join(R, 'cosmos-service')));
  const bad = files.filter(f => /\.(js|css|html|java)$/.test(f) && /pvad|After Dark|afterdark/.test(fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '')));
  assert.deepEqual(bad, []); assert.ok(!walk(path.join(R, 'cosmos-service', 'ui')).some(f => /ext-/.test(path.basename(f))), 'no edition extension files');
});
test('Cosmos stays OFF unless the Admin enables it; the loader asks the flag first and the service second', () => {
  const l = rd('js/cosmos-loader.js'); assert.match(l, /cosmosEnabled/); assert.match(l, /2500/); assert.match(l, /'\/api\/v1\/features'/); assert.ok(l.indexOf('apply(j)') > 0 && l.indexOf('check') > 0); assert.match(l, /function apply\(j\)[\s\S]*if \(on\)[\s\S]*load\(\)/);
  assert.match(fs.readFileSync(path.join(R, 'src/main/java/com/org/pdfplatform/features/FeatureFlags.java'), 'utf8'), /getProperty\(COSMOS, "false"\)/);
  assert.match(fs.readFileSync(path.join(R, 'Start_Cosmos.bat'), 'utf8'), /cosmos-enabled=true/);
});
test('Cosmos service: async, non-blocking, CompletableFuture + virtual threads, 127.0.0.1 only, JDK only', () => {
  const j = rdc('CosmosServer.java'); assert.match(j, /CompletableFuture/); assert.match(j, /newVirtualThreadPerTaskExecutor/); assert.match(j, /setExecutor\(Runnable::run\)/); assert.match(j, /127\.0\.0\.1/);
  assert.ok(!/import org\.springframework|import org\.apache/.test(j));
});
test('Cosmos never covers the reader: no resident cards, only a slim edge tab; comets peek from the edge', () => {
  const c = rdc('ui/cosmos.js'); assert.ok(!/createElement\('div'\)[^;]*cz-fact|el\('div', 'cz-fact'/.test(c)); assert.match(c, /cz-edge/); assert.match(c, /function free\(/); assert.match(rdc('ui/cosmos.css'), /\.cz-edge[^{]*\{[^}]*translateX\(-30px\)/);
});
