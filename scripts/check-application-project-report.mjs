#!/usr/bin/env node
import {assertAiToolAnnotations} from './application-project-ai-runtime.mjs'
import {assertPublishedUpgradeSecurityReports} from './published-upgrade-security-evidence.mjs'
import {assertPublishedNativeFlowReport,assertPublishedNativeClassifierSource,extractPublishedNativeClassifier} from './published-native-flow-evidence.mjs'
import {assertPublishedNativeFlowDetailReport} from './published-native-flow-detail-evidence.mjs'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {assertP6Evidence} from './stream-authorization-p6-evidence.mjs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {assertAiActivatedReport} from './application-project-ai-report.mjs'
import {projectScopeCases, requiredProjectChecks, legacyMigrationChecks, applicationProject} from './application-project-cases.mjs'
import {applicationGroupPluginClasses,applicationGroupTables} from './application-group-artifact-contract.mjs'
import {derive as deriveAccessControlGates,assertHostHttpOriginReport} from './access-control-v3-gates.mjs'
import {createHash} from 'node:crypto'
import {dirname,resolve,sep} from 'node:path'
import {readBrowserDiagnosticEvidence,canonicalDiagnosticLabels} from './browser-diagnostic-evidence.mjs'
import {assertUiClientOwnership} from './ui-client-ownership-evidence.mjs'
import {accessControlLocales,accessControlSupportedLocales,accessControlCaseIds,accessControlTransferredUiCases} from './access-control-v3-ui.mjs'
import {assertPluginUiBrowserReport,assertHostAuthenticationUiReports,assertHostBookmarkReports,committedHostBookmarkHashes,assertHostAuthenticationRecoveryBrowserReport,committedPluginUiHashes,aggregateUiHashes,assertStablePopupReferenceCases} from './published-ui-browser-evidence.mjs'
import {checkPublishedTranslationSources} from './access-control-translation-coverage.mjs'
import {classifyAccessControlDiagnostics} from './access-control-browser-diagnostics.mjs'
import {assertRbacOnboardingReport,classifyRbacOnboardingDiagnostics,scopedRbacOnboardingEvents} from './rbac-onboarding-browser.mjs'
import {assertHostInitialAccountReports,assertHostOnboardingBrowserEvidence,committedHostOnboardingSources,assertHostOnboardingDiagnostics} from './rbac-onboarding-published-evidence.mjs'
import {assertNamespacePermissionEvidence} from './namespace-permission-evidence.mjs'
import {validateReleaseLocator} from './plugin-release.mjs'

const [file, image, jarSha256, rootCommit, overlayCommit, pluginCommit] = process.argv.slice(2)
assert(file && /^ghcr\.io\/ai-specs\/kestra-overlay@sha256:[0-9a-f]{64}$/.test(image ?? ''), 'Explicit immutable image required')
assert(/^[0-9a-f]{64}$/.test(jarSha256 ?? ''), 'Explicit jar SHA-256 required')
for (const commit of [rootCommit, overlayCommit, pluginCommit]) assert(/^[0-9a-f]{40}$/.test(commit ?? ''), 'Explicit final commit required')
const content = readFileSync(file, 'utf8')
assert(!/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(content), 'Report contains a credential-shaped JWT')
const report = JSON.parse(content)
assertAiActivatedReport(report.fragments?.aiActivated,report.inputs)
assert(report.stages?.some(row=>row.id==='ai-activated-production'&&row.status==='passed'),'AI activated production stage missing')
assert.equal(report.uiProfile,'integration','Root must execute the integration UI plan, not an independent visual matrix')
assert.equal(report.schemaVersion, 1)
assert(['new-install','legacy-migration'].includes(report.profile),'Explicit acceptance profile required')
assert(Array.isArray(report.excludedChecks),'Explicit excluded check list required')
if(report.profile==='new-install'){
  assert.deepEqual(report.excludedChecks.map(row=>row.id).sort(),[...legacyMigrationChecks].sort(),'New-install exclusions must exactly describe the historical migration checks')
  for(const row of report.excludedChecks){assert.equal(typeof row.reason,'string');assert(row.reason.trim());assert.equal(row.passed,undefined);assert.equal(row.status,undefined)}
  assert(!report.checks?.some(row=>legacyMigrationChecks.includes(row.id)),'Historical migration checks cannot be counted in new-install acceptance')
}else assert.deepEqual(report.excludedChecks,[],'Legacy migration cannot exclude required checks')
const profileRequiredChecks=[...requiredProjectChecks,...(report.profile==='legacy-migration'?legacyMigrationChecks:[])]
assert.equal(report.completed, true, 'Acceptance did not complete')
assert.deepEqual(report.blockers,[],'Completed acceptance retains unresolved blockers')
assert.equal(report.nonFinal, false, 'Development evidence cannot satisfy final acceptance')
assert.equal(report.development?.allowDirtyRoot, false, 'Final acceptance requires committed sources')
assert.equal(report.notRun, 0, 'Required checks remain unexecuted')
assert.equal(report.mode, 'run', 'Static and configuration checks are not acceptance')
assert.equal(report.resources?.cleaned,true,'Final report cannot pass before the owned deployment is cleaned')
assert.equal(report.resources.cleanupInventory?.owner,report.resources.composeProject)
assert.equal(report.resources.cleanupInventory.ownerVerified,true)
for(const derived of deriveAccessControlGates(report)) {
  assert.equal(derived.status,'passed','Final underlying access-control evidence did not pass: '+derived.id)
  assert.equal(derived.passed,true)
  const summaries=report.checks.filter(row=>row.id===derived.id)
  assert.equal(summaries.length,1,'Final access-control gate summary missing or duplicated: '+derived.id)
  assert.deepEqual(summaries[0],derived,'Final access-control gate summary differs from underlying evidence: '+derived.id)
}
for(const resource of ['containers','networks','volumes'])assert.equal(report.resources.cleanupInventory[resource],0,'Owned acceptance '+resource+' remain')
assert(report.stages?.some(stage => stage.id === 'publication-gate' && stage.status === 'passed'), 'Formal artifact publication gate missing')
const onboardingStage=report.stages.find(stage=>stage.id==='automatic-rbac-new-user-installation'&&stage.status==='passed')
assert(onboardingStage,'Actual automatic first-install production journey is missing')
assert.deepEqual(onboardingStage.evidence,report.fragments.onboarding)
assertRbacOnboardingReport(onboardingStage.evidence,report.inputs)
assert.equal(onboardingStage.evidence.scenario,'missing-jar')
const onboardingDirectories=[resolve(dirname(file),'onboarding/diagnostics'),resolve(dirname(report.resources.composeFile),'onboarding/diagnostics')]
const onboardingReference=onboardingStage.evidence.diagnostics.reference
if(typeof onboardingReference.path==='string'&&resolve(onboardingReference.path).startsWith(resolve(dirname(report.resources.composeFile))+sep)
  &&dirname(onboardingReference.path).endsWith(sep+'diagnostics'))onboardingDirectories.push(dirname(onboardingReference.path))
