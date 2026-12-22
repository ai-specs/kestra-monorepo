import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {captureP3Bodies} from '../amis-apps-p3-browser-driver.mjs'
const base='http://localhost:18139'
test('P3 captures only the matching completed editor request, before or after diagnostics',async()=>{
 const cdp=new EventEmitter(),calls=[],read=captureP3Bodies(cdp,base,1000)
 cdp.send=async(method,{requestId})=>{assert.equal(method,'Network.getResponseBody');calls.push(requestId);return requestId}
 const early=read('tree')
 for(const id of ['tree','file','unrelated'])cdp.emit('Network.responseReceived',{requestId:id,response:{status:200,url:base+'/x/editor-api/'+id}})
 for(const id of ['unrelated','file'])cdp.emit('Network.loadingFinished',{requestId:id})
 assert.deepEqual(calls,['file']);assert.equal(await read('file'),'file')
 cdp.emit('Network.loadingFinished',{requestId:'tree'})
 assert.equal(await early,'tree');assert.equal(await read('tree'),'tree');assert.deepEqual(calls,['file','tree'])
})
test('P3 fails closed on loading failure or missing completion',async()=>{
 const cdp=new EventEmitter(),read=captureP3Bodies(cdp,base,20)
 const pending=read('aborted');cdp.emit('Network.loadingFailed',{requestId:'aborted'})
 await assert.rejects(pending,/failed before completion/);await assert.rejects(read('missing'),/Missing editor/)
})
