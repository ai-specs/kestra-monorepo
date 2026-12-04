import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {p3TransportIds, p3ProductionIds, validateP3TransportArtifact, validateP3ProductionArtifact} from '../amis-apps-p3-published-report.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const commit = 'a'.repeat(40)
function fixture(change = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'amis-p3-report-'))
  const files = {}
  const put = (path, value) => {
    const bytes = Buffer.from(JSON.stringify(value))
    mkdirSync(dirname(join(root, path)), {recursive: true}); writeFileSync(join(root, path), bytes)
    files[path] = hash(bytes)
    return bytes
  }
  const assets = {'runtime-manifest.json': hash(put('snapshot/dist/runtime-manifest.json', {}))}
  const report = {schemaVersion: 1, scope: 'TEST TRANSPORT ONLY', sourceSHA: commit,
    inputs: {sourceSHA: commit, source: {}, sourceSha256: hash('{}'), assets, manifestSha256: assets['runtime-manifest.json']},
    operatorInvalidation: false, acceptancePassed: true, runnerStatus: 'passed', cases: []}
  for (const id of p3TransportIds) {
    const evidence = {errors: [], requests: [{url: 'http://127.0.0.1:4190/editor-assets/preview.js'}],
      state: {inventory: []}, observation: {}}
    if (id === 'P3-T04-visual-edit') {
      evidence.state.inventory = [{method: 'PUT', status: 200, body: JSON.stringify({title: 'P3 visual field saved'})}]
      evidence.state.schema = JSON.stringify({title: 'P3 visual field saved'})
      evidence.observation.status = 'Saved and read back'
    }
    if (id === 'P3-T10-conflict-preserves-draft') {
      evidence.state.inventory = [{method: 'PUT', status: 412}]
      evidence.state.schema = JSON.stringify({title: 'Concurrent update'})
      evidence.observation.draft = JSON.stringify({title: 'P3 changed field'})
    }
    if(id==='P3-T08-invalid-json')Object.assign(evidence.observation,{draft:'{\n  "type":',status:'Unexpected end of JSON input'})
    if(id==='P3-T12-parent-readonly'){
      const source={relatedReads:[],inventory:[],schema:'saved',version:1,files:[]}
      const parent={readonly:true,canWrite:false,text:'parent'}
      evidence.observation={draft:'parent',readonly:{before:'parent',after:'parent',saveDisabled:true,parentBefore:parent,parentAfter:parent,
        discovery:{beforeClick:source,rejected:structuredClone(source),forgedStatus:403,siblingStatus:403}}}
    }
    const refs = []
    const attach = (name, value, contentType) => {
      const path = `evidence/${id}/${name}.json`
      refs.push({name, path, contentType, sha256: hash(put(path, value))})
    }
    attach('screenshot', {}, 'image/png')
    attach('request-inventory', evidence, 'application/json')
    if (id === 'P3-T15-theme-locale-width-focus') {
      const matrix = ['en', 'zh_CN'].flatMap(locale => ['light', 'dark', 'dark-2', 'syncWithSystem'].flatMap(theme => [1440, 390].map(width => ({locale, theme, width,
        errors: [], refreshedPreferences: {locale, theme}, editingTheme:'light',themeControlDisabled:true,codeBackground:'rgb(255, 255, 255)',
        focus: {overflow: false, outline: 'solid', outlineWidth: '3px',background:'rgb(245, 245, 250)'},
        visual: {effectiveBackground:'rgb(255, 255, 255)',color:'rgb(21, 27, 38)'},
        preview:{resolvedTheme:theme==='light'?'light':'dark',rendererTheme:theme==='light'?'cxd':'dark',returnedEditingLight:true,
          pageClass:theme==='light'?'cxd-Page':'dark-Page',pageBackground:theme==='light'?'rgb(255, 255, 255)':'rgb(7, 13, 20)',
          titleColor:theme==='light'?'rgb(21, 27, 38)':'rgb(247, 248, 250)',titleBackground:theme==='light'?'rgb(255, 255, 255)':'rgb(7, 13, 20)',titleContrast:theme==='light'?17.26055016781519:18.354345605780253,
          inputBackground:theme==='light'?'rgb(255, 255, 255)':'rgb(7, 13, 20)',inputColor:theme==='light'?'rgb(21, 27, 38)':'rgb(247, 248, 250)'}}))))
      attach('preference-matrix', matrix, 'application/json')
    }
    report.cases.push({id, status: 'passed', errors: [], attachments: refs})
  }
  change(report, root, put)
  put('p3-cases.json', {transport: p3TransportIds})
  put('transport-summary.json', report)
  writeFileSync(join(root, 'artifact-manifest.json'), JSON.stringify({schemaVersion: 1, originalReportSha256: 'b'.repeat(64), files}))
  return root
}
function check(change, accepted = false) {
  const root = fixture(change)
  try {
    if (accepted) assert.equal(validateP3TransportArtifact(root, {commit}).passed, 15)
    else assert.throws(() => validateP3TransportArtifact(root, {commit}))
  } finally { rmSync(root, {recursive: true, force: true}) }
}
test('accepts exact portable matrix with semantic evidence', () => check(() => {}, true))
test('rejects wrong source commit', () => check(r => { r.sourceSHA = 'c'.repeat(40) }))
test('rejects operator invalidation', () => check(r => { r.operatorInvalidation = true }))
test('rejects duplicate case', () => check(r => { r.cases[1] = r.cases[0] }))
test('rejects reordered cases', () => check(r => { r.cases.reverse() }))
test('rejects failure', () => check(r => { r.cases[0].status = 'failed' }))
test('rejects changed source projection', () => check(r => { r.inputs.source = {x: 'a'.repeat(64)} }))
test('rejects attachment byte substitution', () => check((r, root) => { writeFileSync(join(root, r.cases[0].attachments[0].path), 'changed') }))
test('rejects path escape', () => check(r => { r.cases[0].attachments[0].path = '../outside.json' }))
test('rejects missing screenshot', () => check(r => { r.cases[0].attachments.shift() }))
function changeEvidence(id, modify) {
  return (report, root, put) => {
    const ref = report.cases.find(row => row.id === id).attachments.find(a => a.name === 'request-inventory')
    const evidence = JSON.parse(readFileSync(join(root, ref.path)))
    modify(evidence)
    ref.sha256 = hash(put(ref.path, evidence))
  }
}
test('rejects forged successful save with unchanged title despite valid hashes', () => check(changeEvidence('P3-T04-visual-edit', e => { e.state.schema = '{"title":"unchanged"}' })))
test('rejects lost conflict draft despite valid hashes', () => check(changeEvidence('P3-T10-conflict-preserves-draft', e => { e.observation.draft = '{"title":"Concurrent update"}' })))
test('rejects external network request despite valid hashes', () => check(changeEvidence('P3-T13-no-external-network', e => { e.requests.push({url: 'https://external.invalid/'}) })))
test('rejects unknown browser errors despite valid hashes', () => check(changeEvidence('P3-T01-file-tree', e => { e.errors.push({kind: 'console', message: 'Unexpected failure'}) })))
test('rejects invalid-code write despite a claimed passed case',()=>check(changeEvidence('P3-T08-invalid-json',e=>e.state.inventory.push({method:'PUT',status:200}))))
test('rejects prefetching associated resources before the user click',()=>check(changeEvidence('P3-T12-parent-readonly',e=>e.observation.readonly.discovery.beforeClick.inventory.push({url:'/editor-api/related-file'}))))
test('rejects parent reads authorized by an unsaved reference',()=>check(changeEvidence('P3-T12-parent-readonly',e=>e.observation.readonly.discovery.forgedStatus=200)))
test('rejects editing dark chrome or missing preview theme proof',()=>{
 for(const modify of [row=>row.editingTheme='dark',row=>row.preview=undefined,row=>row.preview.returnedEditingLight=false,
  row=>row.preview.pageBackground='rgb(128, 128, 128)',row=>row.preview.titleContrast=100,
  row=>row.codeBackground='rgb(30, 30, 30)'])check((report,root,put)=>{
  const ref=report.cases.find(row=>row.id==='P3-T15-theme-locale-width-focus').attachments.find(item=>item.name==='preference-matrix')
  const matrix=JSON.parse(readFileSync(join(root,ref.path)));modify(matrix[1]);ref.sha256=hash(put(ref.path,matrix))
 })
})

