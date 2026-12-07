import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {loadAmisP3Examples, seedAmisP3Examples} from '../amis-apps-p3-fixture.mjs'

function fixture(modify = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'p3-example-'))
  mkdirSync(join(root, 'examples/p3'), {recursive: true})
  const item = {namespace: 'company.p3.team', flowId: 'editor-app', flow: 'app.yaml', pageId: 'home', apiId: 'run',
    namespaceFile: '/pages/home.json', otherNamespaceFile: '/pages/other.json', schema: 'home.json', otherSchema: 'other.json', html: 'home.html', htmlNamespaceFile: '/pages/home.html'}
  const values = {'scenarios.json': {schemaVersion: 1, scenarios: [item]},
    'app.yaml': {namespace: item.namespace, id: item.flowId, outputs: [{id: 'response'}], triggers: [
      {type: 'io.kestra.plugin.amis.apps.PageTrigger', pageId: 'home', html: 'nsfile:///pages/home.html'},
      {type: 'io.kestra.plugin.amis.apps.ApiTrigger', apiId: 'run'}]},
    'home.json': {type: 'page'}, 'other.json': {type: 'page'}, 'home.html': '<html><body>home</body></html>'}
  modify(values)
  const files = {}
  for (const [name, value] of Object.entries(values)) {
    const bytes = typeof value === 'string' ? value : JSON.stringify(value), path = 'examples/p3/' + name
    writeFileSync(join(root, path), bytes)
    files[path] = createHash('sha256').update(bytes).digest('hex')
  }
  writeFileSync(join(root, 'release-provenance.json'), JSON.stringify({files}))
  return root
}
function check(modify, accepted = false) {
  const root = fixture(modify)
  try {
    if (accepted) {
      const result = loadAmisP3Examples(root, {'company.p3.team': 'company.amis.a'})
      assert.equal(result.scenarios[0].flow.namespace, 'company.amis.a')
      assert.equal(result.scenarios[0].namespaceFile, '/pages/home.json')
      assert.equal(result.scenarios[0].htmlNamespaceFile, '/pages/home.html')
    } else assert.throws(() => loadAmisP3Examples(root, {'company.p3.team': 'company.amis.a'}))
  } finally { rmSync(root, {recursive: true, force: true}) }
}
test('loads bound P3 examples with explicit namespace relocation', () => check(() => {}, true))
test('rejects changed declaration path', () => check(v => { v['app.yaml'].triggers[0].html = 'nsfile:///wrong.html' }))
test('rejects duplicate file destinations', () => check(v => { v['scenarios.json'].scenarios[0].otherNamespaceFile = '/pages/home.json' }))
test('rejects HTML destination collision', () => check(v => { v['scenarios.json'].scenarios[0].htmlNamespaceFile = '/pages/home.json' }))
test('rejects schema outside page root contract', () => check(v => { v['home.json'].type = 'form' }))
test('rejects path traversal', () => check(v => { v['scenarios.json'].scenarios[0].schema = '../outside.json' }))
test('rejects platform path in namespace file', () => check(v => { v['scenarios.json'].scenarios[0].namespaceFile = 'C:\\pages\\home.json' }))
test('rejects missing API result declaration', () => check(v => { v['app.yaml'].outputs = [] }))
test('rejects absent namespace relocation', () => {
  const root = fixture()
  try { assert.throws(() => loadAmisP3Examples(root, {})) } finally { rmSync(root, {recursive: true, force: true}) }
})
test('rejects modified bytes after provenance', () => {
  const root = fixture()
  try {
    writeFileSync(join(root, 'examples/p3/home.json'), '{}')
    assert.throws(() => loadAmisP3Examples(root, {'company.p3.team': 'company.amis.a'}))
  } finally { rmSync(root, {recursive: true, force: true}) }
})
test('rejects symlink even when target bytes match', () => {
  const root = fixture()
  try {
    rmSync(join(root, 'examples/p3/home.json'))
    symlinkSync('other.json', join(root, 'examples/p3/home.json'))
    assert.throws(() => loadAmisP3Examples(root, {'company.p3.team': 'company.amis.a'}))
  } finally { rmSync(root, {recursive: true, force: true}) }
})

test('seeding checks file bytes and persisted Flow revision through production client boundary', async () => {
  const root = fixture()
  try {
    const examples = loadAmisP3Examples(root, {'company.p3.team': 'company.amis.a'})
    const files = new Map(), calls = []
    let saved
    const client = {async request(path, options = {}) {
      calls.push({path, method: options.method ?? 'GET'})
      if (path.includes('/files?')) {
        if (options.method === 'POST') { files.set(path, await options.body.get('fileContent').text()); return new Response('', {status: 200}) }
        return new Response(files.get(path))
      }
      if (options.method === 'POST' || options.method === 'PUT') { saved = {...JSON.parse(options.body), revision: (saved?.revision ?? 0) + 1}; return Response.json(saved) }
      return saved ? Response.json(saved) : new Response('', {status: 404})
    }}
    const result = await seedAmisP3Examples(client, examples)
    assert.equal(result[0].revision, 1); assert.equal(files.size, 3)
    assert.equal(calls.filter(call => call.method === 'POST').length, 4)
    const repeated = await seedAmisP3Examples(client, examples)
    assert.equal(repeated[0].revision, 2)
    assert.equal(calls.filter(call => call.method === 'PUT').length, 1)
  } finally { rmSync(root, {recursive: true, force: true}) }
})
