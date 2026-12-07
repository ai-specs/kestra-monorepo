import assert from 'node:assert/strict'
import {readFileSync, realpathSync, lstatSync} from 'node:fs'
import {join, sep} from 'node:path'
import {createHash} from 'node:crypto'
import {parsePublishedFlow} from './published-flow-yaml.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')

/** Read only the selected release; never use an adjacent plugin source tree. */
export function loadAmisP3Examples(directory, namespaceMap) {
  const root = realpathSync(directory)
  const provenance = JSON.parse(readFileSync(join(root, 'release-provenance.json')))
  function load(path) {
    assert(/^examples\/p3\/[a-z0-9.-]+\.(?:json|yaml|html)$/.test(path), 'Exact P3 release path required')
    let file = root
    for (const part of path.split('/')) {
      file = join(file, part)
      assert(!lstatSync(file).isSymbolicLink(), 'P3 example symlink forbidden')
    }
    assert(realpathSync(file).startsWith(root + sep) && lstatSync(file).isFile())
    const bytes = readFileSync(file)
    assert.match(provenance.files?.[path] ?? '', /^[a-f0-9]{64}$/)
    assert.equal(hash(bytes), provenance.files[path], 'Published P3 example hash differs')
    if (path.endsWith('.html')) return bytes.toString('utf8')
    return path.endsWith('.yaml')?parsePublishedFlow(bytes):JSON.parse(bytes)
  }
  const manifest = load('examples/p3/scenarios.json')
  assert.equal(manifest.schemaVersion, 1)
  assert(Array.isArray(manifest.scenarios) && manifest.scenarios.length)
  const seen = new Set()
  const scenarios = manifest.scenarios.map(item => {
    assert.match(item.namespace, /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/)
    const namespace = namespaceMap?.[item.namespace]
    assert.match(namespace ?? '', /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/, 'Explicit P3 namespace relocation required')
    assert.match(item.flowId, /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/)
    const tuple = namespace + '/' + item.flowId
    assert(!seen.has(tuple), 'P3 relocated Flow collision'); seen.add(tuple)
    const path = value => {
      assert.match(value, /^[a-z0-9.-]+\.(?:json|yaml|html)$/)
      return 'examples/p3/' + value
    }
    const flow = load(path(item.flow))
    assert.equal(flow.namespace, item.namespace); assert.equal(flow.id, item.flowId)
    const schema = load(path(item.schema)), otherSchema = load(path(item.otherSchema)), html = load(path(item.html))
    assert.equal(schema.type, 'page'); assert.equal(otherSchema.type, 'page')
    assert.notEqual(item.namespaceFile, item.otherNamespaceFile)
    assert.notEqual(item.htmlNamespaceFile, item.namespaceFile)
    assert.match(item.htmlNamespaceFile, /^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.html$/)
    assert(!item.htmlNamespaceFile.split('/').some(part => part === '.' || part === '..'))
    for (const value of [item.namespaceFile, item.otherNamespaceFile]) {
      assert.match(value, /^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.json$/)
      assert(!value.split('/').some(part => part === '.' || part === '..'))
    }
    const pages = flow.triggers.filter(t => t.type === 'io.kestra.plugin.amis.apps.PageTrigger' && t.pageId === item.pageId)
    const apis = flow.triggers.filter(t => t.type === 'io.kestra.plugin.amis.apps.ApiTrigger' && t.apiId === item.apiId)
    assert.equal(pages.length, 1); assert.equal(apis.length, 1)
    assert.equal(pages[0].html, 'nsfile://' + item.htmlNamespaceFile)
    assert(flow.outputs.some(o => o.id === (apis[0].resultOutput ?? 'response')))
    return {...item, namespace, flow: {...flow, namespace}, schema, otherSchema, html,
      source: {flowSha256: provenance.files[path(item.flow)], schemaSha256: provenance.files[path(item.schema)],
        otherSchemaSha256: provenance.files[path(item.otherSchema)], htmlSha256: provenance.files[path(item.html)]}}
  })
  return {schemaVersion: 1, scenarios, manifestSha256: provenance.files['examples/p3/scenarios.json']}
}

export async function seedAmisP3Examples(client, examples) {
  const saved = []
  for (const scenario of examples.scenarios) {
    for (const [path, bytes, type, name] of [
      [scenario.htmlNamespaceFile, scenario.html, 'text/html', 'page.html'],
      [scenario.namespaceFile, JSON.stringify(scenario.schema), 'application/json', 'schema.json'],
      [scenario.otherNamespaceFile, JSON.stringify(scenario.otherSchema), 'application/json', 'schema.json']]) {
      const url = '/api/v1/main/namespaces/' + scenario.namespace + '/files?' + new URLSearchParams({path})
      const body = new FormData()
      body.append('fileContent', new Blob([bytes], {type}), name)
      const response = await client.request(url, {method: 'POST', body})
      assert.equal(response.status, 200); await response.body?.cancel()
      const readback = await client.request(url)
      assert.equal(readback.status, 200); assert.equal(await readback.text(), bytes)
    }
    const flowPath = '/api/v1/main/flows/' + scenario.namespace + '/' + scenario.flowId
    const existing = await client.request(flowPath)
    assert([200, 404].includes(existing.status)); await existing.body?.cancel()
    const response = await client.request(existing.status === 200 ? flowPath : '/api/v1/main/flows', {method: existing.status === 200 ? 'PUT' : 'POST',
      headers: {'Content-Type': 'application/x-yaml'}, body: JSON.stringify(scenario.flow)})
    assert.equal(response.status, 200)
    const flow = await response.json()
    assert.equal(flow.id, scenario.flowId); assert.equal(flow.namespace, scenario.namespace)
    assert(Number.isSafeInteger(flow.revision) && flow.revision > 0)
    const readback = await client.request(flowPath)
    assert.equal(readback.status, 200)
    const stored = await readback.json()
    assert.equal(stored.revision, flow.revision)
    assert.deepEqual(stored.triggers, flow.triggers)
    saved.push({namespace: scenario.namespace, flowId: scenario.flowId, revision: flow.revision, source: scenario.source})
  }
  return saved
}
