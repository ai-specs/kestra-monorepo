import test from 'node:test'
import assert from 'node:assert/strict'
import {classifyAccessControlDiagnostics as classify} from '../access-control-browser-diagnostics.mjs'
const base='http://localhost:18128',time=offset=>new Date(1700000000000+offset).toISOString()
const event=(id,kind,props={})=>({id,kind,documentId:'old',url:base+'/api/v1/main/extensions/rbac/capabilities',documentUrl:base+'/ui/main/extensions/rbac/application-groups/kestra',observedAt:time(100),requestId:'r1',method:'GET',...props})
const request=event('r','request',{frameId:'frame',observedAt:time(0)})
const abort=event('a','request-failed',{message:'net::ERR_ABORTED',cancelled:true})
const navigation=event('n','document-navigation',{documentId:'new',frameId:'frame',url:base+'/ui/main/kv',observedAt:time(110),requestId:undefined})
const run=(events,extra={})=>classify({events,base,...extra})
test('login auth double log accepts bounded scheduling only with unique aborted read and navigation',()=>{
 const url=base+'/api/v1/configs/login',documentUrl=base+'/ui/main/dashboards',stack={url:base+'/ui/assets/app-hash.js',functionName:'inner',line:10}
 const events=[event('request','request',{url,documentUrl,frameId:'frame',observedAt:time(0)}),event('abort','request-failed',{url,documentUrl,message:'net::ERR_ABORTED',cancelled:true,observedAt:time(100)}),
  event('log1','console-error',{url:documentUrl,documentUrl,message:'Error during authentication check: TypeError: Failed to fetch',observedAt:time(104),stack:[stack]}),
  event('log2','console-error',{url:documentUrl,documentUrl,message:'Error during authentication check: TypeError: Failed to fetch',observedAt:time(104),stack:[{...stack,functionName:'outer'},stack]}),navigation]
 assert.equal(run(events).errors.length,0)
 const scheduled=structuredClone(events);scheduled[3].observedAt=time(106)
 assert.equal(run(scheduled).errors.length,0)
 for(const offset of [115,205]){const late=structuredClone(events);late[3].observedAt=time(offset);assert(run(late).errors.some(row=>row.kind==='console-error'))}
 for(const change of [rows=>rows.pop(),rows=>rows[1].observedAt=time(-1),rows=>rows[2].documentId='foreign',rows=>rows[3].stack[1]={...rows[3].stack[1],line:11}]){const rows=structuredClone(events);change(rows);assert(run(rows).errors.some(row=>row.kind==='console-error'))}
})
function oldWorker() {
  const source={url:base+'/ui/assets/editor.worker-hash123.js',documentUrl:base+'/ui/main/preferences'}
  return [event('worker-request','request',{...source,frameId:'frame',resourceType:'Script',observedAt:time(0)}),
    event('next','document-navigation',{documentId:'new',frameId:'frame',url:base+'/ui/main/extensions/rbac/application-groups',observedAt:time(128),requestId:undefined}),
    event('worker-failed','request-failed',{...source,resourceType:'Other',message:'net::ERR_BLOCKED_BY_RESPONSE',blockedReason:'coep-frame-resource-needs-coep-header',cancelled:false,observedAt:time(212)})]
}
test('only exact old preference editor worker after proven same-frame document unload is classified',()=>{
  const result=run(oldWorker());assert.equal(result.errors.length,0)
  assert.equal(result.classifications[0].reason,'old-preferences-editor-worker-blocked-after-document-unload')
})
for(const [name,mutate] of [
  ['no source request',x=>x.shift()],['no replacement document',x=>x.splice(1,1)],
  ['same current document',x=>{x[1].documentId='old'}],['different frame',x=>{x[1].frameId='other'}],
  ['failure before unload',x=>{x[1].observedAt=time(220);x.push(x.splice(1,1)[0])}],
  ['unrelated later error',x=>{x[2].observedAt=time(1500)}],
  ['another worker',x=>{x[0].url=x[2].url=base+'/ui/assets/yaml.worker-hash.js'}],
  ['other blocked reason',x=>{x[2].blockedReason='corp-not-same-origin'}],
  ['business source page',x=>{x[0].documentUrl=x[2].documentUrl=base+'/ui/main/flows'}],
  ['new source document',x=>{x[2].documentId='new'}],
])test('worker diagnostic stays unknown: '+name,()=>{const events=oldWorker();mutate(events);assert.equal(run(events).errors.length,1)})
test('external feed connection refusal requires the exact same request and document',()=>{
 const url='https://api.kestra.io/v1/feeds?iid=test',documentUrl=base+'/ui/main/dashboards'
 const network=event('feed-failure','request-failed',{url,documentUrl,method:'GET',message:'net::ERR_CONNECTION_REFUSED'})
 const console=event('feed-console','console-error',{url,documentUrl,source:'network',message:'Failed to load resource: net::ERR_CONNECTION_REFUSED'})
 assert.equal(run([network,console]).errors.length,0)
 for(const mutate of [rows=>rows.shift(),rows=>rows[1].requestId='other',rows=>rows[1].documentId='other',rows=>rows[1].url=base+'/api/v1/main/flows',rows=>rows[0].message='net::ERR_FAILED']){const rows=structuredClone([network,console]);mutate(rows);assert.equal(run(rows).errors.length,1)}
})
test('external telemetry console errors require an exact same-request network failure',()=>{
 const url='https://api.kestra.io/v1/feeds?iid=test'
 const network=event('telemetry-network','http-error',{url,documentUrl:base+'/ui/main/dashboards',message:'HTTP 500',status:500})
 const console500=event('telemetry-console','console-error',{url,documentUrl:base+'/ui/main/dashboards',source:'network',message:'Failed to load resource: the server responded with a status of 500 ()',status:500})
 const result=run([network,console500]);assert.equal(result.errors.length,0)
 assert.deepEqual(result.classifications.map(item=>item.reason),['host-telemetry-external-error','host-telemetry-external-console-error'])
 for(const mutate of [events=>events.shift(),events=>{events[0].status=403},events=>{events[1].requestId='other'},events=>{events[1].documentId='other'},events=>{events[1].url='https://api.kestra.io/v1/other'},events=>{events[1].message='Failed to load resource: the server responded with a status of 500 (typo)'}]) {
  const events=[structuredClone(network),structuredClone(console500)];mutate(events);assert.equal(run(events).errors.length,1)
 }
})

