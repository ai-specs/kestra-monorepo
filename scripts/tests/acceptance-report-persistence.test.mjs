import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync,renameSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {writeAcceptanceReport,sealAcceptanceSources,serializeAcceptanceReport} from '../acceptance-report-persistence.mjs'

test('compact checkpoints preserve original JSON semantics, permissions and every transition',()=>{
 const dir=mkdtempSync(join(tmpdir(),'acceptance-report-'))
 try{
  const path=join(dir,'report.json'),report={completed:false,failures:0,rows:[{status:'running',evidence:{unicode:'中文',array:[null,true,1,'a\nb'],missing:undefined}}]}
  const saved=[]
  const io={writeFileSync:(...args)=>{assert.equal(args[0],path+'.tmp');writeFileSync(...args)},renameSync:(...args)=>{renameSync(...args);saved.push(JSON.parse(readFileSync(path)))}}
  for(const status of ['running','passed','failed']){
   report.rows[0].status=status;report.failures=status==='failed'?1:0
   writeAcceptanceReport(path,report,io)
   assert.deepEqual(JSON.parse(readFileSync(path)),JSON.parse(JSON.stringify(report,null,2)))
   assert.equal(statSync(path).mode&0o777,0o600)
   assert.equal(readFileSync(path,'utf8').split('\n').length,2,'Only the terminal newline; string newlines remain escaped')
  }
  assert.deepEqual(saved.map(x=>x.rows[0].status),['running','passed','failed'])
 }finally{rmSync(dir,{recursive:true})}
})
for(const stage of ['serialize','write','rename'])test('failed '+stage+' never replaces the previous authoritative checkpoint',()=>{
 const dir=mkdtempSync(join(tmpdir(),'acceptance-report-'))
 try{
  const path=join(dir,'report.json');writeAcceptanceReport(path,{status:'previous'})
  const value=stage==='serialize'?{bad:1n}:{status:'failed',error:'actual failure'}
  const io={writeFileSync:(...args)=>{if(stage==='write')throw Error('write failed');writeFileSync(...args)},renameSync:(...args)=>{if(stage==='rename')throw Error('rename failed');renameSync(...args)}}
  assert.throws(()=>writeAcceptanceReport(path,value,io))
  assert.deepEqual(JSON.parse(readFileSync(path)),{status:'previous'})
 }finally{rmSync(dir,{recursive:true})}
})
test('formal driver still persists each queued checkpoint without batching',()=>{
 const s=readFileSync('scripts/blackbox-application-projects.mjs','utf8')
 assert(s.includes('const current=persistence.then(async()=>'))
 assert(s.includes('writeAcceptanceReport(reportPath,report)'))
 assert(s.includes('persistence=current.catch(()=>{})'))
 assert(s.includes('return current'))
})

test('sealed publication sources serialize exactly like JSON while dynamic outcomes keep changing',()=>{
 const sources={plugin:{raw:'中文\nprivate-evidence',rows:[{id:1,passed:true}]},overlay:{commit:'abc'}}
 const report={sources,completed:false,missing:undefined,array:[1,undefined,null],nested:{toJSON(key){return {key}}}}
 const before=JSON.stringify(report)+'\n'
 sealAcceptanceSources(sources)
 assert.equal(serializeAcceptanceReport(report),before)
 assert(Object.isFrozen(sources.plugin.rows[0]))
 assert.throws(()=>{sources.plugin.rows[0].passed=false},TypeError)
 for(const status of ['running','failed','passed']){
  report.outcome={status,at:status.length};report.completed=status==='passed'
  assert.equal(serializeAcceptanceReport(report),JSON.stringify(report)+'\n')
 }
 // A replaced source object is not silently served from a stale cache.
 report.sources={new:true};assert.equal(serializeAcceptanceReport(report),JSON.stringify(report)+'\n')
})
for(const [name,value]of [
 ['getter',()=>({get plugin(){throw Error('must not execute getter')}})],
 ['custom JSON',()=>({plugin:{toJSON(){return 'hidden'}}})],
 ['date',()=>({plugin:new Date()})],['nonfinite',()=>({plugin:NaN})],
 ['cycle',()=>{const x={};x.self=x;return x}],
])test('source seal rejects '+name+' before caching',()=>{const input=value();assert.throws(()=>sealAcceptanceSources(input));assert(!Object.isFrozen(input))})
test('write timings record cached checkpoints without dropping any member',()=>{
 const sources={plugin:{row:'evidence'}};sealAcceptanceSources(sources)
 let bytes
 const metrics=writeAcceptanceReport('/unused/report',{sources,status:'failed'},{writeFileSync:(p,text)=>{bytes=text},renameSync:()=>{}})
 assert.equal(metrics.cachedSourcesUsed,true);assert(metrics.serializeMs>=0&&metrics.writeMs>=0)
 assert.equal(metrics.bytes,Buffer.byteLength(bytes));assert.deepEqual(JSON.parse(bytes),{sources,status:'failed'})
})
