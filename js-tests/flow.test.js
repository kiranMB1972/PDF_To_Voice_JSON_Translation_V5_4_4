const test = require('node:test');
const assert = require('node:assert');
const Flow = require('../src/main/resources/static/js/flow.js');

// a manual clock + timer so nothing waits for real time
function rig(extra = {}) {
  let t = 0; const timers = []; let id = 0;
  const env = Object.assign({ hidden: () => false, inputPending: () => false, longTaskWithin: () => false }, extra.env || {});
  const flow = Flow.create({ now: () => t, env, timers: {
    setTimeout: (f, ms) => { const h = ++id; timers.push({ h, at: t + ms, f }); return h; },
    clearTimeout: h => { const i = timers.findIndex(x => x.h === h); if (i >= 0) timers.splice(i, 1); } } });
  return { flow, env, advance: ms => { t += ms; timers.filter(x => x.at <= t).forEach(x => { timers.splice(timers.indexOf(x), 1); x.f(); }); }, tick: () => t };
}
const deferred = () => { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; };
const flush = () => new Promise(r => setImmediate(r));

test('lanes: the current page goes before the next pages, background work last', async () => {
  const r = rig(); r.flow.configure({ min: 1, max: 1, initial: 1 });
  const order = []; const gate = deferred();
  const first = r.flow.submit({ lane: 'next', key: 'first', run: () => gate.p });          // occupies the only slot
  const a = r.flow.submit({ lane: 'idle', key: 'idle', run: async () => { order.push('idle'); } });
  const b = r.flow.submit({ lane: 'next', key: 'next', run: async () => { order.push('next'); } });
  const c = r.flow.submit({ lane: 'now', key: 'now', run: async () => { order.push('now'); } });   // the burst slot lets the current page start immediately
  await flush(); assert.deepStrictEqual(order, ['now']);
  gate.res(1); await Promise.all([first, a, b, c]);
  assert.deepStrictEqual(order, ['now', 'next', 'idle']);
});

test('parallelism never exceeds the limit (+1 burst slot for the current page)', async () => {
  const r = rig(); r.flow.configure({ min: 1, max: 3, initial: 3 });
  let active = 0, peak = 0; const gates = [];
  const mk = lane => r.flow.submit({ lane, run: () => { active++; peak = Math.max(peak, active); const d = deferred(); gates.push(d); return d.p.then(() => { active--; }); } });
  const jobs = [mk('next'), mk('next'), mk('next'), mk('next'), mk('next')];
  await flush(); assert.strictEqual(peak, 3);
  const cur = mk('now'); await flush(); assert.strictEqual(peak, 4, 'the page being read gets the burst slot');
  while (gates.length) { gates.shift().res(); await flush(); }
  await Promise.all([...jobs, cur]); assert.strictEqual(r.flow.stats().running, 0);
});

test('adaptive: fast answers raise the parallelism, a failure or a slow answer halves it, min/max are respected', async () => {
  const r = rig(); r.flow.configure({ min: 2, max: 6, initial: 2, fastMs: 100, slowMs: 1000 });
  const run = ms => () => { r.advance(ms); return Promise.resolve('ok'); };
  for (let i = 0; i < 40; i++) await r.flow.submit({ lane: 'next', run: run(10) });
  assert.strictEqual(r.flow.limit, 6, 'raised to max');
  await r.flow.submit({ lane: 'next', run: run(2000) });                       // slow answer
  assert.strictEqual(r.flow.limit, 3);
  await r.flow.submit({ lane: 'next', run: () => Promise.reject(new Error('429')) }).catch(() => {});
  assert.strictEqual(r.flow.limit, 2, 'never below min');
  await r.flow.submit({ lane: 'next', run: run(5), score: () => 'ignore' }); assert.strictEqual(r.flow.limit, 2);
  assert.ok(r.flow.stats().raised >= 4 && r.flow.stats().lowered >= 2);
});

test('Edge translator mode: min = max = 1 - one at a time, still prioritised', async () => {
  const r = rig(); r.flow.configure({ min: 1, max: 1, initial: 1 });
  let active = 0, peak = 0;
  const jobs = Array.from({ length: 6 }, () => r.flow.submit({ lane: 'next', run: async () => { active++; peak = Math.max(peak, active); await flush(); active--; } }));
  await Promise.all(jobs); assert.strictEqual(peak, 1); assert.strictEqual(r.flow.limit, 1);
});

