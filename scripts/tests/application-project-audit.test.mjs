import test from 'node:test';
import assert from 'node:assert/strict';
import {auditBatch} from '../application-project-audit.mjs';

// Deterministic scheduler: execute one timer at a time, drain microtasks between timers.
async function run({probes = ['a', 'b', 'c'], sendMs = 2, concurrency = 1, snapshotMs = () => 0,
  hash = () => 'base', status = () => 403} = {}) {
  let t = 0, sampleCount = 0, sampling = 0, peak = 0, inFlight = 0, requestPeak = 0, result;
  const timers = [], sent = [];
  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const item = {t: t + ms, fire() { signal?.removeEventListener('abort', cancel); resolve(); }};
      function cancel() { timers.splice(timers.indexOf(item), 1); reject(signal.reason); }
      signal?.addEventListener('abort', cancel, {once: true});
      timers.push(item);
    });
  }
  auditBatch(probes.map(id => ({id})), {
    now: () => t, sleep, concurrency, windowMs: 10, intervalMs: 3, maxGapMs: 8,
    async snapshot() {
      peak = Math.max(peak, ++sampling);
      try {
        const duration = snapshotMs(++sampleCount);
        if (duration) await sleep(duration);
        return hash(t, sampleCount);
      } finally { sampling--; }
    },
    async send({id}) { sent.push({id, t}); requestPeak = Math.max(requestPeak, ++inFlight); try { await sleep(typeof sendMs === 'function' ? sendMs(id) : sendMs); return {status: status(id)}; } finally { inFlight--; } },
    verify(_, response) { assert.equal(response.status, 403); },
  }).then(evidence => {result = {evidence};}, error => {result = {error, evidence: error.evidence};});
  for (let i = 0; i < 100 && !result; i++) {
    await new Promise(setImmediate);
    if (result) break;
    timers.sort((a,b) => a.t - b.t);
    const next = timers.shift();
    assert.ok(next, 'scheduler stalled');
    t = next.t;
    next.fire();
  }
  assert.ok(result, 'scheduler did not finish');
  assert.equal(timers.length, 0);
  return {...result, sent, peak, requestPeak, t};
}

test('sequential dispatch overlaps audit, no replays, final sample starts after deadline', async () => {
  const {evidence, sent, peak, t} = await run();
  assert.deepEqual(sent, [{id:'a',t:0},{id:'b',t:2},{id:'c',t:4}]);
  assert.equal(peak, 1);
  assert.ok(t < 30);
  assert.ok(evidence.samples.some(s => s.at > 0 && s.at < 6));
  assert.ok(evidence.samples.at(-1).startedAt >= evidence.rows.at(-1).deadline);
  assert.ok(evidence.rows.every(r => r.state === 'passed'));
});
test('late drift after last response fails batch', async () => {
  const {error, evidence} = await run({hash: t => t >= 15 ? 'changed' : 'base'});
  assert.match(error.cause.message, /drift/);
  assert.ok(evidence.rows.every(r => r.state === 'incomplete'));
});
test('drift stops dispatch and waits for in-flight response', async () => {
  const {error, sent, evidence, t} = await run({sendMs: 7, hash: t => t >= 3 ? 'changed' : 'base'});
  assert.match(error.cause.message, /drift/);
  assert.equal(sent.length, 1);
  assert.equal(t, 7);
  assert.equal(evidence.rows[0].respondedAt, 7);
  assert.equal(evidence.rows[1].state, 'not-run');
});
test('response assertion fails immediately and cancels observer sleep', async () => {
  const {error, sent, evidence, t} = await run({status: () => 200});
  assert.ok(error);
  assert.equal(t, 2);
  assert.equal(sent.length, 1);
  assert.equal(evidence.rows[0].status, 200);
});
test('slow or broken observation cannot pass', async () => {
  const slow = await run({snapshotMs: n => n === 2 ? 9 : 0});
  assert.match(slow.error.cause.message, /gap/);
  const broken = await run({hash: (_, n) => { if (n === 2) throw new Error('snapshot unavailable'); return 'base'; }});
  assert.match(broken.error.cause.message, /unavailable/);
});

test('bounded concurrency with out-of-order responses uses latest deadline', async () => {
  const {evidence, sent, requestPeak, peak} = await run({concurrency: 2, sendMs: id => id === 'a' ? 9 : 2});
  assert.deepEqual(sent, [{id:'a',t:0},{id:'b',t:0},{id:'c',t:2}]);
  assert.equal(requestPeak, 2);
  assert.equal(peak, 1);
  assert.deepEqual(evidence.rows.map(r => r.respondedAt), [9, 2, 4]);
  assert.ok(evidence.samples.at(-1).startedAt >= 19);
  assert.ok(evidence.rows.every(r => r.state === 'passed'));
});
test('first failure stops new dispatch but drains multiple in-flight requests', async () => {
  const {error, evidence, sent, t} = await run({probes: ['a','b','c','d'], concurrency: 3,
    sendMs: id => ({a:2,b:7,c:9})[id], status: id => id === 'a' ? 200 : 403});
  assert.match(error.cause.message, /200/);
  assert.deepEqual(sent.map(r => r.id), ['a','b','c']);
  assert.equal(t, 9);
  assert.deepEqual(evidence.rows.map(r => r.state), ['failed','incomplete','incomplete','not-run']);
  assert.deepEqual(evidence.rows.slice(1,3).map(r => r.status), [403,403]);
});
test('tail sample already in flight at deadline cannot complete coverage', async () => {
  const {evidence} = await run({probes: ['a'], snapshotMs: n => n === 4 ? 4 : 0});
  assert.ok(evidence.samples.some(s => s.startedAt < 12 && s.at > 12));
  assert.ok(evidence.samples.at(-1).startedAt >= 12);
});
