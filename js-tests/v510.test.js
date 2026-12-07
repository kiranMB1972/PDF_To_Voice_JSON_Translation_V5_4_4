// V5.1.0 - repeated Edge model-wait messages stay quiet.
const test = require('node:test');
const assert = require('node:assert');
const VE = require('../src/main/resources/static/js/visual-errors.js');

function fakeBox() {
  const mk = () => ({ style: { setProperty() {} }, appendChild() {}, set innerHTML(v) {}, className: '', hidden: false, addEventListener() {}, setAttribute() {}, childNodes: [] });
  const doc = { createElement: () => Object.assign(mk(), { textContent: '' }), createTextNode: t => ({}) };
  const box = Object.assign(mk(), { ownerDocument: doc }); return box;
}

test('V5.1.0: the same Edge model-wait message is shown once, then kept quiet', () => {
  const box = fakeBox();
  VE.render(box, { sev: 'error', code: 'EDGE_MODEL_STALLED', title: 'wait', message: 'Edge sent nothing for the Tamil model for 60 seconds' });
  assert.strictEqual(box.hidden, false, 'first time: shown (small information card)');
  assert.match(box.className, /\binfo\b/, 'shown as information, not an error');
  VE.render(box, { sev: 'error', code: 'EDGE_MODEL_STALLED', title: 'wait', message: 'again' });
  assert.strictEqual(box.hidden, true, 'repeat: hidden - no flashing');
});

test('V5.1.0: other messages are not quieted', () => {
  const box = fakeBox();
  VE.render(box, { sev: 'error', code: 'SOME_OTHER_CODE', title: 'x', message: 'm' });
  VE.render(box, { sev: 'error', code: 'SOME_OTHER_CODE', title: 'x', message: 'm' });
  assert.strictEqual(box.hidden, false);
});
