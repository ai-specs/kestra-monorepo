import assert from 'node:assert/strict'

/** Timing metadata is not an acceptance verdict. No extra checkpoint or retry.
 * Enclosing stage's existing persistence retains the final timing on failure.
 */
export function acceptancePhaseTimer(report,{now=()=>performance.now(),timestamp=()=>new Date().toISOString()}={}) {
 report.integrationTimings??={schemaVersion:1,scope:'sequential phase wall time including nested preparation, observation and persistence; not additive with nested case durations',phases:[]}
 const phases=report.integrationTimings.phases
 return async(name,operation)=>{
  assert(typeof name==='string'&&/^[a-z][a-z0-9-]*$/.test(name))
  assert.equal(typeof operation,'function')
  const start=now(),row={name,startedAt:timestamp(),execution:'running'}
  phases.push(row)
  try{const result=await operation();row.execution='returned';return result}
  catch(error){row.execution='threw';throw error}
  finally{row.finishedAt=timestamp();row.elapsedMs=now()-start}
 }
}