function productionFixture(change = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'p3-production-report-'))
  const plan = JSON.stringify({transport: p3TransportIds, production: p3ProductionIds})
  const sourceFiles = {'contracts/p1-cases.json': hash('{}'), 'contracts/p3-cases.json': hash(plan)}
  const sourceSha256 = hash(JSON.stringify(sourceFiles))
  const sourceTar = join(root, 'source.tar')
  execFileSync('python3', ['-c', `import io,tarfile,sys
with tarfile.open(sys.argv[1],'w',format=tarfile.PAX_FORMAT,pax_headers={'comment':sys.argv[2]}) as tar:
 for name,data in [('contracts/p1-cases.json','{}'),('contracts/p3-cases.json',sys.argv[3])]:
  value=data.encode(); entry=tarfile.TarInfo(name);entry.size=len(value);tar.addfile(entry,io.BytesIO(value))`, sourceTar, commit, plan])
  const expected = {commit, sourceTar, jarSha256: 'b'.repeat(64), hostImage: 'formal-host', hostExecutableSha256: 'c'.repeat(64)}
  const frozen = {sourceCommit: commit, sourceSha256}
  const contents = new Map()
  for (const [index, id] of p3ProductionIds.entries()) {
    const identity = {subject: 'test', signatureVerified: true, algorithm: 'RS256'}
    const value = {caseId: id, runId: 'amis-p3-0123456789', identity, realRbac: false,
      authorizationMode: [1, 3, 4, 11].includes(index) ? 'explicit-test-policy' : 'A', testPolicyJarSha256: 'd'.repeat(64)}
    if (index === 0) Object.assign(value, {refreshed: true, finalPath: '/company/app/editor'})
    if (index === 1) Object.assign(value, {listScope: 'complete-namespace-all-ids', seededPaths: ['/home.json', '/other.json', '/outside.json'],
      readIds: ['/home.json'], rootTree: '/pages', expandedTree: '/pages/home.json', auditReceipt: {readSucceeded: true},
      responses: [{method: 'GET', status: 200, body: [{path: '/home.json', directory: false}]}]})
    if (index === 2) {
      const text = '{"type":"page","title":"P3 production UI saved"}'
      Object.assign(value, {responseStatus: 200, savedBytes: {text, sha256: hash(text)}, renderedTitle: 'P3 production UI saved'})
    }
    if ([8, 9].includes(index)) {
      const text = '{"type":"page","title":"winner"}'
      const loser='{"type":"page","title":"loser"}'
      Object.assign(value, {responses: [{status: 200, ifMatch: 'same', requestBody: text,beforeClickCode:text, body: {sha256: hash(text)}}, {status: 412, ifMatch: 'same',requestBody:loser,beforeClickCode:loser}],
        savedBytes: {text},loserDraft:loser, identities: [identity, identity], jvmContainerIds: ['first', 'second']})
    }
    if (index === 11) Object.assign(value, {beforeRevoke: {status: 200}, afterRevoke: {status: 403},
      refresh: {method: 'POST', path: '/oidc/token', status: 200, afterStatus: 403, afterTransport: 'independent-fetch-bearer-no-cookie',
        tokenSha256: 'e'.repeat(64), signedProjection: identity}, logoutAndCredentialSwitch: true, switchedRead: {status: 200, body: {canWrite: false}}})
    if (index === 13) Object.assign(value, {locked: {status: 423, elapsedMs: 5000}, released: {status: 200}})
    if ([3, 5, 6, 7, 10, 12].includes(index)) {
      const snapshot = {database: Object.fromEntries(['flows', 'executions', 'queued', 'files', 'kv', 'outputs', 'queues'].map(key => [key, {digest: 'f'.repeat(64)}])), storageSha256: 'a'.repeat(64)}
      value.sideEffects = {before: snapshot, after: snapshot, windowMs: 5000, observations: [{sources: snapshot}, {sources: snapshot}]}
      if(index===5){
        const sourceText='{"type":"page","definitions":{"editorParent":{"$ref":"nsfile:///layout.json"}}}',parentText='{"type":"page","title":"Parent"}'
        Object.assign(value,{parentBoundary:{directRead:403,parentTree:403,unreferenced:403,relatedRead:200,sourcePath:'/page.json',targetNamespace:'company',targetPath:'/layout.json',
          sourceDocument:{text:sourceText,sha256:hash(sourceText)},readonlyCodeBefore:parentText,readonlyCodeAfter:parentText,readonlyCodeUnchanged:true},
          openedParent:{namespace:'company',readonly:true,canWrite:false,text:parentText},relatedWriteStatus:404,
          relatedWriteDenied:{responses:[{method:'PUT',status:404}],sideEffects:value.sideEffects}})
      }
    }
    contents.set(id, value)
  }
  const report = {schemaVersion: 1, stage: 'P3', scope: 'production-auth-storage-with-explicit-test-policy-cases', passed: true,
    runId: 'amis-p3-0123456789', identityVerification: {method: 'local-rs256-proof-reverification', runId: 'amis-p3-0123456789', caseCount: 14},
    stats: {expected: 14, passed: 14, failed: 0, skipped: 0, notRun: 0}, hostImage: expected.hostImage,
    hostExecutableSha256: expected.hostExecutableSha256, jarSha256: expected.jarSha256, ...frozen,
    manifestSha256: hash(plan), sourceStable: true, sourceAtStart: frozen, sourceAtEnd: frozen,
    cleanup: {ownerVerified: true, remaining: {containers: 0, networks: 0, volumes: 0}}, cases: []}
  change(report, contents)
  for (const [id, value] of contents) {
    const path = id + '.json', bytes = JSON.stringify(value)
    writeFileSync(join(root, path), bytes)
    report.cases.push({id, status: 'passed', evidence: [{path, sha256: hash(bytes)}]})
  }
  writeFileSync(join(root, 'p3-production.json'), JSON.stringify(report))
  return {root, expected}
}
function productionCheck(change, accepted = false) {
  const {root, expected} = productionFixture(change)
  try {
    if (accepted) assert.equal(validateP3ProductionArtifact(root, expected).passed, 14)
    else assert.throws(() => validateP3ProductionArtifact(root, expected))
  } finally { rmSync(root, {recursive: true, force: true}) }
}
test('accepts complete production evidence bound to source tar', () => productionCheck(() => {}, true))
test('production rejects missing final source freeze', () => productionCheck(r => { r.sourceStable = false }))
test('production rejects changed source manifest', () => productionCheck(r => { r.manifestSha256 = '0'.repeat(64) }))
test('production rejects transient denied-write effects', () => productionCheck((_r, rows) => { rows.get(p3ProductionIds[7]).sideEffects.observations[0] = {sources: {changed: true}} }))
test('production rejects fake two-JVM evidence', () => productionCheck((_r, rows) => { rows.get(p3ProductionIds[9]).jvmContainerIds = ['same', 'same'] }))
test('production rejects refresh verified with old cookie', () => productionCheck((_r, rows) => { rows.get(p3ProductionIds[11]).refresh.afterTransport = 'old-cookie' }))
test('production rejects snapshot differing from actual submitted winner', () => productionCheck((_r, rows) => { rows.get(p3ProductionIds[8]).savedBytes.text = 'wrong' }))
test('production rejects same-title Code and request schema business differences',()=>{
 for(const index of [8,9])for(const field of ['api','actions','data','body'])productionCheck((_report,rows)=>{
  const response=rows.get(p3ProductionIds[index]).responses[0]
  response.beforeClickCode=JSON.stringify({...JSON.parse(response.requestBody),[field]:field==='api'?'post:run':{business:'must survive'}})
 })
})
test('production rejects surviving resources', () => productionCheck(r => { r.cleanup.remaining.containers = 1 }))
test('production rejects attachment inherited from another run', () => productionCheck((_r, rows) => { rows.get(p3ProductionIds[0]).runId = 'amis-p3-1111111111' }))
