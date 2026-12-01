// Synthetic transport and observations only: never real deployment acceptance.
import test from 'node:test'
import assert from 'node:assert/strict'
import {amisP4FaultVariants, runAmisP4Faults} from '../amis-apps-p4-faults.mjs'
const keys = ['flowLookup','flowMeta','schemaStorage','storageCalls','namespaceResolve','flowAuthorization']
const readiness = Object.fromEntries(['flowRepositoryListener','flowMetaStoreListener','storageListener','namespaceFactoryListener','authorizationListener'].map(key=>[key,true]))
function setup(mode='B', problem) {
  let generation=0, variant={}, activeClient=0, calls=0
  const changes=[], reports=[], hash='a'.repeat(64), sources={database:hash,queue:hash,storage:hash}
  const requests=[['editor-document','GET'],['editor-asset','GET'],['tree','GET'],['file','GET'],['file-put','PUT']].map(([id,method])=>({id,method,path:'/'+id,...(method==='PUT'?{options:{body:'{"title":"changed"}',headers:{'X-CSRF-Token':'synthetic'}}}:{})}))
  const variants=amisP4FaultVariants(mode)
  const selected=()=>variants.find(row=>JSON.stringify(row.variant)===JSON.stringify(variant))
  const effects={async waitForIdle(){return {active:0}},async waitForStable(){return {windowMs:5000,samples:[{elapsedMs:5000}]}},
    async observeDenied(send,verify){calls++;await verify(await send());return {observation:{windowMs:problem==='window'?4999:5000,before:hash,immediate:hash,sources:Object.keys(sources),beforeSources:sources,samples:[{elapsedMs:5000,hash:problem==='effects'?'b'.repeat(64):hash,sources}]}}}}
  const account={username:'allowed',password:'private-password',expectedScopeKeys:['entry','files']}
  const options={mode,base:'http://localhost:8080',synthetic:true,originalVariant:{},account,requests,
    noEntry:{account:{...account,username:'no-entry',expectedScopeKeys:['files']},permissionControl:async()=>({passed:problem!=='permission'})},
    expected:Object.fromEntries([...variants,...(mode==='B'?[{name:'no-entry',status:403}]:[])].map(row=>[row.name,Object.fromEntries(requests.map(req=>[req.id,{status:row.status,contentType:null}]))])),
    env:{current:{mode,effects},async reconfigure(value){variant=value;generation++;changes.push(value);if(problem==='apply'&&Object.keys(value).length)throw Error('private apply');this.current.effects={...effects}}},
    probe:{async snapshot(){return {generation:String(generation),integrity:'ok',readiness,...Object.fromEntries(keys.map(key=>[key,problem==='lookup'&&calls&&selected()?calls:0]))}},async waitForReady({previousGeneration}){assert.notEqual(String(generation),previousGeneration);return this.snapshot()}},
    clientFactory:()=>{let user,issued;activeClient++;return {async login(username){assert(!selected(),'No fault graph login');user=username;issued=generation;return {authenticated:true,credentialsSubmitted:problem!=='credentials'}},async verifiedUiIdentity(){assert(!selected());return {applicationGroupScopes:user==='no-entry'?['files']:['entry','files'],authorizationVersion:1}},async request(path){if(path==='/oidc/logout')return new Response(null,{status:302});if(selected())assert(issued<generation);return new Response(null,{status:problem==='status'?200:selected()?.status??403})}}},
    positive:async()=>({passed:problem!=='positive'}),persist:async report=>reports.push(report)}
  return {options,changes,reports,get calls(){return calls}}
}
for(const mode of ['A','B'])test(`synthetic ${mode} covers exact five paths, faults and restoration`,async()=>{
  const state=setup(mode),report=await runAmisP4Faults(state.options)
  assert.equal(report.synthetic,true);assert.equal(report.completed,true)
  assert.equal(report.cases.length,mode==='A'?2:6)
  for(const row of report.cases){assert.equal(row.checks.length,5);assert.equal(row.restoration.status,'passed');assert(row.checks.every(check=>check.passed&&Object.values(check.lookupDelta).every(value=>value===0)))}
  assert.equal(state.calls,report.cases.length*5)
  assert.deepEqual(state.changes.at(-1),{})
  assert(!JSON.stringify(state.reports).includes('private-password'))
})
for(const problem of ['status','effects','window','lookup','apply'])test(`synthetic ${problem} fails and restores`,async()=>{
  const state=setup('B',problem)
  await assert.rejects(runAmisP4Faults(state.options),error=>{assert.equal(error.report.completed,false);assert.equal(error.report.cases[0].status,'failed');assert.equal(error.report.cases[0].restoration.status,'passed');return true})
  assert.deepEqual(state.changes.at(-1),{})
})
for(const problem of ['credentials','positive'])test(`synthetic invalid baseline ${problem} never mutates deployment`,async()=>{
  const state=setup('A',problem);await assert.rejects(runAmisP4Faults(state.options));assert.deepEqual(state.changes,[])
})
test('synthetic exact status required before any deployment action',async()=>{
  const state=setup();state.options.expected['missing-authorization'].file.status=503
  await assert.rejects(runAmisP4Faults(state.options));assert.deepEqual(state.changes,[])
})
test('synthetic no-entry must prove independent native permissions',async()=>{
  const state=setup('B','permission');await assert.rejects(runAmisP4Faults(state.options),error=>{assert.equal(error.report.cases.at(-1).name,'no-entry');assert.equal(error.report.cases.at(-1).checks.length,0);return true})
})
test('synthetic restoration failure is not passed',async()=>{
  const state=setup('A'), original=state.options.env.reconfigure
  state.options.env.reconfigure=async function(value){await original.call(this,value);if(!Object.keys(value).length)throw Error('private-restoration-secret')}
  await assert.rejects(runAmisP4Faults(state.options),error=>{assert.equal(error.report.cases[0].restoration.status,'failed');assert(!JSON.stringify(error.report).includes('private-restoration-secret'));return true})
})
test('synthetic persistence failure retains safe report',async()=>{
  const state=setup('A');state.options.persist=async()=>{throw Error('private-secret')}
  await assert.rejects(runAmisP4Faults(state.options),error=>error.report.persistenceFailure===true)
})
test('synthetic observer failure retains hashes and zero-lookup evidence without private errors',async()=>{
  const state=setup('A')
  state.options.env.current.effects.observeDenied=async(send,verify)=>{
    await verify(await send())
    const error=Error('private-observer-secret');error.sideEffects={windowMs:5000,before:'a'.repeat(64),immediate:'b'.repeat(64),payload:'private-payload'};throw error
  }
  await assert.rejects(runAmisP4Faults(state.options),error=>{
    const check=error.report.cases[0].checks[0]
    assert.equal(check.observationFailed,true);assert.equal(check.sideEffects.windowMs,5000)
    assert(Object.values(check.lookupDelta).every(value=>value===0))
    assert(!/private-observer-secret|private-payload/.test(JSON.stringify(error.report)));return true
  })
})
test('synthetic supplied identity header rejected before deployment action',async()=>{
  const state=setup('A');state.options.requests[0].options={headers:{Authorization:'Bearer synthetic'}}
  await assert.rejects(runAmisP4Faults(state.options));assert.deepEqual(state.changes,[])
})
