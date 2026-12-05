import test from 'node:test'
import assert from 'node:assert/strict'
import {bindP2Requests,classifyP2Diagnostics,p2PrivateOptions} from '../amis-apps-p2-browser-driver.mjs'
const base='http://synthetic.invalid',path='/company.amis.a/multi-app/apis/alpha',request={kind:'request',requestId:'synthetic-request',documentId:'synthetic-document',method:'POST',url:base+path},response={...request,kind:'http-response',status:409}
const observation={path,method:'POST',status:409}
test('synthetic HTTP observation binds exact source request and document',()=>{const bound=bindP2Requests([observation],[request,response],base);assert.equal(bound[0].requestId,request.requestId);assert.equal(bound[0].documentId,request.documentId)})
test('synthetic HTTP denial observation binds its http-error collector response',()=>{const error={...response,kind:'http-error',id:'synthetic-denial-response'};const bound=bindP2Requests([observation],[request,error],base);assert.equal(bound[0].requestId,request.requestId);assert.equal(bound[0].documentId,request.documentId)})
for(const [name,change]of Object.entries({oldDocument:{documentId:'old'},otherRequest:{requestId:'other'},wrongMethod:{method:'GET'},wrongStatus:{status:400},wrongOrigin:{url:'http://other.invalid'+path}}))test('reject response binding '+name,()=>assert.throws(()=>bindP2Requests([observation],[request,{...response,...change}],base)))
test('response cannot be reused for repeated identical HTTP observations',()=>assert.throws(()=>bindP2Requests([observation,observation],[request,response],base)))
test('exact HTTP denial classifies but unrelated error stays visible',()=>{const bound=bindP2Requests([observation],[request,response],base),error={...response,kind:'http-error',id:'synthetic-error'};assert.deepEqual(classifyP2Diagnostics({integrity:[],events:[request,response,error]},{base,requests:bound}).errors,[]);assert.equal(classifyP2Diagnostics({integrity:[],events:[{...error,documentId:'old'}]},{base,requests:bound}).errors.length,1)})
test('console errors are never swallowed by broad status matching',()=>assert.equal(classifyP2Diagnostics({integrity:[],events:[{kind:'console-error',message:'unexpected'}]},{base,requests:[]}).errors.length,1))
test('collector integrity and absent private credentials fail closed',()=>{assert.throws(()=>classifyP2Diagnostics({integrity:['lost-event'],events:[]},{base,requests:[]}));assert.throws(()=>p2PrivateOptions('/tmp/not-a-production-credential'))})
test('only source-bound expected HTTP network console is classified',()=>{const bound=bindP2Requests([observation],[request,response],base),http={...response,id:'synthetic-http-error',kind:'http-error'},console={...response,id:'synthetic-console',kind:'console-error',source:'network',message:'Failed to load resource: the server responded with a status of 409 (Conflict)'};assert.deepEqual(classifyP2Diagnostics({integrity:[],events:[request,response,http,console]},{base,requests:bound}).errors,[]);for(const delta of [{documentId:'old'},{requestId:'other'},{message:'unrelated runtime failure'},{source:'console-api'}])assert.equal(classifyP2Diagnostics({integrity:[],events:[request,response,http,{...console,...delta}]},{base,requests:bound}).errors.length,1)})
test('a cancelled current-document request without recovery proof remains an error',()=>{const failed={...request,id:'synthetic-abort',kind:'request-failed',method:'GET',resourceType:'Fetch',cancelled:true,message:'net::ERR_ABORTED'};assert.equal(classifyP2Diagnostics({integrity:[],events:[{...failed,kind:'request'},failed]},{base,requests:[],browser:{id:'A-cancel-one-api-preserves-other-result',checks:[],executionIds:[]}}).errors.length,1)})
test('root diagnostics reject API request with no retained response even when observation projection is empty',()=>{const event={...request,id:'synthetic-unclosed',method:'GET',url:base+path+'/executions/synthetic-alpha'};assert.throws(()=>classifyP2Diagnostics({integrity:[],events:[event]},{base,requests:[]}),/response closure/)})
test('root diagnostics accept an HTTP denial as an API response closure',()=>{const event={...request,id:'synthetic-unclosed',method:'GET',url:base+path+'/executions/synthetic-alpha'},reply={...event,id:'synthetic-denial',kind:'http-error',status:404};assert.doesNotThrow(()=>classifyP2Diagnostics({integrity:[],events:[event,reply]},{base,requests:[]}))})
test('later recovery cannot classify EMPTY_RESPONSE as an expected restart failure',()=>{
 const execution='synthetic-alpha',url=base+path+'/executions/'+execution,frame='frame-1',old='document:old',next='document:new'
 const request={id:'synthetic-request',kind:'request',requestId:'synthetic-request',documentId:old,frameId:frame,method:'GET',url,documentUrl:base+path.replace('/apis/alpha','/pages/home')}
 const failed={...request,id:'synthetic-failed',kind:'request-failed',resourceType:'Fetch',message:'net::ERR_EMPTY_RESPONSE',cancelled:false}
 const console={...failed,id:'synthetic-console',kind:'console-error',source:'network',method:null,message:'Failed to load resource: net::ERR_EMPTY_RESPONSE'}
 const navigation={id:'synthetic-navigation',kind:'document-navigation',documentId:next,frameId:frame,url:request.documentUrl}
 const recovered={...request,id:'synthetic-recovered',kind:'http-response',documentId:next,status:200}
 const browser={id:'A-restart-reloads-declarations-and-confirmed-executions',checks:[{id:'canonical-home',observation:{path:'/company.amis.a/multi-app/pages/home'}}],executionIds:[execution]}
 assert.deepEqual(classifyP2Diagnostics({integrity:[],events:[request,failed,console,navigation,recovered]},{base,requests:[],browser}).errors,[failed,console])
 assert.equal(classifyP2Diagnostics({integrity:[],events:[request,failed,console,navigation,recovered]},{base,requests:[],browser}).errors.length,2)
 const unrecovered=classifyP2Diagnostics({integrity:[],events:[request,failed,console]},{base,requests:[],browser})
 assert.equal(unrecovered.errors.length,2)
})