test('same request, old document and same frame unload identify a cancelled GET',()=>{
  const result=run([request,abort,navigation]);assert.equal(result.errors.length,0);assert.equal(result.classifications[0].evidence.navigationEventId,'n')
})
for(const [name,mutate]of [
  ['missing original request',events=>events.shift()],
  ['different request ID',events=>{events[1].requestId='other'}],
  ['different source document',events=>{events[1].documentId='other'}],
  ['different target frame',events=>{events[2].frameId='other'}],
  ['same current document',events=>{events[2].documentId='old'}],
  ['late unrelated navigation',events=>{events[2].observedAt=time(5000)}],
  ['uncancelled network failure',events=>{events[1].cancelled=false}],
  ['business POST is never a read cancellation',events=>{events[0].method=events[1].method='POST'}],
  ['non-abort failure',events=>{events[1].message='net::ERR_CONNECTION_RESET'}],
])test(name+' remains failed',()=>{const events=structuredClone([request,abort,navigation]);mutate(events);assert.equal(run(events).errors.length,1)})
const mutation=event('mutation','http-response',{requestId:'m1',url:base+'/api/v1/main/extensions/rbac/application-groups/kestra/scope-grants/detail?subject=test',method:'PUT',status:200,observedAt:time(0)})
const denied=event('denied','http-error',{status:403,message:'HTTP 403'})
const confirmed={requestId:'m1',source:{documentId:'old'},path:mutation.url.slice(base.length),method:'PUT',status:200,expectedStatuses:[200],postWriteView:{reauthenticationRequired:true,businessContentHidden:true}}
const mutationEvidence=()=>({requests:[structuredClone(confirmed),{requestId:'fresh',source:{documentId:'fresh-doc'},path:'/api/v1/main/extensions/rbac/capabilities',method:'GET',status:200,expectedStatuses:[200]}],identityWindows:[{id:'old-session',kind:'authenticated-session',startedAt:time(-100),finishedAt:time(200),subjectHash:'a'.repeat(64),documentIds:['old']},{id:'fresh-login',kind:'production-login',startedAt:time(200),finishedAt:time(500),authenticatedAt:time(300),subjectHash:'a'.repeat(64),documentIds:['fresh-doc']}]})
test('old projection refusal requires a confirmed same-document business mutation',()=>{const result=run([request,mutation,denied],mutationEvidence());assert.equal(result.errors.length,0);assert.equal(result.classifications[0].evidence.mutationRequestId,'m1')})
for(const [name,mutate]of [
  ['unconfirmed mutation',options=>{options.requests=[]}],
  ['other document mutation',options=>{options.events[1].documentId='other'}],
  ['failed mutation',options=>{options.events[1].status=403}],
  ['late denial',options=>{options.events[2].observedAt=time(5000)}],
  ['no visible reauthentication',options=>{options.requests[0].postWriteView.reauthenticationRequired=false}],
  ['stale content still visible',options=>{options.requests[0].postWriteView.businessContentHidden=false}],
  ['different mutation request',options=>{options.requests[0].requestId='other'}],
  ['no fresh verified recovery',options=>{options.requests.pop()}],
  ['different recovered identity',options=>{options.identityWindows[1].subjectHash='b'.repeat(64)}],
  ['metadata-only scope write',options=>{options.events[1].url=base+'/api/v1/main/extensions/rbac/application-groups/kestra/scopes/a';options.requests[0].path=options.events[1].url.slice(base.length)}],
])test(name+' cannot classify a capability refusal',()=>{const options=structuredClone({events:[request,mutation,denied],...mutationEvidence()});mutate(options);assert.equal(classify({base,...options}).errors.length,1)})
const configRequest=event('cr','request',{url:base+'/api/v1/configs'})
const configDenied=event('cd','http-error',{url:configRequest.url,status:403,message:'HTTP 403'})
const identity={id:'identity',kind:'authenticated-session',startedAt:time(0),finishedAt:time(200),subjectHash:'a'.repeat(64),businessAdmin:false,documentIds:['old']}
test('known restricted production identity explains only its host config GET',()=>assert.equal(run([configRequest,configDenied],{identityWindows:[identity]}).errors.length,0))
for(const [name,change]of [['admin',{businessAdmin:true}],['unknown identity',{subjectHash:null}],['other document',{documentIds:['other']}],['expired window',{finishedAt:time(1)}]])test(name+' cannot excuse config failure',()=>assert.equal(run([configRequest,configDenied],{identityWindows:[{...identity,...change}]}).errors.length,1))
test('page error and integrity error always fail even alongside genuine unload',()=>assert.equal(run([request,abort,navigation,event('p','page-error',{message:'Extension navigation rejected'}),event('i','diagnostic-integrity-error',{message:'missing source'})]).errors.length,2))
test('network console must link to the exact classified response',()=>{
  const consoleEvent=event('c','console-error',{source:'network',message:'Failed to load resource: the server responded with a status of 403 (Forbidden)'})
  assert.equal(run([request,mutation,denied,consoleEvent],mutationEvidence()).errors.length,0)
  assert.equal(run([request,mutation,denied,{...consoleEvent,requestId:'other'}],mutationEvidence()).errors.length,1)
})
test('native read-only POST cancellation still requires exact old document and frame navigation',()=>{
  const url=base+'/api/v1/main/dashboards/charts/preview'
  assert.equal(run([{...request,url,method:'POST'},{...abort,url,method:'POST'},navigation]).errors.length,0)
  assert.equal(run([{...request,url,method:'POST'},{...abort,url,method:'POST'}]).errors.length,1)
})
test('host fetch console requires matched unload source and host asset stack',()=>{
  const stack=[{url:base+'/ui/assets/app.js',functionName:'verifyAuthentication',line:3}]
  const consoleEvent=event('console','console-error',{requestId:undefined,message:'Error during authentication check: TypeError: Failed to fetch\ntrace',stack})
  assert.equal(run([{...request,initiatorStack:stack},abort,navigation,consoleEvent]).errors.length,0)
  assert.equal(run([request,abort,navigation,{...consoleEvent,documentId:'other'}]).errors.length,1)
  assert.equal(run([request,abort,navigation,{...consoleEvent,stack:[{url:'https://other/app.js'}]}]).errors.length,1)
  assert.equal(run([{...request,initiatorStack:stack},abort,navigation,{...consoleEvent,stack:[{url:base+'/ui/assets/other.js',functionName:'different',line:3}]}]).errors.length,1)
})
test('same URL refusal from another request cannot borrow an explicit expected denial',()=>{
  const expected={requestId:'r1',source:{documentId:'old'},path:request.url.slice(base.length),method:'GET',status:403,expectedStatuses:[403]}
  assert.equal(run([request,denied],{requests:[expected]}).errors.length,0)
  assert.equal(run([{...request,requestId:'other'},{...denied,requestId:'other'}],{requests:[expected]}).errors.length,1)
  assert.equal(run([denied],{requests:[expected]}).errors.length,1)
})
test('explicit public credential 400 network console requires exact response identity',()=>{
  const response={...denied,status:400},consoleEvent=event('console','console-error',{source:'network',message:'Failed to load resource: the server responded with a status of 400 (Bad Request)'})
  const expected={requestId:'r1',source:{documentId:'old'},path:request.url.slice(base.length),method:'GET',status:400,expectedStatuses:[400]}
  assert.equal(run([request,response,consoleEvent],{requests:[expected]}).errors.length,0)
})
test('denial-page capability probe requires the explicit production logout/login window',()=>{
  const denial=event('denied','http-error',{status:401,documentUrl:base+'/ui/access-denied',message:'HTTP 401'})
  const logout=event('logout','http-response',{url:base+'/oidc/logout',status:307})
  assert.equal(run([request,denial,logout],{identityWindows:[{...identity,kind:'production-login',logoutEventId:'logout'}]}).errors.length,0)
  assert.equal(run([request,denial],{identityWindows:[identity]}).errors.length,1)
  assert.equal(run([request,{...denial,documentUrl:base+'/ui/main/flows'}],{identityWindows:[{...identity,kind:'production-login'}]}).errors.length,1)
})
test('service-worker cache replay of denial-page capability rejection needs no request event, window or timing',()=>{
  const replay=event('replay','http-error',{status:401,documentUrl:base+'/ui/access-denied',message:'HTTP 401',requestId:'late-cache',observedAt:time(9000),fromServiceWorker:true})
  const console=event('replay-console','console-error',{source:'network',url:replay.url,documentUrl:base+'/ui/access-denied',message:'Failed to load resource: the server responded with a status of 401 (Unauthorized)',requestId:'late-cache',observedAt:time(9000)})
  const result=run([replay,console])
  assert.equal(result.errors.length,0)
  assert.equal(result.classifications.find(item=>item.id==='replay')?.reason,'denial-page-cached-capability-rejection')
  assert.equal(result.classifications.find(item=>item.id==='replay-console')?.reason,'network-console-for-classified-request')
  for(const mutate of [rows=>{rows[0].status=400},rows=>{rows[0].method='POST'},rows=>{rows[0].documentUrl=base+'/ui/main/dashboards'},rows=>{rows[0].url=base+'/api/v1/main/extensions/rbac/users'},rows=>{rows[0].fromServiceWorker=false}]) {
    const rows=[structuredClone(replay),structuredClone(console)];mutate(rows)
    assert(run(rows).errors.some(row=>row.id==='replay'),'Only an exact service-worker replay of the denial-page capability/config probe is accepted')
  }
})
test('service-worker denial-page host-config 403 is an expected cached rejection',()=>{
  const configs=event('configs-denied','http-error',{status:403,url:base+'/api/v1/configs',documentUrl:base+'/ui/access-denied',message:'HTTP 403',requestId:'cfg',fromServiceWorker:true})
  const result=run([configs])
  assert.equal(result.errors.length,0)
  assert.equal(result.classifications[0]?.reason,'denial-page-cached-capability-rejection')
})
test('earlier nearby navigation cannot excuse a later current-document failure',()=>assert.equal(run([navigation,request,abort]).errors.length,1))
test('target restricted account does not excuse pre-login previous identity config failure',()=>{
  const window={...identity,kind:'production-login',authenticatedAt:time(150)}
  assert.equal(run([configRequest,configDenied],{identityWindows:[window]}).errors.length,1)
  assert.equal(run([configRequest,configDenied],{identityWindows:[{...window,authenticatedAt:time(50)}]}).errors.length,0)
})
test('canonical host manifest cancellation requires different same-document route and successful replacement',()=>{
  const url=base+'/ui-extensions/main/manifest',r={...request,url},a={...abort,url}
  const route=event('route','document-route',{url:base+'/ui/main/extensions/rbac/application-groups/kestra/applications/~a2VzdHJh',observedAt:time(110)})
  const replacement=event('replacement','http-response',{url,requestId:'new-request',status:200,observedAt:time(120)})
  assert.equal(run([r,a,route,replacement]).errors.length,0)
  assert.equal(run([r,a,route]).errors.length,1)
  assert.equal(run([r,a,replacement]).errors.length,1)
  assert.equal(run([r,a,route,{...replacement,documentId:'other'}]).errors.length,1)
})
test('error message stack may identify originating fetch instead of console logging call stack',()=>{
  const origin={url:base+'/ui/assets/app.js',functionName:'fetchIdentity',line:2,column:3}
  const consoleEvent=event('console','console-error',{requestId:undefined,message:'Error during authentication check: TypeError: Failed to fetch\n    at fetchIdentity ('+origin.url+':3:4)',stack:[{url:base+'/ui/assets/app.js',functionName:'logError',line:100}]})
  assert.equal(run([{...request,initiatorStack:[origin]},abort,navigation,consoleEvent]).errors.length,0)
  assert.equal(run([{...request,initiatorStack:[{...origin,functionName:'other'}]},abort,navigation,consoleEvent]).errors.length,1)
})
test('host login-config fetch console must share exact originating stack and proven unload',()=>{
  const url=base+'/api/v1/configs/login',origin={url:base+'/ui/assets/vendor-frozen.js',functionName:'loadConfig',line:13,column:15182}
  const consoleEvent=event('console','console-error',{requestId:undefined,message:'Error during authentication check: TypeError: Failed to fetch\n    at loadConfig ('+origin.url+':14:15183)',stack:[{url:base+'/ui/assets/app.js',functionName:'logError',line:100}]})
  assert.equal(run([{...request,url,initiatorStack:[origin]},{...abort,url},navigation,consoleEvent]).errors.length,0)
  assert.equal(run([{...request,url,initiatorStack:[origin]},{...abort,url},consoleEvent]).errors.length,2)
})
test('host authenticated-config fetch console needs exact source stack and real document unload',()=>{
  const url=base+'/api/v1/configs',origin={url:base+'/ui/assets/vendor-frozen.js',functionName:'r',line:13,column:15182}
  const consoleEvent=event('console','console-error',{requestId:undefined,message:'Error during authentication check: TypeError: Failed to fetch\n    at r ('+origin.url+':14:15183)',stack:[{url:base+'/ui/assets/app.js',functionName:'logError',line:100}]})
  const events=[{...request,url,initiatorStack:[origin]},{...abort,url},navigation,consoleEvent]
  assert.equal(run(events).errors.length,0)
  assert.equal(run(events.filter(item=>item!==navigation)).errors.length,2)
  assert.equal(run(events.map(item=>item===consoleEvent?{...item,message:item.message.replace('at r (','at unrelated (')}:item)).errors.length,1)
  assert.equal(run(events.map(item=>item===consoleEvent?{...item,documentId:'current'}:item)).errors.length,1)
  assert.equal(run(events.map(item=>item===consoleEvent?{...item,observedAt:time(5000)}:item)).errors.length,1)
})
test('once-only deliberately dropped response console cannot excuse any other network failure',()=>{
  const failed={...abort,message:'net::ERR_FAILED'},consoleEvent=event('console','console-error',{source:'network',message:'Failed to load resource: net::ERR_FAILED'})
  const expectedTransportFailures=[{case:'ui-secret-response-lost-once',requestId:'r1',documentId:'old',url:request.url,message:'net::ERR_FAILED'}]
  assert.equal(run([request,failed,consoleEvent],{expectedTransportFailures}).errors.length,0)
  assert.equal(run([request,failed,consoleEvent]).errors.length,2)
})
function canonicalCapabilities() {
  const documentUrl=base+'/ui/main/extensions/rbac/application-groups/kestra/applications'
  const initiatorStack=[{url:base+'/ui/assets/app-frozen.js',functionName:'fetchIdentity',line:1,column:12}]
  return [event('request','request',{documentUrl,frameId:'frame',resourceType:'Fetch',initiatorStack,observedAt:time(0)}),event('abort','request-failed',{documentUrl,resourceType:'Fetch',message:'net::ERR_ABORTED',cancelled:true}),event('replacement-request','request',{documentUrl,frameId:'frame',requestId:'replacement',resourceType:'Fetch',initiatorStack,observedAt:time(120)}),event('replacement-response','http-response',{documentUrl,requestId:'replacement',method:'GET',status:200,observedAt:time(140)}),event('canonical','document-route',{url:documentUrl+'/~a2VzdHJhLXVp',observedAt:time(160)})]
}
test('host capability cancellation requires exact canonical selection and replacement host fetch',()=>assert.equal(run(canonicalCapabilities()).errors.length,0))
for(const [name,mutate]of [
  ['no replacement',events=>{events.splice(2,2)}],
  ['failed replacement',events=>{events[3].status=403}],
  ['different document',events=>{events[3].documentId='other'}],
  ['different initiator',events=>{events[2].initiatorStack=[{url:base+'/ui/assets/other.js',functionName:'other',line:1,column:12}]}],
  ['unrelated route',events=>{events[4].url=base+'/ui/main/kv'}],
  ['no canonical route',events=>{events.pop()}],
  ['wrong canonical group',events=>{events[4].url=base+'/ui/main/extensions/rbac/application-groups/other/applications/~YQ'}],
  ['late replacement',events=>{events[3].observedAt=time(5000)}],
])test(name+' cannot excuse cancelled capabilities',()=>{const events=canonicalCapabilities();mutate(events);assert(run(events).errors.some(event=>event.id==='abort'))})
test('dashboard 200 body-read abort requires unique exact preview response and actual unload',()=>{
 const url=base+'/api/v1/main/dashboards/charts/preview',doc=base+'/ui/main/dashboards?filters[timeRange][EQUALS]=PT24H'
 const r={...request,url,method:'POST',documentUrl:doc},response={...r,id:'response',kind:'http-response',status:200,observedAt:time(90)},a={...abort,url,method:'POST',documentUrl:doc},c=event('console','console-error',{requestId:undefined,documentUrl:doc,message:'TypeError: 200 Failed to fetch',stack:[{url:base+'/ui/assets/mf-shared-frozen.js',functionName:'logError',line:0}]})
 const events=[r,response,a,c,navigation];assert.equal(run(events).errors.length,0)
 for(const mutate of [e=>e.splice(1,1),e=>{e[1].status=403},e=>e.pop(),e=>{e[3].documentId='other'},e=>{e[3].stack[0].url=base+'/ui/assets/plugin.js'},e=>{e[3].observedAt=time(5000)},e=>{e[0].url=e[1].url=e[2].url=base+'/api/v1/main/flows'}]){const copy=structuredClone(events);mutate(copy);assert(run(copy).errors.length>0)}
})

