import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,realpathSync,lstatSync,existsSync} from 'node:fs'
import {resolve,join,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {amisP2Cases,amisP2PerModeCases,amisP2ObservationWindowMs} from './amis-apps-p2-cases.mjs'
import {validateAmisPublishedRelease} from './amis-apps-release.mjs'
import {createAmisProductionEnvironment} from './amis-apps-production-environment.mjs'
import {loadAmisP2Examples,seedAmisP2Examples} from './amis-apps-p2-fixture.mjs'
import {parsePublishedFlow} from './published-flow-yaml.mjs'
import {amisP1Deployment,verifyAmisP1DeniedEffects} from './run-amis-apps-p1.mjs'
import {assertEquivalentExecutionState} from './amis-apps-execution-state.mjs'
import {createAmisUiOAuth} from './amis-apps-ui-oauth.mjs'
import {createAmisRevocationControls} from './amis-apps-revocation.mjs'
import {runAmisP2BrowserDriver} from './amis-apps-p2-browser-driver.mjs'
import {validateAmisP2Report} from './check-amis-apps-p2-report.mjs'
const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const counts=[[0,0],[1,1],[1,1],[1,1],[1,1],[1,0],[1,0],[1,1],[1,1],[1,0],[1,1],[1,0]]
export function amisP2Expected(id,{caller,marker}={}) {
 assert(amisP2Cases.includes(id),'Unknown fixed P2 case')
 const [alpha,beta]=counts[amisP2PerModeCases.indexOf(id.slice(2))]
 const action=/parallel|cancel|restart|revision/.test(id)?'slow':'save'
 const inputs=apiId=>({apiId,action,marker:marker===undefined?undefined:marker+'-'+apiId,quantity:3,enabled:true,tags:['one','two']})
 return {namespace:'company.amis.a',flowId:'multi-app',pageIds:['home','detail'],caller,marker,apis:{alpha:{triggerId:'invokeAlpha',resultOutput:'alphaResponse',newExecutions:alpha,inputs:inputs('alpha')},beta:{triggerId:'invokeBeta',resultOutput:'betaResponse',newExecutions:beta,inputs:inputs('beta')}},newExecutions:alpha+beta,observationWindowMs:amisP2ObservationWindowMs}
}
export function p2TypedOutput(api,marker){assert(['alpha','beta'].includes(api));return {api,marker:'P2-'+api.toUpperCase(),inputMarker:marker+'-'+api,quantity:3,enabled:true,tags:['one','two'],...(api==='alpha'?{alphaOnly:'alpha-value'}:{betaOnly:true})}}
export function assertP2SavedFlowReadback(saved,readback) {
 const volatile=({updated,...stable})=>stable
 assert.deepEqual(volatile(readback),volatile(saved))
}
export function verifyAmisP2Persisted(value) {
 const {id,expected,before,after,databaseExecutions,persistedReads,outputReads,outputStorage,browser,resultReads}=value
 assert.equal(browser.completed,true);assert.equal(browser.synthetic,false)
 assert(browser.checks?.length&&browser.checks.every(r=>r.status==='passed'))
 assert.equal(new Set(before).size,before.length);assert.equal(new Set(after).size,after.length);assert(before.every(x=>after.includes(x)),'Existing execution disappeared')
 const added=after.filter(x=>!before.includes(x));assert.equal(added.length,expected.newExecutions,'Fixed execution count differs')
 assert.deepEqual(databaseExecutions.map(x=>x.id).sort(),[...added].sort());assert.equal(new Set(databaseExecutions.map(x=>x.id)).size,added.length)
 const perApi={alpha:0,beta:0}
 for(const execution of databaseExecutions){
  const api=execution.trigger?.variables?.apiId,plan=expected.apis[api];assert(plan,'Unplanned API execution')
  perApi[api]++;assert.equal(execution.namespace,expected.namespace);assert.equal(execution.flowId,expected.flowId)
  assert.equal(execution.trigger.type,'io.kestra.plugin.amis.apps.ApiTrigger');assert.equal(execution.trigger.id,plan.triggerId);assert.equal(execution.trigger.variables.caller,expected.caller)
  assert(Number.isSafeInteger(execution.trigger.variables.declarationRevision)&&execution.trigger.variables.declarationRevision>0)
  assert.equal(execution.flowRevision,execution.trigger.variables.declarationRevision,'Execution Flow revision differs from trusted declaration')
  const snapshotCheck=id.endsWith('declaration-update-disable-delete-and-recovery')?(api==='beta'?'disable-trigger':'restore-and-execute'):id.endsWith('missing-and-invalid-output-fail-closed')?'invalid-output':'canonical-home'
  const declared=browser.checks.find(r=>r.id===snapshotCheck)?.observation?.bootstrap?.flowRevision
  assert.equal(execution.trigger.variables.declarationRevision,declared,'Persisted trusted snapshot differs from page declaration')
  assert.deepEqual(execution.inputs,plan.inputs,'Persisted inputs differ from the fixed API plan')
  const native=persistedReads.filter(r=>r.execution.id===execution.id);assert.equal(native.length,1);assert.equal(native[0].status,200)
  for(const key of ['id','namespace','flowId','flowRevision','inputs','trigger'])assert.deepEqual(native[0].execution[key],execution[key])
  assertEquivalentExecutionState(native[0].execution.state,execution.state)
  assert.equal(execution.state.current,'SUCCESS','Production task did not succeed')
  const output=outputReads.filter(r=>r.executionId===execution.id);assert.equal(output.length,1);assert.equal(output[0].status,200)
  const storage=outputStorage.filter(r=>r.executionId===execution.id);assert.equal(storage.length,1);assert.equal(storage[0].tenantId,'main');assert(storage[0].valueBytes>0);assert.match(storage[0].valueSha256,/^[a-f0-9]{64}$/);assert.equal(Buffer.from(storage[0].valueBase64,'base64').length,storage[0].valueBytes);assert.equal(sha(Buffer.from(storage[0].valueBase64,'base64')),storage[0].valueSha256)
  const invalid=id.endsWith('missing-and-invalid-output-fail-closed')
  if(invalid)assert(Array.isArray(output[0].outputs[plan.resultOutput]),'Invalid output control must actually be an array')
  else assert.deepEqual(output[0].outputs[plan.resultOutput],p2TypedOutput(api,expected.marker),'Native output does not equal fixed typed business output')
  const read=resultReads.filter(r=>r.executionId===execution.id);assert.equal(read.length,1)
  const changed=id.endsWith('flow-revision-change-rejects-stale-page-and-poll')||id.endsWith('declaration-update-disable-delete-and-recovery')&&api==='beta'
  assert.equal(read[0].status,changed||invalid?409:200)
  if(!changed&&!invalid){assert.equal(read[0].body.executionId,execution.id);assert.equal(read[0].body.resultReady,true);assert.equal(read[0].body.status,0);assert.deepEqual(read[0].body.data,output[0].outputs[plan.resultOutput])}
  const post=browser.trace.filter(r=>r.method==='POST'&&new URL(r.url).pathname===`/${expected.namespace}/${expected.flowId}/apis/${api}`&&r.responses.some(s=>[200,202].includes(s.status)))
  assert.equal(post.length,plan.newExecutions,'Accepted native UI POST differs from fixed API count')
  assert(browser.trace.some(r=>r.method==='GET'&&new URL(r.url).pathname===`/${expected.namespace}/${expected.flowId}/apis/${api}/executions/${execution.id}`),'No browser query of original execution')
 }
 for(const [api,plan]of Object.entries(expected.apis))assert.equal(perApi[api],plan.newExecutions)
 assert(browser.executionIds.every(x=>added.includes(x)),'Browser polled execution outside fixed inventory')
 return added
}
// Validate variant bytes from the selected release only, including its provenance binding.
export function loadP2Variant(directory,id,namespace) {
 assert(['missing-output','invalid-output'].includes(id));const base=realpathSync(directory),provenance=JSON.parse(readFileSync(join(base,'release-provenance.json')))
 const manifestPath='examples/p2/scenarios.json',manifestBytes=readFileSync(join(base,manifestPath));assert.equal(sha(manifestBytes),provenance.files[manifestPath])
 const variant=JSON.parse(manifestBytes).variants.filter(v=>v.id===id&&v.variantOf==='multi-app');assert.equal(variant.length,1)
 const path=variant[0].flow;assert(/^examples\/p2\/[a-z0-9-]+\.yaml$/.test(path));const file=join(base,path);assert(!lstatSync(file).isSymbolicLink()&&lstatSync(file).isFile());assert(realpathSync(file).startsWith(base+sep))
 let ancestor=base;for(const part of path.split('/')){ancestor=join(ancestor,part);assert(!lstatSync(ancestor).isSymbolicLink(),'Variant symlink forbidden')}
 const bytes=readFileSync(file);assert.equal(sha(bytes),provenance.files[path]);const flow=parsePublishedFlow(bytes);assert.equal(flow.namespace,'company.p2');assert.equal(flow.id,'multi-app')
 return {...flow,namespace}
}
export function verifyP2RefreshRejection(result,before,after) {
 assert.equal(result.success,false);assert.equal(result.status,400);assert.equal(result.error,'invalid_grant')
 assert.equal(result.credentialsUnchanged,true);assert.deepEqual(result.before,before.current);assert.deepEqual(result.after,before.current)
 assert.deepEqual(after.current,before.current);assert.deepEqual(after.initial,before.initial)
 return result
}
export function verifyP2RestartReceipt(receipt) {
 assert.equal(receipt?.operation,'docker-restart-owned-kestra');assert.equal(receipt.exitCode,0)
 assert(Number.isFinite(receipt.startedAt)&&receipt.completedAt>receipt.startedAt)
 const {before,after}=receipt;assert.match(before.containerId,/^[a-f0-9]{64}$/)
 assert.equal(before.containerId,after.containerId);assert(before.owner&&before.owner===after.owner)
 assert.equal(before.imageId,after.imageId);assert.match(before.imageId,/^sha256:[a-f0-9]{64}$/)
 assert(Number.isFinite(Date.parse(before.startedAt))&&Number.isFinite(Date.parse(after.startedAt)))
 assert(Date.parse(after.startedAt)>Date.parse(before.startedAt))
 assert(before.jvmProcesses.length&&after.jvmProcesses.length)
 assert.equal(receipt.executions?.length,2);assert.equal(new Set(receipt.executions.map(row=>row.id)).size,2)
 for(const row of receipt.executions){assert.match(row.id,/^[A-Za-z0-9_-]+$/);assert.equal(row.state,'SUCCESS')}
 for(const process of [...before.jvmProcesses,...after.jvmProcesses])assert(/^[0-9]+:[0-9]+$/.test(process))
 assert(after.jvmProcesses.every(process=>!before.jvmProcesses.includes(process)),'JVM process identity did not change')
 return receipt
}
export async function createP2Controls({environment,admin,scenario,selected,actor}) {
 const effects=()=>environment.current.effects,flowPath='/api/v1/main/flows/'+scenario.namespace+'/'+scenario.flowId
 const schemaPath='/api/v1/main/namespaces/'+scenario.namespace+'/files?'+new URLSearchParams({path:scenario.pages.find(p=>p.pageId==='home').namespaceFile})
 let denial,releaseDenial,originalSchema,revoked=false,oauth,tokenBefore,restartCompletion
 const revocation=createAmisRevocationControls({base:environment.base,admin:environment.current.admin,client:admin})
 async function saved(flow){const r=await admin.request(flowPath,{method:'PUT',headers:{'Content-Type':'application/x-yaml'},body:JSON.stringify(flow)});assert.equal(r.status,200);const value=await r.json();assert(value.revision>0);const back=await admin.request(flowPath+'?source=true');assert.equal(back.status,200);assertP2SavedFlowReadback(value,await back.json());return value}
 async function schemaBytes(){const r=await admin.request(schemaPath);assert.equal(r.status,200);return Buffer.from(await r.arrayBuffer())}
 async function writeSchema(bytes){const body=new FormData();body.append('fileContent',new Blob([bytes],{type:'application/json'}),'schema.json');const r=await admin.request(schemaPath,{method:'POST',body});assert.equal(r.status,200);await r.body?.cancel();assert.deepEqual(await schemaBytes(),Buffer.from(bytes));return{bytesBase64:Buffer.from(bytes).toString('base64'),sha256:sha(bytes)}}
 async function tokenInventory(){
  const inspected=await environment.manager.inspect();assert.equal(inspected.owner,environment.manager.resources.owner)
  const database=environment.privateInputs.modes[inspected.mode].database
  assert(/^application_group_acceptance_[0-9]+_[0-9]+$/.test(database));assert.match(inspected.postgresContainer,/^[a-f0-9]{64}$/)
  const sql="SELECT json_build_object('count',count(*),'idsSha256',encode(sha256(convert_to(coalesce(string_agg(id::text,',' ORDER BY id),''),'UTF8')),'hex')) FROM public.oidc_token"
  const value=JSON.parse(execFileSync('docker',['exec','-e','PGOPTIONS=-c default_transaction_read_only=on',inspected.postgresContainer,'psql','-X','-U','kestra','-d',database,'-v','ON_ERROR_STOP=1','-Atc',sql],{encoding:'utf8',timeout:30000}))
  assert(Number.isSafeInteger(value.count)&&value.count>=0);assert.match(value.idsSha256,/^[a-f0-9]{64}$/);return value
 }
 const observations=[]
 const control=async(action,args={})=>{
  if(action==='account'){assert(['entry-only','zero-grant'].includes(args.key));const a=environment.current.actors.find(a=>a.key===args.key);assert(a);return a}
  if(action==='denial-begin'){
   assert(!denial);await effects().waitForIdle();await effects().waitForStable();tokenBefore=args.tokens===true?await tokenInventory():undefined;let entered;const ready=new Promise(r=>{entered=r})
   denial=effects().observeDenied(async()=>{entered();return new Promise(r=>{releaseDenial=r})},()=>{}, {windowMs:5000});denial.catch(()=>{});await ready;return{startedAt:Date.now()}
  }
  if(action==='denial-end'){assert(denial&&releaseDenial);releaseDenial({});const pending=denial;denial=undefined;releaseDenial=undefined;try{const sideEffects=verifyAmisP1DeniedEffects((await pending).observation);let oidcTokens;if(tokenBefore){const after=await tokenInventory();assert.deepEqual(after,tokenBefore,'Revocation denial created or removed token rows');oidcTokens={scope:'oidc-token-row-identities-only',before:tokenBefore,after};tokenBefore=undefined}observations.push({action,sideEffects,oidcTokens});return {sideEffects,...(oidcTokens?{oidcTokens}:{})}}catch(error){observations.push({action,sideEffects:error.observation??error.sideEffects,error:String(error.message)});throw error}}
  if(action==='variant')return {revision:(await saved(loadP2Variant(selected.amisReleaseDirectory,args.id,scenario.namespace))).revision}
  if(action==='restore'){const response=await admin.request(flowPath);assert([200,404].includes(response.status),'Unexpected Flow restore lookup status');const missing=response.status===404;await response.body?.cancel();let value;if(missing){const r=await admin.request('/api/v1/main/flows',{method:'POST',headers:{'Content-Type':'application/x-yaml'},body:JSON.stringify(scenario.flow)});assert.equal(r.status,200);value=await r.json()}else value=await saved(scenario.flow);return{revision:value.revision}}
  if(action==='schema-bytes'){originalSchema??=await schemaBytes();return{bytesBase64:originalSchema.toString('base64'),sha256:sha(originalSchema)}}
  if(action==='schema-update'){originalSchema??=await schemaBytes();const data=JSON.parse(originalSchema);data.title='P2 中文 schema 独立更新';return writeSchema(Buffer.from(JSON.stringify(data,null,2)+'\n'))}
  if(action==='schema-restore'){assert(originalSchema);return writeSchema(originalSchema)}
  if(action==='prepare-refresh'){const session=await environment.login(actor);oauth=await createAmisUiOAuth({base:environment.base,client:session,clientSecret:environment.privateInputs.clientSecret,namespace:scenario.namespace,flowId:scenario.flowId,expectedSubject:actor.username,groupId:'main',expectedScopeKeys:actor.scopeKeys});return oauth.evidence()}
  if(action==='refresh'){assert(oauth&&revoked&&denial&&tokenBefore);const before=oauth.evidence();const result=await oauth.refresh({protocolOnly:true});return verifyP2RefreshRejection(result,before,oauth.evidence())}
  if(action==='old-access-denial'){
   assert(oauth&&revoked&&denial&&tokenBefore);const path=`/${scenario.namespace}/${scenario.flowId}/apis/alpha`
   const response=await oauth.requestAccess(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({marker:args.marker})})
   const status=response.status;await response.body?.cancel();assert([401,403].includes(status),'Old access credential was not denied')
   const matching=[]
   for(const id of effects().executionInventory()){
    const response=await admin.request('/api/v1/main/executions/'+id);assert.equal(response.status,200);const execution=await response.json()
    if(execution.namespace===scenario.namespace&&execution.flowId===scenario.flowId&&execution.inputs?.marker===args.marker+'-alpha'&&execution.trigger?.variables?.apiId==='alpha')matching.push(execution)
   }
   assert.equal(matching.length,1,'Original positive-control execution must exist for old Bearer read denial')
   const readPath=path+'/executions/'+matching[0].id,read=await oauth.requestAccess(readPath),readStatus=read.status;await read.body?.cancel()
   assert([401,403].includes(readStatus),'Old Bearer GET was not denied independently of CSRF')
   return {method:'POST',path,status,credential:'original-access',read:{method:'GET',path:readPath,status:readStatus,executionId:matching[0].id}}

  }
  if(action==='revoke'){assert(!revoked);const result=await revocation.revokeSubjectGrants({operationId:'p2-revoke',subject:actor.username});revoked=true;return result}
  if(action==='wait-confirmed-executions'){
   assert(Array.isArray(args.executionIds)&&args.executionIds.length===2&&new Set(args.executionIds).size===2);assert.equal(typeof args.marker,'string')
   const startedAt=Date.now(),timeoutMs=30000,executions=[]
   for(const id of args.executionIds){
    assert.match(id,/^[A-Za-z0-9_-]+$/)
    while(true){
     assert(Date.now()-startedAt<timeoutMs,'Confirmed executions did not succeed within 30s')
     const response=await admin.request('/api/v1/main/executions/'+id);assert.equal(response.status,200);const value=await response.json()
     assert.equal(value.id,id);assert.equal(value.namespace,scenario.namespace);assert.equal(value.flowId,scenario.flowId)
     const apiId=value.trigger?.variables?.apiId;assert(['alpha','beta'].includes(apiId));assert.equal(value.inputs.marker,args.marker+'-'+apiId)
     if(value.state.current==='SUCCESS'){
      const path='/api/v1/main/outputs/executions/'+id,out=await admin.request(path);assert.equal(out.status,200);const outputs=await out.json(),resultOutput=apiId+'Response'
      if(Object.hasOwn(outputs,resultOutput)){assert.deepEqual(outputs[resultOutput],p2TypedOutput(apiId,args.marker));executions.push({id,apiId,state:'SUCCESS',executionPath:'/api/v1/main/executions/'+id,outputPath:path,resultOutput,outputStatus:200,output:outputs[resultOutput],observedAt:Date.now()});break}
     }else assert(['CREATED','RUNNING','PAUSED','QUEUED','RESTARTED','RETRYING'].includes(value.state.current),'Confirmed execution failed before restart')
     await wait(100)
    }
   }
   assert.deepEqual(executions.map(x=>x.apiId).sort(),['alpha','beta']);restartCompletion={startedAt,completedAt:Date.now(),timeoutMs,executions};assert(restartCompletion.completedAt-startedAt<timeoutMs);return restartCompletion
  }
  if(action==='restart'){
   assert(restartCompletion);assert.deepEqual(args.completion,restartCompletion);assert.deepEqual(args.executionIds,restartCompletion.executions.map(row=>row.id))
   const inspected=await environment.manager.inspect();assert.equal(inspected.owner,environment.manager.resources.owner)
   const inspect=()=>{
    const actual=JSON.parse(execFileSync('docker',['inspect',inspected.kestraContainer],{encoding:'utf8',timeout:30000}))[0]
    assert.equal(actual.Id,inspected.kestraContainer);assert.equal(actual.Config.Labels.owner,inspected.owner)
    const script='for p in /proc/[0-9]*; do case "$(readlink "$p/exe" 2>/dev/null)" in */java) cat "$p/stat";; esac; done'
    const stats=execFileSync('docker',['exec',inspected.kestraContainer,'sh','-c',script],{encoding:'utf8',timeout:30000}).trim()
    const jvmProcesses=stats?stats.split('\n').map(line=>{const end=line.lastIndexOf(')');return line.split(' ')[0]+':'+line.slice(end+2).split(' ')[19]}):[]
    return {containerId:actual.Id,owner:actual.Config.Labels.owner,imageId:actual.Image,startedAt:actual.State.StartedAt,jvmProcesses}
   }
   assert(Array.isArray(args.executionIds)&&args.executionIds.length===2&&new Set(args.executionIds).size===2)
   const executions=[];for(const id of args.executionIds){assert.match(id,/^[A-Za-z0-9_-]+$/);const response=await admin.request('/api/v1/main/executions/'+id);assert.equal(response.status,200);const value=await response.json();assert.equal(value.id,id);assert.equal(value.namespace,scenario.namespace);assert.equal(value.flowId,scenario.flowId);assert.equal(value.state.current,'SUCCESS','Restart requires confirmed successful executions');executions.push({id,state:value.state.current})}
   const before=inspect(),startedAt=Date.now();await promisify(execFile)('docker',['restart',inspected.kestraContainer],{timeout:120000,maxBuffer:1024*1024})
   const start=performance.now();while(true){try{const r=await fetch(environment.base+'/.well-known/openid-configuration',{signal:AbortSignal.timeout(2000)});if(r.status===200){assert.equal((await r.json()).issuer,environment.base);break}await r.body?.cancel()}catch{}assert(performance.now()-start<90000,'Owned JVM restart did not become healthy');await wait(250)}
   const receipt=verifyP2RestartReceipt({operation:'docker-restart-owned-kestra',exitCode:0,startedAt,completedAt:Date.now(),before,after:inspect(),executions,completion:restartCompletion})
   return{hostContainerId:inspected.kestraContainer,restarted:true,receipt}
  }
  if(action==='mutation'){
   assert(['update','disable-trigger','disable-flow','delete'].includes(args.kind));const startedAt=Date.now(),flow=structuredClone(scenario.flow)
   if(args.kind==='update')flow.description='P2 production mutation '+startedAt
   if(args.kind==='disable-trigger')flow.triggers.find(t=>t.apiId==='alpha').disabled=true
   if(args.kind==='disable-flow')flow.disabled=true
   let revision
   if(args.kind==='delete'){const r=await admin.request(flowPath,{method:'DELETE'});assert([200,204].includes(r.status));await r.body?.cancel()}
   else revision=(await saved(flow)).revision
   const repositoryResponse=await admin.request(flowPath);const repository={path:flowPath,status:repositoryResponse.status};if(repositoryResponse.status===200){const state=await repositoryResponse.json();repository.revision=state.revision;repository.disabled=state.disabled===true;repository.deleted=state.deleted===true}else await repositoryResponse.body?.cancel();
   const result={repository,kind:args.kind,startedAt,savedAt:Date.now(),revision,observationWindowMs:amisP2ObservationWindowMs};assert(result.savedAt-startedAt<=amisP2ObservationWindowMs,'Management mutation exceeded fixed observation bound');observations.push(result);return result
  }
  throw Error('Unknown parent production action: '+action)
 }
 return {control,observations,async finish(){if(releaseDenial){releaseDenial({});try{const pending=await denial;observations.push({action:'failure-denial-end',sideEffects:verifyAmisP1DeniedEffects(pending.observation)})}catch(error){observations.push({action:'failure-denial-end',sideEffects:error.observation??error.sideEffects,error:String(error.message)})}denial=undefined}if(revoked)await revocation.restore({operationId:'p2-revoke'});if(originalSchema)await writeSchema(originalSchema);await control('restore');return revocation.publicEvidence()}}
}
export function validateP2Selection(selected){assert(['P2','P3'].includes(selected?.stage),'Explicit formal P2 or P3 selection required');assert(Number.isSafeInteger(selected.uiUnitTests)&&selected.uiUnitTests>=211,'Exact published UI test count retaining UI211 required');assert(Number.isSafeInteger(selected.expectedJavaTests)&&selected.expectedJavaTests>=378,'Exact published Java test count retaining Java378 required');return selected}
export async function runAmisP2(options) {
 validateP2Selection(options.selected)
 const area=resolve(options.directory);assert(area.startsWith(join(root,'.work')+'/'));assert.equal(realpathSync(resolve(area,'..')),resolve(area,'..'));mkdirSync(area,{mode:0o700});mkdirSync(join(area,'evidence'))
 const selected=options.selected,inputs=Object.fromEntries(['rootCommit','hostCommit','amisCommit','rbacCommit','hostImage','amisJarSha256','rbacJarSha256'].map(k=>[k,selected[k]]))
 const report={schemaVersion:1,stage:'P2',completed:false,synthetic:false,identityTransport:'production-oidc',inputs,cases:amisP2Cases.map(id=>({id,status:'not_run'})),resources:{cleaned:false}}
 const save=()=>{report.summary={passed:report.cases.filter(r=>r.status==='passed').length,failed:report.cases.filter(r=>r.status==='failed').length,skipped:0,notRun:report.cases.filter(r=>!['passed','failed'].includes(r.status)).length};writeFileSync(join(area,'report.json'),JSON.stringify(report,null,2),{mode:0o600})}
 const retain=(row,value)=>{const path='evidence/'+row.id+'.json',bytes=JSON.stringify(value,null,2);writeFileSync(join(area,path),bytes,{mode:0o600});row.evidence={path,sha256:sha(bytes)};save()}
 save();let environment,failure
 try{
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),selected.rootCommit)
  assert.equal(execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim(),'','P2 formal execution requires frozen clean root')
  for(const [path,key]of [['kestra-overlay','hostCommit'],['kestra-plugin-amis-apps','amisCommit'],['kestra-plugin-rbac','rbacCommit']])assert.equal(execFileSync('git',['ls-tree','HEAD','--',path],{cwd:root,encoding:'utf8'}).trim().split(/\s+/)[2],selected[key])
  // The independent root reader verifies the exact published P2 matrix and provenance.
  await (options.verifyPublishedRelease??(selected=>validateAmisPublishedRelease(selected.amisReleaseDirectory,{...selected,expectedTests:selected.expectedJavaTests,uiUnitTests:selected.uiUnitTests})))(selected)
  assert.equal(hash(readFileSync(selected.amisJar)),selected.amisJarSha256);assert.equal(hash(readFileSync(selected.rbacJar)),selected.rbacJarSha256)
  assert.equal(hash(readFileSync(options.probeJar)),selected.probeJarSha256)
  const examples=loadAmisP2Examples(selected.amisReleaseDirectory,{'company.p2':'company.amis.a','company.p2other':'company.amis.b'})
  assert.deepEqual(examples.scenarios.map(x=>x.id),['multi-app','other-app','other-namespace'])
  environment=createAmisProductionEnvironment({directory:join(area,'environment'),rootDirectory:root,selected,port:options.port??18139,probeJar:options.probeJar,pollTimeoutMs:15000})
  await environment.startPostgres()
  for(const mode of ['A','B']){
   await environment.useMode(mode);const admin=await environment.login(environment.current.admin)
   report.examples??={};report.examples[mode]=await seedAmisP2Examples(admin,examples);save()
   const scenario=examples.scenarios.find(s=>s.id==='multi-app')
   for(const row of report.cases.filter(r=>r.id.startsWith(mode+'-'))){
    row.status='running';save();const actor=mode==='A'?environment.current.admin:environment.current.actors.find(a=>a.key==='allow-a');assert(actor)
    const marker='p2-'+mode.toLowerCase()+'-'+report.cases.indexOf(row)+'-'+Date.now(),expected=amisP2Expected(row.id,{caller:actor.username,marker})
    const value={id:row.id,synthetic:false,scope:'production-execution',expected,browser:null,before:[],after:[],databaseExecutions:[],persistedReads:[],outputReads:[],outputStorage:[],resultReads:[]}
    let controls
    try{
     await environment.current.effects.waitForIdle();await environment.current.effects.waitForStable();value.before=environment.current.effects.executionInventory()
     const inspected=await environment.manager.inspect(),actual=JSON.parse(execFileSync('docker',['inspect',inspected.kestraContainer],{encoding:'utf8',timeout:30000}))[0]
     value.deployment=amisP1Deployment(mode,environment,inspected,actual,selected)
     value.runtime={hostContainerId:actual.Id,imageId:actual.Image,imageReference:actual.Config.Image,labels:{owner:actual.Config.Labels.owner,project:actual.Config.Labels['com.docker.compose.project'],service:actual.Config.Labels['com.docker.compose.service']},jars:value.deployment.jars.map(j=>{const mounts=actual.Mounts.filter(m=>m.Destination===j.target);assert.equal(mounts.length,1);assert.equal(mounts[0].RW,false);const digest=execFileSync('docker',['exec',inspected.kestraContainer,'sha256sum',j.target],{encoding:'utf8',timeout:30000}).trim().split(/\s/)[0];assert.equal(digest,j.sha256);return{target:j.target,readOnly:true,sha256:digest}})}
     const output=join(area,'browser-'+report.cases.indexOf(row)),privateFile=join(area,'account-'+report.cases.indexOf(row)+'.private.json');writeFileSync(privateFile,JSON.stringify({account:actor}),{mode:0o600,flag:'wx'})
     controls=await createP2Controls({environment,admin,scenario,selected,actor})
     value.browser=await runAmisP2BrowserDriver({...options.browser,id:row.id,base:environment.base,scenario,marker,privateFile,outputDirectory:output,deployment:value.deployment},controls.control)
     await environment.current.effects.waitForIdle();await environment.current.effects.waitForStable();value.after=environment.current.effects.executionInventory()
     const ids=value.after.filter(id=>!value.before.includes(id));for(const id of ids)assert.match(id,/^[A-Za-z0-9_-]+$/)
     const query=sql=>JSON.parse(execFileSync('docker',['exec','-e','PGOPTIONS=-c default_transaction_read_only=on',inspected.postgresContainer,'psql','-X','-U','kestra','-d',environment.privateInputs.modes[mode].database,'-v','ON_ERROR_STOP=1','-Atc',sql],{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024}))
     const sqlIds=ids.length?ids.map(id=>"'"+id+"'").join(','):"''"
     value.databaseExecutions=query("SELECT coalesce(json_agg(value ORDER BY value->>'id'),'[]') FROM executions WHERE value->>'id' IN ("+sqlIds+")")
     value.outputStorage=query("SELECT coalesce(json_agg(json_build_object('executionId',key,'tenantId',tenant_id,'valueBytes',octet_length(value),'encoded',encode(value,'base64'),'uri',uri)),'[]') FROM execution_outputs WHERE tenant_id='main' AND key IN ("+sqlIds+")").map(({encoded,...record})=>({...record,...(encoded?{valueBase64:encoded.replace(/\s/g,''),valueSha256:sha(Buffer.from(encoded.replace(/\s/g,''),'base64'))}:{})}))
     const resultClient=row.id.endsWith('refusal-and-revocation-have-no-delayed-effects')?admin:await environment.login(actor)
     for(const x of value.databaseExecutions){
      const native=await admin.request('/api/v1/main/executions/'+x.id);value.persistedReads.push({executionId:x.id,status:native.status,execution:await native.json()})
      const out=await admin.request('/api/v1/main/outputs/executions/'+x.id);value.outputReads.push({executionId:x.id,status:out.status,outputs:await out.json()})
      const path=`/${x.namespace}/${x.flowId}/apis/${x.trigger.variables.apiId}/executions/${x.id}`,result=await (row.id.endsWith('refusal-and-revocation-have-no-delayed-effects')?admin:resultClient).request(path);value.resultReads.push({executionId:x.id,path,status:result.status,body:await result.json()})
     }
     row.executionIds=verifyAmisP2Persisted(value);row.productionLogin=value.browser.productionLogin;row.status='passed'
    }catch(error){failure=error;row.status='failed';row.error=String(error.message);value.failure={message:String(error.message)};if(error.report)value.browser=error.report;const partial=join(area,'browser-'+report.cases.indexOf(row),'report.json');if(!value.browser&&existsSync(partial))value.browser=JSON.parse(readFileSync(partial));try{value.after=environment.current.effects.executionInventory()}catch{}throw error}
    finally{try{if(controls){value.revocation=await controls.finish();value.controlObservations=controls.observations}}finally{retain(row,value)}}
   }
  }
 }catch(error){failure=error;report.failure={message:String(error.message)}}
 finally{try{if(environment){await environment.cleanup();report.resources={owner:environment.project,ownerVerified:true,cleaned:environment.manager.resources.created.every(r=>r.removed),containers:0,networks:0,volumes:0}}else report.resources={ownerVerified:false,cleaned:true,noEnvironmentConstructed:true,containers:0,networks:0,volumes:0}}catch(error){failure??=error;report.cleanupFailure={message:String(error.message)};report.resources={cleaned:false}}report.completed=!failure;save()}
 if(failure){failure.reportPath=join(area,'report.json');throw failure}
 try{validateAmisP2Report(report,inputs,{directory:area})}catch(error){report.completed=false;report.failure={phase:'final-report-validation',message:String(error.message)};save();throw error}
 return report
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{const path=resolve(process.argv[2]);assert(path===process.argv[2]&&realpathSync(path).startsWith(realpathSync(join(root,'.work'))+'/'));assert(!lstatSync(path).isSymbolicLink()&&lstatSync(path).isFile());assert.equal(lstatSync(path).mode&0o777,0o600);await runAmisP2(JSON.parse(readFileSync(path)));console.log('P2 production report verified')}
 catch{console.error('P2 production matrix failed; inspect owned report and retained diagnostics');process.exitCode=1}
}