const onboardingDiagnostics=readBrowserDiagnosticEvidence(onboardingReference,onboardingDirectories)
const onboardingCheckpoint=readBrowserDiagnosticEvidence(onboardingStage.evidence.diagnostics.checkpoint,onboardingDirectories)
assert.equal(onboardingDiagnostics.integrity.length,0)
const onboardingReview=classifyRbacOnboardingDiagnostics({events:scopedRbacOnboardingEvents(onboardingDiagnostics,onboardingCheckpoint),base:report.resources.base,
  requests:onboardingStage.evidence.requests,restartWindows:onboardingStage.evidence.restartWindows})
assert.equal(onboardingReview.errors.length,0,'First-install browser retains unknown errors')
assert.deepEqual(onboardingReview.classifications,onboardingStage.evidence.diagnostics.classifications)
const normalOnboardingStage=report.stages.find(stage=>stage.id==='automatic-rbac-normal-installation'&&stage.status==='passed')
assert(normalOnboardingStage,'Ordinary first installation with jar present at startup is missing')
assert.deepEqual(normalOnboardingStage.evidence,report.fragments.normalOnboarding)
assertRbacOnboardingReport(normalOnboardingStage.evidence,report.inputs)
assert.equal(normalOnboardingStage.evidence.scenario,'normal')
const normalReference=normalOnboardingStage.evidence.diagnostics.reference
const normalDirectories=[resolve(dirname(file),'onboarding-normal/diagnostics'),resolve(dirname(report.resources.composeFile),'onboarding-normal/diagnostics')]
if(typeof normalReference.path==='string'&&resolve(normalReference.path).startsWith(resolve(dirname(report.resources.composeFile))+sep)
  &&dirname(normalReference.path).endsWith(sep+'diagnostics'))normalDirectories.push(dirname(normalReference.path))
const normalDiagnostics=readBrowserDiagnosticEvidence(normalReference,normalDirectories)
const normalCheckpoint=readBrowserDiagnosticEvidence(normalOnboardingStage.evidence.diagnostics.checkpoint,normalDirectories)
assert.equal(normalDiagnostics.integrity.length,0)
const normalReview=classifyRbacOnboardingDiagnostics({events:scopedRbacOnboardingEvents(normalDiagnostics,normalCheckpoint),base:report.resources.base,
  requests:[...normalOnboardingStage.evidence.requests,...(normalOnboardingStage.evidence.namespacePermissionJourney?.requests??[])],restartWindows:normalOnboardingStage.evidence.restartWindows,namespaceJourney:normalOnboardingStage.evidence.namespacePermissionJourney})
assert.equal(normalReview.errors.length,0,'Ordinary first-install browser retains unknown errors')
const executionJourney=normalOnboardingStage.evidence.cases.find(row=>row.id==='initial-account-production-executions').evidence.journey
const normalEvents=scopedRbacOnboardingEvents(normalDiagnostics,normalCheckpoint)
assertNamespacePermissionEvidence({
  journey:normalOnboardingStage.evidence.namespacePermissionJourney,
  caseJourney:normalOnboardingStage.evidence.cases.find(row=>row.id==='namespace-permission-production-journey').evidence.journey,
  events:normalEvents,base:report.resources.base,
  firstSubject:normalOnboardingStage.evidence.cases.find(row=>row.id==='first-account-creation-through-ui').evidence.subject,
})
for(const row of executionJourney.executions) {
  const url=report.resources.base+'/api/v1/main/executions/'+row.executionId+'/follow'
  assert.equal(row.followEnd.stream.url,url,'Terminal stream belongs to another origin or execution')
  const responses=normalEvents.filter(event=>event.kind==='http-response'&&event.requestId===row.followEnd.requestId
    &&event.documentId===row.followEnd.documentId&&event.url===url&&event.status===200)
  assert.equal(responses.length,1,'Successful stream lacks its exact source-attributed production response')
  assert(normalEvents.some(event=>event.kind==='request'&&event.requestId===row.followEnd.requestId
    &&event.documentId===row.followEnd.documentId&&event.url===url&&event.method==='GET'))
}
for(const [fragment,diagnostic,checkpoint] of [
  [onboardingStage.evidence,onboardingDiagnostics,onboardingCheckpoint],
  [normalOnboardingStage.evidence,normalDiagnostics,normalCheckpoint],
]) {
  const requests=scopedRbacOnboardingEvents(diagnostic,checkpoint).filter(event=>{
    if(event.kind!=='request')return false
    const url=new URL(event.url)
    return url.hostname==='api.kestra.io'&&url.pathname==='/v1/reports/events'
  }).map(({id,requestId,documentId,url})=>({id,requestId,documentId,url}))
  assert.deepEqual(requests,[])
  assert.deepEqual(fragment.telemetryRequests,requests)
}
assert.deepEqual(normalReview.classifications,normalOnboardingStage.evidence.diagnostics.classifications)
assert.deepEqual(report.onboardingSummary,{missingJar:onboardingStage.evidence.summary,normal:normalOnboardingStage.evidence.summary})
const restoredSession=normalOnboardingStage.evidence.cases.find(row=>row.id==='formal-jar-ready-without-restart').evidence.priorSession
assert.deepEqual({...restoredSession,restored:undefined},{...onboardingStage.evidence.sessionExport,restored:undefined})
assert.equal(restoredSession.subject,onboardingStage.evidence.cases.find(row=>row.id==='first-account-creation-through-ui').evidence.subject)
assert.equal(restoredSession.issuer,report.resources.base)
assert.notEqual(restoredSession.subject,normalOnboardingStage.evidence.cases.find(row=>row.id==='first-account-creation-through-ui').evidence.subject,
  'Reset-installation recovery must create a new account rather than reusing the prior identity')
