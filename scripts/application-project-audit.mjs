import {setTimeout as delay} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';

// snapshot/send must be asynchronous and settle, including on adapter timeout.
// No cleanup or writes may run until this function settles.
export async function auditBatch(probes, {snapshot, send, verify, windowMs = 5000,
  intervalMs = 250, maxGapMs, concurrency = 1, now = () => performance.now(),
  sleep = (ms, signal) => delay(ms, undefined, {signal})}) {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || !probes.length || ![windowMs, intervalMs, maxGapMs].every(Number.isFinite) ||
      windowMs <= 0 || intervalMs <= 0 || maxGapMs <= intervalMs) throw new TypeError('invalid audit configuration');
  const rows = probes.map(({id,method,path}) => ({id,method,path,state: 'not-run'}));
  const evidence = {rows, samples: [], status: 'running'};
  const stop = new AbortController();
  let next = 0;
  let first, failed = false, dispatchDone = false, deadline = -Infinity, worker;
  function fail(error) {
    if (failed) return;
    failed = true;
    first = error;
    evidence.error = String(error);
    stop.abort();
  }
  async function sample() {
    const startedAt = now();
    const value = await snapshot();
    const {hash,sources} = typeof value === 'string' ? {hash:value} : value;
    const at = now();
    const previous = evidence.samples.at(-1);
    evidence.samples.push({startedAt, at, hash, sources});
    if (typeof hash !== 'string' || !hash) throw new Error('invalid snapshot');
    if (at - (previous?.startedAt ?? startedAt) > maxGapMs) throw new Error('sampling gap exceeded');
    if (previous && hash !== evidence.samples[0].hash) throw new Error('snapshot drift');
    return startedAt;
  }
  try {
    await sample();
    worker = (async () => {
      while (!failed) {
        await sleep(intervalMs, stop.signal);
        if (failed) break;
        const start = await sample();
        if (dispatchDone && start >= deadline) return;
      }
    })().catch(error => { if (!failed) fail(error); });
    async function drive() {
      while (!failed && next < probes.length) {
        const index = next++;
        const probe = probes[index], row = rows[index];
        row.state = 'pending';
        row.dispatchedAt = now();
        try {
          const response = await send(probe);
          row.respondedAt = now();
          row.status = response?.status;
          row.deadline = row.respondedAt + windowMs;
          deadline = Math.max(deadline, row.deadline);
          verify(probe, response); // synchronous per-request assertion
          row.responseVerified = true;
        } catch (error) {
          row.state = 'failed';
          row.error = String(error);
          fail(error);
        }
      }
    }
    await Promise.all(Array.from({length: Math.min(concurrency, probes.length)}, drive));
    dispatchDone = true;
    await worker;
  } catch (error) { fail(error); }
  finally { stop.abort(); await worker; }
  for (const row of rows) if (row.state === 'pending') row.state = failed ? 'incomplete' : 'passed';
  evidence.status = failed ? 'failed' : 'passed';
  if (failed) throw Object.assign(new Error('audit batch failed', {cause: first}), {evidence});
  return evidence;
}