test('native news CORS diagnostics require exact request document URL and vendor error',()=>{
 const url='https://api.kestra.io/v1/feeds?iid=test',doc=base+'/ui/main/extensions/rbac/application-groups/kestra'
 const events=[event('feed-request','request',{url,documentUrl:doc,method:'GET'}),event('feed-failed','request-failed',{url,documentUrl:doc,method:'GET',message:'net::ERR_FAILED'}),event('cors','console-error',{requestId:undefined,documentUrl:doc,source:'javascript',message:`Access to XMLHttpRequest at '${url}' from origin '${base}' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.`}),event('network','console-error',{url,documentUrl:doc,source:'network',message:'Failed to load resource: net::ERR_FAILED'}),event('axios','page-error',{documentUrl:doc,requestId:undefined,message:'AxiosError: Network Error\n    at h.onerror (vendor)',scriptUrl:base+'/ui/assets/vendor-hash.js',stack:[{url:base+'/ui/assets/vendor-hash.js',functionName:'h.onerror'}]})]
 assert.equal(run(events).errors.length,0)
 for(const mutate of [x=>x.splice(0,1),x=>x.splice(2,1),x=>{x[4].documentId='other'},x=>{x[4].stack[0].url=base+'/ui/assets/plugin.js'},x=>{x[4].observedAt=time(1000)}]){const rows=structuredClone(events);mutate(rows);assert(run(rows).errors.length>0)}
})

