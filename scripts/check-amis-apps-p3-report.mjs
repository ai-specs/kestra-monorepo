import assert from 'node:assert/strict'
import {readFileSync, lstatSync, realpathSync} from 'node:fs'
import {join, sep, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {amisP3Cases} from './amis-apps-p3-cases.mjs'
import {p3ActorKey} from './amis-apps-p3-actors.mjs'
import {classifyP3Diagnostics,assertP3NativeCodeContent} from './amis-apps-p3-browser-driver.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
function read(root, ref) {
  assert(ref && typeof ref.path === 'string' && /^[A-Za-z0-9_.\/-]+$/.test(ref.path))
  assert(!ref.path.startsWith('/') && !ref.path.split('/').some(part => ['', '.', '..'].includes(part)))
  let path = root
  for (const part of ref.path.split('/')) { path = join(path, part); assert(!lstatSync(path).isSymbolicLink()) }
  assert(realpathSync(path).startsWith(root + sep)); assert(lstatSync(path).isFile())
  const bytes = readFileSync(path)
  assert.equal(hash(bytes), ref.sha256, 'P3 retained bytes differ')
  return JSON.parse(bytes)
}
const plans={
 'production-login-direct-editor-and-refresh':['refresh-canonical-editor'],
 'visual-save-native-readback-and-runtime-render':['visual-save','native-readback','saved-runtime'],
 'json-save-preserves-api-behavior-and-reloads':['json-save','native-readback','runtime-api-submit','editor-reload-readback'],
 'parent-file-is-readable-and-write-denied':['parent-file'],
 'target-substitution-and-csrf-denied-without-effects':['refused-targets-and-csrf'],
 'two-sessions-conflict-preserves-losing-draft':['two-browser-save'],
 'external-native-change-rejects-stale-editor':['stale-editor'],
 'invalid-schema-save-has-no-delayed-effects':['invalid-json-root'],
 'complete-list-filters-exact-file-read-scope':['file-tree-filter'],
 'readonly-account-opens-but-cannot-save':['read-only-editor'],
 'runtime-only-account-cannot-use-editor':['runtime-positive','management-denied'],
 'exact-file-update-does-not-authorize-other-file':['allowed-home-save','other-file-denied'],
 'revocation-refresh-logout-and-account-switch':['before-revocation','real-revocation','revoked-file','revoked-relogin','real-refresh-refusal','logout-switch-account'],
}
export function checkP3RequestSource(request,events,base){
 assert(request.requestId&&request.documentId&&typeof request.path==='string'&&request.path.startsWith('/')&&!request.path.startsWith('//'))
 const url=new URL(request.path,base);assert.equal(url.origin,base)
 const matches=events.filter(event=>event.kind==='request'&&event.requestId===request.requestId&&event.documentId===request.documentId&&event.method===request.method&&event.url===url.href)
 assert.equal(matches.length,1,'Exact original URL/method/source required')
 const original=matches[0]
 assert(events.some((event,index)=>index>events.indexOf(original)&&['http-response','http-error'].includes(event.kind)&&event.requestId===request.requestId&&event.documentId===request.documentId&&event.url===url.href&&event.method===request.method&&event.status===request.status),'Exact response closure required')
 return original
}
export function checkP3CaseSemantics(evidence,load){
 const browser=evidence.browser,name=evidence.id.slice(2),required=plans[name];assert(required,'Unknown fixed P3 behavior')
 const steps=['production-login',...(name==='runtime-only-account-cannot-use-editor'?[]:['canonical-editor']),...required]
 assert.deepEqual(browser.checks.map(check=>check.id),steps,'Exact ordered case checks required')
 for(const check of browser.checks)assert.equal(check.status,'passed')
 const step=id=>browser.checks.find(check=>check.id===id).observation
 const controls=action=>evidence.controls.filter(control=>control.action===action).map(control=>control.result)
 assert.deepEqual(evidence.controls,browser.controls,'Published controls must equal normalized browser controls')
 const primary=browser.identities[0],base=primary.issuer
 const storage=Object.values(evidence.storage)
 const saved=(text)=>{assert.equal(typeof text,'string');assert(storage.some(item=>item.text===text&&item.sha256===hash(text)),'Submitted bytes must equal independent native storage readback');return JSON.parse(text)}
 const puts=browser.requests.filter(request=>request.method==='PUT')
 const statuses=puts.map(request=>request.status)
 const deniedNames=new Set(['parent-file-is-readable-and-write-denied','target-substitution-and-csrf-denied-without-effects','external-native-change-rejects-stale-editor','invalid-schema-save-has-no-delayed-effects','readonly-account-opens-but-cannot-save','runtime-only-account-cannot-use-editor','exact-file-update-does-not-authorize-other-file','revocation-refresh-logout-and-account-switch'])
 if(deniedNames.has(name)){
  const before=controls('effects-before'),after=controls('effects-after');assert.equal(before.length,1);assert.equal(after.length,1)
  assert.equal(before[0].observationId,after[0].observationId);assert(after[0].windowMs>=30000&&after[0].samples.length>=2)
  assert.deepEqual(after[0].before,after[0].after)
  for(const sample of after[0].samples){assert.equal(sample.hash,after[0].beforeHash);assert.deepEqual(sample.sources,after[0].before)}
 }
 const requiredControls={
  'visual-save-native-readback-and-runtime-render':['read-file'],
  'json-save-preserves-api-behavior-and-reloads':['read-file'],
  'two-sessions-conflict-preserves-losing-draft':['peer-prepare','peer-save','read-file'],
  'external-native-change-rejects-stale-editor':['external-save','read-file'],
  'runtime-only-account-cannot-use-editor':['read-file'],
  'exact-file-update-does-not-authorize-other-file':['read-file'],
  'revocation-refresh-logout-and-account-switch':['revoke','refresh'],
 }[name]??[]
 for(const action of requiredControls)assert.equal(controls(action).length,1,'Missing or duplicate control '+action)
 if(name==='production-login-direct-editor-and-refresh'){assert.equal(step('refresh-canonical-editor').path,step('canonical-editor').path)}
 if(name==='visual-save-native-readback-and-runtime-render'||name==='json-save-preserves-api-behavior-and-reloads'){
  assert.deepEqual(statuses,[200]);const schema=saved(puts[0].submittedText)
  assert.equal(JSON.parse(step('native-readback').text).title,schema.title)
  if(name.startsWith('json-')){assert.equal(step('json-save').submitted,puts[0].submittedText);assert.deepEqual(schema.body,step('json-save').before.body)}
  else assert(step('saved-runtime').text.includes(schema.title))
 }
 if(name==='parent-file-is-readable-and-write-denied'){
  assert.deepEqual(statuses,[403])
  const value=step('parent-file'),opened=value.uiRead
  assert(opened?.requestId&&opened.documentId,'Exact related tree UI request source required')
  const bound=browser.requests.find(request=>request.requestId===opened.requestId&&request.documentId===opened.documentId&&request.path===opened.path&&request.status===200&&request.method==='GET');assert(bound)
  assert.deepEqual(bound.body,opened.body)
  assert.equal(typeof opened.responseText,'string');assert.equal(hash(opened.responseText),opened.responseSha256)
  assert.deepEqual(JSON.parse(opened.responseText),opened.body)
  assert.equal(bound.responseText,opened.responseText);assert.equal(bound.responseSha256,opened.responseSha256)
  const url=new URL(opened.path,base),parts=url.pathname.split('/'),target=url.searchParams.get('namespace'),flowNamespace=parts[1],sourcePath=url.searchParams.get('sourcePath'),targetPath=url.searchParams.get('path')
  assert.equal(url.pathname,`/${flowNamespace}/${parts[2]}/editor-api/related-file`)
  assert.deepEqual([...url.searchParams.keys()].sort(),['namespace','path','sourcePath'])
  assert(target&&flowNamespace.startsWith(target+'.'),'Related target must be a strict ancestor')
  assert.equal(sourcePath,value.sourcePath);assert.equal(targetPath,sourcePath)
  assert.equal(value.relatedControl,target+targetPath);assert.equal(value.namespaceDropdown,false)
  assert.equal(value.filesNamespace,flowNamespace)
  assert.equal(opened.body.readonly,true);assert.equal(opened.body.canWrite,false)
  assert.equal(opened.body.namespace,target);assert.equal(opened.body.path,targetPath)
  assert.equal(JSON.parse(value.sourceDraft).definitions?.editorParent?.$ref,'nsfile://'+targetPath)
  const source=storage.find(item=>item.namespace===flowNamespace&&item.path===sourcePath)
  assert(source&&source.sha256===hash(source.text),'Independently saved reference source required')
  assert.equal(JSON.parse(source.text).definitions?.editorParent?.$ref,'nsfile://'+targetPath)
  assertP3NativeCodeContent(value.sourceDraft,source.text)
  assert(value.opened.buttons.some(button=>button.text==='Save'&&button.disabled===true))
  assertP3NativeCodeContent(value.opened.draft,opened.body.text)
  const prefix=`/${flowNamespace}/${parts[2]}/editor-api/`
  const refusals=value.refusals;assert.equal(refusals.length,4)
  const expected=[['GET','file',targetPath],['GET','tree','/'],['GET','related-file',null],['PUT','file',targetPath]]
  for(const [index,request] of refusals.entries()){
   const [method,kind,path]=expected[index],refused=new URL(request.path,base)
   assert.equal(request.method,method);assert.equal(request.status,403)
   assert.equal(refused.pathname,prefix+kind);assert.equal(refused.searchParams.get('namespace'),target)
   assert.deepEqual([...refused.searchParams.keys()].sort(),kind==='related-file'?['namespace','path','sourcePath']:['namespace','path'])
   if(path!==null)assert.equal(refused.searchParams.get('path'),path)
   else{
    assert.equal(refused.searchParams.get('sourcePath'),sourcePath);assert.notEqual(refused.searchParams.get('path'),targetPath);assert(refused.searchParams.get('path'))
    const reference='nsfile://'+refused.searchParams.get('path')
    const references=node=>node&&typeof node==='object'&&(node.$ref===reference||Object.values(node).some(references))
    assert(!references(JSON.parse(source.text)),'Unreferenced target refusal must use a path absent from the saved references')
   }
   assert(browser.requests.some(actual=>actual.path===request.path&&actual.method===method&&actual.status===403),'Missing exact parent refusal')
  }
  assert(!browser.requests.some(request=>request.method==='GET'&&request.status===200&&['file','tree'].some(kind=>new URL(request.path,base).pathname===prefix+kind)&&new URL(request.path,base).searchParams.get('namespace')===target),'Direct parent file and tree reads must be denied')
 }
 if(name==='target-substitution-and-csrf-denied-without-effects')assert.deepEqual(statuses,[403,400,403])
 if(name==='invalid-schema-save-has-no-delayed-effects')assert.deepEqual(statuses,[400,400])
 if(name==='readonly-account-opens-but-cannot-save'){
  assert.deepEqual(statuses,[403]);assert.equal(browser.requests.find(request=>request.method==='GET'&&request.status===200)?.body.canWrite,false)
  const denied=step('read-only-editor').parentDenied;assert.equal(denied?.status,403)
  assert(denied.requestId&&denied.documentId,'Parent refusal original source required')
  const bound=browser.requests.filter(request=>request.method==='GET'&&request.status===403&&request.path===denied.path)
  assert.equal(bound.length,1,'Exact actual parent refusal required')
  assert.deepEqual(bound[0],denied,'Parent refusal must equal the recorded request')
  const current=browser.requests.find(request=>request.method==='GET'&&request.status===200)
  const currentUrl=new URL(current.path,base)
  const url=new URL(denied.path,base);assert(url.pathname.endsWith('/editor-api/related-file'));assert.equal(url.searchParams.get('sourcePath'),url.searchParams.get('path'))
  assert.equal(url.pathname,currentUrl.pathname.replace(/\/file$/,'/related-file'))
  assert.equal(url.searchParams.get('sourcePath'),currentUrl.searchParams.get('path'))
  assert.deepEqual([...url.searchParams.keys()].sort(),['namespace','path','sourcePath'])
  assert(url.pathname.split('/')[1].startsWith(url.searchParams.get('namespace')+'.'))
 }
 if(name==='runtime-only-account-cannot-use-editor'){assert(step('runtime-positive').text);assert.equal(step('management-denied').status,403)}
 if(name==='complete-list-filters-exact-file-read-scope'){
  const tree=step('file-tree-filter').tree;const paths=storage.map(item=>item.path);assert.equal(paths.length,2)
  assert.equal(tree.filter(item=>paths.includes(item.text)).length,1)
 }
 if(name==='exact-file-update-does-not-authorize-other-file'){
  assert.deepEqual(statuses,[200,403]);saved(puts[0].submittedText)
  assert.notEqual(new URL(puts[0].path,base).searchParams.get('path'),new URL(puts[1].path,base).searchParams.get('path'))
  assert.equal(browser.requests.find(request=>request.method==='GET'&&request.body?.canWrite===false)?.status,200)
 }
 if(name==='external-native-change-rejects-stale-editor'){
  assert.deepEqual(statuses,[412]);const value=step('stale-editor');assert.equal(value.draft,puts[0].submittedText)
  assert.equal(controls('external-save').length,1);saved(controls('external-save')[0].text)
 }
 if(name==='two-sessions-conflict-preserves-losing-draft'){
  const value=step('two-browser-save'),peer=value.peer,prepare=controls('peer-prepare'),peerSaved=controls('peer-save')
  assert.equal(prepare.length,1);assert.equal(peerSaved.length,1);assert.deepEqual(peerSaved[0],peer);assert.equal(peer.browser,true)
  assert.equal(peer.peerId,prepare[0].peerId);assert.equal(typeof prepare[0].etag,'string')
  const opened=browser.requests.find(request=>request.method==='GET'&&request.status===200&&request.body?.etag);assert(opened);assert.equal(opened.body.etag,prepare[0].etag)
  assert.equal(puts.length,1);assert.deepEqual([puts[0].status,peer.status].sort((left,right)=>left-right),[200,412])
  assert.equal(peer.request.status,peer.status);assert.equal(peer.request.submittedText,peer.submittedText)
  assert.equal(peer.identity.signatureVerified,true);assert.equal(peer.identity.issuer,base);assert.equal(peer.identity.subject,primary.subject)
  const collector=load(peer.collector);assert.deepEqual(collector.integrity,[]);checkP3RequestSource(peer.request,collector.events,base)
  if(peer.outcome){assert.equal(peer.outcome.checks.length,1);assert.equal(peer.outcome.checks[0].observation.draft,peer.draft)}
  const original=collector.events.find(event=>event.kind==='request'&&event.url===base+'/oidc/login'&&event.method==='POST');assert(original)
  assert(collector.events.some(event=>event.requestId===original.requestId&&event.documentId===original.documentId&&event.status===303))
  for(const request of peer.readRequests??[])checkP3RequestSource(request,collector.events,base)
  assert.deepEqual(classifyP3Diagnostics(collector,{base,requests:[...peer.readRequests??[],peer.request],browser:peer.outcome}).errors,[])
  const winner=puts[0].status===200?puts[0].submittedText:peer.submittedText
  const loser=puts[0].status===412?puts[0].submittedText:peer.submittedText
  assert.equal(value.loserDraft,loser);if(peer.status===412)assert.equal(peer.draft,loser)
  assert.equal(value.saved.sha256,hash(value.saved.text));assert.equal(controls('read-file')[0].text,winner)
  assert.equal(value.saved.text,winner);saved(winner)
 }
 if(name==='revocation-refresh-logout-and-account-switch'){
  assert.equal(step('before-revocation').status,200);assert.equal(controls('revoke').length,1);assert.equal(controls('revoke')[0].revoked,true)
  assert([401,403].includes(step('revoked-file').status));assert.equal(step('revoked-relogin').status,403)
  assert.equal(controls('refresh').length,1);assert.equal(controls('refresh')[0].status,400);assert.equal(controls('refresh')[0].error,'invalid_grant');assert.equal(controls('refresh')[0].credentialsUnchanged,true)
  assert.deepEqual(controls('refresh')[0].before,controls('refresh')[0].after)
  const switched=step('logout-switch-account');assert.notEqual(switched.identity.subject,primary.subject);assert.equal(switched.identity.signatureVerified,true);assert.equal(switched.file.status,200)
  assert(browser.identities.some(identity=>identity.subject===switched.identity.subject))
 }
 return true
}
export function validateAmisP3Report(report, inputs, {directory}) {
  const root = realpathSync(directory)
  assert.equal(report.schemaVersion, 1); assert.equal(report.stage, 'P3')
  assert.equal(report.completed, true); assert.equal(report.synthetic, false)
  assert.equal(report.identityTransport, 'production-oidc'); assert.deepEqual(report.inputs, inputs)
  assert.deepEqual(report.cases.map(row => row.id), amisP3Cases)
  assert.deepEqual(report.summary, {passed: 21, failed: 0, skipped: 0, notRun: 0})
  for (const row of report.cases) {
    assert.equal(row.status, 'passed'); assert.equal(row.evidence.length, 1)
    const evidence = read(root, row.evidence[0])
    assert.equal(evidence.id, row.id); assert.equal(evidence.synthetic, false)
    const browser = evidence.browser
    assert.equal(browser.completed, true); assert.equal(browser.synthetic, false)
    assert.equal(browser.id, row.id); assert.equal(browser.mode, row.id[0])
    assert(browser.checks.length && browser.checks.every(check => check.status === 'passed'))
    assert.equal(browser.productionLogin.credentialsSubmitted, true)
    assert.equal(browser.productionLogin.httpStatus, 303)
    const actor = p3ActorKey(row.id)
    const expectedSubject = actor === 'admin' ? 'amis-acceptance-manager' : actor === 'allow-a' ? 'amis-allow-a' : 'amis-' + actor
    assert.equal(browser.productionLogin.subject, expectedSubject)
    assert(browser.identities.length)
    assert.equal(browser.identities[0].subject, expectedSubject)
    for (const identity of browser.identities) {
      assert.equal(identity.signatureVerified, true); assert.deepEqual(identity.audiences, ['kestra-ui'])
      if (row.id[0] === 'B') { assert.equal(identity.applicationGroupId, 'main'); assert(Number.isSafeInteger(identity.authorizationVersion)) }
    }
    assert.deepEqual(browser.diagnostics.integrity, []); assert.deepEqual(browser.diagnostics.errors, [])
    const diagnostics = read(root, browser.diagnostics.finalEvidence)
    assert.deepEqual(diagnostics.integrity, [])
    const classified = classifyP3Diagnostics(diagnostics, {base: browser.identities[0].issuer, requests: browser.requests, browser})
    assert.deepEqual(classified.errors, [])
    assert.deepEqual(classified.classifications, browser.diagnostics.classifications)
    checkP3CaseSemantics(evidence,ref=>read(root,ref))
    for (const ref of browser.attachments ?? []) {
      assert(ref && /^[a-f0-9]{64}$/.test(ref.sha256))
      const path = join(root, ref.path)
      assert(realpathSync(path).startsWith(root + sep) && !lstatSync(path).isSymbolicLink())
      assert.equal(hash(readFileSync(path)), ref.sha256)
    }
    for (const request of browser.requests) {
      checkP3RequestSource(request,diagnostics.events,browser.identities[0].issuer)
    }
    for (const control of evidence.controls.filter(control => control.action === 'effects-after')) {
      const value = control.result
      assert(value.windowMs >= 30000 && value.samples.length >= 2)
      assert.deepEqual(value.before, value.after)
      for (const sample of value.samples) { assert.equal(sample.hash, value.beforeHash); assert.deepEqual(sample.sources, value.before) }
    }
    for (const value of Object.values(evidence.storage)) assert.equal(hash(Buffer.from(value.text)), value.sha256)
    const added = evidence.executionAfter.filter(id => !evidence.executionBefore.includes(id))
    assert.equal(added.length, row.id.endsWith('json-save-preserves-api-behavior-and-reloads') ? 1 : 0)
    assert.deepEqual(evidence.executions.map(execution => execution.id).sort(), added.sort())
    for (const execution of evidence.executions) {
      assert.equal(execution.namespace, 'company.amis.a'); assert.equal(execution.flowId, 'editor-app')
      assert.equal(execution.inputs.name, 'RootP3'); assert.equal(execution.state.current, 'SUCCESS')
    }
  }
  assert.equal(report.resources.ownerVerified, true); assert.equal(report.resources.cleaned, true)
  for (const key of ['containers', 'networks', 'volumes']) assert.equal(report.resources[key], 0)
  return report.summary
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [file, expected, directory] = process.argv.slice(2)
  console.log(validateAmisP3Report(JSON.parse(readFileSync(file)), JSON.parse(readFileSync(expected)), {directory}))
}
