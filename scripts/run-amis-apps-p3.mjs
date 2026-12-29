import assert from 'node:assert/strict'
import {readFileSync, writeFileSync, mkdirSync, realpathSync, lstatSync} from 'node:fs'
import {resolve, join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {amisP3Cases} from './amis-apps-p3-cases.mjs'
import {planAmisP3Actors, p3ActorKey} from './amis-apps-p3-actors.mjs'
export {p3ActorKey} from './amis-apps-p3-actors.mjs'
import {loadAmisP3Examples, seedAmisP3Examples} from './amis-apps-p3-fixture.mjs'
import {createAmisProductionEnvironment} from './amis-apps-production-environment.mjs'
import {validateAmisPublishedRelease} from './amis-apps-release.mjs'
import {amisP1Deployment} from './run-amis-apps-p1.mjs'
import {createP3Controls} from './amis-apps-p3-controls.mjs'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
export function p3IntegrationScenario(published, caseId) {
  const scenario = structuredClone(published)
  // The editor tree exposes declared schemas only. Declare the comparison file
  // in this case so opening it still exercises the production UI and READ gate.
  if (caseId === 'B-exact-file-update-does-not-authorize-other-file') {
    const html = scenario.otherNamespaceFile.replace(/\.json$/, '.html')
    assert.notEqual(html, scenario.otherNamespaceFile)
    scenario.flow.triggers.push({id:'acceptance-comparison-page',type:'io.kestra.plugin.amis.apps.PageTrigger',
      pageId:'acceptance-comparison',html:'nsfile://' + html})
  }
  return scenario
}
export async function runAmisP3(options, {diagnosticSubset = false} = {}) {
  const area = resolve(options.directory)
  assert(area.startsWith(join(root, '.work') + '/') && realpathSync(resolve(area, '..')) === resolve(area, '..'))
  assert.equal(options.selected.stage, 'P3')
  const selected = options.selected
  const inputs = Object.fromEntries(['rootCommit', 'hostCommit', 'amisCommit', 'rbacCommit', 'hostImage', 'amisJarSha256', 'rbacJarSha256'].map(key => [key, selected[key]]))
  mkdirSync(area, {mode: 0o700}); mkdirSync(join(area, 'evidence'))
  if(options.caseIds){assert(diagnosticSubset || !process.env.GITHUB_ACTIONS);assert(options.caseIds.every(id=>amisP3Cases.includes(id)))}
  const report = {schemaVersion: 1, stage: 'P3', completed: false, synthetic: false, identityTransport: 'production-oidc',
    inputs, cases: amisP3Cases.map(id => ({id, status: 'not_run'})), resources: {cleaned: false}}
  const save = () => {
    report.summary = {passed: report.cases.filter(row => row.status === 'passed').length,
      failed: report.cases.filter(row => row.status === 'failed').length, skipped: 0,
      notRun: report.cases.filter(row => !['passed', 'failed'].includes(row.status)).length}
    writeFileSync(join(area, 'report.json'), JSON.stringify(report, null, 2), {mode: 0o600})
  }
  save()
  let environment, failure
  try {
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim(), selected.rootCommit)
    const dirty = execFileSync('git', ['status', '--porcelain'], {cwd: root, encoding: 'utf8'}).trim()
    assert(!dirty || options.allowDirty === true && !process.env.GITHUB_ACTIONS)
    for (const [path, key] of [['kestra-overlay', 'hostCommit'], ['kestra-plugin-amis-apps', 'amisCommit'], ['kestra-plugin-rbac', 'rbacCommit']]) {
      assert.equal(execFileSync('git', ['ls-tree', 'HEAD', '--', path], {cwd: root, encoding: 'utf8'}).trim().split(/\s+/)[2], selected[key])
    }
    validateAmisPublishedRelease(selected.amisReleaseDirectory, {...selected, expectedTests: selected.expectedJavaTests})
    assert.equal(hash(readFileSync(selected.amisJar)),selected.amisJarSha256);assert.equal(hash(readFileSync(selected.rbacJar)),selected.rbacJarSha256)
    assert.equal(hash(readFileSync(options.probeJar)),selected.probeJarSha256)
    const examples = loadAmisP3Examples(selected.amisReleaseDirectory, {'company.p3.team': 'company.amis.a'})
    assert.equal(examples.scenarios.length, 1)
    environment = createAmisProductionEnvironment({directory: join(area, 'environment'), rootDirectory: root, selected,
      port: options.port ?? 18139, probeJar: options.probeJar, actorPlan: planAmisP3Actors()})
    await environment.startPostgres()
    const {runAmisP3BrowserDriver, createP3PeerBrowser} = await import('./amis-apps-p3-browser-driver.mjs')
    for (const mode of ['A', 'B']) {
      await environment.useMode(mode)
      for (const row of report.cases.filter(row => row.id.startsWith(mode + '-'))) {
        if(options.caseIds&&!options.caseIds.includes(row.id))continue
        row.status = 'running'; save()
        const index = report.cases.indexOf(row)
        const evidence = {id: row.id, scope: 'root-production-integration', synthetic: false, browser: null, controls: [], storage: {}}
        const retain = () => {
          const path = `evidence/case-${index}.json`, bytes = JSON.stringify(evidence, null, 2)
          writeFileSync(join(area, path), bytes, {mode: 0o600})
          row.evidence = [{path, sha256: hash(bytes)}]; save()
        }
        let controls, peer
        try {
          const scenario = p3IntegrationScenario(examples.scenarios[0], row.id)
          const admin = await environment.login(environment.current.admin)
          evidence.seed = await seedAmisP3Examples(admin, {...examples, scenarios: [scenario]})
          const key = p3ActorKey(row.id)
          const actor = key === 'admin' ? environment.current.admin : environment.current.actors.find(actor => actor.key === key)
          assert(actor, 'Explicit P3 production actor missing')
          const switchAccount = mode === 'B' ? environment.current.actors.find(actor => actor.key === 'editor-read') : environment.current.admin
          const privateFile = join(area, `account-${index}.private.json`)
          writeFileSync(privateFile, JSON.stringify({account: actor, switchAccount}), {mode: 0o600, flag: 'wx'})
          await environment.current.effects.waitForIdle(); await environment.current.effects.waitForStable()
          evidence.executionBefore = environment.current.effects.executionInventory()
          const inspected = await environment.manager.inspect()
          const actual = JSON.parse(execFileSync('docker', ['inspect', inspected.kestraContainer], {encoding: 'utf8'}))[0]
          evidence.deployment = amisP1Deployment(mode, environment, inspected, actual, selected)
          const browserOptions = {...options.browser, id: row.id, base: environment.base, scenario, privateFile,
            outputDirectory: join(area, 'browser-' + index), deployment: evidence.deployment,
            changedTitle: 'P3-root-' + mode + '-' + index, runtimeInputName: 'name', runtimeInputValue: 'RootP3', runtimeResultText: 'Saved: RootP3'}
          if (row.id.endsWith('two-sessions-conflict-preserves-losing-draft')) {
            peer = await createP3PeerBrowser({...browserOptions, outputDirectory: join(area, 'peer-' + index)})
          }
          controls = createP3Controls({environment, admin, scenario, actor, caseId: row.id, peer: peer?.control})
          evidence.browser = await runAmisP3BrowserDriver(browserOptions, controls.control)
          assert.equal(evidence.browser.completed, true); assert.equal(evidence.browser.synthetic, false)
          evidence.controls = evidence.browser.controls
          for (const path of [scenario.namespaceFile, scenario.otherNamespaceFile]) {
            evidence.storage[path] = await controls.control('read-file', {caseId: row.id, namespace: scenario.namespace, path})
          }
          await environment.current.effects.waitForIdle(); await environment.current.effects.waitForStable()
          evidence.executionAfter = environment.current.effects.executionInventory()
          const added = evidence.executionAfter.filter(id => !evidence.executionBefore.includes(id))
          const expected = row.id.endsWith('json-save-preserves-api-behavior-and-reloads') ? 1 : 0
          assert.equal(added.length, expected, 'Editor operation produced an unexpected execution count')
          evidence.executions = []
          for (const id of added) {
            const response = await admin.request('/api/v1/main/executions/' + id)
            assert.equal(response.status, 200)
            const execution = await response.json()
            assert.equal(execution.namespace, scenario.namespace); assert.equal(execution.flowId, scenario.flowId)
            assert.equal(execution.state.current, 'SUCCESS'); assert.equal(execution.inputs.name, 'RootP3')
            evidence.executions.push(execution)
          }
          await controls.finish(); controls = undefined
          row.status = 'passed'; retain()
        } catch (error) {
          row.status = 'failed'; evidence.failure = {message: String(error.message)}
          if (error.report) evidence.browser = error.report
          if (evidence.browser) evidence.controls = evidence.browser.controls ?? []
          retain(); throw error
        } finally { await peer?.close(); if (controls) await controls.finish() }
      }
    }
  } catch (error) { failure = error; report.failure = {message: String(error.message)} }
  finally {
    try {
      if (environment) {
        await environment.cleanup()
        report.resources = {owner: environment.project, ownerVerified: true, cleaned: true, containers: 0, networks: 0, volumes: 0}
      }
    } catch (error) { failure ??= error; report.resources = {cleaned: false} }
    report.completed = !failure; save()
  }
  if (failure) throw failure
  if (diagnosticSubset) {
    assert(options.caseIds?.length && options.caseIds.length < amisP3Cases.length)
    assert.equal(report.summary.passed, options.caseIds.length)
    assert.equal(report.resources.cleaned, true)
    report.completed = false
    report.diagnosticSubset = true
    save()
    return report
  }
  const {validateAmisP3Report} = await import('./check-amis-apps-p3-report.mjs')
  try { validateAmisP3Report(report, inputs, {directory: area}) }
  catch (error) { report.completed = false; report.failure = {phase: 'final-report-validation', message: String(error.message)}; save(); throw error }
  return report
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const path = resolve(process.argv[2])
    assert(realpathSync(path).startsWith(realpathSync(join(root, '.work')) + '/'))
    assert(lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink()); assert.equal(lstatSync(path).mode & 0o777, 0o600)
    await runAmisP3(JSON.parse(readFileSync(path)))
  } catch { console.error('P3 production integration failed; inspect owned report'); process.exitCode = 1 }
}
