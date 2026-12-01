import assert from 'node:assert/strict'
import {readFileSync, writeFileSync, mkdirSync, realpathSync, lstatSync, existsSync, readdirSync} from 'node:fs'
import {resolve, join, dirname, relative} from 'node:path'
import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {amisP4Cases, amisP4RequestIds, planAmisP4Actors,amisP4SourceFiles} from './amis-apps-p4-cases.mjs'
import {runAmisP4Faults, amisP4FaultVariants} from './amis-apps-p4-faults.mjs'
import {createAmisProductionEnvironment} from './amis-apps-production-environment.mjs'
import {loadAmisP3Examples, seedAmisP3Examples} from './amis-apps-p3-fixture.mjs'
import {validateAmisPublishedRelease} from './amis-apps-release.mjs'
import {checkP4Observation,checkP4Probe,compareP4Permissions,canonicalP4Permissions} from './check-amis-apps-p4-report.mjs'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const read = path => JSON.parse(readFileSync(path))
const counters = ['flowLookup','flowMeta','schemaStorage','storageCalls','namespaceResolve','flowAuthorization']
export function p4Summary(cases) {
  return {passed: cases.filter(row=>row.status==='passed').length, failed: cases.filter(row=>row.status==='failed').length,
    skipped: 0, notRun: cases.filter(row=>!['passed','failed'].includes(row.status)).length}
}
export function p4EditorRequests(scenario, jar) {
  const prefix = `/${scenario.namespace}/${scenario.flowId}`
  const entry = 'META-INF/kestra/amis-apps/editor/'
  const html = execFileSync('unzip', ['-p', jar, entry+'index.html'], {encoding:'utf8'})
  const asset = html.match(/<script\b[^>]*src="\.\/editor-assets\/([A-Za-z0-9_.-]+\.js)"/)?.[1]
  assert(asset, 'Published editor entry asset required')
  const manifest = JSON.parse(execFileSync('unzip', ['-p', jar, entry+'runtime-manifest.json'], {encoding:'utf8'}))
  const descriptor = manifest.assets?.['assets/'+asset]
  assert.match(descriptor?.sha256 ?? '', /^[a-f0-9]{64}$/)
  const file = prefix+'/editor-api/file?'+new URLSearchParams({namespace:scenario.namespace,path:scenario.namespaceFile})
  return {asset: descriptor, requests: [
    {id:'editor-document',method:'GET',path:prefix+'/editor'},
    {id:'editor-asset',method:'GET',path:prefix+'/editor-assets/'+asset},
    {id:'tree',method:'GET',path:prefix+'/editor-api/tree?'+new URLSearchParams({namespace:scenario.namespace,path:scenario.namespaceFile.slice(0,scenario.namespaceFile.lastIndexOf('/'))||'/'})},
    {id:'file',method:'GET',path:file},
    {id:'file-put',method:'PUT',path:file,options:{headers:{'Content-Type':'application/json'},body:'{}'}},
  ]}
}
async function response(client, path, options={}) {
  const res = await client.request(path, {...options,redirect:'manual',signal:AbortSignal.timeout(30000)})
  const bytes = Buffer.from(await res.arrayBuffer())
  return {status:res.status,contentType:res.headers.get('content-type'),location:res.headers.get('location'),sha256:hash(bytes),text:bytes.toString('utf8')}
}
const publicResponse = ({text,...value}) => value
export async function p4Native(client, probe, matrix) {
  assert(Array.isArray(matrix) && matrix.length===9)
  const before = structuredClone(await probe.snapshot()), checks=[]
  const report = {status:'running',checks,before}
  try {
    for(const expected of matrix) {
      const observed = await response(client,expected.path)
      checks.push({path:expected.path,expected,...publicResponse(observed)})
      assert.equal(observed.status,expected.status);assert.equal(observed.contentType,expected.contentType)
      if(Object.hasOwn(expected,'location'))assert.equal(observed.location,expected.location)
      if(expected.marker)assert(observed.text.includes(expected.marker))
      assert(!observed.text.includes('amis-bootstrap')&&!observed.text.includes('editor-bootstrap'))
    }
    report.after=structuredClone(await probe.snapshot());assert.equal(report.before.generation,report.after.generation)
    report.lookupDelta=Object.fromEntries(counters.map(key=>[key,report.after[key]-report.before[key]]))
    for(const value of Object.values(report.lookupDelta))assert.equal(value,0)
    report.status='passed';return report
  } catch {report.status='failed';const error=Error('P4 native regression failed');error.evidence=report;throw error}
}
export async function p4EditorPositive({client,scenario,requestPlan,phase}) {
  const {requests,asset}=requestPlan, checks=[]
  try {
  const get = async req => {const value=await response(client,req.path);checks.push({id:req.id,method:req.method,path:req.path,...publicResponse(value)});assert.equal(value.status,200);return value}
  const doc=await get(requests[0]);assert(doc.text.includes('editor-bootstrap'))
  const js=await get(requests[1]);assert.equal(js.sha256,asset.sha256);assert.equal(js.contentType,asset.contentType)
  const tree=await get(requests[2]);const entries=JSON.parse(tree.text);assert(Array.isArray(entries))
  assert(entries.some(row=>row.path===scenario.namespaceFile),'Published target missing from editor tree')
  const opened=await get(requests[3]),file=JSON.parse(opened.text)
  assert.equal(file.canWrite,true);assert.equal(typeof file.etag,'string');assert.equal(typeof file.text,'string')
  const schema=JSON.parse(file.text), title='P4-'+phase+'-'+Date.now()
  const text=JSON.stringify({...schema,title})
  const put=await response(client,requests[4].path,{method:'PUT',headers:{'Content-Type':'application/json','If-Match':file.etag},body:text})
  checks.push({id:'file-put',method:'PUT',path:requests[4].path,...publicResponse(put)});assert.equal(put.status,200)
  const nativePath='/api/v1/main/namespaces/'+scenario.namespace+'/files?'+new URLSearchParams({path:scenario.namespaceFile})
  const stored=await response(client,nativePath);assert.equal(stored.status,200);assert.equal(stored.text,text)
  const reopened=await response(client,requests[3].path);assert.equal(reopened.status,200)
  const latest=JSON.parse(reopened.text);assert.equal(latest.text,text);assert.equal(latest.canWrite,true)
  // Prepare a CURRENT ETag and changed body for the next rejected PUT, never a stale save.
  requests[4].options={headers:{'Content-Type':'application/json','If-Match':latest.etag},body:JSON.stringify({...schema,title:title+'-must-not-save'})}
  return {passed:true,phase,checks,saved:{namespace:scenario.namespace,path:scenario.namespaceFile,title,submittedSha256:hash(text),nativeSha256:stored.sha256,editorSha256:hash(latest.text),changed:schema.title!==title}}
  } catch(error) {error.p4Positive={phase,checks,passed:false};throw error}
}
export async function p4NativePermissionControl({client,scenario}) {
  const flow=await response(client,`/api/v1/main/flows/${scenario.namespace}/${scenario.flowId}`);assert.equal(flow.status,200)
  const list=await response(client,`/api/v1/main/namespaces/${scenario.namespace}/files/directory?`+new URLSearchParams({path:'/pages'}));assert.equal(list.status,200)
  const path=`/api/v1/main/namespaces/${scenario.namespace}/files?`+new URLSearchParams({path:scenario.namespaceFile})
  const before=await response(client,path);assert.equal(before.status,200)
  const text=JSON.stringify({...JSON.parse(before.text),title:'P4 native no-entry '+Date.now()})
  const body=new FormData();body.append('fileContent',new Blob([text],{type:'application/json'}),'schema.json')
  const update=await response(client,path,{method:'POST',body});assert.equal(update.status,200)
  const after=await response(client,path);assert.equal(after.status,200);assert.equal(after.text,text)
  return {passed:true,flow:publicResponse(flow),list:publicResponse(list),read:publicResponse(before),update:publicResponse(update),readback:publicResponse(after),submittedSha256:hash(text)}
}
const applicationPath='/api/v1/main/extensions/rbac/application-groups/main/applications/~'+Buffer.from('kestra-ui').toString('base64url')
export {canonicalP4Permissions,compareP4Permissions} from './check-amis-apps-p4-report.mjs'
async function permissionInventory(environment) {
  const client=await environment.login(environment.current.admin)
  const paths=[applicationPath,applicationPath+'/permissions','/api/v1/main/extensions/rbac/application-groups/main/applications']
  const values=[]
  for(const path of paths){const value=await response(client,path);assert.equal(value.status,200);values.push({path,status:value.status,sha256:value.sha256,valueSha256:hash(JSON.stringify(JSON.parse(value.text))),value:JSON.parse(value.text)})}
  return values
}
/** A real runner. Tests may test pure helpers, but this entry never accepts synthetic transport. */
export async function runAmisP4(options, {managementBrowser}={}) {
  assert(options && !options.synthetic && !options.transport,'P4 runner does not accept synthetic transport')
  const area=resolve(options.directory)
  assert(area.startsWith(join(root,'.work')+'/')&&realpathSync(dirname(area))===dirname(area))
  mkdirSync(area,{mode:0o700});mkdirSync(join(area,'evidence'))
  const selected=options.selected
  const inputs=Object.fromEntries(['rootCommit','hostCommit','amisCommit','rbacCommit','hostImage','hostExecutableSha256','amisJarSha256','rbacJarSha256'].map(key=>[key,selected[key]]))
  const report={schemaVersion:1,stage:'P4',selectionStage:selected.stage,synthetic:false,identityTransport:'production-oidc',completed:false,inputs,
    cases:amisP4Cases.map(id=>({id,status:'not_run'})),resources:{cleaned:false}}
  const save=()=>{report.summary=p4Summary(report.cases);writeFileSync(join(area,'report.json'),JSON.stringify(report,null,2),{mode:0o600})}
  const retain=(row,evidence)=>{const path='evidence/'+row.id+'.json',bytes=JSON.stringify(evidence,null,2);writeFileSync(join(area,path),bytes,{mode:0o600});row.evidence=[{path,sha256:hash(bytes)}];save()}
  save();let env,failure
  const sourceHashes=Object.fromEntries(amisP4SourceFiles.map(path=>[path,hash(readFileSync(join(root,path)))]))
  const probeHashes=()=>Object.fromEntries(readdirSync(join(root,'scripts/amis-apps-probe')).filter(name=>name.endsWith('.java')).sort().map(name=>[name,hash(readFileSync(join(root,'scripts/amis-apps-probe',name)))]))
  const probeSourceHashes=probeHashes()
  report.sourceHashes=sourceHashes;save()
  try {
    assert.equal(selected.stage,'P3','P4 integration consumes selected P3 release')
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),selected.rootCommit)
    const dirty=execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim()
    assert(!dirty||options.allowDirty===true&&!process.env.GITHUB_ACTIONS)
    if(options.caseIds){assert(!process.env.GITHUB_ACTIONS);assert(options.caseIds.length&&options.caseIds.every(id=>amisP4Cases.includes(id)))}
    const selection=read(join(root,'deployment/amis-apps-release.json'))
    for(const key of Object.keys(selection))assert.deepEqual(selected[key],selection[key],'Current formal selection differs: '+key)
    for(const [path,key] of [['kestra-overlay','hostCommit'],['kestra-plugin-amis-apps','amisCommit'],['kestra-plugin-rbac','rbacCommit']])assert.equal(execFileSync('git',['ls-tree','HEAD','--',path],{cwd:root,encoding:'utf8'}).trim().split(/\s+/)[2],selected[key])
    validateAmisPublishedRelease(selected.amisReleaseDirectory,{...selected,expectedTests:selected.expectedJavaTests})
    assert.match(selected.hostImage,/@sha256:[a-f0-9]{64}$/)
    assert.equal(hash(readFileSync(selected.amisJar)),selected.amisJarSha256);assert.equal(hash(readFileSync(selected.rbacJar)),selected.rbacJarSha256)
    assert.equal(hash(readFileSync(options.probeJar)),selected.probeJarSha256)
    const compile=read(join(dirname(options.probeJar),'compile-report.json'))
    const sourceHash=hash(JSON.stringify(probeSourceHashes))
    assert.equal(compile.sourceHash,sourceHash);assert.equal(compile.probeJarSha256,selected.probeJarSha256)
    assert.equal(compile.hostSha256,selected.hostExecutableSha256)
    report.probe={sourceHashes:probeSourceHashes,sourceHash,jarSha256:hash(readFileSync(options.probeJar)),compile}
    const containers=execFileSync('docker',['ps','--format','{{.Names}}'],{encoding:'utf8'}).trim();assert.equal(containers,'','Exclusive single-PG run requires no running containers')
    const expected=options.expected;assert(expected?.nativeCases&&expected.faultNativeCases&&expected.editorFaultCases,'Explicit audited expectations required')
    assert.equal(expected.invalidConfigStatus,500,'Only invalid deployment configuration permits exact 500')
    assert.equal(expected.invalidConfigContentType,'application/problem+json')
    const examples=loadAmisP3Examples(selected.amisReleaseDirectory,{'company.p3.team':'company.amis.a'});assert.equal(examples.scenarios.length,1)
    const scenario=examples.scenarios[0],requestPlan=p4EditorRequests(scenario,selected.amisJar)
    env=createAmisProductionEnvironment({directory:join(area,'environment'),rootDirectory:root,selected,port:options.port??18129,probeJar:options.probeJar,actorPlan:planAmisP4Actors()})
    await env.startPostgres()
    for(const mode of ['A','B']) {
      await env.useMode(mode)
      const admin=await env.login(env.current.admin);await seedAmisP3Examples(admin,examples)
      const actor=mode==='A'?env.current.admin:env.current.actors.find(row=>row.key==='editor-runtime')
      const account={...actor,expectedScopeKeys:actor.scopeKeys}
      const allowed=async({client,phase},evidence)=>{
        const control=await p4EditorPositive({client,scenario,requestPlan,phase});evidence.positive.push(control)
        control.productionLogin={authenticated:true,credentialsSubmitted:true,subject:actor.username}
        if(mode==='B'){const identity=await client.verifiedUiIdentity({applicationGroupId:'main',subject:actor.username,audience:'kestra-ui'});assert.deepEqual([...identity.applicationGroupScopes].sort(),[...actor.scopeKeys].sort());control.productionLogin={...control.productionLogin,signatureVerified:true,applicationGroupScopes:identity.applicationGroupScopes,authorizationVersion:identity.authorizationVersion}}
        const native=await p4Native(client,env.probe,expected.nativeCases[mode]);evidence.nativePositive.push(native)
        return {passed:true}
      }
      for(const row of report.cases.filter(row=>row.id.startsWith(mode+'-'))) {
        if(options.caseIds&&!options.caseIds.includes(row.id))continue
        row.status='running';const evidence={id:row.id,synthetic:false,mode,positive:[],nativePositive:[]};retain(row,evidence)
        try {
          if(row.id.endsWith('production-editor-put-readback-and-native-nine')) {
            await allowed({client:await env.login(actor),phase:'baseline-'+mode},evidence)
          } else if(row.id.endsWith('equivalent-entry-permissions-reused-without-api-change')) {
            evidence.before=await permissionInventory(env)
            await env.reconfigure({})
            await allowed({client:await env.login(actor),phase:'equivalent-restart'},evidence)
            evidence.after=await permissionInventory(env)
            evidence.semanticComparison=compareP4Permissions(evidence.before,evidence.after)
            const permissions=evidence.before[1].value
            const rows=Array.isArray(permissions)?permissions:permissions.items??permissions.results??permissions.content
            assert(Array.isArray(rows),'Explicit permission list response required')
            const entry=rows.filter(item=>item.enabled&&item.grants?.some(grant=>grant.resource==='EXTENSION_ROUTE'&&grant.ids?.includes('amis-apps')))
            assert(entry.length>0,'Existing equivalent AMIS permission missing')
            const canonical=entry.map(item=>JSON.stringify(canonicalP4Permissions({scopeKeys:item.scopeKeys,grants:item.grants})))
            assert.equal(new Set(canonical).size,canonical.length,'Duplicate equivalent entry permission')
            evidence.entryPermissionKeys=entry.map(item=>item.key)
          } else if(row.id.endsWith('production-management-tabs-have-no-new-application')) {
            managementBrowser ??= (await import('./amis-apps-p4-management-browser.mjs')).runP4ManagementBrowser
            assert.equal(typeof managementBrowser,'function','Real production management browser module required')
            evidence.browser=await managementBrowser({environment:env,selected,browser:options.browser,outputDirectory:join(area,'management-browser')})
            assert.equal(evidence.browser?.synthetic,false);assert.equal(evidence.browser?.completed,true)
            assert.equal(evidence.browser?.login?.credentialsSubmitted,true)
            assert.equal(evidence.browser?.identity?.signatureVerified,true)
            assert.deepEqual(evidence.browser.navigation.after.tabs,evidence.browser.navigation.before.tabs)
            assert(!evidence.browser.navigation.after.tabs.some(tab=>/amis|flow apps/i.test(tab)))
            const ref=evidence.browser.diagnostics.reference
            assert(realpathSync(ref.path).startsWith(area+'/'));assert(!lstatSync(ref.path).isSymbolicLink())
            const bytes=readFileSync(ref.path);assert.equal(hash(bytes),ref.sha256)
            const retained={...ref,path:relative(area,ref.path)}
            evidence.browser.diagnostics.reference=retained;evidence.browser.attachments=[retained]
          } else if(row.id.endsWith('invalid-max-sync-concurrency-and-recovery')) {
            await allowed({client:await env.login(actor),phase:'before-invalid'},evidence)
            const before=await env.manager.inspect()
            let faultApplied=false
            try {
              faultApplied=true
              const client=await env.login(actor)
              const applied=await env.manager.reconfigureOwnedApp({mode,variant:{maxSyncConcurrency:0}})
              assert.notEqual(applied.kestraContainer,before.kestraContainer)
              assert.equal(typeof env.refreshEffects,'function','Owned effects refresh without ready required')
              await env.refreshEffects(applied)
              const deadline=Date.now()+120000
              evidence.invalidHttp=[]
              for(;;){
                const state=JSON.parse(execFileSync('docker',['inspect',applied.kestraContainer],{encoding:'utf8'}))[0]
                try {evidence.invalidHttp.push(publicResponse(await response(client,requestPlan.requests[0].path)))} catch {evidence.invalidHttp.push({transportFailed:true})}
                const captured=spawnSync('docker',['logs',applied.kestraContainer],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:30000,maxBuffer:8*1024*1024})
                assert.equal(captured.status,0,'Owned invalid-container log capture failed')
                const logs=captured.stdout+'\n'+captured.stderr
                const matched=logs.includes('Deployment SYNC concurrency must be between 1 and 32')?['Deployment SYNC concurrency must be between 1 and 32']:[]
                evidence.invalid={container:applied.kestraContainer,running:state.State.Running,exitCode:state.State.ExitCode,configurationRejected:matched.length>0,validationLines:matched.map(line=>line.replace(/\u001b\[[0-9;]*m/g,''))}
                retain(row,evidence)
                if(matched.length)break
                if(Date.now()>=deadline)throw Error('Published configuration rejection not observed')
                await wait(500)
              }
              assert(evidence.invalid.configurationRejected)
              await env.probe.waitForReady({previousGeneration:undefined})
              await env.current.effects.waitForIdle();await env.current.effects.waitForStable()
              evidence.invalid.checks=[]
              for(const request of requestPlan.requests){
                const check={id:request.id,method:request.method,path:request.path};evidence.invalid.checks.push(check)
                check.before=structuredClone(await env.probe.snapshot())
                const denied=await env.current.effects.observeDenied(()=>response(client,request.path,{...request.options,method:request.method}),async observed=>{
                  Object.assign(check,publicResponse(observed));assert.equal(observed.status,expected.invalidConfigStatus);assert.equal(observed.contentType,expected.invalidConfigContentType)
                },{windowMs:5000,intervalMs:250})
                check.sideEffects=denied.observation;checkP4Observation(check.sideEffects)
                check.after=structuredClone(await env.probe.snapshot());check.lookupDelta=Object.fromEntries(counters.map(key=>[key,check.after[key]-check.before[key]]))
                checkP4Probe(check.before,check.after,check.lookupDelta)
                retain(row,evidence)
              }
            } finally {
              if(faultApplied)await env.retainLogs()
              if(faultApplied)await env.reconfigure({})
              evidence.recovery=await allowed({client:await env.login(actor),phase:'invalid-recovery'},evidence)
            }
          } else {
            const name=row.id.includes('no-entry-native')?'no-entry':amisP4FaultVariants(mode).find(item=>row.id.includes('-'+item.name+'-'))?.name
            assert(name,'Unknown P4 fault case')
            const noEntry=mode==='B'?env.current.actors.find(item=>item.key==='editor-no-entry'):null
            try {evidence.fault=await runAmisP4Faults({mode,base:env.base,env,originalVariant:{},account,requests:requestPlan.requests,
              faultNames:[name],expected:expected.editorFaultCases[mode],
              positive:args=>allowed(args,evidence),
              ...(noEntry?{noEntry:{account:{...noEntry,expectedScopeKeys:noEntry.scopeKeys},permissionControl:async({client})=>{evidence.nativePermissions=await p4NativePermissionControl({client,scenario});const current=await response(await env.login(actor),requestPlan.requests[3].path);assert.equal(current.status,200);const file=JSON.parse(current.text);requestPlan.requests[4].options={headers:{'Content-Type':'application/json','If-Match':file.etag},body:JSON.stringify({...JSON.parse(file.text),title:'P4-no-entry-must-not-save'})};return {passed:true}}}}:{}),
              native:({client,fault})=>p4Native(client,env.probe,fault==='no-entry'?expected.nativeCases[mode]:expected.faultNativeCases[mode][fault]),
              persist:async value=>{evidence.fault=value;retain(row,evidence)}})}
            catch(error){if(error.report)evidence.fault=error.report;throw error}
          }
          row.status='passed';retain(row,evidence)
        } catch(error) {
          row.status='failed';evidence.failure={message:'Production assertion failed',code:error.code??null}
          if(error.evidence)evidence.failedNative=error.evidence
          if(error.p4Positive)evidence.failedPositive=error.p4Positive
          const browserReport=join(area,'management-browser','report.json')
          if(row.id.endsWith('production-management-tabs-have-no-new-application')&&existsSync(browserReport))evidence.browser=read(browserReport)
          retain(row,evidence);throw error
        }
      }
    }
  } catch(error) {failure=error;writeFileSync(join(area,'failure.private.json'),JSON.stringify({name:error.name,message:error.message,stack:error.stack,cause:error.cause?{name:error.cause.name,message:error.cause.message,stack:error.cause.stack}:null},null,2),{mode:0o600});report.failure={message:'P4 production integration failed',code:error.code??null}}
  finally {
    try{if(env){await env.cleanup();report.resources={owner:env.project,ownerVerified:true,cleaned:true,containers:0,networks:0,volumes:0}}}
    catch(error){failure??=error;report.resources.cleaned=false}
    report.finalSourceHashes=Object.fromEntries(amisP4SourceFiles.map(path=>[path,existsSync(join(root,path))?hash(readFileSync(join(root,path))):null]))
    if(report.probe){report.probe.finalSourceHashes=probeHashes();report.probe.finalJarSha256=hash(readFileSync(options.probeJar))}
    report.operatorInvalidation=JSON.stringify(sourceHashes)!==JSON.stringify(report.finalSourceHashes)||!!report.probe&&(JSON.stringify(probeSourceHashes)!==JSON.stringify(report.probe.finalSourceHashes)||report.probe.jarSha256!==report.probe.finalJarSha256)
    report.completed=!failure&&!report.operatorInvalidation&&report.cases.every(row=>row.status==='passed');save()
  }
  if(!report.completed){const error=Error('P4 production integration incomplete; inspect '+join(area,'report.json'));error.report=report;error.cause=failure;throw error}
  const {validateAmisP4Report}=await import('./check-amis-apps-p4-report.mjs')
  try{validateAmisP4Report(report,inputs,{directory:area,expected:options.expected})}
  catch(error){report.completed=false;report.failure={message:'P4 final report validation failed'};save();throw error}
  return report
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const path=resolve(process.argv[2]);assert(realpathSync(path).startsWith(realpathSync(join(root,'.work'))+'/'))
    assert(lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink());assert.equal(lstatSync(path).mode&0o777,0o600)
    const options=read(path)
    const module=options.managementBrowserModule?await import(pathToFileURL(resolve(options.managementBrowserModule)).href):{}
    await runAmisP4(options,{managementBrowser:module.runP4ManagementBrowser})
  }catch(error){console.error(error.message);process.exitCode=1}
}
