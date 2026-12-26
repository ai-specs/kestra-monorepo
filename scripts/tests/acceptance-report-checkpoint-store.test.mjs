import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync,readdirSync,statSync,symlinkSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {CheckpointStore,replayCheckpoints,materializeCheckpointReport,sealCheckpointField} from '../acceptance-report-checkpoint-store.mjs'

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

test('production driver still writes reports through the original persistence path',()=>{
 const s=readFileSync('scripts/blackbox-application-projects.mjs','utf8')
 assert(s.includes("from './acceptance-report-persistence.mjs'"))
 assert(s.includes('writeAcceptanceReport(reportPath,report)'))
})
