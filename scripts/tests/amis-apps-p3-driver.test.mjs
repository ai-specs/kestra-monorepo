import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkedP3Options,classifyP3Diagnostics,registerP3AutomaticRefusals,visualSubmissionDraft,runP3AdapterCase,createP3PeerSession,retainP3Evidence,bindP3Requests,canonicalP3OpenedSchema} from '../amis-apps-p3-browser-driver.mjs'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,realpathSync} from 'node:fs'
import {resolve,join,dirname,isAbsolute} from 'node:path'
import {createHash} from 'node:crypto'
import {amisP3Cases} from '../amis-apps-p3-cases.mjs'
import {readP3UiResponse} from '../amis-apps-p3-browser-driver.mjs'
import {assertP3PeerDrafts,openP3VisualThroughUi} from '../amis-apps-p3-browser-driver.mjs'
test('peer drafts are compared against stored original without losing business ids',()=>{
 const source={type:'page',body:{type:'form',id:'u:explicit',api:'post:run'},definitions:{payload:{id:'business'}}}
 const first={...source,id:'u:first'},second={...source,id:'u:second'}
 assertP3PeerDrafts(JSON.stringify(first),JSON.stringify(second),JSON.stringify(source))
 for(const target of ['first','second'])for(const field of ['component','business']){
  const actual=structuredClone(first),current=structuredClone(second),changed=target==='first'?actual:current
  if(field==='component')changed.body.id='u:changed';else changed.definitions.payload.id='changed'
  assert.throws(()=>assertP3PeerDrafts(JSON.stringify(actual),JSON.stringify(current),JSON.stringify(source)))
 }
})
test('outline action passes only the uniquely resolved DOM CSS path to adapter',async()=>{
 const calls=[]
 await openP3VisualThroughUi({async evaluate(){return 'html > body:nth-of-type(1) > a:nth-of-type(2)'},async click(selector){assert(!selector.includes(':has('));calls.push(selector)},async waitForFunction(){}})
 assert.deepEqual(calls,['html > body:nth-of-type(1) > a:nth-of-type(2)'])
 await assert.rejects(openP3VisualThroughUi({async evaluate(){throw Error('Unique visible native outline tab required')}}),/Unique/)
})
test('UI response body is obtained from its exact CDP request without a second GET',async()=>{
 const body={namespace:'company',path:'/home.json',readonly:true,canWrite:false,text:'{"type":"page"}'},text=JSON.stringify(body)
 for(const base64Encoded of [false,true]){
  const calls=[]
  const adapter={async responseBody(requestId){calls.push(requestId);return {body:base64Encoded?Buffer.from(text).toString('base64'):text,base64Encoded}}}
  const result=await readP3UiResponse(adapter,{kind:'http-response',method:'GET',status:200,requestId:'ui-read',documentId:'ui-document',url:'http://synthetic.invalid/file'},'http://synthetic.invalid')
  assert.deepEqual(calls,['ui-read']);assert.deepEqual(result.body,body);assert.equal(result.responseText,text)
  assert.equal(result.responseSha256,createHash('sha256').update(text).digest('hex'))
 }
 await assert.rejects(readP3UiResponse({async responseBody(){throw Error('Body unavailable')}},{kind:'http-response',method:'GET',status:200,requestId:'ui',documentId:'doc',url:'http://synthetic.invalid/file'},'http://synthetic.invalid'),/Body unavailable/)
 for(const response of [{body:'not JSON',base64Encoded:false},{body:'{}'},{body:null,base64Encoded:false}]){
  await assert.rejects(readP3UiResponse({async responseBody(){return response}},{kind:'http-response',method:'GET',status:200,requestId:'ui',documentId:'doc',url:'http://synthetic.invalid/file'},'http://synthetic.invalid'))
 }
})
const base='http://synthetic.invalid'
const scenario={namespace:'company.amis.a',flowId:'editor-app',pageId:'home',apiId:'run',namespaceFile:'/pages/home.json',otherNamespaceFile:'/pages/other.json',htmlNamespaceFile:'/pages/home.html'}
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
 const normalized={...original,id:'u:generated',asideResizor:false,pullRefresh:{disabled:true},body:[{...original.body,id:'u:form-generated',feat:'Insert'}]}
 assert.deepEqual(canonicalP3OpenedSchema(original),canonicalP3OpenedSchema(normalized))
 for(const change of [v=>v.body[0].api='post:other',v=>v.body[0].feat='other',v=>v.title='other',v=>v.body.push({type:'tpl',tpl:'other'})]){
  const value=structuredClone(normalized);change(value);assert.notDeepEqual(canonicalP3OpenedSchema(original),canonicalP3OpenedSchema(value))
 }
})
test('opened schema comparison preserves explicit component and business data identifiers',()=>{
 const original={type:'page',id:'user-page',data:{id:'u:business',type:'form',feat:'Insert'},body:[{type:'input-text',id:'user-field'}]}
 for(const change of [value=>value.id='other',value=>value.data.id='other',value=>delete value.data.feat,value=>value.body[0].id='other']){
  const changed=structuredClone(original);change(changed)
  assert.notDeepEqual(canonicalP3OpenedSchema(changed),canonicalP3OpenedSchema(original))
 }
})
test('all 19 fixed cases accepted and unknown/mode/target/credential substitution rejected',()=>{
 assert.equal(amisP3Cases.length,19)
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
test('completed tree abort requires exact response and visible refreshed tree',()=>{
 const url=base+'/company/app/editor-api/tree?namespace=company&path=%2F'
 const original={id:'tree-request',kind:'request',method:'GET',url,requestId:'tree-one',documentId:'refresh-document',observedAt:new Date(10).toISOString()}
 const response={...original,id:'tree-response',kind:'http-response',status:200,observedAt:new Date(20).toISOString()}
 const aborted={...original,id:'tree-aborted',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(30).toISOString()}
 const browser={checks:[{id:'refresh-canonical-editor',status:'passed',observation:{after:{tree:[{text:'/home.json'}],buttons:[{text:'Reload',disabled:false}]}}}]}
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,aborted]},{base,browser}).errors.length,0)
 for(const change of [value=>value.events.splice(1,1),value=>value.events[1].documentId='other',value=>value.browser.checks[0].status='failed',value=>value.browser.checks[0].observation.after.tree=[],value=>value.browser.checks[0].observation.after.buttons[0].disabled=true]){
  const value=structuredClone({events:[original,response,aborted],browser});change(value)
  assert.equal(classifyP3Diagnostics({integrity:[],events:value.events},{base,browser:value.browser}).errors.length,1)
 }
})
test('tree abort after a rendered file response is source-bound',()=>{
 const treeUrl=base+'/company/app/editor-api/tree?namespace=company&path=%2F'
 const fileUrl=base+'/company/app/editor-api/file?namespace=company&path=%2Fhome.json'
 const treeRequest={id:'tree-request',kind:'request',method:'GET',url:treeUrl,requestId:'tree-one',documentId:'editor-doc',observedAt:new Date(10).toISOString()}
 const treeResponse={...treeRequest,id:'tree-response',kind:'http-response',status:200,observedAt:new Date(20).toISOString()}
 const aborted={...treeRequest,id:'tree-aborted',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(30).toISOString()}
 const fileRequest={id:'file-request',kind:'request',method:'GET',url:fileUrl,requestId:'file-one',documentId:'editor-doc',observedAt:new Date(35).toISOString()}
 const fileResponse={...fileRequest,id:'file-response',kind:'http-response',status:200,observedAt:new Date(40).toISOString()}
 const events=[treeRequest,treeResponse,aborted,fileRequest,fileResponse]
 assert.equal(classifyP3Diagnostics({integrity:[],events},{base}).errors.length,0)
 for(const change of [value=>value[4].status=403,value=>value[4].observedAt=new Date(5).toISOString(),value=>value[1].status=403]){
  const copy=structuredClone(events);change(copy)
  assert.equal(classifyP3Diagnostics({integrity:[],events:copy},{base}).errors.length,1)
 }
})
test('refreshed file abort requires actual response bytes and complete copied schema',()=>{
 const url=base+'/company/app/editor-api/file?namespace=company&path=%2Fhome.json'
 const original={id:'file-request',kind:'request',method:'GET',url,requestId:'file-one',documentId:'refresh-document',observedAt:new Date(10).toISOString()}
 const response={...original,id:'file-response',kind:'http-response',status:200,observedAt:new Date(20).toISOString()}
 const aborted={...original,id:'file-aborted',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(30).toISOString()}
 const body={text:'{"type":"page","body":{"type":"form","api":"post:run"}}'},responseText=JSON.stringify(body)
 const browser={checks:[{id:'refresh-canonical-editor',status:'passed',startedAt:5,completedAt:40,observation:{fileRead:{requestId:'file-one',documentId:'refresh-document',path:new URL(url).pathname+new URL(url).search,body,responseText,responseSha256:createHash('sha256').update(responseText).digest('hex')},after:{draft:body.text}}}]}
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,aborted]},{base,browser}).errors.length,0)
 const duplicate={...aborted,id:'duplicate-aborted',requestId:'file-two',documentId:'duplicate-document',observedAt:new Date(25).toISOString()}
 const duplicateRequest={...original,id:'duplicate-request',requestId:'file-two',documentId:'duplicate-document',observedAt:new Date(15).toISOString()}
 const duplicateResponse={...response,id:'duplicate-response',requestId:'file-two',documentId:'duplicate-document',observedAt:new Date(20).toISOString()}
 assert.equal(classifyP3Diagnostics({integrity:[],events:[duplicateRequest,duplicateResponse,duplicate]},{base,browser}).errors.length,0)
 for(const change of [value=>value.events.splice(1,1),value=>value.browser.checks[0].observation.fileRead.responseSha256='0'.repeat(64),value=>value.browser.checks[0].observation.after.draft='{"type":"page"}',value=>{value.browser.checks[0].startedAt=30},value=>{value.browser.checks[0].completedAt=20}]){
  const value=structuredClone({events:[original,response,aborted],browser});change(value)
  assert.equal(classifyP3Diagnostics({integrity:[],events:value.events},{base,browser:value.browser}).errors.length,1)
 }
})
test('reopened tree abort requires bound response bytes and every visible node',()=>{
 const path='/company/app/editor-api/tree?namespace=company&path=%2F',url=base+path
 const original={id:'tree',kind:'request',method:'GET',url,requestId:'tree-id',documentId:'doc'}
 const response={...original,id:'response',kind:'http-response',status:200},aborted={...original,id:'abort',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED'}
 const body=[{path:'/pages',directory:true}],responseText=JSON.stringify(body)
 const browser={checks:[{id:'editor-reload-readback',status:'passed',observation:{tree:[{text:'▸ /pages'}],treeRead:{requestId:'tree-id',documentId:'doc',path,body,responseText,responseSha256:createHash('sha256').update(responseText).digest('hex')}}}]}
 assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,aborted]},{base,browser}).errors.length,0)
 for(const change of [value=>value.browser.checks[0].observation.tree=[],value=>value.browser.checks[0].observation.treeRead.responseSha256='0'.repeat(64),value=>value.browser.checks[0].observation.treeRead.documentId='wrong']){
  const value=structuredClone({browser});change(value);assert.equal(classifyP3Diagnostics({integrity:[],events:[original,response,aborted]},{base,browser:value.browser}).errors.length,1)
 }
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
  async reload(){calls.push(['reload'])},async waitForFunction(fn,args){calls.push(['wait',args,fn.name])},
  async setClipboardPermission(){},async readClipboard(){return '{"type":"page"}'},async focus(){},async press(){},
  async diagnostics(){return {events:[{kind:'http-response',method:'GET',status:200,requestId:'refresh-file',documentId:'refresh-document',url:base+'/company.amis.a/editor-app/editor-api/file?namespace=company.amis.a&path=%2Fpages%2Fhome.json'}]}},
  async responseBody(){return {body:JSON.stringify({text:'{"type":"page"}'}),base64Encoded:false}},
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
 const reloadIndex=adapter.calls.findIndex(row=>row[0]==='reload')
 assert.equal(adapter.calls[reloadIndex-1][2],'p3EditorFontsReady')
 assert(adapter.calls.slice(reloadIndex+1).some(row=>row[2]==='p3EditorFontsReady'))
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
 const original={...request,id:'tree-request',method:'GET',url,documentUrl:base+'/company.amis.a/editor-app/editor',observedAt:new Date(10).toISOString()}
 const refusal={...original,id:'tree-denial',kind:'http-error',status:403,observedAt:new Date(20).toISOString()}
 const registered=registerP3AutomaticRefusals([original,refusal],value)
 assert.equal(registered.length,1)
 const aborted={...original,id:'tree-aborted',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED',observedAt:new Date(30).toISOString()}
 assert.deepEqual(classifyP3Diagnostics({integrity:[],events:[original,refusal,aborted]},{base,requests:registered}).errors,[])
 for(const change of [value=>value.events[2].requestId='other',value=>value.events.splice(1,1),value=>value.events[2].observedAt=new Date(0).toISOString(),value=>value.requests[0].automaticRefusal=undefined]){
  const value=structuredClone({events:[original,refusal,aborted],requests:registered});change(value)
  assert.equal(classifyP3Diagnostics({integrity:[],events:value.events},{base,requests:value.requests}).errors.length,1)
 }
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
 let clipboard='previous'
 const adapter={async evaluate(fn,args){if(String(fn).includes('writeText')){clipboard=args;return}if(String(fn).includes('Unique visible native outline tab'))return 'html > body:nth-of-type(1) > a:nth-of-type(2)';return fn.name==='p3EditorObservation'?{draft:null}:false},async click(selector){calls.push(selector)},async waitForFunction(){},async focus(){},async setClipboardPermission(){},async readClipboard(){return clipboard},async press(_selector,key){if(key==='ControlOrMeta+C')clipboard=draft;else assert.equal(key,'ControlOrMeta+A')},async fill(){throw Error('Draft capture must not edit content')}}
 assert.equal(await visualSubmissionDraft(adapter),draft);assert.equal(calls.at(-1),'html > body:nth-of-type(1) > a:nth-of-type(2)');assert.equal(clipboard,'previous')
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
 const opened={requestId:'read-one',documentId:'peer-doc',path,etag:'original-etag',draft:'{"type":"page","title":"original","id":"u:generated"}',completedAt:30}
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

test('expanded directory abort requires exact response bytes and every rendered child',()=>{
 const url=base+'/company/app/editor-api/tree?namespace=company&path=%2Fpages'
 const original={id:'directory-request',kind:'request',method:'GET',url,requestId:'directory-one',documentId:'editor-document'}
 const response={...original,id:'directory-response',kind:'http-response',status:200}
 const aborted={...original,id:'directory-aborted',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED'}
 const body=[{path:'/pages/home.json',directory:false},{path:'/pages/nested',directory:true}],responseText=JSON.stringify(body)
 const proof={requestId:original.requestId,documentId:original.documentId,path:new URL(url).pathname+new URL(url).search,body,responseText,responseSha256:createHash('sha256').update(responseText).digest('hex'),tree:[{text:'▸ /pages',expanded:'true'},{text:'/pages/home.json'},{text:'▸ /pages/nested'}]}
 const input={events:[original,response,aborted],browser:{treeReads:[proof]}}
 const classify=value=>classifyP3Diagnostics({integrity:[],events:value.events},{base,browser:value.browser})
 assert.equal(classify(input).errors.length,0)
 assert.equal(classify(input).classifications[0].kind,'completed-directory-response-with-rendered-children')
 for(const change of [v=>v.browser.treeReads=[],v=>v.browser.treeReads[0].requestId='other',v=>v.browser.treeReads[0].documentId='old',v=>v.browser.treeReads[0].path='/other',v=>v.browser.treeReads[0].responseSha256='0'.repeat(64),v=>v.browser.treeReads[0].body=[],v=>v.browser.treeReads[0].tree.pop(),v=>v.browser.treeReads[0].tree[0].expanded='false',v=>v.events.splice(0,1),v=>v.events[1].status=403,v=>v.events[2].message='net::ERR_FAILED']){
  const value=structuredClone(input);change(value);assert.equal(classify(value).errors.length,1)
 }
})


test('font readiness explicitly loads the lazy Monaco face before navigation',async()=>{
 const {p3EditorFontsReady}=await import('../amis-apps-p3-browser-driver.mjs')
 const previous=globalThis.document,calls=[],face={family:'"codicon"',status:'unloaded'}
 try{
  const fonts={status:'loaded',ready:Promise.resolve(),*[Symbol.iterator](){yield face},async load(spec){calls.push(spec);face.status='loaded'}}
  globalThis.document={fonts}
  assert.equal(await p3EditorFontsReady(),true);assert.deepEqual(calls,['16px codicon'])
  fonts.load=async()=>{};face.status='unloaded';assert.equal(await p3EditorFontsReady(),false)
  fonts[Symbol.iterator]=function*(){};assert.equal(await p3EditorFontsReady(),false)
  fonts[Symbol.iterator]=function*(){yield face};fonts.load=async()=>{throw Error('Font download failed')}
  await assert.rejects(p3EditorFontsReady(),/Font download failed/)
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
})


test('reopened tree retains exact cancelled-stream limitation without issuing another GET',async()=>{
 const {readP3ReopenedTree}=await import('../amis-apps-p3-browser-driver.mjs')
 const original={id:'request',kind:'request',method:'GET',requestId:'tree-id',documentId:'doc',url:base+'/company/app/editor-api/tree?namespace=company&path=%2F'}
 const response={...original,id:'response',kind:'http-response',status:200},cancelled={...original,id:'failure',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED'}
 const input={events:[original,response,cancelled]},state={tree:[{text:'▸ /pages'}]}
 let reads=0
 const adapter={async evaluate(){return state},async responseBody(){reads++;throw Error('Body not retained')}}
 const result=await readP3ReopenedTree(adapter,response,base,input)
 assert.equal(reads,0);assert.equal(result.treeRead,undefined);assert.equal(result.treeReadUnavailable.failureEventId,'failure')
 // Missing source, a different request, and real network failures must still fail.
 for(const change of [v=>v.events.shift(),v=>v.events[2].requestId='other',v=>v.events[2].documentId='old',v=>v.events[2].message='net::ERR_FAILED',v=>v.events[2].cancelled=false]){
  const value=structuredClone(input);change(value);await assert.rejects(readP3ReopenedTree(adapter,response,base,value),/Body not retained/)
 }
 state.tree=[];await assert.rejects(readP3ReopenedTree(adapter,response,base,input),/actual rendered nodes/)
 assert.throws(()=>classifyP3Diagnostics({integrity:['lost'],events:input.events},{base,browser:result}))
 assert.equal(classifyP3Diagnostics({integrity:[],events:input.events},{base,browser:result}).errors.length,1)
})

test('an unfinished original Playwright response fails within the evidence deadline',async()=>{
 const {EventEmitter}=await import('node:events')
 const {captureP3Bodies}=await import('../amis-apps-p3-browser-driver.mjs')
 const page=new EventEmitter(),frame={};page.mainFrame=()=>frame
 const base='http://127.0.0.1:18139',url=base+'/example/flow/editor-api/file'
 const request={method:()=> 'GET',url:()=>url,frame:()=>frame}
 const capture=captureP3Bodies(page,base,{timeoutMs:20})
 try{
  page.emit('request',request)
  page.emit('response',{request:()=>request,url:()=>url,status:()=>200,finished:()=>new Promise(()=>{}),body:()=>assert.fail('unfinished response is not evidence')})
  const event={kind:'request',method:'GET',url,documentId:'doc',requestId:'request'}
  await assert.rejects(capture.read(event,[event]),/Original Playwright response body did not complete/)
 }finally{capture.dispose()}
})
