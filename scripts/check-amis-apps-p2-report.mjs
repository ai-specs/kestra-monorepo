import assert from 'node:assert/strict'
import {readFileSync,realpathSync,lstatSync} from 'node:fs'
import {resolve,sep,join} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {p1NetworkTrace} from './amis-apps-p1-browser.mjs'
import {amisP2Cases,amisP2PerModeCases} from './amis-apps-p2-cases.mjs'
import {amisP2Expected,p2TypedOutput,verifyAmisP2Persisted,verifyP2RestartReceipt} from './run-amis-apps-p2.mjs'
import {classifyP2Diagnostics,bindP2Requests} from './amis-apps-p2-browser-driver.mjs'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
export function readP2Evidence(directory,ref) {
 assert(ref&&/^[a-f0-9]{64}$/.test(ref.sha256));assert(typeof ref.path==='string'&&!ref.path.includes('\\')&&!ref.path.includes(':')&&!ref.path.startsWith('/')&&!ref.path.split('/').some(x=>!x||x==='.'||x==='..'))
 const base=realpathSync(directory);let file=base
 for(const part of ref.path.split('/')){file=join(file,part);assert(!lstatSync(file).isSymbolicLink(),'Evidence symlink forbidden')}
 assert(realpathSync(file).startsWith(base+sep)&&lstatSync(file).isFile());const bytes=readFileSync(file);assert.equal(hash(bytes),ref.sha256,'Evidence content hash mismatch');return JSON.parse(bytes)
}
function delayed(value){
 assert(value?.windowMs>=5000);assert.match(value.beforeHash,/^[a-f0-9]{64}$/);assert.equal(value.beforeHash,hash(JSON.stringify(value.before)));assert.equal(value.immediate,value.beforeHash)
 assert.deepEqual(value.sources,['database','queue','storage']);for(const source of value.sources)assert.match(value.before[source],/^[a-f0-9]{64}$/)
 assert.deepEqual(value.immediateSources,value.before);assert.deepEqual(value.after,value.before);assert(value.samples?.length);let elapsed=-1
 for(const sample of value.samples){assert(sample.elapsedMs>=elapsed);elapsed=sample.elapsedMs;assert.equal(sample.hash,value.beforeHash);assert.deepEqual(sample.sources,value.before)}assert(elapsed>=value.windowMs)
}
export function validateP2VisibleResults(state,apis,{recovered=false}={}){
 for(const api of apis){
  const result=state?.apis?.find(r=>r.apiId===api)?.result
  if(result!=null){const value=JSON.parse(result);assert.equal(value.api,api);assert.equal(value.marker,'P2-'+api.toUpperCase());assert.equal(value.quantity,3);assert.equal(value.enabled,true);assert.deepEqual(value.tags,['one','two']);assert(!((api==='alpha'?'betaOnly':'alphaOnly') in value))}
  else{assert(!recovered,'Explicit resume requires own API recovered result');const expected=(api==='alpha'?'Alpha':'Beta')+' result: P2-'+api.toUpperCase()+' / 3 / true';assert(state?.formResults?.find(r=>r.apiId===api)?.templates.includes(expected),'Own API initial form result absent')}
 }
}
export function validateP2CaseSpecific(id,e) {
 const browser=e.browser,name=id.slice(2),checks=new Map(browser.checks.map(r=>[r.id,r]))
 const check=key=>{const row=checks.get(key);assert(row?.status==='passed','Missing actual browser action: '+key);assert(row.source?.timeOrigin>0&&row.source?.url);return row.observation}
 check('production-login');check('canonical-home');check('final-network-evidence')
 const requests=browser.requests
 const required=(path,method,status)=>assert(requests.some(r=>r.path===path&&r.method===method&&r.status===status&&r.documentId&&r.requestId),'Missing independently prescribed HTTP denial '+method+' '+path)
 const base=`/${e.expected.namespace}/${e.expected.flowId}`
 if(name==='same-flow-pages-navigation-refresh-and-history')for(const key of ['native-detail-navigation','refresh-detail','native-home-navigation','history'])check(key)
 if(name==='two-apis-typed-output-isolation')validateP2VisibleResults(check('typed-isolated-results'),['alpha','beta'])
 if(/parallel|cancel|restart/.test(name)){
  const sessions=check('confirmed-original-executions');assert.equal(sessions.length,2);assert.equal(new Set(sessions.map(r=>r.value.executionId)).size,2)
  const reload=check('reload-without-post');assert.deepEqual(reload.sessions.filter(r=>sessions.some(s=>s.key===r.key)),sessions)
  validateP2VisibleResults(check('resume-only-get'),['alpha','beta'],{recovered:true});if(name.startsWith('cancel'))check('cancel-alpha-only');if(name.startsWith('restart')){
   const cancel=check('cancel-waiting-before-restart'),completed=check('server-executions-completed'),restart=check('owned-jvm-restart')
   assert.deepEqual(cancel.sessions.filter(r=>sessions.some(s=>s.key===r.key)),sessions);assert.deepEqual(cancel.actions.map(a=>a.apiId),['alpha','beta'])
   for(const action of cancel.actions){assert.equal(action.button,'Cancel request');assert(action.startedAt>=checks.get('cancel-waiting-before-restart').startedAt&&action.completedAt>=action.startedAt&&action.completedAt<=checks.get('cancel-waiting-before-restart').completedAt);assert(cancel.before.apis.find(a=>a.apiId===action.apiId)?.active);assert.equal(cancel.apis.find(a=>a.apiId===action.apiId)?.active,false)}
   assert.equal(completed.timeoutMs,30000);assert(completed.startedAt>=checks.get('cancel-waiting-before-restart').completedAt&&completed.completedAt>=completed.startedAt&&completed.completedAt-completed.startedAt<completed.timeoutMs)
   assert.deepEqual(completed.executions.map(row=>row.id).sort(),sessions.map(row=>row.value.executionId).sort());assert.deepEqual(completed.executions.map(row=>row.apiId).sort(),['alpha','beta'])
   for(const row of completed.executions){assert.equal(row.state,'SUCCESS');assert.equal(row.executionPath,'/api/v1/main/executions/'+row.id);assert.equal(row.outputPath,'/api/v1/main/outputs/executions/'+row.id);assert.equal(row.resultOutput,row.apiId+'Response');assert.equal(row.outputStatus,200);assert(row.observedAt>=completed.startedAt&&row.observedAt<=completed.completedAt);assert.equal(sessions.find(s=>s.value.executionId===row.id)?.value.apiUrl,base+'/apis/'+row.apiId);assert.deepEqual(row.output,p2TypedOutput(row.apiId,e.expected.marker))}
   assert.equal(restart.restarted,true);verifyP2RestartReceipt(restart.receipt);assert.deepEqual(restart.receipt.completion,completed);assert.deepEqual(restart.receipt.executions.map(row=>row.id).sort(),sessions.map(row=>row.value.executionId).sort());assert.equal(restart.hostContainerId,restart.receipt.before.containerId)
   const step=checks.get('owned-jvm-restart');assert(completed.completedAt<=step.startedAt&&step.startedAt<=restart.receipt.startedAt&&restart.receipt.completedAt<=step.completedAt);assert(checks.get('reload-without-post').startedAt>=step.completedAt);assert(checks.get('resume-only-get').startedAt>=checks.get('reload-without-post').completedAt)
   const trace=browser.trace,afterCancel=trace.filter(r=>r.method==='POST'&&Date.parse(r.observedAt)>=checks.get('cancel-waiting-before-restart').startedAt);assert.equal(afterCancel.length,0)
   assert.equal(trace.filter(r=>r.method==='POST').length,2,'Restart recovery must not replay POST')
   for(const row of completed.executions)assert(trace.some(r=>r.method==='GET'&&new URL(r.url).pathname===base+'/apis/'+row.apiId+'/executions/'+row.id&&Date.parse(r.observedAt)>=checks.get('resume-only-get').startedAt&&Date.parse(r.observedAt)<=checks.get('resume-only-get').completedAt&&r.responses.some(response=>response.status===200)),'Original execution recovery GET missing')
  }
 }
 if(name==='forged-api-and-cross-api-execution-rejected'){check('forged-and-cross-api');required(base+'/apis/alpha','POST',400);assert(requests.some(r=>r.method==='GET'&&r.path.startsWith(base+'/apis/beta/executions/')&&r.status===404))}
 if(name==='cross-flow-and-namespace-execution-rejected'){check('cross-flow-namespace-polls');assert(requests.some(r=>r.path.startsWith('/company.amis.a/other-app/apis/alpha/executions/')&&r.status===404));assert(requests.some(r=>r.path.startsWith('/company.amis.b/multi-app/apis/alpha/executions/')&&r.status===(id.startsWith('B-')?403:404)))}
 if(name==='missing-and-invalid-output-fail-closed'){check('missing-output-no-start');check('invalid-output');check('restore');required(base+'/apis/alpha','POST',409)}
 if(name==='flow-revision-change-rejects-stale-page-and-poll'){check('revision-header-syntax');check('confirmed-before-update');check('stale-page-and-poll');required(base+'/apis/alpha','POST',409);assert.equal(requests.filter(r=>r.method==='GET'&&r.status===409&&r.path.includes('/executions/')).length,2)}
 if(name==='declaration-update-disable-delete-and-recovery'){
  for(const key of ['update','disable-trigger','disable-flow','delete']){const value=check(key);assert(value.changed.startedAt<=value.changed.savedAt&&value.observedAt>=value.changed.savedAt);assert(value.observedAt-value.changed.startedAt<=30000,'Actual runtime observation exceeded fixed 30s bound');const target=key==='update'?200:key==='disable-trigger'?404:key==='delete'&&value.changed.repository.status===404?404:409;assert.equal(value.response.status,target);assert(value.observations.length&&value.firstNew.status===target);assert.deepEqual(value.firstNew,value.observations.at(-1));assert.deepEqual(value.temporary503,value.observations.filter(o=>o.status===503));if(key==='disable-trigger'){validateP2VisibleResults(value.positive,['beta']);assert.deepEqual(value.bootstrap.apiIds,['beta'])};if(key==='update')assert.equal(value.response.revision,String(value.changed.revision))}
  check('restore-and-execute')
 }
 if(name==='schema-only-update-is-independently-observed'){
  const before=check('raw-schema-original'),after=check('raw-schema-updated-without-flow-change');assert.equal(before.revision,after.revision);assert.notEqual(before.sha256,after.sha256)
  for(const value of requests.filter(r=>r.path===base+'/schemas/p2/home.json'&&r.status===200)){const bytes=Buffer.from(value.bytesBase64,'base64');assert.equal(hash(bytes),value.schemaSha256)}
  assert(requests.some(r=>r.path===base+'/schemas/p2/home.json'&&Buffer.from(r.bytesBase64,'base64').toString().includes('中文')&&Buffer.from(r.bytesBase64,'base64').toString().endsWith('\n')))
 }
 if(name==='refusal-and-revocation-have-no-delayed-effects'){
  check('positive-control');check('csrf-denial');required(base+'/apis/alpha','POST',403)
  if(id.startsWith('A-')){check('anonymous-denial');required(base+'/apis/alpha','POST',401)}
  if(id.startsWith('B-')){
   check('denial-entry-only');check('denial-zero-grant');const revoked=check('revocation-refresh'),fresh=check('revoked-subject-fresh-login-zero-scope')
   const refresh=browser.controls.find(r=>r.action==='refresh');assert.equal(refresh?.success,false);assert.equal(refresh.status,400);assert.equal(refresh.error,'invalid_grant');assert.equal(refresh.credentialsUnchanged,true);assert.deepEqual(refresh.after,refresh.before)
   const old=browser.controls.find(r=>r.action==='old-access-denial');assert.equal(old?.credential,'original-access');assert.equal(old.method,'POST');assert.equal(old.path,base+'/apis/alpha');assert([401,403].includes(old.status));assert.equal(old.read?.method,'GET');assert.match(old.read.executionId,/^[A-Za-z0-9_-]+$/);assert.equal(old.read.path,base+'/apis/alpha/executions/'+old.read.executionId);assert([401,403].includes(old.read.status))
   const tokens=revoked.oidcTokens;assert.equal(tokens?.scope,'oidc-token-row-identities-only');assert(Number.isSafeInteger(tokens.before.count)&&tokens.before.count>0);assert.match(tokens.before.idsSha256,/^[a-f0-9]{64}$/);assert.deepEqual(tokens.after,tokens.before)
   assert.deepEqual(fresh.identity.applicationGroupScopes,[]);assert.equal(fresh.identity.subject,refresh.before.subject);assert.equal(fresh.identity.signatureVerified,true);assert(fresh.identity.authorizationVersion>refresh.before.authVersion)
   assert.equal(revoked.cookieDenials?.length,2);for(const [index,path,method]of [[0,base+'/schemas/p2/home.json','GET'],[1,base+'/apis/alpha','POST']]){const row=revoked.cookieDenials[index];assert.equal(row.path,path);assert.equal(row.method,method);assert.equal(row.status,401);assert(requests.some(request=>request.path===path&&request.method===method&&request.status===401&&request.requestId&&request.documentId))}
   required(base+'/schemas/p2/home.json','GET',403);delayed(revoked.sideEffects);delayed(fresh.sideEffects)
   assert(e.revocation.operations.length&&e.revocation.operations.every(r=>r.restored))
  }
 }
 const denialCases=/forged|cross-flow|missing-and-invalid|revision-change|refusal/.test(name)
 const effects=browser.controls.filter(r=>r.action==='denial-end');if(denialCases)assert(effects.length,'No real delayed denial evidence')
 for(const row of effects)delayed(row.sideEffects)
}
export function validateAmisP2Report(report,expectedInputs,{directory}={}) {
 assert(directory,'Formal P2 validation requires retained evidence directory')
 assert.equal(report.schemaVersion,1);assert.equal(report.stage,'P2');assert.equal(report.synthetic,false);assert.equal(report.completed,true);assert.equal(report.identityTransport,'production-oidc');assert.deepEqual(report.inputs,expectedInputs)
 for(const key of ['rootCommit','hostCommit','amisCommit','rbacCommit'])assert.match(report.inputs[key],/^[a-f0-9]{40}$/)
 assert.match(report.inputs.hostImage,/@sha256:[a-f0-9]{64}$/);for(const key of ['amisJarSha256','rbacJarSha256'])assert.match(report.inputs[key],/^[a-f0-9]{64}$/)
 assert.deepEqual(report.cases.map(r=>r.id),amisP2Cases)
 for(const row of report.cases){
  assert.equal(row.status,'passed');const e=readP2Evidence(directory,row.evidence);assert.equal(e.id,row.id);assert.equal(e.synthetic,false);assert.equal(e.scope,'production-execution')
  assert.deepEqual(e.expected,amisP2Expected(row.id,{caller:e.expected.caller,marker:e.expected.marker}))
  if(row.id.startsWith('B-'))assert.equal(e.expected.caller,'amis-allow-a','Mode B must use ordinary exact allow-a actor');
  const browser=e.browser;assert.equal(browser.synthetic,false);assert.equal(browser.completed,true);assert.equal(browser.scope,'production-page-interactions');assert.equal(browser.id,row.id)
  assert(browser.productionLogin?.subject===e.expected.caller&&browser.productionLogin.credentialsSubmitted===true&&browser.productionLogin.httpStatus===303&&browser.productionLogin.transport==='production-browser')
  assert(browser.identities?.length);for(const identity of browser.identities){assert.equal(identity.signatureVerified,true);assert.equal(identity.issuer,reportBase(browser));assert.deepEqual(identity.audiences,['kestra-ui']);if(row.id.startsWith('B-')){assert.equal(identity.applicationGroupId,'main');assert(identity.authorizationVersion>0)}}
  const deployment=e.deployment;assert.equal(deployment.mode,row.id[0]);assert.equal(deployment.formalImage,report.inputs.hostImage);assert.match(deployment.actualImageId,/^sha256:[a-f0-9]{64}$/)
  const runtime=e.runtime;assert.equal(runtime.hostContainerId,deployment.hostContainerId);assert.equal(runtime.imageId,deployment.actualImageId);assert.equal(runtime.imageReference,report.inputs.hostImage);assert.equal(runtime.labels.owner,deployment.project);assert.equal(runtime.labels.project,deployment.project);assert.equal(runtime.labels.service,'kestra');assert.deepEqual(runtime.jars,deployment.jars.map(j=>({...j,readOnly:true})));
  assert.equal(deployment.jars.length,row.id.startsWith('A-')?1:2);assert(deployment.jars.some(j=>j.target==='/app/libs/kestra-amis-apps.jar'&&j.sha256===report.inputs.amisJarSha256));if(row.id.startsWith('B-'))assert(deployment.jars.some(j=>j.target==='/app/libs/kestra-rbac-authorizer.jar'&&j.sha256===report.inputs.rbacJarSha256))
  for(const artifact of browser.attachments??[])readP2EvidenceOrBytes(directory,artifact)
  const diagnostics=readP2Evidence(directory,browser.diagnostics.finalEvidence);assert.deepEqual(diagnostics.integrity,[])
  assert.deepEqual(browser.trace,p1NetworkTrace(diagnostics.events,['alpha','beta'].map(api=>reportBase(browser)+`/${e.expected.namespace}/${e.expected.flowId}/apis/${api}`)),'Browser trace differs from immutable collector')
  assert.deepEqual(bindP2Requests(browser.requests,diagnostics.events,reportBase(browser)),browser.requests,'Request/source binding changed')
  if(row.id.slice(2)==='restart-reloads-declarations-and-confirmed-executions')assert.deepEqual(browser.restartDeployment,{hostContainerId:deployment.hostContainerId,owner:deployment.project,imageId:deployment.actualImageId})
  const classified=classifyP2Diagnostics(diagnostics,{base:reportBase(browser),requests:browser.requests,browser});assert.deepEqual(classified.errors,[]);assert.deepEqual(classified.classifications,browser.diagnostics.classifications)
  const credential=diagnostics.events.find(r=>r.kind==='request'&&r.method==='POST'&&r.url===reportBase(browser)+'/oidc/login');assert(credential);assert(diagnostics.events.some(r=>r.kind==='http-response'&&r.status===303&&r.requestId===credential.requestId&&r.documentId===credential.documentId))
  assert.deepEqual(verifyAmisP2Persisted(e),row.executionIds);validateP2CaseSpecific(row.id,e)
 }
 assert.deepEqual(report.summary,{passed:amisP2PerModeCases.length*2,failed:0,skipped:0,notRun:0});assert.equal(report.resources.ownerVerified,true);assert.equal(report.resources.cleaned,true);for(const kind of ['containers','networks','volumes'])assert.equal(report.resources[kind],0)
 return{stage:'P2',scope:'production-evidence-verified',...report.summary}
}
export function p2ReportBase(browser){assert.equal(new URL(browser.base).origin,browser.base);assert.equal(new URL(browser.checks.find(r=>r.id==='canonical-home').observation.url).origin,browser.base);return browser.base}
const reportBase=p2ReportBase
function readP2EvidenceOrBytes(directory,ref){const base=realpathSync(directory);assert(ref&&typeof ref.path==='string'&&!ref.path.startsWith('/')&&!ref.path.includes('\\')&&!ref.path.split('/').some(x=>!x||x==='.'||x==='..'));let path=base;for(const p of ref.path.split('/')){path=join(path,p);assert(!lstatSync(path).isSymbolicLink())}assert(realpathSync(path).startsWith(base+sep));assert.equal(hash(readFileSync(path)),ref.sha256)}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const [file,expected,directory]=process.argv.slice(2);console.log(JSON.stringify(validateAmisP2Report(JSON.parse(readFileSync(file)),JSON.parse(readFileSync(expected)),{directory})))}
