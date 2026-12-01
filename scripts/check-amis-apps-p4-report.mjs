import assert from 'node:assert/strict'
import {readFileSync,realpathSync,lstatSync} from 'node:fs'
import {join,resolve,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {amisP4Cases,amisP4RequestIds,amisP4SourceFiles} from './amis-apps-p4-cases.mjs'
import {verifyP1CredentialSubmission} from './amis-apps-p1-browser-driver.mjs'
import {classifyAccessControlDiagnostics} from './access-control-browser-diagnostics.mjs'
import {amisP4FaultVariants} from './amis-apps-p4-faults.mjs'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const sha=/^[a-f0-9]{64}$/
const counters=['flowLookup','flowMeta','schemaStorage','storageCalls','namespaceResolve','flowAuthorization']
const sources=['database','queue','storage']
export function canonicalP4Permissions(value,key='') {
  if(Array.isArray(value)){
    const normalized=value.map(item=>canonicalP4Permissions(item))
    return ['supportedScopeKeys','scopeKeys','actions','ids','grants','managementGrants','items','audiences'].includes(key)
      ?normalized.sort((left,right)=>JSON.stringify(left).localeCompare(JSON.stringify(right))):normalized
  }
  return value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([left],[right])=>left.localeCompare(right)).map(([key,item])=>[key,canonicalP4Permissions(item,key)])):value
}
export function compareP4Permissions(before,after){
  assert.deepEqual(after.map(row=>({path:row.path,status:row.status,value:canonicalP4Permissions(row.value)})),before.map(row=>({path:row.path,status:row.status,value:canonicalP4Permissions(row.value)})))
  return {beforeSha256:hash(JSON.stringify(before.map(row=>canonicalP4Permissions(row.value)))),afterSha256:hash(JSON.stringify(after.map(row=>canonicalP4Permissions(row.value))))}
}