test('concurrent dashboard body abort logs require a complete same-unload cohort',()=>{
 const url=base+'/api/v1/main/dashboards/charts/preview',documentUrl=base+'/ui/main/dashboards'
 const events=[]
 for(let i=0;i<2;i++)events.push({...request,id:'r'+i,requestId:'chart'+i,url,method:'POST',documentUrl},{...request,id:'response'+i,kind:'http-response',requestId:'chart'+i,url,method:'POST',documentUrl,status:200,observedAt:time(90)},{...abort,id:'abort'+i,requestId:'chart'+i,url,method:'POST',documentUrl})
 for(let i=0;i<2;i++)events.push(event('console'+i,'console-error',{requestId:undefined,documentUrl,message:'TypeError: 200 Failed to fetch',stack:[{url:base+'/ui/assets/mf-shared-frozen.js',functionName:'logError',line:0}]}))
 events.push(navigation)
 assert.equal(run(events).errors.length,0)
 const scheduled=structuredClone(events);scheduled[6].observedAt=time(101);scheduled[7].observedAt=time(101);assert.equal(run(scheduled).errors.length,0)
 for(const mutate of [x=>x.pop(),x=>{x[4].status=403},x=>{x[5].documentId='other'},x=>{x[7].observedAt=time(120)},x=>{x[7].stack[0].url=base+'/ui/assets/business.js'},x=>x.splice(7,1),x=>{x[3].frameId='other'}]) {
  const changed=structuredClone(events);mutate(changed);assert(run(changed).errors.length>0)
 }
})

function flowProjectionUnload(){
 const url=base+'/api/v1/main/ui/flows/execution-capabilities',documentUrl=base+'/ui/main/flows'
 return [{...request,url,documentUrl,method:'POST'}, {...abort,url,documentUrl,method:'POST'}, {...navigation,url:base+'/oidc/login'}]
}
test('exact read-only Flow capability POST cancellation requires actual document replacement',()=>{
 const events=flowProjectionUnload();assert.equal(classify({events,base}).errors.length,0)
})
for(const[name,change]of[
 ['write POST',e=>e.forEach(x=>x.url=x.url.replace('/ui/flows/execution-capabilities','/flows'))],
 ['no replacement',e=>e.pop()],['same document',e=>e[2].documentId='old'],['other frame',e=>e[2].frameId='another'],
 ['not canceled',e=>e[1].cancelled=false],['other error',e=>e[1].message='net::ERR_FAILED'],
])test('Flow capability cancellation rejects '+name,()=>{const events=flowProjectionUnload();change(events);assert.equal(classify({events,base}).errors.length,1)})

