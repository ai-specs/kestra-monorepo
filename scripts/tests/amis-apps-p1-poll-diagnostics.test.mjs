import test from 'node:test'
import assert from 'node:assert/strict'
import {classifyP1PollDiagnostics} from '../amis-apps-p1-poll-diagnostics.mjs'
test('explicit timeout step and later native resume bind the same original pending ID',()=>{
 const f=fixture(),old=f.browser.checks[1],doc=old.sourceDocument
 f.browser.checks.splice(1,1,{id:'client-timeout',status:'passed',sourceDocument:doc,observation:old.observation.before},{id:'resume-original',status:'passed',sourceDocument:doc,observation:{nativeResume:true}},{id:'visible-result',status:'passed',sourceDocument:doc,observation:old.observation.after})
 assert.equal(classifyP1PollDiagnostics(f).classifications.length,1)
 f.browser.checks[1].observation.recovery[0].value.executionId='foreign'
 assert.equal(classifyP1PollDiagnostics(f).classifications.length,0)
})
// Synthetic protocol observations; never production evidence.
function fixture(cancel=false){
 const base='http://127.0.0.1:18129',url=base+'/company.amis.a/p1-async/apis/run/executions/original',page=base+'/company.amis.a/p1-async/pages/home',doc={url:page,timeOrigin:100},record={key:'amis.execution.v1:company.amis.a/p1-async/home',value:{version:1,phase:'pending',apiUrl:'/company.amis.a/p1-async/apis/run',executionId:'original',executionUrl:'/company.amis.a/p1-async/apis/run/executions/original'}}
 const request={id:'request',kind:'request',url,documentId:'document',documentUrl:page,requestId:'poll',method:'GET',resourceType:'Fetch'},failure={...request,id:'failure',kind:'request-failed',message:'net::ERR_ABORTED',cancelled:true},resume={...request,id:'resume',requestId:'resume'},ok={...resume,id:'ok',kind:'http-response',status:200}
 const before={...doc,busy:'false',alert:['Request timed out'],recovery:[record]},after={...doc,busy:'false',alert:[],text:'Saved: marker'}
 const checks=[{id:'fill-slow',status:'passed',observation:{marker:'marker'}},...(cancel?[{id:'cancel-distinct-pending-execution',status:'passed',sourceDocument:doc,observation:{before:{...before,busy:'true'},after:{...before,alert:['Request cancelled']}}},{id:'resume-original',status:'passed',sourceDocument:doc,observation:{nativeResume:true}},{id:'visible-result',status:'passed',sourceDocument:doc,observation:after}]:[{id:'visible-result',status:'passed',sourceDocument:doc,observation:{recoveredAfterActualTimeout:true,before,after}}])]
 return {events:[request,failure,resume,ok],base,browser:{checks}}
}
for(const cancel of [false,true])test('SYNTHETIC narrow poll cancellation '+cancel,()=>{const f=fixture(cancel),r=classifyP1PollDiagnostics(f);assert.equal(r.classifications.length,1);assert.equal(r.errors.length,0);assert.equal(r.classifications[0].event,f.events[1]);assert.equal(r.classifications[0].id,f.events[1].id)})
for(const [name,change]of [
 ['not cancelled',f=>f.events[1].cancelled=false],['POST',f=>f.events[1].method='POST'],['XHR',f=>f.events[1].resourceType='XHR'],['other failure',f=>f.events[1].message='net::ERR_FAILED'],['wrong document',f=>f.events[1].documentId='other'],['no request',f=>f.events.shift()],['different ID response',f=>f.events[3].url=f.events[3].url.replace('original','other')],['no recovery response',f=>f.events.pop()],['response before cancellation',f=>f.events.unshift(f.events.pop())],['wrong pending ID',f=>f.browser.checks[1].observation.before.recovery[0].value.executionId='other'],['wrong timeOrigin',f=>f.browser.checks[1].observation.after.timeOrigin++],['no timeout DOM',f=>f.browser.checks[1].observation.before.alert=[]],['failed business data',f=>f.browser.checks[1].observation.after.text='Saved: wrong'],['not explicit recovery',f=>f.browser.checks[1].observation.recoveredAfterActualTimeout=false],['query',f=>f.events[1].url+='?x=1']
])test('SYNTHETIC unproved '+name+' stays error',()=>{const f=fixture();change(f);const r=classifyP1PollDiagnostics(f);assert.equal(r.classifications.length,0);assert.equal(r.errors.length,1)})
for(const name of ['missing-after','no-cancel-alert','no-resume'])test('SYNTHETIC cancel missing proof '+name,()=>{const f=fixture(true);if(name==='missing-after')delete f.browser.checks[1].observation.after;if(name==='no-cancel-alert')f.browser.checks[1].observation.after.alert=[];if(name==='no-resume')f.browser.checks[2].observation.nativeResume=false;assert.equal(classifyP1PollDiagnostics(f).errors.length,1)})

