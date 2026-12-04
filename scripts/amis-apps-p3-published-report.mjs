import assert from 'node:assert/strict'
import {readFileSync, lstatSync, realpathSync, readdirSync} from 'node:fs'
import {resolve, join, sep} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {p1SourceEvidence} from './amis-apps-p1-report-validator.mjs'
import {assertP3NativeCodeContent} from './amis-apps-p3-browser.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const hex = /^[a-f0-9]{64}$/
export const nativeEditorCases=Object.freeze([
  'native component panel canvas and property panel are usable',
  'native component insertion and field properties persist after reload',
  'native undo redo survive the isolated preview round trip',
  'a new draft clears the previous saved message',
  'switching files resets history without undoing into another file',
  'unchanged files switch and reload without discard confirmation'
])

export function validateNativeEditorArtifact(directory,{commit,editorSources,assets}={}) {
  const root=realpathSync(directory),report=JSON.parse(readBound(root,'report.json'))
  assert.equal(report.schemaVersion,1);assert.match(report.scope,/TEST TRANSPORT ONLY/)
  assert.equal(report.inputs.commit,commit)
  assert.deepEqual(report.inputs.source,editorSources);assert.deepEqual(report.inputs.assets,assets)
  assert.match(report.originalReportSha256,hex)
  assert.deepEqual([report.passed,report.failed,report.skipped,report.notRun],[6,0,0,0])
  assert.deepEqual(report.cases.map(row=>row.name),nativeEditorCases)
  for(const row of report.cases){assert.equal(row.status,'passed');assert(row.attachments.length>0)
    for(const ref of row.attachments)readBound(root,ref.path,ref.sha256)
  }
  return {scope:'downloaded-native-editor-test-transport',passed:6,failed:0,skipped:0,notRun:0}
}
export const p3TransportIds = Object.freeze([
  'P3-T01-file-tree', 'P3-T02-page-list', 'P3-T03-json-open',
  'P3-T04-visual-edit', 'P3-T05-offline-preview', 'P3-T06-save-readback',
  'P3-T07-dirty-navigation', 'P3-T08-invalid-json', 'P3-T09-invalid-root',
  'P3-T10-conflict-preserves-draft', 'P3-T11-save-failure',
  'P3-T12-parent-readonly', 'P3-T13-no-external-network',
  'P3-T14-runtime-assets-separated', 'P3-T15-theme-locale-width-focus',
])

export const p3ProductionIds = Object.freeze([
  'P3-P01-login-direct-refresh', 'P3-P02-tree-management-scope',
  'P3-P03-save-render-readback', 'P3-P04-readonly-denial',
  'P3-P05-runtime-only-denial', 'P3-P06-parent-write-denial',
  'P3-P07-target-substitution-denial', 'P3-P08-csrf-denial',
  'P3-P09-same-version-two-sessions', 'P3-P10-same-version-two-jvms',
  'P3-P11-external-change-before-save', 'P3-P12-revoke-refresh-logout',
  'P3-P13-invalid-save-no-effects', 'P3-P14-lock-timeout-release',
])

