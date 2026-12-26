import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {zstdCompressSync,zstdDecompressSync} from 'node:zlib'
import {mkdirSync,openSync,writeSync,fsyncSync,closeSync,readFileSync,renameSync,lstatSync,existsSync,statSync} from 'node:fs'
import {resolve,join} from 'node:path'

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
const digestPattern=/^[a-f0-9]{64}$/

function syncDirectory(path){const fd=openSync(path,'r');try{fsyncSync(fd)}finally{closeSync(fd)}}
function writeAll(fd,bytes){for(let n=0;n<bytes.length;){const written=writeSync(fd,bytes,n,bytes.length-n);assert(written>0,'Short write made no progress');n+=written}}
function readRegularFile(path){const stat=lstatSync(path);assert(stat.isFile()&&!stat.isSymbolicLink(),'Regular evidence file required');return readFileSync(path)}
// Object files are stored zstd-compressed; the digest stays bound to the
// ORIGINAL bytes so content addressing, journal integrity and replay equality
// are unchanged. A zstd frame starts with 28 B5 2F FD, which no plain JSON
// value can start with, so uncompressed legacy objects still read correctly.
const isZstd=bytes=>bytes.length>=4&&bytes[0]===0x28&&bytes[1]===0xB5&&bytes[2]===0x2F&&bytes[3]===0xFD
function readObjectBytes(path){const bytes=readRegularFile(path);return isZstd(bytes)?zstdDecompressSync(bytes):bytes}
function atomicWrite(path,bytes){const temp=path+'.'+randomUUID()+'.tmp';const fd=openSync(temp,'wx',0o600);try{writeAll(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}renameSync(temp,path);syncDirectory(resolve(path,'..'))}

const sealedFields=new WeakMap()

/** Seal one completed immutable report field. Never seal mutable outcomes.
 * Validates before freezing: getters, custom prototypes, toJSON and cycles are
 * not plain JSON evidence and must not become a stale or partial cache.
 */
export function sealCheckpointField(value) {
 assert(value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype,'Plain sealed field required')
 const objects=[],active=new Set()
 const visit=item=>{
  if(item===null||typeof item!=='object'){assert(item===null||['string','boolean'].includes(typeof item)||typeof item==='number'&&Number.isFinite(item),'Plain JSON evidence required');return}
  assert(!active.has(item),'Cycle in sealed field');assert(Array.isArray(item)||Object.getPrototypeOf(item)===Object.prototype,'Plain JSON evidence required')
  assert(!('toJSON' in item),'Custom JSON serialization forbidden in sealed evidence')
  active.add(item)
  for(const key of Reflect.ownKeys(item)){
   if(Array.isArray(item)&&key==='length')continue
   const descriptor=Object.getOwnPropertyDescriptor(item,key)
   assert(typeof key==='string'&&descriptor.enumerable&&Object.hasOwn(descriptor,'value'),'Sealed field must not have getters or hidden fields')
   visit(descriptor.value)
  }
  active.delete(item);objects.push(item)
 }
 visit(value)
 const bytes=Buffer.from(JSON.stringify(value)),digest=sha256(bytes)
 for(const item of objects)Object.freeze(item)
 sealedFields.set(value,{bytes,sha256:digest})
}

/**
 * Single-writer append-only checkpoint journal with content-addressed objects.
 * Every checkpoint is durable (fsync) before returning; failures poison the
 * writer so retry can never acknowledge a half-written state twice. The layout
 * is a private owner directory containing checkpoints.jsonl plus objects/
 * holding one immutable JSON value per digest.
 */
export class CheckpointStore {
 constructor(directory,{failpoint=()=>{}}={}){
  this.directory=resolve(directory);this.failpoint=failpoint
  // New private owner directory: never attach to somebody else's store.
  mkdirSync(this.directory,{mode:0o700})
  mkdirSync(join(this.directory,'objects'),{mode:0o700})
  syncDirectory(this.directory);syncDirectory(resolve(this.directory,'..'))
  this.journal=join(this.directory,'checkpoints.jsonl')
  this.fd=openSync(this.journal,'wx',0o600);syncDirectory(this.directory)
  this.ownedObjects=new Map();this.sequence=0;this.previous='0'.repeat(64);this.poisoned=false;this.bytesWritten=0;this.compressedBytesWritten=0
 }
 /** Append one complete checkpoint. The whole report is captured field by
  * field; unchanged sealed fields reuse their stored object bytes. Any error
  * poisons this writer permanently before propagating.
  */
 checkpoint(report){
  assert(!this.poisoned&&this.fd!==undefined,'Closed or poisoned store cannot append')
  try{
   assert(report&&Object.getPrototypeOf(report)===Object.prototype&&!('toJSON' in report),'Plain report object required')
   const entries=[]
   for(const key of Object.keys(report)){
    const descriptor=Object.getOwnPropertyDescriptor(report,key)
    assert(Object.hasOwn(descriptor,'value'),'Report getters forbidden')
    // Object wrapper retains toJSON(key) and omitted-undefined semantics
    // without parsing/stringifying the entire report.
    const sealed=report[key]&&typeof report[key]==='object'&&sealedFields.get(report[key])
    const member=sealed?null:JSON.stringify({[key]:report[key]})
    if(!sealed&&member==='{}')continue
    const bytes=sealed?sealed.bytes:Buffer.from(member.slice(JSON.stringify(key).length+2,-1))
    const digest=sealed?sealed.sha256:sha256(bytes)
    const path=join(this.directory,'objects',digest+'.json')
    if(this.ownedObjects.has(digest)){assert.equal(this.ownedObjects.get(digest),bytes.length)}
    else{
     assert(!existsSync(path),'Unexpected object in private single-writer directory')
     atomicWrite(path,zstdCompressSync(bytes,{level:1}))
     this.bytesWritten+=bytes.length;this.compressedBytesWritten=(this.compressedBytesWritten??0)+statSync(path).size
     this.ownedObjects.set(digest,bytes.length)
    }
    entries.push({key,sha256:digest,bytes:bytes.length})
   }
   this.failpoint('objects-durable')
   const payload={schemaVersion:1,sequence:this.sequence+1,previous:this.previous,entries}
   const digest=sha256(JSON.stringify(payload)),line=Buffer.from(JSON.stringify({...payload,sha256:digest})+'\n')
   this.failpoint('before-append');writeAll(this.fd,line);this.failpoint('before-fsync');fsyncSync(this.fd)
   this.bytesWritten+=line.length;this.sequence++;this.previous=digest
   this.failpoint('after-fsync')
   return {sequence:this.sequence,sha256:digest,bytesWritten:this.bytesWritten}
  }catch(error){this.poisoned=true;throw error}
 }
 close(){if(this.fd!==undefined){const fd=this.fd;this.fd=undefined;closeSync(fd)}}
}

/**
 * Replay the journal into the final report. Pass one verifies the journal
 * chain plus every referenced object's bytes and digest WITHOUT retaining
 * parsed values, so memory stays bounded by one object at a time regardless
 * of history size; pass two parses only the final line's objects. Every
 * referenced digest is fully verified at least once; identical digests share
 * one verification because content addressing means identical bytes. Any
 * truncation, reordering, mutation, duplicate or byte-count drift fails closed.
 */
export function replayCheckpoints(directory) {
 const root=resolve(directory),text=readRegularFile(join(root,'checkpoints.jsonl')).toString('utf8')
 assert(text.endsWith('\n')&&text.length>1,'Truncated or empty journal')
 let previous='0'.repeat(64),sequence=0,lastEntries=null
 const verified=new Map()
 for(const line of text.slice(0,-1).split('\n')){
  const row=JSON.parse(line)
  assert.deepEqual(Object.keys(row),['schemaVersion','sequence','previous','entries','sha256'],'Exact journal fields required')
  const {sha256:rowDigest,...payload}=row
  assert.equal(row.schemaVersion,1);assert.equal(row.sequence,++sequence);assert.equal(row.previous,previous)
  assert(digestPattern.test(rowDigest));assert.equal(sha256(JSON.stringify(payload)),rowDigest,'Journal checksum mismatch')
  assert(Array.isArray(row.entries));const keys=new Set()
  for(const entry of row.entries){
   assert.deepEqual(Object.keys(entry),['key','sha256','bytes']);assert.equal(typeof entry.key,'string')
   assert(!keys.has(entry.key),'Duplicate field');keys.add(entry.key)
   assert(digestPattern.test(entry.sha256));assert(Number.isSafeInteger(entry.bytes)&&entry.bytes>0)
   const known=verified.get(entry.sha256)
   if(known===undefined){
    const bytes=readObjectBytes(join(root,'objects',entry.sha256+'.json'))
    assert.equal(bytes.length,entry.bytes);assert.equal(sha256(bytes),entry.sha256,'Evidence object corrupted')
    verified.set(entry.sha256,{bytes:bytes.length})
   }else{assert.equal(known.bytes,entry.bytes)}
  }
  previous=rowDigest;lastEntries=row.entries
 }
 const report={}
 for(const entry of lastEntries){
  const bytes=readObjectBytes(join(root,'objects',entry.sha256+'.json'))
  assert.equal(bytes.length,entry.bytes);assert.equal(sha256(bytes),entry.sha256,'Evidence object corrupted')
  Object.defineProperty(report,entry.key,{value:JSON.parse(bytes),writable:true,enumerable:true,configurable:true})
 }
 return {report,sequence,sha256:previous}
}

/** Materialize the final report as the original complete JSON document for the
 * existing validator consumers. Atomic 0600 write, terminal newline.
 */
export function materializeCheckpointReport(directory,path) {
 const value=replayCheckpoints(directory)
 atomicWrite(resolve(path),Buffer.from(JSON.stringify(value.report)+'\n'))
 return value
}
