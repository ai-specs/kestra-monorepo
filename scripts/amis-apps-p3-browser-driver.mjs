import {startP3WireCapture} from './amis-apps-p3-wire-body.mjs'
import {launchChromium} from './ci-toolchain/launch-chromium.mjs'
import assert from 'node:assert/strict'
import {classifyAccessControlDiagnostics} from './access-control-browser-diagnostics.mjs'
import {readFileSync,writeFileSync,mkdirSync,lstatSync,realpathSync,copyFileSync} from 'node:fs'
import {resolve,join,isAbsolute,relative,dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {execFileSync,spawn} from 'node:child_process'
import {createHash,randomBytes} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {createEgoApplicationProjectAdapter,createPlaywrightApplicationProjectAdapter} from './application-project-browser-adapters.mjs'
import {verifyP1UiIdentity,verifyP1CredentialSubmission} from './amis-apps-p1-browser-driver.mjs'
import {p2PrivateOptions,bindP2Requests} from './amis-apps-p2-browser-driver.mjs'
import {verifyAmisBrowserRuntime} from './amis-apps-browser-driver.mjs'
import {amisP3Cases} from './amis-apps-p3-cases.mjs'
import {p3EditorObservation,p3EditorReady,p3Control,p3FileRequest,openP3FileThroughUi,openP3CodeThroughUi,readP3EditorThroughUi,replaceP3CodeThroughUi} from './amis-apps-p3-browser.mjs'
import {assertP3NativeCodeContent} from './amis-apps-p3-browser.mjs'
export {assertP3NativeCodeContent} from './amis-apps-p3-browser.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const hash=value=>createHash('sha256').update(value).digest('hex')
export function canonicalP3OpenedSchema(value,businessData=false){
 if(Array.isArray(value))return value.map(item=>canonicalP3OpenedSchema(item,businessData))
 if(!value||typeof value!=='object')return value
 const result=Object.fromEntries(Object.entries(value).filter(([key,item])=>businessData||!(typeof value.type==='string'&&key==='id'&&typeof item==='string'&&item.startsWith('u:'))&&!(value.type==='form'&&key==='feat'&&item==='Insert')).map(([key,item])=>[key,canonicalP3OpenedSchema(item,businessData||key==='data')]))
 if(!businessData&&result.type==='page'&&result.body&&typeof result.body==='object'&&!Array.isArray(result.body))result.body=[result.body]
 if(!businessData&&result.type==='page'){
  if(result.asideResizor===false)delete result.asideResizor
  if(result.pullRefresh&&Object.keys(result.pullRefresh).length===1&&result.pullRefresh.disabled===true)delete result.pullRefresh
 }
 return result
}
export function bindP3Requests(requests,events,base){
 const used=new Set(),reserved=new Set(requests.filter(row=>row.requestId&&row.documentId).map(row=>row.requestId+'@'+row.documentId))
 return requests.map(value=>{
  const explicit=value.requestId!==undefined||value.documentId!==undefined
  if(explicit)assert(value.requestId&&value.documentId,'P3 exact browser source changed')
  const tagged=value.acceptanceRequestId&&events.filter(row=>row.kind==='request'&&row.acceptanceRequestId===value.acceptanceRequestId)
  if(tagged)assert.equal(tagged.length,1,'Unique tagged browser request required')
  const candidates=events.filter(event=>['http-response','http-error'].includes(event.kind)&&event.method===value.method&&event.url===base+value.path&&event.status===value.status&&(!tagged||event.requestId===tagged[0].requestId&&event.documentId===tagged[0].documentId)&&!used.has(event.requestId+'@'+event.documentId)
   &&(explicit?event.requestId===value.requestId&&event.documentId===value.documentId:!reserved.has(event.requestId+'@'+event.documentId)))
  assert(candidates.length,'P3 exact browser source changed')
  if(explicit)assert.equal(candidates.length,1,'P3 exact browser source changed')
  const response=candidates[0];assert(events.some(event=>event.kind==='request'&&event.method===value.method&&event.url===response.url&&event.requestId===response.requestId&&event.documentId===response.documentId),'P3 original request missing')
  used.add(response.requestId+'@'+response.documentId)
  return {...value,requestId:response.requestId,documentId:response.documentId}
 })
}
export function retainP3Evidence(report,directory){
 const references=[]
 function visit(value){
  if(Array.isArray(value))return value.map(visit)
  if(!value||typeof value!=='object')return value
  const item=Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,visit(entry)]))
  if(typeof item.path==='string'&&isAbsolute(item.path)&&(item.kind==='immutable-browser-diagnostics'||item.label&&item.createdAt)){
   const source=realpathSync(item.path);assert(source.startsWith(realpathSync(join(root,'.work'))+'/'));assert(!lstatSync(item.path).isSymbolicLink())
   const bytes=readFileSync(source),sha256=hash(bytes);if(item.sha256)assert.equal(item.sha256,sha256)
   const target=join(directory,'retained',sha256+(source.endsWith('.png')?'.png':'.json'));mkdirSync(dirname(target),{recursive:true});copyFileSync(source,target)
   item.path=relative(dirname(directory),target);item.sha256=sha256;references.push({path:item.path,sha256})
  }
  return item
 }
 const retained=visit(report);retained.attachments=[...new Map(references.map(item=>[item.path,item])).values()]
 return retained
}
const deadline=async(operation,ms=60000)=>{
 let timer
 try{return await Promise.race([operation(),new Promise((_done,reject)=>{timer=setTimeout(()=>reject(Error('P3 operation deadline exceeded')),ms)})])}
 finally{clearTimeout(timer)}
}
export function checkedP3Options(options){
 assert(amisP3Cases.includes(options.id),'Unknown fixed P3 case')
 assert(['A','B'].includes(options.deployment?.mode));assert(options.id.startsWith(options.deployment.mode+'-'))
 assert.equal(new URL(options.base).origin,options.base)
 const scenario=options.scenario
 assert(scenario&&/^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/.test(scenario.namespace))
 assert(/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(scenario.flowId))
 for(const path of [scenario.namespaceFile,scenario.otherNamespaceFile])assert(/^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.json$/.test(path),'Canonical namespace JSON file required')
 assert(/^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.html$/.test(scenario.htmlNamespaceFile),'Canonical namespace HTML file required')
 assert.notEqual(scenario.namespaceFile,scenario.otherNamespaceFile)
 assert(/^[A-Za-z0-9_-]+$/.test(scenario.pageId)&&/^[A-Za-z0-9_-]+$/.test(scenario.apiId))
 assert(!options.account&&!options.password&&!options.token,'Use privateFile for credentials')
 return options
}
export function classifyP3Diagnostics(diagnostics,{base,requests=[],browser}){
 assert.deepEqual(diagnostics.integrity,[],'Collector integrity failed')
 const events=diagnostics.events,classifications=[],errors=[]
 const shared=classifyAccessControlDiagnostics({events,base}).classifications
 const nativeDenials=new Set(shared.filter(row=>row.reason==='native-menu-management-capability-denial').map(row=>row.id))
 // Shared unload-cancellation classifications are proven with the full event
 // neighbourhood (navigation departure, same-frame checks) and are not
 // P3-native; they are adopted as-is so their events do not resurface as
 // unexplained errors.
 const sharedUnloadCancellation=new Set(['cancelled-read-on-document-unload','cancelled-denial-page-transient-read'])
 for(const row of shared)if(nativeDenials.has(row.id)
   ||sharedUnloadCancellation.has(row.reason)
   ||['native-menu-refused-response-body-cancelled','network-console-for-classified-request'].includes(row.reason)&&nativeDenials.has(row.evidence.responseEventId))
  classifications.push({id:row.id,kind:row.reason,...row.evidence})
 const same=(left,right)=>left.requestId===right.requestId&&left.documentId===right.documentId&&left.url===right.url
 const reopened=browser?.checks?.find(row=>row.id==='editor-reload-readback'&&row.status==='passed')?.observation
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const proof=reopened?.treeRead
  if(!proof||proof.requestId!==event.requestId||proof.documentId!==event.documentId||base+proof.path!==event.url)continue
  const response=events.find(row=>row.kind==='http-response'&&same(row,event)&&row.status===200)
  if(!response||!events.some(row=>row.kind==='request'&&same(row,event)&&row.method==='GET'))continue
  try{assert.equal(hash(proof.responseText),proof.responseSha256);assert.deepEqual(JSON.parse(proof.responseText),proof.body);assert(Array.isArray(proof.body)&&proof.body.length);for(const entry of proof.body)assert(reopened.tree.some(node=>node.text===entry.path||node.text==='▸ '+entry.path))}catch{continue}
  classifications.push({id:event.id,kind:'completed-tree-response-with-reopened-nodes',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id})
 }
 // A directory expansion is accepted only with its exact response bytes and rendered children.
 // HTTP 200 headers alone, or a different request for the same URL, are not completion evidence.
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const proof=browser?.treeReads?.find(row=>row.requestId===event.requestId&&row.documentId===event.documentId&&base+row.path===event.url)
  if(!proof)continue
  const response=events.find(row=>row.kind==='http-response'&&same(row,event)&&row.status===200)
  if(!response||!events.some(row=>row.kind==='request'&&same(row,event)))continue
  try{
   const url=new URL(event.url);assert(url.pathname.endsWith('/editor-api/tree'));assert(url.searchParams.get('path'))
   assert.equal(hash(proof.responseText),proof.responseSha256);assert.deepEqual(JSON.parse(proof.responseText),proof.body)
   assert(Array.isArray(proof.body)&&proof.body.length)
   if(url.searchParams.get('path')!=='/')assert(proof.tree.some(node=>node.text==='▸ '+url.searchParams.get('path')&&node.expanded==='true'))
   for(const entry of proof.body)assert(proof.tree.some(node=>node.text===(entry.directory?'▸ ':'')+entry.path))
  }catch{continue}
  classifications.push({id:event.id,kind:'completed-directory-response-with-rendered-children',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id})
 }
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const proof=browser?.checks?.filter(row=>['canonical-editor','logout-switch-account','other-file-denied','refresh-canonical-editor','editor-reload-readback'].includes(row.id)&&row.status==='passed').flatMap(row=>[row.observation?.initialFile,row.observation?.comparisonFile]).find(value=>value?.fileRead?.requestId===event.requestId&&value.fileRead.documentId===event.documentId)
  const read=proof?.fileRead
  if(!read||read.requestId!==event.requestId||read.documentId!==event.documentId||base+read.path!==event.url)continue
  const response=events.find(row=>row.kind==='http-response'&&same(row,event)&&row.status===200)
  if(!response||!events.some(row=>row.kind==='request'&&same(row,event)&&row.method==='GET'))continue
  try{assert.equal(hash(read.responseText),read.responseSha256);assert.deepEqual(JSON.parse(read.responseText),read.body);assertP3NativeCodeContent(proof.draft,read.body.text)}catch{continue}
  classifications.push({id:event.id,kind:'completed-initial-file-response-with-rendered-draft',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id})
 }
 const refreshCheck=browser?.checks?.find(row=>row.id==='refresh-canonical-editor'&&row.status==='passed'),refreshProof=refreshCheck?.observation
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const proof=refreshProof?.fileRead
  if(!proof||proof.requestId!==event.requestId||proof.documentId!==event.documentId||base+proof.path!==event.url||!Number.isFinite(refreshCheck.startedAt)||!Number.isFinite(refreshCheck.completedAt)||Date.parse(event.observedAt)<=refreshCheck.startedAt||Date.parse(event.observedAt)>=refreshCheck.completedAt)continue
  const response=events.find(row=>row.kind==='http-response'&&same(row,event)&&row.status===200)
  const original=events.find(row=>row.kind==='request'&&same(row,event)&&row.method==='GET')
  if(!response||!original||Date.parse(response.observedAt)>Date.parse(event.observedAt))continue
  try{assert.equal(hash(proof.responseText),proof.responseSha256);assert.deepEqual(JSON.parse(proof.responseText),proof.body);assertP3NativeCodeContent(refreshProof.after.draft,proof.body.text)}catch{continue}
  classifications.push({id:event.id,kind:'completed-file-response-with-copied-refresh',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id})
 }
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const url=new URL(event.url)
  if(url.origin!==base||!url.pathname.endsWith('/editor-api/tree')||url.searchParams.get('path')!=='/')continue
  if(url.searchParams.getAll('namespace').length!==1||url.searchParams.get('namespace')!==url.pathname.split('/')[1]||url.searchParams.getAll('path').length!==1||[...url.searchParams.keys()].some(key=>!['namespace','path'].includes(key)))continue
  const original=events.find(row=>row.kind==='request'&&same(row,event)&&row.method==='GET')
  const response=events.find(row=>row.kind==='http-response'&&same(row,event)&&row.status===200)
  const refreshed=browser?.checks?.find(row=>row.id==='refresh-canonical-editor'&&row.status==='passed')?.observation
  if(!original||!response||!refreshed?.after?.tree?.length||refreshed.after.buttons?.some(button=>button.text==='Reload'&&button.disabled))continue
  if(Date.parse(response.observedAt)>Date.parse(event.observedAt))continue
  classifications.push({id:event.id,kind:'completed-tree-response-with-rendered-refresh',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id})
 }
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const url=new URL(event.url)
  if(url.origin!==base||!url.pathname.endsWith('/editor-api/tree')||url.searchParams.get('path')!=='/')continue
  if(url.searchParams.getAll('namespace').length!==1||url.searchParams.get('namespace')!==url.pathname.split('/')[1]||url.searchParams.getAll('path').length!==1||[...url.searchParams.keys()].some(key=>!['namespace','path'].includes(key)))continue
  const original=events.find(row=>row.kind==='request'&&same(row,event)&&row.method==='GET')
  const response=events.find(row=>row.kind==='http-response'&&same(row,event)&&row.status===200)
  if(!original||!response||Date.parse(response.observedAt)>Date.parse(event.observedAt))continue
  const file=events.find(row=>row.kind==='http-response'&&row.documentId===event.documentId&&row.method==='GET'&&row.status===200&&new URL(row.url).pathname.endsWith('/editor-api/file')&&Date.parse(row.observedAt)>=Date.parse(event.observedAt))
  if(!file)continue
  classifications.push({id:event.id,kind:'completed-tree-response-with-editor-file-rendered',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id,fileResponseEventId:file.id})
 }
 for(const request of events.filter(event=>event.kind==='request'&&event.url.startsWith(base+'/')&&/\/(?:editor-api|apis)\//.test(new URL(event.url).pathname))){
  assert(request.requestId&&request.documentId)
  assert(events.some((event,index)=>index>events.indexOf(request)&&same(event,request)&&event.method===request.method&&['http-response','http-error','request-failed'].includes(event.kind)),'P3 business request lacks source-bound closure')
 }
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const request=requests.find(row=>same({...row,url:base+row.path},event)&&row.method==='GET'&&row.expectedStatuses?.includes(row.status)&&row.automaticRefusal)
  const response=request&&events.find(row=>row.kind==='http-error'&&same(row,event)&&row.status===request.status)
  if(!request||!response||!Number.isFinite(Date.parse(event.observedAt))||!Number.isFinite(Date.parse(response.observedAt))||Date.parse(response.observedAt)>Date.parse(event.observedAt))continue
  classifications.push({id:event.id,kind:'expected-refusal-followed-by-browser-abort',requestId:event.requestId,documentId:event.documentId,status:request.status,responseEventId:response.id})
 }
 for(const event of events){
  if(event.kind!=='http-error')continue
  const observed=requests.filter(row=>row.expectedStatuses?.includes(event.status)&&row.status===event.status&&row.method===event.method&&base+row.path===event.url&&row.requestId===event.requestId&&row.documentId===event.documentId)
  const original=events.find(row=>row.kind==='request'&&same(row,event)&&row.method===event.method)
  if(original&&observed.length===1)classifications.push({id:event.id,kind:'expected-exact-http',requestId:event.requestId,documentId:event.documentId,status:event.status})
 }
 for(const event of events.filter(row=>row.kind==='console-error')){
  const response=events.find(row=>row.kind==='http-error'&&same(row,event)&&classifications.some(item=>item.id===row.id))
  if(event.source==='network'&&response&&event.message.startsWith('Failed to load resource: the server responded with a status of '+response.status+' '))
   classifications.push({id:event.id,kind:'exact-network-console',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id})
 }
 const ids=new Set(classifications.map(row=>row.id))
 const refresh=browser?.checks?.find(row=>row.id==='refresh-canonical-editor'&&row.status==='passed')?.observation
 if(refresh?.before?.tree?.length&&refresh.after?.tree?.length&&refresh.before.path===refresh.after.path&&refresh.before.timeOrigin!==refresh.after.timeOrigin){
  const prefix=new URL(refresh.after.path,base).pathname.replace(/\/editor$/,'/editor-api/tree')
  for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.method==='GET'&&row.message==='net::ERR_ABORTED')){
   const url=new URL(event.url),at=Date.parse(event.observedAt)
   if(url.origin!==base||url.pathname!==prefix||url.searchParams.get('path')!=='/'||[...url.searchParams.keys()].some(key=>!['namespace','path'].includes(key))||!Number.isFinite(refresh.reloadStartedAt)||!Number.isFinite(refresh.completedAt)||at<refresh.reloadStartedAt||at>refresh.completedAt)continue
   const original=events.find(row=>row.kind==='request'&&same(row,event)&&row.method==='GET')
   const recovered=events.find(row=>row.kind==='http-response'&&row.url===event.url&&row.method==='GET'&&row.status===200&&row.documentId!==event.documentId&&Date.parse(row.observedAt)>=refresh.reloadStartedAt&&Date.parse(row.observedAt)<=refresh.completedAt)
   if(!original||original.documentUrl!==base+refresh.before.path||Date.parse(original.observedAt)>refresh.reloadStartedAt||!recovered)continue
   classifications.push({id:event.id,kind:'refresh-old-tree-recovered-in-new-document',requestId:event.requestId,documentId:event.documentId,recoveredRequestId:recovered.requestId,recoveredDocumentId:recovered.documentId});ids.add(event.id)
  }
 }
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
  const request=requests.find(row=>same({...row,url:base+row.path},event)&&row.method==='GET'&&row.status===200&&typeof row.body?.text==='string'&&typeof row.body?.canWrite==='boolean')
  const response=request&&events.find(row=>row.kind==='http-response'&&same(row,event)&&row.status===200)
  const saveRequest=requests.find(row=>row.method==='PUT'&&row.opened?.requestId===event.requestId&&row.opened?.documentId===event.documentId)
  const saveCheck=saveRequest&&browser?.checks?.find(row=>row.status==='passed'&&['visual-save','json-save','two-browser-save','stale-editor','allowed-home-save'].includes(row.id)&&row.startedAt<=saveRequest.saveStartedAt&&row.completedAt>=atTime(event))
  const check=saveCheck??browser?.checks?.find(row=>row.id==='two-browser-save'&&row.status==='passed'&&row.observation?.opened)??browser?.checks?.find(row=>row.id==='other-file-denied'&&row.status==='passed')
  const at=Date.parse(event.observedAt),received=Date.parse(response?.observedAt)
  if(!response||!check||![at,received,check.startedAt,check.completedAt].every(Number.isFinite)||received<check.startedAt||at<received||at>check.completedAt)continue
  if(check.id!=='other-file-denied'){
   const opened=saveRequest?.opened??check.observation.opened,saveStartedAt=saveRequest?.saveStartedAt??check.observation.saveStartedAt
   if(!Number.isFinite(opened.completedAt)||!Number.isFinite(saveStartedAt)||received>opened.completedAt||opened.completedAt>saveStartedAt)continue
   if(opened.requestId!==event.requestId||opened.documentId!==event.documentId||opened.path!==request.path||opened.etag!==request.body.etag)continue
   try{assertP3NativeCodeContent(opened.draft,request.body.text)}catch{continue}
  }
  classifications.push({id:event.id,kind:'post-response-browser-abort-with-parsed-file',requestId:event.requestId,documentId:event.documentId,responseEventId:response.id,completedCheck:check.id});ids.add(event.id)
 }
 for(const event of events.filter(row=>row.kind==='request-failed'&&row.cancelled===true&&row.message==='net::ERR_ABORTED'&&row.method==='PUT')){
  const request=requests.find(row=>same({...row,url:base+row.path},event)&&[200,412].includes(row.status))
  const response=request&&events.find(row=>['http-response','http-error'].includes(row.kind)&&same(row,event)&&row.status===request.status)
  const completed=browser?.checks?.find(row=>row.status==='passed'&&['two-browser-save','stale-editor','json-save','visual-save','allowed-home-save'].includes(row.id))
  if(!response||!completed)continue
  const proof=completed.observation
  const native=browser?.checks?.find(row=>row.id==='native-readback'&&row.status==='passed')?.observation
  const text=proof.saved?.text??proof.external?.text??proof.text??native?.text
  const draft=proof.loserDraft??proof.draft
  if(request.status===200&&text!==request.submittedText)continue
  if(request.status===412&&draft!==request.submittedText)continue
  const at=Date.parse(event.observedAt),received=Date.parse(response.observedAt)
  if(![at,received,completed.startedAt,completed.completedAt].every(Number.isFinite)||at<received||received<completed.startedAt||completed.completedAt<at)continue
  classifications.push({id:event.id,kind:'post-response-browser-abort-with-persisted-outcome',requestId:event.requestId,documentId:event.documentId,status:request.status,responseEventId:response.id,completedCheck:completed.id})
  ids.add(event.id)
 }
 for(const event of events)if(['http-error','request-failed','console-error','page-error','pageerror'].includes(event.kind)&&!ids.has(event.id))errors.push(event)
 return {classifications,errors}
}
function atTime(event){return Date.parse(event.observedAt)}
export function registerP3AutomaticRefusals(events,options){
 const prefix=`/${options.scenario.namespace}/${options.scenario.flowId}`
 const paths=options.id==='B-runtime-only-account-cannot-use-editor'
  ?new Set([prefix+'/editor-api/tree',prefix+'/editor-api/file'])
  :options.id==='B-revocation-refresh-logout-and-account-switch'?new Set([prefix+'/editor',prefix+'/editor-api/tree',prefix+'/editor-api/file']):new Set()
 const result=[]
 for(const event of events){
  if(event.kind!=='http-error'||event.method!=='GET'||![401,403].includes(event.status))continue
  const url=new URL(event.url);if(url.origin!==options.base||!paths.has(url.pathname))continue
  if(url.pathname.endsWith('/tree')){
   if(url.searchParams.getAll('namespace').length!==1||url.searchParams.get('namespace')!==options.scenario.namespace
     ||url.searchParams.getAll('path').length!==1||url.searchParams.get('path')!=='/'||[...url.searchParams.keys()].some(key=>!['namespace','path'].includes(key)))continue
  }else if(url.pathname.endsWith('/file')){
   if(url.searchParams.getAll('namespace').length!==1||url.searchParams.get('namespace')!==options.scenario.namespace
     ||url.searchParams.getAll('path').length!==1||url.searchParams.get('path')!==options.scenario.namespaceFile
     ||[...url.searchParams.keys()].some(key=>!['namespace','path'].includes(key)))continue
  }else if(url.search)continue
  const request=events.find(row=>row.kind==='request'&&row.requestId===event.requestId&&row.documentId===event.documentId&&row.url===event.url&&row.method==='GET')
  if(!request||!event.requestId||!event.documentId)continue
  const source=new URL(request.documentUrl??event.url)
  if(source.origin!==options.base||source.pathname!==prefix+'/editor')continue
  result.push({method:'GET',path:url.pathname+url.search,status:event.status,expectedStatuses:[event.status],requestId:event.requestId,documentId:event.documentId,
   automaticRefusal:{caseId:options.id,sourceDocument:source.pathname,requestEventId:request.id,responseEventId:event.id}})
 }
 return result
}
async function signedIdentity(page,kind,options,subject){
 const cookies=kind==='ego'?(await page.cdp('Network.getCookies',{urls:[options.base]})).cookies:await page.context().cookies(options.base)
 const tokens=cookies.filter(cookie=>cookie.name==='JWT');assert.equal(tokens.length,1,'Exactly one actual signed UI credential required')
 const response=await fetch(options.base+'/.well-known/openid-configuration',{signal:AbortSignal.timeout(10000)})
 assert.equal(response.status,200);const discovery=await response.json();assert.equal(discovery.issuer,options.base)
 const uri=new URL(discovery.jwks_uri);assert.equal(uri.origin,options.base);assert(!uri.username&&!uri.password&&!uri.hash)
 const keys=await fetch(uri,{signal:AbortSignal.timeout(10000)});assert.equal(keys.status,200)
 return verifyP1UiIdentity(tokens[0].value,{base:options.base,subject,mode:options.deployment.mode,jwks:await keys.json()})
}
function observation(){
 const visible=node=>Boolean(node?.getClientRects().length)&&getComputedStyle(node).visibility!=='hidden'
 return {path:location.pathname,timeOrigin:performance.timeOrigin,text:document.body?.innerText??'',
  login:visible(document.querySelector('input[name="password"]')),title:document.querySelector('h1')?.textContent,
  statuses:[...document.querySelectorAll('[role="status"]')].filter(visible).map(node=>node.textContent),
  draft:null}
}
async function login(adapter,options,account,verifyIdentity){
 await adapter.goto(options.base+'/oidc/logout')
 await adapter.goto(options.base+`/${options.scenario.namespace}/${options.scenario.flowId}/editor`)
 await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="username"]')))
 await adapter.fill('input[name="username"]',account.username);await adapter.fill('input[name="password"]',account.password)
 await adapter.click('button[type="submit"]')
 await adapter.waitForFunction(()=>!document.querySelector('input[name="password"]')&&Boolean(document.querySelector('#editor-bootstrap')||document.querySelector('button[data-testid="return-to-login"]')||document.body?.innerText.includes('Access denied')))
 const identity=await verifyIdentity(account.username)
 assert.equal(identity.subject,account.username);assert.equal(identity.issuer,options.base);assert.equal(identity.signatureVerified,true)
 return identity
}
async function click(adapter,text,kind){return adapter.click(await adapter.evaluate(p3Control,{text,kind}))}
const parsedFileReads=new WeakMap()
// Subscribe before login/navigation. Capture at response time, not after a
// later document may have replaced the editor. Never issue a replacement GET.
export function captureP3Bodies(page,base,{timeoutMs=45000}={}){
 const requests=new Map(),bodies=new Map()
 const onRequest=request=>{
  if(request.method()!=='GET'||!request.url().startsWith(base+'/'))return
  if(!/\/editor-api\/(file|tree)$/.test(new URL(request.url()).pathname))return
  if(request.frame()!==page.mainFrame())return
  const rows=requests.get(request.url())??[]
  rows.push(request);requests.set(request.url(),rows)
 }
 const onResponse=response=>{
  const request=response.request()
  if(!requests.get(response.url())?.includes(request)||response.status()!==200)return
  const pending=(async()=>{
   const failure=await response.finished()
   if(failure)throw failure
   return (await response.body()).toString('utf8')
  })()
  pending.catch(()=>{})
  bodies.set(request,pending)
 }
 page.on('request',onRequest);page.on('response',onResponse)
 return {
  async read(event,events){
   const rows=events.filter(r=>r.kind==='request'&&r.method==='GET'&&r.url===event.url)
   const matches=rows.filter(r=>r.documentId===event.documentId&&r.requestId===event.requestId)
   assert.equal(matches.length,1,'Unique original UI request required')
   const candidates=requests.get(event.url)??[]
   assert.equal(candidates.length,rows.length,'Ambiguous editor request history')
   const request=candidates[rows.indexOf(matches[0])]
   assert(bodies.has(request),'Missing original Playwright response')
   let timer
   try {
    return await Promise.race([bodies.get(request),new Promise((_,reject)=>{
     timer=setTimeout(()=>reject(Error('Original Playwright response body did not complete before the P3 deadline')),timeoutMs)
    })])
   }finally{clearTimeout(timer)}
  },
  dispose(){page.off('request',onRequest);page.off('response',onResponse);requests.clear();bodies.clear()}
 }
}
export async function readP3UiResponse(adapter,event,base){
 assert(event.kind==='http-response'&&event.method==='GET'&&event.status===200&&event.requestId&&event.documentId)
 const url=new URL(event.url);assert.equal(url.origin,base)
 let response
 if(adapter.playwrightBodies){
  const {events}=await adapter.diagnostics()
  const original=events.find(row=>row.kind==='request'&&row.method==='GET'&&row.requestId===event.requestId&&row.documentId===event.documentId&&row.url===event.url)
  response={body:(await adapter.p3Wire?.read(event,original)) ?? await adapter.playwrightBodies.read(event,events),base64Encoded:false}
 }else response=await adapter.responseBody(event.requestId)
 assert(typeof response.body==='string'&&typeof response.base64Encoded==='boolean','Actual UI response body required')
 const responseText=response.base64Encoded?Buffer.from(response.body,'base64').toString('utf8'):response.body
 const body=JSON.parse(responseText)
 return {method:'GET',path:url.pathname+url.search,status:event.status,requestId:event.requestId,documentId:event.documentId,
  expectedStatuses:[200],body,responseText,responseSha256:hash(responseText)}
}
export async function readP3ReopenedTree(adapter,event,base,diagnostics){
 assert(event?.kind==='http-response'&&event.method==='GET'&&event.status===200)
 const url=new URL(event.url)
 assert.equal(url.origin,base);assert(url.pathname.endsWith('/editor-api/tree'));assert.equal(url.searchParams.get('path'),'/')
 const state=await adapter.evaluate(p3EditorObservation)
 assert(state.tree?.length,'Reopened tree must contain actual rendered nodes')
 // A consumed streaming response can be released before CDP retains its body.
 // Do not issue a replacement GET or suppress its diagnostic. The source-bound
 // root-tree/file-render classifier must independently prove this cancellation.
 const same=row=>row.requestId===event.requestId&&row.documentId===event.documentId&&row.url===event.url&&row.method==='GET'
 const original=diagnostics.events.find(row=>row.kind==='request'&&same(row))
 const cancelled=original&&diagnostics.events.find(row=>row.kind==='request-failed'&&same(row)&&row.cancelled===true&&row.message==='net::ERR_ABORTED')
 if(cancelled)return {...state,treeReadUnavailable:{reason:'cancelled-stream-body-not-retained',requestId:event.requestId,documentId:event.documentId,responseEventId:event.id,failureEventId:cancelled.id}}
 const treeRead=await readP3UiResponse(adapter,event,base)
 return {...state,treeRead}
}
// Opening native code can start a font request after editor readiness and HTTP headers.
// Let the current document finish that work before reload or final evidence capture.
export async function p3EditorFontsReady() {
 // Monaco registers its font before the first icon layout starts the download.
 // fonts.ready can already be resolved at that point; explicitly load the face.
 const faces=[...document.fonts].filter(face=>face.family.replace(/["']/g,'')==='codicon')
 if(!faces.length)return false
 await document.fonts.load('16px codicon')
 await document.fonts.ready
 return faces.every(face=>face.status==='loaded')&&document.fonts.status==='loaded'
}
async function openFile(adapter,scenario,path=scenario.namespaceFile){
 if(path===scenario.namespaceFile){
  const opened=await openP3FileThroughUi(adapter,{pageId:scenario.pageId,path}),completedAt=Date.now()
  const diagnostics=await adapter.diagnostics(),urlPath=`/${scenario.namespace}/${scenario.flowId}/editor-api/file?`+new URLSearchParams({namespace:scenario.namespace,path})
  const responses=diagnostics.events.filter(event=>event.kind==='http-response'&&event.method==='GET'&&new URL(event.url).pathname+new URL(event.url).search===urlPath&&event.status===200)
  assert(responses.length>0,'Actual file read response required')
  const response=responses.at(-1),file=adapter.playwrightBodies?await readP3UiResponse(adapter,response,new URL(response.url).origin):await adapter.evaluate(p3FileRequest,{namespace:scenario.namespace,targetNamespace:scenario.namespace,flowId:scenario.flowId,path})
  assert.equal(file.status,200);assertP3NativeCodeContent(opened.observation.draft,file.body.text)
  const readRequest={method:'GET',path:urlPath,status:200,expectedStatuses:[200],requestId:response.requestId,documentId:response.documentId,body:file.body,responseText:file.responseText,responseSha256:file.responseSha256}
  parsedFileReads.set(adapter,{...readRequest,draft:opened.observation.draft,etag:file.body.etag,completedAt})
  return opened
 }
 const filesToggle=await adapter.evaluate(()=>[...document.querySelectorAll('.toolbar button')].find(node=>['Files','文件'].includes(node.textContent.trim())&&node.getAttribute('aria-expanded')==='false')?.textContent.trim()??null)
 if(filesToggle)await click(adapter,filesToggle)
 const segments=path.slice(1).split('/');let directory=''
 for(const segment of segments.slice(0,-1)){
  directory+='/'+segment
  await adapter.waitForFunction(target=>[...document.querySelectorAll('[role="treeitem"]')].some(node=>(node.getAttribute('aria-label')??node.textContent.trim())==='▸ '+target||(node.getAttribute('aria-label')??node.textContent.trim())===target),directory)
  const text=await adapter.evaluate(target=>{const nodes=[...document.querySelectorAll('[role="treeitem"]')].filter(node=>(node.getAttribute('aria-label')??node.textContent.trim())==='▸ '+target||(node.getAttribute('aria-label')??node.textContent.trim())===target);if(nodes.length!==1)throw Error('Unique actual tree directory required');return nodes[0].getAttribute('aria-label')??nodes[0].textContent.trim()},directory)
  await click(adapter,text,'tree')
  await adapter.waitForFunction(target=>[...document.querySelectorAll('[role="treeitem"]')].some(node=>(node.getAttribute('aria-label')??node.textContent.trim())==='▸ '+target&&node.getAttribute('aria-expanded')==='true'),directory)
  const diagnostics=await adapter.diagnostics(),urlPath=`/${scenario.namespace}/${scenario.flowId}/editor-api/tree?`+new URLSearchParams({namespace:scenario.namespace,path:directory})
  const event=diagnostics.events.filter(row=>row.kind==='http-response'&&row.method==='GET'&&row.status===200&&new URL(row.url).pathname+new URL(row.url).search===urlPath).at(-1)
  assert(event,'Actual directory expansion response required')
  const proof=await readP3UiResponse(adapter,event,new URL(event.url).origin)
  proof.tree=(await adapter.evaluate(p3EditorObservation)).tree
  adapter.p3TreeReads.push(proof)
 }
 await adapter.waitForFunction(target=>[...document.querySelectorAll('[role="treeitem"]')].some(node=>(node.getAttribute('aria-label')??node.textContent.trim())===target),path)
 const startedAt=Date.now()
 await click(adapter,path,'tree');await adapter.waitForFunction(target=>Boolean(document.querySelector('.toolbar strong')?.textContent.includes(target)&&document.querySelector('input[name="title"]')),path)
 await openP3CodeThroughUi(adapter)
 const state=await readP3EditorThroughUi(adapter);assert(state.draft)
 let comparisonFile
 if(adapter.p3Wire){
  const pathQuery=`/${scenario.namespace}/${scenario.flowId}/editor-api/file?`+new URLSearchParams({namespace:scenario.namespace,path})
  const {events}=await adapter.diagnostics()
  const event=events.filter(row=>row.kind==='http-response'&&row.method==='GET'&&row.status===200&&new URL(row.url).pathname+new URL(row.url).search===pathQuery&&atTime(row)>=startedAt).at(-1)
  assert(event,'Actual comparison file response required')
  const fileRead=await readP3UiResponse(adapter,event,new URL(event.url).origin)
  assertP3NativeCodeContent(state.draft,fileRead.body.text)
  comparisonFile={fileRead,draft:state.draft}
 }
 return {observation:state,schema:JSON.parse(state.draft),comparisonFile}
}
export async function openP3VisualThroughUi(adapter){
 const selector=await adapter.evaluate(()=>{
  const candidates=[...document.querySelectorAll('.editor-tab-icon')].filter(node=>node.querySelector('svg.icon-editor-outline')&&node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden')
  if(candidates.length!==1)throw Error('Unique visible native outline tab required')
  const parts=[]
  for(let node=candidates[0];node&&node!==document.documentElement;node=node.parentElement){
   const siblings=[...node.parentElement.children].filter(sibling=>sibling.tagName===node.tagName)
   parts.unshift(node.tagName.toLowerCase()+':nth-of-type('+(siblings.indexOf(node)+1)+')')
  }
  return 'html > '+parts.join(' > ')
 })
 await adapter.click(selector)
 await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="title"]')))
}
export function assertP3PeerDrafts(actualText,currentText,originalText){
 assertP3NativeCodeContent(actualText,originalText)
 assertP3NativeCodeContent(currentText,originalText)
}
export async function visualSubmissionDraft(adapter){
  await openP3CodeThroughUi(adapter)
  const submitted=(await readP3EditorThroughUi(adapter)).draft;assert.equal(JSON.parse(submitted).type,'page')
  await openP3VisualThroughUi(adapter)
  return submitted
}
async function actualPut(adapter,options,submitted,expectedStatuses=[200]){
 if(submitted===undefined)submitted=await visualSubmissionDraft(adapter)
 const before=await adapter.diagnostics(),seen=new Set(before.events.map(event=>event.id))
 await adapter.waitForFunction(p3EditorReady,{saveEnabled:true})
 const saveStartedAt=Date.now(),opened=parsedFileReads.get(adapter)
 await click(adapter,'Save')
 const end=Date.now()+20000
 while(Date.now()<end){
  const diagnostics=await adapter.diagnostics()
  const responses=diagnostics.events.filter(event=>!seen.has(event.id)&&['http-response','http-error'].includes(event.kind)&&event.method==='PUT'&&new URL(event.url).pathname===`/${options.scenario.namespace}/${options.scenario.flowId}/editor-api/file`)
  if(responses.length){assert.equal(responses.length,1,'One actual UI save required');const event=responses[0];return {method:'PUT',path:new URL(event.url).pathname+new URL(event.url).search,status:event.status,requestId:event.requestId,documentId:event.documentId,submittedText:submitted,expectedStatuses,...(opened?{opened,saveStartedAt}:{})}}
  await delay(25)
 }
 throw Error('Actual UI PUT response not observed')
}
export async function runP3AdapterCase(adapter,options,{account,switchAccount,onIdentity,control,record=async()=>{}}){
 checkedP3Options(options);assert.equal(typeof control,'function');assert.equal(typeof onIdentity,'function')
 const scenario=options.scenario,prefix=`/${scenario.namespace}/${scenario.flowId}`,editorPath=prefix+'/editor'
 const name=options.id.slice(2),title=options.changedTitle??'P3 root saved '+options.id
 const report={schemaVersion:1,scope:'root-production-browser',synthetic:false,id:options.id,mode:options.deployment.mode,completed:false,identities:[],checks:[],requests:[],controls:[],attachments:[]}
 const rpc=async(action,args={})=>{
  try{const result=await deadline(()=>control(action,{...args,caseId:options.id}),action==='effects-after'?45000:60000);report.controls.push({action,result});await record(report);return result}
  catch(error){if(error.peerEvidence){report.peerFailure=error.peerEvidence;await record(report)}throw error}
 }
 const step=async(id,operation)=>{
  const row={id,status:'running',startedAt:Date.now()};report.checks.push(row)
  try{row.source=await adapter.evaluate(observation);row.observation=await operation();row.status='passed';row.completedAt=Date.now();await record(report);return row.observation}
  catch(error){row.status='failed';row.error=String(error.message);report.failure={phase:id,message:row.error};throw error}
 }
 const request=async(input,status)=>{
  const acceptanceRequestId='root-ui-'+randomBytes(12).toString('hex')
  const value=await adapter.evaluate(p3FileRequest,{namespace:scenario.namespace,flowId:scenario.flowId,targetNamespace:scenario.namespace,path:scenario.namespaceFile,...input,acceptanceRequestId})
  report.requests.push({...value,acceptanceRequestId,expectedStatuses:Array.isArray(status)?status:[status]});assert((Array.isArray(status)?status:[status]).includes(value.status));return value
 }
 const effects=async(label,operation)=>{
  const before=await rpc('effects-before',{label});assert(before.observationId)
  try{return await operation()}finally{await rpc('effects-after',{observationId:before.observationId})}
 }
 const readback=async(path,expectedTitle)=>{
  const result=await rpc('read-file',{namespace:scenario.namespace,path});assert.equal(result.namespace,scenario.namespace);assert.equal(result.path,path)
  assert.equal(hash(result.text),result.sha256);assert.equal(JSON.parse(result.text).title,expectedTitle);return result
 }
 const jsonDraft=async(value)=>{const text=typeof value==='string'?value:JSON.stringify(value,null,2);return replaceP3CodeThroughUi(adapter,text)}
 const runtime=async(expectedTitle,submit=false)=>{
  await adapter.goto(options.base+prefix+'/'+scenario.pageId)
  await adapter.waitForFunction(value=>[...document.querySelectorAll('h1,h2,h3')].some(node=>node.textContent.trim()===value),expectedTitle)
  if(submit){
   const input=options.runtimeInputName??'name',value=options.runtimeInputValue??'P3-ROOT-API'
   await adapter.fill('input[name="'+input+'"]',value)
   const selector=await adapter.evaluate(()=>{const buttons=[...document.querySelectorAll('button')].filter(node=>node.getClientRects().length&&node.textContent.trim()==='Submit');if(buttons.length!==1)throw Error('One real AMIS submit required');return 'button[type="submit"]'})
   await adapter.click(selector);await adapter.waitForFunction(text=>document.body.innerText.includes(text),options.runtimeResultText??'Saved: '+value)
  }
  return adapter.evaluate(observation)
 }
 try{
  await step('production-login',async()=>{const identity=await login(adapter,options,account,onIdentity);report.identities.push(identity);return identity})
  if(name==='runtime-only-account-cannot-use-editor'){
   await step('runtime-positive',async()=>{await adapter.waitForFunction(p3EditorReady,{path:editorPath,title:'AMIS Editor'});const stored=await rpc('read-file',{namespace:scenario.namespace,path:scenario.namespaceFile});return runtime(JSON.parse(stored.text).title)})
   await step('management-denied',async()=>{await adapter.goto(options.base+editorPath);return effects('runtime-only',()=>request({},403))})
  }else{
   await step('canonical-editor',async()=>{
    await adapter.waitForFunction(p3EditorReady,{path:editorPath,title:'AMIS Editor'});
    const state=await adapter.evaluate(p3EditorObservation)
    if(adapter.p3Wire&&['target-substitution-and-csrf-denied-without-effects','invalid-schema-save-has-no-delayed-effects','readonly-account-opens-but-cannot-save','revocation-refresh-logout-and-account-switch','complete-list-filters-exact-file-read-scope'].includes(name)){
     const opened=await openFile(adapter,scenario)
     state.initialFile={fileRead:parsedFileReads.get(adapter),draft:opened.observation.draft}
    }
    return state
   })
   if(name==='complete-list-filters-exact-file-read-scope'){
    const toggle=await adapter.evaluate(()=>[...document.querySelectorAll('.toolbar button')].find(node=>node.textContent.trim()==='Files'&&node.getAttribute('aria-expanded')==='false')?.textContent.trim()??null)
    if(toggle)await click(adapter,toggle)
   }
   if(name==='production-login-direct-editor-and-refresh')await step('refresh-canonical-editor',async()=>{if(adapter.waitUntilIdle)await adapter.waitUntilIdle();await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="title"]'))&&[...document.querySelectorAll('.toolbar button')].some(node=>node.getAttribute('aria-label')==='Reload'&&!node.disabled));await click(adapter,'Files');await openP3CodeThroughUi(adapter);const before=await readP3EditorThroughUi(adapter);let initialFile;if(adapter.p3Wire){const {events}=await adapter.diagnostics();const event=events.filter(row=>row.kind==='http-response'&&row.method==='GET'&&row.status===200&&new URL(row.url).pathname===prefix+'/editor-api/file').at(-1);const fileRead=await readP3UiResponse(adapter,event,options.base);assertP3NativeCodeContent(before.draft,fileRead.body.text);initialFile={fileRead,draft:before.draft}}await adapter.waitForFunction(p3EditorFontsReady);const reloadStartedAt=Date.now();await adapter.reload();await adapter.waitForFunction(p3EditorReady,{path:editorPath,title:'AMIS Editor'});await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="title"]'))&&[...document.querySelectorAll('.toolbar button')].some(node=>node.getAttribute('aria-label')==='Reload'&&!node.disabled));if(adapter.waitUntilIdle)await adapter.waitUntilIdle();await click(adapter,'Files');await openP3CodeThroughUi(adapter);const after=await readP3EditorThroughUi(adapter);await adapter.waitForFunction(p3EditorFontsReady);const diagnostics=await adapter.diagnostics();const event=diagnostics.events.filter(row=>row.kind==='http-response'&&row.method==='GET'&&row.status===200&&new URL(row.url).pathname===prefix+'/editor-api/file').at(-1);const fileRead=await readP3UiResponse(adapter,event,options.base);assertP3NativeCodeContent(after.draft,fileRead.body.text);return {...after,before,after,fileRead,initialFile,reloadStartedAt,completedAt:Date.now()}})
   else if(name==='visual-save-native-readback-and-runtime-render'){
    await step('visual-save',async()=>{await openFile(adapter,scenario);await openP3VisualThroughUi(adapter);await adapter.waitForFunction(value=>[...document.querySelectorAll('h2')].some(node=>node.textContent.trim()===value),scenario.schema.title);await adapter.click('h2:text-is('+JSON.stringify(scenario.schema.title)+')');await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="title"]')));await adapter.fill('input[name="title"]',title);await adapter.press('input[name="title"]','Tab');await adapter.waitForFunction(value=>[...document.querySelectorAll('h1,h2,h3')].some(node=>node.textContent.trim()===value),title);await adapter.waitForFunction(p3EditorReady,{saveEnabled:true});const value=await actualPut(adapter,options);report.requests.push(value);assert.equal(value.status,200);await adapter.waitForFunction(p3EditorReady,{status:'Saved and read back'});return adapter.evaluate(p3EditorObservation)})
    await step('native-readback',()=>readback(scenario.namespaceFile,title));await step('saved-runtime',()=>runtime(title))
   }else if(name==='json-save-preserves-api-behavior-and-reloads'){
    await step('json-save',async()=>{const opened=await openFile(adapter,scenario);const schema={...opened.schema,title};const submitted=await jsonDraft(schema);const response=await actualPut(adapter,options,submitted);report.requests.push(response);assert.equal(response.status,200);await adapter.waitForFunction(p3EditorReady,{status:'Saved and read back'});const after=await readP3EditorThroughUi(adapter);assert.equal(JSON.parse(after.draft).title,title);return {submitted,before:opened.schema,after}})
    const stored=await step('native-readback',()=>readback(scenario.namespaceFile,title));assert.deepEqual(JSON.parse(stored.text).body,JSON.parse(report.checks.find(row=>row.id==='json-save').observation.submitted).body)
    await step('runtime-api-submit',()=>runtime(title,true));await step('editor-reload-readback',async()=>{await adapter.goto(options.base+editorPath);const opened=await openFile(adapter,scenario);const initialFile=adapter.p3Wire?{fileRead:parsedFileReads.get(adapter),draft:opened.observation.draft}:undefined;await click(adapter,'Files');const diagnostics=await adapter.diagnostics();const event=diagnostics.events.filter(row=>row.kind==='http-response'&&row.method==='GET'&&row.status===200&&new URL(row.url).pathname===prefix+'/editor-api/tree').at(-1);return {...await readP3ReopenedTree(adapter,event,options.base,diagnostics),initialFile}})
   }else if(name==='target-substitution-and-csrf-denied-without-effects'){
    await step('refused-targets-and-csrf',()=>effects('targets-csrf',async()=>{const opened=await request({},200);const body=JSON.stringify({...opened.body,text:undefined,type:'page',title});return [await request({targetNamespace:options.outsideNamespace??'outside.p3',method:'PUT',etag:opened.body.etag,body},403),await request({path:'/../escape.json',method:'PUT',etag:opened.body.etag,body},400),await request({method:'PUT',etag:opened.body.etag,body,csrf:false},403)]}))
   }else if(name==='two-sessions-conflict-preserves-losing-draft'){
    await step('two-browser-save',async()=>{const opened=await openFile(adapter,scenario),current=await request({},200);const peer=await rpc('peer-prepare',{namespace:scenario.namespace,path:scenario.namespaceFile,etag:current.body.etag,draft:opened.observation.draft});assert.equal(peer.browser,true);assert.equal(peer.etag,current.body.etag);const submitted=await jsonDraft({...opened.schema,title});const [response,other]=await Promise.all([actualPut(adapter,options,submitted,[200,412]),rpc('peer-save',{peerId:peer.peerId,title:title+' peer'})]);report.requests.push(response);assert.equal(other.browser,true);assert.deepEqual([response.status,other.status].sort((a,b)=>a-b),[200,412]);const state=await readP3EditorThroughUi(adapter);if(response.status===412)assert.equal(state.draft,submitted);else assert.equal(other.draft,other.submittedText);const stored=await rpc('read-file',{namespace:scenario.namespace,path:scenario.namespaceFile});assert.equal(stored.text,response.status===200?submitted:other.submittedText);assert.equal(hash(stored.text),stored.sha256);return {response,peer:other,loserDraft:response.status===412?state.draft:other.draft,saved:stored}})
   }else if(name==='external-native-change-rejects-stale-editor'){
    await step('stale-editor',async()=>{const opened=await openFile(adapter,scenario);const external=await rpc('external-save',{namespace:scenario.namespace,path:scenario.namespaceFile,text:JSON.stringify({...opened.schema,title:title+' external'})});const submitted=await jsonDraft({...opened.schema,title});return effects('stale-save',async()=>{const response=await actualPut(adapter,options,submitted,[412]);report.requests.push(response);assert.equal(response.status,412);const state=await readP3EditorThroughUi(adapter);assert.equal(state.draft,submitted);await readback(scenario.namespaceFile,title+' external');return {external,response,draft:state.draft}})})
   }else if(name==='invalid-schema-save-has-no-delayed-effects'){
    // A 200 response header does not mean the initial editor file body has been consumed.
    // Wait for the loaded document before issuing the negative requests and collecting diagnostics.
    await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="title"]'))
     && [...document.querySelectorAll('.toolbar button')].some(node=>node.getAttribute('aria-label')==='Reload'&&!node.disabled));
    await step('invalid-json-root',()=>effects('invalid-schema',async()=>{const opened=await request({},200);return [await request({method:'PUT',etag:opened.body.etag,body:'{"type":'},400),await request({method:'PUT',etag:opened.body.etag,body:'{"type":"form"}'},400)]}))
   }else if(name==='complete-list-filters-exact-file-read-scope'){
    await step('file-tree-filter',async()=>{const directory=scenario.namespaceFile.slice(0,scenario.namespaceFile.lastIndexOf('/'));const parts=directory.split('/').filter(Boolean);let target='';for(const part of parts){target+='/'+part;await adapter.waitForFunction(path=>[...document.querySelectorAll('[role="treeitem"]')].some(node=>(node.getAttribute('aria-label')??node.textContent.trim())==='▸ '+path),target);const startedAt=Date.now();await click(adapter,'▸ '+target,'tree');
     await adapter.waitForFunction(path=>[...document.querySelectorAll('[role="treeitem"]')].some(node=>(node.getAttribute('aria-label')??node.textContent.trim())==='▸ '+path&&node.getAttribute('aria-expanded')==='true'),target);
     const path=prefix+'/editor-api/tree?'+new URLSearchParams({namespace:scenario.namespace,path:target});
     const {events}=await adapter.diagnostics();const event=events.filter(row=>row.kind==='http-response'&&row.method==='GET'&&row.url===options.base+path&&row.status===200&&atTime(row)>=startedAt).at(-1);
     assert(event,'Actual directory expansion response required');
     const proof=await readP3UiResponse(adapter,event,options.base);proof.tree=(await adapter.evaluate(p3EditorObservation)).tree;adapter.p3TreeReads.push(proof)}await adapter.waitForFunction(path=>[...document.querySelectorAll('[role="treeitem"]')].some(node=>(node.getAttribute('aria-label')??node.textContent.trim())===path),scenario.namespaceFile);const state=await adapter.evaluate(p3EditorObservation);assert(state.tree.some(row=>row.text===scenario.namespaceFile));assert(!state.tree.some(row=>row.text===scenario.otherNamespaceFile));return state})
   }else if(name==='readonly-account-opens-but-cannot-save'){
    await step('read-only-editor',async()=>{const opened=await openFile(adapter,scenario),file=await request({},200);assert.equal(file.body.canWrite,false);assert(opened.observation.buttons.find(row=>row.text==='Save')?.disabled);return effects('readonly-save',async()=>({denied:await request({method:'PUT',etag:file.body.etag,body:JSON.stringify({...opened.schema,title})},403)}))})
   }else if(name==='exact-file-update-does-not-authorize-other-file'){
    await step('allowed-home-save',async()=>{const opened=await openFile(adapter,scenario);const submitted=await jsonDraft({...opened.schema,title});const response=await actualPut(adapter,options,submitted);report.requests.push(response);assert.equal(response.status,200);return readback(scenario.namespaceFile,title)})
    await step('other-file-denied',async()=>{await adapter.goto(options.base+editorPath);const initial=adapter.p3Wire?await openFile(adapter,scenario):null;const initialFile=initial?{fileRead:parsedFileReads.get(adapter),draft:initial.observation.draft}:null;const {comparisonFile}=await openFile(adapter,scenario,scenario.otherNamespaceFile);const other=await request({path:scenario.otherNamespaceFile},200);assert.equal(other.body.canWrite,false);const denied=await effects('other-file-save',()=>request({path:scenario.otherNamespaceFile,method:'PUT',etag:other.body.etag,body:JSON.stringify({...JSON.parse(other.body.text),title})},403));return initialFile?{...denied,initialFile,comparisonFile}:denied})
   }else if(name==='revocation-refresh-logout-and-account-switch'){
    if(adapter.waitUntilIdle)await adapter.waitUntilIdle()
    await step('before-revocation',()=>request({},200));await step('real-revocation',()=>rpc('revoke'))
    await step('revoked-file',()=>effects('revoked-file',()=>request({},[401,403])))
    await step('revoked-relogin',async()=>{const current=await login(adapter,options,account,onIdentity);report.identities.push(current);return request({},403)})
    await step('real-refresh-refusal',async()=>{const receipt=await rpc('refresh');assert.equal(receipt.status,options.expectedRefreshStatus??400);if(receipt.status===400)assert.equal(receipt.error,'invalid_grant');return receipt})
    await step('logout-switch-account',async()=>{assert(switchAccount,'Private switchAccount is required');const next=await login(adapter,options,switchAccount,onIdentity);assert.notEqual(next.subject,account.username);report.identities.push(next);await adapter.waitForFunction(()=>Boolean(document.querySelector('[role="treeitem"]')));const initialFile=adapter.p3Wire?await openFile(adapter,scenario):null;return {identity:next,file:await request({},200),...(initialFile?{initialFile:{fileRead:parsedFileReads.get(adapter),draft:initialFile.observation.draft}}:{})}})
   }else throw Error('Unimplemented fixed P3 case')
  }
  report.completed=true;await record(report);return report
 }catch(error){report.failure??={phase:'browser',message:String(error.message)};report.completed=false;try{report.failure.observation=await deadline(()=>adapter.evaluate(observation),2000);await adapter.captureFailure(error,'p3-case-failure')}catch{}await record(report);error.report=report;throw error}
}
function outputDirectory(options){
 assert(isAbsolute(options.outputDirectory)&&resolve(options.outputDirectory).startsWith(join(root,'.work')+'/'))
 mkdirSync(options.outputDirectory,{recursive:true,mode:0o700})
 assert(realpathSync(options.outputDirectory).startsWith(realpathSync(join(root,'.work'))+'/'))
}
  // Preserve exact bytes for a cancelled root-tree read before leaving the
  // document. The rendered nodes, not the HTTP header, corroborate the body.
