import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkedP3Options,classifyP3Diagnostics,registerP3AutomaticRefusals,visualSubmissionDraft,runP3AdapterCase,createP3PeerSession,retainP3Evidence,bindP3Requests,canonicalP3OpenedSchema} from '../amis-apps-p3-browser-driver.mjs'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,realpathSync} from 'node:fs'
import {resolve,join,dirname,isAbsolute} from 'node:path'
import {createHash} from 'node:crypto'
import {amisP3Cases} from '../amis-apps-p3-cases.mjs'
const base='http://synthetic.invalid'
const scenario={namespace:'company.amis.a',flowId:'editor-app',pageId:'home',apiId:'run',namespaceFile:'/pages/home.json',otherNamespaceFile:'/pages/other.json'}
const options=id=>({id,base,deployment:{mode:id[0]},scenario})
const account={username:'synthetic-user',password:'synthetic-password'}
test('refresh cancellation requires old tree request and successful new document recovery',()=>{
 const path='/company/app/editor',url=base+'/company/app/editor-api/tree?namespace=company&path=%2F'
 const original={id:'old-get',kind:'request',requestId:'old',documentId:'old-doc',documentUrl:base+path,method:'GET',url,observedAt:new Date(10).toISOString()}
 const failed={...original,id:'abort',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(25).toISOString()}
 const recovered={...original,id:'new-get',requestId:'new',documentId:'new-doc',observedAt:new Date(30).toISOString()}
 const response={...recovered,id:'new-ok',kind:'http-response',status:200,observedAt:new Date(35).toISOString()}
 const browser={checks:[{id:'refresh-canonical-editor',status:'passed',observation:{before:{path,timeOrigin:1,tree:[{}]},after:{path,timeOrigin:2,tree:[{}]},reloadStartedAt:20,completedAt:40}}]}
 const input={events:[original,failed,recovered,response],browser}
 const classify=value=>classifyP3Diagnostics({integrity:[],events:value.events},{base,browser:value.browser}).errors
 assert.equal(classify(input).length,0)
 for(const change of [v=>v.browser.checks[0].status='failed',v=>v.browser.checks[0].observation.after.tree=[],v=>v.browser.checks[0].observation.after.timeOrigin=1,v=>v.browser.checks[0].observation.reloadStartedAt=26,v=>v.events[3].documentId='old-doc',v=>v.events[3].status=403,v=>v.events[0].documentUrl=base+'/other']){
  const value=structuredClone(input);change(value);let rejected=false;try{rejected=classify(value).length>0}catch{rejected=true}assert.equal(rejected,true)
 }
})
test('opened schema permits only page body wrapping and default form editor metadata',()=>{
 const original={type:'page',title:'page',body:{type:'form',api:'post:run',body:[]}}
 const normalized={...original,id:'generated',body:[{...original.body,id:'form-generated',feat:'Insert'}]}
 assert.deepEqual(canonicalP3OpenedSchema(original),canonicalP3OpenedSchema(normalized))
 for(const change of [v=>v.body[0].api='post:other',v=>v.body[0].feat='other',v=>v.title='other',v=>v.body.push({type:'tpl',tpl:'other'})]){
  const value=structuredClone(normalized);change(value);assert.notDeepEqual(canonicalP3OpenedSchema(original),canonicalP3OpenedSchema(value))
 }
})
test('all 21 fixed cases accepted and unknown/mode/target/credential substitution rejected',()=>{
 assert.equal(amisP3Cases.length,21)
 for(const id of amisP3Cases)assert.equal(checkedP3Options(options(id)).id,id)
 for(const delta of [{id:'A-unknown'},{base:base+'/path'},{deployment:{mode:'B'}},{token:'forged'},
  {scenario:{...scenario,namespaceFile:'../outside.json'}}])assert.throws(()=>checkedP3Options({...options(amisP3Cases[0]),...delta}))
})
const request={id:'request',kind:'request',requestId:'r',documentId:'d',method:'PUT',url:base+'/company.amis.a/editor-app/editor-api/file'}
const error={...request,id:'response',kind:'http-error',status:412}
const observed={method:'PUT',path:new URL(error.url).pathname,status:412,requestId:'r',documentId:'d',expectedStatuses:[412]}
test('only explicit expected status and exact collector source classify a refusal',()=>{
 assert.deepEqual(classifyP3Diagnostics({integrity:[],events:[request,error]},{base,requests:[observed]}).errors,[])
 for(const delta of [{expectedStatuses:[403]},{expectedStatuses:undefined},{documentId:'old'},{requestId:'other'},{path:'/other'}])
  assert.equal(classifyP3Diagnostics({integrity:[],events:[request,error]},{base,requests:[{...observed,...delta}]}).errors.length,1)
 assert.throws(()=>classifyP3Diagnostics({integrity:['lost'],events:[]},{base}))
})
test('console is classified only when tied to exact expected network refusal',()=>{
 const console={...error,id:'console',kind:'console-error',source:'network',message:'Failed to load resource: the server responded with a status of 412 (Precondition Failed)'}
 assert.deepEqual(classifyP3Diagnostics({integrity:[],events:[request,error,console]},{base,requests:[observed]}).errors,[])
 for(const delta of [{source:'console-api'},{message:'Uncaught error'},{documentId:'old'}])
  assert.equal(classifyP3Diagnostics({integrity:[],events:[request,error,{...console,...delta}]},{base,requests:[observed]}).errors.length,1)
})
function fakeAdapter(){
 const calls=[]
 return {calls,async goto(url){calls.push(['goto',url])},async fill(selector,value){calls.push(['fill',selector,value])},async click(selector){calls.push(['click',selector])},
  async reload(){calls.push(['reload'])},async waitForFunction(_fn,args){calls.push(['wait',args])},
  async evaluate(fn,args){if(fn.name==='p3FileRequest')return {status:403,method:args.method??'GET',path:'/file'};return {path:'/company.amis.a/editor-app/editor',title:'AMIS Editor',draft:'{"type":"page"}',buttons:[]}},
  async captureFailure(){calls.push(['capture'])},async dispose(){},async diagnosticEvidenceReference(){return {events:1}}}
}
test('login and refresh case submits actual form via adapter and verifies intended identity',async()=>{
 const adapter=fakeAdapter(),records=[]
 const result=await runP3AdapterCase(adapter,options(amisP3Cases[0]),{account,onIdentity:async subject=>({subject,issuer:base,signatureVerified:true}),
  control:async()=>{throw Error('Unexpected business RPC')},record:async value=>records.push(structuredClone(value))})
 assert.equal(result.completed,true);assert.equal(result.synthetic,false)
 assert(adapter.calls.some(row=>row[0]==='fill'&&row[1]==='input[name="username"]'&&row[2]===account.username))
 assert(adapter.calls.some(row=>row[0]==='click'&&row[1]==='button[type="submit"]'));assert(adapter.calls.some(row=>row[0]==='reload'))
 assert(records.length>=2)
})
test('identity or adapter failure preserves partial case and never produces completion',async()=>{
 const adapter=fakeAdapter(),records=[]
 await assert.rejects(runP3AdapterCase(adapter,options(amisP3Cases[0]),{account,onIdentity:async()=>{throw Error('Bad signature')},control:async()=>{},record:async value=>records.push(structuredClone(value))}),/Bad signature/)
 assert.equal(records.at(-1).completed,false);assert.equal(records.at(-1).checks[0].status,'failed');assert(adapter.calls.some(row=>row[0]==='capture'))
})
test('peer refuses save before prepare and wrong case without browser mutation',async()=>{
 const adapter=fakeAdapter(),peer=createP3PeerSession(adapter,options(amisP3Cases[5]),account,async()=>({}))
 await assert.rejects(peer.control('peer-save',{caseId:amisP3Cases[5],peerId:'forged'}),/prepare/)
 await assert.rejects(peer.control('peer-prepare',{caseId:'other'}))
 assert(!adapter.calls.some(row=>['fill','click','goto'].includes(row[0])));await peer.close()
 await assert.rejects(peer.control('peer-save',{caseId:amisP3Cases[5]}),/closed/)
})
test('automatic tree refusal requires named case exact target and original document source',()=>{
 const value=options('B-runtime-only-account-cannot-use-editor')
 const url=base+'/company.amis.a/editor-app/editor-api/tree?namespace=company.amis.a&path=%2F'
 const original={...request,id:'tree-request',method:'GET',url,documentUrl:base+'/company.amis.a/editor-app/editor'}
 const refusal={...original,id:'tree-denial',kind:'http-error',status:403}
 const registered=registerP3AutomaticRefusals([original,refusal],value)
 assert.equal(registered.length,1)
 assert.deepEqual(classifyP3Diagnostics({integrity:[],events:[original,refusal]},{base,requests:registered}).errors,[])
 assert.deepEqual(registerP3AutomaticRefusals([original,refusal],options('B-readonly-account-opens-but-cannot-save')),[])
 for(const delta of [{url:url+'&extra=1'},{url:url.replace('%2F','%2Fother')},{documentUrl:base+'/unrelated'},{documentId:'other'}]){
  const altered={...original,...delta};assert.equal(registerP3AutomaticRefusals([altered,refusal],value).length,0)
 }
})
test('peer operation failure carries partial DOM and collector for main normalization',async()=>{
 const adapter=fakeAdapter();const peer=createP3PeerSession(adapter,options(amisP3Cases[5]),account,async()=>({}))
 let failure;try{await peer.control('peer-save',{caseId:amisP3Cases[5],peerId:'missing'})}catch(error){failure=error}
 assert.equal(failure.peerEvidence.browser,true);assert.equal(failure.peerEvidence.action,'peer-save')
 assert(failure.peerEvidence.observation);assert(failure.peerEvidence.collector)
 await peer.close()
})
test('visual save captures the actual JSON draft and returns to Visual without editing content',async()=>{
 const draft='{"type":"page","title":"visual change","body":{"api":"post:run"}}',calls=[]
 const adapter={async evaluate(fn,args){return args?'control-'+args.text:{draft}},async click(selector){calls.push(selector)},async waitForFunction(){},async fill(){throw Error('Draft capture must not edit content')}}
 assert.equal(await visualSubmissionDraft(adapter),draft);assert.deepEqual(calls,['control-JSON','control-Visual'])
})
test('peer raw collector is copied into main owned evidence and published relatively',()=>{
 const area=realpathSync(mkdtempSync(resolve('.work/p3-driver-test-')))
 try{
  const main=join(area,'main'),peer=join(area,'peer');mkdirSync(main);mkdirSync(peer)
  const path=join(peer,'collector.json'),bytes='{"events":[]}';writeFileSync(path,bytes)
  const sha256=createHash('sha256').update(bytes).digest('hex')
  const result=retainP3Evidence({peer:{collector:{kind:'immutable-browser-diagnostics',path,sha256}}},main)
  assert.equal(isAbsolute(result.peer.collector.path),false);assert.equal(result.attachments.length,1)
  assert.equal(readFileSync(resolve(dirname(main),result.attachments[0].path),'utf8'),bytes)
  assert.throws(()=>retainP3Evidence({collector:{kind:'immutable-browser-diagnostics',path,sha256:'0'.repeat(64)}},main))
 }finally{rmSync(area,{recursive:true,force:true})}
})
test('unclosed business request and wrong-document response fail collector protocol',()=>{
 assert.throws(()=>classifyP3Diagnostics({integrity:[],events:[request]},{base}),/closure/)
 assert.throws(()=>classifyP3Diagnostics({integrity:[],events:[request,{...error,documentId:'old'}]},{base}),/closure/)
})
test('explicit UI response source cannot be rebound to another matching request',()=>{
 const events=[{kind:'request',requestId:'first',documentId:'doc',method:'PUT',url:base+'/file'},
  {kind:'http-response',requestId:'first',documentId:'doc',method:'PUT',url:base+'/file',status:200},
  {kind:'request',requestId:'second',documentId:'doc',method:'PUT',url:base+'/file'},
  {kind:'http-response',requestId:'second',documentId:'doc',method:'PUT',url:base+'/file',status:200}]
 assert.equal(bindP3Requests([{method:'PUT',path:'/file',status:200,requestId:'second',documentId:'doc'}],events,base)[0].requestId,'second')
 assert.throws(()=>bindP3Requests([{method:'PUT',path:'/file',status:200,requestId:'missing',documentId:'doc'}],events,base),/source changed/)
 const bound=bindP3Requests([{method:'PUT',path:'/file',status:200},{method:'PUT',path:'/file',status:200,requestId:'first',documentId:'doc'}],events,base)
 assert.deepEqual(bound.map(row=>row.requestId),['second','first'])
})
test('post-response abort requires exact saved outcome and completed named check',()=>{
 const url=base+'/file',original={id:'request',kind:'request',requestId:'one',documentId:'doc',method:'PUT',url,observedAt:new Date(10).toISOString()}
 const response={...original,id:'response',kind:'http-response',status:200,observedAt:new Date(20).toISOString()}
 const failed={...original,id:'failed',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(25).toISOString()}
 const requests=[{requestId:'one',documentId:'doc',method:'PUT',path:'/file',status:200,submittedText:'saved'}]
 const browser={checks:[{id:'two-browser-save',status:'passed',startedAt:10,completedAt:30,observation:{saved:{text:'saved'}}}]}
 assert.deepEqual(classifyP3Diagnostics({integrity:[],events:[original,response,failed]},{base,requests,browser}).errors,[])
 for(const change of [value=>value.checks[0].observation.saved.text='other',value=>value.checks[0].status='failed',value=>value.checks[0].completedAt=24,value=>delete value.checks[0].startedAt,value=>value.checks[0].completedAt='30']){
  const value=structuredClone(browser);change(value);assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,failed]},{base,requests,browser:value}).errors.length,1)
 }
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,failed]},{base,requests,browser}).errors.length,1)
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,{...response,observedAt:'invalid'},failed]},{base,requests,browser}).errors.length,1)
 const jsonBrowser={checks:[{id:'json-save',status:'passed',startedAt:10,completedAt:30,observation:{}},{id:'native-readback',status:'passed',observation:{text:'saved'}}]}
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,failed]},{base,requests,browser:jsonBrowser}).errors.length,0)
 jsonBrowser.checks[1].observation.text='different'
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,failed]},{base,requests,browser:jsonBrowser}).errors.length,1)
})
test('parsed file GET abort needs the exact response and completed permission check',()=>{
 const url=base+'/file',request={id:'get',kind:'request',requestId:'one',documentId:'doc',method:'GET',url,observedAt:new Date(10).toISOString()},response={...request,id:'ok',kind:'http-response',status:200,observedAt:new Date(20).toISOString()},failed={...request,id:'abort',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(25).toISOString()}
 const requests=[{requestId:'one',documentId:'doc',method:'GET',path:'/file',status:200,body:{text:'schema',canWrite:false}}],browser={checks:[{id:'other-file-denied',status:'passed',startedAt:10,completedAt:30}]}
 assert.equal(classifyP3Diagnostics({integrity:[],events:[request,response,failed]},{base,requests,browser}).errors.length,0)
 for(const change of [v=>delete v.requests[0].body,v=>v.requests[0].requestId='other',v=>v.browser.checks[0].status='failed',v=>v.browser.checks[0].completedAt=24]){const value=structuredClone({requests,browser});change(value);assert.equal(classifyP3Diagnostics({integrity:[],events:[request,response,failed]},{base,...value}).errors.length,1)}
})
test('peer parsed file abort requires exact UI read, schema, etag and later save receipt',()=>{
 const path='/company/app/editor-api/file?namespace=company&path=%2Fhome.json',url=base+path
 const original={id:'read',kind:'request',requestId:'read-one',documentId:'peer-doc',method:'GET',url,observedAt:new Date(10).toISOString()}
 const response={...original,id:'response',kind:'http-response',status:200,observedAt:new Date(20).toISOString()}
 const failed={...original,id:'aborted',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(45).toISOString()}
 const requests=[{requestId:'read-one',documentId:'peer-doc',method:'GET',path,status:200,body:{text:'{"type":"page","title":"original"}',canWrite:true,etag:'original-etag'}}]
 const opened={requestId:'read-one',documentId:'peer-doc',path,etag:'original-etag',draft:'{"type":"page","title":"original","id":"generated"}',completedAt:30}
 const browser={checks:[{id:'two-browser-save',status:'passed',startedAt:5,completedAt:60,observation:{opened,saveStartedAt:40}}]}
 const classify=value=>classifyP3Diagnostics({integrity:[],events:[original,response,failed]},{base,...value}).errors
 assert.equal(classify({requests,browser}).length,0)
 const beforeDraftEvents=[original,response,{...failed,observedAt:new Date(25).toISOString()}]
 assert.equal(classifyP3Diagnostics({integrity:[],events:beforeDraftEvents},{base,requests,browser}).errors.length,0)
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,{...failed,observedAt:new Date(19).toISOString()}]},{base,requests,browser}).errors.length,1)
 const primaryRequests=[...requests,{method:'PUT',path,status:200,opened,saveStartedAt:40}]
 const primaryBrowser={checks:[{id:'visual-save',status:'passed',startedAt:5,completedAt:60,observation:{}}]}
 assert.equal(classify({requests:primaryRequests,browser:primaryBrowser}).length,0)
 const combinedBrowser=structuredClone(primaryBrowser)
 combinedBrowser.checks[0].id='allowed-home-save'
 combinedBrowser.checks.push({id:'other-file-denied',status:'passed',startedAt:70,completedAt:100})
 assert.equal(classify({requests:primaryRequests,browser:combinedBrowser}).length,0)
 for(const change of [v=>v.requests[1].saveStartedAt=29,v=>v.requests[1].opened.etag='other',v=>v.browser.checks[0].status='failed',v=>v.browser.checks[0].id='unrelated']){
  const value=structuredClone({requests:primaryRequests,browser:primaryBrowser});change(value);assert.equal(classify(value).length,1)
 }
 for(const change of [v=>v.browser.checks[0].status='failed',v=>delete v.browser.checks[0].observation.opened,
  v=>v.browser.checks[0].observation.opened.requestId='other',v=>v.browser.checks[0].observation.opened.documentId='other',
  v=>v.browser.checks[0].observation.opened.path='/other',v=>v.browser.checks[0].observation.opened.etag='changed',
  v=>v.browser.checks[0].observation.opened.draft='{"type":"page","title":"different"}',
  v=>v.browser.checks[0].observation.opened.completedAt=19,v=>v.browser.checks[0].observation.saveStartedAt=29,
  v=>delete v.browser.checks[0].observation.saveStartedAt,v=>v.requests[0].requestId='other']){
  const value=structuredClone({requests,browser});change(value);assert.equal(classify(value).length,1)
 }
})
