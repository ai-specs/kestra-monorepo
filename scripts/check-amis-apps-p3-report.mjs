import assert from 'node:assert/strict'
import {readFileSync, lstatSync, realpathSync} from 'node:fs'
import {join, sep, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {amisP3Cases} from './amis-apps-p3-cases.mjs'
import {p3ActorKey} from './run-amis-apps-p3.mjs'
import {classifyP3Diagnostics} from './amis-apps-p3-browser-driver.mjs'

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
    const classified = classifyP3Diagnostics(diagnostics, {base: browser.identities[0].issuer, requests: browser.requests})
    assert.deepEqual(classified.errors, [])
    assert.deepEqual(classified.classifications, browser.diagnostics.classifications)
    for (const ref of browser.attachments ?? []) {
      assert(ref && /^[a-f0-9]{64}$/.test(ref.sha256))
      const path = join(root, ref.path)
      assert(realpathSync(path).startsWith(root + sep) && !lstatSync(path).isSymbolicLink())
      assert.equal(hash(readFileSync(path)), ref.sha256)
    }
    for (const request of browser.requests) {
      assert(request.requestId && request.documentId)
      assert(diagnostics.events.some(event => event.kind === 'request' && event.requestId === request.requestId && event.documentId === request.documentId && event.method === request.method))
      assert(diagnostics.events.some(event => ['http-response', 'http-error'].includes(event.kind) && event.requestId === request.requestId && event.documentId === request.documentId && event.status === request.status))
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
