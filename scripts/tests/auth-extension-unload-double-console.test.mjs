import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {classifyAccessControlDiagnostics} from '../access-control-browser-diagnostics.mjs'
const fixture=JSON.parse(readFileSync(new URL('./data/auth-extension-unload-double-console.json',import.meta.url)))
const classify=events=>classifyAccessControlDiagnostics({events,base:fixture.base})
test('remote original extension auth response cancelled on proven unload attributes both host logs',()=>{
 const r=classify(structuredClone(fixture.events))
 assert.equal(r.errors.length,0)
 for(const id of ['event:6507','event:6508'])assert(r.classifications.some(x=>x.id===id&&x.reason==='host-auth-login-double-log-on-proven-document-unload'))
})
for(const [name,mutate] of [
 ['no navigation',e=>e.filter(x=>x.kind!=='document-navigation')],
 ['no original request',e=>e.filter(x=>x.kind!=='request')],
 ['HTTP failure',e=>e.map(x=>x.kind==='http-response'?{...x,status:503}:x)],
 ['not cancelled',e=>e.map(x=>x.kind==='request-failed'?{...x,cancelled:false,message:'net::ERR_FAILED'}:x)],
 ['missing second log',e=>e.filter(x=>x.id!=='event:6508')],
 ['foreign stack',e=>e.map(x=>x.kind==='console-error'?{...x,stack:[{url:'https://foreign.invalid/app.js'}]}:x)],
 ['different document',e=>e.map(x=>x.id==='event:6508'?{...x,documentId:'foreign'}:x)],
 ['late response',e=>e.map(x=>x.kind==='http-response'?{...x,observedAt:'2026-12-25T16:03:00Z'}:x)],
 ['unrelated page',e=>e.map(x=>({...x,documentUrl:fixture.base+'/ui/unknown'}))],
 ['wrong method',e=>e.map(x=>x.requestId==='157665.4972'?{...x,method:'POST'}:x)],
])test('extension auth unload attribution rejects '+name,()=>{
 const r=classify(mutate(structuredClone(fixture.events)))
 assert(!r.classifications.some(x=>x.reason==='host-auth-login-double-log-on-proven-document-unload'))
 assert(r.errors.length>0)
})

test('extension auth first-load cancellation without any response is the proven real remote shape',()=>{
  const r=classify(structuredClone(fixture.events).filter(x=>x.kind!=='http-response'))
  for(const id of ['event:6507','event:6508'])assert(r.classifications.some(x=>x.id===id&&x.reason==='host-auth-login-double-log-on-proven-document-unload'))
  assert.equal(r.errors.length,0)
})
