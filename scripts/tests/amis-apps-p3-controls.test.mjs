import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createP3Controls} from '../amis-apps-p3-controls.mjs'

const scenario = {namespace: 'company.amis.a', namespaceFile: '/pages/home.json', otherNamespaceFile: '/pages/other.json'}
function fixture() {
  const calls = [], data = new Map([['/pages/home.json', '{"type":"page","title":"before"}']])
  const admin = {async request(path, options = {}) {
    calls.push({path, method: options.method ?? 'GET'})
    const target = new URL('http://localhost' + path).searchParams.get('path')
    if (options.method === 'POST') { data.set(target, await options.body.get('fileContent').text()); return new Response('', {status: 200}) }
    return new Response(data.get(target), {status: 200})
  }}
  const environment = {base: 'http://localhost', current: {mode: 'A', admin: {username: 'test', password: 'private'}}}
  const controls = createP3Controls({environment, admin, scenario, actor: environment.current.admin, caseId: 'A-test'})
  return {controls, calls}
}
test('file read control binds native target and byte hash', async () => {
  const {controls, calls} = fixture()
  const value = await controls.control('read-file', {caseId: 'A-test', namespace: scenario.namespace, path: scenario.namespaceFile})
  assert.equal(value.sha256, createHash('sha256').update(value.text).digest('hex'))
  assert.equal(calls.length, 1); assert(calls[0].path.includes('company.amis.a/files?'))
})
test('external save verifies actual readback rather than trusting write status', async () => {
  const {controls, calls} = fixture(), text = '{"type":"page","title":"changed"}'
  const value = await controls.control('external-save', {caseId: 'A-test', namespace: scenario.namespace, path: scenario.namespaceFile, text})
  assert.equal(value.text, text); assert.deepEqual(calls.map(call => call.method), ['POST', 'GET'])
})
test('wrong case, namespace, path and unsupported action fail before native access', async () => {
  const {controls, calls} = fixture()
  for (const args of [{caseId: 'other'}, {caseId: 'A-test', namespace: 'outside'}, {caseId: 'A-test', namespace: scenario.namespace, path: '/secret'}]) {
    await assert.rejects(controls.control('read-file', args))
  }
  await assert.rejects(controls.control('delete-all', {caseId: 'A-test'}))
  assert.equal(calls.length, 0)
})
