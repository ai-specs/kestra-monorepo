import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {parse} from 'yaml'
import {p4StageOptions} from '../run-amis-p4-stage.mjs'
import {amisP4EditorFaultExpectations} from '../amis-apps-p4-cases.mjs'

const lock=JSON.parse(readFileSync(new URL('../../deployment/amis-apps-release.json',import.meta.url)))
const expected=JSON.parse(readFileSync(new URL('../amis-apps-expected-http.json',import.meta.url)))
const prepared={prepared:true,selected:{...lock,probeJar:'/verified/probe.jar'},probeJar:'/verified/probe.jar'}
const args={prepared,lock,expected,rootCommit:'a'.repeat(40),directory:'/root/.work/stage',playwrightModule:'/tools/playwright/index.mjs'}
test('standalone P4 preserves formal options and all audited expectations',()=>{
 const before=structuredClone(args), result=p4StageOptions(args)
 assert.deepEqual(args,before)
 assert.deepEqual(result.selected,{...prepared.selected,rootCommit:args.rootCommit})
 assert.equal(result.probeJar,prepared.probeJar)
 assert.deepEqual(result.expected,{...expected,editorFaultCases:amisP4EditorFaultExpectations(),invalidConfigStatus:500,invalidConfigContentType:'application/problem+json'})
 assert.equal(result.caseIds,undefined)
 assert.equal(result.allowDirty,undefined)
 assert.equal(result.synthetic,undefined)
 assert.equal(result.browser.driver,'playwright')
})
for(const [name,mutate] of [
 ['unprepared',v=>v.prepared.prepared=false],
 ['wrong selection',v=>v.prepared.selected.hostImage='other'],
 ['wrong probe',v=>v.prepared.probeJar='/other.jar'],
 ['non-SHA',v=>v.rootCommit='main'],
])test('P4 stage rejects '+name,()=>{const value=structuredClone(args);mutate(value);assert.throws(()=>p4StageOptions(value))})
test('P4 workflow is main-only, read-only, manually dispatched and bounded',()=>{
 const wf=parse(readFileSync(new URL('../../.github/workflows/amis-p4-stage.yml',import.meta.url),'utf8'))
 assert.deepEqual(Object.keys(wf.on),['workflow_dispatch'])
 assert.deepEqual(wf.on.workflow_dispatch.inputs.profile.options,['full'])
 assert.deepEqual(wf.permissions,{contents:'read',actions:'read',packages:'read'})
 const job=wf.jobs['p4-stage'];assert.equal(job.if,"github.ref == 'refs/heads/main'")
 assert.equal(job['timeout-minutes'],20)
 assert(job.steps.some(s=>s.run==='node scripts/run-amis-p4-stage.mjs "$P4_PROFILE"'))
 assert(!job.steps.some(s=>s.run?.includes('run-amis-apps-p0')))
 assert(job.steps.some(s=>s.run?.includes('stage-amis-p2-evidence.mjs "$PWD/.work/p4-stage-run"')))
})
test('shared local entry rejects unsupported stage/profile before creating resources',()=>{
 for(const [stage,profile] of [['p5','full'],['p4','refresh'],['p3','unknown']]){
  const r=spawnSync('bash',['scripts/local-ci/amis-stage.sh',stage,profile],{encoding:'utf8'})
  assert.equal(r.status,2)
 }
 for(const file of ['scripts/local-ci/amis-stage.sh','scripts/local-ci/p3-short.sh','scripts/local-ci/p4-stage.sh'])execFileSync('bash',['-n',file])
 const script=readFileSync(new URL('../local-ci/amis-stage.sh',import.meta.url),'utf8')
 assert(script.includes('git branch --show-current) == main'))
 assert(script.includes('AMIS_STAGE_PLATFORM'))
 assert(script.includes('P3_PLATFORM'))
 assert(script.includes('run-amis-p4-stage.mjs'))
 assert(script.includes('target=$inputs,readonly'))
})

import {p2StageOptions} from '../run-amis-p2-stage.mjs'
test('standalone P2 uses full original runner inputs without subset or injected release checks',()=>{
 const result=p2StageOptions(args)
 assert.deepEqual(result,{directory:args.directory,port:18149,selected:{...prepared.selected,rootCommit:args.rootCommit},probeJar:prepared.probeJar,browser:{driver:'playwright',playwrightModule:args.playwrightModule}})
 assert.equal(result.caseIds,undefined)
 assert.equal(result.verifyPublishedRelease,undefined)
 for(const stage of ['P0','P1','P4'])assert.throws(()=>p2StageOptions({...args,lock:{...lock,stage},prepared:{...prepared,selected:{...prepared.selected,stage}}}))
 for(const mutate of [v=>v.prepared.prepared=false,v=>v.prepared.probeJar='/other.jar',v=>v.prepared.selected.hostImage='other',v=>v.rootCommit='main']){
  const value=structuredClone(args);mutate(value);assert.throws(()=>p2StageOptions(value))
 }
})
test('standalone P2 is manual main-only, read-only and does not run predecessors',()=>{
 const wf=parse(readFileSync(new URL('../../.github/workflows/amis-p2-stage.yml',import.meta.url),'utf8'))
 assert.deepEqual(Object.keys(wf.on),['workflow_dispatch'])
 assert.deepEqual(wf.on.workflow_dispatch.inputs.profile.options,['full'])
 assert.deepEqual(wf.permissions,{contents:'read',actions:'read',packages:'read'})
 const job=wf.jobs['p2-stage'];assert.equal(job.if,"github.ref == 'refs/heads/main'")
 assert.equal(job['timeout-minutes'],20)
 assert(job.steps.some(s=>s.run==='node scripts/run-amis-p2-stage.mjs "$P2_PROFILE"'))
 assert(!job.steps.some(s=>s.run?.match(/run-amis-apps-p[0134]/)))
 assert(job.steps.some(s=>s.run?.includes('stage-amis-p2-evidence.mjs "$PWD/.work/p2-stage-run"')))
 execFileSync('bash',['-n','scripts/local-ci/p2-stage.sh'])
})