function authConfigBodyUnload() {
  const source={url:base+'/api/v1/configs',documentUrl:base+'/ui/main/dashboards'}
  return [event('auth-request','request',{...source,frameId:'frame',observedAt:time(0)}),
    event('auth-response','http-response',{...source,status:200,observedAt:time(90)}),
    event('auth-abort','request-failed',{...source,message:'net::ERR_ABORTED',cancelled:true,observedAt:time(100)}),
    event('auth-console','console-error',{...source,url:source.documentUrl,requestId:undefined,message:'Error during authentication check: TypeError: Failed to fetch',stack:[{url:base+'/ui/assets/app-frozen.js',functionName:'checkAuth',line:115}],observedAt:time(100)}),
    event('auth-next','document-navigation',{documentId:'new',frameId:'frame',url:base+'/ui/main/ai',requestId:undefined,observedAt:time(110)})]
}
test('exact single 200 auth config body cancellation binds console to real document unload',()=>assert.equal(run(authConfigBodyUnload()).errors.length,0))
for(const [name,mutate] of [
  ['no navigation',x=>x.pop()],['no original request',x=>x.shift()],['no 200 response',x=>x.splice(1,1)],
  ['denied response',x=>x[1].status=403],['uncancelled transport',x=>x[2].cancelled=false],
  ['different frame',x=>x[4].frameId='other'],['same document',x=>x[4].documentId='old'],
  ['late console',x=>x[3].observedAt=time(500)],['foreign stack',x=>x[3].stack[0].url='https://foreign.invalid/app.js'],
  ['business endpoint',x=>{for(const i of [0,1,2])x[i].url=base+'/api/v1/main/flows/search'}],
  ['duplicate auth console',x=>x.splice(4,0,{...x[3],id:'auth-duplicate'})],
])test('auth body '+name+' remains unclassified',()=>{const events=authConfigBodyUnload();mutate(events);assert(run(events).errors.some(e=>e.id==='auth-console'))})

test('Flow page chart body abort uses the same exact200 response and navigation constraints',()=>{
 const url=base+'/api/v1/main/dashboards/charts/preview',documentUrl=base+'/ui/main/flows'
 const events=[{...request,url,documentUrl,method:'POST'},event('response','http-response',{url,documentUrl,method:'POST',status:200,observedAt:time(90)}),{...abort,url,documentUrl,method:'POST'},event('chart-console','console-error',{requestId:undefined,documentUrl,message:'TypeError: 200 Failed to fetch',stack:[{url:base+'/ui/assets/mf-shared-frozen.js',line:0,functionName:'logError'}]}),navigation]
 assert.equal(run(events).errors.length,0)
 for(const mutate of [e=>e.pop(),e=>e[1].status=403,e=>e[1].documentId='other',e=>e[2].cancelled=false,e=>{for(const i of [0,1,2])e[i].url=base+'/api/v1/main/flows'},e=>e[3].documentUrl=base+'/ui/main/extensions/rbac']){const copy=structuredClone(events);mutate(copy);assert(run(copy).errors.some(x=>x.id==='chart-console'))}
})

function epoch401({stale=false,inPage=false}={}) {
  const mutationUrl=base+'/api/v1/main/extensions/rbac/application-groups/kestra/applications/~Y2xpZW50'+(stale?'/credentials/rotate':'')
  const make=(id,kind,requestId,url,method,offset,extra={})=>event(id,kind,{requestId,url,method,observedAt:time(offset),frameId:'frame',...extra})
  const mutationRequest=make('epoch-write-request','request','epoch-write',mutationUrl,'POST',0)
  const mutationResponse=make('epoch-write-response',stale?'http-error':'http-response','epoch-write',mutationUrl,'POST',10,{status:stale?401:200})
  const capabilityRequest=make('epoch-cap-request','request','epoch-cap',base+'/api/v1/main/extensions/rbac/capabilities?applicationGroupId=kestra','GET',20)
  const capabilityResponse=make('epoch-cap-response','http-error','epoch-cap',capabilityRequest.url,'GET',30,{status:401})
  const replacement=make('epoch-nav','document-navigation',undefined,base+'/ui/main/dashboards','GET',40,{documentId:'replacement'})
  const logoutRequest=make('epoch-logout-request','request','epoch-logout',base+'/oidc/logout','GET',50,{documentId:'logout-doc'})
  const logoutResponse=make('epoch-logout-response','http-response','epoch-logout',logoutRequest.url,'GET',51,{documentId:'logout-doc',status:307})
  const credentialRequest=make('epoch-credential-request','request','epoch-credential',base+'/oidc/login','POST',60,{documentId:'login-doc'})
  const credentialResponse=make('epoch-credential-response','http-response','epoch-credential',credentialRequest.url,'POST',61,{documentId:'login-doc',status:303})
  const verifiedRequest=make('epoch-verified-request','request','epoch-verified',base+'/api/v1/main/extensions/rbac/capabilities','GET',70,{documentId:'fresh-doc'})
  const verifiedResponse=make('epoch-verified-response','http-response','epoch-verified',verifiedRequest.url,'GET',71,{documentId:'fresh-doc',status:200})
  const source={documentId:'old',timeOrigin:1,url:base+'/ui/main/extensions/rbac/application-groups/kestra',query:''}
  const replacementSource={documentId:'replacement',timeOrigin:2,url:replacement.url}
  const record={case:stale?'ui-secret-revoked-editor-rejected':'ui-application-register-remove',requestId:'epoch-write',source,path:mutationUrl.slice(base.length),method:'POST',status:stale?401:200,expectedStatuses:[stale?401:200],postWriteView:{reauthenticationRequired:stale||inPage,businessContentHidden:true,source:inPage?source:replacementSource},...(stale?{authorizationStage:'stale-epoch'}:{loadingSource:{source,unloaded:true,replacement:{source,requestEventId:mutationRequest.id,responseEventId:mutationResponse.id,navigationEventId:replacement.id,replacement:replacementSource}}})}
  const events=[mutationRequest,mutationResponse,...(stale?[]:[capabilityRequest,capabilityResponse]),...(inPage?[]:[replacement]),logoutRequest,logoutResponse,credentialRequest,credentialResponse,verifiedRequest,verifiedResponse]
  const identityWindows=[{id:'epoch-old',kind:'authenticated-session',subjectHash:'a'.repeat(64),startedAt:time(-10),finishedAt:time(50),documentIds:['old']},{id:'epoch-fresh',kind:'production-login',subjectHash:'a'.repeat(64),startedAt:time(50),finishedAt:time(90),authenticatedAt:time(61),logoutEventId:logoutResponse.id,documentIds:['logout-doc','login-doc','fresh-doc']}]
  const requests=[record,{requestId:'epoch-verified',source:{documentId:'fresh-doc'},path:verifiedRequest.url.slice(base.length),method:'GET',status:200,expectedStatuses:[200]}]
  return {events,requests,identityWindows}
}
test('capabilities401 after named successful mutation requires exact replacement and credential recovery',()=>{
  const result=classify({base,...epoch401()});assert.deepEqual(result.errors,[])
  assert.equal(result.classifications.find(row=>row.id==='epoch-cap-response').reason,'post-mutation-capability401-with-verified-recovery')
})
test('same-document visible reauthentication can prove capabilities401 without invented replacement',()=>assert.deepEqual(classify({base,...epoch401({inPage:true})}).errors,[]))
test('old-epoch rotation401 is separate from a fresh403 and requires actual credential recovery',()=>{
  const result=classify({base,...epoch401({stale:true})});assert.deepEqual(result.errors,[])
  assert.equal(result.classifications[0].reason,'stale-editor401-with-verified-recovery')
})
for(const [name,change] of [
  ['unknown operation',value=>{value.requests[0].case='unknown'}],
  ['wrong source document',value=>{value.requests[0].source.documentId='another'}],
  ['old mutation response',value=>{value.events.find(row=>row.id==='epoch-write-response').observedAt=time(-5000)}],
  ['failed original mutation',value=>{value.events.find(row=>row.id==='epoch-write-response').status=403}],
  ['missing original request',value=>{value.events=value.events.filter(row=>row.id!=='epoch-write-request')}],
  ['ambiguous original request',value=>{value.events.unshift({...value.events[0],id:'duplicate-original'})}],
  ['missing capability request',value=>{value.events=value.events.filter(row=>row.id!=='epoch-cap-request')}],
  ['foreign capability origin',value=>{for(const row of value.events.filter(row=>row.requestId==='epoch-cap'))row.url='https://foreign.invalid/api/v1/main/extensions/rbac/capabilities'}],
  ['other capability path',value=>{for(const row of value.events.filter(row=>row.requestId==='epoch-cap'))row.url=base+'/api/v1/main/extensions/rbac/capabilities-extra'}],
  ['unknown capability query',value=>{for(const row of value.events.filter(row=>row.requestId==='epoch-cap'))row.url+='&unknown=1'}],
  ['no replacement',value=>delete value.requests[0].loadingSource.replacement],
  ['replacement not unloaded',value=>{value.requests[0].loadingSource.unloaded=false}],
  ['no real navigation',value=>{value.events=value.events.filter(row=>row.id!=='epoch-nav')}],
  ['wrong replacement frame',value=>{value.events.find(row=>row.id==='epoch-nav').frameId='other'}],
  ['wrong replacement document',value=>{value.requests[0].loadingSource.replacement.replacement.documentId='other'}],
  ['wrong replacement source binding',value=>{value.requests[0].loadingSource.replacement.source.timeOrigin=99}],
  ['wrong original request proof',value=>{value.requests[0].loadingSource.replacement.requestEventId='other'}],
  ['wrong postwrite reader',value=>{value.requests[0].postWriteView.source={documentId:'unrelated',timeOrigin:2,url:base+'/ui/main/dashboards'}}],
  ['same generation',value=>{value.requests[0].loadingSource.replacement.replacement.timeOrigin=1}],
  ['dashboard alone',value=>{value.identityWindows.pop()}],
  ['wrong recovered subject',value=>{value.identityWindows[1].subjectHash='b'.repeat(64)}],
  ['missing credential POST',value=>{value.events=value.events.filter(row=>row.id!=='epoch-credential-request')}],
  ['missing credential303',value=>{value.events=value.events.filter(row=>row.id!=='epoch-credential-response')}],
  ['fake credential time',value=>{value.identityWindows[1].authenticatedAt=time(62)}],
  ['missing actual logout',value=>{value.events=value.events.filter(row=>row.id!=='epoch-logout-response')}],
  ['logout before denial',value=>{value.events.find(row=>row.id==='epoch-logout-response').observedAt=time(1)}],
  ['no verified capability200',value=>{value.events=value.events.filter(row=>row.id!=='epoch-verified-response')}],
  ['recovery request wrong document',value=>{value.requests[1].source.documentId='foreign-doc'}],
  ['retained sensitive content',value=>{value.requests[0].postWriteView.businessContentHidden=false}],
])test('capabilities401 rejects '+name,()=>{
  const value=epoch401();change(value);assert(classify({base,...value}).errors.some(row=>row.id==='epoch-cap-response'))
})
for(const [name,change] of [
  ['unmarked epoch',value=>delete value.requests[0].authorizationStage],['unexpected401',value=>{value.requests[0].expectedStatuses=[403]}],
  ['wrong operation',value=>{value.requests[0].case='ui-application-register-remove'}],['missing recovery',value=>{value.identityWindows.pop()}],
  ['missing hidden content',value=>{value.requests[0].postWriteView.businessContentHidden=false}],
])test('stale rotation401 rejects '+name,()=>{const value=epoch401({stale:true});change(value);assert(classify({base,...value}).errors.some(row=>row.id==='epoch-write-response'))})
test('network console401 is classified only when its exact source response is proven',()=>{
  const value=epoch401(),response=value.events.find(row=>row.id==='epoch-cap-response')
  value.events.push({...response,id:'epoch-console',kind:'console-error',source:'network',message:'Failed to load resource: the server responded with a status of 401 (Unauthorized)'})
  assert.deepEqual(classify({base,...value}).errors,[])
  value.events.at(-1).documentId='other';assert(classify({base,...value}).errors.some(row=>row.id==='epoch-console'))
})