import {classifyP1SchemaUnloadDiagnostics} from '../amis-apps-p1-poll-diagnostics.mjs'
function schemaFixture(){
 const base='http://127.0.0.1:18129',page=base+'/company.amis.a/p1-async/pages/home',schema=base+'/company.amis.a/p1-async/schemas/home',execution='/company.amis.a/p1-async/apis/run/executions/original'
 const req=(id,url,documentId,resourceType='Fetch')=>({id,kind:'request',requestId:id,method:'GET',url,documentId,documentUrl:documentId==='away'?base+'/ping':page,resourceType})
 const response=(r,id)=>({...r,id,kind:'http-response',status:200})
 const old=req('old-request',schema,'old'),health=req('health',base+'/ping','away','Document'),healthOK=response(health,'health-ok'),failure={...old,id:'abort',kind:'request-failed',cancelled:true,message:'net::ERR_ABORTED'},away={id:'away-nav',kind:'document-navigation',documentId:'away',url:base+'/ping'},returned={id:'return-nav',kind:'document-navigation',documentId:'new',url:page},fresh=req('schema-new',schema,'new'),freshOK=response(fresh,'schema-ok'),get=req('result',base+execution,'new'),ok=response(get,'result-ok')
 const doc={url:page,timeOrigin:3},leave={reentered:true,before:{url:page,timeOrigin:1},away:{url:base+'/ping',timeOrigin:2},after:doc,beforeDocumentId:'old',awayDocumentId:'away',documentId:'new',healthRequest:structuredClone(health),healthResponse:structuredClone(healthOK)}
 return {base,events:[old,health,healthOK,failure,away,returned,fresh,freshOK,get,ok],browser:{checks:[{id:'fill-slow',status:'passed',observation:{marker:'marker'}},{id:'confirmed-execution-before-refresh',status:'passed',observation:{confirmedBeforeReload:true,recovery:{version:1,phase:'pending',apiUrl:execution.split('/executions/')[0],executionId:'original',executionUrl:execution}}},{id:'leave-and-reenter',status:'passed',observation:leave},{id:'resume-original',status:'passed',sourceDocument:doc,observation:{nativeResume:true}},{id:'visible-result',status:'passed',sourceDocument:doc,observation:{...doc,busy:'false',alert:[],text:'Saved: marker'}}]}}
}
test('SYNTHETIC exact schema unload proof preserves event and reason',()=>{const f=schemaFixture(),r=classifyP1SchemaUnloadDiagnostics(f);assert.equal(r.classifications.length,1);assert.equal(r.classifications[0].id,'abort');assert.equal(r.errors.length,0)})
for(const [name,mutate]of [
 ['POST abort',f=>f.events[3].method='POST'],['not cancelled',f=>f.events[3].cancelled=false],['other error',f=>f.events[3].message='net::ERR_FAILED'],['wrong request',f=>f.events[3].requestId='foreign'],['wrong schema',f=>f.events[3].url=f.events[3].url.replace('home','other')],['no navigation',f=>f.events.splice(4,1)],['wrong health status',f=>f.events[2].status=403],['forged health receipt',f=>f.browser.checks[2].observation.healthRequest.requestId='fake'],['same generation',f=>f.browser.checks[2].observation.after.timeOrigin=1],['new schema fails',f=>f.events[7].status=503],['no original result',f=>f.events[9].url=f.events[9].url.replace('original','foreign')],['no explicit resume',f=>f.browser.checks[3].observation.nativeResume=false],['wrong marker',f=>f.browser.checks[4].observation.text='Saved: wrong'],['no confirmed ID',f=>f.browser.checks[1].observation.confirmedBeforeReload=false]
])test('SYNTHETIC schema unload rejects '+name,()=>{const f=schemaFixture();mutate(f);assert.equal(classifyP1SchemaUnloadDiagnostics(f).classifications.length,0)})

