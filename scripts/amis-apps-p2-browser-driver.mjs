import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,realpathSync,lstatSync} from 'node:fs'
import {resolve,join,isAbsolute} from 'node:path'
import {execFileSync,spawn} from 'node:child_process'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {createEgoApplicationProjectAdapter,createPlaywrightApplicationProjectAdapter} from './application-project-browser-adapters.mjs'
import {verifyAmisBrowserRuntime} from './amis-apps-browser-driver.mjs'
import {verifyP1UiIdentity,verifyP1CredentialSubmission,retainP1BrowserEvidence} from './amis-apps-p1-browser-driver.mjs'
import {runAmisP2BrowserCase} from './amis-apps-p2-browser.mjs'
import {verifyP2RestartReceipt} from './run-amis-apps-p2.mjs'
const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
export function p2PrivateOptions(file) {
 assert(isAbsolute(file));const actual=realpathSync(file)
 assert(actual.startsWith(realpathSync(join(root,'.work'))+'/')&&!lstatSync(file).isSymbolicLink())
 const stat=lstatSync(file);assert(stat.isFile()&&stat.uid===process.getuid());assert.equal(stat.mode&0o777,0o600)
 return JSON.parse(readFileSync(file))
}
export function classifyP2Diagnostics(diagnostics,{base,requests,browser}) {
 assert.deepEqual(diagnostics.integrity,[],'Immutable collector integrity failed')
 const classifications=[],errors=[],events=diagnostics.events
 const same=(a,b)=>a.requestId===b.requestId&&a.documentId===b.documentId&&a.url===b.url
 for(const request of events.filter(e=>e.kind==='request')){
  const url=new URL(request.url)
  if(url.origin!==base||!/^\/company\.amis\.[ab]\/[^/]+\/apis\//.test(url.pathname))continue
  assert(request.requestId&&request.documentId,'API request source identity absent')
  assert(events.some((event,index)=>index>events.indexOf(request)&&['http-response','http-error','request-failed'].includes(event.kind)&&same(event,request)&&event.method===request.method),'API response closure missing')
 }
 const original=event=>events.find(e=>e.kind==='request'&&same(e,event)&&e.method===event.method)
 const add=(event,kind,proof={})=>{assert(typeof event.id==='string'&&event.id);return classifications.push({id:event.id,kind,requestId:event.requestId,documentId:event.documentId,...proof})}
 const name=browser?.id?.slice(2),prefix=browser?.checks.find(r=>r.id==='canonical-home')?.observation?.path?.replace(/\/pages\/home$/,'')
 for(const event of events){
  if(event.kind==='http-error'){
   const expected=requests.filter(r=>r.status>=400&&r.method===event.method&&base+r.path===event.url&&r.requestId===event.requestId&&r.documentId===event.documentId)
   if(original(event)&&expected.length===1&&expected[0].status===event.status){add(event,'expected-exact-http',{status:event.status});continue}
   const bound=prefix&&['alpha','beta'].some(api=>event.url.startsWith(base+prefix+'/apis/'+api+'/executions/')&&browser.executionIds.includes(event.url.split('/').at(-1)))
   if(original(event)&&bound&&event.method==='GET'&&event.status===409&&['missing-and-invalid-output-fail-closed','flow-revision-change-rejects-stale-page-and-poll'].includes(name)){add(event,'expected-current-declaration-result-refusal',{status:409});continue}
   if(original(event)&&browser?.id==='B-refusal-and-revocation-have-no-delayed-effects'&&event.method==='GET'&&event.status===403&&event.url===base+prefix+'/pages/home'&&browser.identities.some(i=>['amis-entry-only','amis-zero-grant'].includes(i.subject))){add(event,'ordinary-account-page-refusal',{status:403});continue}
  }
  if(name==='restart-reloads-declarations-and-confirmed-executions'&&event.kind==='request-failed'&&event.method==='GET'&&event.resourceType==='Fetch'&&event.cancelled===false&&event.message==='net::ERR_EMPTY_RESPONSE'&&prefix){
   // Collector observedAt is an ISO wall-clock time, shared by both adapters.
   // An existing poll may precede the restart command. Bound its creation to
   // this case's original submissions, and the failure to the command window.
   let proof
   try{
    const step=browser.checks.find(row=>row.id==='owned-jvm-restart'&&row.status==='passed'),receipt=verifyP2RestartReceipt(step?.observation?.receipt)
    const deployment=browser.restartDeployment;assert(deployment)
    assert.equal(receipt.before.containerId,deployment.hostContainerId);assert.equal(receipt.before.owner,deployment.owner);assert.equal(receipt.before.imageId,deployment.imageId)
    assert.equal(step.observation.hostContainerId,receipt.before.containerId);assert.equal(step.observation.restarted,true)
    assert(step.startedAt<=receipt.startedAt&&receipt.completedAt<=step.completedAt)
    const submitted=browser.checks.find(row=>row.id==='explicit-submissions'&&row.status==='passed'),confirmed=browser.checks.find(row=>row.id==='confirmed-original-executions'&&row.status==='passed')
    assert(submitted?.startedAt>0&&submitted.startedAt<=receipt.startedAt&&confirmed.completedAt<=step.startedAt)
    const request=original(event),index=events.indexOf(event),at=value=>Date.parse(value.observedAt)
    assert(request?.frameId&&request.documentId&&request.documentUrl===base+prefix+'/pages/home'&&step.source.url===request.documentUrl)
    assert(request.documentId===event.documentId&&event.documentUrl===request.documentUrl)
    assert(events.indexOf(request)<index&&submitted.startedAt<=at(request)&&at(request)<=at(event))
    assert(receipt.startedAt<=at(event)&&at(event)<=receipt.completedAt)
    const session=confirmed.observation.filter(row=>event.url===base+row.value.executionUrl)
    assert.equal(session.length,1);const executionId=session[0].value.executionId
    assert(browser.executionIds.includes(executionId)&&receipt.executions.some(row=>row.id===executionId))
    assert(['alpha','beta'].some(api=>event.url===base+prefix+'/apis/'+api+'/executions/'+executionId&&session[0].value.apiUrl===prefix+'/apis/'+api))
    assert.deepEqual(receipt.executions.map(row=>row.id).sort(),confirmed.observation.map(row=>row.value.executionId).sort())
    const reload=browser.checks.find(row=>row.id==='reload-without-post'&&row.status==='passed')
    assert(reload.startedAt>=step.completedAt&&reload.source.url===request.documentUrl&&reload.observation.timeOrigin>step.source.timeOrigin)
    const next=events.find((row,i)=>i>index&&row.kind==='document-navigation'&&row.documentId!==event.documentId&&row.frameId===request.frameId&&row.url===request.documentUrl&&receipt.completedAt<=at(row)&&at(row)<=reload.completedAt)
    assert(next)
    const recoveryRequests=events.filter((row,i)=>i>events.indexOf(next)&&row.kind==='request'&&row.method==='GET'&&row.url===event.url&&row.documentId===next.documentId&&row.frameId===request.frameId&&at(row)>=at(next))
    const recovered=events.find((row,i)=>row.kind==='http-response'&&row.method==='GET'&&row.status===200&&row.url===event.url&&row.documentId===next.documentId&&recoveryRequests.some(request=>same(request,row)&&events.indexOf(request)<i&&at(request)<=at(row))&&at(row)>=receipt.completedAt)
    assert(recovered)
    proof={requestEventId:request.id,restartContainerId:receipt.before.containerId,restartStartedAt:receipt.startedAt,restartCompletedAt:receipt.completedAt,navigationEventId:next.id,recoveryResponseEventId:recovered.id}
   }catch{ /* Missing or mismatched evidence remains an unclassified failure. */ }
   if(proof){
    add(event,'owned-restart-window-original-poll-empty-response-recovered',proof)
    for(const console of events.filter(row=>row.kind==='console-error'&&same(row,event)&&row.source==='network'&&row.message==='Failed to load resource: net::ERR_EMPTY_RESPONSE'&&Date.parse(row.observedAt)>=proof.restartStartedAt&&Date.parse(row.observedAt)<=proof.restartCompletedAt))add(console,'network-console-bound-to-receipted-restart-failure',{...proof,failureEventId:event.id})
    continue
   }
  }
  if(event.kind==='request-failed'&&original(event)&&event.method==='GET'&&event.resourceType==='Fetch'&&event.cancelled===true&&event.message==='net::ERR_ABORTED'&&prefix){
   const request=original(event),index=events.indexOf(event),sourcePath=new URL(request.documentUrl??base).pathname
   const exact=event.url===base+prefix+'/schemas/home'||['alpha','beta'].some(api=>event.url.startsWith(base+prefix+'/apis/'+api+'/executions/')&&browser.executionIds.includes(event.url.split('/').at(-1)))
   if(exact&&sourcePath===prefix+'/pages/home'){
    const reload=browser.checks.find(r=>r.id==='reload-without-post'&&r.status==='passed'&&r.source.url===request.documentUrl&&r.observation.path===sourcePath&&r.observation.timeOrigin>r.source.timeOrigin)
    const next=events.find((e,i)=>i>index&&e.kind==='document-navigation'&&e.documentId!==event.documentId&&e.frameId===request.frameId&&e.url===request.documentUrl)
    const recovered=next&&events.find((e,i)=>i>events.indexOf(next)&&e.kind==='http-response'&&e.url===event.url&&e.method==='GET'&&e.status===200&&e.documentId===next.documentId)
    if(reload&&next&&recovered){add(event,'old-document-read-cancelled-on-proved-reload',{requestEventId:request.id,navigationEventId:next.id,recoveryResponseEventId:recovered.id});continue}
    const cancel=browser.checks.find(r=>r.id==='cancel-alpha-only'&&r.status==='passed'&&r.observation.apis.some(a=>a.apiId==='beta'&&a.active))
    const later=events.find((e,i)=>i>index&&e.kind==='http-response'&&e.url===event.url&&e.method==='GET'&&e.status===200&&e.documentId===event.documentId)
    if(name==='cancel-one-api-preserves-other-result'&&event.url.includes('/apis/alpha/executions/')&&cancel&&later&&browser.checks.some(r=>r.id==='resume-only-get'&&r.status==='passed')){add(event,'explicit-alpha-cancel-with-original-result-recovery',{requestEventId:request.id,recoveryResponseEventId:later.id});continue}
   }
  }
 }
 for(const event of events.filter(e=>e.kind==='console-error')){
  const response=events.find(e=>same(e,event)&&e.kind==='http-error'&&classifications.some(c=>c.id===e.id))
  if(event.source==='network'&&response&&new RegExp('^Failed to load resource: the server responded with a status of '+response.status+' ').test(event.message)){add(event,'network-console-bound-to-exact-classified-http',{responseEventId:response.id});continue}
 }
 const ids=new Set(classifications.map(c=>c.id))
 for(const event of events)if(['http-error','request-failed','console-error','page-error','pageerror'].includes(event.kind)&&!ids.has(event.id))errors.push(event)
 return {classifications,errors}
}
export function bindP2Requests(requests,events,base) {
 const used=new Set()
 return requests.map(value=>{
  const pairs=events.filter(e=>['http-response','http-error'].includes(e.kind)&&e.method===value.method&&e.url===base+value.path&&e.status===value.status&&!used.has(e.requestId+'@'+e.documentId))
  assert(pairs.length,'HTTP observation has no matching immutable collector response')
  const response=pairs[0],key=response.requestId+'@'+response.documentId;used.add(key)
  assert(response.requestId&&response.documentId)
  assert(events.some(e=>e.kind==='request'&&e.method===value.method&&e.url===response.url&&e.requestId===response.requestId&&e.documentId===response.documentId))
  return {...value,requestId:response.requestId,documentId:response.documentId}
 })
}
async function identity(page,kind,options,subject) {
 const cookies=kind==='ego'?(await page.cdp('Network.getCookies',{urls:[options.base]})).cookies:await page.context().cookies(options.base)
 const tokens=cookies.filter(x=>x.name==='JWT');assert.equal(tokens.length,1)
 const response=await fetch(options.base+'/.well-known/openid-configuration',{signal:AbortSignal.timeout(10000)});assert.equal(response.status,200)
 const metadata=await response.json();assert.equal(metadata.issuer,options.base);const uri=new URL(metadata.jwks_uri);assert.equal(uri.origin,options.base);assert(!uri.username&&!uri.password&&!uri.hash)
 const jwks=await fetch(uri,{signal:AbortSignal.timeout(10000)});assert.equal(jwks.status,200)
 return verifyP1UiIdentity(tokens[0].value,{base:options.base,mode:options.deployment.mode,subject,jwks:await jwks.json()})
}
export async function runAmisP2OnPage(page,options,kind,control) {
 const value=p2PrivateOptions(options.privateFile);assert(value.account?.username&&value.account.password)
 const factory=kind==='ego'?createEgoApplicationProjectAdapter:createPlaywrightApplicationProjectAdapter
 const adapter=await factory(page,{artifactDirectory:join(options.outputDirectory,'screenshots'),diagnosticDirectory:join(options.outputDirectory,'diagnostics'),timeoutMs:60000,secrets:[value.account.password]})
 const save=report=>writeFileSync(join(options.outputDirectory,'report.json'),JSON.stringify(retainP1BrowserEvidence(report,options.outputDirectory),null,2),{mode:0o600})
 let report
 try {
  report=await runAmisP2BrowserCase(adapter,{...options,account:value.account,control,onAuthenticated:subject=>identity(page,kind,options,subject),onRefreshedIdentity:subject=>identity(page,kind,options,subject),record:save})
  if(options.id.slice(2)==='restart-reloads-declarations-and-confirmed-executions')report.restartDeployment={hostContainerId:options.deployment.hostContainerId,owner:options.deployment.project,imageId:options.deployment.actualImageId}
  const diagnostics=await adapter.diagnostics();report.requests=bindP2Requests(report.requests,diagnostics.events,options.base)
  report.productionLogin=verifyP1CredentialSubmission(diagnostics.events,options.base,value.account.username)
  report.diagnostics={integrity:diagnostics.integrity,...classifyP2Diagnostics(diagnostics,{base:options.base,requests:report.requests,browser:report}),finalEvidence:await adapter.diagnosticEvidenceReference()}
  assert.deepEqual(report.diagnostics.errors,[],'Unexpected source-bound browser errors retained')
  save(report);return JSON.parse(readFileSync(join(options.outputDirectory,'report.json')))
 }catch(error){report=error.report??report;if(report){report.completed=false;report.failure??={phase:'driver',message:String(error.message)};try{save(report)}catch{}}throw error}
 finally {await adapter.dispose()}
}
export async function runAmisP2BrowserDriver(options,control) {
 assert.equal(typeof control,'function');assert(!options.account&&!options.token&&!options.password)
 p2PrivateOptions(options.privateFile);assert(['ego','playwright'].includes(options.driver))
 assert(isAbsolute(options.outputDirectory)&&resolve(options.outputDirectory).startsWith(join(root,'.work')+'/'))
 mkdirSync(options.outputDirectory,{recursive:true,mode:0o700});assert(realpathSync(options.outputDirectory).startsWith(realpathSync(join(root,'.work'))+'/'))
 await verifyAmisBrowserRuntime(options,async(command,args)=>{try{return{code:0,stdout:execFileSync(command,args,{encoding:'utf8',timeout:30000,maxBuffer:8_000_000})}}catch{return{code:1,stdout:''}}})
 if(options.driver==='playwright'){
  assert(isAbsolute(options.playwrightModule));const {chromium}=await import(pathToFileURL(options.playwrightModule).href)
  const browser=await chromium.launch({headless:true,args:['--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-features=CalculateNativeWinOcclusion']});let context
  try{context=await browser.newContext({locale:'en-US'});return await runAmisP2OnPage(await context.newPage(),options,'playwright',control)}finally{await context?.close();await browser.close()}
 }
 // Ego's process is separate. A loopback broker keeps credentials in private memory
 // and applies the same parent-owned mutations/effects observers as Playwright.
 const {createServer}=await import('node:http');const {randomBytes}=await import('node:crypto');const secret=randomBytes(32).toString('hex')
 const server=createServer(async(req,res)=>{try{assert.equal(req.method,'POST');assert.equal(req.url,'/'+secret);let bytes='';for await(const chunk of req){bytes+=chunk;assert(bytes.length<65536)}const {action,args}=JSON.parse(bytes);const result=await control(action,args);res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result))}catch{res.writeHead(500);res.end('{"error":"Parent production control failed"}')}})
 await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes)})
 try{
  assert(Number.isSafeInteger(options.spaceId)&&/^p[1-9][0-9]*$/.test(options.pageLabel))
  const file=join(options.outputDirectory,'driver-options.private.json');writeFileSync(file,JSON.stringify(options),{mode:0o600,flag:'wx'})
  const endpoint='http://127.0.0.1:'+server.address().port+'/'+secret
  const source=`const fs=await import('node:fs');const {runAmisP2OnPage}=await import(${JSON.stringify(import.meta.url)});const o=JSON.parse(fs.readFileSync(${JSON.stringify(file)}));const spaces=await listTaskSpaces();if(!spaces.some(s=>s.id===o.spaceId&&s.ownership==='agent'))throw Error('Task-owned space required');const task=await taskSpace(o.spaceId);const control=async(action,args={})=>{const r=await fetch(${JSON.stringify(endpoint)},{method:'POST',body:JSON.stringify({action,args})});if(r.status!==200)throw Error('Production control failed');return r.json()};await runAmisP2OnPage(task.page(o.pageLabel),o,'ego',control);`
  await new Promise((yes,no)=>{const child=spawn('ego-browser',['nodejs'],{stdio:['pipe','ignore','ignore']});const timer=setTimeout(()=>child.kill('SIGTERM'),600000);child.once('error',error=>{clearTimeout(timer);no(error)});child.once('close',code=>{clearTimeout(timer);code===0?yes():no(Error('P2 Ego failed; inspect retained evidence'))});child.stdin.end(source)})
  return JSON.parse(readFileSync(join(options.outputDirectory,'report.json')))
 }finally{await new Promise(yes=>server.close(yes))}
}
