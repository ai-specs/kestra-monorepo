import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readP2Evidence,validateAmisP2Report,validateP2CaseSpecific} from '../check-amis-apps-p2-report.mjs'
test('formal success cannot be asserted without files, identity and exact matrix',()=>{assert.throws(()=>validateAmisP2Report({completed:true,synthetic:false},{},{}));assert.throws(()=>validateAmisP2Report({schemaVersion:1,stage:'P2',completed:true,synthetic:true},{},{directory:'.'}))})
test('evidence enforces hash, regular file and owned paths',t=>{const dir=mkdtempSync(join(tmpdir(),'p2-synthetic-evidence-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const bytes='{"synthetic":true}',sha256=createHash('sha256').update(bytes).digest('hex');writeFileSync(join(dir,'e.json'),bytes);assert.deepEqual(readP2Evidence(dir,{path:'e.json',sha256}),{synthetic:true});for(const path of ['../e.json','/e.json','x\\e.json','x/../e.json','file:e.json'])assert.throws(()=>readP2Evidence(dir,{path,sha256}));assert.throws(()=>readP2Evidence(dir,{path:'e.json',sha256:'a'.repeat(64)}));symlinkSync(join(dir,'e.json'),join(dir,'link.json'));assert.throws(()=>readP2Evidence(dir,{path:'link.json',sha256}))})
test('a generic passed browser step cannot replace named navigation actions',()=>assert.throws(()=>validateP2CaseSpecific('A-same-flow-pages-navigation-refresh-and-history',{browser:{checks:[{id:'all',status:'passed'}]}}),/actual browser action/))
import {p2ReportBase} from '../check-amis-apps-p2-report.mjs'
test('report origin is anchored to stable canonical business document',()=>{const browser={base:'http://synthetic.invalid',checks:[{id:'production-login',source:{url:'about:blank'}},{id:'canonical-home',observation:{url:'http://synthetic.invalid/company.amis.a/multi-app/pages/home'}}]};assert.equal(p2ReportBase(browser),'http://synthetic.invalid');assert.throws(()=>p2ReportBase({...browser,base:'http://other.invalid'}))})
function semanticEvidence(names){return {expected:{namespace:'company.amis.a',flowId:'multi-app'},browser:{checks:['production-login','canonical-home','final-network-evidence',...names].map(id=>({id,status:'passed',source:{timeOrigin:1,url:'http://synthetic.invalid/company.amis.a/multi-app/pages/home'},observation:{}})),requests:[],controls:[]}}}
const navigationNames=['native-detail-navigation','refresh-detail','native-home-navigation','history']
for(const missing of navigationNames)test('root checker rejects missing named navigation '+missing,()=>{const e=semanticEvidence(navigationNames.filter(x=>x!==missing));assert.throws(()=>validateP2CaseSpecific('A-same-flow-pages-navigation-refresh-and-history',e),/Missing actual browser action/)})
function denialEvidence(){const e=semanticEvidence(['forged-and-cross-api']);e.browser.requests=[{path:'/company.amis.a/multi-app/apis/alpha',method:'POST',status:400,requestId:'synthetic-post',documentId:'synthetic-doc'},{path:'/company.amis.a/multi-app/apis/beta/executions/synthetic-alpha',method:'GET',status:404,requestId:'synthetic-poll',documentId:'synthetic-doc'}];const before={database:'a'.repeat(64),queue:'b'.repeat(64),storage:'c'.repeat(64)},hash=createHash('sha256').update(JSON.stringify(before)).digest('hex');e.browser.controls=[{action:'denial-end',sideEffects:{windowMs:5000,sources:['database','queue','storage'],before,beforeHash:hash,immediate:hash,immediateSources:before,after:before,samples:[{elapsedMs:5000,hash,sources:before}]}}];return e}
test('synthetic root denial control reaches full content-source validation',()=>assert.doesNotThrow(()=>validateP2CaseSpecific('A-forged-api-and-cross-api-execution-rejected',denialEvidence())))
for(const [name,mutate]of Object.entries({emptySources:v=>{v.before={};v.after={};v.immediateSources={};v.beforeHash=createHash('sha256').update('{}').digest('hex');v.immediate=v.beforeHash;v.samples=[{elapsedMs:5000,hash:v.beforeHash,sources:{}}]},missingStorage:v=>v.sources=['database','queue'],badDigest:v=>v.before.database='fake',immediateChanged:v=>v.immediate='d'.repeat(64),shortWindow:v=>v.samples[0].elapsedMs=4999,changedQueue:v=>v.samples[0]={...v.samples[0],sources:{...v.before,queue:'d'.repeat(64)}},noSamples:v=>v.samples=[]}))test('root checker rejects delayed-effect evidence '+name,()=>{const e=denialEvidence();mutate(e.browser.controls[0].sideEffects);assert.throws(()=>validateP2CaseSpecific('A-forged-api-and-cross-api-execution-rejected',e))})
test('root checker requires prescribed denial method/path/status, not generic refusal',()=>{const e=denialEvidence();e.browser.requests[0].path='/unrelated';assert.throws(()=>validateP2CaseSpecific('A-forged-api-and-cross-api-execution-rejected',e),/independently prescribed/)})
for(const missing of ['confirmed-original-executions','reload-without-post','resume-only-get'])test('root checker rejects missing recovery semantic '+missing,()=>{const e=semanticEvidence(['confirmed-original-executions','reload-without-post','resume-only-get'].filter(x=>x!==missing));for(const row of e.browser.checks){if(row.id==='confirmed-original-executions')row.observation=[{key:'alpha',value:{executionId:'synthetic-alpha'}},{key:'beta',value:{executionId:'synthetic-beta'}}];if(row.id==='reload-without-post')row.observation={sessions:[{key:'alpha',value:{executionId:'synthetic-alpha'}},{key:'beta',value:{executionId:'synthetic-beta'}}]}}assert.throws(()=>validateP2CaseSpecific('A-parallel-apis-refresh-resume-original-executions',e),/Missing actual browser action/)})
import {validateP2VisibleResults} from '../check-amis-apps-p2-report.mjs'
const initialFormState=()=>({apis:[{apiId:'alpha',result:null},{apiId:'beta',result:null}],formResults:[{apiId:'alpha',templates:['Alpha result: P2-ALPHA / 3 / true']},{apiId:'beta',templates:['Beta result: P2-BETA / 3 / true']}]})
test('normal two API results are checked in their own form templates without requiring recovered pre',()=>assert.doesNotThrow(()=>validateP2VisibleResults(initialFormState(),['alpha','beta'])))
test('initial sibling form cannot satisfy another API result',()=>{const state=initialFormState();state.formResults[0].templates=state.formResults[1].templates;assert.throws(()=>validateP2VisibleResults(state,['alpha','beta']))})
test('explicit resume cannot substitute initial form for recovered result',()=>assert.throws(()=>validateP2VisibleResults(initialFormState(),['alpha'],{recovered:true})))
test('recovered sibling API output cannot satisfy original API',()=>assert.throws(()=>validateP2VisibleResults({apis:[{apiId:'alpha',result:JSON.stringify({api:'beta'})}]},['alpha'],{recovered:true})))

function revocationEvidence(){
 const e=semanticEvidence(['positive-control','csrf-denial','denial-entry-only','denial-zero-grant','revocation-refresh','revoked-subject-fresh-login-zero-scope'])
 const sideEffects=denialEvidence().browser.controls[0].sideEffects
 const before={subject:'actor',scopeKeys:['entry'],authVersion:1}
 e.browser.controls=[{action:'refresh',success:false,status:400,error:'invalid_grant',credentialsUnchanged:true,before,after:before},{action:'old-access-denial',credential:'original-access',method:'POST',path:'/company.amis.a/multi-app/apis/alpha',status:401,read:{method:'GET',path:'/company.amis.a/multi-app/apis/alpha/executions/positive-alpha',status:401,executionId:'positive-alpha'}},{action:'denial-end',sideEffects}]
 e.browser.requests=[{path:'/company.amis.a/multi-app/apis/alpha',method:'POST',status:403,requestId:'write',documentId:'old-cookie'},{path:'/company.amis.a/multi-app/schemas/home',method:'GET',status:403,requestId:'schema',documentId:'old-cookie'}]
 const tokens={count:3,idsSha256:'a'.repeat(64)}
 e.browser.requests.push(...e.browser.requests.map(r=>({...r,status:401})));
 e.browser.checks.find(row=>row.id==='revocation-refresh').observation={sideEffects,cookieDenials:[{...e.browser.requests[1],status:401},{...e.browser.requests[0],status:401}],oidcTokens:{scope:'oidc-token-row-identities-only',before:tokens,after:tokens}}
 e.browser.checks.find(row=>row.id==='revoked-subject-fresh-login-zero-scope').observation={sideEffects,identity:{subject:'actor',signatureVerified:true,applicationGroupScopes:[],authorizationVersion:2}}
 e.revocation={operations:[{restored:true}]};return e
}
test('report requires revoked refresh rejection, old access refusal, token identities and fresh zero-scope login',()=>assert.doesNotThrow(()=>validateP2CaseSpecific('B-refusal-and-revocation-have-no-delayed-effects',revocationEvidence())))
for(const [name,mutate]of Object.entries({
 refreshSuccess:e=>e.browser.controls[0].success=true,
 wrongProtocolError:e=>e.browser.controls[0].error='invalid_scope',
 replacementCredential:e=>e.browser.controls[0].credentialsUnchanged=false,
 changedRefreshIdentity:e=>e.browser.controls[0].after={},
 oldAccessAllowed:e=>e.browser.controls[1].status=200,
 missingOldAccess:e=>e.browser.controls.splice(1,1),
 oldBearerReadAllowed:e=>e.browser.controls[1].read.status=200,
 missingBearerRead:e=>delete e.browser.controls[1].read,
 foreignBearerRead:e=>e.browser.controls[1].read.path='/other',
 missingCookieWindow:e=>delete e.browser.checks.find(row=>row.id==='revocation-refresh').observation.cookieDenials,
 missingTokenEvidence:e=>delete e.browser.checks.find(row=>row.id==='revocation-refresh').observation.oidcTokens,
 tokenAdded:e=>e.browser.checks.find(row=>row.id==='revocation-refresh').observation.oidcTokens.after={count:4,idsSha256:'b'.repeat(64)},
 zeroTokenBaseline:e=>{const value=e.browser.checks.find(row=>row.id==='revocation-refresh').observation.oidcTokens;value.before=value.after={count:0,idsSha256:'a'.repeat(64)}},
 noFreshLogin:e=>e.browser.checks=e.browser.checks.filter(row=>row.id!=='revoked-subject-fresh-login-zero-scope'),
 freshOldEpoch:e=>e.browser.checks.find(row=>row.id==='revoked-subject-fresh-login-zero-scope').observation.identity.authorizationVersion=1,
 freshRetainedScopes:e=>e.browser.checks.find(row=>row.id==='revoked-subject-fresh-login-zero-scope').observation.identity.applicationGroupScopes=['entry'],
 noCookieRead:e=>e.browser.requests.pop(),
 unrestored:e=>e.revocation.operations[0].restored=false,
}))test('report rejects revoked refresh evidence '+name,()=>{const e=revocationEvidence();mutate(e);assert.throws(()=>validateP2CaseSpecific('B-refusal-and-revocation-have-no-delayed-effects',e))})

import {p2TypedOutput} from '../run-amis-apps-p2.mjs'
function restartEvidence(){
 const names=['explicit-submissions','confirmed-original-executions','cancel-waiting-before-restart','server-executions-completed','owned-jvm-restart','reload-without-post','resume-only-get'],e=semanticEvidence(names);e.expected.marker='synthetic'
 const checks=new Map(e.browser.checks.map(c=>[c.id,c])),base='http://synthetic.invalid',prefix='/company.amis.a/multi-app',sessions=['alpha','beta'].map(apiId=>({key:apiId,value:{executionId:apiId,apiUrl:prefix+'/apis/'+apiId,executionUrl:prefix+'/apis/'+apiId+'/executions/'+apiId}}))
 for(const [index,name]of names.entries())Object.assign(checks.get(name),{startedAt:100+index*100,completedAt:190+index*100})
 checks.get('confirmed-original-executions').observation=sessions
 checks.get('cancel-waiting-before-restart').observation={sessions,before:{apis:['alpha','beta'].map(apiId=>({apiId,active:true}))},apis:['alpha','beta'].map(apiId=>({apiId,active:false})),actions:['alpha','beta'].map(apiId=>({apiId,button:'Cancel request',startedAt:310,completedAt:320}))}
 const completed={startedAt:400,completedAt:480,timeoutMs:30000,executions:['alpha','beta'].map(apiId=>({id:apiId,apiId,state:'SUCCESS',executionPath:'/api/v1/main/executions/'+apiId,outputPath:'/api/v1/main/outputs/executions/'+apiId,resultOutput:apiId+'Response',outputStatus:200,output:p2TypedOutput(apiId,'synthetic'),observedAt:470}))};checks.get('server-executions-completed').observation=completed
 const before={containerId:'a'.repeat(64),owner:'synthetic-owner',imageId:'sha256:'+'b'.repeat(64),startedAt:new Date(1).toISOString(),jvmProcesses:['1:100']}
 checks.get('owned-jvm-restart').observation={hostContainerId:before.containerId,restarted:true,receipt:{operation:'docker-restart-owned-kestra',exitCode:0,startedAt:510,completedAt:580,before,after:{...before,startedAt:new Date(520).toISOString(),jvmProcesses:['1:200']},executions:['alpha','beta'].map(id=>({id,state:'SUCCESS'})),completion:completed}}
 checks.get('reload-without-post').observation={sessions};checks.get('resume-only-get').observation={apis:['alpha','beta'].map(apiId=>({apiId,result:JSON.stringify(p2TypedOutput(apiId,'synthetic'))}))}
 e.browser.trace=['alpha','beta'].flatMap(apiId=>[{method:'POST',url:base+prefix+'/apis/'+apiId,observedAt:new Date(150).toISOString(),responses:[{status:202}]},{method:'GET',url:base+prefix+'/apis/'+apiId+'/executions/'+apiId,observedAt:new Date(750).toISOString(),responses:[{status:200}]}]);return e
}
test('restart acceptance retains explicit cancel, bounded native success, typed output, JVM change and same-ID UI recovery',()=>assert.doesNotThrow(()=>validateP2CaseSpecific('A-restart-reloads-declarations-and-confirmed-executions',restartEvidence())))
for(const [name,mutate]of Object.entries({
 missingCancel:e=>e.browser.checks=e.browser.checks.filter(c=>c.id!=='cancel-waiting-before-restart'),
 missingNativeSuccess:e=>e.browser.checks=e.browser.checks.filter(c=>c.id!=='server-executions-completed'),
 cancelledSessionLost:e=>e.browser.checks.find(c=>c.id==='cancel-waiting-before-restart').observation.sessions=[],
 noRealCancel:e=>e.browser.checks.find(c=>c.id==='cancel-waiting-before-restart').observation.actions[0].button='Other',
 activeAfterCancel:e=>e.browser.checks.find(c=>c.id==='cancel-waiting-before-restart').observation.apis[0].active=true,
 runningAtRestart:e=>e.browser.checks.find(c=>c.id==='owned-jvm-restart').observation.receipt.executions[0].state='RUNNING',
 failedNativeExecution:e=>e.browser.checks.find(c=>c.id==='server-executions-completed').observation.executions[0].state='FAILED',
 wrongTypedOutput:e=>e.browser.checks.find(c=>c.id==='server-executions-completed').observation.executions[0].output.quantity='3',
 wrongOriginalId:e=>e.browser.checks.find(c=>c.id==='server-executions-completed').observation.executions[0].id='other',
 wrongApiBinding:e=>e.browser.checks.find(c=>c.id==='server-executions-completed').observation.executions[0].apiId='beta',
 wrongOutputEndpoint:e=>e.browser.checks.find(c=>c.id==='server-executions-completed').observation.executions[0].outputPath='/other',
 overDeadline:e=>e.browser.checks.find(c=>c.id==='server-executions-completed').observation.completedAt=30400,
 restartBeforeSuccess:e=>e.browser.checks.find(c=>c.id==='owned-jvm-restart').startedAt=470,
 noRecoveryGet:e=>e.browser.trace=e.browser.trace.filter(r=>r.method==='POST'),
 oldDocumentGet:e=>e.browser.trace.filter(r=>r.method==='GET').forEach(r=>r.observedAt=new Date(450).toISOString()),
 extraPost:e=>e.browser.trace.push({...e.browser.trace[0],observedAt:new Date(750).toISOString()}),
 noRecoveredBusinessResult:e=>e.browser.checks.find(c=>c.id==='resume-only-get').observation.apis[0].result=null,
}))test('restart checker rejects '+name,()=>{const e=restartEvidence();mutate(e);assert.throws(()=>validateP2CaseSpecific('A-restart-reloads-declarations-and-confirmed-executions',e))})
