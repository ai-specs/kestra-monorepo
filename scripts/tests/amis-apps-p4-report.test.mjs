// Adversarial synthetic report fixtures only; no production claims.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {checkP4Observation,checkP4Probe,readP4Evidence,validateAmisP4Report} from '../check-amis-apps-p4-report.mjs'
const hash='a'.repeat(64),sources={database:hash,queue:hash,storage:hash}
const observation=()=>({windowMs:5000,before:hash,immediate:hash,sources:Object.keys(sources),beforeSources:{...sources},samples:[{elapsedMs:0,hash,sources:{...sources}},{elapsedMs:5000,hash,sources:{...sources}}]})
for(const problem of ['window','queue','storage','database','time','immediate','missing-source'])test('synthetic effects checker rejects '+problem,()=>{
 const value=structuredClone(observation())
 if(problem==='window')value.windowMs=4999
 else if(problem==='time')value.samples[1].elapsedMs=4999
 else if(problem==='immediate')value.immediate='b'.repeat(64)
 else if(problem==='missing-source')delete value.beforeSources.queue
 else value.samples[1].sources[problem]='b'.repeat(64)
 assert.throws(()=>checkP4Observation(value))
})
test('synthetic >=5s complete three-source observation accepted by structural helper only',()=>checkP4Observation(observation()))
const keys=['flowLookup','flowMeta','schemaStorage','storageCalls','namespaceResolve','flowAuthorization']
function probe(){return {integrity:'ok',generation:'synthetic',readiness:Object.fromEntries(['flowRepositoryListener','flowMetaStoreListener','storageListener','namespaceFactoryListener','authorizationListener'].map(key=>[key,true])),...Object.fromEntries(keys.map(key=>[key,0]))}}
for(const key of keys)test('synthetic nonzero '+key+' rejected',()=>{
 const before=probe(),after=probe();after[key]++
 assert.throws(()=>checkP4Probe(before,after,Object.fromEntries(keys.map(key=>[key,0]))))
})
test('synthetic mismatched evidence hash and symlink rejected',()=>{
 const area=mkdtempSync(join(tmpdir(),'p4-report-'))
 try{
  const bytes='{"synthetic":true}',digest=createHash('sha256').update(bytes).digest('hex');writeFileSync(join(area,'evidence.json'),bytes)
  assert.deepEqual(readP4Evidence(area,{path:'evidence.json',sha256:digest}),{synthetic:true})
  assert.throws(()=>readP4Evidence(area,{path:'evidence.json',sha256:hash}))
  symlinkSync(join(area,'evidence.json'),join(area,'link.json'))
  assert.throws(()=>readP4Evidence(area,{path:'link.json',sha256:digest}))
  assert.throws(()=>readP4Evidence(area,{path:'../evidence.json',sha256:digest}))
 }finally{rmSync(area,{recursive:true,force:true})}
})
for(const report of [{schemaVersion:1,stage:'P4',selectionStage:'P3',synthetic:true,completed:true},{schemaVersion:1,stage:'P4',selectionStage:'P3',synthetic:false,completed:false}])test('synthetic/incomplete report cannot pass production gate',()=>assert.throws(()=>validateAmisP4Report(report,{},{})))
import {checkP4Sources} from '../check-amis-apps-p4-report.mjs'
import {amisP4SourceFiles} from '../amis-apps-p4-cases.mjs'
test('synthetic fixed source set, probe provenance and end hashes checked independently',()=>{
 const sourceHashes=Object.fromEntries(amisP4SourceFiles.map(path=>[path,hash])),probeSources={'ProbeAgent.java':hash},sourceHash=createHash('sha256').update(JSON.stringify(probeSources)).digest('hex')
 const inputs={hostExecutableSha256:hash},report={sourceHashes,finalSourceHashes:{...sourceHashes},probe:{sourceHashes:probeSources,finalSourceHashes:{...probeSources},sourceHash,jarSha256:hash,finalJarSha256:hash,compile:{sourceHash,hostSha256:hash,probeJarSha256:hash}}}
 checkP4Sources(report,inputs)
 for(const mutate of [value=>delete value.sourceHashes[amisP4SourceFiles[0]],value=>value.finalSourceHashes[amisP4SourceFiles[0]]='b'.repeat(64),value=>value.probe.finalJarSha256='b'.repeat(64),value=>value.probe.compile.sourceHash='b'.repeat(64)]){const value=structuredClone(report);mutate(value);assert.throws(()=>checkP4Sources(value,inputs))}
})