/** Requires the actual published source archive and independently selected inputs. */
export function validateP3ProductionArtifact(directory, expected) {
  const root = realpathSync(directory)
  const load = path => JSON.parse(readBound(root, path))
  const report = load('p3-production.json')
  assert.equal(report.schemaVersion, 1); assert.equal(report.stage, 'P3')
  assert.equal(report.scope, 'production-auth-storage-with-explicit-test-policy-cases')
  assert.equal(report.passed, true)
  assert.match(report.runId, /^amis-p3-[a-f0-9]{10}$/)
  assert.deepEqual(report.identityVerification, {method: 'local-rs256-proof-reverification', runId: report.runId, caseCount: 14})
  assert.deepEqual(report.stats, {expected: 14, passed: 14, failed: 0, skipped: 0, notRun: 0})
  assert.deepEqual(report.cases.map(row => row.id), p3ProductionIds)
  assert.equal(report.hostImage, expected.hostImage)
  assert.equal(report.hostExecutableSha256, expected.hostExecutableSha256)
  assert.equal(report.jarSha256, expected.jarSha256)
  assert.equal(report.sourceCommit, expected.commit)
  const source = p1SourceEvidence(expected.sourceTar, expected.commit)
  assert.equal(report.manifestSha256, source.files['contracts/p3-cases.json'])
  const frozen = {sourceCommit: expected.commit, sourceSha256: source.sourceSha256}
  assert.equal(report.sourceSha256, source.sourceSha256)
  assert.equal(report.sourceStable, true)
  assert.deepEqual(report.sourceAtStart, frozen); assert.deepEqual(report.sourceAtEnd, frozen)
  assert.equal(report.cleanup.ownerVerified, true)
  assert.deepEqual(report.cleanup.remaining, {containers: 0, networks: 0, volumes: 0})
  for (const row of report.cases) {
    assert.equal(row.status, 'passed'); assert(row.evidence?.length)
    for (const ref of row.evidence) readBound(root, ref.path, ref.sha256)
    const evidence = JSON.parse(readBound(root, row.evidence[0].path, row.evidence[0].sha256))
    assert.equal(evidence.runId, report.runId)
    assert.equal(evidence.caseId, row.id); assert(!evidence.error)
    assert.equal(evidence.identity.signatureVerified, true)
    assert.equal(evidence.identity.algorithm, 'RS256')
    assert.equal(evidence.realRbac, false)
    const policy = [1, 3, 4, 11].map(index => p3ProductionIds[index]).includes(row.id)
    assert.equal(evidence.authorizationMode, policy ? 'explicit-test-policy' : 'A')
    if (policy) assert.match(evidence.testPolicyJarSha256, hex)
    if (row.id === p3ProductionIds[0]) {
      assert.equal(evidence.refreshed, true)
      assert.match(evidence.finalPath, /^\/[a-z0-9_.-]+\/[A-Za-z0-9_.-]+\/editor$/)
    }
    if (row.id === p3ProductionIds[1]) {
      assert.equal(evidence.listScope, 'complete-namespace-all-ids')
      assert(evidence.seededPaths.length >= 3)
      assert(evidence.readIds.length > 0 && evidence.readIds.length < evidence.seededPaths.length)
      assert(evidence.rootTree && evidence.expandedTree)
      const response = evidence.responses.find(value => value.method === 'GET' && value.status === 200)
      assert(response)
      assert.deepEqual(response.body.filter(value => !value.directory).map(value => value.path).sort(), [...evidence.readIds].sort())
      assert.equal(evidence.auditReceipt.readSucceeded, true)
    }
    if (row.id === p3ProductionIds[2]) {
      assert.equal(evidence.responseStatus, 200)
      assert.equal(hash(Buffer.from(evidence.savedBytes.text)), evidence.savedBytes.sha256)
      assert.equal(JSON.parse(evidence.savedBytes.text).title, evidence.renderedTitle)
      assert.equal(evidence.renderedTitle, 'P3 production UI saved')
    }
    if ([p3ProductionIds[8], p3ProductionIds[9]].includes(row.id)) {
      assert.deepEqual(evidence.responses.map(value => value.status).sort((a, b) => a - b), [200, 412])
      assert.equal(evidence.responses[0].ifMatch, evidence.responses[1].ifMatch)
      const winner = evidence.responses.find(value => value.status === 200)
      const loser = evidence.responses.find(value => value.status === 412)
      assert.equal(evidence.savedBytes.text, winner.requestBody)
      assert.equal(hash(Buffer.from(evidence.savedBytes.text)), winner.body.sha256)
      assert.equal(evidence.identities.length, 2)
      assert.equal(evidence.loserDraft,loser.requestBody)
      for(const response of evidence.responses){assert.equal(typeof response.beforeClickCode,'string');assertP3NativeCodeContent(response.requestBody,response.beforeClickCode)}
      if (row.id === p3ProductionIds[9]) {
        assert.equal(evidence.jvmContainerIds.length, 2)
        assert.equal(new Set(evidence.jvmContainerIds).size, 2)
      }
    }
    if(row.id===p3ProductionIds[5]){
      const boundary=evidence.parentBoundary;assert(boundary)
      for(const key of ['directRead','parentTree','unreferenced'])assert.equal(boundary[key],403)
      assert.equal(boundary.relatedRead,200);assert.equal(boundary.readonlyCodeUnchanged,true)
      assert.equal(hash(boundary.sourceDocument.text),boundary.sourceDocument.sha256)
      assert.equal(JSON.parse(boundary.sourceDocument.text).definitions.editorParent.$ref,'nsfile://'+boundary.targetPath)
      assert.equal(boundary.readonlyCodeBefore,boundary.readonlyCodeAfter)
      assert.deepEqual(JSON.parse(boundary.readonlyCodeBefore),JSON.parse(evidence.openedParent.text))
      assert.equal(evidence.openedParent.namespace,boundary.targetNamespace);assert.equal(evidence.openedParent.readonly,true);assert.equal(evidence.openedParent.canWrite,false)
      assert([403,404,405].includes(evidence.relatedWriteStatus))
      const refusal=evidence.relatedWriteDenied;assert.deepEqual(refusal.responses.map(value=>[value.method,value.status]),[['PUT',evidence.relatedWriteStatus]])
      const effects=refusal.sideEffects;assert(effects.windowMs>=5000&&effects.observations.length>=2);assert.deepEqual(effects.before,effects.after)
      for(const observation of effects.observations)assert.deepEqual(observation.sources,effects.before)
    }
    if (row.id === p3ProductionIds[13]) {
      assert.equal(evidence.locked.status, 423)
      assert(evidence.locked.elapsedMs >= 4500 && evidence.locked.elapsedMs < 12000)
      assert.equal(evidence.released.status, 200)
    }
    if (row.id === p3ProductionIds[11]) {
      assert.equal(evidence.beforeRevoke.status, 200)
      assert.equal(evidence.afterRevoke.status, 403)
      assert.equal(evidence.refresh.method, 'POST'); assert.equal(evidence.refresh.path, '/oidc/token')
      assert.equal(evidence.refresh.status, 200); assert.equal(evidence.refresh.afterStatus, 403)
      assert.equal(evidence.refresh.afterTransport, 'independent-fetch-bearer-no-cookie')
      assert.match(evidence.refresh.tokenSha256, hex)
      assert.equal(evidence.refresh.signedProjection.signatureVerified, true)
      assert.equal(evidence.refresh.signedProjection.algorithm, 'RS256')
      assert.equal(evidence.refresh.signedProjection.subject, evidence.identity.subject)
      assert.equal(evidence.logoutAndCredentialSwitch, true)
      assert.equal(evidence.switchedRead.status, 200)
      assert.equal(evidence.switchedRead.body.canWrite, false)
    }
    if ([p3ProductionIds[3], p3ProductionIds[5], p3ProductionIds[6], p3ProductionIds[7], p3ProductionIds[10], p3ProductionIds[12]].includes(row.id)) {
      const effects = evidence.sideEffects
      assert(effects.windowMs >= 5000 && effects.observations.length >= 2)
      assert.deepEqual(effects.before, effects.after)
      for (const observation of effects.observations) assert.deepEqual(observation.sources, effects.before)
      assert(Object.keys(effects.before.database).length >= 7)
      assert.match(effects.before.storageSha256, hex)
    }
  }
  return {scope: 'downloaded-production-with-explicit-test-policy', passed: 14, failed: 0, skipped: 0, notRun: 0}
}