function epochRouted401(){const value=epoch401(),nav=value.events.find(row=>row.id==='epoch-nav');nav.url=base+'/ui/';const route={...nav,id:'epoch-spa-route',kind:'document-route',url:base+'/ui/main/dashboards'};value.events.splice(value.events.indexOf(nav)+1,0,route);value.requests[0].loadingSource.replacement.routeEventIds=[route.id];return value}
test('named mutation401 binds committed UI entry and exact subsequent SPA route before real recovery',()=>assert.deepEqual(classify({base,...epochRouted401()}).errors,[]))
for(const [name,change] of [
 ['no route evidence',v=>delete v.requests[0].loadingSource.replacement.routeEventIds],
 ['wrong route document',v=>{v.events.find(e=>e.id==='epoch-spa-route').documentId='other'}],
 ['wrong route frame',v=>{v.events.find(e=>e.id==='epoch-spa-route').frameId='other'}],
 ['wrong final query',v=>{v.events.find(e=>e.id==='epoch-spa-route').url+='?unexpected=1'}],
 ['route before commit',v=>{const i=v.events.findIndex(e=>e.id==='epoch-spa-route');const [route]=v.events.splice(i,1);v.events.splice(2,0,route)}],
 ['missing route event',v=>{v.events=v.events.filter(e=>e.id!=='epoch-spa-route')}],
 ['missing actual logout',v=>{v.events=v.events.filter(e=>e.id!=='epoch-logout-response')}],
 ['missing actual credential POST',v=>{v.events=v.events.filter(e=>e.id!=='epoch-credential-request')}],
 ['wrong recovered subject',v=>{v.identityWindows[1].subjectHash='b'.repeat(64)}],
 ['missing verified200',v=>{v.events=v.events.filter(e=>e.id!=='epoch-verified-response')}],
])test('committed SPA recovery rejects '+name,()=>{const value=epochRouted401();change(value);assert(classify({base,...value}).errors.some(e=>e.id==='epoch-cap-response'))})