for(const version of [1,2])for(const cancel of [false,true]){
 const setup=()=>{const f=fixture(cancel),r=f.browser.checks[1].observation.before.recovery[0];r.value.version=version;r.key=`amis.execution.v${version}:company.amis.a/p1-async/home`+(version===2?'/run':'');return f}
 test(`SYNTHETIC v${version} ${cancel?'cancel':'timeout'} exact storage identity`,()=>assert.equal(classifyP1PollDiagnostics(setup()).classifications.length,1))
 for(const [name,mutate]of [
  ['unknown version',r=>r.value.version=3],['string version',r=>r.value.version=String(version)],
  ['wrong namespace',r=>r.key=r.key.replace('company.amis.a','company.amis.b')],
  ['wrong flow',r=>r.key=r.key.replace('p1-async','p1-sync')],
  ['wrong page',r=>r.key=r.key.replace('/home','/other')],
  ['wrong API key',r=>r.key+='/other'],['missing key',r=>delete r.key],
  ['wrong key version',r=>r.key=r.key.replace(`v${version}:`,`v${version===1?2:1}:`)],
  ['wrong API URL',r=>r.value.apiUrl=r.value.apiUrl.replace('/run','/other')],
  ['wrong original ID',r=>r.value.executionId='foreign'],
  ['wrong execution URL',r=>r.value.executionUrl=r.value.executionUrl.replace('original','foreign')],
  ['extra record field',r=>r.value.unexpected=true]
 ])test(`SYNTHETIC v${version} ${cancel?'cancel':'timeout'} rejects ${name}`,()=>{const f=setup();mutate(f.browser.checks[1].observation.before.recovery[0]);const r=classifyP1PollDiagnostics(f);assert.equal(r.classifications.length,0);assert.equal(r.errors.length,1)})
}
for(const version of [1,2,3,undefined])test(`SYNTHETIC schema unload recovery version ${version}`,()=>{const f=schemaFixture();f.browser.checks[1].observation.recovery.version=version;assert.equal(classifyP1SchemaUnloadDiagnostics(f).classifications.length,[1,2].includes(version)?1:0)})
for(const [name,mutate]of [
 ['missing request',f=>f.events.shift()],['missing GET 200',f=>f.events.pop()],
 ['different response execution',f=>f.events[3].url=f.events[3].url.replace('original','foreign')],
 ['different document',f=>f.events[1].documentId='foreign'],
 ['different document generation',f=>f.browser.checks[1].observation.after.timeOrigin++],
 ['no real timeout',f=>f.browser.checks[1].observation.before.alert=[]],
 ['no visible result',f=>f.browser.checks[1].observation.after.text='Saved: wrong'],
 ['other failure',f=>f.events[1].message='net::ERR_FAILED']
])test('SYNTHETIC v2 closure rejects '+name,()=>{const f=fixture(),r=f.browser.checks[1].observation.before.recovery[0];r.value.version=2;r.key='amis.execution.v2:company.amis.a/p1-async/home/run';mutate(f);assert.equal(classifyP1PollDiagnostics(f).classifications.length,0);assert.equal(classifyP1PollDiagnostics(f).errors.length,1)})