async function observeRootTree(adapter,options){
   if(!adapter.p3Wire)return
   const {events}=await adapter.diagnostics()
   const nav=events.filter(row=>row.kind==='document-navigation').at(-1)
   for(const event of events.filter(row=>row.kind==='request-failed'&&row.documentId===nav?.documentId&&row.cancelled&&row.message==='net::ERR_ABORTED'&&row.method==='GET')){
    const url=new URL(event.url)
    if(url.origin!==options.base||!url.pathname.endsWith('/editor-api/tree')||url.searchParams.get('path')!=='/')continue
    const original=events.find(row=>row.kind==='request'&&row.requestId===event.requestId&&row.documentId===event.documentId&&row.url===event.url)
    const response=events.find(row=>row.kind==='http-response'&&row.requestId===event.requestId&&row.documentId===event.documentId&&row.url===event.url&&row.status===200)
    if(!response||await adapter.p3Wire.read(response,original)===null)continue
    if((adapter.p3TreeReads??=[]).some(row=>row.requestId===event.requestId&&row.documentId===event.documentId))continue
    const proof=await readP3UiResponse(adapter,response,options.base)
    const filesVisible=await adapter.evaluate(()=>[...document.querySelectorAll('.toolbar button')].some(node=>node.textContent.trim()==='Files'&&node.getAttribute('aria-expanded')==='true'))
    if(!filesVisible)await click(adapter,'Files')
    try{
     await adapter.waitForFunction(paths=>paths.every(path=>[...document.querySelectorAll('[role="treeitem"]')].some(node=>node.getClientRects().length&&(node.getAttribute('aria-label')??node.textContent.trim())===path)),proof.body.map(entry=>(entry.directory?'▸ ':'')+entry.path))
     proof.tree=(await adapter.evaluate(p3EditorObservation)).tree
     adapter.p3TreeReads.push(proof)
    }finally{if(!filesVisible)await click(adapter,'Files')}
   }
  }