function explicitLoggedOutProbe(){
 const value=epoch401();const capRequest=value.events.find(e=>e.id==='epoch-cap-request'),cap=value.events.find(e=>e.id==='epoch-cap-response')
 const logout=value.events.filter(e=>e.id.startsWith('epoch-logout'));for(const e of logout)e.documentId='logout-doc'
 capRequest.documentId=cap.documentId='anonymous-login';capRequest.url=cap.url=base+'/api/v1/main/extensions/rbac/capabilities';capRequest.documentUrl=cap.documentUrl=base+'/oidc/login?from=[redacted]';capRequest.acceptanceRequestId='root-ui-'+'a'.repeat(24);capRequest.initiatorStack=[{functionName:'eval',url:'',line:0,column:458}]
 const commit={...navigation,id:'anonymous-login-navigation',documentId:'anonymous-login',url:base+'/oidc/login?from=[redacted]',observedAt:time(55)}
 capRequest.observedAt=time(56);cap.observedAt=time(57)
 value.events=[...logout,commit,capRequest,cap,...value.events.filter(e=>e.id.startsWith('epoch-credential')||e.id.startsWith('epoch-verified'))]
 value.requests=[{case:'ui-read-write-separation',path:'/api/v1/main/extensions/rbac/capabilities',method:'GET',status:401,requestId:cap.requestId,source:{documentId:'anonymous-login',path:'/oidc/login',url:base+'/oidc/login',query:'?from=[redacted]'},expectedStatuses:[401]}]
 value.identityWindows[0].documentIds=['anonymous-login'];value.identityWindows[0].finishedAt=time(58);value.identityWindows[1].startedAt=time(58)
 return value
}
test('explicit readonly logout probe401 binds named case actual logout login document and later credential submission',()=>assert.deepEqual(classify({base,...explicitLoggedOutProbe()}).errors,[]))
for(const [name,change]of[
 ['wrong case',v=>{v.requests[0].case='other'}],['wrong path',v=>{v.requests[0].path+='/extra'}],
 ['query endpoint',v=>{for(const e of v.events.filter(e=>e.requestId==='epoch-cap'))e.url+='?applicationGroupId=kestra';v.requests[0].path+='?applicationGroupId=kestra'}],
 ['wrong document',v=>{v.requests[0].source.documentId='other'}],['no logout',v=>{v.events=v.events.filter(e=>e.id!=='epoch-logout-response')}],
 ['no commit',v=>{v.events=v.events.filter(e=>e.id!=='anonymous-login-navigation')}],['wrong frame',v=>{v.events.find(e=>e.id==='anonymous-login-navigation').frameId='other'}],
 ['no marker',v=>delete v.events.find(e=>e.id==='epoch-cap-request').acceptanceRequestId],['not eval',v=>{v.events.find(e=>e.id==='epoch-cap-request').initiatorStack=[]}],
 ['missing POST303',v=>{v.events=v.events.filter(e=>e.id!=='epoch-credential-response')}],['no real login window',v=>{v.identityWindows.pop()}],
 ['no old window',v=>{v.identityWindows.shift()}],['expected403',v=>{v.requests[0].expectedStatuses=[403]}],
])test('explicit logout probe rejects '+name,()=>{const v=explicitLoggedOutProbe();change(v);assert(classify({base,...v}).errors.some(e=>e.id==='epoch-cap-response'))})
test('explicit logout network console requires exact proven401 document and request',()=>{
 const v=explicitLoggedOutProbe(),response=v.events.find(e=>e.id==='epoch-cap-response');v.events.push({...response,id:'anonymous-console',kind:'console-error',source:'network',message:'Failed to load resource: the server responded with a status of 401 (Unauthorized)'})
 assert.deepEqual(classify({base,...v}).errors,[]);v.events.at(-1).documentId='other';assert(classify({base,...v}).errors.some(e=>e.id==='anonymous-console'))
})

function nativeMenuDenial() {
  const documentUrl=base+'/ui/main/flows/edit/company.sub/one/overview'
  const source={documentUrl,url:base+'/api/v1/main/extensions/rbac/capabilities'}
  return [
    event('native-navigation','document-navigation',{url:documentUrl,frameId:'frame',requestId:undefined,observedAt:time(0)}),
    event('native-request','request',{...source,frameId:'frame',resourceType:'Fetch',observedAt:time(10),
      initiatorStack:[{url:base+'/ui/assets/app-hash.js',functionName:'visibility',line:1,column:10}]}),
    event('native-denial','http-error',{...source,status:403,observedAt:time(20)}),
    event('native-console','console-error',{...source,status:403,source:'network',observedAt:time(20),
      message:'Failed to load resource: the server responded with a status of 403 (Forbidden)'})
  ]
}
test('native menu capability refusal is attributed to its host request and document',()=>{
  const result=run(nativeMenuDenial())
  assert.equal(result.errors.length,0)
  assert.equal(result.classifications[0].reason,'native-menu-management-capability-denial')
  assert.equal(result.classifications[0].evidence.requestEventId,'native-request')
})
for(const [name,mutate] of [
  ['missing document',rows=>rows.shift()],
  ['missing request',rows=>rows.splice(1,1)],
  ['another frame',rows=>{rows[0].frameId='other'}],
  ['another document',rows=>{rows[2].documentId='other'}],
  ['extension management page',rows=>{for(const row of rows)row.documentUrl=base+'/ui/main/extensions/rbac'}],
  ['business endpoint',rows=>{for(const row of rows.slice(1))row.url=base+'/api/v1/main/executions/search'}],
  ['explicit test request',rows=>{rows[1].initiatorStack=[{functionName:'eval',url:base+'/ui/main/flows',line:1,column:10}]}],
  ['extension script',rows=>{rows[1].initiatorStack[0].url=base+'/ui-extensions/main/rbac/page.js'}],
  ['server failure',rows=>{rows[2].status=500}],
  ['duplicate original',rows=>{rows.splice(2,0,{...rows[1],id:'duplicate'})}],
])test('native menu classification rejects '+name,()=>{
  const rows=nativeMenuDenial();mutate(rows)
  assert(run(rows).errors.some(row=>row.id==='native-denial'))
})

function nativeMenuTimeout() {
 const rows=nativeMenuDenial()
 Object.assign(rows[2],{fromServiceWorker:true,contentLength:'24'})
 rows.push(event('body-abort','request-failed',{url:rows[1].url,documentUrl:rows[1].documentUrl,
  observedAt:time(10010),message:'net::ERR_ABORTED',cancelled:true,resourceType:'Fetch'}))
 return rows
}
test('native refused menu body cancellation requires the prior source-bound response',()=>{
 assert.equal(run(nativeMenuTimeout()).errors.length,0)
 const delayed=nativeMenuTimeout();delayed.at(-1).observedAt=time(12000)
 assert.equal(run(delayed).errors.length,0)
})
for(const [name,mutate] of [
 ['missing refusal',rows=>rows.splice(2,1)],['other request',rows=>{rows.at(-1).requestId='other'}],
 ['abort before refusal',rows=>{rows.at(-1).observedAt=time(15)}],
 ['transport failure',rows=>{rows.at(-1).message='net::ERR_FAILED'}],['not cancelled',rows=>{rows.at(-1).cancelled=false}],
 ['direct response',rows=>{rows[2].fromServiceWorker=false}],['different response',rows=>{rows[2].contentLength='100'}],
])test('menu body timeout rejects '+name,()=>{const rows=nativeMenuTimeout();mutate(rows);assert(run(rows).errors.some(row=>row.id==='body-abort'))})

