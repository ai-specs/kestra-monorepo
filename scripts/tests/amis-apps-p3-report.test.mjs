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
test('ordinary readonly account cannot gain parent read merely through the editor entry',()=>{
 const related='/company.amis.a/editor-app/editor-api/related-file?sourcePath=%2Fpages%2Fhome.json&namespace=company.amis&path=%2Fpages%2Fhome.json'
 const requests=[{method:'GET',path,status:200,body:{canWrite:false}},{method:'PUT',path,status:403},{method:'GET',path:related,status:403,requestId:'parent-denied',documentId:'editor-doc'}]
 const value=evidence('readonly-account-opens-but-cannot-save',['read-only-editor'],requests,denied().controls)
 value.id='B-readonly-account-opens-but-cannot-save';set(value,'read-only-editor',{parentDenied:requests[2]})
 assert.equal(checkP3CaseSemantics(value,()=>{}),true)
 for(const change of [copy=>delete copy.browser.checks.at(-1).observation.parentDenied,
  copy=>copy.browser.requests.pop(),
  copy=>copy.browser.checks.at(-1).observation.parentDenied={...copy.browser.checks.at(-1).observation.parentDenied,requestId:'forged'},
  copy=>{const refusal=copy.browser.checks.at(-1).observation.parentDenied;refusal.path=refusal.path.replace('/editor-app/','/other-flow/')},
  copy=>{const refusal=copy.browser.checks.at(-1).observation.parentDenied;refusal.path=refusal.path.replaceAll('%2Fpages%2Fhome.json','%2Fpages%2Fother.json')},
  copy=>copy.browser.checks.at(-1).observation.parentDenied.status=200,
  copy=>copy.browser.checks.at(-1).observation.parentDenied.path=related.replace('namespace=company.amis&','namespace=company2&')]){
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>{}))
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
  copy=>set(copy,'two-browser-save',{...copy.browser.checks.at(-1).observation,loserDraft:JSON.stringify(JSON.parse(other),null,2)}),
  copy=>copy.storage.home.text=other,copy=>copy.controls[1].result.identity={...identity,subject:'forged'}]){
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>raw))
 }
 assert.throws(()=>checkP3CaseSemantics(value,()=>({...raw,events:raw.events.filter(row=>row.id!=='peer-original')})))
})
function parentEvidence(){
 const value=denied();value.id='B-parent-file-is-readable-and-write-denied'
 value.browser.checks=['production-login','canonical-editor','parent-file'].map(id=>({id,status:'passed',source:{path:'/company.amis.a/editor-app/editor'},observation:{}}))
 const sourcePath='/pages/home.json',namespace='company.amis',prefix='/company.amis.a/editor-app/editor-api/'
 const url=(kind,path)=>prefix+kind+'?'+new URLSearchParams({...(kind==='related-file'?{sourcePath}:{}),namespace,path})
 const text=JSON.stringify({type:'page',title:'parent'}),source=JSON.stringify({type:'page',definitions:{editorParent:{$ref:'nsfile://'+sourcePath}}})
 const uiRead={method:'GET',status:200,path:url('related-file',sourcePath),requestId:'related-ui',documentId:'editor-document',body:{namespace,path:sourcePath,readonly:true,canWrite:false,text}}
 uiRead.responseText=JSON.stringify(uiRead.body);uiRead.responseSha256=hash(uiRead.responseText)
 const refusals=[{method:'GET',path:url('file',sourcePath)},{method:'GET',path:url('tree','/')},{method:'GET',path:url('related-file','/pages/other.json')},{method:'PUT',path:url('file',sourcePath)}].map(row=>({...row,status:403}))
 value.browser.requests=[uiRead,...refusals]
 value.storage.home={namespace:'company.amis.a',path:sourcePath,text:source,sha256:hash(source)}
 set(value,'parent-file',{sourcePath,sourceDraft:source,relatedControl:namespace+sourcePath,namespaceDropdown:false,filesNamespace:'company.amis.a',uiRead,refusals,opened:{draft:text,buttons:[{text:'Save',disabled:true}]}})
 return value
}
test('parent case requires explicit saved reference exact related UI read and four exact refusals',()=>{
 const value=parentEvidence()
 assert.equal(checkP3CaseSemantics(value,()=>{}),true)
 for(const change of [copy=>copy.browser.requests[0].body.canWrite=true,copy=>copy.browser.requests[1].status=200,copy=>copy.browser.checks.shift(),
  copy=>copy.browser.checks.at(-1).observation.namespaceDropdown=true,
  copy=>copy.browser.checks.at(-1).observation.filesNamespace='company.amis',
  copy=>copy.browser.checks.at(-1).observation.opened.buttons[0].disabled=false,
  copy=>copy.browser.checks.at(-1).observation.opened.draft='{"type":"page","title":"different"}',
  copy=>delete copy.browser.requests[0].responseText,
  copy=>copy.browser.requests[0].body.canWrite=true,
  copy=>copy.browser.requests[0].responseSha256='0'.repeat(64),
  copy=>{const observation=copy.browser.checks.at(-1).observation;observation.uiRead={...observation.uiRead,requestId:'other'}},
  copy=>copy.browser.checks.at(-1).observation.refusals.pop(),
  copy=>{copy.storage.home.text='{"type":"page"}';copy.storage.home.sha256=hash(copy.storage.home.text)},
  copy=>copy.browser.checks.at(-1).observation.sourceDraft='{"type":"page"}',
  copy=>{copy.browser.requests[0].path=copy.browser.requests[0].path.replace('sourcePath=%2Fpages%2Fhome.json','sourcePath=%2Fpages%2Fother.json')},
  copy=>copy.browser.requests[0].path+='&sourcePath=%2Fpages%2Fhome.json',
  copy=>{copy.browser.requests[0].path=copy.browser.requests[0].path.replace('namespace=company.amis&','namespace=company.amis.a&')},
  copy=>{copy.browser.requests[3].path=copy.browser.requests[3].path.replace('%2Fpages%2Fother.json','%2Fpages%2Fhome.json')},
 ]){
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkP3CaseSemantics(copy,()=>{}))
 }
})
test('old direct parent GET success cannot satisfy related-file acceptance',()=>{
 const value=parentEvidence()
 value.browser.requests[0].path=value.browser.requests[0].path.replace('related-file?sourcePath=%2Fpages%2Fhome.json&','file?')
 assert.throws(()=>checkP3CaseSemantics(value,()=>{}))
 const extra=parentEvidence()
 extra.browser.requests.push({...extra.browser.requests[2],status:200})
 assert.throws(()=>checkP3CaseSemantics(extra,()=>{}))
 const referenced=parentEvidence(),schema=JSON.parse(referenced.storage.home.text)
 schema.definitions.alsoReferenced={$ref:'nsfile:///pages/other.json'}
 referenced.storage.home.text=JSON.stringify(schema);referenced.storage.home.sha256=hash(referenced.storage.home.text)
 referenced.browser.checks.at(-1).observation.sourceDraft=referenced.storage.home.text
 assert.throws(()=>checkP3CaseSemantics(referenced,()=>{}),/absent from the saved references/)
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