for(const [name,delta]of Object.entries({otherDocument:{documentId:'old'},otherRequest:{requestId:'other'},otherMethod:{method:'POST'},otherPath:{url:base+path+'/executions/other'}}))test('root API closure rejects unrelated response '+name,()=>{const event={...request,id:'synthetic-unclosed',method:'GET',url:base+path+'/executions/synthetic-alpha'},reply={...event,id:'synthetic-reply',kind:'http-response',status:200,...delta};assert.throws(()=>classifyP2Diagnostics({integrity:[],events:[event,reply]},{base,requests:[]}),/response closure/)})
test('root API closure rejects response ordered before its request',()=>{const event={...request,id:'synthetic-unclosed',method:'GET',url:base+path+'/executions/synthetic-alpha'};assert.throws(()=>classifyP2Diagnostics({integrity:[],events:[{...event,id:'synthetic-reply',kind:'http-response',status:200},event]},{base,requests:[]}),/response closure/)})

function receiptedRestart(){
 const stamp=ms=>new Date(ms).toISOString(),execution='synthetic-alpha',url=base+path+'/executions/'+execution,documentUrl=base+'/company.amis.a/multi-app/pages/home'
 const request={id:'original-request',kind:'request',requestId:'original-request',documentId:'old-document',documentUrl,frameId:'frame',url,method:'GET',observedAt:stamp(150)}
 const failed={...request,id:'failed',kind:'request-failed',cancelled:false,resourceType:'Fetch',message:'net::ERR_EMPTY_RESPONSE',observedAt:stamp(250)}
 const console={...failed,id:'network-console',kind:'console-error',method:null,source:'network',message:'Failed to load resource: net::ERR_EMPTY_RESPONSE',observedAt:stamp(251)}
 const navigation={id:'new-navigation',kind:'document-navigation',documentId:'new-document',frameId:'frame',url:documentUrl,observedAt:stamp(410)}
 const recovery={...request,id:'recovery-request',requestId:'recovery-request',documentId:'new-document',observedAt:stamp(420)},response={...recovery,id:'recovery-response',kind:'http-response',status:200,observedAt:stamp(450)}
 const before={containerId:'a'.repeat(64),owner:'synthetic-owner',imageId:'sha256:'+'b'.repeat(64),startedAt:stamp(1),jvmProcesses:['1:100']}
 const receipt={operation:'docker-restart-owned-kestra',exitCode:0,startedAt:200,completedAt:300,before,after:{...before,startedAt:stamp(210),jvmProcesses:['1:200']},executions:[{id:execution,state:'RUNNING'},{id:'synthetic-beta',state:'RUNNING'}]}
 const sessions=['alpha','beta'].map(api=>({value:{executionId:'synthetic-'+api,apiUrl:'/company.amis.a/multi-app/apis/'+api,executionUrl:'/company.amis.a/multi-app/apis/'+api+'/executions/synthetic-'+api}}))
 const browser={id:'A-restart-reloads-declarations-and-confirmed-executions',executionIds:[execution,'synthetic-beta'],restartDeployment:{hostContainerId:before.containerId,owner:before.owner,imageId:before.imageId},checks:[{id:'canonical-home',observation:{path:'/company.amis.a/multi-app/pages/home'}},{id:'explicit-submissions',status:'passed',startedAt:100},{id:'confirmed-original-executions',status:'passed',completedAt:170,observation:sessions},{id:'owned-jvm-restart',status:'passed',startedAt:180,completedAt:350,source:{url:documentUrl,timeOrigin:1},observation:{restarted:true,hostContainerId:before.containerId,receipt}},{id:'reload-without-post',status:'passed',startedAt:400,completedAt:440,source:{url:documentUrl},observation:{timeOrigin:2}}]}
 return {events:[request,failed,console,navigation,recovery,response],browser,receipt,request,failed,console,navigation,recovery,response}
}
test('even a receipted JVM restart cannot classify EMPTY_RESPONSE or its console',()=>{const v=receiptedRestart();assert.deepEqual(classifyP2Diagnostics({integrity:[],events:v.events},{base,requests:[],browser:v.browser}).errors.map(e=>e.id),['failed','network-console'])})
function cancelledRestart(){
 const v=receiptedRestart();v.events=v.events.filter(e=>e.id!=='network-console');v.failed.cancelled=true;v.failed.message='net::ERR_ABORTED';v.failed.observedAt=new Date(190).toISOString();v.request.observedAt=new Date(175).toISOString()
 const sessions=v.browser.checks[2].observation;sessions.forEach((s,i)=>s.key=['alpha','beta'][i]);
 v.browser.checks.push({id:'cancel-waiting-before-restart',status:'passed',startedAt:180,completedAt:195,source:{url:v.request.documentUrl,timeOrigin:1},observation:{timeOrigin:1,sessions,apis:[{apiId:'alpha',active:false},{apiId:'beta',active:false}],actions:[{apiId:'alpha',button:'Cancel request',startedAt:185,completedAt:192}]}})
 Object.assign(v.browser.checks[4].observation,{sessions,path:'/company.amis.a/multi-app/pages/home'});v.browser.checks.push({id:'resume-only-get',status:'passed',startedAt:445,completedAt:460})
 v.recovery.observedAt=new Date(450).toISOString();v.response.observedAt=new Date(455).toISOString()
 return v
}
test('restart cancel abort binds actual action, source document, original ID and new-document GET recovery',()=>{const v=cancelledRestart();const r=classifyP2Diagnostics({integrity:[],events:v.events},{base,requests:[],browser:v.browser});assert.deepEqual(r.errors,[]);assert.equal(r.classifications[0].executionId,'synthetic-alpha')})
test('restart cancel accepts a poll issued during the bounded cancel action',()=>{const v=cancelledRestart();v.request.observedAt=new Date(186).toISOString();const r=classifyP2Diagnostics({integrity:[],events:v.events},{base,requests:[],browser:v.browser});assert.deepEqual(r.errors,[]);assert.equal(r.classifications[0].executionId,'synthetic-alpha')})
for(const [name,mutate]of Object.entries({
 noAction:v=>v.browser.checks[5].observation.actions=[],
 wrongButton:v=>v.browser.checks[5].observation.actions[0].button='Other',
 wrongApi:v=>v.browser.checks[5].observation.actions[0].apiId='beta',
 beforeAction:v=>v.failed.observedAt=new Date(184).toISOString(),
 afterAction:v=>v.failed.observedAt=new Date(193).toISOString(),
 wrongSource:v=>v.failed.documentUrl=base+'/other',
 missingFrame:v=>delete v.request.frameId,
 wrongFrame:v=>v.navigation.frameId='other',
 sameDocument:v=>v.navigation.documentId='old-document',
 activeWait:v=>v.browser.checks[5].observation.apis[0].active=true,
 changedSession:v=>v.browser.checks[5].observation.sessions=[{key:'alpha',value:{executionId:'other'}}],
 noRecoveryRequest:v=>v.events.splice(v.events.indexOf(v.recovery),1),
 noRecoveryResponse:v=>v.events.splice(v.events.indexOf(v.response),1),
 wrongRecoveryRequest:v=>v.response.requestId='other',
 beforeResume:v=>v.recovery.observedAt=new Date(414).toISOString(),
 failedRecovery:v=>v.response.status=202,
 noResume:v=>v.browser.checks.pop(),
 unknownTransport:v=>v.failed.message='net::ERR_CONNECTION_RESET',
}))test('restart cancel proof rejects '+name,()=>{const v=cancelledRestart();mutate(v);let rejected=false;try{rejected=classifyP2Diagnostics({integrity:[],events:v.events},{base,requests:[],browser:v.browser}).errors.some(e=>e.id==='failed')}catch{rejected=true}assert(rejected)})
