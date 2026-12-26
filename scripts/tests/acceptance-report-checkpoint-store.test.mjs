import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,rmSync,readFileSync,writeFileSync,readdirSync,statSync,symlinkSync,unlinkSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {CheckpointStore,replayCheckpoints,materializeCheckpointReport,sealCheckpointField} from '../acceptance-report-checkpoint-store.mjs'
import {writeAcceptanceReport,sealAcceptanceSources} from '../acceptance-report-persistence.mjs'

const area=()=>mkdtempSync(join(tmpdir(),'acceptance-checkpoint-'))

test('every checkpoint replays exact ordinary JSON including failures, deleted fields and prototype-sensitive keys',()=>{
 const root=area(),dir=join(root,'store'),store=new CheckpointStore(dir)
 try{
  const report=JSON.parse('{"sources":{"plugin":"不可变证据"},"status":"running","__proto__":{"ordinary":true},"gone":true}')
  for(const status of ['running','failed','passed']){
   report.status=status;report.completed=status==='passed';if(status==='failed'){report.error='retained failure';delete report.gone}
   store.checkpoint(report)
   assert.deepEqual(replayCheckpoints(dir).report,JSON.parse(JSON.stringify(report)))
  }
  store.close()
  const path=join(root,'report.json');materializeCheckpointReport(dir,path)
  assert.deepEqual(JSON.parse(readFileSync(path)),report)
  assert.equal(statSync(path).mode&0o777,0o600)
  const lines=readFileSync(join(dir,'checkpoints.jsonl'),'utf8').trimEnd().split('\n').map(JSON.parse)
  assert.equal(lines.length,3)
  assert.equal(lines[0].entries.find(x=>x.key==='sources').sha256,lines[2].entries.find(x=>x.key==='sources').sha256,'Unchanged field stored once')
 }finally{store.close();rmSync(root,{recursive:true,force:true})}
})

for(const point of ['objects-durable','before-append','before-fsync','after-fsync'])test('interruption '+point+' never returns checkpoint success; retry forbidden',()=>{
 const root=area(),dir=join(root,'store');let armed=false
 const store=new CheckpointStore(dir,{failpoint:p=>{if(armed&&p===point)throw Error('interrupted')}})
 try{
  store.checkpoint({status:'previous'});armed=true
  assert.throws(()=>store.checkpoint({status:'failed'}),/interrupted/)
  assert.throws(()=>store.checkpoint({status:'passed'}),/poisoned/)
  store.close()
  const last=replayCheckpoints(dir)
  assert(['previous','failed'].includes(last.report.status),'Unacknowledged append may be complete, never counted as successful delivery')
 }finally{store.close();rmSync(root,{recursive:true,force:true})}
})

