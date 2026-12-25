import assert from 'node:assert/strict'
import {writeFileSync,renameSync} from 'node:fs'

const sealedSources=new WeakMap()
/** Seal only completed JSON publication evidence. Never cache mutable outcomes.
 * Validate before freezing: getters, custom prototypes and cycles are not JSON
 * evidence and must not turn into a stale or partial cache.
 */
export function sealAcceptanceSources(value) {
 assert(value&&typeof value==='object'&&!Array.isArray(value),'Publication sources object required')
 if(sealedSources.has(value))return
 const seen=new Set(),active=new Set(),objects=[]
 const visit=item=>{
  if(item===null||typeof item!=='object'){
   assert(item===null||['string','boolean'].includes(typeof item)||typeof item==='number'&&Number.isFinite(item),'Plain JSON evidence required')
   return
  }
  assert(!active.has(item),'Cyclic publication evidence')
  if(seen.has(item))return
  assert(Array.isArray(item)||Object.getPrototypeOf(item)===Object.prototype||Object.getPrototypeOf(item)===null,'Plain JSON evidence required')
  assert(!Object.hasOwn(item,'toJSON'),'Custom JSON serialization forbidden in sealed evidence')
  active.add(item);seen.add(item)
  for(const key of Reflect.ownKeys(item)){
   if(Array.isArray(item)&&key==='length')continue
   const d=Object.getOwnPropertyDescriptor(item,key)
   assert(typeof key==='string'&&d.enumerable&&Object.hasOwn(d,'value'),'JSON evidence must not have getters or hidden fields')
   visit(d.value)
  }
  active.delete(item);objects.push(item)
 }
 visit(value)
 const serialized=JSON.stringify(value)
 for(const item of objects)Object.freeze(item)
 sealedSources.set(value,serialized)
}

export function serializeAcceptanceReport(report) {
 const cached=report&&typeof report==='object'&&sealedSources.get(report.sources)
 if(cached===undefined||Object.getPrototypeOf(report)!==Object.prototype||'toJSON' in report||Reflect.ownKeys(report).some(key=>typeof key!=='string'||!Object.hasOwn(Object.getOwnPropertyDescriptor(report,key),'value')))return JSON.stringify(report)+'\n'
 // Assemble complete top-level JSON, not references or rawJSON object values.
 // Wrapping each dynamic member preserves JSON.stringify's toJSON(key) semantics.
 const members=[]
 for(const key of Object.keys(report)){
  if(key==='sources'){members.push(JSON.stringify(key)+':'+cached);continue}
  const member=JSON.stringify({[key]:report[key]})
  if(member!=='{}')members.push(member.slice(1,-1))
 }
 return '{'+members.join(',')+'}\n'
}

/** Every checkpoint is complete and atomically replaces the previous checkpoint.
 * No batching/debounce; any serialization/write/rename failure propagates.
 * Returned timings contain no evidence contents and never affect pass/fail.
 */
export function writeAcceptanceReport(path,report,io={writeFileSync,renameSync}) {
 const start=performance.now(),text=serializeAcceptanceReport(report),serialized=performance.now()
 io.writeFileSync(path+'.tmp',text,{mode:0o600})
 io.renameSync(path+'.tmp',path)
 return {serializeMs:serialized-start,writeMs:performance.now()-serialized,bytes:Buffer.byteLength(text),cachedSourcesUsed:Boolean(report&&typeof report==='object'&&sealedSources.has(report.sources))}
}