const initialHostGate=report.sources?.overlay?.downloadedInitialAccountGate
const upgradeSecurityGate=report.sources?.overlay?.downloadedUpgradeSecurityGate
assert.equal(upgradeSecurityGate?.commit,overlayCommit);assert.equal(upgradeSecurityGate.image,image)
assert(Number.isSafeInteger(upgradeSecurityGate.runId)&&upgradeSecurityGate.runId>0)
assert(Number.isSafeInteger(upgradeSecurityGate.artifactId)&&upgradeSecurityGate.artifactId>0)
assert.deepEqual(upgradeSecurityGate.validation,assertPublishedUpgradeSecurityReports(upgradeSecurityGate.rawReports))
assert.equal(initialHostGate?.commit,overlayCommit);assert.equal(initialHostGate.image,image)
assert(Number.isSafeInteger(initialHostGate.runId)&&initialHostGate.runId>0)
assert(Number.isSafeInteger(initialHostGate.artifactId)&&initialHostGate.artifactId>0)
assert.equal(initialHostGate.sha256,createHash('sha256').update(JSON.stringify(initialHostGate.rawReports)).digest('hex'))
assert.deepEqual(initialHostGate.validation,assertHostInitialAccountReports(initialHostGate.rawReports))
const sdkGate=report.sources?.overlay?.downloadedSdkBrowserGate
const originGate=report.sources?.overlay?.downloadedHttpOriginGate
const onboardingHostBrowser=report.sources?.overlay?.downloadedOnboardingBrowserGate
const hostRecovery=report.sources?.overlay?.downloadedAuthenticationRecoveryBrowserGate
assert.equal(hostRecovery?.commit,overlayCommit);assert.equal(hostRecovery.image,image)
assert(Number.isSafeInteger(hostRecovery.runId)&&hostRecovery.runId>0)
assert(Number.isSafeInteger(hostRecovery.artifactId)&&hostRecovery.artifactId>0)
assert.deepEqual(assertHostAuthenticationRecoveryBrowserReport(hostRecovery.rawReport,hostRecovery.runnerSha256),hostRecovery.validation)
assert.equal(onboardingHostBrowser?.commit,overlayCommit);assert.equal(onboardingHostBrowser.image,image)
assert.equal(onboardingHostBrowser.runId,sdkGate.runId)
assert(Number.isSafeInteger(onboardingHostBrowser.artifactId)&&onboardingHostBrowser.artifactId>0)
assert.equal(onboardingHostBrowser.sha256,createHash('sha256').update(onboardingHostBrowser.rawReport).digest('hex'))
assert.equal(onboardingHostBrowser.inputsSha256,createHash('sha256').update(onboardingHostBrowser.rawInputs).digest('hex'))
assert.equal(onboardingHostBrowser.rawInputs,onboardingHostBrowser.rawFinalInputs,'Published onboarding inputs changed during execution')
assert.equal(onboardingHostBrowser.diagnosticsSha256,createHash('sha256').update(onboardingHostBrowser.rawDiagnostics).digest('hex'))
assert.deepEqual(onboardingHostBrowser.diagnosticsValidation,assertHostOnboardingDiagnostics(JSON.parse(onboardingHostBrowser.rawDiagnostics)))
assert.deepEqual(onboardingHostBrowser.expectedSourceHashes,committedHostOnboardingSources(fileURLToPath(new URL('../kestra-overlay/',import.meta.url)),overlayCommit))
assert.deepEqual(onboardingHostBrowser.validation,assertHostOnboardingBrowserEvidence(JSON.parse(onboardingHostBrowser.rawReport),JSON.parse(onboardingHostBrowser.rawInputs),
  {commit:overlayCommit,expectedSourceHashes:onboardingHostBrowser.expectedSourceHashes}))