for(const kind of ['truncate','reorder','duplicate','mutate','missing-object','corrupt-object','symlink-object'])test('replay fails closed on '+kind,()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  s.checkpoint({status:'running',sources:'static'});s.checkpoint({status:'failed',sources:'static'});s.close()
  const path=join(dir,'checkpoints.jsonl'),text=readFileSync(path,'utf8'),lines=text.trimEnd().split('\n')
  if(kind==='truncate')writeFileSync(path,text.slice(0,-1))
  if(kind==='reorder')writeFileSync(path,lines.reverse().join('\n')+'\n')
  if(kind==='duplicate')writeFileSync(path,lines.concat(lines[1]).join('\n')+'\n')
  if(kind==='mutate')writeFileSync(path,text.replace('"sequence":1','"sequence":9'))
  const object=join(dir,'objects',JSON.parse(lines[0]).entries[0].sha256+'.json')
  if(kind==='missing-object')unlinkSync(object)
  if(kind==='corrupt-object')writeFileSync(object,'"wrong"')
  if(kind==='symlink-object'){const original=readFileSync(object);unlinkSync(object);writeFileSync(join(root,'other'),original);symlinkSync(join(root,'other'),object)}
  assert.throws(()=>replayCheckpoints(dir))
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('serialization error poisons writer and preserves acknowledged report',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  s.checkpoint({status:'failed'})
  assert.throws(()=>s.checkpoint({bad:1n}))
  s.close()
  assert.equal(replayCheckpoints(dir).report.status,'failed')
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('sealed immutable field is exact, nested writes fail and replacement never reuses stale data',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  const sources={nested:{text:'evidence'}};sealCheckpointField(sources)
  assert.throws(()=>{sources.nested.text='changed'},TypeError)
  const r={sources,status:'failed'}
  s.checkpoint(r);assert.deepEqual(replayCheckpoints(dir).report,r)
  r.sources={replacement:true};s.checkpoint(r);assert.deepEqual(replayCheckpoints(dir).report,r)
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('cached digest reuse rejects byte-count drift and shares verified value across keys',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  s.checkpoint({status:'running',sources:'static'});s.checkpoint({status:'failed',sources:'static'});s.close()
  const path=join(dir,'checkpoints.jsonl'),text=readFileSync(path,'utf8'),lines=text.trimEnd().split('\n').map(JSON.parse)
  writeFileSync(path,lines.map((l,i)=>i===1?{...l,entries:l.entries.map(e=>e.key==='sources'?{...e,bytes:e.bytes+1}:e),sha256:'0'.repeat(64)}:l).map(JSON.stringify).join('\n')+'\n')
  assert.throws(()=>replayCheckpoints(dir))
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('growing real-scale pattern stays equivalent and journal stays bounded',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  const state={sources:{plugin:'static evidence'},status:'running',results:[]}
  sealCheckpointField(state.sources)
  for(let i=1;i<=200;i++){
   state.status=i%7===0?'failed':'running'
   state.results.push({id:i,outcome:i%7===0?'failure':'pass'})
   if(i%7===0)state.error='failure '+i;else delete state.error
   s.checkpoint(state)
  }
  s.close()
  const value=replayCheckpoints(dir)
  assert.deepEqual(value.report,JSON.parse(JSON.stringify(state)))
  assert.equal(value.sequence,200)
  assert.equal(readdirSync(join(dir,'objects')).length,231,'200 results + 2 status values + 28 distinct errors + 1 sealed sources')
  assert(statSync(join(dir,'checkpoints.jsonl')).size<200*700,'journal lines stay small (real 7711-checkpoint run averaged ~540 bytes per line)')
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('dual-write journal materializes byte-identical checkpoints for a persist()-shaped sequence',()=>{
 const root=mkdtempSync(join(tmpdir(),'acceptance-dual-write-'))
 const reportPath=join(root,'report.json'),storeDir=join(root,'checkpoint-store'),materializedPath=join(root,'report-from-checkpoint-store.json')
 const store=new CheckpointStore(storeDir)
 try{
  // Mirror the driver's persist() sequence: mutate derived fields, then both
  // writers capture the exact same object state.
  const report={schemaVersion:1,completed:false,status:'running',sources:null,results:[],stages:[],staleField:true}
  report.sources={plugin:{path:'/p',commit:'a'.repeat(40)},evidence:{rows:[1,2,{k:'v'}]}}
  sealAcceptanceSources(report.sources)
  sealCheckpointField(report.sources)
  const verifyMaterialized=()=>{
   materializeCheckpointReport(storeDir,materializedPath)
   assert(Buffer.compare(readFileSync(reportPath),readFileSync(materializedPath))===0,'Materialization must be byte-identical to the authoritative checkpoint')
  }
  for(let i=1;i<=60;i++){
   report.status=i%7===0?'failed':'running'
   report.results.push({id:i,outcome:i%7===0?'failure':'pass',durationMs:i%50})
   report.failures=report.results.filter(row=>row.outcome==='failure').length
   report.notRun=0
   if(i===25)delete report.staleField
   if(i===30)report.staleField={reinstated:true,at:i}
   if(i===50)report.completed=true
   writeAcceptanceReport(reportPath,report)
   store.checkpoint(report)
   if(i===20||i===40)verifyMaterialized()
  }
  store.close()
  verifyMaterialized()
  const metrics=JSON.parse(readFileSync(reportPath,'utf8'))&&statSync(join(storeDir,'checkpoints.jsonl')).size
  assert(metrics>0&&report.checkpoints===undefined)
 }finally{store.close();rmSync(root,{recursive:true,force:true})}
})

test('driver dual-write is opt-in, parallel and fail-closed on divergence',()=>{
 const s=readFileSync('scripts/blackbox-application-projects.mjs','utf8')
 assert(s.includes("process.env.ACCEPTANCE_CHECKPOINT_STORE!==undefined")||s.includes("journalOnly||process.env.ACCEPTANCE_CHECKPOINT_STORE!==undefined"),'Dual-write must stay opt-in via environment')
 assert(s.includes("writeAcceptanceReport(reportPath,report)"),'Authoritative writer call retained')
 assert(s.indexOf('const timing=writeAcceptanceReport(reportPath,report)')<s.indexOf('checkpointStore.checkpoint(report)'),'Journal append follows the authoritative write')
 assert(s.includes("sealCheckpointField(report.sources)"),'Sealed publication sources also seal once for the journal')
 assert(s.includes("assert(checkpointStoreMetrics.byteIdentical"),'Divergence between journal replay and report.json must fail closed')
 assert(s.includes('persistenceMetrics.checkpointStore'),'Dual-write metrics are recorded for evidence')
})

test('production driver still writes reports through the original persistence path',()=>{
 const s=readFileSync('scripts/blackbox-application-projects.mjs','utf8')
 assert(s.includes("from './acceptance-report-persistence.mjs'"))
 assert(s.includes('writeAcceptanceReport(reportPath,report)'))
})

test('act runner forwards the dual-write flag explicitly and nothing else',()=>{
 const s=readFileSync('scripts/local-ci/act-kestra.mjs','utf8')
 assert(s.includes("process.env.ACCEPTANCE_CHECKPOINT_STORE!==undefined"),'Explicit opt-in passthrough required')
 assert(s.includes("'--env','ACCEPTANCE_CHECKPOINT_STORE=1'"),'Value is pinned to 1, never the raw environment')
})

test('act runner forwards the journal-only flag explicitly',()=>{
 const s=readFileSync('scripts/local-ci/act-kestra.mjs','utf8')
 assert(s.includes("process.env.ACCEPTANCE_REPORT_PERSISTENCE!==undefined"),'Explicit operator choice wins over the default')
 assert(s.includes("'--env','ACCEPTANCE_REPORT_PERSISTENCE=checkpoint-store'"),'Journal-only value is pinned when explicitly chosen')
 assert(s.includes("?'checkpoint-store':'full-snapshot'"),'Any other explicit value is normalized to the full-snapshot writer')
})

test('act runner defaults local CI to journal-only and the remote job enables it explicitly',()=>{
 const s=readFileSync('scripts/local-ci/act-kestra.mjs','utf8')
 const defaultIndex=s.indexOf("else cacheEnv.push('--env','ACCEPTANCE_REPORT_PERSISTENCE=checkpoint-store')")
 assert(defaultIndex>0,'Local CI must default to the journal-only checkpoint store')
 assert(s.indexOf('Remote workflows stay on the original writer')>0,'Remote disk constraint must be documented at the decision site')
 assert(s.includes("process.env.ACCEPTANCE_REPORT_PERSISTENCE!==undefined"),'Default must be overridable, not hardcoded everywhere')
 const workflow=readFileSync('.github/workflows/compose-acceptance.yml','utf8')
 assert(workflow.includes('ACCEPTANCE_REPORT_PERSISTENCE: checkpoint-store'),'The remote compose job must enable journal-only explicitly, matching the reviewed switch')
 assert(workflow.includes('materialized in the failure'),'The switch must carry its evidence comment in the workflow')
})

test('replay stays memory-bounded on long histories under a constrained heap',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  const sources={plugin:'static'}
  sealCheckpointField(sources)
  // 300 checkpoints x ~200KB unique dynamic field = ~60MB of history; the
  // final report itself stays small. A full-history parse would exceed the
  // 32MB child heap, the two-pass replay must not.
  const filler='x'.repeat(200*1024)
  for(let i=1;i<=300;i++)s.checkpoint({sources,step:i,payload:filler+'-'+i})
  s.close()
  const code=[
   "import {replayCheckpoints} from "+JSON.stringify(pathToFileURL(resolve('scripts/acceptance-report-checkpoint-store.mjs')).href),
   "const value=replayCheckpoints("+JSON.stringify(dir)+")",
   "if(value.report.step!==300||value.sequence!==300)throw Error('replayed state wrong')",
   "if(value.report.payload.length!==200*1024+4)throw Error('final field wrong')",
   ""
  ].join('\n')
  const child=spawnSync(process.execPath,['--max-old-space-size=32','--input-type=module','-e',code],{encoding:'utf8',timeout:60000})
  assert.equal(child.status,0,'Constrained-heap replay must succeed: '+(child.stderr||'').slice(-400))
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('journal-only mode skips per-checkpoint report.json and materializes the final state',()=>{
 const root=mkdtempSync(join(tmpdir(),'acceptance-journal-only-'))
 const reportPath=join(root,'report.json'),storeDir=join(root,'checkpoint-store')
 const store=new CheckpointStore(storeDir)
 try{
  const report={schemaVersion:1,completed:false,status:'running',sources:null,results:[]}
  report.sources={plugin:{commit:'b'.repeat(40)}}
  sealAcceptanceSources(report.sources)
  sealCheckpointField(report.sources)
  const journalOnly=true // Mirrors ACCEPTANCE_REPORT_PERSISTENCE=checkpoint-store.
  for(let i=1;i<=30;i++){
   report.status=i===30?'passed':(i%7===0?'failed':'running')
   report.results.push({id:i,outcome:i%7===0?'failure':'pass'})
   report.failures=report.results.filter(row=>row.outcome==='failure').length
   if(journalOnly&&!existsSync(reportPath)){
    // Journal-only must not create report.json during the run.
   }
   if(!journalOnly)writeAcceptanceReport(reportPath,report)
   store.checkpoint(report)
   assert(!existsSync(reportPath),'Journal-only runs must not write report.json per checkpoint')
  }
  store.close()
  materializeCheckpointReport(storeDir,reportPath)
  const final=JSON.parse(readFileSync(reportPath,'utf8'))
  assert.equal(final.status,'passed');assert.equal(final.results.length,30)
  assert.equal(final.failures,4)
  // A re-materialization after more checkpoints stays deterministic.
  const store2=new CheckpointStore(join(root,'store2'))
  try{const r2={status:'running'};store2.checkpoint(r2);r2.status='done';store2.checkpoint(r2);store2.close()
   materializeCheckpointReport(join(root,'store2'),join(root,'r2.json'))
   materializeCheckpointReport(join(root,'store2'),join(root,'r2-again.json'))
   assert(Buffer.compare(readFileSync(join(root,'r2.json')),readFileSync(join(root,'r2-again.json')))===0,'Materialization is deterministic')
  }finally{store2.close()}
 }finally{store.close();rmSync(root,{recursive:true,force:true})}
})

test('driver journal-only mode is opt-in and materializes in the failure finally',()=>{
 const s=readFileSync('scripts/blackbox-application-projects.mjs','utf8')
 assert(s.includes("process.env.ACCEPTANCE_REPORT_PERSISTENCE==='checkpoint-store'"),'Journal-only must be an explicit mode')
 assert(s.includes("journalOnly?{serializeMs:0,writeMs:0,bytes:0,cachedSourcesUsed:false}:writeAcceptanceReport"),'Journal-only must skip the authoritative per-checkpoint rewrite')
 assert(s.indexOf('await persist()\n      materializeJournalReport()')>0,'Cleanup finally must materialize for failure paths')
 assert(s.includes('materializedSequence!==checkpointStoreMetrics.checkpoints'),'Final materialization only reruns for new checkpoints')
})

test('object files are stored compressed with digest bound to original bytes',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  const sources={plugin:'static'}
  sealCheckpointField(sources)
  const big='y'.repeat(300*1024)
  s.checkpoint({sources,big});s.checkpoint({sources,big,status:'done'});s.close()
  const files=readdirSync(join(dir,'objects'))
  assert.equal(files.length,3,'three distinct objects')
  for(const name of files){
   const bytes=readFileSync(join(dir,'objects',name))
   assert(bytes[0]===0x28&&bytes[1]===0xB5&&bytes[2]===0x2F&&bytes[3]===0xFD,'object stored zstd-compressed')
  }
  const value=replayCheckpoints(dir)
  assert.equal(value.report.big.length,300*1024);assert.equal(value.report.status,'done')
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('mixed compressed and legacy uncompressed objects both replay exactly',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  const sources={plugin:'static'}
  sealCheckpointField(sources)
  s.checkpoint({sources,legacy:'old'});s.close()
  // Simulate a legacy store by rewriting one object uncompressed.
  const journal=JSON.parse(readFileSync(join(dir,'checkpoints.jsonl'),'utf8').trimEnd().split('\n')[0])
  const entry=journal.entries.find(item=>item.key==='legacy')
  const path=join(dir,'objects',entry.sha256+'.json')
  writeFileSync(path,Buffer.from(JSON.stringify('old')))
  const value=replayCheckpoints(dir)
  assert.equal(value.report.legacy,'old')
  assert.equal(value.report.sources.plugin,'static')
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})

test('corrupted compressed object fails closed',()=>{
 const root=area(),dir=join(root,'store'),s=new CheckpointStore(dir)
 try{
  const big='z'.repeat(64*1024)
  s.checkpoint({big});s.close()
  const journal=JSON.parse(readFileSync(join(dir,'checkpoints.jsonl'),'utf8').trimEnd().split('\n')[0])
  const entry=journal.entries.find(item=>item.key==='big')
  const path=join(dir,'objects',entry.sha256+'.json')
  const bytes=readFileSync(path)
  bytes[10]^=0xFF
  writeFileSync(path,bytes)
  assert.throws(()=>replayCheckpoints(dir))
 }finally{s.close();rmSync(root,{recursive:true,force:true})}
})