test('a new epoch drops waiting work and ABORTS running work: the old language never keeps a slot busy', async () => {
  const r = rig(); r.flow.configure({ min: 1, max: 1, initial: 1 });
  let seenSignal = null; const gate = deferred();
  const running = r.flow.submit({ lane: 'now', run: signal => { seenSignal = signal; return new Promise((_, rej) => signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); })); } });
  const waiting = r.flow.submit({ lane: 'next', run: async () => 'old' });
  await flush(); assert.ok(seenSignal && !seenSignal.aborted);
  r.flow.newEpoch('language'); await flush();
  assert.strictEqual(seenSignal.aborted, true, 'the running job was aborted');
  const res = await running; assert.strictEqual(res.superseded, true); assert.strictEqual(res.aborted, true);
  assert.strictEqual((await waiting).superseded, true);
  assert.strictEqual(await r.flow.submit({ lane: 'now', run: async () => 'new' }), 'new', 'the slot is free for the new language at once');
  assert.strictEqual(r.flow.stats().running, 0);
});

test('a finished job of an old epoch is superseded even when it ignored the abort signal', async () => {
  const r = rig(); const gate = deferred();
  const p = r.flow.submit({ lane: 'now', run: () => gate.p });
  await flush(); r.flow.newEpoch(); gate.res('late result');
  assert.strictEqual((await p).superseded, true);
});

test('guard: a job that is no longer wanted when its turn comes is skipped without running', async () => {
  const r = rig(); let ran = false, wanted = true; const gate = deferred();
  const blocker = r.flow.submit({ lane: 'next', run: () => gate.p });
  const j = r.flow.submit({ lane: 'next', guard: () => wanted, run: async () => { ran = true; } });
  wanted = false; gate.res(); await blocker;
  assert.strictEqual((await j).superseded, true); assert.strictEqual(ran, false);
});

test('background lane waits while the tab is hidden, while input is pending or right after a long task, then runs', async () => {
  const state = { hidden: true, input: false, long: false };
  const r = rig({ env: { hidden: () => state.hidden, inputPending: () => state.input, longTaskWithin: () => state.long } });
  r.flow.configure({ min: 1, max: 1, initial: 1 });
  let ran = 0; const p = r.flow.submit({ lane: 'idle', run: async () => { ran++; } });
  await flush(); assert.strictEqual(ran, 0, 'hidden tab');
  r.advance(300); await flush(); assert.strictEqual(ran, 0);
  state.hidden = false; state.input = true; r.advance(300); await flush(); assert.strictEqual(ran, 0, 'user is typing / clicking');
  state.input = false; state.long = true; r.advance(300); await flush(); assert.strictEqual(ran, 0, 'main thread was busy');
  state.long = false; r.advance(300); await p; assert.strictEqual(ran, 1);
  assert.ok(r.flow.stats().deferredIdle >= 1);
  // the page being read is never held back by those conditions
  state.hidden = true; assert.strictEqual(await r.flow.submit({ lane: 'now', run: async () => 'now' }), 'now');
});

test('rapid(): the first call runs at once, a burst is coalesced into one trailing call with the LAST arguments', () => {
  let t = 0; const timers = []; const calls = [];
  const orig = Date.now; Date.now = () => t;
  try {
    const f = Flow.rapid(v => calls.push(v), 300, { setTimeout: (fn, ms) => { timers.push({ fn, at: t + ms }); return timers.length; }, clearTimeout: h => { timers[h - 1] = null; } });
    f('kn'); assert.deepStrictEqual(calls, ['kn']);
    t = 50; f('ta'); t = 90; f('te'); t = 120; f('ml');
    assert.deepStrictEqual(calls, ['kn'], 'burst waits');
    timers.filter(Boolean).forEach(x => x.fn());
    assert.deepStrictEqual(calls, ['kn', 'ml']);
    t = 2000; f('hi'); assert.deepStrictEqual(calls, ['kn', 'ml', 'hi'], 'a calm change is immediate again');
  } finally { Date.now = orig; }
});

