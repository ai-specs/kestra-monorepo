import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {test} from 'node:test'
import {startP3WireCapture} from '../amis-apps-p3-wire-body.mjs'

for(const [name,change,expected] of [
 ['complete exact bytes despite abort',{},'{}'],
 ['incomplete bytes',{length:3},null],
 ['different document',{loader:'another'},null],
 ['different URL',{wrongUrl:true},null],
 ['non-cancellation failure',{failed:true},null],
 ['missing terminal event',{pending:true},null],
 ['compressed response is not length-verifiable',{encoding:'gzip'},null],
]) test(name,async()=>{
 const session=new EventEmitter(),base='http://localhost:18149',url=base+'/ns/flow/editor-api/file',requestId='47.4'
 session.send=async method=>method==='Network.streamResourceContent'?{bufferedData:Buffer.from('{').toString('base64')}:{}
 session.detach=async()=>{}
 const capture=await startP3WireCapture({context:()=>({newCDPSession:async()=>session})},base)
 session.emit('Network.requestWillBeSent',{requestId,request:{url,method:'GET'},frameId:'frame',loaderId:'loader'})
 session.emit('Network.responseReceived',{requestId,type:'Fetch',response:{url,status:200,headers:{'Content-Length':String(change.length??2),'Content-Encoding':change.encoding??'identity'}}})
 session.emit('Network.dataReceived',{requestId,data:Buffer.from('}').toString('base64')})
 if(!change.pending)session.emit('Network.loadingFailed',{requestId,canceled:!change.failed,errorText:change.failed?'net::ERR_FAILED':'net::ERR_ABORTED'})
 assert.equal(await capture.read({requestId,url:change.wrongUrl?url+'?other':url},{frameId:'frame',loaderId:change.loader??'loader'}),expected)
 await capture.dispose()
})