test('extension auth double log accepts a first-load cancellation with no prior response',()=>{
  const frame='frame-90EA545DC',doc='document:'+frame+':9141AAAA'
  const app=(id,line,column,functionName,stack)=>event(id,'console-error',{documentId:doc,documentUrl:base+'/ui/main/extensions/rbac/application-groups/kestra/applications/~cHVibGlj',url:base+'/ui/main/extensions/rbac/application-groups/kestra/applications/~cHVibGlj',message:'Error during authentication check: TypeError: Failed to fetch',requestId:undefined,stack,observedAt:time(100)})
  const single=app('log-single',0,0,'db',[{url:base+'/ui/assets/app-BDx27eM7.js',line:118,column:184923,functionName:'db'}])
  const double=app('log-double',0,0,'sb',[{url:base+'/ui/assets/app-BDx27eM7.js',line:118,column:183034,functionName:'sb'},{url:base+'/ui/assets/app-BDx27eM7.js',line:118,column:184969,functionName:'db'}])
  const failed=event('failed','request-failed',{documentId:doc,documentUrl:base+'/ui/main/extensions/rbac/application-groups/kestra/applications/~cHVibGlj',url:base+'/api/v1/configs/login',method:'GET',message:'net::ERR_ABORTED',cancelled:true,requestId:'auth1',observedAt:time(100)})
  const original=event('req','request',{documentId:doc,url:base+'/api/v1/configs/login',method:'GET',requestId:'auth1',frameId:frame,observedAt:time(0)})
  const leave=event('leave','document-navigation',{documentId:'document:'+frame+':7C55BBBB',frameId:frame,url:base+'/ui/main/dashboards',requestId:undefined,observedAt:time(102)})
  const result=run([original,failed,leave,single,double])
  assert.equal(result.errors.length,0)
  for(const id of ['log-single','log-double'])assert(result.classifications.some(x=>x.id===id&&x.reason==='host-auth-login-double-log-on-proven-document-unload'))
  for(const mutate of [
    rows=>{rows[1].message='net::ERR_CONNECTION_REFUSED'}, // real network failure is not an unload cancellation
    rows=>{rows.splice(0,1)}, // no request: the abort is no longer a first-load cancellation
    rows=>{rows.splice(3,0,{...structuredClone(original),requestId:'auth2'})}, // unrelated request does not matter; abort still proven
    rows=>{rows[1].observedAt=time(500)}, // cancellation far from the log
  ]) {
    const rows=[structuredClone(original),structuredClone(failed),structuredClone(leave),structuredClone(single),structuredClone(double)];mutate(rows)
    assert(run(rows).errors.some(row=>row.id==='log-single'||row.id==='log-double'),'Only the exact first-load unload cancellation classifies the double log')
  }
})
test('extension page catch log requires a proven unload cancellation and host assets',()=>{
  const frame='frame-90EA545D',doc='document:'+frame+':51E1CCCC'
  const log=event('ext','console-error',{documentId:doc,documentUrl:base+'/ui/main/extensions/rbac/application-groups/kestra/applications/~a2VzdHJhLXVp',url:base+'/ui/main/extensions/rbac/application-groups/kestra/applications/~a2VzdHJhLXVp',message:'[UiExtension] TypeError: Failed to fetch',requestId:undefined,stack:[{url:base+'/ui/assets/ExtensionPage-CuatKbh7.js',line:0,column:2223,functionName:'K'}],observedAt:time(100)})
  const failed=event('ext-failed','request-failed',{documentId:doc,url:base+'/api/v1/configs',method:'GET',message:'net::ERR_ABORTED',cancelled:true,requestId:'cfg1',frameId:frame,observedAt:time(100)})
  const original=event('ext-req','request',{documentId:doc,url:base+'/api/v1/configs',method:'GET',requestId:'cfg1',frameId:frame,observedAt:time(50)})
  const leave=event('ext-leave','document-navigation',{documentId:'document:'+frame+':5126DDDD',frameId:frame,url:base+'/ui/main/dashboards',requestId:undefined,observedAt:time(116)})
  const result=run([original,failed,leave,log])
  assert.equal(result.errors.length,0)
  assert.equal(result.classifications.find(item=>item.id==='ext')?.reason,'extension-page-fetch-cancelled-on-proven-document-unload')
  for(const mutate of [
    rows=>rows.splice(1,1), // no unload navigation
    rows=>rows.splice(0,1), // no proven cancellation nearby
    rows=>{rows[2].stack[0].url='https://foreign.example/ExtensionPage.js'}, // non-host stack
    rows=>{rows[2].requestId='r1'}, // associated request goes through other rules
    rows=>{rows[2].message='TypeError: Failed to fetch'}, // different first line
    rows=>{rows[1].observedAt=time(700)}, // cancellation far away
  ]) {
    const rows=[structuredClone(failed),structuredClone(leave),structuredClone(log)];mutate(rows)
    assert(run(rows).errors.some(row=>row.id==='ext'),'Extension catch log needs the exact proven unload race')
  }
})

test('concurrent config reads cancelled together on dashboard unload classify a merged auth log',()=>{
  const frame='frame-4E11D114',doc='document:'+frame+':0504AAAA'
  const log=event('log','console-error',{documentId:doc,documentUrl:base+'/ui/main/dashboards',url:base+'/ui/main/dashboards',message:'Error during authentication check: TypeError: Failed to fetch',requestId:undefined,stack:[{url:base+'/ui/assets/app-BDx27eM7.js',line:118,column:183034,functionName:'sb'},{url:base+'/ui/assets/app-BDx27eM7.js',line:118,column:184969,functionName:'db'}],observedAt:time(200)})
  const reads=['cfgA','cfgB'].map((id,i)=>{
    const request=event('req-'+id,'request',{documentId:doc,url:base+'/api/v1/configs',method:'GET',requestId:id,frameId:frame,observedAt:time(100+i*5)})
    const response=event('res-'+id,'http-response',{documentId:doc,url:base+'/api/v1/configs',method:'GET',requestId:id,status:200,observedAt:time(180+i*2)})
    const failed=event('abort-'+id,'request-failed',{documentId:doc,url:base+'/api/v1/configs',method:'GET',requestId:id,frameId:frame,message:'net::ERR_ABORTED',cancelled:true,observedAt:time(199)})
    return [request,response,failed]
  }).flat()
  const leave=event('leave','document-navigation',{documentId:'document:'+frame+':79AEBBBB',frameId:frame,url:base+'/ui/main/dashboards',requestId:undefined,observedAt:time(233)})
  const result=run([...reads,leave,log])
  assert.equal(result.errors.length,0)
  assert.equal(result.classifications.find(item=>item.id==='log')?.reason,'host-auth-config-concurrent-bodies-cancelled-on-proven-document-unload')
  for(const mutate of [
    rows=>{rows[rows.length-1].stack[0].url='https://foreign.example/app.js'},
    rows=>{rows[2].observedAt=time(700);rows[5].observedAt=time(705)}, // both cancellations far from the log
    rows=>{rows[1].status=503;rows[4].status=503}, // neither read carries a prior 200
    rows=>{rows[rows.length-1].requestId='log1'}, // associated request must use other rules
    rows=>{rows[rows.length-1].documentUrl=base+'/ui/main/flows'}, // unrelated page
  ]) {
    const rows=[...structuredClone(reads),structuredClone(leave),structuredClone(log)];mutate(rows)
    assert(run(rows).errors.some(row=>row.id==='log'),'Concurrent cancellation still needs every read proven')
  }
})
