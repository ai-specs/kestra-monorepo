import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {captureP3Bodies} from '../amis-apps-p3-browser-driver.mjs'
const base='http://localhost:18139',url=base+'/a/b/editor-api/tree?path=%2F'
function setup(){
 const page=new EventEmitter();page.mainFrame=()=>page
 const capture=captureP3Bodies(page,base),events=[]
 function issue(id){
  const event={kind:'request',url,method:'GET',documentId:'doc',requestId:id}
  const request={url:()=>url,method:()=>'GET',frame:()=>page}
  page.emit('request',request);events.push(event)
  return {event,request,respond(finished,body){page.emit('response',{url:()=>url,request:()=>request,status:()=>200,finished,body})}}
 }
 return {page,capture,events,issue}
}
test('same URL, reverse completion: use original Response once after finished',async()=>{
 const {page,capture,events,issue}=setup(),a=issue('a'),b=issue('b')
 const done=Promise.withResolvers();let reads=0
 b.respond(()=>done.promise,async()=>{reads++;return Buffer.from('second')})
 a.respond(async()=>null,async()=>Buffer.from('first'))
 assert.equal(await capture.read(a.event,events),'first');assert.equal(reads,0)
 done.resolve(null);assert.equal(await capture.read(b.event,events),'second');assert.equal(reads,1)
 capture.dispose();assert.equal(page.listenerCount('response')+page.listenerCount('request'),0)
})
test('missing, ambiguous or failed responses cannot substitute a new GET',async()=>{
 const {capture,events,issue}=setup(),a=issue('a')
 await assert.rejects(capture.read(a.event,events),/Missing/)
 a.respond(async()=>Error('download failed'),()=>assert.fail())
 await assert.rejects(capture.read(a.event,events),/download failed/)
 await assert.rejects(capture.read(a.event,[...events,...events]),/Unique/)
 capture.dispose()
})