assert.equal(report.resources.onboardingUi?.source,'actual-running-formal-host-executable')
assert.equal(report.resources.onboardingUi.hostExecutableSha256,report.resources.hostExecutableSha256)
assert.deepEqual(report.resources.onboardingUi.files,onboardingHostBrowser.validation.uiAssets)
assert.equal(initialHostGate.runId,sdkGate.runId,'First-install and SDK reports must bind the same final host run')
assert.equal(initialHostGate.artifactId,originGate.artifactId,'First-install and HTTP-origin reports must bind the same downloaded host artifact')
assert.equal(originGate?.commit,overlayCommit,'Published HTTP origin regression commit differs')
assert.equal(originGate.runId,sdkGate.runId)
assert.equal(originGate.sha256,createHash('sha256').update(originGate.xml).digest('hex'))
assert.deepEqual({tests:originGate.tests,cases:originGate.cases,failures:originGate.failures,skipped:originGate.skipped},assertHostHttpOriginReport(originGate.xml))
assert.equal(sdkGate?.commit,overlayCommit,'Downloaded host SDK report does not match final commit')
assert.equal(sdkGate.image,image,'Downloaded host SDK report does not match selected image')
assert.equal(sdkGate.passed,949);assert.equal(sdkGate.failures,0);assert.equal(sdkGate.notRun,0)
for(const field of ['sha256','matrixSha256','buildId'])assert(/^[a-f0-9]{64}$/.test(sdkGate[field]),'Downloaded host SDK '+field+' missing')
for(const field of ['runId','artifactId','jobId'])assert(Number.isSafeInteger(sdkGate[field])&&sdkGate[field]>0,'Downloaded host SDK '+field+' missing')
const geometryGate=report.sources?.overlay?.downloadedFilterGeometryGate
assert.equal(geometryGate?.commit,overlayCommit,'Downloaded native filter geometry report does not match final commit')
assert.equal(geometryGate.image,image,'Downloaded native filter geometry report does not match selected image')
assert.equal(geometryGate.runId,sdkGate.runId,'Geometry and SDK reports must come from the same final run')
assert.equal(geometryGate.artifactId,sdkGate.artifactId,'Geometry and SDK reports must come from the same downloaded artifact')
assert.equal(geometryGate.buildId,sdkGate.buildId,'Geometry and SDK frozen builds differ')
assert.equal(geometryGate.checks,64,'Complete native geometry and stable popup reference matrix required')
assert.deepEqual(assertStablePopupReferenceCases(geometryGate.stablePopupReferenceCases),geometryGate.stablePopupReferenceCases)
assert(/^[a-f0-9]{64}$/.test(geometryGate.sha256),'Downloaded native geometry report hash missing')
const pluginUi=report.sources?.plugin?.downloadedUiTests
const pluginBrowser=report.sources?.plugin?.downloadedBrowserUiGate
const pluginRelease=report.sources?.plugin?.release
if(pluginRelease){
  validateReleaseLocator(pluginRelease.locator)
  const locator=pluginRelease.locator,manifest=pluginRelease.manifest,metadata=pluginRelease.metadata
  assert.equal(locator.tagName,'commit-'+pluginCommit)
  assert.equal(pluginRelease.tagCommit,pluginCommit)
  assert.equal(pluginRelease.jarSha256,jarSha256)
  assert.equal(locator.assets.jar.digest,'sha256:'+jarSha256)
  assert.equal(locator.assets.bundle.digest,'sha256:'+pluginRelease.bundleSha256)
  assert.equal(locator.assets.manifest.digest,'sha256:'+pluginRelease.manifestSha256)
  assert.equal(createHash('sha256').update(pluginRelease.rawManifest).digest('hex'),pluginRelease.manifestSha256)
  assert.deepEqual(JSON.parse(pluginRelease.rawManifest),manifest)
  assert.equal(manifest.repository,'ai-specs/kestra-plugin-rbac');assert.equal(manifest.commit,pluginCommit)
  assert.equal(manifest.sourceCi.runId,locator.sourceRunId)
  assert.equal(manifest.sourceCiEvidence.headSha,pluginCommit)
  assert.equal(manifest.sourceCiEvidence.status,'completed');assert.equal(manifest.sourceCiEvidence.conclusion,'success')
  const jobs=manifest.sourceCiEvidence.jobs.filter(job=>job.name==='build')
  assert.equal(jobs.length,1)
  const job=jobs[0],steps=job.steps.filter(step=>step.name==='Verify policy storage against PostgreSQL')
  assert.equal(job.status,'completed');assert.equal(job.conclusion,'success');assert.equal(steps.length,1)
  const step=steps[0]
  assert.equal(step.status,'completed');assert.equal(step.conclusion,'success')
  const proofs=report.gateEvidence.lifecycleArtifacts.filter(item=>item.repository==='plugin'&&item.backendEvidence)
  assert(proofs.length>0,'Release source CI must bind actual PostgreSQL evidence')
  for(const artifact of proofs){
    const proof=artifact.backendEvidence
    assert.equal(proof.jobId,job.databaseId);assert.equal(proof.jobName,job.name)
    assert.equal(proof.stepNumber,step.number);assert.equal(proof.stepName,step.name)
    assert.equal(proof.status,job.status);assert.equal(proof.conclusion,job.conclusion)
    assert.equal(proof.stepStatus,step.status);assert.equal(proof.stepConclusion,step.conclusion)
    assert.equal(proof.runId,manifest.sourceCi.runId)
    assert.equal(proof.artifactId,manifest.bundle.sourceArtifact.id)
    assert.equal(proof.headSha,manifest.commit)
  }
  assert.equal(manifest.host.image,image)
  assert.equal(manifest.host.executableSha256,report.stages.find(stage=>stage.id==='publication-gate').evidence.hostExecutableSha256)
  assert.equal(metadata.id,locator.id);assert.equal(metadata.tag_name,locator.tagName)
  assert.equal(metadata.draft,false);assert.equal(metadata.prerelease,false);assert.equal(typeof metadata.immutable,'boolean')
  assert(Number.isFinite(Date.parse(metadata.published_at)))
  for(const [role,asset]of Object.entries(locator.assets)){
    const actual=metadata.assets[role]
    assert.equal(actual.id,asset.id);assert.equal(actual.name,asset.name);assert.equal(actual.digest,asset.digest)
  }
}
assert.equal(pluginBrowser?.commit,pluginCommit);assert.equal(pluginBrowser.image,image)
assert.equal(pluginBrowser.sha256,createHash('sha256').update(pluginBrowser.rawReport).digest('hex'))
assert.equal(pluginBrowser.jarUiBundleSha256,pluginBrowser.validation.inputs.bundleSha256,'Browser bundle differs from selected formal jar')
assert.equal(pluginBrowser.validation.inputs.hostExecutableSha256,report.stages.find(stage=>stage.id==='publication-gate').evidence.hostExecutableSha256,'Plugin browser host differs from selected published executable')
const committedUi=committedPluginUiHashes(fileURLToPath(new URL('../kestra-plugin-rbac/',import.meta.url)),pluginCommit)
assert.equal(pluginBrowser.expectedHashes.sourceSha256,committedUi.sourceSha256)
assert.equal(pluginBrowser.expectedHashes.lockSha256,committedUi.lockSha256)
assert.equal(pluginBrowser.expectedHashes.harnessSha256,committedUi.harnessSha256)
assert.equal(report.resources.aiToolContract?.source,'actual-running-formal-host-executable')
assert.equal(report.resources.aiToolContract.hostExecutableSha256,report.resources.hostExecutableSha256)
assert.deepEqual(report.resources.aiToolContract.validation,assertAiToolAnnotations(report.resources.aiToolContract.raw))
assert.equal(report.resources.uiSdk.source,'actual-running-formal-host-executable')
assert.equal(report.resources.uiSdk.hostExecutableSha256,report.resources.hostExecutableSha256)
assert.equal(report.resources.uiSdk.sha256,aggregateUiHashes(report.resources.uiSdk.files))
assert.equal(pluginBrowser.expectedHashes.sdkSha256,report.resources.uiSdk.sha256)
assert.deepEqual(pluginBrowser.validation,assertPluginUiBrowserReport(pluginBrowser.rawReport,{commit:pluginCommit,image,hostExecutableSha256:pluginBrowser.validation.inputs.hostExecutableSha256,manifestRaw:pluginBrowser.rawManifest,expectedHashes:pluginBrowser.expectedHashes}))
const authBrowser=report.sources?.overlay?.downloadedAuthenticationUiGate
assert.equal(authBrowser?.commit,overlayCommit);assert.equal(authBrowser.image,image)
assert.equal(authBrowser.sha256,createHash('sha256').update(JSON.stringify(authBrowser.rawReports)).digest('hex'))
assert.deepEqual(authBrowser.validation,assertHostAuthenticationUiReports(authBrowser.rawReports))
const bookmarkGate=report.sources.overlay.downloadedBookmarkGate
assert.equal(bookmarkGate.commit,overlayCommit)
assert.deepEqual(bookmarkGate.expectedHashes,committedHostBookmarkHashes(report.sources.overlay.path,overlayCommit))
assert.deepEqual(bookmarkGate.validation,assertHostBookmarkReports(bookmarkGate.rawReports,bookmarkGate.expectedHashes))
const nativeFlow=report.sources.overlay.downloadedNativeFlowGate
assert.equal(nativeFlow.commit,overlayCommit)
const nativeLock=JSON.parse(readFileSync(new URL('./native-flow-published-inputs.json',import.meta.url),'utf8'))
assert.equal(nativeLock.overlayCommit,overlayCommit);assert.deepEqual(nativeFlow.expectedHashes,nativeLock.hashes)
const nativeSource=assertPublishedNativeClassifierSource(nativeFlow.classifierSource,nativeLock.hashes['./diagnostics.mjs'])
const nativeModule=await import('data:text/javascript;base64,'+Buffer.from(nativeSource).toString('base64'))
assert.deepEqual(nativeFlow.validation,assertPublishedNativeFlowReport(nativeFlow.rawReport,nativeFlow.rawReadiness,{commit:overlayCommit,expectedHashes:nativeLock.hashes,classify:nativeModule.classifyDiagnostics}))
const nativeDetail=report.sources.overlay.downloadedNativeFlowDetailGate
assert.equal(nativeDetail.commit,overlayCommit)
const detailLock=JSON.parse(readFileSync(new URL('./native-flow-detail-published-inputs.json',import.meta.url),'utf8'))
assert.equal(detailLock.overlayCommit,overlayCommit);assert.deepEqual(nativeDetail.expectedHashes,detailLock.hashes)
const detailSource=extractPublishedNativeClassifier(execFileSync('git',['-C',report.sources.overlay.path,'show',overlayCommit+':patches/webserver/0405-flow-detail-capabilities.patch'],{encoding:'utf8'}),'ui/tests/flow-detail-capabilities/diagnostics.mjs')
assert.equal(detailSource,nativeDetail.classifierSource)
assert.equal(createHash('sha256').update(detailSource).digest('hex'),detailLock.hashes['./diagnostics.mjs'])
const detailModule=await import('data:text/javascript;base64,'+Buffer.from(detailSource).toString('base64'))
assert.deepEqual(nativeDetail.validation,assertPublishedNativeFlowDetailReport(nativeDetail.rawReport,nativeDetail.rawReadiness,{commit:overlayCommit,expectedHashes:detailLock.hashes,classify:detailModule.classifyDiagnostics}))
assert.equal(pluginUi?.commit,pluginCommit,'Downloaded plugin UI report does not match final commit')
assert(Number.isSafeInteger(pluginUi.tests)&&pluginUi.tests>=195,'Complete downloaded plugin UI regressions required')
assert.equal(pluginUi.cases?.length,pluginUi.tests,'Plugin UI case count differs from downloaded JUnit')
assert(pluginUi.cases.every(test=>test.status==='passed'),'Downloaded plugin UI cases contain failure or skip')
for(const name of [
  ...['revoked','partial','missing','disabled','invalid'].map(mode=>'App subject deep link revalidates '+mode+' without broadening rows'),
  ...['group','scope','application'].map(kind=>'App native box tab cancel and same-target retry preserves '+kind+' draft and controlled active'),
  'App native box tabs retain active and host URL during real editor save and one-time credential',
  'App slow subject query retains real credential-write and oneTime navigation locks',
  'native drawer owns title/header SVGs, footer/form association, body padding and reopen reset',
  'native drawer CSS leaves padding/header/width to published component and counts own explicit token gap',
  'actual native card buttons retain spaced accessible text, counts, destinations and unavailable/busy locks',
  'published shadow adapter keeps native header and footer in focus ring; Escape closes then restores trigger/fallback',
  'published native drawer dirty nested Escape keeps draft, saving rejects Escape/mask/close and submit',
  'public native forms translate real labels in all published locales and retain immutable permission key/account identity',
  'native clean mask closes; readonly and pending App save stay locked while native maximize remains presentation-only',
  'original public KsButton stays globally unwrapped and preserves public props/events including bare disabled',
  "successful real App scope deletion selected restores only the replacement fallback after slow reload and canonical navigation",
  "successful real App scope deletion nonselected restores only the replacement fallback after slow reload and canonical navigation",
  "cancel preserves the connected original trigger and does not delete, reload or jump to fallback",
  "412 keeps the original trigger/sidebar, rejects duplicate mutation, and cancel restores that trigger",
  "successful delete does not steal focus from an original trigger that remains connected",
  "successful DELETE followed by failed authorized reload does not target a missing or stale fallback",
  "canonical navigation failure after real deletion retains error focus rather than overriding it with fallback",
  "read-only and in-flight delete locks survive; revoked reload never restores unauthorized sidebar",
  'native focus lifecycle: closing retains the cycle kind marker and registration until native release, then public closed cleans up',
  'App automatic canonical navigation releases read lock and observes public rejection',
  ...accessControlSupportedLocales.map(locale=>'App public navigation rejection stays visible in '+locale),
  'App automatic canonical navigation passes actual host read guard',
  'App clear invalid query observes rejection and retains invalid URL without writes',
  'App overlapping navigation late rejection cannot overwrite accepted host destination',
  'App overlapping rejected attempts keep latest failure and ignore stale authorization rejection',
  'App current public authorization rejection clears sensitive view and preserves host URL',
  'App observes pending public navigation rejection after unmount',
  'native focus lifecycle: stale public closed cannot clean a quickly reopened cycle or retain native maximize',
  'native focus lifecycle: async-disabled subject trigger is restored after Enter-style close and native release',
])assert.equal(pluginUi.cases.filter(test=>test.name===name&&test.status==='passed').length,1,'Required final subject/tab regression missing or duplicated: '+name)
for(const field of ['failures','errors','skipped'])assert.equal(pluginUi[field],0)
assert(/^[a-f0-9]{64}$/.test(pluginUi.sha256),'Downloaded plugin UI report hash missing')
for(const field of ['runId','artifactId'])assert(Number.isSafeInteger(pluginUi[field])&&pluginUi[field]>0,'Downloaded plugin UI '+field+' missing')
for(const field of ['runId','artifactId'])assert.equal(pluginUi[field],report.sources.plugin.downloadedTestResultsByPhase?.unit?.[field],'Plugin UI and backend reports must come from the same final artifact')
assert(report.stages?.some(stage => stage.id === 'access-control-prototype' && stage.status === 'passed'
  && stage.evidence?.scope === 'frozen-prototype-only' && stage.evidence.businessAcceptance === false), 'Reviewed prototype input gate missing')
