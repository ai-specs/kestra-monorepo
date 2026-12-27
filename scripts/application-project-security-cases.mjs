/** Real HTTP security checks for an explicitly isolated application-project deployment.
 * Call after provisionFixture, before MCP/UI mutations, with no concurrent writers:
 * runApplicationProjectSecurity(base,{planned,management,effects,observer,release},record).
 * observer={composeProject,postgresContainer,kestraContainer}; IDs are docker IDs.
 * secondaryIssuer={base,account} uses the driver's second issuer with the
 * published jar before that same deployment switches to missing-jar mode;
 * its production UI must issue group kestra / audience kestra-ui /
 * known writeB scope. This module supplies all cross-issuer business assertions.
 * release.pluginPublished must be true only after the caller verified/downloaded the
 * successful plugin CI artifact. Missing release evidence leaves every row not_run.
 * Only allowlisted temporary table renames for isolated fault injection; no row writes,
 * token fabrication, user .env edits, volume edits or deployment changes.
 * Missing runtime prerequisites remain explicit not_run, never inferred
 * from a different denial. record receives a complete partial fragment after each step.
 */
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {auditBatch} from './application-project-audit.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {ProductionOAuthClient} from './production-oauth-client.mjs'
import {planRestResources} from './application-project-fixture.mjs'
import {applicationProject,scopeNames,namespaceDomains} from './application-project-cases.mjs'
import {mcpFlowSource,mcpProtocolEvidence} from './application-project-fixture.mjs'
import {applicationPermission} from './application-project-policy.mjs'
import {runApplicationProjectOauth,oauthCheckIds} from './application-project-oauth-cases.mjs'
import {runAccessControlV3RestCases,accessControlV3RestCheckIds} from './access-control-v3-rest-cases.mjs'

export const securityCheckIds=Object.freeze([
  'legacy-write-api-removed',
  'last-application-group-administrator','last-application-policy-administrator',
  'application-policy-unregistered-group-denied','management-target-action-cross-scope-denied',
  'scope-metadata-independent-of-application-policy','rest-subject-revoke','csv-export-query-domain','ai-no-provider-fails-closed','wrong-tenant',
  'wrong-issuer','wrong-audience','wrong-application-group','directory-unavailable','policy-unavailable',
  ...oauthCheckIds,
  ...accessControlV3RestCheckIds,
])
const api='/api/v1/main/extensions/rbac'
const groupPath=api+'/application-groups/'+encodeURIComponent(applicationProject)
const permissionsPath=groupPath+'/applications/~'+Buffer.from('kestra-ui').toString('base64url')+'/permissions'
const key=value=>'~'+Buffer.from(value).toString('base64url')
const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
// Public grant/action/ID collections are sets; JSON array order is not semantic.
const semantic=value=>Array.isArray(value)?value.map(semantic).sort((a,b)=>String(JSON.stringify(a)).localeCompare(String(JSON.stringify(b)))):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).filter(([name,item])=>!(name==='namespace'&&item===null&&value.scope==='TENANT')).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,semantic(v)])):value
const same=(actual,expected,message)=>assert.deepEqual(semantic(actual),semantic(expected),message)
const permissionInput=value=>Object.fromEntries(['key','name','description','scopeKeys','enabled','grants','managementGrants'].map(field=>[field,field==='grants'
  ?value.grants.map(grant=>grant.scope==='TENANT'&&!Object.hasOwn(grant,'namespace')?{...structuredClone(grant),namespace:null}:structuredClone(grant))
  :structuredClone(value[field])]))
const directoryScopeInput=value=>Object.fromEntries(['key','name','description'].map(name=>[name,structuredClone(value[name])]))
class Unavailable extends Error {}