export function readP4Evidence(directory,ref) {
  const root=realpathSync(directory)
  assert(ref&&sha.test(ref.sha256)&&typeof ref.path==='string')
  assert(!ref.path.startsWith('/')&&!ref.path.includes('\\')&&!ref.path.split('/').some(part=>['','.','..'].includes(part)))
  let path=root
  for(const part of ref.path.split('/')){path=join(path,part);assert(!lstatSync(path).isSymbolicLink())}
  assert(realpathSync(path).startsWith(root+sep)&&lstatSync(path).isFile())
  const bytes=readFileSync(path);assert.equal(hash(bytes),ref.sha256,'Retained P4 evidence hash differs')
  return JSON.parse(bytes)
}
export function checkP4Observation(value) {
  assert(value?.windowMs>=5000&&sha.test(value.before)&&value.immediate===value.before)
  assert.deepEqual([...value.sources].sort(),sources)
  for(const key of sources)assert(sha.test(value.beforeSources?.[key]))
  assert(value.samples?.length&&value.samples.at(-1).elapsedMs>=value.windowMs)
  let elapsed=-1
  for(const sample of value.samples){assert(sample.elapsedMs>=elapsed);elapsed=sample.elapsedMs;assert.equal(sample.hash,value.before);for(const key of sources)assert.equal(sample.sources?.[key],value.beforeSources[key])}
}
export function checkP4Probe(before,after,delta) {
  assert(before?.integrity==='ok'&&after?.integrity==='ok'&&before.generation===after.generation&&typeof before.generation==='string')
  for(const key of ['flowRepositoryListener','flowMetaStoreListener','storageListener','namespaceFactoryListener','authorizationListener'])assert(before.readiness?.[key]===true&&after.readiness?.[key]===true)
  for(const key of counters){assert(Number.isSafeInteger(before[key])&&before[key]>=0);assert(Number.isSafeInteger(after[key])&&after[key]>=0);assert.equal(delta[key],0);assert.equal(after[key]-before[key],0)}
}
export function checkP4Sources(report,inputs){
  assert.deepEqual(Object.keys(report.sourceHashes).sort(),[...amisP4SourceFiles].sort())
  for(const value of Object.values(report.sourceHashes))assert(sha.test(value))
  assert.deepEqual(report.finalSourceHashes,report.sourceHashes)
  const probe=report.probe
  assert(probe&&Object.keys(probe.sourceHashes).length>0)
  assert(Object.keys(probe.sourceHashes).every(name=>/^[A-Za-z0-9]+\.java$/.test(name)))
  for(const value of Object.values(probe.sourceHashes))assert(sha.test(value))
  assert.deepEqual(probe.finalSourceHashes,probe.sourceHashes)
  assert.equal(hash(JSON.stringify(Object.fromEntries(Object.entries(probe.sourceHashes).sort(([left],[right])=>left<right?-1:left>right?1:0)))),probe.sourceHash)
  assert.equal(probe.compile.sourceHash,probe.sourceHash)
  assert.equal(probe.compile.hostSha256,inputs.hostExecutableSha256)
  assert.equal(probe.compile.probeJarSha256,probe.jarSha256)
  assert.equal(probe.finalJarSha256,probe.jarSha256);assert(sha.test(probe.jarSha256))
}
function native(value,matrix) {
  assert.equal(value.status,'passed');assert.equal(value.checks.length,9)
  assert.deepEqual(value.checks.map(row=>row.path),matrix.map(row=>row.path))
  for(let i=0;i<9;i++){const row=value.checks[i],expected=matrix[i];assert.deepEqual(row.expected,expected);assert.equal(row.status,expected.status);assert.equal(row.contentType,expected.contentType);if(Object.hasOwn(expected,'location'))assert.equal(row.location,expected.location);assert(sha.test(row.sha256))}
  checkP4Probe(value.before,value.after,value.lookupDelta)
}
function positive(value) {
  assert.equal(value.passed,true);assert.equal(value.productionLogin.authenticated,true);assert.equal(value.productionLogin.credentialsSubmitted,true);assert.deepEqual(value.checks.map(row=>row.id),amisP4RequestIds)
  for(const row of value.checks){assert.equal(row.status,200);assert(sha.test(row.sha256))}
  const saved=value.saved;assert.equal(saved.changed,true);assert(sha.test(saved.submittedSha256))
  assert.equal(saved.nativeSha256,saved.submittedSha256);assert.equal(saved.editorSha256,saved.submittedSha256)
  assert(saved.namespace&&saved.path&&saved.title)
}
export function validateAmisP4Report(report,inputs,{directory,expected}) {
  assert.equal(report.schemaVersion,1);assert.equal(report.stage,'P4');assert.equal(report.selectionStage,'P3')
  assert.equal(report.synthetic,false);assert.equal(report.completed,true);assert.equal(report.identityTransport,'production-oidc')
  assert.equal(report.operatorInvalidation,false)
  checkP4Sources(report,inputs)
  assert.deepEqual(report.inputs,inputs);assert.deepEqual(report.cases.map(row=>row.id),amisP4Cases)
  assert.deepEqual(report.summary,{passed:amisP4Cases.length,failed:0,skipped:0,notRun:0})
  assert(expected?.nativeCases&&expected.faultNativeCases&&expected.editorFaultCases)
  assert.equal(expected.invalidConfigStatus,500);assert.equal(expected.invalidConfigContentType,'application/problem+json')
  for(const row of report.cases) {
    assert.equal(row.status,'passed');assert.equal(row.evidence.length,1)
    const evidence=readP4Evidence(directory,row.evidence[0]),mode=row.id[0]
    assert.equal(evidence.id,row.id);assert.equal(evidence.synthetic,false);assert.equal(evidence.mode,mode)
    assert.equal(evidence.nativePositive.length,evidence.positive.length)
    for(const value of evidence.positive){positive(value);if(mode==='B'){assert.equal(value.productionLogin.signatureVerified,true);assert(Number.isSafeInteger(value.productionLogin.authorizationVersion)&&value.productionLogin.authorizationVersion>0)}}
    for(const value of evidence.nativePositive)native(value,expected.nativeCases[mode])
    if(row.id.includes('-editor-fail-closed')||row.id.includes('-no-entry-native')) {
      const name=row.id.includes('-no-entry-native')?'no-entry':amisP4FaultVariants(mode).find(item=>row.id.includes('-'+item.name+'-')).name
      assert.equal(evidence.positive.length,2,'Fault baseline and restored positive required')
      const fragment=evidence.fault;assert.equal(fragment.synthetic,false);assert.equal(fragment.completed,true);assert.equal(fragment.cases.length,1)
      const fault=fragment.cases[0];assert.equal(fault.name,name);assert.equal(fault.status,'passed');assert.equal(fault.restoration.status,'passed')
      assert.equal(fault.restoration.control.passed,true)
      for(const identity of [fragment.baseline.identity,fault.identity,fault.restoration.control.identity]){assert.equal(identity.authenticated,true);assert.equal(identity.credentialsSubmitted,true);if(mode==='B'){assert.equal(identity.signatureVerified,true);assert(Number.isSafeInteger(identity.authorizationVersion)&&identity.authorizationVersion>0)}}
      assert.deepEqual(fault.checks.map(check=>check.id),amisP4RequestIds)
      for(const check of fault.checks){assert.equal(check.passed,true);assert.deepEqual(check.expected,expected.editorFaultCases[mode][name][check.id]);assert.equal(check.status,check.expected.status);assert.equal(check.contentType,check.expected.contentType);assert(sha.test(check.responseSha256));checkP4Observation(check.sideEffects);checkP4Probe(check.before,check.after,check.lookupDelta)}
      native(fault.native,name==='no-entry'?expected.nativeCases[mode]:expected.faultNativeCases[mode][name])
      if(name!=='no-entry'){assert.notEqual(fault.crossJvm.sourceGeneration,fault.crossJvm.faultGeneration);assert.equal(fault.crossJvm.newIdentityRequestedDuringFault,false)}
      else {const control=evidence.nativePermissions;assert.equal(control.passed,true);for(const key of ['flow','list','read','update','readback'])assert.equal(control[key].status,200);assert.equal(control.submittedSha256,control.readback.sha256)}
    } else if(row.id.endsWith('production-editor-put-readback-and-native-nine'))assert.equal(evidence.positive.length,1)
    else if(row.id.endsWith('invalid-max-sync-concurrency-and-recovery')) {
      assert.equal(evidence.positive.length,2);assert.equal(evidence.invalid.configurationRejected,true)
      assert(evidence.invalid.validationLines?.length);assert.equal(evidence.recovery.passed,true)
      assert.deepEqual(evidence.invalid.checks.map(check=>check.id),amisP4RequestIds)
      assert.deepEqual(evidence.invalid.validationLines,['Deployment SYNC concurrency must be between 1 and 32'])
      for(const check of evidence.invalid.checks){assert.equal(check.status,expected.invalidConfigStatus);assert.equal(check.contentType,expected.invalidConfigContentType);checkP4Observation(check.sideEffects);checkP4Probe(check.before,check.after,check.lookupDelta)}
    } else if(row.id.endsWith('equivalent-entry-permissions-reused-without-api-change')) {
      assert.equal(evidence.positive.length,1);assert.deepEqual(compareP4Permissions(evidence.before,evidence.after),evidence.semanticComparison)
      assert.equal(evidence.before.length,3);for(const value of evidence.before){assert.equal(value.status,200);assert(sha.test(value.sha256));assert.equal(hash(JSON.stringify(value.value)),value.valueSha256)}
      assert(evidence.entryPermissionKeys.length>0&&new Set(evidence.entryPermissionKeys).size===evidence.entryPermissionKeys.length)
    } else {
      const browser=evidence.browser;assert.equal(browser.completed,true);assert.equal(browser.synthetic,false)
      assert.equal(browser.login.credentialsSubmitted,true);assert.equal(browser.login.httpStatus,303)
      assert.equal(browser.identity.signatureVerified,true);assert.equal(browser.identity.subject,'amis-acceptance-manager')
      assert.deepEqual(browser.identity.audiences,['kestra-ui']);assert.equal(browser.identity.applicationGroupId,'main')
      assert.deepEqual(browser.navigation.after.tabs,browser.navigation.before.tabs)
      assert(browser.navigation.after.tabs.length>=4&&!browser.navigation.after.tabs.some(tab=>/amis|flow apps/i.test(tab)))
      assert.deepEqual(browser.checks.map(row=>row.id),['existing-entry-reused-0','existing-entry-reused-1','existing-management-tabs-only'])
      for(const row of browser.checks){assert.equal(row.status,'passed');if(row.beforeSha256){assert(sha.test(row.beforeSha256));assert.equal(row.afterSha256,row.beforeSha256)}}
      const diagnostics=readP4Evidence(directory,browser.diagnostics.reference)
      assert.deepEqual(diagnostics.integrity,[])
      assert.deepEqual(verifyP1CredentialSubmission(diagnostics.events,browser.identity.issuer,browser.identity.subject),browser.login)
      assert.deepEqual(classifyAccessControlDiagnostics({events:diagnostics.events,base:browser.identity.issuer}).errors,[])
      assert(browser.attachments?.length,'Actual production browser evidence required')
      for(const ref of browser.attachments)readP4Evidence(directory,ref)
    }
  }
  assert.equal(report.resources.ownerVerified,true);assert.equal(report.resources.cleaned,true)
  for(const key of ['containers','networks','volumes'])assert.equal(report.resources[key],0)
  return true
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{const [reportFile,inputsFile,expectedFile,directory]=process.argv.slice(2);validateAmisP4Report(JSON.parse(readFileSync(reportFile)),JSON.parse(readFileSync(inputsFile)),{expected:JSON.parse(readFileSync(expectedFile)),directory});console.log('P4 production report passed')}
  catch{console.error('P4 report rejected');process.exitCode=1}
}
