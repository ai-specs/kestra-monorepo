import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync,renameSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {writeAcceptanceReport} from '../acceptance-report-persistence.mjs'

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