const artifactContract=report.stages?.find(stage=>stage.id==='artifact-inputs'&&stage.status==='passed')?.evidence?.applicationGroupContract
assert.deepEqual(artifactContract,{model:'application-group',requiredClasses:applicationGroupPluginClasses.length,obsoleteClasses:0},'Actual application-group plugin artifact contract missing')
const storageContract=report.stages?.find(stage=>stage.id==='new-install-storage-contract'&&stage.status==='passed')?.evidence
assert.deepEqual(storageContract,{model:'application-group',requiredTables:[...applicationGroupTables],obsoleteTables:[]},'Actual empty-install storage contract missing')
for (const [name, commit] of [['overlay', overlayCommit], ['plugin', pluginCommit]]) {
  const source = report.sources?.[name]
  assert.equal(source?.dirty, false, `${name}: uncommitted independent source`)
  assert.equal(source.ci?.headSha, commit, `${name}: CI does not match final source`)
  assert.equal(source.ci?.status, 'completed')
  assert.equal(source.ci?.conclusion, 'success')
}
assert.deepEqual(report.inputs, {image, jarSha256, rootCommit, overlayCommit, pluginCommit}, 'Report inputs differ from the final composition')
assert.equal(report.failures, 0)
assert.deepEqual(report.resources.queueEvidenceRetention,{configuration:'kestra.jdbc.queue.cleaner.retention',value:'24h',scope:'isolated acceptance test data only',cleanerScheduleUnchanged:true,queueHashEqualityUnchanged:true,actualContainerEnvironmentVerified:true},'Long-running queue evidence retention and unchanged cleaner schedule must be verified in the actual container')
assert(report.sources.plugin.downloadedReportGates?.unit?.includes('zero failure/skip'),'Downloaded plugin unit suite gate missing')
assert(/ApplicationGroupDirectoryServiceTest [1-9][0-9]* PostgreSQL cases executed/.test(report.sources.plugin.downloadedReportGates?.postgres??''),'Downloaded plugin PostgreSQL business service gate missing')
assert.equal(report.skipped, 0)
const upgradeCheck=report.checks?.find(row=>row.id==='declaration-upgrade')
assert(upgradeCheck?.passed&&upgradeCheck.status==='passed','Schema2 declaration-upgrade gate missing')
assert.equal(upgradeCheck.evidence?.source,'plugin-ci-postgres')
assert.equal(upgradeCheck.evidence?.commit,pluginCommit)
assert.equal(upgradeCheck.evidence?.backend,'PostgreSQL')
assert(Number.isSafeInteger(upgradeCheck.evidence?.tests)&&upgradeCheck.evidence.tests>0)
for(const field of ['failures','errors','skipped'])assert.equal(upgradeCheck.evidence[field],0)
assert(report.sources.plugin.downloadedReportGates?.declarationUpgrade,'Downloaded schema2 upgrade report was not checked')
const lifecycleGate=report.sources.plugin.downloadedReportGates?.lifecycle
assert.equal(lifecycleGate?.backend,'PostgreSQL');assert.equal(lifecycleGate?.hostAdapter,'published-adapter-participant')
assert.equal(lifecycleGate.hostImage,image)
assert.equal(lifecycleGate.hostExecutableSha256,report.resources.hostExecutableSha256)
assert(Number.isSafeInteger(lifecycleGate.tests)&&lifecycleGate.tests>=6)
assert(Number.isSafeInteger(lifecycleGate.additionalTests)&&lifecycleGate.additionalTests>0)
for(const field of ['failures','errors','skipped'])assert.equal(lifecycleGate[field],0)
const initialAccountGate=lifecycleGate.initialAccount
assert.equal(initialAccountGate?.backend,'PostgreSQL')
assert.equal(initialAccountGate.hostAdapter,'published-initial-account-participant')
assert.equal(initialAccountGate.hostImage,image)
assert.equal(initialAccountGate.hostExecutableSha256,report.resources.hostExecutableSha256)
assert.equal(initialAccountGate.tests,6)
for(const field of ['failures','errors','skipped'])assert.equal(initialAccountGate[field],0)
for(const phase of ['unit','postgres','lifecycle']) {
  const actual=report.sources.plugin.downloadedTestResultsByPhase?.[phase]
  assert(actual&&actual.commit===pluginCommit,'Final downloaded plugin phase missing: '+phase)
  assert(/^[1-9][0-9]*$/.test(String(actual.runId))&&/^[1-9][0-9]*$/.test(String(actual.artifactId)))
  assert(typeof actual.path==='string'&&actual.path.length>0&&actual.suites?.length>0)
  for(const field of ['tests','failures','errors','skipped'])assert.equal(actual.totals[field],actual.suites.reduce((total,suite)=>total+suite[field],0),'Plugin phase totals differ: '+phase)
  assert(Number.isSafeInteger(actual.totals.tests)&&actual.totals.tests>0)
  for(const field of ['failures','errors','skipped'])assert.equal(actual.totals[field],0,'Plugin phase is not fully passed: '+phase)
}
assert.equal(report.resources?.missingExtension?.sharedPostgres,true,'Auxiliary acceptance must reuse the primary PostgreSQL service')
assert.equal(report.resources.missingExtension.postgresContainer,report.resources.containerIds.postgres,'Auxiliary observer selected another PostgreSQL container')
assert.equal(report.resources.missingExtension.postgresComposeProject,report.resources.composeProject,'Auxiliary database owner differs from the primary acceptance project')
assert(/^application_group_acceptance_[0-9]+_[0-9]+$/.test(report.resources.missingExtension.database),'Dedicated auxiliary acceptance database required')
assert.equal(report.resources.missingExtension.cleaned,true,'Auxiliary deployment must be cleaned after MCP checks')
assert.equal(report.resources.missingExtension.databaseCleaned,true,'Auxiliary database must be cleaned after MCP checks')
assert(Array.isArray(report.matrix) && Array.isArray(report.checks) && Array.isArray(report.ui), 'Required evidence sections missing')
for (const row of [...report.matrix, ...report.checks, ...report.ui]) {
  assert.equal(row.status, 'passed', 'Every retained acceptance row must actually pass')
  assert.equal(row.passed, true)
}
const rows = new Map()
for (const row of report.matrix) {
  assert.equal(row.transport, 'rest', 'REST matrix must not be satisfied by a synthetic or different transport')
  const key = `${row.caseId}:${row.probeIndex}`
  assert(!rows.has(key), `Duplicate matrix row ${key}`)
  rows.set(key, row)
}
let expectedRows = 0
for (const testCase of projectScopeCases) for (const [index, probe] of testCase.probes.entries()) {
  expectedRows++
  const label = `${testCase.id}:${index}`
  const row = rows.get(label)
  assert(row, `Missing scope matrix case ${label}`)
  assert.equal(row.passed, true, label)
  assert.equal(row.skipped, undefined, label)
  assert.equal(row.expectedAllowed, probe.allowed, label)
  assert.equal(row.observed.allowed, probe.allowed, label)
  assert.equal(row.identity.applicationGroupId, applicationProject, label)
  assert(typeof row.identity.subject === 'string' && row.identity.subject.length, label)
  assert(typeof row.identity.issuer === 'string' && row.identity.issuer.startsWith('http'), label)
  assert(Array.isArray(row.identity.audiences) && row.identity.audiences.length, label)
  assert.deepEqual([...row.identity.applicationGroupScopes].sort(), [...testCase.scopes].sort(), label)
  assert.equal(row.resource.namespace, probe.namespace, label)
  assert.equal(row.resource.resource, probe.resource, label)
  assert.equal(row.resource.action, probe.action, label)
  assert.equal(row.resource.tenant, 'main', label)
  if (probe.resourceId) assert.equal(row.resource.id, probe.resourceId, label)
  assert(Number.isInteger(row.observed.status), label)
  assert(probe.allowed ? row.observed.status >= 200 && row.observed.status < 300
    : [401, 403].includes(row.observed.status), `${label}: status contradicts authorization result`)
  if (probe.allowed && probe.action === 'LIST') {
    assert(Array.isArray(row.observed.items) && row.observed.items.length > 0, `${label}: real list contents missing`)
    assert(Number.isSafeInteger(row.observed.total) && row.observed.total >= row.observed.items.length, `${label}: authorized total missing`)
    for (const item of row.observed.items) {
      assert(typeof item.id === 'string' && item.id.length && typeof item.namespace === 'string', `${label}: list item identity missing`)
      assert(item.namespace === probe.namespace || testCase.id !== 'resource-id-boundary'
        && (testCase.id === 'reader' || testCase.id === 'writer' || testCase.id === 'multiple-complete-scopes')
        && item.namespace.startsWith(probe.namespace + '.'), `${label}: out-of-range list namespace`)
    }
    if (probe.expectedIds) {
      assert.deepEqual(row.observed.items.map(item => item.id).sort(), [...probe.expectedIds].sort(), `${label}: ID filtering differs`)
      assert.equal(row.observed.total, probe.expectedIds.length, `${label}: total includes unauthorized IDs`)
    }
  }
  if (!probe.allowed && ['CREATE', 'UPDATE', 'DELETE', 'EXECUTE'].includes(probe.action)) {
    const effects = row.observed.sideEffects
    assert(effects && /^[0-9a-f]{64}$/.test(effects.before), `${label}: pre-operation storage snapshot missing`)
    assert.equal(effects.immediate, effects.before, `${label}: immediate mutation`)
    assert(effects.windowMs >= 5000 && Array.isArray(effects.samples) && effects.samples.length >= 2, `${label}: delayed observation window missing`)
    let previous = -1
    for (const sample of effects.samples) {
      assert(sample.elapsedMs > previous, `${label}: observation timestamps not increasing`)
      assert.equal(sample.hash, effects.before, `${label}: delayed mutation`)
      previous = sample.elapsedMs
    }
    assert(previous >= effects.windowMs, `${label}: delayed observation ended early`)
    assert.deepEqual([...effects.sources].sort(), ['database', 'queue', 'storage'], `${label}: incomplete side-effect sources`)
  }
}
assert.equal(rows.size, expectedRows, 'Unexpected or missing matrix rows')
const checks = new Map()
for (const check of report.checks) {
  assert(!checks.has(check.id), `Duplicate check ${check.id}`)
  assert.equal(check.passed, true, check.id)
  assert.equal(check.skipped, undefined, check.id)
  assert(check.evidence && typeof check.evidence === 'object', `Evidence missing: ${check.id}`)
  checks.set(check.id, check)
}
for (const required of profileRequiredChecks) assert(checks.has(required), `Missing required integration check ${required}`)
const missingProvider=checks.get('mcp-missing-extension')?.evidence
const mcpCleanup=report.fragments?.mcp?.sessionCleanup
assert(Array.isArray(mcpCleanup)&&mcpCleanup.length>0,'Actual MCP session termination evidence required')
const cleanupHashes=new Set()
for(const row of mcpCleanup) {
  assert.equal(row.passed,true,'MCP session cleanup failed: '+row.scenario)
  assert.equal(row.status,200,'MCP DELETE did not succeed')
  assert.equal(row.oldSessionStatus,404,'Deleted MCP session must be rejected as absent')
  assert(/^[a-f0-9]{64}$/.test(row.sessionSha256),'Private session correlation hash required')
  assert(!cleanupHashes.has(row.sessionSha256),'Duplicate MCP session cleanup')
  cleanupHashes.add(row.sessionSha256)
  assert(Date.parse(row.finishedAt)>=Date.parse(row.startedAt),'Invalid MCP cleanup timing')
}
for(const session of report.fragments.mcp.sessions) {
  assert(cleanupHashes.has(session.sessionSha256),'Initialized session was not terminated')
  const row=mcpCleanup.find(row=>row.sessionSha256===session.sessionSha256)
  assert.equal(row.subject,session.subject);assert.equal(row.clientId,session.clientId)
  assert.equal(row.reauthorized,true,'Original MCP identity must be revalidated for cleanup')
}
const cleanupObservation=report.fragments.mcp.sessionCleanupObservation
assert.equal(cleanupObservation?.source,'owned-postgres-and-host-logs')
assert.equal(cleanupObservation.owner,report.resources.composeProject)
assert.deepEqual([...cleanupObservation.sessionHashes].sort(),[...cleanupHashes].sort())
assert(cleanupObservation.windowMs>=2*cleanupObservation.keepAliveIntervalMs&&cleanupObservation.keepAliveIntervalMs===30000)
assert.equal(cleanupObservation.warningCount,0)
assert(cleanupObservation.storageSamples.length>=2)
let lastStorageSample=-1
for(const sample of cleanupObservation.storageSamples) {
  assert.equal(sample.remaining,0);assert(sample.elapsedMs>lastStorageSample);lastStorageSample=sample.elapsedMs
}
assert(lastStorageSample-cleanupObservation.storageSamples[0].elapsedMs>=60000,'Storage observation must span two heartbeat periods')
const unavailableCleanup=report.fragments.mcp.unavailableSessionCleanup
assert.equal(unavailableCleanup?.status,401,'Missing provider must reject original-session termination authentication')
assert.equal(unavailableCleanup.protocolTerminated,false)
assert.equal(unavailableCleanup.disposition,'owned-isolated-database-teardown')
assert.equal(unavailableCleanup.scenario,'missing-extension-before-removal')
assert(/^[a-f0-9]{64}$/.test(unavailableCleanup.sessionSha256))
assert.equal(unavailableCleanup.sessionSha256,report.resources.missingExtension.previousSession?.sessionSha256)
assert.equal(report.resources.missingExtension?.databaseCleaned,true,'Isolated unavailable session database was not reclaimed')
assert.equal(missingProvider?.authorizationDenied?.error,'invalid_scope','Missing provider must reject new ordinary credentials')
assert.equal(missingProvider.authorizationDenied.codeIssued,false)
assert.equal(missingProvider.authorizationDenied.protocolStateUnchanged,true,'Missing provider authorization changed code/token storage')
assert.equal(missingProvider.oldSessionRejected,true,'Previously allowed MCP session must fail closed without provider')
const combinations = new Set()
const browser=report.fragments?.ui?.shared
assert.equal(report.fragments.uiPreparation?.completed,true,'Complete UI preparation missing')
assert.deepEqual(report.fragments.uiPreparation.catalogueOwnership,assertUiClientOwnership(report.fragments.uiPreparation.events),'Long-running catalogue ownership evidence differs')
const references=[report.fragments?.ui?.adapterDiagnostics,browser?.adapterDiagnostics].filter(Boolean)
assert(references.length>=1,'Immutable final adapter diagnostics missing')
for(const reference of references) {
  const directories=[resolve(dirname(file),'browser/diagnostics'),resolve(dirname(report.resources.composeFile),'browser/diagnostics')]
  const localEvidenceRoot=fileURLToPath(new URL('../.work/',import.meta.url))
  if(typeof reference.path==='string'&&resolve(reference.path).startsWith(localEvidenceRoot)&&dirname(reference.path).endsWith(sep+'diagnostics'))directories.push(dirname(reference.path))
  const evidence=readBrowserDiagnosticEvidence(reference,directories)
  assert.equal(evidence.integrity.length,0,'Final adapter diagnostic integrity errors remain')
  const events=new Map(evidence.events.map(event=>[event.id,event]))
  for(const event of browser?.diagnostics??[])assert.deepEqual(canonicalDiagnosticLabels(events.get(event.id)),canonicalDiagnosticLabels(event),'Immutable adapter snapshot omits or changes primary browser evidence')
}
assert(browser?.completed&&Array.isArray(browser.diagnostics)&&browser.diagnostics.length>0,'Complete source-attributed browser diagnostics missing')
const diagnosticReview=classifyAccessControlDiagnostics({events:browser.diagnostics,base:report.resources.base,requests:browser.requests,expectedTransportFailures:browser.expectedTransportFailures,identityWindows:browser.identityWindows})
assert.equal(diagnosticReview.errors.length,0,'Final browser report retains unknown errors')
assert.deepEqual(browser.diagnosticClassifications,diagnosticReview.classifications,'Browser error classifications differ from underlying source evidence')
const translations=report.stages.find(stage=>stage.id==='translation-key-coverage'&&stage.status==='passed')?.evidence
assert(translations,'Final translation-key coverage missing')
assert.deepEqual(translations,checkPublishedTranslationSources({pluginRoot:fileURLToPath(new URL('../kestra-plugin-rbac/',import.meta.url)),pluginCommit,jarSha256}),'Translation evidence differs from final committed plugin sources')
assert.equal(translations.pluginCommit,pluginCommit)
assert.equal(translations.jarSha256,jarSha256)
assert.deepEqual(translations.browserLocales,[...accessControlLocales])
assert.equal(translations.browserMatrixOwner,'plugin')
assert.equal(translations.rootBrowserProfile,'integration')
assert.deepEqual(translations.locales.map(row=>row.locale),[...accessControlSupportedLocales])
assert.deepEqual(translations.excludedBrowserLocales.map(row=>row.locale),accessControlSupportedLocales.filter(locale=>!accessControlLocales.includes(locale)))
for(const row of translations.locales){assert(row.keys>0);for(const key of ['missing','extra','empty','placeholderMismatches'])assert.equal(row[key],0);assert.equal(row.fallbackRequired,false)}
assert(Object.values(translations.sourceHashes).length>=13)
for(const hash of Object.values(translations.sourceHashes))assert(/^[a-f0-9]{64}$/.test(hash))
for (const row of report.ui) {
  assert.equal(row.passed, true, row.case)
  assert.equal(row.skipped, undefined, row.case)
  if (row.case === 'theme-language') {
    assert(['light', 'dark', 'dark-2', 'system'].includes(row.theme), 'Unknown theme')
    assert(accessControlLocales.includes(row.locale), 'Locale outside full business browser policy')
    const key = `${row.theme}:${row.locale}`
    assert(!combinations.has(key), `Duplicate theme/language ${key}`)
    combinations.add(key)
    assert(row.computedStyles && row.translation && row.keyboardFocus && row.noHorizontalOverflow, `Incomplete actual browser evidence ${key}`)
  }
}
assert.equal(combinations.size,0,'Root must not re-execute independent repository theme/language matrices')
assert.deepEqual(report.fragments.ui.shared.planned,[...accessControlCaseIds])
assert.deepEqual(report.fragments.ui.shared.transferredChecks,accessControlTransferredUiCases)
assert.deepEqual(report.ui.map(row=>row.name??row.case),[...accessControlCaseIds,'ui-zero-grant-logout-switch','ui-permission-runtime-projection','ui-subject-runtime-revoke'])
assertP6Evidence(report)
console.log(`PASS final composition (${report.profile}): REST ${expectedRows}, required integration ${profileRequiredChecks.length}, production UI ${report.ui.length}; independently published plugin UI ${pluginBrowser.validation.cases}, host authentication UI ${authBrowser.validation.cases}; zero failure/skip`)
