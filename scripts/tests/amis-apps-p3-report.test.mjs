import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {checkP3RequestSource,checkP3CaseSemantics} from '../check-amis-apps-p3-report.mjs'
const base='http://127.0.0.1:18129',path='/company.amis.a/editor-app/editor-api/file?namespace=company.amis.a&path=%2Fpages%2Fhome.json'
const hash=text=>createHash('sha256').update(text).digest('hex')
const identity={subject:'actor',issuer:base,signatureVerified:true}
function evidence(name,checks,requests=[],controls=[]){
 return {id:'A-'+name,controls,storage:{},browser:{identities:[identity],controls,requests,
  checks:['production-login','canonical-editor',...checks].map(id=>({id,status:'passed',source:{path:'/company.amis.a/editor-app/editor'},observation:{}}))}}
}
function set(value,id,observation){value.browser.checks.find(row=>row.id===id).observation=observation}
test('exact URL method source and ordered response closure are mandatory',()=>{
 const request={method:'PUT',path,status:200,requestId:'request',documentId:'document'}
 const original={kind:'request',url:base+path,method:'PUT',requestId:'request',documentId:'document'}
 const reply={...original,kind:'http-response',status:200}
 checkP3RequestSource(request,[original,reply],base)
 for(const delta of [{path:'/other'},{method:'GET'},{documentId:'other'},{requestId:'other'},{status:403}])assert.throws(()=>checkP3RequestSource({...request,...delta},[original,reply],base))
 assert.throws(()=>checkP3RequestSource(request,[reply,original],base))
})
test('visual save requires actual submitted bytes matching independent storage',()=>{
 const text='{"type":"page","title":"changed"}'
 const value=evidence('visual-save-native-readback-and-runtime-render',['visual-save','native-readback','saved-runtime'],[{method:'PUT',status:200,submittedText:text}])
 value.storage.home={path:'/pages/home.json',text,sha256:hash(text)};set(value,'native-readback',{text});set(value,'saved-runtime',{text:'changed'})
 value.controls.push({action:'read-file',result:value.storage.home})
 assert.equal(checkP3CaseSemantics(value,()=>{}),true)
 for(const change of [copy=>delete copy.browser.requests[0].submittedText,copy=>copy.storage.home.text='other',copy=>copy.browser.checks.pop(),copy=>copy.browser.requests[0].status=403]){
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>{}))
 }
})
function denied(){
 const controls=[{action:'effects-before',result:{observationId:'one'}},{action:'effects-after',result:{observationId:'one',windowMs:30000,before:{hash:'same'},after:{hash:'same'},beforeHash:'same',samples:[{hash:'same',sources:{hash:'same'}},{hash:'same',sources:{hash:'same'}}]}}]
 return evidence('invalid-schema-save-has-no-delayed-effects',['invalid-json-root'],[{method:'PUT',status:400},{method:'PUT',status:400}],controls)
}
test('every refusal requires paired real thirty-second effects and exact status cardinality',()=>{
 assert.equal(checkP3CaseSemantics(denied(),()=>{}),true)
 for(const change of [copy=>{copy.controls=[];copy.browser.controls=[]},copy=>copy.controls[1].result.windowMs=29999,
  copy=>copy.controls[1].result.samples[1].hash='changed',copy=>copy.browser.requests.pop(),copy=>copy.browser.requests[0].status=403]){
  const copy=denied();change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>{}))
 }
})
test('peer concurrency requires raw collector exact source winner bytes and losing draft',()=>{
 const current='{"type":"page","title":"main"}',other='{"type":"page","title":"peer"}'
 const request={method:'PUT',path,status:412,requestId:'peer-put',documentId:'peer-doc',expectedStatuses:[412],submittedText:other}
 const original={id:'peer-original',kind:'request',method:'PUT',url:base+path,requestId:'peer-put',documentId:'peer-doc'}
 const login={id:'peer-login',kind:'request',method:'POST',url:base+'/oidc/login',requestId:'login',documentId:'login-doc'}
 const raw={integrity:[],events:[login,{...login,id:'logged-in',kind:'http-response',status:303},original,{...original,id:'peer-refusal',kind:'http-error',status:412}]}
 const peer={browser:true,peerId:'one',status:412,request,submittedText:other,draft:other,identity,collector:{path:'peer.json'}}
 const prepare={browser:true,peerId:'one',etag:'version'}
 const controls=[{action:'peer-prepare',result:prepare},{action:'peer-save',result:peer},{action:'read-file',result:{text:current,sha256:hash(current)}}]
 const value=evidence('two-sessions-conflict-preserves-losing-draft',['two-browser-save'],[
  {method:'GET',status:200,body:{etag:'version'}},{method:'PUT',status:200,submittedText:current}],controls)
 value.storage.home={path:'/pages/home.json',text:current,sha256:hash(current)}
 set(value,'two-browser-save',{peer,loserDraft:other,saved:{text:current,sha256:hash(current)}})
 assert.equal(checkP3CaseSemantics(value,()=>raw),true)
 for(const change of [copy=>copy.controls[0].result.etag='other',copy=>set(copy,'two-browser-save',{...copy.browser.checks.at(-1).observation,loserDraft:'lost'}),
  copy=>copy.storage.home.text=other,copy=>copy.controls[1].result.identity={...identity,subject:'forged'}]){
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>raw))
 }
 assert.throws(()=>checkP3CaseSemantics(value,()=>({...raw,events:raw.events.filter(row=>row.id!=='peer-original')})))
})
test('parent case requires actual read-only response and exact write denial',()=>{
 const value=denied();value.id='B-parent-file-is-readable-and-write-denied'
 value.browser.checks=['production-login','canonical-editor','parent-file'].map(id=>({id,status:'passed',source:{path:'/company.amis.a/editor-app/editor'},observation:{}}))
 value.browser.requests=[{method:'GET',status:200,path:'/company.amis.a/editor-app/editor-api/file?namespace=company.amis&path=%2Fpages%2Fhome.json',body:{canWrite:false}},{method:'PUT',status:403}]
 assert.equal(checkP3CaseSemantics(value,()=>{}),true)
 for(const change of [copy=>copy.browser.requests[0].body.canWrite=true,copy=>copy.browser.requests[1].status=200,copy=>copy.browser.checks.shift()]){
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>{}))
 }
})
test('revocation requires old refusal new login refusal unchanged refresh credentials and different account',()=>{
 const value=denied();value.id='B-revocation-refresh-logout-and-account-switch'
 value.browser.requests=[]
 value.browser.checks=['production-login','canonical-editor','before-revocation','real-revocation','revoked-file','revoked-relogin','real-refresh-refusal','logout-switch-account'].map(id=>({id,status:'passed',observation:{}}))
 set(value,'before-revocation',{status:200});set(value,'revoked-file',{status:401});set(value,'revoked-relogin',{status:403})
 const next={...identity,subject:'reader'};value.browser.identities.push(next);set(value,'logout-switch-account',{identity:next,file:{status:200}})
 value.controls.push({action:'revoke',result:{revoked:true}},{action:'refresh',result:{status:400,error:'invalid_grant',credentialsUnchanged:true,before:{epoch:1},after:{epoch:1}}})
 assert.equal(checkP3CaseSemantics(value,()=>{}),true)
 for(const change of [copy=>set(copy,'revoked-relogin',{status:200}),copy=>copy.controls.at(-1).result.after.epoch=2,
  copy=>set(copy,'logout-switch-account',{identity,file:{status:200}}),copy=>copy.controls.pop()]){
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>{}))
 }
})