export async function runAmisP3OnPage(page,options,kind,control){
 checkedP3Options(options);assert(['ego','playwright'].includes(kind));assert.equal(typeof control,'function')
 const privateValue=p2PrivateOptions(options.privateFile);assert(privateValue.account?.username&&privateValue.account.password)
 outputDirectory(options)
 const factory=kind==='ego'?createEgoApplicationProjectAdapter:createPlaywrightApplicationProjectAdapter
 const adapter=await factory(page,{artifactDirectory:join(options.outputDirectory,'screenshots'),diagnosticDirectory:join(options.outputDirectory,'diagnostics'),timeoutMs:45000,secrets:[privateValue.account.password,privateValue.switchAccount?.password].filter(Boolean)})
 adapter.p3TreeReads=[]
 let report={schemaVersion:1,scope:'root-production-browser',synthetic:false,id:options.id,completed:false,checks:[],requests:[],identities:[]},failure
 const save=value=>{report=value;writeFileSync(join(options.outputDirectory,'report.json'),JSON.stringify(retainP3Evidence(value,options.outputDirectory),null,2),{mode:0o600})}
 try{
  if(kind==='playwright'){adapter.p3Wire=await startP3WireCapture(page,options.base);adapter.playwrightBodies=captureP3Bodies(page,options.base)}
  else {
   await page.cdp('Network.enable',{maxTotalBufferSize:32*1024*1024,maxResourceBufferSize:2*1024*1024})
   adapter.responseBody=requestId=>page.cdp('Network.getResponseBody',{requestId})
  }
  adapter.waitUntilIdle=async()=>{
   const end=Date.now()+45000
   while(Date.now()<end){
    const {events}=await adapter.diagnostics()
   const pending=events.filter(event=>event.kind==='request'&&event.resourceType!=='Other'&&!new URL(event.url).pathname.includes('.worker-')&&event.url.startsWith(options.base+'/')&&/\/(?:editor-api|editor-assets|apis)\//.test(new URL(event.url).pathname)
     &&!events.some(response=>response.requestId===event.requestId&&response.documentId===event.documentId&&['http-response','http-error','request-failed'].includes(response.kind)))
    if(!pending.length)return
    await delay(100)
   }
   throw Error('Editor requests did not close before navigation or evidence capture')
  }
  const navigate=adapter.goto
  adapter.goto=async url=>{
   await adapter.waitUntilIdle()
   if(await adapter.evaluate(()=>Boolean(document.querySelector('#editor-bootstrap')))){
    await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="title"]'))||[...document.querySelectorAll('main [role="status"]')].some(node=>/40[13]|Forbidden|Unauthorized/.test(node.textContent)))
    await adapter.waitUntilIdle()
    await observeRootTree(adapter,options)
   }
   return navigate(url)
  }
  report=await runP3AdapterCase(adapter,options,{account:privateValue.account,switchAccount:privateValue.switchAccount,
   onIdentity:subject=>signedIdentity(page,kind,options,subject),control,record:save})
  await adapter.waitUntilIdle()
  await observeRootTree(adapter,options)
 }catch(error){failure=error;report=error.report??report;report.completed=false;report.failure??={phase:'driver',message:String(error.message)}}
 try{
  const raw=await adapter.diagnosticEvidenceReference(),diagnostics=JSON.parse(readFileSync(raw.path))
  assert.equal(diagnostics.events.length,raw.events)
  for(const put of [...report.requests])if(put.method==='PUT'&&put.opened&&!report.requests.some(row=>row.requestId===put.opened.requestId&&row.documentId===put.opened.documentId))report.requests.push({...put.opened})
  report.treeReads=adapter.p3TreeReads
  report.requests=bindP3Requests(report.requests,diagnostics.events,options.base)
  report.requests.push(...registerP3AutomaticRefusals(diagnostics.events,options).filter(row=>!report.requests.some(existing=>existing.requestId===row.requestId&&existing.documentId===row.documentId)))
  report.productionLogin=verifyP1CredentialSubmission(diagnostics.events,options.base,privateValue.account.username)
  report.diagnostics={integrity:diagnostics.integrity,...classifyP3Diagnostics(diagnostics,{base:options.base,requests:report.requests,browser:report}),finalEvidence:raw}
  report.attachments=adapter.artifactReferences()
  assert.deepEqual(report.diagnostics.errors,[],'Unexpected P3 browser errors retained')
 }catch(error){failure??=error;report.completed=false;report.failure??={phase:'diagnostics',message:String(error.message)}
  try{report.collector=await adapter.diagnosticEvidenceReference()}catch(capture){report.collectorFailure=String(capture.message)}
 }finally{try{save(report)}finally{adapter.playwrightBodies?.dispose();try{await adapter.p3Wire?.dispose()}finally{await adapter.dispose()}}}
 if(failure){failure.report=JSON.parse(readFileSync(join(options.outputDirectory,'report.json')));throw failure}
 return JSON.parse(readFileSync(join(options.outputDirectory,'report.json')))
}
async function runtimeCheck(options){
 checkedP3Options(options);p2PrivateOptions(options.privateFile);assert(['ego','playwright'].includes(options.driver));outputDirectory(options)
 await verifyAmisBrowserRuntime(options,async(command,args)=>{try{return {code:0,stdout:execFileSync(command,args,{encoding:'utf8',timeout:30000,maxBuffer:8000000})}}catch{return {code:1,stdout:''}}})
}
export async function runAmisP3BrowserDriver(options,control){
 await runtimeCheck(options);assert.equal(typeof control,'function')
 if(options.driver==='playwright'){
  assert(isAbsolute(options.playwrightModule));const {chromium}=await import(pathToFileURL(options.playwrightModule).href)
  const browser=await launchChromium(chromium, {headless:true});let context
  try{context=await browser.newContext({locale:'en-US'});return await runAmisP3OnPage(await context.newPage(),options,'playwright',control)}
  finally{await context?.close();await browser.close()}
 }
 assert(Number.isSafeInteger(options.spaceId)&&/^p[1-9][0-9]*$/.test(options.pageLabel))
 const {createServer}=await import('node:http'),secret=randomBytes(32).toString('hex')
 const server=createServer(async(req,res)=>{try{
  assert.equal(req.method,'POST');assert.equal(req.url,'/'+secret);let bytes=''
  for await(const chunk of req){bytes+=chunk;assert(Buffer.byteLength(bytes)<131072)}
  const value=JSON.parse(bytes);assert(allowedControls.has(value.action));assert.equal(value.args?.caseId,options.id)
  const result=await deadline(()=>control(value.action,value.args),value.action==='effects-after'?45000:60000)
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result))
 }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Parent P3 control failed',...(error.peerEvidence?{peerEvidence:error.peerEvidence}:{})}))}})
 await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes)})
 try{
  const file=join(options.outputDirectory,'driver-options.private.json');writeFileSync(file,JSON.stringify(options),{mode:0o600,flag:'wx'})
  const endpoint='http://127.0.0.1:'+server.address().port+'/'+secret
  await egoScript(`const fs=await import('node:fs');const {runAmisP3OnPage}=await import(${JSON.stringify(import.meta.url)});const o=JSON.parse(fs.readFileSync(${JSON.stringify(file)}));const spaces=await listTaskSpaces();if(!spaces.some(s=>s.id===o.spaceId&&s.ownership==='agent'))throw Error('Task-owned space required');const task=await taskSpace(o.spaceId);const control=async(action,args)=>{const response=await fetch(${JSON.stringify(endpoint)},{method:'POST',body:JSON.stringify({action,args}),signal:AbortSignal.timeout(65000)});const result=await response.json();if(response.status!==200)throw Object.assign(Error('Parent P3 control failed'),result.peerEvidence?{peerEvidence:result.peerEvidence}:{});return result};await runAmisP3OnPage(task.page(o.pageLabel),o,'ego',control);`)
  return JSON.parse(readFileSync(join(options.outputDirectory,'report.json')))
 }finally{await new Promise(yes=>server.close(yes))}
}
const allowedControls=new Set(['read-file','effects-before','effects-after','external-save','peer-prepare','peer-save','revoke','refresh'])
async function egoScript(source){
 await new Promise((yes,no)=>{
  const child=spawn('ego-browser',['nodejs'],{stdio:['pipe','ignore','ignore']});let forced
  const timer=setTimeout(()=>{child.kill('SIGTERM');forced=setTimeout(()=>child.kill('SIGKILL'),5000)},600000)
  child.once('error',error=>{clearTimeout(timer);clearTimeout(forced);no(error)})
  child.once('close',code=>{clearTimeout(timer);clearTimeout(forced);code===0?yes():no(Error('P3 Ego operation failed; inspect retained report'))})
  child.stdin.end(source)
 })
}
export function createP3PeerSession(adapter,options,account,onIdentity){
 let prepared,closed=false
 return {async control(action,args){
  assert(!closed,'Peer session is closed');assert.equal(args.caseId,options.id)
  try{
  if(action==='peer-prepare'){
   assert(!prepared,'Peer preparation cannot be reused');assert.equal(args.namespace,options.scenario.namespace);assert.equal(args.path,options.scenario.namespaceFile)
   assert.match(args.etag,/^"[a-f0-9]{64}"$/);assert.equal(JSON.parse(args.draft).type,'page')
   const startedAt=Date.now(),identity=await login(adapter,options,account,onIdentity)
   const opened=await openFile(adapter,options.scenario)
   const openedAt=parsedFileReads.get(adapter).completedAt,openingDiagnostics=await adapter.diagnostics()
   const path=`/${options.scenario.namespace}/${options.scenario.flowId}/editor-api/file?`+new URLSearchParams({namespace:args.namespace,path:args.path})
   const responses=openingDiagnostics.events.filter(event=>event.kind==='http-response'&&event.method==='GET'&&event.url===options.base+path&&event.status===200)
   const openingResponse=responses.find(event=>event.requestId===parsedFileReads.get(adapter).requestId)
   assert(openingResponse,'Exact actual UI file read required before peer preparation')
   const file=adapter.playwrightBodies?parsedFileReads.get(adapter):await adapter.evaluate(p3FileRequest,{namespace:args.namespace,targetNamespace:args.namespace,flowId:options.scenario.flowId,path:args.path})
   assert.equal(file.status,200);assert.equal(file.body.etag,args.etag)
   assertP3PeerDrafts(opened.observation.draft,args.draft,file.body.text)
   const readRequest={method:'GET',path,status:200,expectedStatuses:[200],requestId:openingResponse.requestId,documentId:openingResponse.documentId,body:file.body}
   prepared={peerId:randomBytes(12).toString('hex'),identity,opened,etag:args.etag,startedAt,readRequest,opening:{...readRequest,draft:opened.observation.draft,etag:file.body.etag,completedAt:openedAt}}
   return {browser:true,peerId:prepared.peerId,identity,etag:args.etag,draft:opened.observation.draft,collector:await adapter.diagnosticEvidenceReference()}
  }
  assert.equal(action,'peer-save');assert(prepared,'Peer prepare required');assert.equal(args.peerId,prepared.peerId)
  assert(typeof args.title==='string'&&args.title)
  const submittedText=await replaceP3CodeThroughUi(adapter,JSON.stringify({...prepared.opened.schema,title:args.title},null,2))
  const startedAt=Date.now(),response=await actualPut(adapter,options,submittedText,[200,412]);assert([200,412].includes(response.status))
  await adapter.waitForFunction(({status,title})=>{
   const node=document.querySelector('[role="status"]');if(status===412)return node?.textContent.includes('412')
   return node?.textContent.includes('Saved and read back')
  },{status:response.status,title:args.title})
  await observeRootTree(adapter,options)
  const state=await readP3EditorThroughUi(adapter),raw=await adapter.diagnosticEvidenceReference(),diagnostics=JSON.parse(readFileSync(raw.path))
  if(response.status===200)assert.equal(JSON.parse(state.draft).title,args.title)
  else assert.equal(state.draft,submittedText,'Peer conflict must retain the exact native code draft')
  const outcome={treeReads:adapter.p3TreeReads??[],checks:[{id:'two-browser-save',status:'passed',startedAt:prepared.startedAt,completedAt:Date.now(),observation:{draft:state.draft,opened:prepared.opening,saveStartedAt:startedAt}}]}
  const requests=bindP3Requests([prepared.readRequest,response],diagnostics.events,options.base),classified=classifyP3Diagnostics(diagnostics,{base:options.base,requests,browser:outcome})
  assert.deepEqual(classified.errors,[])
  const result={browser:true,peerId:prepared.peerId,status:response.status,request:requests[1],readRequests:[requests[0]],submittedText,draft:state.draft,identity:prepared.identity,
   productionLogin:verifyP1CredentialSubmission(diagnostics.events,options.base,account.username),collector:raw,diagnostics:classified,outcome}
  prepared=null;return result
  }catch(error){
   const evidence={browser:true,action,peerId:prepared?.peerId,failure:String(error.message)}
   try{evidence.observation=await adapter.evaluate(p3EditorObservation);await adapter.captureFailure(error,'p3-peer-failure');evidence.collector=await adapter.diagnosticEvidenceReference()}catch(capture){evidence.retentionFailure=String(capture.message)}
   error.peerEvidence=evidence;throw error
  }
 },async close(){closed=true;await adapter.dispose()}}
}
export async function createP3PeerBrowser(options){
 await runtimeCheck(options);const value=p2PrivateOptions(options.privateFile)
 if(options.driver==='playwright'){
  const {chromium}=await import(pathToFileURL(options.playwrightModule).href),browser=await launchChromium(chromium, {headless:true})
  const context=await browser.newContext({locale:'en-US'}),page=await context.newPage()
  const adapter=await createPlaywrightApplicationProjectAdapter(page,{artifactDirectory:join(options.outputDirectory,'screenshots'),diagnosticDirectory:join(options.outputDirectory,'diagnostics'),timeoutMs:45000,secrets:[value.account.password]})
  adapter.p3Wire=await startP3WireCapture(page,options.base)
  adapter.playwrightBodies=captureP3Bodies(page,options.base)
  const peer=createP3PeerSession(adapter,options,value.account,subject=>signedIdentity(page,'playwright',options,subject))
  return {control:peer.control,async close(){try{adapter.playwrightBodies.dispose();try{await adapter.p3Wire.dispose()}finally{await peer.close()}}finally{await context.close();await browser.close()}}}
 }
 assert(Number.isSafeInteger(options.spaceId)&&/^p[1-9][0-9]*$/.test(options.peerPageLabel??''),'Ego peer requires a separately allocated owned peerPageLabel')
 let prepared
 return {async control(action,args){
  assert.equal(args.caseId,options.id);assert(['peer-prepare','peer-save'].includes(action));if(action==='peer-save')assert(prepared)
  const input=join(options.outputDirectory,action+'.private.json');writeFileSync(input,JSON.stringify({options,args,prepared}),{mode:0o600,flag:'wx'})
  await egoScript(`const fs=await import('node:fs');const {runP3EgoPeerCommand}=await import(${JSON.stringify(import.meta.url)});const value=JSON.parse(fs.readFileSync(${JSON.stringify(input)}));const spaces=await listTaskSpaces();if(!spaces.some(s=>s.id===value.options.spaceId&&s.ownership==='agent'))throw Error('Owned peer space required');const task=await taskSpace(value.options.spaceId);await runP3EgoPeerCommand(task.page(value.options.peerPageLabel),value,${JSON.stringify(action)});`)
  const result=JSON.parse(readFileSync(join(options.outputDirectory,action+'.json')));if(result.peerEvidence)throw Object.assign(Error('Ego peer failed'),{peerEvidence:result.peerEvidence});if(action==='peer-prepare')prepared=result
  return result
 },async close(){}}
}
export async function runP3EgoPeerCommand(page,{options,args,prepared},action){
 const value=p2PrivateOptions(options.privateFile)
 const adapter=await createEgoApplicationProjectAdapter(page,{artifactDirectory:join(options.outputDirectory,'screenshots'),diagnosticDirectory:join(options.outputDirectory,'diagnostics'),timeoutMs:45000,secrets:[value.account.password]})
 try{
  let result
  if(action==='peer-prepare'){
   const peer=createP3PeerSession(adapter,options,value.account,subject=>signedIdentity(page,'ego',options,subject))
   result=await peer.control(action,args)
  }else{
   assert.equal(args.peerId,prepared.peerId)
   const identity=await signedIdentity(page,'ego',options,value.account.username);assert.equal(identity.subject,prepared.identity.subject)
   const current=await readP3EditorThroughUi(adapter);assert(current.draft)
   const submittedText=await replaceP3CodeThroughUi(adapter,JSON.stringify({...JSON.parse(current.draft),title:args.title},null,2))
   const response=await actualPut(adapter,options,submittedText,[200,412]);assert([200,412].includes(response.status))
   await adapter.waitForFunction(status=>document.querySelector('[role="status"]')?.textContent.includes(status===200?'Saved and read back':'412'),response.status)
   await observeRootTree(adapter,options)
  const state=await readP3EditorThroughUi(adapter),raw=await adapter.diagnosticEvidenceReference(),diagnostics=JSON.parse(readFileSync(raw.path))
   if(response.status===412)assert.equal(state.draft,submittedText,'Peer conflict must retain the exact native code draft')
   else assert.equal(JSON.parse(state.draft).title,args.title)
   const requests=bindP2Requests([response],diagnostics.events,options.base),classified=classifyP3Diagnostics(diagnostics,{base:options.base,requests});assert.deepEqual(classified.errors,[])
   result={browser:true,peerId:prepared.peerId,status:response.status,request:requests[0],submittedText,draft:state.draft,identity,collector:raw,prepareCollector:prepared.collector,diagnostics:classified}
  }
  writeFileSync(join(options.outputDirectory,action+'.json'),JSON.stringify(result),{mode:0o600})
 }catch(error){
  const peerEvidence=error.peerEvidence??{browser:true,action,failure:String(error.message)}
  try{peerEvidence.observation=await adapter.evaluate(p3EditorObservation);await adapter.captureFailure(error,'p3-ego-peer-failure');peerEvidence.collector=await adapter.diagnosticEvidenceReference()}catch(capture){peerEvidence.retentionFailure=String(capture.message)}
  writeFileSync(join(options.outputDirectory,action+'.json'),JSON.stringify({peerEvidence}),{mode:0o600})
 }finally{await adapter.dispose()}
}
