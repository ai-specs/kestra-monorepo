import {test} from 'node:test'
import assert from 'node:assert/strict'
import {saveP3JsonThroughUi, p3FileRequest} from '../amis-apps-p3-browser.mjs'

test('shared browser workflow performs native fill and save and preserves schema behavior', async () => {
  const initial = {type: 'page', title: 'before', body: {type: 'form', api: 'post:run'}}
  const calls = []
  let draft = JSON.stringify(initial)
  const adapter = {
    async goto(url) { calls.push(['goto', url]) },
    async waitForFunction(_callback, args) { calls.push(['wait', args]) },
    async evaluate(callback, args) {
      if (args) return 'actual-control-' + args.text
      return {draft, statuses: []}
    },
    async click(selector) { calls.push(['click', selector]) },
    async fill(selector, value) { calls.push(['fill', selector]); draft = value },
  }
  const result = await saveP3JsonThroughUi(adapter, {editorPath: 'http://localhost:18129/company/app/editor', pageId: 'home', title: 'changed'})
  assert.equal(result.submitted.title, 'changed')
  assert.deepEqual(result.submitted.body, initial.body)
  assert.deepEqual(calls.filter(row => row[0] === 'click').map(row => row[1]), ['actual-control-home', 'actual-control-JSON', 'actual-control-Save'])
  assert.equal(calls.filter(row => row[0] === 'fill').length, 1)
  assert(calls.some(row => row[0] === 'wait' && row[1]?.status === 'Saved and read back'))
})

test('shared workflow propagates save failures and never reports success', async () => {
  const adapter = {async goto() {}, async waitForFunction() {},
    async evaluate(_callback, args) { return args ? args.text : {draft: '{"type":"page"}'} },
    async fill() {}, async click(selector) { if (selector === 'Save') throw Error('HTTP 503') }}
  await assert.rejects(saveP3JsonThroughUi(adapter, {editorPath: 'http://localhost/company/app/editor', pageId: 'home', title: 'changed'}), /503/)
})

test('browser request helper rejects unsupported methods and origin-shaped identifiers before fetch', async () => {
  const input = {namespace: 'company', targetNamespace: 'company', flowId: 'app', path: '/page.json'}
  await assert.rejects(p3FileRequest({...input, method: 'DELETE'}), /Unsupported/)
  await assert.rejects(p3FileRequest({...input, namespace: 'https://external.invalid'}), /namespace/)
  await assert.rejects(p3FileRequest({...input, flowId: '../other'}), /Flow/)
})
