import test from 'node:test'
import assert from 'node:assert/strict'
import {acceptancePhaseTimer} from '../acceptance-phase-timing.mjs'
test('phase timer retains return values and sequential durations without inventing acceptance passes',async()=>{
 const report={completed:false},phase=acceptancePhaseTimer(report,{now:(()=>{let x=0;return()=>x+=10})(),timestamp:()=> 'synthetic timestamp'})
 const value={same:true};assert.equal(await phase('rest',async()=>value),value)
 assert.equal(await phase('ui-preparation',async()=>undefined),undefined)
 assert.deepEqual(report.integrationTimings.phases.map(x=>[x.name,x.execution,x.elapsedMs]),[['rest','returned',10],['ui-preparation','returned',10]])
 assert.equal(report.completed,false)
 assert(report.integrationTimings.phases.every(x=>!Object.hasOwn(x,'passed')&&!Object.hasOwn(x,'status')))
})
test('phase timer propagates exact rejection and records failure without secret messages',async()=>{
 const report={},phase=acceptancePhaseTimer(report),failure=Error('private-account-password')
 await assert.rejects(phase('security-and-recovery',async()=>{throw failure}),e=>e===failure)
 const row=report.integrationTimings.phases[0];assert.equal(row.execution,'threw');assert(row.elapsedMs>=0)
 assert(!JSON.stringify(report).includes(failure.message))
 assert.equal(await phase('auxiliary-cleanup',async()=>42),42)
})
test('invalid phase never starts the operation',async()=>{
 const report={},phase=acceptancePhaseTimer(report);let called=false
 await assert.rejects(phase('unknown private /path',async()=>{called=true}));assert.equal(called,false)
 assert.deepEqual(report.integrationTimings.phases,[])
})
