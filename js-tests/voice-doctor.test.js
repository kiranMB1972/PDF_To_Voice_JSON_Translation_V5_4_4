'use strict';
const test = require('node:test'), assert = require('node:assert');
const VD = require('../src/main/resources/static/js/voice-doctor.js');
const ES = require('../src/main/resources/static/js/speech.js');
const V = (name, lang) => ({ name, lang });
const env = (voices, behaviour) => {
  const synth = { getVoices: () => voices, cancel() {}, speak(u) { setTimeout(() => behaviour(u), 0); } };
  return { synth, Utterance: function (t) { this.text = t; } };
};
test('audition: started + ended = ok; never started = silent; error is reported', async () => {
  const vs = [V('Elvira', 'es-ES')];
  assert.strictEqual((await VD.audition(env(vs, u => { u.onstart(); u.onend(); }), 'es')).status, 'ok');
  assert.strictEqual((await VD.audition(env(vs, u => u.onend()), 'es')).status, 'silent');
  const r = await VD.audition(env(vs, u => u.onerror({ error: 'audio-hardware' })), 'es');
  assert.deepStrictEqual([r.status, r.error], ['error', 'audio-hardware']);
});
test('audition: Spanish uses the Spain voice, never an Indian one; other-country voice is flagged, no voice is reported', async () => {
  let used; const e = env([V('Neerja', 'en-IN'), V('Elvira', 'es-ES')], u => { used = u.voice.name; u.onstart(); u.onend(); });
  await VD.audition(e, 'es'); assert.strictEqual(used, 'Elvira');
  const o = await VD.audition(env([V('Dalia', 'es-MX')], u => { u.onstart(); u.onend(); }), 'es');
  assert.deepStrictEqual([o.status, o.used], ['other-accent', 'Dalia']);
  assert.strictEqual((await VD.audition(env([V('Neerja', 'en-IN')], () => {}), 'fr')).status, 'no-voice');
});
test('diagnose: old Edge, missing voice and silent voice each give a fix with links', () => {
  const b = VD.browserInfo({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/70.0 Safari/537.36 Edge/18.19041', onLine: true });
  assert.ok(b.legacyEdge && b.windows);
  const d = VD.diagnose({ browser: b, speechApi: true, voices: [V('x', 'en-IN')], languages: [{ code: 'kn', status: 'no-voice', want: 'kn-in' }, { code: 'ta', status: 'silent', used: 'Pallavi', want: 'ta-in' }] });
  assert.ok(d.some(i => /OLD Microsoft Edge/.test(i.text) && i.links.some(l => /microsoft.com\/edge/.test(l[1]))));
  assert.ok(d.some(i => /No Kannada/.test(i.text) && i.links.some(l => l[1] === 'ms-settings:speech')));
  assert.ok(d.some(i => /never started/.test(i.text) && /youtube/.test(i.fix) && i.links.some(l => l[1] === 'ms-settings:windowsupdate')));
});
test('speakable(): symbol-only pieces are skipped, real text is kept', () => {
  assert.strictEqual(ES.speakable('- . + * & ^ % ....'), '');
  assert.strictEqual(ES.speakable('ಕನ್ನಡ ಪಠ್ಯ'), 'ಕನ್ನಡ ಪಠ್ಯ');
  assert.match(ES.speakable('Hello --- world'), /Hello\W+world/);
});
test('pickVoice: Spanish/French pick their own country voice; Indian languages never get a foreign one; fallback only with allowOtherAccent', () => {
  const vs = [V('Neerja', 'en-IN'), V('Elvira', 'es-ES'), V('Denise', 'fr-FR'), V('Guy', 'en-US')];
  assert.strictEqual(ES.pickVoice(vs, { locales: ['es-ES'], names: [], indianOnly: false }).voice.name, 'Elvira');
  assert.strictEqual(ES.pickVoice(vs, { locales: ['fr-FR'], names: [], indianOnly: false }).voice.name, 'Denise');
  assert.strictEqual(ES.pickVoice(vs, { locales: ['kn-IN'], names: [] }).voice, null);
  const p = ES.pickVoice([V('Guy', 'en-US')], { locales: ['en-IN'], names: [], allowOtherAccent: true });
  assert.ok(p.voice && p.otherAccent && !p.exact);
});

test('diagnose: Chrome with missing voices is told to use Edge; every language is judged, not only the auditioned one', () => {
  const b = VD.browserInfo({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/157.0.0.0 Safari/537.36', onLine: true });
  const d = VD.diagnose({ browser: b, speechApi: true, voices: [V('Google \u0939\u093F\u0928\u094D\u0926\u0940', 'hi-IN')], languages: [{ code: 'hi', status: 'ok' }, { code: 'kn', status: 'no-voice', want: 'kn-in' }] });
  assert.ok(d.some(i => /Google Chrome/.test(i.text) && /Microsoft Edge/.test(i.fix)));
  assert.ok(d.some(i => /No Kannada/.test(i.text)));
});

test('V4.4.4.3 update: flag() marks the top link instead of opening a window', () => {
  const link = { className: 'vd-top vd-link', textContent: '🔊 Check voices', title: 'old' };
  const w = { document: { getElementById: id => id === 'voiceDoctorBtn' ? link : null } };
  assert.strictEqual(VD.flag(w, 'A voice could not start'), true);
  assert.match(link.className, /vd-attn/); assert.match(link.textContent, /needs a look/); assert.strictEqual(link.title, 'A voice could not start');
  VD.flag(w, 'again'); assert.strictEqual(link.className.match(/vd-attn/g).length, 1, 'marked once');
  assert.strictEqual(VD.flag({ document: { getElementById: () => null } }, 'x'), false);
});