/* ---------------------------------------------------------------- V4.4.4.3 update: pre-emption for engines that answer one call at a time */
const abortable = (log, name, ms = 0) => signal => new Promise((res, rej) => {
  log.push('start ' + name);
  const d = deferred(); (abortable.gates[name] = abortable.gates[name] || []).push(d);
  signal.addEventListener('abort', () => { log.push('abort ' + name); const e = new Error('x'); e.name = 'AbortError'; rej(e); });
  d.p.then(v => { log.push('end ' + name); res(v); });
});
abortable.gates = {};
const openGate = name => abortable.gates[name].pop().res(name);

test('pre-emption: the page being read pauses the running background job, which continues afterwards with the SAME promise', async () => {
  abortable.gates = {}; const r = rig(); r.flow.configure({ min: 1, max: 1, initial: 1, preempt: true }); const log = [];
  const bg = r.flow.submit({ lane: 'next', key: 'bg', run: abortable(log, 'bg') });
  await flush();
  const cur = r.flow.submit({ lane: 'now', key: 'cur', run: abortable(log, 'cur') });
  await flush();
  assert.deepStrictEqual(log, ['start bg', 'abort bg', 'start cur'], 'the background job is paused at once; it does not restart while the page being read is busy');
  assert.strictEqual(r.flow.stats().running, 1);
  openGate('cur'); assert.strictEqual(await cur, 'cur'); await flush();
  assert.deepStrictEqual(log.slice(3), ['end cur', 'start bg']);
  openGate('bg'); assert.strictEqual(await bg, 'bg', 'the paused job answers through its original promise');
  assert.strictEqual(r.flow.stats().preempted, 1); assert.strictEqual(r.flow.stats().failed, 0);
});

test('pre-emption: a page chosen a moment ago makes way for the newest one; a job whose guard no longer holds is dropped', async () => {
  abortable.gates = {}; const r = rig(); r.flow.configure({ min: 1, max: 1, initial: 1, preempt: true }); const log = []; let current = 'a';
  const a = r.flow.submit({ lane: 'now', key: 'a', guard: () => current === 'a', run: abortable(log, 'a') });
  await flush(); current = 'b';
  const b = r.flow.submit({ lane: 'now', key: 'b', guard: () => current === 'b', run: abortable(log, 'b') });
  await flush();
  assert.deepStrictEqual(log, ['start a', 'abort a', 'start b']);
  assert.deepStrictEqual(await a, { superseded: true, reason: 'dropped' }, 'the stale page is not translated behind the scenes');
  openGate('b'); assert.strictEqual(await b, 'b');
});

test('pre-emption is off for engines that take several calls at once (cloud): nothing is aborted, the burst slot is used', async () => {
  abortable.gates = {}; const r = rig(); r.flow.configure({ min: 2, max: 3, initial: 2, preempt: false }); const log = [];
  const x = r.flow.submit({ lane: 'next', key: 'x', run: abortable(log, 'x') }), y = r.flow.submit({ lane: 'next', key: 'y', run: abortable(log, 'y') });
  const cur = r.flow.submit({ lane: 'now', key: 'cur', run: abortable(log, 'cur') });
  await flush();
  assert.deepStrictEqual(log, ['start x', 'start y', 'start cur']);
  ['x', 'y', 'cur'].forEach(openGate); await Promise.all([x, y, cur]);
  assert.strictEqual(r.flow.stats().preempted, 0);
});

test('pre-emption: a job that still finished with a real answer keeps it; an app-level "aborted" answer is put back', async () => {
  const r = rig(); r.flow.configure({ min: 1, max: 1, initial: 1, preempt: true }); let runs = 0; const g1 = deferred(), g2 = deferred();
  const soft = r.flow.submit({ lane: 'next', run: signal => { runs++; return runs === 1 ? g1.p.then(() => ({ ok: false, aborted: true })) : Promise.resolve({ ok: true, n: runs }); } });
  await flush();
  const cur = r.flow.submit({ lane: 'now', run: () => g2.p });
  g1.res(); await flush(); g2.res('cur'); await cur;
  assert.deepStrictEqual(await soft, { ok: true, n: 2 }, 'run again after the page being read');
});
