'use strict';
// V5.3 - one tab, no "Edge language packs" window, HD mark on the 15 chips, DARCL robot keeps moving, Test translation retired, panel widths, heading, volume pill.
// Same file in the school (V5_3) and private (PV5_3) editions.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..'), STATIC = path.join(ROOT, 'src', 'main', 'resources', 'static');
const read = f => fs.readFileSync(path.join(STATIC, f), 'utf8');
const readRoot = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('V5.3 single tab: only the OLDER tab answers, so two tabs started together never BOTH give way', () => {
  const ST = require(path.join(STATIC, 'js', 'single-tab.js'));
  assert.strictEqual(ST._older({ t: 1, id: 'b' }, { t: 2, id: 'a' }), true);
  assert.strictEqual(ST._older({ t: 2, id: 'a' }, { t: 1, id: 'b' }), false);
  assert.strictEqual(ST._older({ t: 5, id: 'a' }, { t: 5, id: 'b' }), true, 'same moment: the id decides');
  assert.strictEqual(ST._older({ t: 5, id: 'b' }, { t: 5, id: 'a' }), false, '...and only ONE of the two is older');
});

test('V5.3 single tab: two tabs in one browser end with exactly one working tab', async () => {
  // a tiny in-memory BroadcastChannel shared by two windows
  const chans = [];
  function BC() { this.onmessage = null; chans.push(this); }
  BC.prototype.postMessage = function (d) { const me = this; chans.forEach(c => { if (c !== me) setTimeout(() => c.onmessage && c.onmessage({ data: JSON.parse(JSON.stringify(d)) }), 1); }); };
  const mk = () => { const d = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost:8089/?studio=1', runScripts: 'outside-only' }); d.window.BroadcastChannel = BC; d.window.close = () => {}; return d.window; };
  const ST = require(path.join(STATIC, 'js', 'single-tab.js'));
  const w1 = mk(), w2 = mk();
  ST.start(w1); ST.start(w2);
  await new Promise(r => setTimeout(r, 2200));
  const notes = [w1, w2].filter(w => w.document.getElementById('singleTabNote')).length;
  w1.close(); w2.close();
  assert.strictEqual(notes, 1, 'one tab shows the note (it could not close), the other keeps working - never both');
});

test('V5.3 Test translation is retired from the screen (hidden + disabled, still in the page) and its success notice is switched off', () => {
  const html = read('index.html'), app = read('js/app.js');
  assert.match(html, /<button id="selfTestBtn" type="button" class="ghost wn-retired" hidden disabled tabindex="-1" aria-hidden="true">Test translation<\/button>/);
  assert.match(html, /Version 5\.(3|4)/);   /* V5.4: also 5.4 */
  assert.match(app, /\/\* V5\.3: "Test translation" retired - the "Edge translates to <Language>" notice is switched off/);
  assert.match(app, /\.then\(function \(t\) \{ status\(''\); refreshEngine\(\); \}\);/);
  assert.doesNotMatch(read('js/edge-translate.js').replace(/\/\*[\s\S]*?\*\//g, ''), /Press "Test translation"/);
});

test('V5.3 look rules: volume pill lower, panels one inch, heading also in lite mode, robot layers', () => {
  const css = read('css/v53.css');
  assert.match(css, /#wnVol \{ top: 238px;[^}]*border-radius: 20px;/);
  assert.match(css, /\.two\.signboards:not\(\.json-boards\) \{ grid-template-columns: minmax\(0, calc\(\(100% - 18px\) \/ 2 - 96px\)\) minmax\(0, 1fr\); \}/);
  assert.match(css, /html \.hero h1\.gold-3d, html\.wn-lite \.hero h1\.gold-3d \{/);
  assert.match(css, /html\.wn-lite \.darcl-bot \.dr-body[^{]*\{ animation-play-state: running !important; \}/);
  assert.match(css, /@keyframes drWalkX/);
  const html = read('index.html');
  assert.ok(html.indexOf('css/v53.css') > html.indexOf('css/v525-look.css'), 'v53.css loads last');
});

test('V5.3 DARCL robot: the picture sits in its own .dr-body layer', async () => {
  const d = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }), w = d.window;
  try {
    w.eval(read('js/darcl-robot.js'));
    await new Promise(r => setTimeout(r, 50));
    const bot = w.document.getElementById('darclBot');
    assert.ok(bot, 'robot added');
    assert.ok(bot.querySelector('.dr-body svg'), 'svg inside .dr-body');
  } finally { w.close(); }
});

test('V5.3 HD voices: 15 chips mapped; Tulu / Konkani / Arebhashe read by the Kannada HD voice, Sanskrit by the Hindi one; Spanish stays Spain', () => {
  const HD = require(path.join(STATIC, 'js', 'v53-hd.js'));
  assert.strictEqual(Object.keys(HD.MAP).length, 15);
  const V = [{ name: 'Microsoft Sapna Online (Natural) - Kannada (India)', lang: 'kn-IN' }, { name: 'Microsoft Helena - Spanish (Spain)', lang: 'es-ES' },
             { name: 'Microsoft Dalia Online (Natural) - Spanish (Mexico)', lang: 'es-MX' }, { name: 'Microsoft Elvira Online (Natural) - Spanish (Spain)', lang: 'es-ES' }];
  ['kn', 'tcy', 'kok', 'kn-arebhashe'].forEach(c => assert.match(HD.hdFor(c, V).name, /Sapna/, c));   // round 3: Sanskrit is read by the Hindi HD voice
  assert.match(HD.hdFor('sa', V.concat([{ name: 'Microsoft Swara Online (Natural) - Hindi (India)', lang: 'hi-IN' }])).name, /Swara/);
  assert.match(HD.hdFor('es', V).name, /Elvira/);   // V5.3.1: rolled back - Spanish keeps its own Spain HD voice (V5.3.0 had /Sapna/)
  assert.strictEqual(HD.hdFor('ta', V), null);
  const hv = require(path.join(STATIC, 'js', 'hd-voice.js'));
  assert.strictEqual(hv.LANGS.length, 15);
  assert.deepStrictEqual(hv.missing(V).indexOf('Tulu'), -1, 'Tulu has its (Kannada) HD voice');
});

test('V5.3 the "Edge language packs" window is closed by the launchers and the report closes itself', () => {
  ['Run_All.bat', 'Application_run.bat', 'Application_run_with_RabbitMQ.bat', 'ApplicationRun.bat', 'open 8089PortBrowserWindow.bat', 'Stop_Application.bat', 'scripts/Application_run_jar.bat']
    .forEach(f => assert.match(readRoot(f), /WINDOWTITLE eq Administrator: Edge language packs\*/, f));
  assert.doesNotMatch(readRoot('Run_All.bat'), /^\s*if exist "%ROOT%Models_Report\.bat" start/m);
  assert.match(readRoot('Models_Report.bat'), /if \/i not "%~1"=="\/watch" \( .* exit \/b 0 \)/);
});

test('V5.3 the robot clears Edge\'s last session before it opens the one window', () => {
  const j = readRoot('robot/src/com/org/robot/Robot.java');
  assert.match(j, /static void clearLastSession\(String profile\)/);
  assert.match(j, /clearLastSession\(profile\);/);
});

test('V5.3 language-model vault: Run_All.bat saves %USERPROFILE%\\MS_Edge_VoiceModelsBackup_<version>.ZIP after the build (background, low priority) and when it stops', () => {
  const ra = readRoot('Run_All.bat');
  assert.match(ra, /set "APPVER=P?V5_(3(_\d+)*|4(_\d+)*)"/   /* V5.3.3.3 test housekeeping: any 5.3.x name (was (_[01])? - the rest of the vault checks never ran after 5.3.1) */);
  const iBuild = ra.indexOf('\n:make_edition'), iVault = ra.indexOf('Vault_Language_Models.ps1" -Version "%APPVER%"');
  assert.ok(iBuild > 0 && iVault > iBuild, 'vault starts right after the builds succeeded');
  assert.match(ra, /start "" \/min \/low powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%ROOT%scripts\\Vault_Language_Models\.ps1"/);
  const ps = readRoot('scripts/Vault_Language_Models.ps1');
  assert.match(ps, /MS_Edge_VoiceModelsBackup_\{0\}\.ZIP" -f \$Version/);
  assert.match(ps, /EdgeTranslateKitLanguagePack/); assert.match(ps, /Speech_OneCore\\Voices\\Tokens/);
  assert.match(ps, /never replaced by a smaller one|FEWER model files/);
  assert.match(ps, /Move-Item -LiteralPath \$part -Destination \$Out -Force/, 'written to a temp file first, swapped in at the end');
  assert.match(readRoot('Models_Home.bat'), /Restore_From_Vault\.ps1" -ProfileDir "%MH_HOME%"/);
  assert.match(readRoot('Restore_Language_Models.bat'), /MS_Edge_VoiceModelsBackup\*\.ZIP/);
  assert.match(readRoot('Make_Edition.bat'), /Restore_From_Vault\.ps1 Vault_Language_Models\.ps1/);
  assert.match(readRoot('scripts/Restore_From_Vault.ps1'), /if \(Test-Path \$dest\) \{ continue \}/, 'never overwrites a model that is there');
});

test('V5.3 round 2: after the application is closed the LATEST models go into the vault (Vault_Language_Models.bat from the stop scripts), and an UPDATED pack replaces the old one', () => {
  const vb = readRoot('Vault_Language_Models.bat');
  assert.match(vb, /set "APPVER=P?V5_(3(_\d+)*|4(_\d+)*)"/   /* V5.3.3.3 test housekeeping: any 5.3.x name (was (_[01])? - the rest of the vault checks never ran after 5.3.1) */);
  assert.match(vb, /Edge_Window_Open\.ps1/, 'waits until the app\'s Edge window is closed');
  assert.match(vb, /set "VS=%~dp0scripts\\Vault_Language_Models\.ps1"/); assert.match(vb, /-File "%VS%" -Version "%APPVER%"/);
  ['Stop_Application.bat', 'scripts/Stop_Edition.bat'].forEach(f => assert.match(readRoot(f), /start "" \/min \/low cmd \/c ""%~dp0Vault_Language_Models\.bat" quiet"/, f));
  assert.match(readRoot('Run_All.bat'), /start "" \/min \/low cmd \/c ""%ROOT%Vault_Language_Models\.bat" quiet"/);
  assert.match(readRoot('Make_Edition.bat'), /copy \/y "%ROOT%Vault_Language_Models\.bat" "%OUT%\\Vault_Language_Models\.bat"/);
  const ps = readRoot('scripts/Vault_Language_Models.ps1');
  assert.match(ps, /if \(\$oldPairs -gt \$pairs\)/, 'the guard counts language pairs, so a newer pack with fewer files still replaces the old one');
  assert.doesNotMatch(ps.split('\n').filter(l => !/^\s*#/.test(l)).join('\n'), /\[int\]\$old\[1\] -gt \$modelFiles/);
});

test('V5.3 round 3: Sanskrit is shown in Devanagari (like its chip) and read by the Hindi HD voice; Konkani / Tulu unchanged', () => {
  const C = require(path.join(STATIC, 'js', 'coastal-langs.js'));
  const m = {}, w = { localStorage: { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } } };
  w.localStorage.setItem('pdfvoice.coastal.script.sa', 'knda');                                  // an old saved Kannada choice from an earlier version
  assert.strictEqual(C.scriptPref('sa', w), 'deva'); assert.strictEqual(C.voiceLang('sa', w), 'hi');
  assert.strictEqual(C.forReading('sa', 'ಮಮ ಪಿತರಂ', w), 'मम पितरं', 'Kannada letters -> Devanagari');
  assert.strictEqual(C.voiceLang('kok', w), 'kn'); assert.strictEqual(C.voiceLang('tcy', w), 'kn');
  assert.deepStrictEqual(require(path.join(STATIC, 'js', 'v53-hd.js')).MAP.sa, ['hi', 'IN']);
});

test('V5.3 round 3: split English letters are rejoined for the translator only ("y o ur" -> "your"), real words and initials stay', () => {
  const S = require(path.join(STATIC, 'js', 'v53-splitwords.js'));
  const ok = { 'Is this y o ur wallet sir?': 'Is this your wallet sir?', 'He was s t anding': 'He was standing', 'to his rig h t side': 'to his right side',
    'the h ouse is big': 'the house is big', 'J K Rowling wrote a book': 'J K Rowling wrote a book', 'I am a boy': 'I am a boy', 'y o u are here': 'you are here',
    'p o l i c e man': 'police man', 'I a m happy': 'I am happy', 'Pick out the words from the passage': 'Pick out the words from the passage' };
  for (const [k, v] of Object.entries(ok)) assert.strictEqual(S.fix(k), v, k);
  const app = read('js/app.js');
  assert.match(app, /function anchoredText\(i\) \{ var t = pageText\(i\), m = genderMap\(\); if \(window\.WNSplitWords\)/, 'translator input only');
  const html = read('index.html'); assert.ok(html.indexOf('js/v53-splitwords.js') > 0 && html.indexOf('js/v53-splitwords.js') < html.indexOf('js/app.js?'), 'loaded before app.js');
});
