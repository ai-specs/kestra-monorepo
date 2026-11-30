import assert from 'node:assert/strict'
import {readFileSync,lstatSync,realpathSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {p1SourceEvidence} from './amis-apps-p1-report-validator.mjs'
const hash=b=>createHash('sha256').update(b).digest('hex')
export const p2TransportIds=Object.freeze(['P2-T01-home-detail-native-navigation','P2-T02-navigation-escape-rejected','P2-T03-alpha-beta-result-isolation','P2-T04-parallel-services-two-apis','P2-T05-same-api-double-activation','P2-T06-same-api-different-input-busy','P2-T07-cancel-alpha-keeps-beta','P2-T08-paused-per-api-keyboard-cancel','P2-T09-refresh-resumes-two-confirmed-ids','P2-T10-unknown-alpha-keeps-beta-recoverable','P2-T11-pending-auth-relogin','P2-T12-recovery-record-isolation','P2-T13-cross-api-response-binding-rejected','P2-T14-stale-schema-post-conflict','P2-T15-delayed-output-bounded-timeout','P2-T16-dual-api-theme-locale-focus'])
export const p2ProductionIds=Object.freeze(['P2-P01-alpha-typed-persisted-output','P2-P02-beta-distinct-persisted-output','P2-P03-apiid-forgery-zero-execution','P2-P04-cross-api-poll-denied','P2-P05-cross-flow-poll-denied','P2-P06-missing-output-declaration','P2-P07-declared-invalid-output','P2-P08-running-delayed-real-result','P2-P09-revision-change-poll-conflict','P2-P10-stale-page-post','P2-P11-schema-only-replacement','P2-P12-two-api-concurrent','P2-P13-two-api-refresh-recovery','P2-P14-pause-one-api-other-completes','P2-P15-unknown-post-one-response-drop','P2-P16-relogin-recovery-authorization','P2-P17-declaration-update-disable-delete','P2-P18-restart-declaration-and-recovery'])
const counts=[{alpha:1},{beta:1},{alpha:0},{alpha:1,beta:0},{alpha:1},{alpha:0},{alpha:1},{alpha:1},{alpha:1},{alpha:1},{alpha:1},{alpha:1,beta:1},{alpha:1,beta:1},{alpha:1,beta:1},{alpha:1,beta:1},{alpha:1},{alpha:0,beta:1},{alpha:1,beta:1}]
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)
const same=(first,second)=>first.requestId===second.requestId&&first.documentId===second.documentId
const basePath=['','company.p2','multi-app'].join('/')
const apiPath=api=>basePath+'/apis/'+api
function one(values,message){assert.equal(values.length,1,message);return values[0]}
function responseFor(e,request){return one(e.diagnostics.responses.filter(r=>same(r,request)&&r.method===request.method&&r.path===request.path),'Exactly one matching response required')}
function fixedResponse(e,request){if(request.source==='native-or-business-read'){assert.equal(request.method,'GET');assert(request.reference&&request.bodySha256);assert.equal(request.httpStatus,request.status);return request}return responseFor(e,request)}
function originalAlpha(e){return one(e.flows.flatMap(f=>f.apis).filter(a=>a.apiId==='alpha').flatMap(a=>a.executionIds),'Original alpha execution required')}
function cancelledReplacement(e,request){return [p2ProductionIds[12],p2ProductionIds[17]].includes(e.caseId)&&request.method==='GET'&&request.documentId===e.documentReplacement?.before?.documentId&&e.diagnostics.errors.some(error=>error.source==='requestfailed'&&error.failure==='net::ERR_ABORTED'&&same(error,request))}
// c is the separately downloaded, provenance/hash-checked collector, never e.collectorEvents.
export function validateP16Recovery(e,c){
 assert.equal(e.caseId,p2ProductionIds[15]);assert(Array.isArray(c?.events),'External P16 collector required')
 const actual=value=>{assert(value?.id);assert.deepEqual(one(c.events.filter(x=>x.id===value.id),'P16 external receipt absent'),value);return value}
 const before=actual(e.pendingBeforeLogout),after=actual(e.cancelledBeforeLogout),cancel=actual(e.reloginCancelAction),stored=actual(e.recoveryBeforeLogout),login=actual(e.recoveryAfterLogin),resume=actual(e.reloginResumeAction),done=actual(e.reloginRecovered)
 const id=originalAlpha(e);assert.equal(e.sessionLoss?.executionId,id);assert.match(id,/^[A-Za-z0-9_-]+$/)
 const target=apiPath('alpha')+'/executions/'+id,expected={version:2,phase:'pending',apiUrl:apiPath('alpha'),executionId:id,executionUrl:target}
 for(const value of [stored,login]){assert.equal(value.kind,'recovery-observation');assert.deepEqual(value.recovery,expected)}
 for(const value of [before,after,done]){assert.equal(value.kind,'dom-observation');assert(Number.isFinite(value.timeOrigin))}
 for(const value of [cancel,resume]){assert.equal(value.kind,'user-action');assert.equal(value.apiId,'alpha');assert.equal(value.executionId,id)}
 assert.equal(cancel.action,'cancel-alpha-request');assert.equal(cancel.button,'Cancel request');assert.equal(cancel.before,before.id);assert.equal(cancel.after,after.id);assert.equal(resume.action,'resume-alpha-query')
 assert(before.documentId&&[cancel,after,stored].every(x=>x.documentId===before.documentId));assert(login.documentId&&[resume,done].every(x=>x.documentId===login.documentId));assert.notEqual(before.documentId,login.documentId)
 assert.equal(before.timeOrigin,after.timeOrigin);assert(done.timeOrigin>before.timeOrigin)
 assert([before,cancel,after,stored,login,resume,done].every(x=>Number.isFinite(x.at)))
 assert(before.at<=cancel.at&&cancel.at<=after.at&&after.at<=stored.at&&stored.at<=e.logout.at&&e.logout.at<=login.at&&login.at<=resume.at&&resume.at<=done.at)
 assert(after.at-cancel.at<=30000&&done.at-resume.at<=30000)
 const region=value=>one(value.apis.filter(a=>a.apiId==='alpha'),'P16 alpha DOM absent')
 assert(region(before).text.includes(id));assert(region(before).buttons.some(b=>b.text==='Cancel request'&&!b.disabled))
 assert(region(after).text.includes(id));assert(region(after).buttons.some(b=>b.text==='Resume result query'&&!b.disabled));assert(!region(after).buttons.some(b=>b.text==='Cancel request'))
 const post=one(e.diagnostics.requests.filter(r=>r.method==='POST'),'P16 exactly one POST required');assert.equal(post.path,apiPath('alpha'));assert.equal(post.documentId,before.documentId);assert.equal(post.inputs.action,'slow')
 const confirmation=responseFor(e,post);assert.equal(confirmation.httpStatus,202);assert.equal(confirmation.executionId,id);assert.equal(confirmation.resultReady,false);assert(confirmation.at<=before.at)
 assert(!e.diagnostics.responses.some(r=>r.method==='GET'&&r.path===target&&r.resultReady===true&&r.at<=cancel.at),'P16 result consumed before cancellation')
 const denied=one(e.diagnostics.requests.filter(r=>r.method==='GET'&&r.path===target&&r.source==='browser-cookie-request-client'&&r.at>=e.logout.at&&r.at<=login.at),'P16 logged-out original ID query absent')
 assert.equal(responseFor(e,denied).httpStatus,401);assert(responseFor(e,denied).at<=login.at)
 const gets=e.diagnostics.requests.filter(r=>r.documentId===resume.documentId&&r.at>=resume.at&&r.at<=done.at);assert(gets.length)
 assert(gets.every(r=>r.method==='GET'&&r.path===target&&r.source!=='browser-cookie-request-client'))
 const success=one(e.diagnostics.responses.filter(r=>gets.some(q=>same(q,r))&&r.method==='GET'&&r.path===target&&r.httpStatus===200&&r.executionId===id&&r.resultReady===true&&r.at<=done.at),'P16 original ID successful browser recovery absent')
 const execution=one(e.flows.flatMap(f=>f.apis.flatMap(a=>a.executions)).filter(x=>x.id===id),'P16 original persisted execution absent');assert.equal(execution.inputs.action,'slow')
 for(const field of ['selectedOutput','persistedOutput','outputApi'])assert.deepEqual(success.data,execution[field])
 assert(region(done).text.includes(success.data.marker))
 return {id,target,before,after,cancel,stored,login,resume,done,post}
}
export function validateP16Cancellation(e,error,c){
 const p=validateP16Recovery(e,c);assert.equal(error.source,'requestfailed');assert.equal(error.failure,'net::ERR_ABORTED');assert.equal(error.method,'GET');assert.equal(error.path,p.target)
 const request=one(e.diagnostics.requests.filter(r=>same(r,error)),'P16 cancelled request absent');assert.equal(request.method,'GET');assert.equal(request.path,p.target);assert.equal(request.documentId,p.cancel.documentId);assert.notEqual(request.source,'browser-cookie-request-client')
 const raw=one(c.events.filter(r=>r.kind==='request'&&same(r,request)),'P16 raw cancelled request absent');assert.equal(raw.method,'GET');assert.equal(new URL(raw.url).pathname,p.target);assert.equal(raw.at,request.at)
 const failed=one(c.events.filter(r=>r.kind==='failed'&&same(r,request)),'P16 real cancellation absent');assert.equal(failed.errorText,'net::ERR_ABORTED');assert.equal(failed.cancelled,true)
 const terminal=one(c.events.filter(r=>r.kind==='playwright-terminal'&&same(r,request)),'P16 failed Playwright terminal absent');assert.equal(terminal.terminal,'failed');assert.equal(terminal.errorText,'net::ERR_ABORTED')
 const modern=Object.hasOwn(p.cancel,'startedAt')||Object.hasOwn(p.cancel,'completedAt');
 const start=modern?p.cancel.startedAt:p.cancel.at,end=modern?p.cancel.completedAt:p.cancel.at;
 assert(Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>=0&&p.before.at<=start&&start<=end&&end<=p.after.at&&end-start<=30000);
 assert(request.at<=end&&start-request.at<=30000);assert(error.at>=start&&error.at<=p.after.at);assert(failed.at>=start&&failed.at<=p.after.at);assert(terminal.at>=failed.at&&terminal.at<=p.after.at)
 if(modern){assert.equal(p.cancel.at,start);assert(request.frameId&&request.loaderId);assert.equal(raw.frameId,request.frameId);assert.equal(raw.loaderId,request.loaderId);assert(Number.isFinite(request.cdpTimestamp)&&request.cdpTimestamp>=0&&Number.isFinite(request.cdpWallTime)&&request.cdpWallTime>=0&&Number.isFinite(raw.cdpTimestamp)&&Number.isFinite(raw.cdpWallTime)&&Number.isFinite(failed.cdpTimestamp));assert.equal(raw.cdpTimestamp,request.cdpTimestamp);assert.equal(raw.cdpWallTime,request.cdpWallTime);assert(failed.cdpTimestamp>=raw.cdpTimestamp)}
 assert(!c.events.some(r=>r.kind==='response'&&same(r,request)),'P16 cancelled request already received response');assert(!e.diagnostics.responses.some(r=>same(r,request)))
 return {reason:'exact-P16-user-cancel-original-alpha-poll',requestId:request.requestId,executionId:p.id,status:'aborted',failure:'net::ERR_ABORTED'}
}
function p16Cancelled(e,request){return e.caseId===p2ProductionIds[15]&&request.method==='GET'&&e.diagnostics.errors.some(error=>error.source==='requestfailed'&&error.failure==='net::ERR_ABORTED'&&same(error,request))}
export function validateP14PauseCancellation(e,error,c){
 assert.equal(e.caseId,p2ProductionIds[13],'P14 cancellation only');assert.equal(error.source,'requestfailed');assert.equal(error.failure,'net::ERR_ABORTED')
 const request=one(e.diagnostics.requests.filter(r=>same(r,error)),'P14 cancelled source request absent');assert.equal(request.method,'GET')
 const executionId=request.path.split('/').at(-1),alpha=one(e.flows.flatMap(f=>f.apis).filter(a=>a.apiId==='alpha'),'P14 alpha absent')
 assert.deepEqual(alpha.executionIds,[executionId]);assert.equal(request.path,apiPath('alpha')+'/executions/'+executionId)
 const paused=e.pauseObserved;assert.equal(paused?.id,executionId);assert.equal(paused.state,'PAUSED');assert(paused.receipt?.id);assert.deepEqual(paused.receipt.executionId,executionId);assert.equal(paused.receipt.state,'PAUSED');assert(paused.receipt.histories?.some(h=>h.state==='PAUSED'))
 const isolation=e.pauseIsolation,cancel=isolation?.cancelAction
 assert(isolation?.beforeCancel?.id&&isolation.afterCancel?.id&&isolation.betaComplete?.id&&isolation.resume?.id&&cancel?.id)
 assert.equal(cancel.kind,'user-action');assert.equal(cancel.action,'cancel-alpha-request');assert.equal(cancel.apiId,'alpha');assert.equal(cancel.documentId,request.documentId);assert.equal(cancel.executionId,executionId);assert.equal(cancel.button,'Cancel request')
 assert.equal(cancel.before,isolation.beforeCancel.id);assert.equal(cancel.after,isolation.afterCancel.id,'Duplicate or unbound after observation')
 for(const receipt of [paused.receipt,isolation.beforeCancel,cancel,isolation.afterCancel,isolation.betaComplete,isolation.resume])assert.deepEqual(one(c.events.filter(r=>r.id===receipt.id),'P14 immutable receipt absent'),receipt)
 const documents=[isolation.beforeCancel,isolation.afterCancel,isolation.betaComplete,isolation.resume]
 for(const document of documents){assert.equal(document.documentId,request.documentId);assert.equal(document.timeOrigin,isolation.beforeCancel.timeOrigin)}
 assert(isolation.beforeCancel.at<cancel.at&&cancel.at<isolation.afterCancel.at&&isolation.afterCancel.at<=isolation.betaComplete.at&&isolation.betaComplete.at<=isolation.resume.at)
 const state=(document,api)=>one(document.apis.filter(a=>a.apiId===api),'P14 API DOM absent')
 assert(state(isolation.beforeCancel,'alpha').buttons.some(b=>b.text==='Cancel request'&&!b.disabled));assert(state(isolation.beforeCancel,'beta').buttons.some(b=>b.text==='Cancel request'&&!b.disabled))
 assert(/request cancelled/i.test(state(isolation.afterCancel,'alpha').alert));assert(state(isolation.afterCancel,'alpha').text.includes(executionId));assert(!/cancel/i.test(state(isolation.afterCancel,'beta').alert))
 assert(/result ready/i.test(state(isolation.betaComplete,'beta').status));assert(state(isolation.betaComplete,'alpha').buttons.some(b=>b.text==='Resume result query'))
 assert(/waiting/i.test(state(isolation.resume,'alpha').status));assert(state(isolation.resume,'alpha').text.includes(executionId));assert(/result ready/i.test(state(isolation.resume,'beta').status))
 const rawRequest=one(c.events.filter(r=>r.kind==='request'&&same(r,request)),'P14 immutable cancelled request absent')
 const failed=one(c.events.filter(r=>r.kind==='failed'&&same(r,request)),'P14 real CDP cancellation absent');assert.equal(failed.errorText,'net::ERR_ABORTED');assert.equal(failed.cancelled,true);assert(failed.at>=cancel.at)
 const terminal=one(c.events.filter(r=>r.kind==='playwright-terminal'&&same(r,request)),'P14 Playwright terminal absent');assert.equal(terminal.terminal,'failed');assert.equal(terminal.errorText,'net::ERR_ABORTED');assert(terminal.at>=failed.at)
 assert(rawRequest.at<failed.at);assert(!c.events.some(r=>r.kind==='response'&&same(r,request)),'P14 cancellation received a response')
 const posts=e.diagnostics.requests.filter(r=>r.method==='POST');assert.equal(posts.length,2,'P14 exact two original submissions required')
 const alphaPost=one(posts.filter(r=>r.path===apiPath('alpha')),'P14 alpha POST absent'),betaPost=one(posts.filter(r=>r.path===apiPath('beta')),'P14 beta POST absent')
 assert.equal(alphaPost.inputs.action,'pause');assert.equal(betaPost.inputs.action,'save');assert.equal(alphaPost.documentId,request.documentId);assert.equal(betaPost.documentId,request.documentId)
 assert.equal(responseFor(e,alphaPost).executionId,executionId);assert.equal(responseFor(e,betaPost).executionId,isolation.executionIds.beta)
 const beta=one(e.flows.flatMap(f=>f.apis).filter(a=>a.apiId==='beta'),'P14 beta execution absent');assert.equal(beta.executionIds[0],isolation.executionIds.beta);assert.equal(beta.executions[0].state.current,'SUCCESS')
 assert(e.diagnostics.responses.some(r=>r.method==='GET'&&r.path===request.path&&r.httpStatus===200&&r.executionId===executionId&&r.resultReady===true),'P14 original alpha recovery absent')
 return {reason:'exact-P14-alpha-pause-cancel-preserves-beta',requestId:request.requestId,executionId,apiId:'alpha',cancelActionEventId:cancel.id}
}
export function validateP2Abandoned(e,request,events,{cancelled=false}={}){
 assert([p2ProductionIds[12],p2ProductionIds[17]].includes(e.caseId),'Abandoned only allowed in P13/P18')
 const abandoned=cancelled?{...request,executionId:request.path.split('/').at(-1),...e.documentReplacement}:one(e.abandonedRequests?.filter(r=>same(r,request))??[],'Explicit abandoned request receipt absent')
 if(!cancelled)assert.equal(abandoned.scope,'abandoned-on-document-replacement');assert.equal(request.method,'GET')
 for(const key of ['method','path','frameId','loaderId'])assert.equal(abandoned[key],request[key])
 const raw=one(events.filter(r=>r.kind==='request'&&same(r,request)),'Original abandoned source request absent')
 if(cancelled){const failed=one(events.filter(r=>r.kind==='failed'&&same(r,request)),'Real cancelled terminal required');assert.equal(failed.errorText,'net::ERR_ABORTED');assert.equal(failed.cancelled,true);assert(failed.at>=abandoned.operation?.at);assert(!events.some(r=>r.kind==='response'&&same(r,request)),'Received response cannot be cancelled-without-response')}
 else assert(!events.some(r=>['response','failed','playwright-terminal'].includes(r.kind)&&r.requestId===request.requestId),'Observed terminal cannot be abandoned')
 for(const receipt of [abandoned.operation,abandoned.before,abandoned.after]){assert(receipt?.id);assert.deepEqual(one(events.filter(r=>r.id===receipt.id),'Replacement receipt missing'),receipt)}
 assert.equal(abandoned.operation.kind,'document-replacement-operation');assert.equal(abandoned.operation.operation,e.caseId===p2ProductionIds[12]?'reload':'restart-reload')
 assert.equal(abandoned.before.documentId,request.documentId);assert.notEqual(abandoned.after.documentId,request.documentId);assert(abandoned.after.timeOrigin>abandoned.before.timeOrigin)
 const committed=one(events.filter(r=>r.kind==='document'&&r.documentId===abandoned.after.documentId&&r.frameId===request.frameId),'Replacement document commit absent')
 assert.notEqual(committed.loaderId,request.loaderId)
 assert(abandoned.before.at<=abandoned.operation.at&&abandoned.operation.at<=committed.at&&raw.at<=committed.at&&committed.at<=abandoned.after.at)
 const parts=request.path.split('/');assert.equal(parts.slice(0,5).join('/'),apiPath(parts[4]));assert(['alpha','beta'].includes(parts[4]));assert.equal(parts[5],'executions');assert.equal(parts.length,7);assert.match(parts[6],/^[A-Za-z0-9_-]+$/);assert.equal(abandoned.executionId,parts[6])
 const api=one(e.flows.flatMap(f=>f.apis).filter(a=>a.apiId===parts[4]),'Original abandoned API absent');assert(api.executionIds.includes(parts[6]))
 const post=one(e.diagnostics.requests.filter(r=>r.method==='POST'&&r.path===apiPath(parts[4])&&r.documentId===request.documentId),'Original POST request absent')
 const confirmation=responseFor(e,post);assert([200,202].includes(confirmation.httpStatus));assert.equal(confirmation.executionId,parts[6])
 assert(!e.diagnostics.requests.some(r=>r.method==='POST'&&r.documentId===abandoned.after.documentId),'Implicit POST after replacement')
 const recovered=e.diagnostics.responses.filter(r=>r.documentId===abandoned.after.documentId&&r.method==='GET'&&r.path===request.path&&r.httpStatus===200&&r.executionId===parts[6]&&r.resultReady===true)
 assert(recovered.length,'Original successful GET after replacement absent')
 return abandoned
}
function attack(e,request){
 if(request.method!=='GET')return false
 if(e.caseId===p2ProductionIds[3]&&request.path===apiPath('beta')+'/executions/'+originalAlpha(e))return responseFor(e,request).httpStatus===404
 if(e.caseId===p2ProductionIds[4]&&[['','company.p2','other-app','apis','alpha','executions',''].join('/'),['','company.p2other','multi-app','apis','alpha','executions',''].join('/')].some(path=>request.path===path+originalAlpha(e)))return responseFor(e,request).httpStatus===404
 return false
}
export function validateP2RefusalWindow(window,e){
 assert(window?.windowMs>=5000&&window.windowMs<=60000,'Bounded real denial window required')
 for(const value of [window.before,window.after,...(window.samples??[]).map(sample=>sample.sources)]){
  assert(object(value));assert.deepEqual(Object.keys(value).sort(),['database','queue','storage'])
  for(const digest of Object.values(value))assert.match(digest,/^[a-f0-9]{64}$/,'Content digest required')
  assert.deepEqual(value,window.before,'Denial changed content')
 }
 assert(window.samples?.length);let previous=-1
 for(const sample of window.samples){assert(Number.isFinite(sample.elapsedMs)&&sample.elapsedMs>previous);previous=sample.elapsedMs}
 assert(previous>=window.windowMs,'Delayed samples do not cover denial window')
 assert(Number.isFinite(window.beforeAt)&&Number.isFinite(window.responseAt)&&Number.isFinite(window.immediateAt),'Real denial timing required')
 assert(window.beforeAt<=window.responseAt&&window.responseAt<=window.immediateAt)
 assert.deepEqual(window.immediate,window.before,'Immediate denial effects changed')
 const refusal=window.refusal
 assert(refusal?.requestId&&refusal.documentId,'Denial must bind request/document')
 const request=one(e.diagnostics.requests.filter(r=>same(r,refusal)&&r.method===refusal.method&&r.path===refusal.path),'Denial request absent')
 assert.equal(responseFor(e,request).httpStatus,refusal.status)
 return request
}
function closure(e){
 assert(e.diagnostics&&Array.isArray(e.diagnostics.requests)&&Array.isArray(e.diagnostics.responses)&&Array.isArray(e.diagnostics.errors),'Diagnostic snapshot required')
 const keys=new Set()
 for(const request of e.diagnostics.requests){assert(request.requestId&&request.documentId);const key=request.requestId+'@'+request.documentId;assert(!keys.has(key),'Repeated diagnostic request');keys.add(key)
  const fault=e.expectedTransportFailure
  if(fault&&same(request,fault)){assert.equal(e.caseId,p2ProductionIds[14]);assert.equal(request.method,'POST');assert.equal(request.path,apiPath('alpha'));assert.equal(e.diagnostics.responses.filter(r=>same(r,request)).length,0,'Dropped response was delivered');continue}
  if(e.abandonedRequests?.some(r=>same(r,request))){assert.equal(e.diagnostics.responses.filter(r=>same(r,request)).length,0);assert([p2ProductionIds[12],p2ProductionIds[17]].includes(e.caseId));assert.equal(request.method,'GET');continue}
  if(p16Cancelled(e,request)){assert.equal(e.diagnostics.responses.filter(r=>same(r,request)).length,0);continue}
  if(cancelledReplacement(e,request)){assert.equal(e.diagnostics.responses.filter(r=>same(r,request)).length,0);continue}
  if(e.caseId===p2ProductionIds[13]&&request.method==='GET'&&e.diagnostics.errors.some(error=>error.source==='requestfailed'&&error.failure==='net::ERR_ABORTED'&&same(error,request))){assert.equal(e.diagnostics.responses.filter(r=>same(r,request)).length,0);continue}
  responseFor(e,request)
 }
 for(const response of e.diagnostics.responses)one(e.diagnostics.requests.filter(r=>same(r,response)&&r.method===response.method&&r.path===response.path),'Orphan diagnostic response')
 const apis=e.flows.flatMap(f=>f.apis)
 const cross=e.crossFlowRequests??[]
 if(cross.length){assert.equal(e.caseId,p2ProductionIds[4]);assert.equal(cross.length,2);assert.equal(new Set(cross.map(r=>r.path)).size,2);for(const request of cross){assert.equal(request.source,'browser-cookie-request-client');assert(attack(e,request),'Unprescribed cross-Flow attack');assert.deepEqual(request,one(e.diagnostics.requests.filter(r=>same(r,request)),'Cross-Flow diagnostic request absent'))}}
 for(const field of ['requests','responses']){
  const projected=[...apis.flatMap(a=>a[field]),...cross.map(request=>field==='requests'?request:responseFor(e,request))];assert.equal(new Set(projected.map(r=>r.requestId+'@'+r.documentId)).size,projected.length,'Repeated API projection')
  assert.deepEqual(projected.map(r=>r.requestId+'@'+r.documentId).sort(),e.diagnostics[field].map(r=>r.requestId+'@'+r.documentId).sort(),'API/diagnostic '+field+' closure differs')
  for(const row of projected)assert.deepEqual(row,one(e.diagnostics[field].filter(r=>same(r,row)),'Diagnostic projection missing'))
 }
}
export function validateP2PublishedCase(id,e,plan) {
 const index=p2ProductionIds.indexOf(id);assert(index>=0,'Unknown production ID')
 assert.equal(e.schemaVersion,1);assert.equal(e.scope,'production-execution');assert.equal(e.caseId,id);assert.equal(e.synthetic,false)
 assert.equal(e.identity?.signatureVerified,true);assert.equal(e.identity.subject,e.caller);assert(typeof e.caller==='string'&&e.caller)
 assert.equal(e.identity.issuer,new URL(e.diagnostics?.requests.find(r=>r.sourceUrl)?.sourceUrl??e.identity.issuer).origin)
 assert(!e.failure,'Failed partial evidence cannot be accepted');closure(e)
 assert.deepEqual(e.consoleErrors,[]);assert.equal(plan.namespace,'company.p2');assert.equal(plan.flowId,'multi-app')
 assert.deepEqual(Object.fromEntries(Object.entries(plan.apis).map(([k,v])=>[k,v.expectedNewExecutions])),counts[index],'Fixed API execution plan changed')
 const flows=e.flows.filter(f=>f.namespace===plan.namespace&&f.expectedFlowId===plan.flowId);assert.equal(flows.length,1)
 const f=flows[0];assert.deepEqual(f.apis.map(a=>a.apiId).sort(),Object.keys(counts[index]).sort())
 const union=[]
 for(const api of f.apis) {
  const fixed=plan.apis[api.apiId],path=`/${plan.namespace}/${plan.flowId}/apis/${api.apiId}`
  assert.equal(api.caller,e.caller);assert.equal(api.triggerId,'invoke'+api.apiId[0].toUpperCase()+api.apiId.slice(1));assert.equal(api.resultOutput,id.includes('missing-output')?'missingResponse':api.apiId+'Response')
  for(const key of ['beforeExecutionIds','afterExecutionIds','executionIds','executions','requests','responses'])assert(Array.isArray(api[key]))
  for(const key of ['beforeExecutionIds','afterExecutionIds','executionIds'])assert.equal(new Set(api[key]).size,api[key].length)
  assert(api.beforeExecutionIds.every(x=>api.afterExecutionIds.includes(x)))
  assert.deepEqual(api.afterExecutionIds.filter(x=>!api.beforeExecutionIds.includes(x)).sort(),[...api.executionIds].sort())
  assert.equal(api.executionIds.length,counts[index][api.apiId]);assert.deepEqual(api.executions.map(x=>x.id).sort(),[...api.executionIds].sort())
  for(const x of api.executions) {
   assert.equal(x.namespace,plan.namespace);assert.equal(x.flowId,plan.flowId);assert.equal(x.trigger?.id,api.triggerId);assert.equal(x.trigger.type,'io.kestra.plugin.amis.apps.ApiTrigger');assert.equal(x.trigger.variables.apiId,api.apiId);assert.equal(x.trigger.variables.caller,e.caller)
   assert(Number.isSafeInteger(x.flowRevision)&&x.flowRevision>0);assert.equal(x.trigger.variables.declarationRevision,x.flowRevision)
   assert.deepEqual(x.inputs,fixed.expectedInputs);assert.equal(x.inputs.apiId,api.apiId);assert.equal(x.inputs.quantity,3);assert.equal(x.inputs.enabled,true);assert.deepEqual(x.inputs.tags,['one','two']);assert.equal(x.inputs.marker,'P2-INPUT-'+api.apiId.toUpperCase())
   if(id.includes('declared-invalid-output')){assert.equal(x.resultHttpStatus,409);assert.equal(x.resultReady,false)}
   else {for(const field of ['selectedOutput','persistedOutput','outputApi']){assert(object(x[field]));assert.deepEqual(x[field],fixed.expectedOutput)}assert.equal(x.selectedOutput.api,api.apiId);assert.equal(x.selectedOutput.marker,'P2-'+api.apiId.toUpperCase());assert.equal(x.selectedOutput.inputMarker,x.inputs.marker);assert.equal(x.selectedOutput.quantity,3);assert.equal(x.selectedOutput.enabled,true);assert.deepEqual(x.selectedOutput.tags,['one','two']);assert.equal(x.selectedOutput[api.apiId==='alpha'?'alphaOnly':'betaOnly'],api.apiId==='alpha'?'alpha-value':true);assert(!((api.apiId==='alpha'?'betaOnly':'alphaOnly') in x.selectedOutput))}
  }
  for(const req of api.requests){assert(req.requestId&&req.documentId);assert(req.method==='POST'&&req.path===path||req.method==='GET'&&api.executionIds.some(x=>req.path===path+'/executions/'+x)||attack(e,req),'Unapproved API request');assert(api.responses.some(r=>same(r,req))||e.expectedTransportFailure&&same(e.expectedTransportFailure,req)||e.abandonedRequests?.some(r=>same(r,req))||cancelledReplacement(e,req)||p16Cancelled(e,req),'Unpaired request')}
  for(const response of api.responses)assert(api.requests.some(req=>req.requestId===response.requestId&&req.documentId===response.documentId),'Orphan response')
  const confirmed=api.responses.filter(r=>r.method==='POST'&&[200,202].includes(r.httpStatus)).map(r=>r.executionId)
  if(e.expectedTransportFailure&&api.apiId==='alpha')confirmed.push(e.expectedTransportFailure.executionId)
  assert.deepEqual(confirmed.sort(),[...api.executionIds].sort(),'Accepted POST/Execution closure differs')
  union.push(...api.executionIds)
 }
 assert.equal(new Set(union).size,union.length);assert.deepEqual([...e.executionIds].sort(),union.sort())
 const required=id.includes('apiid-forgery')?[400]:id.includes('cross-api')?[404]:id.includes('cross-flow')?[404,404]:id.includes('missing-output')?[409]:id.includes('revision-change')?[409]:[]
 for(const status of required)assert(Number.isSafeInteger(status))
 if(required.length){assert.deepEqual(e.refusalWindows?.map(w=>w.refusal.status),required);for(const w of e.refusalWindows){const request=validateP2RefusalWindow(w,e);if(index===3||index===4)assert(attack(e,request),'Refusal is not the prescribed original-ID attack');else if(index===8){assert.equal(request.method,'GET');assert.equal(request.path,apiPath('alpha')+'/executions/'+originalAlpha(e))}else{assert.equal(request.method,'POST');assert.equal(request.path,apiPath('alpha'));if(index===2)assert.equal(request.inputs?.apiId,'beta','Forgery body required')}}}
 if(index===7){assert.equal(e.runningObserved?.state,'RUNNING');assert(union.includes(e.runningObserved.executionId))}
 if(index===10){const b=e.schemaBytes;assert(b?.utf8Chinese&&b.leadingWhitespace&&b.trailingLf&&b.oldPageDownloadedObjectRetained);assert.equal(b.uploadedSha256,b.responseSha256);assert.equal(b.headerSha256,b.responseSha256);assert.equal(b.flowRevisionBefore,b.flowRevisionAfter);assert.notEqual(b.beforeSha256,b.responseSha256)}
 if(plan.observationWindowMs){assert.equal(plan.observationWindowMs,30000);assert.equal(e.updateObservation?.windowMs,30000);assert(e.updateObservation.elapsedMs>=0&&e.updateObservation.elapsedMs<=30000);assert.equal(e.updateObservation.sla,false)}
 if(index===16)validateP2Lifecycle(e)
 if(index===15){assert.equal(e.authorizationLayer,'plugin-mode-A-session-loss-recovery');assert.equal(e.logout?.path,'/oidc/logout');assert.equal(e.logout.loginFormVisible,true);assert.equal(e.sessionLoss?.deniedStatus,401);assert.equal(e.sessionLoss.recoverySubject,e.caller);assert(union.includes(e.sessionLoss.executionId))}
 validateP2Scenario(e,index)
 return {id,executions:union.length}
}
export function validateP2Lifecycle(e){
 assert.deepEqual(e.declarationChanges?.map(c=>c.change),['trigger-disable','flow-disable','delete'])
 for(const change of e.declarationChanges){
  const repository=one(e.repositoryObservations?.filter(r=>r.change===change.change)??[],'Actual repository observation required');assert(Number.isFinite(repository.at));assert(Array.isArray(repository.rows))
  for(const row of repository.rows){assert.equal(row.id,'multi-app');assert.equal(row.namespace,'company.p2');assert(Number(row.revision)>0)}
  const latest=repository.rows.slice().sort((a,b)=>Number(b.revision)-Number(a.revision))[0]
  // The published execution lookup filters soft-deleted rows. Stored deleted rows
  // must be recorded explicitly rather than inferred from a route status alone.
  const expected=change.change==='trigger-disable'?404:change.change==='flow-disable'?409:!latest||latest.deleted==='true'||latest.deleted===true?404:409
  assert.equal(change.status,expected);if(change.change==='flow-disable')assert(latest?.disabled==='true'||latest?.disabled===true)
  if(change.change==='delete'&&latest)assert(latest.deleted==='true'||latest.deleted===true)
  const observation=change.observation;assert.equal(observation.windowMs,30000);assert.equal(observation.sla,false);assert(Number.isFinite(observation.startedAt)&&Number.isFinite(observation.savedAt)&&observation.savedAt>=observation.startedAt)
  assert(observation.samples?.length);let last=observation.startedAt
  for(const sample of observation.samples){assert(Number.isFinite(sample.at)&&sample.at>=last);last=sample.at;assert(last-observation.startedAt<=30000);assert([200,503,expected].includes(sample.status));assert(sample.requestId&&sample.documentId);assert.equal(fixedResponse(e,sample).httpStatus,sample.status)}
  const final=observation.samples.at(-1);assert.equal(final.status,change.change==='trigger-disable'?200:expected,'Persistent 503 cannot pass');assert.deepEqual(observation.firstNew,final);assert(final.at>=observation.savedAt)
  assert.deepEqual(observation.temporary503,observation.samples.filter(s=>s.status===503))
  assert(change.lastOld&&change.lastOld.at<=observation.startedAt,'Last old declaration observation absent');assert.deepEqual(change.firstNew,final);assert.deepEqual(change.temporary503,observation.temporary503)
  if(change.change==='trigger-disable'){const positive=change.betaPositive;assert(positive?.executionId);const beta=one(e.flows.flatMap(f=>f.apis).filter(a=>a.apiId==='beta'),'Beta positive API absent');assert(beta.executionIds.includes(positive.executionId));const response=one(e.diagnostics.responses.filter(r=>same(r,positive)),'Beta positive response absent');assert.equal(response.httpStatus,200);assert.equal(response.resultReady,true);assert.equal(response.data?.api,'beta');assert.equal(response.executionId,positive.executionId)}
 }
}
export function validateP2Scenario(e,index=p2ProductionIds.indexOf(e.caseId)){
 const apis=e.flows.flatMap(f=>f.apis),executions=apis.flatMap(a=>a.executions),ids=executions.map(x=>x.id)
 const request=id=>one(e.diagnostics.requests.filter(r=>r.requestId===id),'Scenario request absent')
 if([11,12,13].includes(index)){
  const alpha=one(executions.filter(x=>x.trigger.variables.apiId==='alpha'),'Alpha absent'),beta=one(executions.filter(x=>x.trigger.variables.apiId==='beta'),'Beta absent')
  const span=x=>{const start=Date.parse(x.state?.startDate),end=Date.parse(x.state?.endDate);assert(Number.isFinite(start)&&Number.isFinite(end)&&end>start);return[start,end]}
  const first=span(alpha),second=span(beta);assert(Math.max(first[0],second[0])<Math.min(first[1],second[1]),'Actual executions did not overlap')
  const receipt=e.parallel?.overlapReceipt;assert.equal(receipt?.executionId,alpha.id);assert(['RUNNING','PAUSED'].includes(receipt.state));assert.equal(receipt.phase,'beta-confirmed-alpha-active');assert(Number.isFinite(receipt.at)&&receipt.at>=second[0]&&receipt.at<=second[1]);assert(e.parallel.beforeBeta.at<=e.parallel.afterBeta.at)
  if(index===13){const pause=e.pauseObserved;assert.equal(pause?.id,alpha.id);assert.equal(pause.state,'PAUSED');assert(alpha.state.histories.some(h=>h.state==='PAUSED'),'Native paused history absent');assert.equal(pause.receipt.executionId,alpha.id);assert.equal(pause.receipt.state,'PAUSED');const isolation=e.pauseIsolation;assert(isolation&&isolation.beforeCancel.at<isolation.afterCancel.at&&isolation.afterCancel.at<=isolation.betaComplete.at&&isolation.betaComplete.at<=isolation.resume.at);const state=(doc,api)=>one(doc.apis.filter(a=>a.apiId===api),'Per API DOM state absent');assert(state(isolation.beforeCancel,'alpha').buttons.some(b=>b.text==='Cancel request'));assert(/cancel/i.test(state(isolation.afterCancel,'alpha').alert));assert(!/cancel/i.test(state(isolation.afterCancel,'beta').alert));assert(one(e.browserResults.filter(x=>x.apiId==='beta'),'P14 beta browser result absent').marker==='P2-BETA');assert(state(isolation.betaComplete,'alpha').buttons.some(b=>b.text==='Resume result query'))}
 }
 if(index===12||index===17){
  const facts=index===12?e.refreshRecovery:e.restartReceipt
  assert(facts,'Explicit recovery facts required')
  const beforeDocument=index===12?facts.beforeReload:facts.beforeDocument,afterDocument=index===12?facts.afterReload:e.restart.afterResume
  const recovery={reloadAt:afterDocument.at,beforeDocumentId:beforeDocument.documentId,afterDocumentId:afterDocument.documentId,confirmedIds:index===12?Object.values(facts.executionIds):e.restart.sameExecutionIds,resumedIds:index===12?Object.values(facts.executionIds):e.restart.sameExecutionIds}
  assert(Number.isFinite(recovery.reloadAt)&&afterDocument.timeOrigin>beforeDocument.timeOrigin)
  assert.deepEqual(recovery.confirmedIds.slice().sort(),ids.slice().sort());assert.deepEqual(recovery.resumedIds.slice().sort(),ids.slice().sort())
  assert(recovery.beforeDocumentId&&recovery.afterDocumentId&&recovery.beforeDocumentId!==recovery.afterDocumentId)
  for(const id of ids){const post=one(e.diagnostics.responses.filter(r=>r.method==='POST'&&r.executionId===id),'Original confirmation absent');assert.equal(post.documentId,recovery.beforeDocumentId);const polls=e.diagnostics.requests.filter(r=>r.method==='GET'&&r.path.endsWith('/executions/'+id)&&r.documentId===recovery.afterDocumentId);assert(polls.length,'Recovered original poll absent')}
  assert.equal(e.diagnostics.requests.filter(r=>r.method==='POST'&&r.documentId===recovery.afterDocumentId).length,0,'Implicit POST after reload')
  if(index===17){const restart=e.restart,receipt=e.restartReceipt;assert.equal(receipt.command.operation,'docker-compose-restart-kestra');assert.equal(receipt.command.exitCode,0);assert(receipt.command.startedAt>=beforeDocument.at&&receipt.command.completedAt>receipt.command.startedAt&&receipt.command.completedAt<=afterDocument.at);assert.equal(receipt.before.containerId,receipt.after.containerId);assert.equal(receipt.before.owner,receipt.after.owner);assert(receipt.before.owner);assert.notEqual(receipt.before.startedAt,receipt.after.startedAt);assert(receipt.before.jvmProcesses?.length&&receipt.after.jvmProcesses?.length);assert(receipt.after.jvmProcesses.every(p=>!receipt.before.jvmProcesses.some(old=>p.pid===old.pid&&p.startTicks===old.startTicks)));assert(restart.bootstrap.flowRevision>0);assert.deepEqual(restart.bootstrap.apiIds,['alpha','beta']);assert.deepEqual(restart.bootstrap.pageIds,['home','detail']);assert.deepEqual(restart.sameExecutionIds.slice().sort(),ids.slice().sort())}
 }
 if(index===14){
  const fault=e.expectedTransportFailure;assert.equal(fault?.type,'one-response-drop-after-real-submit');assert.equal(fault.method,'POST');assert.equal(fault.path,apiPath('alpha'));assert(ids.includes(fault.executionId));const post=request(fault.requestId);assert(same(post,fault));assert.equal(post.path,fault.path)
  const actual=fault.actualResponse;assert.equal(actual?.httpStatus,202);assert.equal(actual.body.executionId,fault.executionId);assert.equal(actual.body.resultReady,false);assert.equal(actual.body.executionUrl,fault.path+'/executions/'+fault.executionId);assert.equal(actual.postInputsSha256,hash(JSON.stringify(post.inputs)));assert(actual.reference&&actual.bodySha256)
  assert.equal(e.diagnostics.requests.filter(r=>r.method==='POST'&&r.path===fault.path).length,1,'Unknown POST replayed')
  const unknown=e.unknownConfirmation;assert(unknown?.beforeBeta&&unknown.afterBeta);assert(unknown.beforeBeta.at<=unknown.afterBeta.at);const alpha=one(unknown.afterBeta.apis.filter(a=>a.apiId==='alpha'),'Unknown alpha DOM absent');assert(/unknown|uncertain/i.test(alpha.text),'Uncertain submission must remain visible');assert(one(e.browserResults.filter(x=>x.apiId==='beta'),'P15 beta browser result absent').marker==='P2-BETA')
 }
}
export function validateP2NativeEvidence(e,c,read){
 const entities=c.events.filter(event=>event.kind==='http-entity'&&event.source==='native-or-business-read'&&new URL(event.url).pathname.startsWith('/api/v1/main/'))
 const parsed=entities.map(entity=>{assert.equal(entity.status,200);assert.equal(entity.method??'GET','GET');return{entity,body:validateP2RawEntity(entity,read)}})
 const inventories=parsed.filter(({entity,body})=>/^\/api\/v1\/main\/executions(?:\/search)?$/.test(new URL(entity.url).pathname)&&Array.isArray(body.results))
 assert(inventories.length>=2,'Native before/after execution inventory entities required')
 const before=inventories[0].body,after=inventories.at(-1).body
 for(const inventory of [before,after])assert.equal(inventory.total,inventory.results.length,'Truncated native execution inventory')
 const added=after.results.filter(x=>!before.results.some(old=>old.id===x.id))
 assert.deepEqual(added.map(x=>x.id).sort(),[...e.executionIds].sort(),'Native inventory differs from projected executions')
 for(const execution of e.flows.flatMap(f=>f.apis.flatMap(a=>a.executions))){
  const native=one(added.filter(x=>x.id===execution.id),'Native execution absent')
  for(const key of ['id','namespace','flowId','flowRevision','inputs','trigger','state'])assert.deepEqual(native[key],execution[key],'Native execution projection differs: '+key)
  const outputs=one(parsed.filter(({entity})=>new URL(entity.url).pathname==='/api/v1/main/outputs/executions/'+execution.id),'Native output entity absent').body
  const api=execution.trigger.variables.apiId,resultOutput=api+'Response'
  if(e.caseId===p2ProductionIds[6])assert(Array.isArray(outputs[resultOutput]))
  else for(const field of ['selectedOutput','persistedOutput','outputApi'])assert.deepEqual(execution[field],outputs[resultOutput],'Native outputs differ from semantic projection')
 }
}
export function validateP2RawEntity(record,read){
 assert(record?.reference&&typeof read==='function','Raw HTTP entity attachment required')
 const bytes=read(record.reference);assert.equal(hash(bytes),record.bodySha256,'Raw entity digest differs');assert.equal(hash(bytes),record.reference.sha256)
 const text=bytes.toString('utf8');assert(Buffer.from(text,'utf8').equals(bytes),'Entity UTF-8 invalid')
 const body=JSON.parse(text);assert(object(body));return body
}
export function validateP2Errors(e,c){
 const classifications=[]
 for(const error of e.diagnostics.errors){
  const request=e.diagnostics.requests.find(r=>same(r,error)&&r.path===error.sourcePath)
  const response=request&&e.diagnostics.responses.find(r=>same(r,request))
  const refusalStatus=e.caseId===p2ProductionIds[2]?400:e.caseId===p2ProductionIds[9]?409:null
  let proof
  if(error.source==='requestfailed'&&error.failure==='net::ERR_ABORTED'){
   const cancelled=e.diagnostics.requests.find(r=>same(r,error))
   if(cancelled&&cancelledReplacement(e,cancelled)){validateP2Abandoned(e,cancelled,c.events,{cancelled:true});proof={reason:'exact-original-poll-cancelled-on-document-replacement',requestId:cancelled.requestId,executionId:cancelled.path.split('/').at(-1)}}
   if(e.caseId===p2ProductionIds[13])proof=validateP14PauseCancellation(e,error,c)
   if(e.caseId===p2ProductionIds[15])proof=validateP16Cancellation(e,error,c)
  }
  if(error.source==='console'&&error.category==='network-console-error'&&request&&c.events.some(r=>r.kind==='network-console'&&same(r,error))){
   if(refusalStatus&&request.method==='POST'&&request.path===apiPath('alpha')&&response?.httpStatus===refusalStatus)proof={reason:'exact-case-post-refusal-console',requestId:request.requestId,status:refusalStatus}
   if(e.caseId===p2ProductionIds[6]&&request.method==='GET'&&response?.httpStatus===409&&request.path===apiPath('alpha')+'/executions/'+originalAlpha(e))proof={reason:'exact-P07-alpha-confirmed-execution-poll-409',requestId:request.requestId,executionId:originalAlpha(e),status:409}
   if(e.caseId===p2ProductionIds[8]&&request.source!=='browser-cookie-request-client'&&request.method==='GET'&&response?.httpStatus===409&&request.path===apiPath('alpha')+'/executions/'+originalAlpha(e)){
    const execution=one(e.flows.flatMap(f=>f.apis.flatMap(a=>a.executions)).filter(x=>x.id===originalAlpha(e)),'P09 original execution absent')
    const update=e.updateObservation,newRevision=Number(update?.firstNew?.revision)
    assert(update?.savedAt>=update?.startedAt&&Number.isSafeInteger(newRevision)&&newRevision>execution.flowRevision,'P09 actual newer declaration evidence required')
    assert(update.firstNew.at-update.startedAt<=30000&&update.firstNew.status===200)
    assert.equal(response.errorCode,'FLOW_REVISION_CONFLICT','P09 response error code absent')
    assert.equal(response.bodyCode,'FLOW_REVISION_CONFLICT','P09 raw body error code absent');assert.equal(response.entityStatus,'complete');assert(response.reference?.sha256)
    const rawRequest=one(c.events.filter(r=>r.kind==='request'&&same(r,request)&&r.method==='GET'&&new URL(r.url).pathname===request.path),'P09 source request absent')
    const rawResponse=one(c.events.filter(r=>r.kind==='response'&&same(r,request)&&r.status===409),'P09 source response absent')
    assert.equal(rawResponse.errorCode,'FLOW_REVISION_CONFLICT','P09 immutable response header code absent')
    assert(rawRequest.at>=update.startedAt&&rawResponse.at>=update.savedAt&&error.at>=rawResponse.at,'P09 response not causally after declaration update')
    assert(e.resultUnavailableAfterRevision?.includes(execution.id),'P09 original execution declaration conflict absent')
    const post=one(e.diagnostics.responses.filter(r=>r.method==='POST'&&r.executionId===execution.id),'P09 original POST confirmation absent')
    assert.equal(post.documentId,request.documentId,'P09 poll changed source document');assert(Number(post.revision)===execution.flowRevision)
    proof={reason:'exact-P09-original-execution-revision-conflict',requestId:request.requestId,executionId:execution.id,status:409,oldRevision:execution.flowRevision,newRevision}
   }
  }
  const fault=e.expectedTransportFailure
  if(e.caseId===p2ProductionIds[14]&&fault&&same(fault,error)){
   const failed=e.diagnostics.errors.find(r=>r.source==='requestfailed'&&same(r,fault)&&r.failure==='net::ERR_FAILED')
   const actual=c.events.find(r=>r.kind==='failed'&&same(r,fault)&&r.errorText==='net::ERR_FAILED')
   if(failed&&actual){
    if(error===failed)proof={reason:'exact-confirmation-response-drop',requestId:fault.requestId}
    if(error.source==='console'&&error.category==='network-console-error'&&error.sourcePath===fault.path&&Number.isFinite(error.at)&&Number.isFinite(failed.at)&&Math.abs(error.at-failed.at)<=1000&&c.events.some(r=>r.kind==='network-console'&&same(r,error)))proof={reason:'exact-confirmation-response-drop-console',requestId:fault.requestId}
   }
  }
  assert(proof,'Unclassified production diagnostic: '+error.source+'/'+error.category)
  classifications.push({error,...proof})
 }
 assert.deepEqual(classifications,e.diagnosticClassifications,'Diagnostic classifications differ from independent root calculation')
}
export function validateP2TransportCase(id,e){
 assert(p2TransportIds.includes(id));assert.equal(e.schemaVersion,1);assert.equal(e.caseId,id);assert.equal(e.scope,'test-transport');assert.equal(e.synthetic,true)
 assert.deepEqual(e.errors,[]);assert(e.observations?.length,'Named transport observations required')
 const labels=[['home','detail','history'],['navigation-escape'],['alpha-result','beta-result'],['parallel'],['same-api-merge'],['different-input-busy'],['cancel-alpha','beta-result'],['paused','keyboard-cancel'],['confirmed-ids','reload','resume-get'],['unknown-alpha','beta-result'],['session-loss','relogin','resume-get'],['recovery-isolation'],['cross-api-refusal'],['stale-schema-post-conflict'],['success-output-pending','bounded-timeout'],['light','dark','zh_CN','en','focus']][p2TransportIds.indexOf(id)]
 for(const label of labels){const observation=one(e.observations.filter(o=>o.label===label),'Missing named transport observation '+label);assert(observation.documentId&&Number.isFinite(observation.timeOrigin)&&observation.timeOrigin>0);assert(object(observation.actual)&&Object.keys(observation.actual).length,'Actual transport state required');assert.equal(observation.status,'passed')}
 // All test-transport requests must carry actual method/path/status; payload interpretation
 // stays case-specific below. No transport evidence is a production authorization proof.
 assert(Array.isArray(e.requests));for(const request of e.requests){assert(['GET','POST'].includes(request.method));assert(typeof request.path==='string'&&request.path.startsWith('/'));assert(Number.isSafeInteger(request.httpStatus))}
 const post=e.requests.filter(r=>r.method==='POST')
 const index=p2TransportIds.indexOf(id)
 if(index===4)assert.equal(post.length,1,'Same API merge created extra POST')
 if([3,6,8,9].includes(index))assert.deepEqual(post.map(r=>r.apiId).sort(),['alpha','beta'])
 if(index===13)assert(post.some(r=>r.httpStatus===409))
 if(index===14){assert(e.requests.some(r=>r.method==='GET'&&r.httpStatus===202&&r.body?.executionState==='SUCCESS'&&r.body?.resultReady===false));assert.equal(post.length,1)}
 const state=label=>e.observations.find(o=>o.label===label).actual
 const api=(value,id)=>one(value.apis?.filter(a=>a.apiId===id)??[],'Actual API DOM absent')
 const record=(value,id)=>one(value.session?.filter(row=>row.key===`amis.execution.v2:company.p2/app/home/${id}`)??[],'Original API recovery record absent').record
 const text=(label,expected)=>assert(state(label).text?.includes(expected),'Required actual business text absent')
 if(index===0){assert(state('home').path.endsWith('/pages/home'));assert(state('detail').path.endsWith('/pages/detail'));assert.equal(state('history').path,state('home').path);assert.notEqual(state('detail').documentId,state('home').documentId);assert.equal(e.requests.length,0)}
 if(index===1){assert(state('navigation-escape').path.endsWith('/pages/home'));assert(state('navigation-escape').alerts.length>0);assert.equal(e.requests.length,0)}
 if(index===2){text('alpha-result','Result alpha: alpha-only');text('beta-result','Result beta: beta-only');assert(!state('beta-result').text.includes('Result alpha: beta-only'));assert.deepEqual(post.map(r=>r.apiId),['alpha','beta'])}
 if(index===3){text('parallel','alpha: alpha-only');text('parallel','beta: beta-only')}
 if(index===4){assert(api(state('same-api-merge'),'alpha').status.includes('paused'));assert.equal(record(state('same-api-merge'),'alpha').executionId,'exec-alpha')}
 if(index===5){assert.equal(post.length,1);assert.deepEqual(post[0].inputs,{value:'alpha'});assert(api(state('different-input-busy'),'alpha').alerts.join('\n').includes('already active'))}
 if(index===6){assert(api(state('cancel-alpha'),'alpha').alerts.join('\n').includes('Request cancelled'));assert.deepEqual(api(state('cancel-alpha'),'beta').alerts,[]);assert.equal(record(state('cancel-alpha'),'alpha').executionId,'exec-alpha');text('beta-result','Result beta: beta-only')}
 if(index===7){assert(api(state('paused'),'alpha').status.includes('paused'));assert(api(state('paused'),'alpha').buttons.some(b=>b.text==='Cancel request'&&b.focused&&!b.disabled));assert.equal(state('paused').busy,'true');assert.equal(state('keyboard-cancel').busy,'false');assert(api(state('keyboard-cancel'),'alpha').alerts.join('\n').includes('Request cancelled'));assert.deepEqual(api(state('keyboard-cancel'),'beta').alerts,[])}
 if(index===8){const before=state('confirmed-ids'),after=state('reload');assert.notEqual(before.documentId,after.documentId);for(const id of ['alpha','beta']){assert.equal(record(before,id).executionId,'exec-'+id);assert.equal(record(after,id).executionId,'exec-'+id);const resumed=JSON.parse(api(state('resume-get'),id).result);assert.equal(resumed.api,id);assert.equal(resumed.message,id+'-only')}assert(!e.requests.some(r=>r.method==='POST'&&r.documentId===after.documentId))}
 if(index===9){
  const before=state('unknown-alpha'),after=state('beta-result'),unknown=record(before,'alpha')
  assert.equal(unknown.phase,'submitting');assert.equal(unknown.executionId,undefined);assert(api(before,'alpha').text.includes('unknown'))
  assert.equal(record(before,'beta').executionId,'exec-beta');assert.equal(record(before,'beta').phase,'pending')
  assert.deepEqual(record(after,'alpha'),unknown,'Beta recovery changed unknown alpha record')
  assert.deepEqual(JSON.parse(api(after,'beta').result),{api:'beta',message:'beta-only'},'Beta original recovery result differs')
  assert(!after.session.some(row=>row.key===`amis.execution.v2:company.p2/app/home/${'beta'}`),'Successful beta recovery record was not cleared')
  assert.equal(post.filter(r=>r.apiId==='alpha').length,1,'Unknown alpha POST replayed')
  assert(e.requests.some(r=>r.method==='GET'&&r.apiId==='beta'&&r.path.endsWith('/executions/exec-beta')&&r.httpStatus===200&&r.body?.executionId==='exec-beta'&&r.body?.resultReady===true),'Original beta successful GET absent')
 }
 if(index===10){assert(api(state('session-loss'),'alpha').alerts.join('\n').includes('HTTP 401'));assert.equal(record(state('session-loss'),'alpha').executionId,'exec-alpha');assert.equal(post.length,1);assert(e.requests.some(r=>r.method==='GET'&&r.httpStatus===401));assert.equal(JSON.parse(api(state('resume-get'),'alpha').result).api,'alpha')}
 if(index===11){assert(state('recovery-isolation').path.endsWith('/pages/home'));assert.equal(record(state('recovery-isolation'),'alpha').executionId,'exec-alpha');assert(!state('recovery-isolation').session.some(r=>r.key.endsWith('/home/'+'beta')));assert.equal(post.length,1)}
 if(index===12){assert(api(state('cross-api-refusal'),'alpha').alerts.join('\n').includes('Unsafe execution URL'));assert.equal(e.requests.filter(r=>r.method==='GET').length,0)}
 if(index===13){assert.equal(post.length,1);assert.equal(post[0].revision,'3');assert(state('stale-schema-post-conflict').alerts.join('\n').includes('Refresh'))}
 if(index===14){assert(api(state('bounded-timeout'),'alpha').alerts.join('\n').includes('Request timed out'));assert.equal(post.length,1)}
 if(index===15){assert.equal(state('light').theme,'light');assert.equal(state('dark').theme,'dark');assert.equal(state('zh_CN').lang,'zh-CN');assert.equal(state('en').lang,'en');assert(state('focus').viewport.width<=390&&state('focus').viewport.scrollWidth<=state('focus').viewport.width);assert.equal(state('focus').focused.text,'Submit alpha');for(const label of ['light','dark']){assert(state(label).colors.background&&state(label).colors.color);assert.notEqual(state(label).colors.background,state(label).colors.color)}}
 return {id}
}
export function validateP2PublishedCollector(e,c,{read}={}) {
 assert.equal(c.schemaVersion,1);assert.equal(c.caseId,e.caseId);assert.equal(c.source,'chromium-cdp');assert.deepEqual(c.integrity,[])
 assert(Array.isArray(c.events));assert.equal(new Set(c.events.map(x=>x.id)).size,c.events.length);assert(c.events.every(x=>x.id))
 closure(e)
 for(const abandoned of e.abandonedRequests??[]){const request=one(e.diagnostics.requests.filter(r=>same(r,abandoned)),'Abandoned diagnostic request absent');validateP2Abandoned(e,request,c.events)}
 for(const entity of c.events.filter(event=>event.kind==='http-entity')){
  const request=one(c.events.filter(event=>['request','client-request'].includes(event.kind)&&same(event,entity)),'HTTP entity request absent')
  const response=one(c.events.filter(event=>['response','client-response'].includes(event.kind)&&same(event,entity)&&event.status===entity.status),'HTTP entity response absent')
  assert(c.events.indexOf(request)<c.events.indexOf(entity)&&c.events.indexOf(response)>c.events.indexOf(request));assert.equal(request.method,entity.method??request.method);assert.equal(new URL(request.url).pathname,new URL(entity.url).pathname)
  validateP2RawEntity(entity,read)
 }
 const retained=value=>{assert(value?.id,'Operation receipt absent');assert.deepEqual(one(c.events.filter(event=>event.id===value.id),'Operation receipt missing from immutable collector'),value)}
 for(const value of [e.parallel?.beforeBeta,e.parallel?.afterBeta,e.parallel?.overlapReceipt,e.refreshRecovery?.beforeReload,e.refreshRecovery?.afterReload,e.refreshRecovery?.afterResume,e.pauseObserved?.receipt,...Object.values(e.pauseIsolation??{}).filter(value=>value?.kind==='dom-observation'),e.unknownConfirmation?.beforeBeta,e.unknownConfirmation?.afterBeta,e.restartReceipt?.beforeDocument,e.restart?.afterResume].filter(Boolean))retained(value)
 const recorded=e.diagnostics.requests.filter(x=>x.source!=='browser-cookie-request-client')
 const actual=c.events.filter(x=>x.kind==='request'&&/^\/company\.p2[^/]*\/[^/]+\/apis\//.test(new URL(x.url).pathname))
 assert.deepEqual(actual.map(x=>x.requestId).sort(),recorded.map(x=>x.requestId).sort(),'Business request closure differs')
 for(const request of recorded) {
  const matches=c.events.filter(x=>x.kind==='request'&&x.requestId===request.requestId);assert.equal(matches.length,1);const raw=matches[0]
  assert.equal(new URL(raw.url).pathname,request.path);assert.equal(raw.method,request.method);assert.equal(raw.documentId,request.documentId);assert(raw.frameId&&raw.loaderId);assert.equal(raw.frameId,request.frameId);assert.equal(raw.loaderId,request.loaderId)
  const documents=c.events.filter(x=>x.kind==='document'&&x.documentId===raw.documentId&&x.frameId===raw.frameId&&x.loaderId===raw.loaderId);assert.equal(documents.length,1);assert(c.events.indexOf(documents[0])<c.events.indexOf(raw))
  assert.equal(new URL(raw.sourceUrl).origin,new URL(raw.url).origin)
  for(const response of e.diagnostics.responses.filter(r=>same(r,request))) {
   const retained=c.events.filter(x=>x.kind==='response'&&x.requestId===request.requestId&&x.documentId===request.documentId&&x.status===response.httpStatus);assert.equal(retained.length,1);assert(c.events.indexOf(retained[0])>c.events.indexOf(raw))
   const bodies=c.events.filter(x=>x.kind==='response-body'&&same(x,request));assert.equal(bodies.length,1);assert(c.events.indexOf(bodies[0])>c.events.indexOf(retained[0]),'Body precedes response');const body=validateP2RawEntity(bodies[0],read);for(const key of ['executionId','executionState','resultReady','data']){assert.deepEqual(response[key],body[key]);assert.deepEqual(bodies[0].body[key],body[key])}if(e.caseId===p2ProductionIds[8]&&response.httpStatus===409){assert.equal(body.code,'FLOW_REVISION_CONFLICT');assert.equal(response.bodyCode,body.code);assert.equal(bodies[0].body.code,body.code)}
  }
 }
 assert.deepEqual(c.events.filter(x=>x.kind==='error').map(x=>x.error),e.diagnostics.errors)
 for(const request of e.diagnostics.requests.filter(r=>r.source==='browser-cookie-request-client')){
  assert(c.events.some(r=>r.kind==='document'&&r.documentId===request.documentId),'Cookie client source document absent')
  const clientRequest=one(c.events.filter(r=>r.kind==='client-request'&&same(r,request)),'Cookie client request receipt absent');assert.equal(clientRequest.method,request.method);assert.equal(clientRequest.path,request.path)
  const response=responseFor(e,request),clientResponse=one(c.events.filter(r=>r.kind==='client-response'&&same(r,request)),'Cookie client response receipt absent');assert.equal(clientResponse.status,response.httpStatus);assert.equal(clientResponse.method,request.method);assert.equal(clientResponse.path,request.path)
  const entity=one(c.events.filter(r=>r.kind==='http-entity'&&same(r,request)),'Cookie client raw entity receipt absent');assert.equal(entity.status,response.httpStatus);assert.equal(entity.method,request.method);assert.equal(new URL(entity.url).pathname,request.path);const body=validateP2RawEntity(entity,read)
  const business=request.path.startsWith('/company.p2/')&&request.path.includes('/apis/');for(const key of ['executionId','executionState','resultReady','data'])if(response[key]!==undefined)assert.deepEqual(response[key],body[key]);if(business&&[200,202].includes(response.httpStatus)){assert(response.executionId!==undefined,'Business execution ID absent');assert(response.resultReady!==undefined,'Business readiness absent');assert(response.data!==undefined,'Business data absent')}
 }
 if(e.caseId===p2ProductionIds[15])validateP16Recovery(e,c)
 validateP2Errors(e,c)
 validateP2NativeEvidence(e,c,read)
 if(e.expectedTransportFailure){const actual=e.expectedTransportFailure.actualResponse;const body=validateP2RawEntity(actual,read);for(const key of ['executionId','executionState','resultReady','executionUrl','status'])assert.deepEqual(actual.body[key],body[key])}
 return {requests:actual.length,events:c.events.length}
}
export function validateP2PublishedReports(root,expected,provenance) {
 const source=p1SourceEvidence(resolve(root,'source.tar'),expected.amisCommit)
 const read=path=>{assert(typeof path==='string'&&!path.startsWith('/')&&!path.includes('\\')&&!path.split('/').some(x=>!x||x==='.'||x==='..'));const base=realpathSync(root);let file=base;for(const part of path.split('/')){file=resolve(file,part);assert(!lstatSync(file).isSymbolicLink())}assert(realpathSync(file).startsWith(base+sep));const bytes=readFileSync(file);assert.equal(hash(bytes),provenance.files[path],'Unbound published P2 file');return bytes}
 const manifestBytes=read('contracts/p2-cases.json'),manifest=JSON.parse(manifestBytes);assert.equal(source.files['contracts/p2-cases.json'],hash(manifestBytes));assert.equal(manifest.stage,'P2');assert.equal(manifest.observationWindowMs,30000)
 const result={}
 for(const[kind,ids]of [['transport',p2TransportIds],['production',p2ProductionIds]]) {
  assert.deepEqual(manifest[kind],ids);const bytes=read(`ui-reports/p2-${kind}.json`),report=JSON.parse(bytes)
  assert.equal(report.schemaVersion,1);assert.equal(report.stage,'P2');assert.equal(report.scope,kind==='transport'?'test-transport':'production-execution');assert.equal(report.manifestSha256,hash(manifestBytes));assert.equal(report.sourceCommit,expected.amisCommit);assert.equal(report.sourceSha256,source.sourceSha256);assert.equal(report.hostImage,expected.hostImage);assert.equal(report.hostExecutableSha256,expected.hostExecutableSha256);assert.equal(report.jarSha256,provenance.jarSha256)
  assert.equal(report.passed,true);assert.deepEqual(report.cases.map(c=>c.id),ids);assert.deepEqual(report.stats,{expected:ids.length,passed:ids.length,failed:0,skipped:0,notRun:0})
  if(kind==='production'){assert.equal(report.sourceStable,true);for(const field of ['sourceAtStart','sourceAtEnd'])assert.deepEqual(report[field],{sourceCommit:expected.amisCommit,sourceSha256:source.sourceSha256})}
  for(const row of report.cases){assert.equal(row.status,'passed');assert(row.evidence.length>0);let semantic=0;for(const ref of row.evidence){const b=read('ui-reports/'+ref.path);assert.equal(hash(b),ref.sha256);if(kind==='production'&&ref.path.endsWith('.json')){const e=JSON.parse(b);if(e.scope==='production-execution'){validateP2PublishedCase(row.id,e,manifest.productionPlan[row.id]);const diagnosticBytes=read('ui-reports/'+e.immutableDiagnostics.path);assert.equal(hash(diagnosticBytes),e.immutableDiagnostics.sha256);validateP2PublishedCollector(e,JSON.parse(diagnosticBytes),{read:ref=>{const bytes=read('ui-reports/'+ref.path);assert.equal(hash(bytes),ref.sha256);return bytes}});if(row.id.includes('schema-only')){const b=e.schemaBytes;const uploaded=read('ui-reports/'+b.uploaded.path),response=read('ui-reports/'+b.response.path);assert.deepEqual(response,uploaded);assert.equal(hash(response),b.responseSha256);assert.equal(hash(response),b.headerSha256);assert.equal(hash(uploaded),b.uploaded.sha256);assert.equal(hash(response),b.response.sha256);const text=response.toString('utf8');assert(Buffer.from(text,'utf8').equals(response));assert(/^\s/.test(text)&&text.endsWith('\n')&&/[\u4e00-\u9fff]/.test(text));const schema=JSON.parse(text);assert(object(schema)&&schema.type==='page')}semantic++}}if(kind==='transport'&&!ref.path.endsWith('.png')){const e=JSON.parse(b);validateP2TransportCase(row.id,e);semantic++}}assert.equal(semantic,1,'Exactly one semantic case attachment required')}
  result[kind]={passed:ids.length,reportSha256:hash(bytes)}
 }
 return result
}