export async function runApplicationProjectSecurity(base,fixture={},record) {
  assert.equal(typeof record,'function','persistent fragment recorder required')
  if(fixture.securityDiagnostic!==undefined)assert.equal(fixture.securityDiagnostic,'rest-subject-revoke','Unknown security diagnostic')
  const report={schemaVersion:1,completed:false,checks:securityCheckIds.map(id=>({id,passed:false,status:'not_run',evidence:{}})),requests:[],logins:[],cleanup:[],failures:0,notRun:securityCheckIds.length}
  const {planned,management,effects,observer,release}=fixture
  const passwords=[planned?.admin,...Object.values(planned?.accounts??{})].map(a=>a?.password).filter(Boolean)
  const safe=error=>passwords.reduce((s,p)=>s.replaceAll(p,'[redacted]'),String(error?.message??error)).replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g,'[redacted-jwt]')
  const persist=async()=>{report.failures=report.checks.filter(row=>row.status==='failed').length+(report.preconditionFailure?1:0)+report.cleanup.filter(row=>!row.passed).length;report.notRun=report.checks.filter(row=>row.status==='not_run').length;await record(structuredClone(report))}
  await persist()
  let active
  async function step(name,evidence) {active.evidence.steps??=[];active.evidence.steps.push({name,at:new Date().toISOString(),...evidence});await persist()}
  async function check(id,run) {
    if(fixture.securityDiagnostic&&id!==fixture.securityDiagnostic)return
    active=report.checks.find(row=>row.id===id)
    if(accessControlV3RestCheckIds.includes(id))Object.assign(active.evidence,{layer:'rest',scope:'rest-submatrix',finalGateVerdict:false,...(id.includes('-T3-')?{gate:'T3'}:id.includes('-T9-')?{gate:'T9'}:{gates:['T3','T9']})})
    active.evidence.startedAt=new Date().toISOString();active.status='running';await persist()
    try {await run();active.passed=true;active.status='passed'}
    catch(error){active.status=error instanceof Unavailable?'not_run':'failed';active.evidence.error=safe(error);if(error.sideEffects)active.evidence.sideEffects=error.sideEffects}
    active.evidence.finishedAt=new Date().toISOString();await persist()
  }
  async function request(client,path,method='GET',body,revision,{contentType='application/json'}={}) {
    const started=performance.now()
    let response
    try{response=await client.request(path,{method,signal:AbortSignal.timeout(20_000),headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':contentType}),...(revision===undefined?{}:{'If-Match':'"'+revision+'"'})},...(body===undefined?{}:{body:contentType==='application/json'?JSON.stringify(body):body})})}
    catch(error){report.requests.push({check:active?.id,path,method,status:null,error:safe(error),elapsedMs:Math.ceil(performance.now()-started),at:new Date().toISOString()});await persist();throw error}
    report.requests.push({check:active?.id,path,method,status:response.status,elapsedMs:Math.ceil(performance.now()-started),at:new Date().toISOString()})
    // Never persist response bodies (accounts or provider error pages can contain secrets).
    const text=await response.text();let value
    try{value=text?JSON.parse(text):null}catch{value=null}
    await persist();return {status:response.status,ok:response.ok,value}
  }
  async function get(client,path) {const r=await request(client,path);assert.equal(r.status,200,'allowed GET baseline '+path);return r.value}
  async function login(account,label) {
    assert(account?.username&&account.password&&account.subject,'actual production account required')
    const client=new ProductionOAuthClient(base)
    const login=await client.login(account.username,account.password)
    const identity=await client.verifiedUiIdentity({applicationGroupId:applicationProject,subject:account.subject,audience:planned.expectedAudience})
    report.logins.push({check:active?.id,label,callbackPath:login.callbackPath,authenticated:login.authenticated,identity})
    await persist();return client
  }
  const manager=()=>login(planned.admin,'manager')
  const sql=query=>execFileSync('docker',['exec',observer.postgresContainer,'psql','-X','-U','kestra','-d','kestra','-v','ON_ERROR_STOP=1','-Atc',query],{encoding:'utf8',timeout:20_000,maxBuffer:1024*1024}).trim()

  const securitySnapshot=()=>effects.securitySnapshot()
  const securitySnapshotAsync=()=>effects.securitySnapshotAsync()
  async function deny(client,path,method,body,revision,{statuses=[403],code,invalidTenant=false,windowMs=fixture.effectsWindowMs??5000,contentType='application/json'}={}) {
    assert(windowMs>=5000&&windowMs<=60000,'bounded delayed-effect window required')
    const before=securitySnapshot()
    const evidence={expectedStatuses:statuses,expectedCode:code,before:before.hash,beforeSources:before.sources,windowMs,samples:[]}
    await step('before-denied-request',evidence)
    let result,requestFailure
    try{result=await request(client,path,method,body,revision,{contentType});evidence.status=result.status;evidence.code=result.value?.error??result.value?.code}
    catch(error){requestFailure=error;evidence.requestError=safe(error)}
    const started=performance.now()
    // Persist response failure AND all delayed hashes rather than throwing early.
    await step('denied-response',evidence)
    const observe=()=>{const current=securitySnapshot();evidence.samples.push({elapsedMs:Math.ceil(performance.now()-started),hash:current.hash,sources:current.sources})}
    observe()
    while(evidence.samples.at(-1).elapsedMs<windowMs){await delay(250);observe();await persist()}
    await step('denied-effects',evidence)
    if(requestFailure)throw requestFailure
    assert(statuses.includes(result.status),'unexpected denial HTTP '+result.status)
    if(result.status===400&&invalidTenant){assert(/tenant/i.test(JSON.stringify(result.value)),'400 must explicitly reject the tenant');evidence.tenantValidationRejected=true}
    if(code)assert.equal(evidence.code,code,'specific rejection reason required')
    assert(evidence.samples.every(sample=>sample.hash===before.hash),'denied operation changed identity, policy or business state')
    return {...evidence,responseValue:result.value}
  }
  async function quiesceBusiness(label) {
    const start=performance.now();let stableSince=start,last=effects.snapshot()
    const samples=[]
    try {
      do {
        await delay(250);const current=effects.snapshot(),now=performance.now()
        if(current.hash!==last.hash){stableSince=now;last=current}
        samples.push({elapsedMs:Math.ceil(now-start),hash:current.hash,sources:current.sources})
        assert(now-start<=30000,'business persistence did not become quiescent before '+label)
      }while(performance.now()-stableSince<5000)
    } finally {
      await step('business-quiescent',{label,stableWindowMs:5000,hash:last.hash,sources:last.sources,samples})
    }
  }
  async function restore(name,run) {
    try{await run();report.cleanup.push({check:active.id,name,passed:true});await persist()}
    catch(error){report.cleanup.push({check:active.id,name,passed:false,error:safe(error)});await persist();throw error}
  }
  async function readPermissionSnapshot(client) {
    const items=[];let total,revision
    for(let page=1;;page++) {
      const value=await get(client,permissionsPath+'?page='+page+'&size=100')
      assert(Array.isArray(value.items)&&Number.isSafeInteger(value.total)&&value.total>=0)
      assert(Number.isSafeInteger(value.parentRevision)&&value.parentRevision>0)
      total??=value.total;revision??=value.parentRevision
      assert.equal(value.total,total);assert.equal(value.parentRevision,revision,'permission pagination snapshot drift')
      items.push(...value.items);assert(items.length<=total)
      if(items.length===total)break
      assert(value.items.length&&page<1000,'permission pagination stalled')
    }
    assert.equal(new Set(items.map(item=>item.key)).size,items.length)
    const scopes={}
    for(const permission of items) {
      assert.equal(permission.implementationKind,'kestra-policy')
      for(const name of permission.scopeKeys) {
        const scope=scopes[name]??={description:permission.description,enabled:false,grants:[],managementGrants:[]}
        if(permission.enabled){scope.enabled=true;scope.grants.push(...permission.grants);scope.managementGrants.push(...permission.managementGrants)}
      }
    }
    return {applicationGroupId:applicationProject,clientId:'kestra-ui',revision,items,policy:{scopes}}
  }
  function permissionForScope(snapshot,name) {
    const matches=snapshot.items.filter(item=>item.scopeKeys.includes(name))
    assert.equal(matches.length,1,'security mutation requires one exact permission for scope '+name)
    assert.deepEqual(matches[0].scopeKeys,[name],'refusing to mutate a shared permission as a single scope')
    return matches[0]
  }
  async function saveScope(client,name,definition) {
    const before=await readPermissionSnapshot(client),original=permissionForScope(before,name)
    const input=permissionInput({...permissionInput(original),...structuredClone(definition)})
    const saved=await request(client,permissionsPath+'/'+encodeURIComponent(original.key),'PUT',input,original.revision)
    assert.equal(saved.status,200,'allowed permission save');same(Object.keys(saved.value),['key','revision','parentRevision'])
    assert.equal(saved.value.key,original.key);assert(saved.value.revision>original.revision)
    const after=await readPermissionSnapshot(client),stored=permissionForScope(after,name)
    same(permissionInput(stored),input);assert.equal(stored.revision,saved.value.revision)
    for(const other of before.items.filter(item=>item.key!==original.key)) {
      const current=after.items.find(item=>item.key===other.key)
      assert(current,'permission save removed another entity');same(permissionInput(current),permissionInput(other));assert.equal(current.revision,other.revision)
    }
    return saved.value
  }
  async function savePermissionInput(client,name,input) {
    const before=await readPermissionSnapshot(client),original=permissionForScope(before,name)
    assert.equal(input.key,original.key);same(input.scopeKeys,original.scopeKeys,'permission save must preserve scope associations')
    const saved=await request(client,permissionsPath+'/'+encodeURIComponent(original.key),'PUT',permissionInput(input),original.revision)
    assert.equal(saved.status,200,'allowed permission save');same(Object.keys(saved.value),['key','revision','parentRevision'])
    assert.equal(saved.value.key,original.key);assert(saved.value.revision>original.revision)
    const after=await readPermissionSnapshot(await manager()),stored=permissionForScope(after,name)
    same(permissionInput(stored),permissionInput(input));assert.equal(stored.revision,saved.value.revision)
    for(const other of before.items.filter(item=>item.key!==original.key)) {
      const current=after.items.find(item=>item.key===other.key)
      assert(current,'permission save removed another entity');same(permissionInput(current),permissionInput(other));assert.equal(current.revision,other.revision)
    }
    return saved.value
  }
  try {
    assert.equal(new URL(base).origin,base);assert.equal(planned?.base,base)
    if(!release?.pluginPublished)throw new Unavailable('No verified successful plugin CI artifact; runtime security checks not executed')
    assert(planned&&management&&effects?.snapshot&&observer,'planned, management, effects and explicit isolated observer required')
    assert.equal(management.base,base)
    assert(/^application-projects-bb-[0-9]+-[0-9]+$/.test(observer.composeProject),'isolated Compose project required')
    for(const id of [observer.postgresContainer,observer.kestraContainer]) {
      assert(/^[a-f0-9]{12,64}$/.test(id),'actual Docker container ID required')
      const label=execFileSync('docker',['inspect','-f','{{index .Config.Labels "com.docker.compose.project"}}',id],{encoding:'utf8',timeout:20000}).trim()
      assert.equal(label,observer.composeProject,'must not inspect user deployment')
    }
    const instance=new URL(base)
    assert(['127.0.0.1','localhost','[::1]'].includes(instance.hostname),'direct loopback isolated base required for destructive fault checks')
    const ports=JSON.parse(execFileSync('docker',['inspect','-f','{{json .NetworkSettings.Ports}}',observer.kestraContainer],{encoding:'utf8',timeout:20000}))
    assert(Object.values(ports).some(bindings=>(bindings??[]).some(binding=>binding.HostPort===(instance.port||'80'))),'base port must belong to the labelled isolated Kestra container')
    securitySnapshot()
  }catch(error){for(const row of report.checks)row.evidence.reason=safe(error);report.preconditionFailure=error instanceof Unavailable?null:safe(error);await persist();return report}

  async function auditDenials(client,probes,statuses,verifyBody,label='denial-continuous-audit') {
    const windowMs=fixture.effectsWindowMs??5000
    assert(windowMs>=5000&&windowMs<=60000,'bounded delayed-effect window required')
    const started=performance.now()
    const recordAudit=async evidence=>{
      if(evidence.error)evidence.error=safe(evidence.error)
      for(const row of evidence.rows)if(row.error)row.error=safe(row.error)
      await step(label,{...evidence,windowMs,concurrency:1,expectedStatuses:statuses,elapsedMs:Math.ceil(performance.now()-started)})
    }
    let evidence
    try {
      evidence=await auditBatch(probes,{
        concurrency:1,windowMs,intervalMs:250,maxGapMs:2000,
        snapshot:securitySnapshotAsync,
        send:({method,path,body})=>request(client,path,method,body),
        verify:(probe,response)=>{assert(statuses.includes(response.status),'unexpected denial HTTP '+response.status);verifyBody?.(response.value,probe.path)},
      })
    } catch(error) {
      if(error.evidence)await recordAudit(error.evidence)
      throw error.cause??error
    }
    await recordAudit(evidence)
  }
  const auditDeniedReads=async(client,paths,verifyBody)=>{
    // Read-only GET denials cannot carry per-request delayed side effects;
    // the group keeps ONE shared observation window: every request still
    // asserts its status and body immediately, and after the last response the
    // whole group is still observed for delayed identity/policy/business
    // state changes with the same sampling and the same failure semantics.
    // This replaces 5s-per-request windows that dominated the domain matrix.
    const windowMs=fixture.effectsWindowMs??5000
    assert(windowMs>=5000&&windowMs<=60000,'bounded delayed-effect window required')
    const before=securitySnapshot()
    const evidence={groupedDeniedReads:paths.length,before:before.hash,beforeSources:before.sources,windowMs,samples:[]}
    await step('before-grouped-denied-reads',evidence)
    for(const path of paths){
      const result=await request(client,path,'GET',undefined,undefined,{contentType:'application/json'})
      evidence.requests??=[];evidence.requests.push({path,status:result.status})
      await step('grouped-denied-read',{path,status:result.status})
      assert.equal(result.status,403,'unexpected denial HTTP '+result.status)
      verifyBody(result.value,path)
    }
    const started=performance.now()
    const observe=()=>{const current=securitySnapshot();evidence.samples.push({elapsedMs:Math.ceil(performance.now()-started),hash:current.hash,sources:current.sources})}
    observe()
    while(evidence.samples.at(-1).elapsedMs<windowMs){await delay(250);observe();await persist()}
    await step('grouped-denied-effects',evidence)
    assert(evidence.requests.every(item=>item.status===403),'grouped denied reads must all be rejections')
    assert(evidence.samples.every(sample=>sample.hash===before.hash),'grouped denied reads changed identity, policy or business state')
  }
  const legacyRoutes=(serial=false)=>check('legacy-write-api-removed',async()=>{
    const client=await manager()
    await quiesceBusiness('legacy-write-api-removed')
    const sourceRoot=new URL('../kestra-plugin-rbac/src/main/java/',import.meta.url),sources=[]
    function inspectRoutes(directory) {
      for(const entry of readdirSync(directory,{withFileTypes:true})) {
        const location=new URL(entry.name+(entry.isDirectory()?'/':''),directory)
        if(entry.isDirectory())inspectRoutes(location)
        else if(entry.name.endsWith('.java')) {
          const source=readFileSync(location,'utf8')
          if(!/@Controller\s*(?:\(|(?:\r?\n|\s)*public\s)/.test(source))continue
          for(const match of source.matchAll(/@(Controller|Get|Post|Put|Delete|Patch)\s*\(\s*"([^"]*)"/g))
            assert(!/(?:scope-declarations|runtime-permissions)(?:\/|$)/.test(match[2]),'retired route remains registered in source: '+location.pathname)
          sources.push({path:location.pathname.slice(sourceRoot.pathname.length),sha256:hash(source)})
        }
      }
    }
    inspectRoutes(sourceRoot)
    await step('legacy-route-registration-source-evidence',{sourceOnly:true,notRuntimeRouteIntrospection:true,contract:'retired routes are unregistered; unmapped requests may be rejected by the earlier authorization gate',sources})
    const probes=[
      ['POST',api+'/roles',{id:'removed-role',name:'Removed role',grants:[]}],
      ['PUT',api+'/roles/removed-role',{id:'removed-role',name:'Removed role',grants:[]}],
      ['DELETE',api+'/roles/removed-role',undefined],
      ['PUT',api+'/bindings',{subject:planned.admin.subject,roles:['removed-role']}],
      ['PUT',api+'/role-mappings',{trustedRole:'admin',roles:['removed-role']}],
      ['GET',api+'/policy',undefined],
      ['GET',api+'/projects',undefined],
      ['GET',api+'/identity/projects',undefined],
      ...['scope-declarations','runtime-permissions'].flatMap(resource=>{
        const root=groupPath+'/applications/'+key('kestra-ui')+'/'+resource
        return [['GET',root,undefined],['POST',root,{}],['PUT',root,{}],['DELETE',root,undefined],
          ['GET',root+'/'+scopeNames.readA,undefined],['POST',root+'/'+scopeNames.readA,{}],['PUT',root+'/'+scopeNames.readA,{}],['DELETE',root+'/'+scopeNames.readA,undefined],
          ...(resource==='runtime-permissions'?['GET','POST','PUT','DELETE'].map(method=>[method,root+'/scopes/'+scopeNames.readA,['POST','PUT'].includes(method)?{}:undefined]):[])]
      }),
    ].map(([method,path,body],id)=>({id,method,path,body}))
    assert.equal(probes.length,28)
    const windowMs=fixture.effectsWindowMs??5000
    assert(windowMs>=5000&&windowMs<=60000,'bounded delayed-effect window required')
    if(serial){
      for(const {method,path,body} of probes)await deny(client,path,method,body,undefined,{statuses:[403,404],windowMs})
      return
    }
    await auditDenials(client,probes,[403,404],undefined,'legacy-denial-continuous-audit')
  })
  if(fixture.legacyAuditDiagnostic!==undefined){
    assert(['serial','continuous'].includes(fixture.legacyAuditDiagnostic),'unknown legacy audit diagnostic')
    await legacyRoutes(fixture.legacyAuditDiagnostic==='serial')
    return report // Deliberately incomplete, never a security fragment pass.
  }

  await check('last-application-group-administrator',async()=>{
    let client=await manager()
    // Prove an actual identity-directory write is allowed, then restore its field.
    const baselinePath=groupPath+'/scopes/'+encodeURIComponent(scopeNames.readA)
    const baselineScope=await get(client,baselinePath)
    try {
      await management.mutateDirectory(baselinePath,'PUT',{...directoryScopeInput(baselineScope),description:baselineScope.description+' [identity allowed baseline]'},baselineScope.revision)
      const saved=await get(await manager(),baselinePath)
      assert.notEqual(saved.description,baselineScope.description)
      await step('allow-write-baseline',{scope:scopeNames.readA,savedDescription:true})
    }finally{await restore('identity-directory-baseline-description',async()=>{
      const current=await get(await manager(),baselinePath)
      await management.mutateDirectory(baselinePath,'PUT',directoryScopeInput(baselineScope),current.revision)
      assert.equal((await get(await manager(),baselinePath)).description,baselineScope.description)
    })}
    client=await manager()
    const builtin=await get(client,groupPath)
    assert.equal(builtin.builtIn,true,'installation group must have explicit persisted builtin identity')
    await deny(client,groupPath,'DELETE',undefined,builtin.revision,{statuses:[409],code:'protected_group'})
    assert.equal((await get(await manager(),groupPath)).id,builtin.id,'builtin group deletion changed the catalog')
    const assignments=await get(client,groupPath+'/scope-grants?page=1&size=100')
    assert(assignments.items&&assignments.total===assignments.items.length,'complete assignment baseline required')
    const scopes=await get(client,groupPath+'/scopes?page=1&size=100')
    assert(scopes.items&&scopes.total===scopes.items.length,'complete scope baseline required')
    const actual=await readPermissionSnapshot(client)
    const known=new Set(scopes.items.map(scope=>scope.key))
    const managers=new Set(Object.entries(actual.policy.scopes).filter(([name,scope])=>known.has(name)&&scope.enabled&&scope.managementGrants.some(grant=>grant.domain==='IDENTITY'&&grant.actions.includes('MANAGE'))).map(([name])=>name))
    const administrators=assignments.items.filter(a=>a.scopeKeys.some(s=>managers.has(s)))
    if(administrators.length!==1||administrators[0].subject!==planned.admin.subject)throw new Unavailable('Test requires sole assigned identity administrator; refusing to alter other accounts')
    const path=groupPath+'/scope-grants/detail?subject='+encodeURIComponent(planned.admin.subject)
    const original=await get(client,path)
    await step('allow-baseline',{subject:original.subject,administratorCount:1,applicationGroupScopes:original.scopeKeys})
    try{await deny(client,path,'PUT',{issuer:base,subject:original.subject,scopeKeys:original.scopeKeys.filter(s=>!managers.has(s))},original.revision,{statuses:[409],code:'last_administrator'})}
    finally{await restore('last-application-group-administrator-unchanged',async()=>{
      same(await get(await manager(),path),original)
      await step('restoration-verified',{unchanged:true,subject:original.subject})
    })}
  })

  await check('last-application-policy-administrator',async()=>{
    const client=await manager(),projection=await readPermissionSnapshot(client)
    const managerScopes=Object.entries(projection.policy.scopes).filter(([,s])=>s.enabled&&s.managementGrants.some(g=>g.domain==='LOCAL_POLICY'&&g.actions.includes('MANAGE')&&(!(g.applicationGroupIds?.length)||g.applicationGroupIds.includes(applicationProject))))
    if(managerScopes.length!==1)throw new Unavailable('Exactly one local management binding required; no bulk administrator removal')
    const [name]=managerScopes[0],original=permissionInput(permissionForScope(projection,name))
    // A real, reversible allowed write proves write authentication, CSRF and CAS.
    try {
      await savePermissionInput(client,name,{...original,description:original.description+' [security allowed baseline]'})
      await step('allow-baseline',{scope:name,savedDescription:true})
    }finally{await restore('local-manager-description',async()=>{await savePermissionInput(await manager(),name,original)})}
    const fresh=await manager(),policy=await readPermissionSnapshot(fresh),permission=permissionForScope(policy,name)
    try{await deny(fresh,permissionsPath+'/'+permission.key,'PUT',{...permissionInput(permission),enabled:false},permission.revision,{statuses:[409],code:'last_administrator'})}
    finally{await restore('last-local-administrator-unchanged',async()=>{
      same(await get(await manager(),permissionsPath+'/'+permission.key),permission)
      await step('restoration-verified',{unchanged:true,scope:name})
    })}
  })

  await check('application-policy-unregistered-group-denied',async()=>{
    const id='security-unregistered-'+randomBytes(6).toString('hex'),path=api+'/application-groups/'+id
    let attempted=false,permissionAttempted=false,managerScope,managerPermission
    const before=await readPermissionSnapshot(await manager())
    try {
      attempted=true
      const response=await request(await manager(),api+'/application-groups','POST',{id,tenant:'main',description:'',displayName:'Isolated group without current application'})
      assert.equal(response.status,200)
      const group=await get(await manager(),path)
      assert.equal(group.id,id);assert.equal(group.active,true)
      same(await readPermissionSnapshot(await manager()),before,'group creation changed application policy storage')
      const granted=(await get(await manager(),groupPath+'/scope-grants/detail?subject='+encodeURIComponent(planned.admin.subject))).scopeKeys
      const candidates=before.items.filter(permission=>permission.enabled&&permission.scopeKeys.some(scope=>granted.includes(scope))&&permission.managementGrants.some(grant=>grant.domain==='LOCAL_POLICY'&&grant.actions.includes('READ')&&grant.actions.includes('MANAGE')))
      assert.equal(candidates.length,1,'one exact current administrator permission required for temporary target authorization')
      const candidate=candidates[0];assert.equal(candidate.scopeKeys.length,1,'refusing to modify a shared scope permission')
      managerScope=candidate.scopeKeys[0];managerPermission=permissionInput(candidate)
      const authorized={...structuredClone(managerPermission),managementGrants:managerPermission.managementGrants.map(grant=>grant.domain==='LOCAL_POLICY'
        ?{...structuredClone(grant),applicationGroupIds:[...new Set([...(grant.applicationGroupIds.length?grant.applicationGroupIds:[applicationProject]),id])]}:structuredClone(grant))}
      permissionAttempted=true
      await savePermissionInput(await manager(),managerScope,authorized)
      const fresh=await manager(),capabilities=await get(fresh,api+'/capabilities?applicationGroupId='+encodeURIComponent(id))
      assert.equal(capabilities.localPolicyRead,true);assert.equal(capabilities.localPolicyManage,true)
      await step('allow-baseline',{groupCreateStatus:200,groupRead:true,applicationGroupId:id,policyRevision:before.revision})
      const target=path+'/applications/'+key('kestra-ui')+'/permissions'
      await deny(await manager(),target,'GET',undefined,undefined,{statuses:[404]})
      await deny(await manager(),target,'POST',{key:'unregistered',name:'Unregistered',description:'',scopeKeys:[],enabled:true,grants:[],managementGrants:[]},1,{statuses:[404]})
    } finally {
      if(permissionAttempted)await restore('unregistered-group-local-policy-targets',async()=>{
        await savePermissionInput(await manager(),managerScope,managerPermission)
        same((await readPermissionSnapshot(await manager())).items.map(permissionInput),before.items.map(permissionInput),'temporary target authorization must restore exact permission content')
      })
      if(attempted)await restore('delete-empty-unregistered-application-group',async()=>{
        const client=await manager(),existing=await request(client,path)
        if(existing.status===200) {
          const deletion=await request(client,path,'DELETE',undefined,existing.value.revision)
          assert.equal(deletion.status,200,'empty ordinary group deletion must be supported')
        }else assert([403,404].includes(existing.status),'unexpected cleanup group state')
        const groups=await get(await manager(),api+'/application-groups?page=1&size=100')
        assert.equal(groups.total,groups.items.length,'complete group cleanup list required')
        assert(!groups.items.some(group=>group.id===id),'ordinary group was not deleted')
        same((await readPermissionSnapshot(await manager())).items.map(permissionInput),before.items.map(permissionInput))
        await step('restoration-verified',{applicationGroupId:id,deleted:true,policyUnchanged:true})
      })
    }
  })

  await check('scope-metadata-independent-of-application-policy',async()=>{
    const directoryPath=groupPath+'/scopes/'+encodeURIComponent(scopeNames.readA)
    const before=await readPermissionSnapshot(await manager())
    const original=await get(await manager(),directoryPath)
    const peer=await get(await manager(),groupPath+'/scopes/'+encodeURIComponent(scopeNames.writeB))
    const reader=planned.accounts.reader
    const allowed='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.a)+'/allowed-id'
    const outside='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.b)+'/other-id'
    const baseline=await login(reader,'metadata-before-change')
    assert.equal((await request(baseline,allowed)).status,200);assert.equal((await request(baseline,outside)).status,403)
    let attempted=false
    try {
      attempted=true
      await management.mutateDirectory(directoryPath,'PUT',{key:original.key,name:original.name+' metadata review',description:original.description+' [metadata only]'},original.revision)
      const changed=await get(await manager(),directoryPath)
      assert.equal(changed.key,original.key);assert.notEqual(changed.name,original.name);assert.notEqual(changed.description,original.description)
      same(await readPermissionSnapshot(await manager()),before,'group metadata changed application policy or its revision')
      assert.equal((await request(baseline,allowed)).status,200,'metadata-only scope change revoked the original session')
      await deny(baseline,outside,'GET',undefined,undefined,{statuses:[403]})
      const fresh=await login(reader,'metadata-after-change')
      assert.equal((await request(fresh,allowed)).status,200);assert.equal((await request(fresh,outside)).status,403)
      const client=await manager()
      await deny(client,directoryPath,'PUT',{key:'renamed-scope',name:changed.name,description:changed.description},changed.revision,{statuses:[400]})
      await deny(client,directoryPath,'PUT',{key:changed.key,name:peer.name,description:changed.description},changed.revision,{statuses:[409],code:'scope_name_exists'})
      await deny(client,directoryPath,'DELETE',undefined,changed.revision,{statuses:[409],code:'scope_in_use'})
      same(await get(await manager(),directoryPath),changed)
      same(await readPermissionSnapshot(await manager()),before)
      await step('metadata-independent-allow-deny',{scopeKey:changed.key,policyRevision:before.revision,roleNameChanged:true,descriptionChanged:true,resourceAllowed:200,resourceOutsideDenied:403,keyRenameRejected:true,duplicateNameRejected:true,referencedDeleteRejected:true})
    } finally {
      if(attempted)await restore('scope-metadata-restored-without-policy-save',async()=>{
        const current=await get(await manager(),directoryPath)
        await management.mutateDirectory(directoryPath,'PUT',directoryScopeInput(original),current.revision)
        const restored=await get(await manager(),directoryPath)
        same(directoryScopeInput(restored),directoryScopeInput(original))
        same(await readPermissionSnapshot(await manager()),before)
        await step('restoration-verified',{scopeKey:original.key,policyRevisionUnchanged:true})
      })
    }
  })

  await check('csv-export-query-domain',async()=>{
    const account=planned.accounts.reader
    const path=groupPath+'/scope-grants/detail?subject='+encodeURIComponent(account.subject)
    const csvPath='/api/v1/main/executions/export/by-query/csv'
    const original=await get(await manager(),path)
    assert(original.scopeKeys.includes(scopeNames.readA))
    let changed=false
    try {
      const client=await login(account,'csv-before-revoke')
      const response=await client.request(csvPath,{headers:{Accept:'text/csv'}})
      assert.equal(response.status,200,'authorized CSV export failed: HTTP '+response.status)
      assert(/text\/csv/i.test(response.headers.get('content-type')??''),'CSV content type missing')
      assert(/attachment;\s*filename=executions\.csv/i.test(response.headers.get('content-disposition')??''),'CSV disposition missing')
      const csv=await response.text()
      assert(csv.startsWith('id,'),'CSV header missing')
      assert(csv.includes(namespaceDomains.a),'authorized CSV omitted the granted namespace')
      assert(!csv.includes(namespaceDomains.b),'CSV leaked namespace B')
      assert(!csv.includes(namespaceDomains.outside),'CSV leaked the outside namespace')
      await step('authorized-csv',{status:response.status,bytes:Buffer.byteLength(csv),rows:csv.trimEnd().split(/\r?\n/).length,containsA:true,containsB:false,containsOutside:false})
      await management.login()
      changed=true
      await management.request(path,'PUT',{issuer:base,subject:account.subject,scopeKeys:[]},original.revision)
      await management.reauthenticateGroup(applicationProject)
      const denied=await request(client,csvPath)
      assert([401,403].includes(denied.status),'revoked CSV reconnect remained authorized')
      await step('revoked-csv-reconnect',{status:denied.status})
    }finally{
      if(changed)await restore('csv-subject-scopes',async()=>{
        await management.reauthenticateGroup(applicationProject)
        const current=await management.request(path)
        await management.mutateDirectory(path,'PUT',{issuer:base,subject:account.subject,scopeKeys:original.scopeKeys},current.revision)
        const response=await (await login(account,'csv-restored')).request(csvPath,{headers:{Accept:'text/csv'}})
        assert.equal(response.status,200,'restored CSV export failed: HTTP '+response.status)
        const csv=await response.text()
        assert(csv.includes(namespaceDomains.a),'restored CSV omitted the granted namespace')
        assert(!csv.includes(namespaceDomains.b),'restored CSV leaked namespace B')
        await step('restoration-verified',{status:response.status,bytes:Buffer.byteLength(csv)})
      })
    }
  })

  await check('ai-no-provider-fails-closed',async()=>{
    const admin=await manager()
    const configuration=await get(admin,'/api/v1/configs')
    assert.equal(configuration.isAiApiKeyConfigured,false,'runtime must report no configured AI provider')
    const aiCounts=()=>Object.fromEntries(['ai_agent_thread','ai_agent_message','executions','execution_queued'].map(table=>{
      const present=sql("SELECT to_regclass('public."+table+"') IS NOT NULL")==='t'
      return [table,present?{present,count:Number(sql('SELECT count(*) FROM '+table)),hash:sql("SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY row_to_json(t)::text),'')) FROM "+table+" t")}:{present:false}]
    }))
    const before=aiCounts(),statuses=[]
    const evidence={providerConfigured:configuration.isAiApiKeyConfigured,providerBranchExercised:false,before,statuses,aiObservation:{intervalMs:1000,samples:[]}}
    // Persist before requests and continuously retain partial results, including failures.
    active.evidence.aiUnavailable=evidence
    await persist()
    let sampling=true,samplingError,requestError
    const started=Date.now()
    const sample=async()=>{
      evidence.aiObservation.samples.push({elapsedMs:Date.now()-started,snapshot:aiCounts()})
      await persist()
    }
    const sampler=(async()=>{
      try {while(sampling){await sample();await delay(1000)}}
      catch(error){samplingError=error;evidence.aiObservation.error=safe(error)}
    })()
    try {
      const {observation}=await effects.observeDenied(async()=>{
        for(const [role,client] of [['manager',admin],['reader',await login(planned.accounts.reader,'ai-no-provider')]]) {
          const root='/api/v1/main/ai/threads'
          const operations=[
            [root,'POST',{mode:'ASK',title:'P6 unavailable probe'}],
            [root+'/p6-unavailable','GET'],
            [root+'/p6-unavailable/chat','POST',{prompt:'Must not run without a provider.',mode:'ASK',additionalContext:null,providerId:null}],
            ...['APPROVE','REJECT','APPROVE'].map(decision=>[root+'/p6-unavailable/confirm','POST',{confirmationId:'p6-missing',decision,reason:'P6 probe',providerId:null}]),
          ]
          for(const [path,method,body] of operations) {
            const response=await request(client,path,method,body)
            const providerUnavailable=response.status===503&&[response.value?.message,...(response.value?._embedded?.errors??[]).map(error=>error.message)]
              .includes('AI Copilot is not available: no AI provider is configured or reachable.')
            statuses.push({role,method,path,decision:body?.decision??null,status:response.status,boundary:response.status===403?'http-forbidden':providerUnavailable?'provider-unavailable':'unexpected'})
            evidence.providerBranchExercised||=providerUnavailable
            await persist()
          }
        }
        return statuses
      },responses=>assert(responses.every(response=>response.status===403||response.status===503&&response.boundary==='provider-unavailable'),'AI entry point did not return a recognized rejection'),{windowMs:fixture.effectsWindowMs??5000})
      evidence.observation=observation
    } catch(error) {
      requestError=error;evidence.requestFailure=safe(error)
      if(error.sideEffects)evidence.observation=error.sideEffects
    } finally {
      sampling=false
      await sampler
      try {await sample();evidence.after=aiCounts()}
      catch(error){samplingError??=error;evidence.aiObservation.error=safe(error)}
      evidence.aiObservation.observedMs=Date.now()-started
      evidence.coverage=evidence.providerBranchExercised?'provider-unavailable':'http-rejection-only; provider branch not exercised'
      await persist()
    }
    if(requestError)throw requestError
    if(samplingError)throw samplingError
    assert(evidence.aiObservation.observedMs>=5000,'AI observation window too short')
    for(const observed of evidence.aiObservation.samples)assert.deepEqual(observed.snapshot,before,'AI/execution storage changed during the observation window')
    assert.deepEqual(evidence.after,before,'Unavailable AI entry points changed AI/execution storage or table presence')
    await step('ai-unavailable-no-side-effects',evidence)
  })

  await check('rest-subject-revoke',async()=>{
    const account=planned.accounts.reader
    const path=groupPath+'/scope-grants/detail?subject='+encodeURIComponent(account.subject)
    const businessPath='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.a)+'/allowed-id'
    const oldClient=await login(account,'subject-before-revoke')
    assert.equal((await request(oldClient,businessPath)).status,200)
    const original=await get(await manager(),path)
    assert(original.scopeKeys.includes(scopeNames.readA))
    const bound=fixture.revokeWindowMs??60000
    assert(bound>0&&bound<=60000,'explicit bounded revocation contract required')
    let changed=false
    const suffix=randomBytes(5).toString('hex'),streamFlowId='stream-revoke-'+suffix
    const streamPath='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.a)+'/'+encodeURIComponent(streamFlowId)
    const streamSource=`id: ${streamFlowId}\nnamespace: ${namespaceDomains.a}\ndescription: Subject revocation stream boundary\ntasks:\n  - id: wait\n    type: io.kestra.plugin.core.flow.Pause\n    pauseDuration: PT75S\n  - id: done\n    type: io.kestra.plugin.core.debug.Return\n    format: stream-revocation\n`
    const openStream=async endpoint=>{
      const controller=new AbortController(),events=[]
      const response=await oldClient.request(endpoint,{headers:{Accept:'text/event-stream'},signal:controller.signal})
      assert.equal(response.status,200,'SSE authorization baseline failed for '+endpoint)
      const terminal=(async()=>{
        try {
          const reader=response.body.getReader(),decoder=new TextDecoder();let buffer=''
          for(;;) {
            const chunk=await reader.read()
            if(chunk.done)return {terminated:true,error:null}
            buffer+=decoder.decode(chunk.value,{stream:true})
            let split
            while((split=buffer.indexOf('\n\n'))>=0) {
              const raw=buffer.slice(0,split);buffer=buffer.slice(split+2)
              events.push({elapsedMs:Math.ceil(performance.now()),id:raw.match(/^id: (.*)$/m)?.[1]??null})
            }
          }
        }catch(error){return {terminated:false,error:{name:error.name,message:error.message}}}
      })()
      const opened=performance.now()
      while(events.length===0&&performance.now()-opened<5000)await delay(50)
      assert(events.length>0,'SSE baseline event missing for '+endpoint)
      return {endpoint,events,terminal,controller}
    }
    let streamFlowCreated=false,streamExecution,streams
    try {
      const admin=await manager()
      const createStreamFlow=await admin.request('/api/v1/main/flows',{method:'POST',headers:{'Content-Type':'application/x-yaml'},body:streamSource})
      assert(createStreamFlow.ok,'stream flow creation failed: HTTP '+createStreamFlow.status+' '+await createStreamFlow.text())
      streamFlowCreated=true
      const executionSeed=await admin.request('/api/v1/main/executions/'+encodeURIComponent(namespaceDomains.a)+'/'+encodeURIComponent(streamFlowId),{method:'POST',body:new FormData()})
      if(!executionSeed.ok)throw new Error('stream execution creation failed: HTTP '+executionSeed.status+' '+await executionSeed.text())
      streamExecution=await executionSeed.json()
      streams=[await openStream('/api/v1/main/executions/'+encodeURIComponent(streamExecution.id)+'/follow'),await openStream('/api/v1/main/logs/'+encodeURIComponent(streamExecution.id)+'/follow')]
      await step('sse-baseline',{executionId:streamExecution.id,streams:streams.map(stream=>({endpoint:stream.endpoint,baselineEvents:stream.events.length}))})
      await management.login()
      const start=performance.now(),at=new Date().toISOString()
      changed=true // A transport failure may occur after the transaction committed.
      await management.request(path,'PUT',{issuer:base,subject:account.subject,scopeKeys:[]},original.revision)
      const mutationReturnedMs=Math.ceil(performance.now()-start)
      const samples=[];let denied=false
      while(performance.now()-start<bound) {
        const response=await request(oldClient,businessPath)
        samples.push({elapsedMs:Math.ceil(performance.now()-start),status:response.status})
        if([401,403].includes(response.status)){denied=true;break}
        assert.equal(response.status,200,'infrastructure failure cannot prove revocation');await delay(100)
      }
      const reconnect=[]
      for(const stream of streams) {
        const response=await oldClient.request(stream.endpoint,{headers:{Accept:'text/event-stream'},signal:AbortSignal.timeout(20_000)})
        reconnect.push({endpoint:stream.endpoint,status:response.status})
        await response.body?.cancel()
      }
      const streamOutcomes=await Promise.all(streams.map(stream=>stream.terminal))
      const streamRevocationAt=performance.now(),streamRevocationMs=Math.ceil(streamRevocationAt-start)
      const postRevocationEvents=streams.map(stream=>stream.events.filter(event=>event.elapsedMs>=streamRevocationAt).length)
      await step('sse-revocation',{subject:account.subject,boundMs:bound,revokedAt:at,mutationReturnedMs,streamRevocationMs,reconnect,outcomes:streamOutcomes.map(outcome=>({terminated:outcome.terminated,error:outcome.error})),postRevocationEvents})
      assert(reconnect.every(row=>[401,403].includes(row.status)),'revoked SSE reconnect remained authorized')
      assert(streamRevocationMs<=bound,'SSE revocation deadline exceeded')
      assert(streamOutcomes.every(outcome=>outcome.terminated||outcome.error),'SSE connection did not terminate')
      assert(postRevocationEvents.every(count=>count===0),'SSE delivered an event after revocation')
      await step('old-cookie-revocation',{subject:account.subject,revokedAt:at,mutationReturnedMs,boundMs:bound,samples})
      assert(denied&&samples.at(-1).elapsedMs<=bound,'revocation deadline exceeded')
      await management.reauthenticateGroup(applicationProject)
      const settledAdmin=await management.login()
      const settledDeadline=performance.now()+90_000
      let settledExecution
      do {
        const response=await settledAdmin.request('/api/v1/main/executions/'+encodeURIComponent(streamExecution.id));assert.equal(response.status,200)
        settledExecution=await response.json()
        if(settledExecution.state?.current==='SUCCESS')break
        await delay(500)
      }while(performance.now()<settledDeadline)
      assert.equal(settledExecution?.state?.current,'SUCCESS','authorized stream execution must settle before denied-effect observations')
      await step('authorized-stream-execution-settled',{executionId:streamExecution.id,state:settledExecution.state.current})
      // SUCCESS settles execution state, not the final queue events. Observe the
      // allowed operation becoming quiescent before starting either denial.
      // This is the existing 5s stable/30s bounded precondition, not a relaxed
      // denied-operation window: queue mutations during deny still fail.
      await quiesceBusiness('subject-revocation-authorized-stream-settled')
      await deny(oldClient,businessPath,'GET',undefined,undefined,{statuses:[401,403]})
      const fresh=await login(account,'subject-after-revoke')
      const identity=await fresh.verifiedUiIdentity({applicationGroupId:applicationProject,subject:account.subject,audience:planned.expectedAudience})
      same(identity.applicationGroupScopes,[])
      await deny(fresh,businessPath,'GET',undefined,undefined,{statuses:[403]})
      await step('fresh-identity-denied',{subject:account.subject,applicationGroupScopes:identity.applicationGroupScopes})
    }finally{
      if(changed)await restore('subject-project-scopes',async()=>{
        await management.reauthenticateGroup(applicationProject);const current=await management.request(path)
        await management.mutateDirectory(path,'PUT',{issuer:base,subject:account.subject,scopeKeys:original.scopeKeys},current.revision)
        const response=await request(await login(account,'subject-restored'),businessPath);assert.equal(response.status,200)
        same((await get(await manager(),path)).scopeKeys,original.scopeKeys)
        await step('restoration-verified',{allowedStatus:response.status,subject:account.subject})
      })
      if(streamFlowCreated)await restore('subject-revocation-stream-resources',async()=>{
        for(const stream of streams??[])stream?.controller.abort()
        const admin=await management.login()
        const deadline=performance.now()+90_000;let execution
        do {
          const response=await admin.request('/api/v1/main/executions/'+encodeURIComponent(streamExecution.id));assert.equal(response.status,200)
          execution=await response.json()
          if(execution.state?.current==='SUCCESS')break
          await delay(500)
        }while(performance.now()<deadline)
        assert.equal(execution?.state?.current,'SUCCESS','stream execution did not terminate during cleanup')
        const deletion=await admin.request(streamPath,{method:'DELETE'})
        assert(deletion.ok,'stream flow cleanup failed: HTTP '+deletion.status)
        await step('stream-resources-restored',{executionId:streamExecution.id,state:execution.state.current,flowDeleted:true})
      })
    }
  })

  if(fixture.securityDiagnostic){report.diagnostic={scope:'rest-subject-revoke-only',completed:report.checks.find(row=>row.id===fixture.securityDiagnostic)?.passed===true};await persist();return report}

  await check('management-target-action-cross-scope-denied',async()=>{
    const suffix=randomBytes(5).toString('hex'),target='security-manage-b-'+suffix
    const readScope='security-'+suffix+'-read-own',manageScope='security-'+suffix+'-manage-other-write-a'
    const account={username:'security-split-'+suffix,subject:'security-split-'+suffix,password:randomBytes(24).toString('base64url')+'aA1!'}
    passwords.push(account.password)
    const original=await readPermissionSnapshot(await manager()),originalScopes=structuredClone(original.policy.scopes)
    const originalSupport=(await get(await manager(),management.applicationPath(applicationProject))).supportedScopeKeys
    const groupMetadata=api+'/application-groups/'+target
    const assignmentPath=groupPath+'/scope-grants/detail?subject='+encodeURIComponent(account.subject)
    const policyFor=(namespace,actions,managementActions,targets)=>({description:'Independent exact security scope '+namespace,enabled:true,
      grants:[{scope:'NAMESPACE',tenant:'main',namespace,resource:'FLOW',actions,ids:[],allIds:true}],
      managementGrants:[{domain:'LOCAL_POLICY',actions:managementActions,applicationGroupIds:targets}]})
    const definitions={[readScope]:policyFor(namespaceDomains.b,['READ','LIST'],['READ'],[applicationProject]),
      [manageScope]:policyFor(namespaceDomains.a,['READ','LIST','UPDATE'],['MANAGE'],[target])}
    const createdScopes=[],permissions=[],cleanupFailures=[]
    let targetAttempted=false,userAttempted=false,assignmentAttempted=false,businessOriginal,businessAttempted=false
    const readBusiness='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.b)+'/other-id'
    const writeBusiness='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.a)+'/allowed-id'
    const cleanupAttempt=async(name,run)=>{try{await restore(name,run)}catch(error){cleanupFailures.push(safe(error))}}
    try {
      targetAttempted=true
      const created=await request(await manager(),api+'/application-groups','POST',{id:target,tenant:'main',description:'',displayName:'Security management target without Kestra membership'})
      assert.equal(created.status,200);assert.equal(created.value.id,target)
      same(await readPermissionSnapshot(await manager()),original,'group creation must not save any application policy')
      for(const name of [readScope,manageScope]) {
        const current=await get(await manager(),groupPath);createdScopes.push(name)
        await management.mutateDirectory(groupPath+'/scopes','POST',{key:name,name:'Security role '+name,description:'Declared scope metadata only'},current.revision)
        permissions.push(applicationPermission(name).key)
        await management.saveTypedPermission(applicationProject,name,definitions[name])
      }
      userAttempted=true
      const user=await request(await manager(),api+'/users','POST',{username:account.username,name:'Security split scope test account',email:account.username+'@acceptance.invalid'})
      assert.equal(user.status,201);assert.equal(user.value.subject,account.subject);assert(user.value.temporaryPassword)
      passwords.push(user.value.temporaryPassword)
      await new ProductionOAuthClient(base).changeTemporaryPassword(account.username,user.value.temporaryPassword,account.password)
      user.value.temporaryPassword=undefined
      const current=await get(await manager(),groupPath);assignmentAttempted=true
      await management.mutateDirectory(groupPath+'/scope-grants','POST',{issuer:base,subject:account.subject,scopeKeys:[readScope,manageScope]},current.revision)
      const actor=await login(account,'split-scope-real-issuance')
      const identity=await actor.verifiedUiIdentity({applicationGroupId:applicationProject,subject:account.subject,audience:planned.expectedAudience})
      same(identity.applicationGroupScopes,[readScope,manageScope])
      const readable=await readPermissionSnapshot(actor)
      assert.equal(readable.applicationGroupId,applicationProject);assert.equal(readable.clientId,'kestra-ui')
      for(const name of [readScope,manageScope])same(readable.policy.scopes[name],definitions[name])
      const readOriginal=await get(actor,readBusiness+'?source=true');businessOriginal=await get(actor,writeBusiness+'?source=true')
      assert(/^description:.*$/m.test(readOriginal.source)&&/^description:.*$/m.test(businessOriginal.source),'real source descriptions required')
      const description='Security allowed A write '+suffix
      const edited=businessOriginal.source.replace(/^description:.*$/m,'description: '+description)
      assert.notEqual(edited,businessOriginal.source);businessAttempted=true
      assert.equal((await request(actor,writeBusiness,'PUT',edited,undefined,{contentType:'application/x-yaml'})).status,200)
      assert.equal((await get(actor,writeBusiness+'?source=true')).description,description)
      await quiesceBusiness('cross-scope-after-allowed-a-write')
      await step('allow-baseline',{identity,applicationGroupId:applicationProject,otherManagementTarget:target,applicationPolicyRead:200,businessAWrite:200,businessBRead:200,persistedDescription:description,
        managementGrants:{[readScope]:definitions[readScope].managementGrants,[manageScope]:definitions[manageScope].managementGrants}})
      async function listFlows(client,namespace) {
        const records=[],seen=new Set();let total
        for(let page=1;;page++) {
          const query=new URLSearchParams({page:String(page),size:'25',...(namespace?{'filters[namespace][EQUALS]':namespace}:{})})
          const value=await get(client,'/api/v1/main/flows/search?'+query)
          assert(Array.isArray(value.results)&&Number.isSafeInteger(value.total)&&value.total>=0)
          total??=value.total;assert.equal(value.total,total,'authorized flow total changed during pagination')
          for(const row of value.results) {
            assert(typeof row.namespace==='string'&&typeof row.id==='string')
            const identifier=row.namespace+'/'+row.id;assert(!seen.has(identifier),'duplicate authorized list row');seen.add(identifier)
            records.push({namespace:row.namespace,id:row.id})
          }
          if(records.length===total)return {records,total}
          assert(value.results.length&&records.length<total&&page<1000,'authorized list pagination stalled')
        }
      }
      const expectedA=await listFlows(await manager(),namespaceDomains.a),expectedB=await listFlows(await manager(),namespaceDomains.b)
      assert(expectedA.records.every(row=>row.namespace===namespaceDomains.a));assert(expectedB.records.every(row=>row.namespace===namespaceDomains.b))
      const actual=await listFlows(actor)
      assert(actual.records.every(row=>[namespaceDomains.a,namespaceDomains.b].includes(row.namespace)),'multi-role list leaked an outside or descendant namespace')
      same(actual.records,[...expectedA.records,...expectedB.records]);assert.equal(actual.total,expectedA.total+expectedB.total)
      assert(actual.records.some(row=>row.namespace===namespaceDomains.a&&row.id==='allowed-id'))
      assert(actual.records.some(row=>row.namespace===namespaceDomains.b&&row.id==='other-id'))
      const outsideSeed=planRestResources(planned).seeds.find(row=>row.namespace===namespaceDomains.outside)
      assert(outsideSeed,'real outside namespace sentinel required')
      const outsidePath='/api/v1/main/flows/'+encodeURIComponent(outsideSeed.namespace)+'/'+encodeURIComponent(outsideSeed.id)
      assert.equal((await get(await manager(),outsidePath)).id,outsideSeed.id)
      await deny(actor,outsidePath,'GET',undefined,undefined,{statuses:[403]})
      await step('multi-role-list-boundary',{total:actual.total,actual:actual.records,namespaceAWrite:200,namespaceBRead:200,outsideReadDenied:403})
      const before=await readPermissionSnapshot(await manager()),readPermission=permissionForScope(before,readScope)
      await deny(actor,permissionsPath+'/'+readPermission.key,'PUT',{...permissionInput(readPermission),description:'Denied A policy write '+suffix},readPermission.revision,{statuses:[403]})
      const deniedReadRangeWrite=readOriginal.source.replace(/^description:.*$/m,'description: Denied B business write '+suffix)
      await deny(actor,readBusiness,'PUT',deniedReadRangeWrite,undefined,{statuses:[403],contentType:'application/x-yaml'})
      const targetPolicy=groupMetadata+'/applications/'+key('kestra-ui')+'/permissions'
      await deny(actor,targetPolicy,'POST',{key:'unregistered',name:'Unregistered',description:'',scopeKeys:[],enabled:true,grants:[],managementGrants:[]},1,{statuses:[404]})
      same(await readPermissionSnapshot(actor),readable,'cross-scope attempts changed the readable application policy')
      assert.equal((await get(actor,readBusiness+'?source=true')).source,readOriginal.source)
      assert.equal((await get(actor,writeBusiness+'?source=true')).description,description)
    } finally {
      if(businessAttempted&&businessOriginal)await cleanupAttempt('split-business-a-source',async()=>{
        assert.equal((await request(await manager(),writeBusiness,'PUT',businessOriginal.source,undefined,{contentType:'application/x-yaml'})).status,200)
        assert.equal((await get(await manager(),writeBusiness+'?source=true')).source,businessOriginal.source)
      })
      if(assignmentAttempted)await cleanupAttempt('split-user-scope-grant-removed',async()=>{
        const existing=await request(await manager(),assignmentPath)
        if(existing.status===200)await management.mutateDirectory(assignmentPath,'DELETE',undefined,existing.value.revision)
        else assert.equal(existing.status,404)
        assert.equal((await request(await manager(),assignmentPath)).status,404)
      })
      if(userAttempted)await cleanupAttempt('split-test-account-disabled',async()=>{
        const path=api+'/users/detail?subject='+encodeURIComponent(account.subject),existing=await request(await manager(),path)
        if(existing.status===404)return
        assert.equal(existing.status,200)
        assert.equal((await request(await manager(),api+'/users/state','PUT',{subject:account.subject,active:false},existing.value.revision)).status,200)
        assert.equal((await get(await manager(),path)).active,false)
      })
      for(const name of permissions)await cleanupAttempt('split-application-permission-'+name,async()=>{
        const path=permissionsPath+'/'+name,existing=await request(await manager(),path)
        if(existing.status===200)assert.equal((await request(await manager(),path,'DELETE',undefined,existing.value.revision)).status,200)
        else assert.equal(existing.status,404)
        assert.equal((await request(await manager(),path)).status,404)
      })
      for(const name of createdScopes)await cleanupAttempt('split-group-scope-'+name,async()=>{
        const path=groupPath+'/scopes/'+name,existing=await request(await manager(),path)
        if(existing.status===200)await management.mutateDirectory(path,'DELETE',undefined,existing.value.revision)
        else assert.equal(existing.status,404)
        assert.equal((await request(await manager(),path)).status,404)
      })
      if(targetAttempted)await cleanupAttempt('split-empty-management-target-deleted',async()=>{
        const current=await request(await manager(),groupMetadata)
        if(current.status===200)assert.equal((await request(await manager(),groupMetadata,'DELETE',undefined,current.value.revision)).status,200)
        else assert([403,404].includes(current.status))
        const groups=await get(await manager(),api+'/application-groups?page=1&size=100')
        assert.equal(groups.total,groups.items.length);assert(!groups.items.some(group=>group.id===target))
      })
      if(cleanupFailures.length)throw new Error('Cross-scope cleanup failed: '+cleanupFailures.join('; '))
      const restored=await readPermissionSnapshot(await manager())
      same(restored.policy.scopes,originalScopes)
      same(restored.items.map(permissionInput),original.items.map(permissionInput))
      same((await get(await manager(),management.applicationPath(applicationProject))).supportedScopeKeys,originalSupport)
      await step('restoration-verified',{originalScopeHash:hash(originalScopes),temporaryScopesRemoved:true,temporaryGroupDeleted:true,testAccountDisabled:userAttempted})
    }
  })

  await check('wrong-audience',async()=>{
    const account=planned.accounts.writer,client=await login(account,'audience-owner')
    const rest='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.b)+'/allowed-id'
    const baseline=await get(client,rest+'?source=true')
    assert.equal(baseline.namespace,namespaceDomains.b);assert.equal(baseline.id,'allowed-id');assert(baseline.source)
    let membershipPath,membershipClientId,approved=false,session,originalRequest=client.request.bind(client)
    const bearerHashes=[],cleanupFailures=[]
    const toolId='security-audience-'+randomBytes(5).toString('hex'),toolName='acceptance-'+toolId
    const toolPath='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.b)+'/'+toolId
    let toolCreated=false
    try {
      const observer=await manager()
      assert.equal((await request(observer,toolPath)).status,404)
      const created=await observer.request('/api/v1/main/flows',{method:'POST',headers:{'Content-Type':'application/x-yaml'},body:mcpFlowSource(namespaceDomains.b,toolId,toolName),signal:AbortSignal.timeout(20000)})
      assert([200,201].includes(created.status));toolCreated=true;await created.arrayBuffer()
      assert.equal((await get(observer,toolPath+'?source=true')).id,toolId)
      const issued=await client.issueMcpScopes(['openid','mcp:flows:read','mcp:executions:write',scopeNames.writeB],async registration=>{
        membershipPath=groupPath+'/applications/'+key(registration.clientId)
        membershipClientId=registration.clientId
        management.registeredClientIds.set(registration.clientId,[scopeNames.writeB]);approved=true
        await management.registerOrdinaryClient({clientId:registration.clientId,audiences:registration.audiences,applicationGroupScopes:[scopeNames.writeB],registeredProtocolScopes:['openid','mcp:flows:read','mcp:executions:write'],requestedProtocolScopes:['openid','mcp:flows:read','mcp:executions:write']})
      },async current=>{await current.login(account.username,account.password)})
      const identity=await client.verifiedAccessIdentity({applicationGroupId:applicationProject,subject:account.subject,expectedApplicationGroupScopes:[scopeNames.writeB],expectedProtocolScopes:['openid','mcp:flows:read','mcp:executions:write']})
      same(identity.audiences,[base+'/api/v1/main/mcp/default'])
      // Observe, never expose or replace, the real Authorization header emitted by rpc.
      client.request=async(path,options,includeSession)=>{
        if(options?.headers?.Authorization){assert.equal(includeSession,false);bearerHashes.push(hash(options.headers.Authorization))}
        return originalRequest(path,options,includeSession)
      }
      const initialized=await client.rpc(null,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'audience-security',version:'1'}},8101)
      assert.equal(initialized.status,200);assert(initialized.session&&initialized.message?.result&&!initialized.message.error);session=initialized.session
      assert([200,202,204].includes((await client.rpc(session,'notifications/initialized')).status))
      const listed=await client.rpc(session,'tools/list',{},8102)
      assert.equal(listed.status,200);assert(Array.isArray(listed.message?.result?.tools));assert(!listed.message.error)
      assert(listed.message.result.tools.some(tool=>tool.name===toolName),'real complete project scope must expose the seeded tool')
      await quiesceBusiness('wrong-audience-seeded-tool-visible')
      await step('allow-baseline',{identity,clientId:issued.clientId,restCookieRead:200,mcpInitialize:200,mcpToolsList:200,toolName,toolCount:listed.message.result.tools.length})
      async function redirected(method,body,id) {
        let actualStatus
        client.request=async(path,options,includeSession)=>{
          assert.equal(new URL(path,base).pathname,'/api/v1/main/mcp/default')
          assert.equal(includeSession,false);assert(options.headers.Authorization?.startsWith('Bearer '))
          bearerHashes.push(hash(options.headers.Authorization))
          const response=await originalRequest(rest,{...options,method,headers:{Authorization:options.headers.Authorization,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/x-yaml'})},body},false)
          actualStatus=response.status;return response
        }
        // rpc provides the actual Bearer header; the wrapper changes only the same-origin target.
        const before=securitySnapshot()
        let result
        try{result=await effects.observeDenied(()=>client.rpc(session,'tools/list',{},id),response=>assert([401,403].includes(response.status),'MCP audience accepted by REST'),{windowMs:fixture.effectsWindowMs??5000,intervalMs:250})}
        finally{const after=securitySnapshot();await step('real-bearer-security-state',{path:rest,method,before:before.hash,after:after.hash,beforeSources:before.sources,afterSources:after.sources});assert.equal(after.hash,before.hash,'wrong-audience request changed persistent state')}
        await step('real-bearer-rest-denied',{path:rest,method,status:actualStatus,sideEffects:result.observation})
      }
      await redirected('GET',undefined,8103)
      const source=baseline.source.replace(/^description:.*$/m,'description: wrong audience must never save')
      assert.notEqual(source,baseline.source,'explicit changed YAML field required')
      await redirected('PUT',source,8104)
      assert(bearerHashes.length>=5&&new Set(bearerHashes).size===1,'baseline and redirected requests must use the exact same issued token')
      await step('unchanged-real-token',{requestCount:bearerHashes.length,bearerSha256:bearerHashes[0],noCookieOnBearerRequests:true})
      client.request=originalRequest
      const recovered=await client.rpc(session,'tools/list',{},8105)
      assert.equal(recovered.status,200);assert(recovered.message?.result?.tools?.some(tool=>tool.name===toolName))
      assert.equal((await get(await login(account,'audience-rest-cookie-restored'),rest+'?source=true')).source,baseline.source)
      await step('restoration-verified',{mcpToolsList:200,restCookieRead:200,sourceUnchanged:true})
    }finally{
      client.request=originalRequest
      if(approved)await restore('remove-security-mcp-membership',async()=>{
        await management.removeOrdinaryClient(membershipClientId)
        assert.equal((await request(await manager(),membershipPath)).status,404)
      }).catch(error=>cleanupFailures.push(safe(error)))
      if(toolCreated)await restore('remove-security-audience-flow',async()=>{
        const response=await request(await manager(),toolPath,'DELETE');assert([200,204].includes(response.status))
        assert.equal((await request(await manager(),toolPath)).status,404);await quiesceBusiness('wrong-audience-flow-deleted')
      }).catch(error=>cleanupFailures.push(safe(error)))
      if(cleanupFailures.length)throw new Error('Wrong-audience restoration failed: '+cleanupFailures.join('; '))
    }
  })

  await check('wrong-issuer',async()=>{
    const secondary=fixture.secondaryIssuer
    if(!secondary?.base||!secondary.account)throw new Unavailable('Driver must provide the cached isolated missing-extension issuer as secondaryIssuer:{base,account}')
    assert.equal(new URL(secondary.base).origin,secondary.base);assert.notEqual(secondary.base,base)
    assert(['127.0.0.1','localhost','[::1]'].includes(new URL(secondary.base).hostname),'explicit loopback secondary issuer required')
    passwords.push(secondary.account.password)
    const foreign=new ProductionOAuthClient(secondary.base),originalRequest=foreign.request.bind(foreign)
    let jwtCookie,csrf
    foreign.request=async(path,options,includeSession)=>{
      const response=await originalRequest(path,options,includeSession)
      for(const cookie of response.headers.getSetCookie()) {
        const pair=cookie.split(';')[0]
        if(pair.startsWith('JWT=')&&pair.length>4)jwtCookie=pair
      }
      if(response.status===200&&response.headers.get('content-type')?.includes('text/html')) {
        const html=await response.clone().text()
        csrf=html.match(/name="csrf-token"[^>]*content="([^"]+)"/)?.[1]??html.match(/content="([^"]+)"[^>]*name="csrf-token"/)?.[1]??csrf
      }
      return response
    }
    try {
      const signedIn=await foreign.login(secondary.account.username,secondary.account.password)
      assert(signedIn.authenticated&&jwtCookie,'secondary issuer must sign in through production UI and emit JWT Cookie')
      const identity=await foreign.verifiedUiIdentity({applicationGroupId:applicationProject,subject:secondary.account.subject,audience:planned.expectedAudience})
      assert.equal(identity.issuer,secondary.base);assert(identity.applicationGroupScopes.includes(scopeNames.writeB))
      assert([planned.admin,...Object.values(planned.accounts)].some(account=>account.subject===identity.subject),'foreign cookie must use an existing main subject, not an unknown user')
      assert(identity.applicationGroupScopes.every(scope=>Object.hasOwn(planned.policy.applicationGroups[applicationProject].scopes,scope)),'all foreign project scopes must be known locally; unknown scope must not confound issuer rejection')
      same(identity.audiences,[planned.expectedAudience])
      const client=await login(planned.accounts.writer,'trusted-issuer-baseline')
      const path='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.b)+'/allowed-id'
      const original=await get(client,path+'?source=true');assert(original.source)
      const changed=original.source.replace(/^description:.*$/m,'description: wrong issuer must never save')
      assert.notEqual(changed,original.source)
      const allowedSource=original.source.replace(/^description:.*$/m,'description: trusted issuer actual write baseline')
      try{
        const allowed=await client.request(path,{method:'PUT',headers:{'Content-Type':'application/x-yaml'},body:allowedSource,signal:AbortSignal.timeout(20000)})
        assert.equal(allowed.status,200);await allowed.arrayBuffer()
        assert.equal((await get(client,path+'?source=true')).description,'trusted issuer actual write baseline')
      }finally{await restore('trusted-issuer-baseline-source',async()=>{
        const restored=await client.request(path,{method:'PUT',headers:{'Content-Type':'application/x-yaml'},body:original.source,signal:AbortSignal.timeout(20000)})
        assert.equal(restored.status,200);await restored.arrayBuffer();assert.equal((await get(client,path+'?source=true')).source,original.source)
      })}
      await quiesceBusiness('trusted-issuer-baseline-restored')
      await step('allow-baseline',{mainIssuer:base,readStatus:200,persistedChangedFieldWriteStatus:200,foreignIdentity:identity,foreignLogin:signedIn.authenticated,cookieSha256:hash(jwtCookie),rawCookieReplay:true})
      const replay=new ProductionOAuthClient(base)
      for(const [method,body]of [['GET',undefined],['PUT',changed]]) {
        const before=securitySnapshot();let denied
        try{denied=await effects.observeDenied(()=>replay.request(path,{method,headers:{Cookie:jwtCookie,Accept:'application/json',Origin:base,...(body===undefined?{}:{'Content-Type':'application/x-yaml',...(csrf?{'X-CSRF-TOKEN':csrf}:{})})},body,signal:AbortSignal.timeout(20000)},false),async response=>{
          assert([401,403].includes(response.status),'foreign signed issuer cookie was accepted');await response.arrayBuffer()
        },{windowMs:fixture.effectsWindowMs??5000,intervalMs:250})}
        finally{const after=securitySnapshot();await step('foreign-cookie-security-state',{method,path,before:before.hash,after:after.hash,beforeSources:before.sources,afterSources:after.sources});assert.equal(after.hash,before.hash)}
        await step('foreign-cookie-denied',{method,path,status:denied.response.status,sideEffects:denied.observation,sameAudience:true,sameProject:true,sameKnownScope:scopeNames.writeB,cookieUnmodified:true})
      }
      assert.equal((await get(await login(planned.accounts.writer,'trusted-issuer-restored'),path+'?source=true')).source,original.source)
      await step('restoration-verified',{mainReadStatus:200,sourceUnchanged:true,secondaryDeploymentReused:true})
    }finally{foreign.request=originalRequest;jwtCookie=undefined;csrf=undefined}
  })

  await check('wrong-application-group',async()=>{
    const suffix=randomBytes(5).toString('hex'),id='security-business-group-'+suffix
    const account=planned.accounts.writer,groupApi=api+'/application-groups/'+id
    const flowId='security-group-token-'+suffix,toolName='security-group-token-'+suffix
    const flowPath='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.b)+'/'+flowId
    const owner=new ProductionOAuthClient(base),foreign=new ProductionOAuthClient(base)
    let groupCreated=false,mainMemberPath,mainClientId,foreignMemberPath,foreignClientId,mainApproved=false,foreignApproved=false,assigned=false,flowCreated=false
    const cleanupFailures=[]
    const cleanup=async(name,run)=>{try{await restore(name,run)}catch(error){cleanupFailures.push(safe(error))}}
    const protocolScopes=['openid','mcp:flows:read','mcp:executions:write']
    const directoryScope=planned.directoryScopes.find(scope=>scope.key===scopeNames.writeB)
    assert(directoryScope?.key&&directoryScope.name,'same-name group scope metadata required')
    const denied=result=>[401,403].includes(result.status)||result.status===200&&(
      result.message?.error?.code===mcpProtocolEvidence.rpcDenial.code&&result.message.error.message===mcpProtocolEvidence.rpcDenial.message
      ||result.message?.result?.isError===true&&JSON.stringify(semantic(result.message.result))===JSON.stringify(semantic(mcpProtocolEvidence.toolDenial)))
    async function initialize(client,requestId) {
      const result=await client.rpc(null,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'group-isolation-security',version:'1'}},requestId)
      assert.equal(result.status,200);assert(result.session&&result.message?.result&&!result.message.error)
      assert([200,202,204].includes((await client.rpc(result.session,'notifications/initialized')).status));return result.session
    }
    try {
      // A real main-group token and persisted tool execution establish the
      // complete resource/protocol allow baseline before testing another group.
      await owner.login(account.username,account.password)
      await owner.issueMcpScopes([...protocolScopes,scopeNames.writeB],async registration=>{
        mainMemberPath=groupPath+'/applications/'+key(registration.clientId)
        mainClientId=registration.clientId
        management.registeredClientIds.set(registration.clientId,[scopeNames.writeB]);mainApproved=true
        await management.registerOrdinaryClient({clientId:registration.clientId,audiences:registration.audiences,applicationGroupScopes:[scopeNames.writeB],registeredProtocolScopes:protocolScopes,requestedProtocolScopes:protocolScopes})
      },async client=>{await client.login(account.username,account.password)})
      const mainIdentity=await owner.verifiedAccessIdentity({applicationGroupId:applicationProject,subject:account.subject,expectedApplicationGroupScopes:[scopeNames.writeB],expectedProtocolScopes:protocolScopes})
      const managerClient=await manager()
      assert.equal((await request(managerClient,flowPath)).status,404,'dedicated security flow must be absent')
      const seeded=await managerClient.request('/api/v1/main/flows',{method:'POST',headers:{'Content-Type':'application/x-yaml'},body:mcpFlowSource(namespaceDomains.b,flowId,toolName),signal:AbortSignal.timeout(20000)})
      assert([200,201].includes(seeded.status));flowCreated=true;await seeded.arrayBuffer()
      const stored=await get(managerClient,flowPath+'?source=true');assert.equal(stored.id,flowId);assert(stored.triggers.some(trigger=>trigger.toolName===toolName))
      const mainSession=await initialize(owner,8201)
      const list=await owner.rpc(mainSession,'tools/list',{},8202)
      assert.equal(list.status,200);assert(list.message?.result?.tools?.some(tool=>tool.name===toolName))
      const marker='group-boundary-'+suffix
      const called=await owner.rpc(mainSession,'tools/call',{name:toolName,arguments:{marker}},8203)
      await step('main-tool-call-response',{status:called.status,message:called.message})
      assert.equal(called.status,200);assert(!called.message?.error&&called.message?.result?.isError!==true)
      const executionId=called.message?.result?.structuredContent?.executionId
      assert(typeof executionId==='string'&&executionId)
      const started=performance.now();let execution
      do {
        execution=await get(managerClient,'/api/v1/main/executions/'+encodeURIComponent(executionId))
        assert.equal(execution.namespace,namespaceDomains.b);assert.equal(execution.flowId,flowId)
        if(execution.state?.current==='SUCCESS')break
        assert(!['FAILED','KILLED','CANCELLED'].includes(execution.state?.current));await delay(250)
      }while(performance.now()-started<60000)
      assert.equal(execution.state?.current,'SUCCESS');assert.equal(execution.inputs.marker,marker)
      assert(/^[A-Za-z0-9_-]+$/.test(executionId),'safe read-only execution lookup required')
      const databaseExecution=JSON.parse(sql(`SELECT json_build_object('id',value->>'id','namespace',value->>'namespace','flowId',value->>'flowId','marker',value->'inputs'->>'marker','state',value->'state'->>'current')::text FROM executions WHERE value->>'id'='${executionId}'`))
      same(databaseExecution,{id:executionId,namespace:namespaceDomains.b,flowId,marker,state:'SUCCESS'})
      await quiesceBusiness('wrong-project-allowed-execution')
      const policyBefore=await readPermissionSnapshot(await manager())
      const created=await request(await manager(),api+'/application-groups','POST',{id,tenant:'main',description:'',displayName:'Isolated same-name business scope group'})
      assert.equal(created.status,200);groupCreated=true
      let group=await get(await manager(),groupApi)
      const scope=await request(await manager(),groupApi+'/scopes','POST',{...structuredClone(directoryScope),description:'Same scope key and name in a distinct group; no copied runtime permissions'},group.revision)
      assert.equal(scope.status,200);assert.equal(scope.value.key,scopeNames.writeB)
      group=await get(await manager(),groupApi)
      assigned=true
      const assignment=await request(await manager(),groupApi+'/scope-grants','POST',{issuer:base,subject:account.subject,scopeKeys:[scopeNames.writeB]},group.revision)
      assert.equal(assignment.status,200)
      await foreign.login(account.username,account.password)
      const issued=await foreign.issueMcpScopes([...protocolScopes,scopeNames.writeB],async registration=>{
        foreignMemberPath=groupApi+'/applications/'+key(registration.clientId)
        foreignClientId=registration.clientId
        const current=await get(await manager(),groupApi)
        foreignApproved=true
        const approved=await request(await manager(),groupApi+'/applications','POST',{clientId:registration.clientId,description:'Wrong-group security application',audiences:registration.audiences},current.revision)
        assert.equal(approved.status,200)
        const application=await get(await manager(),foreignMemberPath)
        const declaration=await request(await manager(),foreignMemberPath+'/permissions',
          'POST',{...applicationPermission(scopeNames.writeB),scopeKeys:[scopeNames.writeB],details:''},application.revision)
        assert.equal(declaration.status,200)
      },async client=>{await client.login(account.username,account.password)})
      const identity=await foreign.verifiedAccessIdentity({applicationGroupId:id,subject:account.subject,expectedApplicationGroupScopes:[scopeNames.writeB],expectedProtocolScopes:protocolScopes})
      assert.notEqual(identity.applicationGroupId,mainIdentity.applicationGroupId);assert.notEqual(identity.clientId,mainIdentity.clientId)
      assert.equal(identity.issuer,mainIdentity.issuer);same(identity.audiences,mainIdentity.audiences);same(identity.applicationGroupScopes,mainIdentity.applicationGroupScopes);same(identity.protocolScopes,mainIdentity.protocolScopes)
      same(await readPermissionSnapshot(await manager()),policyBefore,'foreign group metadata changed runtime policy storage')
      const members=await get(await manager(),groupApi+'/applications?page=1&size=100')
      assert.equal(members.total,members.items.length);assert(!members.items.some(member=>member.clientId==='kestra-ui'))
      await step('allow-baseline',{mainIdentity,foreignIdentity:identity,sameNameScope:scopeNames.writeB,foreignClientId:issued.clientId,mainToolsList:200,mainToolCall:200,executionId,executionState:'SUCCESS',databaseVerified:true,persistedMarker:marker,policyRevisionUnchanged:true,currentApplicationJoinedForeignGroup:false})
      const foreignSession=await initialize(foreign,8211)
      const beforeList=securitySnapshot();let listRefusal
      try{listRefusal=await effects.observeDenied(()=>foreign.rpc(foreignSession,'tools/list',{},8212),result=>assert(denied(result)||result.status===200&&!result.message?.error&&Array.isArray(result.message?.result?.tools)&&result.message.result.tools.length===0,'foreign group borrowed main group tool visibility'),{windowMs:fixture.effectsWindowMs??5000,intervalMs:250})}
      finally{const afterList=securitySnapshot();await step('foreign-group-list-state',{before:beforeList.hash,after:afterList.hash,beforeSources:beforeList.sources,afterSources:afterList.sources});assert.equal(afterList.hash,beforeList.hash)}
      const foreignList=listRefusal.response
      await step('foreign-group-list-denied',{status:foreignList.status,emptyList:foreignList.message?.result?.tools?.length===0,sideEffects:listRefusal.observation,error:foreignList.message?.error?{code:foreignList.message.error.code,message:foreignList.message.error.message}:undefined})
      const before=securitySnapshot();let refusal
      try{refusal=await effects.observeDenied(()=>foreign.rpc(foreignSession,'tools/call',{name:toolName,arguments:{marker:'must-not-execute-'+suffix}},8213),async result=>{await step('foreign-group-call-response',{status:result.status,message:result.message});assert(denied(result),'foreign group borrowed main group write grant')},{windowMs:fixture.effectsWindowMs??5000,intervalMs:250})}
      finally{const after=securitySnapshot();await step('foreign-group-state',{before:before.hash,after:after.hash,beforeSources:before.sources,afterSources:after.sources});assert.equal(after.hash,before.hash)}
      await step('foreign-group-call-denied',{status:refusal.response.status,sideEffects:refusal.observation})
      const recovered=await owner.rpc(mainSession,'tools/list',{},8220)
      assert.equal(recovered.status,200);assert(recovered.message?.result?.tools?.some(tool=>tool.name===toolName))
      same(await readPermissionSnapshot(await manager()),policyBefore)
      await step('main-group-still-allowed',{status:200,toolName})
    }finally{
      if(groupCreated&&assigned)await cleanup('wrong-group-assignment-removed',async()=>{
        const path=groupApi+'/scope-grants/detail?subject='+encodeURIComponent(account.subject),existing=await request(await manager(),path)
        if(existing.status===200)assert.equal((await request(await manager(),path,'DELETE',undefined,existing.value.revision)).status,200)
        else assert.equal(existing.status,404)
      })
      if(foreignApproved)await cleanup('wrong-group-member-removed',async()=>{
        const declarationPath=api+'/application-groups/'+id+'/applications/'+key(foreignClientId)+'/permissions/'+applicationPermission(scopeNames.writeB).key
        const declaration=await request(await manager(),declarationPath)
        if(declaration.status===200)assert.equal((await request(await manager(),declarationPath,'DELETE',undefined,declaration.value.revision)).status,200)
        else assert.equal(declaration.status,404)
        const member=await request(await manager(),foreignMemberPath)
        if(member.status===200)assert.equal((await request(await manager(),foreignMemberPath,'DELETE',undefined,member.value.revision)).status,200)
        else assert.equal(member.status,404)
      })
      if(groupCreated)await cleanup('wrong-group-scope-and-empty-group-removed',async()=>{
        const path=groupApi+'/scopes/'+encodeURIComponent(scopeNames.writeB),scope=await request(await manager(),path)
        if(scope.status===200)assert.equal((await request(await manager(),path,'DELETE',undefined,scope.value.revision)).status,200)
        else assert.equal(scope.status,404)
        const current=await get(await manager(),groupApi)
        assert.equal((await request(await manager(),groupApi,'DELETE',undefined,current.revision)).status,200)
        const groups=await get(await manager(),api+'/application-groups?page=1&size=100')
        assert.equal(groups.total,groups.items.length);assert(!groups.items.some(group=>group.id===id))
      })
      if(flowCreated)await cleanup('wrong-group-security-flow-removed',async()=>{
        const response=await request(await manager(),flowPath,'DELETE');assert([200,204].includes(response.status))
        assert.equal((await request(await manager(),flowPath)).status,404);await quiesceBusiness('wrong-group-flow-deleted')
      })
      if(mainApproved)await cleanup('wrong-group-main-member-removed',async()=>{
        await management.removeOrdinaryClient(mainClientId)
        assert.equal((await request(await manager(),mainMemberPath)).status,404)
      })
      if(cleanupFailures.length)throw new Error('Wrong-group cleanup failed: '+cleanupFailures.join('; '))
      await step('restoration-verified',{applicationGroupId:id,foreignGroupDeleted:true,foreignAssignmentRemoved:true,foreignMembershipRemoved:true,mainMembershipRemoved:true,securityFlowRemoved:true})
    }
  })

  async function dependencyFault(id,table) {
    await check(id,async()=>{
      const client=await manager(),path='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.b)+'/allowed-id'
      const original=await get(client,path+'?source=true');assert(original.source)
      const source=description=>{
        const changed=original.source.replace(/^description:.*$/m,'description: '+description)
        assert.notEqual(changed,original.source,'allowed baseline must actually change a field');return changed
      }
      async function write(source,expected) {
        const response=await client.request(path,{method:'PUT',headers:{'Content-Type':'application/x-yaml',Accept:'application/json'},body:source,signal:AbortSignal.timeout(20000)})
        const status=response.status;await response.arrayBuffer();assert.equal(status,200,'allowed business update failed')
        const stored=await get(client,path+'?source=true');if(expected)assert.equal(stored.description,expected)
        return status
      }
      try{await write(source('fault baseline '+id),'fault baseline '+id)}
      finally{await restore(id+'-baseline-flow-source',async()=>{await write(original.source);assert.equal((await get(client,path+'?source=true')).source,original.source)})}
      await quiesceBusiness(id+'-before-table-fault')
      const temporary='security_fault_'+table+'_'+randomBytes(5).toString('hex')
      assert.equal(table,'rbac_application_group_state','published unified directory/permission fault table required')
      assert(/^[a-z0-9_]+$/.test(temporary))
      function rename(from,to) {
        const label=execFileSync('docker',['inspect','-f','{{index .Config.Labels "com.docker.compose.project"}}',observer.postgresContainer],{encoding:'utf8',timeout:20000}).trim()
        assert.equal(label,observer.composeProject,'fault injection must not touch user database')
        assert([table,temporary].includes(from)&&[table,temporary].includes(to)&&from!==to)
        sql(`SET lock_timeout='5s'; SET statement_timeout='10s'; ALTER TABLE public.${from} RENAME TO ${to}`)
      }
      const before=securitySnapshot()
      const tableHash=name=>sql(`SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY row_to_json(t)::text),'')) FROM public.${name} t`)
      const beforeTableHash=tableHash(table)
      assert.equal(sql(`SELECT to_regclass('public.${temporary}') IS NULL`),'t','temporary fault table must not exist')
      let attempted=false
      try {
        attempted=true;rename(table,temporary)
        assert.equal(tableHash(temporary),beforeTableHash,'renaming must preserve table contents')
        await step('fault-injected',{path,method:'PUT',table,temporary,storageModel:'permissions-in-directory-document',sharedDirectoryAndPolicyStorage:true,before:before.hash,beforeSources:before.sources,tableHash:beforeTableHash,allowedWriteBaseline:200})
        const managementFailure=await request(client,groupPath)
        await step('management-storage-failure-observed',{status:managementFailure.status,code:managementFailure.value?.code,expectedStatus:503,classification:'503 remains required; an earlier identity or route gate returning403 does not satisfy this contract'})
        assert.equal(managementFailure.status,503)
        if(managementFailure.value?.code!==undefined)assert.equal(managementFailure.value.code,'directory_unavailable')
        else {
          assert.deepEqual(Object.keys(managementFailure.value).sort(),['detail','instance','status','title','traceId','type'])
          assert.equal(typeof managementFailure.value.traceId,'string');assert(/^[A-Za-z0-9_-]{8,128}$/.test(managementFailure.value.traceId))
          assert.equal(managementFailure.value.status,503)
          assert.equal(managementFailure.value.type,'https://kestra.io/docs/api-reference/problems/service-unavailable')
          assert.equal(managementFailure.value.instance,groupPath)
          assert.equal(managementFailure.value.title,'Service unavailable')
          assert.equal(typeof managementFailure.value.detail,'string')
          assert(!/rbac_application_group_state|SQLException|jdbc:|SELECT|ALTER TABLE/.test(managementFailure.value.detail))
        }
        await step('management-storage-failure',{status:503,code:managementFailure.value.code,type:managementFailure.value.type,table})
        // Only the independent business observer runs while a security table is
        // absent. securitySnapshot intentionally cannot run until restoration.
        const denied=await effects.observeDenied(()=>client.request(path,{method:'PUT',headers:{'Content-Type':'application/x-yaml',Accept:'application/json'},body:source('fault must deny '+id),signal:AbortSignal.timeout(20000)}),async response=>{
          const status=response.status;await response.arrayBuffer()
          assert([403,503].includes(status),'dependency failure must fail closed with identity/epoch denial or explicit dependency failure')
        },{windowMs:fixture.effectsWindowMs??5000,intervalMs:250})
        await step('fault-write-rejected',{status:denied.response.status,sideEffects:denied.observation,duringTableHash:tableHash(temporary)})
        assert.equal(tableHash(temporary),beforeTableHash,'fault request altered renamed table contents')
      }finally{
        if(attempted)await restore(id+'-table-name',async()=>{
          // A timed out ALTER might have committed. Inspect both names first.
          const names=JSON.parse(sql(`SELECT json_build_object('original',to_regclass('public.${table}') IS NOT NULL,'temporary',to_regclass('public.${temporary}') IS NOT NULL)::text`))
          if(!names.original&&names.temporary)rename(temporary,table)
          else assert(names.original&&!names.temporary,'ambiguous fault table names; refusing unsafe rename')
          assert.equal(tableHash(table),beforeTableHash)
          const after=securitySnapshot();assert.equal(after.hash,before.hash,'failed dependency write changed persistent state')
          await step('fault-restored',{after:after.hash,afterSources:after.sources,tableHash:tableHash(table),exactBeforeAfterMatch:true})
        })
      }
      assert.equal((await get(client,path+'?source=true')).source,original.source)
      try{await write(source('recovered '+id),'recovered '+id);await step('allow-after-restoration',{writeStatus:200,persistedChangedField:true})}
      finally{await restore(id+'-recovered-flow-source',async()=>{await write(original.source);assert.equal((await get(client,path+'?source=true')).source,original.source);await quiesceBusiness(id+'-after-recovery')})}
    })
  }
  // The continuous pilot is not equivalent on runners that miss its sample budget.
  await legacyRoutes(true)
  await dependencyFault('directory-unavailable','rbac_application_group_state')
  await dependencyFault('policy-unavailable','rbac_application_group_state')

  await check('wrong-tenant',async()=>{
    let client=await manager(),projection=await readPermissionSnapshot(client)
    const name=scopeNames.readA,definition=permissionInput(permissionForScope(projection,name))
    assert(definition.grants.length,'actual permission required for a valid tenant write baseline')
    try {
      await savePermissionInput(client,name,{...definition,description:definition.description+' [allowed main tenant baseline]'})
      await step('allow-write-baseline',{tenant:'main',scopeKey:name,explicitDescriptionChanged:true})
    }finally{await restore('main-tenant-scope-description',async()=>{await savePermissionInput(await manager(),name,definition)})}
    client=await manager();projection=await readPermissionSnapshot(client)
    const allowed='/api/v1/main/flows/'+encodeURIComponent(namespaceDomains.a)+'/allowed-id'
    assert.equal((await request(client,allowed)).status,200)
    await step('allow-baseline',{tenant:'main',flowRead:200,managementRead:200,policyRevision:projection.revision})
    await deny(client,allowed.replace('/main/','/security-other-tenant/'),'GET',undefined,undefined,{statuses:[400,403,404],invalidTenant:true})
    const permission=permissionForScope(projection,name),writePath=permissionsPath+'/'+permission.key
    await deny(client,writePath.replace('/main/','/security-other-tenant/'),'GET',undefined,undefined,{statuses:[400,403,404],invalidTenant:true})
    await deny(client,writePath.replace('/main/','/security-other-tenant/'),'PUT',permissionInput(permission),permission.revision,{statuses:[400,403,404],invalidTenant:true})
    assert.equal((await request(client,allowed)).status,200)
    same(await readPermissionSnapshot(client),projection)
    await step('restoration-verified',{mainTenantAllowed:true,unchanged:true,scopeKey:name})
  })

  await runApplicationProjectOauth(base,{planned,snapshot:securitySnapshot},async fragment=>{report.oauth=fragment;for(const row of fragment.checks){const index=report.checks.findIndex(item=>item.id===row.id);report.checks[index]=row}await persist()})
  try {
    report.accessControlV3Rest=await runAccessControlV3RestCases(base,{check,step,request,get,deny,auditDeniedReads,login,manager,restore,quiesceBusiness,management,planned,passwords,Unavailable})
    report.accessControlV3Rest.completed=accessControlV3RestCheckIds.every(id=>report.checks.find(row=>row.id===id)?.passed)
    report.accessControlV3Rest.gateEvidence=Object.fromEntries(['T3','T9'].map(gate=>{
      const checkIds=accessControlV3RestCheckIds.filter(id=>id.includes('-'+gate+'-'))
      return [gate,{layer:'rest',scope:'rest-submatrix',finalGateVerdict:false,checkIds,completed:report.checks.find(row=>row.id==='access-control-v3-rest-fixture')?.passed&&checkIds.every(id=>report.checks.find(row=>row.id===id)?.passed)}]
    }))
  }catch(error) {
    report.accessControlV3Rest={scope:'rest-submatrix',layer:'rest',finalGateVerdict:false,error:safe(error),completed:false}
    report.preconditionFailure=safe(error)
  }
  report.completed=!report.preconditionFailure&&report.checks.every(row=>row.passed)
  await persist();return report
}