function readBound(root, path, expected) {
  assert(typeof path === 'string' && /^[A-Za-z0-9_.\/-]+$/.test(path))
  assert(!path.startsWith('/') && !path.split('/').some(p => ['', '.', '..'].includes(p)))
  let file = root
  for (const part of path.split('/')) {
    file = join(file, part)
    assert(!lstatSync(file).isSymbolicLink(), 'P3 report symlink forbidden')
  }
  assert(realpathSync(file).startsWith(root + sep))
  assert(lstatSync(file).isFile())
  const bytes = readFileSync(file)
  if (expected !== undefined) {
    assert.match(expected, hex)
    assert.equal(hash(bytes), expected, `P3 bytes differ: ${path}`)
  }
  return bytes
}

/** Independent root audit of a downloaded, portable TEST TRANSPORT report. */
export function validateP3TransportArtifact(directory, {commit, jar, editorSources} = {}) {
  const root = realpathSync(directory)
  const binding = JSON.parse(readBound(root, 'artifact-manifest.json'))
  assert.equal(binding.schemaVersion, 1)
  assert.match(binding.originalReportSha256, hex)
  const actual = []
  function visit(folder, prefix = '') {
    for (const entry of readdirSync(folder, {withFileTypes: true})) {
      assert(!entry.isSymbolicLink())
      const path = prefix + entry.name
      if (entry.isDirectory()) visit(join(folder, entry.name), path + '/')
      else { assert(entry.isFile()); actual.push(path) }
    }
  }
  visit(root)
  assert.deepEqual(actual.filter(p => p !== 'artifact-manifest.json').sort(), Object.keys(binding.files).sort())
  for (const [path, digest] of Object.entries(binding.files)) readBound(root, path, digest)
  const load = path => JSON.parse(readBound(root, path, binding.files[path]))
  const report = load('transport-summary.json')
  assert.equal(report.schemaVersion, 1)
  assert.match(report.scope, /TEST TRANSPORT ONLY/)
  assert.equal(report.sourceSHA, commit)
  assert.equal(report.inputs.sourceSHA, commit)
  assert.equal(report.operatorInvalidation, false)
  assert.equal(report.acceptancePassed, true)
  assert.equal(report.runnerStatus, 'passed')
  assert.deepEqual(report.unknownOrDuplicate ?? [], [])
  assert.deepEqual(load('p3-cases.json').transport, p3TransportIds)
  assert.deepEqual(report.cases.map(row => row.id), p3TransportIds)
  assert.equal(hash(JSON.stringify(report.inputs.source)), report.inputs.sourceSha256)
  if (editorSources) assert.deepEqual(report.inputs.source, editorSources)
  assert.equal(report.inputs.assets['runtime-manifest.json'], report.inputs.manifestSha256)
  for (const [path, digest] of Object.entries(report.inputs.assets)) readBound(root, 'snapshot/dist/' + path, digest)
  if (jar) {
    assert.equal(report.inputs.jar.sha256, hash(readFileSync(jar)))
    const script = `import sys,json,zipfile,hashlib
with zipfile.ZipFile(sys.argv[1]) as jar:
 for name,digest in json.loads(sys.argv[2]).items():
  assert hashlib.sha256(jar.read('META-INF/kestra/amis-apps/editor/'+name)).hexdigest()==digest, name
print('editor snapshot matches published jar')`
    execFileSync('python3', ['-c', script, jar, JSON.stringify(report.inputs.assets)], {encoding: 'utf8'})
  }
  for (const row of report.cases) {
    assert.equal(row.status, 'passed'); assert.deepEqual(row.errors, [])
    assert(row.attachments.some(a => a.name === 'screenshot' && a.contentType === 'image/png'))
    const refs = new Map()
    for (const ref of row.attachments) {
      assert(!refs.has(ref.name), 'Duplicate P3 attachment name')
      refs.set(ref.name, readBound(root, ref.path, ref.sha256))
    }
    const evidence = JSON.parse(refs.get('request-inventory'))
    assert(Array.isArray(evidence.requests) && evidence.requests.length)
    assert(Array.isArray(evidence.errors))
    for (const error of evidence.errors) {
      const status = row.id === 'P3-T10-conflict-preserves-draft' ? 412 : row.id === 'P3-T11-save-failure' ? 503 : null
      assert(status && error.kind === 'console')
      assert.equal(error.location?.url, 'http://127.0.0.1:4190/company.team/app/editor-api/file?namespace=company.team&path=%2Fpage.json')
      assert(error.message.startsWith(`Failed to load resource: the server responded with a status of ${status} (`))
    }
    assert.equal(evidence.requests.filter(r => /^https?:/.test(r.url) && new URL(r.url).origin !== 'http://127.0.0.1:4190').length, 0)
    const writes = evidence.state.inventory.filter(r => r.method === 'PUT')
    if(row.id==='P3-T08-invalid-json'){
      assert.equal(writes.length,0);assert.equal(evidence.observation.draft,'{\n  "type":');assert.match(evidence.observation.status,/Unexpected end of JSON input/)
    }
    if(row.id==='P3-T12-parent-readonly'){
      const value=evidence.observation.readonly,discovery=value?.discovery
      assert(value&&discovery);assert.equal(writes.length,0)
      assert.deepEqual(discovery.beforeClick.relatedReads,[])
      assert.equal(discovery.beforeClick.inventory.filter(request=>request.url.includes('/related-file')).length,0)
      assert.equal(discovery.forgedStatus,403);assert.equal(discovery.siblingStatus,403)
      assert.deepEqual(discovery.rejected.relatedReads,[])
      assert.equal(discovery.rejected.schema,discovery.beforeClick.schema);assert.equal(discovery.rejected.version,discovery.beforeClick.version)
      assert.deepEqual(discovery.rejected.files,discovery.beforeClick.files)
      assert.equal(value.after,value.before);assert.equal(evidence.observation.draft,value.before);assert.equal(value.saveDisabled,true)
      assert.equal(value.parentBefore.readonly,true);assert.equal(value.parentBefore.canWrite,false)
      assert.deepEqual(value.parentAfter,value.parentBefore)
    }
    if (row.id === 'P3-T04-visual-edit') {
      assert.equal(writes.length, 1); assert.equal(writes[0].status, 200)
      assert.equal(JSON.parse(writes[0].body).title, 'P3 visual field saved')
      assert.equal(JSON.parse(evidence.state.schema).title, 'P3 visual field saved')
      assert.equal(evidence.observation.status, 'Saved and read back')
    }
    if (row.id === 'P3-T10-conflict-preserves-draft') {
      assert.equal(writes.length, 1); assert.equal(writes[0].status, 412)
      assert.equal(JSON.parse(evidence.observation.draft).title, 'P3 changed field')
      assert.equal(JSON.parse(evidence.state.schema).title, 'Concurrent update')
    }
    if (row.id === 'P3-T13-no-external-network') assert(evidence.requests.some(r => r.url.endsWith('/editor-assets/preview.js')))
    if (row.id === 'P3-T15-theme-locale-width-focus') {
      const matrix = JSON.parse(refs.get('preference-matrix'))
      const expected = ['en', 'zh_CN'].flatMap(locale => ['light', 'dark', 'dark-2', 'syncWithSystem'].flatMap(theme => [1440, 390].map(width => [locale, theme, width])))
      assert.deepEqual(matrix.map(r => [r.locale, r.theme, r.width]), expected)
      for (const item of matrix) {
        assert.deepEqual(item.errors, [])
        assert.deepEqual(item.refreshedPreferences, {theme: item.theme, locale: item.locale})
        assert.equal(item.focus.overflow, false); assert.equal(item.focus.outline, 'solid'); assert.equal(item.focus.outlineWidth, '3px')
        assert.equal(item.editingTheme,'light');assert.equal(item.themeControlDisabled,true)
        assert.equal(item.focus.background,'rgb(245, 245, 250)')
        assert.equal(item.visual.effectiveBackground,'rgb(255, 255, 255)');assert.equal(item.visual.color,'rgb(21, 27, 38)')
        const codeBackground=item.codeBackground?.match(/[\d.]+/g)?.slice(0,3).map(Number)
        assert(codeBackground?.length===3&&Math.min(...codeBackground)>200)
        assert.equal(item.preview?.resolvedTheme,item.theme==='light'?'light':'dark');assert.equal(item.preview.returnedEditingLight,true)
        assert.equal(item.preview.rendererTheme,item.preview.resolvedTheme==='light'?'cxd':'dark')
        const background=item.preview.inputBackground?.match(/[\d.]+/g)?.slice(0,3).map(Number)
        const foreground=item.preview.inputColor?.match(/[\d.]+/g)?.slice(0,3).map(Number)
        assert(background?.length===3&&foreground?.length===3)
        if(item.preview.resolvedTheme==='dark')assert(Math.max(...background)<100&&Math.min(...foreground)>140)
        else assert(Math.min(...background)>200&&Math.max(...foreground)<100)
        assert.equal(item.preview.pageClass,item.preview.rendererTheme+'-Page')
        const pageBackground=item.preview.pageBackground?.match(/[\d.]+/g)?.slice(0,3).map(Number)
        const titleColor=item.preview.titleColor?.match(/[\d.]+/g)?.slice(0,3).map(Number)
        const titleBackground=item.preview.titleBackground?.match(/[\d.]+/g)?.slice(0,3).map(Number)
        assert(pageBackground?.length===3&&titleColor?.length===3&&titleBackground?.length===3)
        assert(item.preview.resolvedTheme==='dark'?Math.max(...pageBackground)<100:Math.min(...pageBackground)>200)
        const luminance=channels=>channels.map(value=>value/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0)
        const contrast=(Math.max(luminance(titleColor),luminance(titleBackground))+.05)/(Math.min(luminance(titleColor),luminance(titleBackground))+.05)
        assert(contrast>=4.5&&Math.abs(contrast-item.preview.titleContrast)<.000001)
      }
    }
  }
  return {scope: 'downloaded-test-transport', passed: 15, failed: 0, skipped: 0, notRun: 0}
}
