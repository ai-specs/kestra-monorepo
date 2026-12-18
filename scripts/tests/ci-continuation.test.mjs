import test from 'node:test'
import assert from 'node:assert/strict'
import {decide, pending, query} from '../ci-continuation.mjs'
const target = {scope:'compose',commit:'a'.repeat(40),runId:12}
const repository = {full_name:'ai-specs/kestra-monorepo'}
const run = {id:12,repository,head_repository:repository,head_sha:target.commit,head_branch:'main',
  path:'.github/workflows/compose-acceptance.yml',event:'push',run_attempt:1,status:'completed',conclusion:'success'}
const jobs = ['compose','upgrade','amis-p0'].map(name => ({name,run_id:12,run_attempt:1,
  head_sha:target.commit,status:'completed',conclusion:'success'}))
test('only matching main composition and complete current jobs pass',()=>{
  assert.equal(decide(target,run,jobs),'compose-passed')
  for(const change of [{head_branch:'other'},{head_sha:'b'.repeat(40)},{event:'pull_request'},
    {path:'other'},{head_repository:null},{id:11},{run_attempt:2}])
    assert.equal(decide(target,{...run,...change},jobs),'unverified')
  for(const list of [[],jobs.slice(1),[jobs[1],...jobs.slice(1)],
    [{...jobs[0],conclusion:'skipped'},...jobs.slice(1)]]) assert.equal(decide(target,run,list),'unverified')
})
test('running, failed, cancelled and re-run during inspection cannot close',()=>{
  assert.equal(decide(target,{...run,status:'queued',conclusion:null}),'pending')
  assert.equal(decide(target,{...run,conclusion:'failure'}),'failed')
  assert.equal(decide(target,{...run,conclusion:'cancelled'}),'cancelled')
  const replies=[run,{total_count:3,jobs},{...run,run_attempt:2}]
  assert.equal(query(target,()=>replies.shift()),'unverified')
})
test('specialized success is never a composition result',()=>{
  const check={...run,path:'.github/workflows/ci-continuation.yml',head_branch:'feature'}
  const list=[{...jobs[0],name:'continuation'}]
  assert.equal(decide({...target,scope:'continuation'},check,list),'checks-passed')
  assert.equal(decide(target,check,list),'unverified')
})
test('switching tasks and resolving another run preserves unfinished responsibility',()=>{
  const item={kind:'root-ci/v1',...target,status:'pending'}
  const lines=[{status:'legacy'},item,{...item,runId:13,status:'failed'},{...item,status:'compose-passed'}]
  assert.deepEqual(pending(lines.map(x=>JSON.stringify(x)).join('\n')).map(x=>x.runId),[13])
  assert.throws(()=>pending('{'))
})
