import {test} from 'node:test'
import assert from 'node:assert/strict'
import {saveP3JsonThroughUi, p3FileRequest, readP3EditorThroughUi, replaceP3CodeThroughUi,assertP3NativeCodeContent} from '../amis-apps-p3-browser.mjs'

test('native code normalization preserves business fields and explicit user identities',()=>{
 const source={type:'page',data:{id:'u:business'},body:{type:'form',id:'user-form',api:'post:run',body:[]}}
 const native={...source,id:'u:generated',asideResizor:false,pullRefresh:{disabled:true},body:[{...source.body,feat:'Insert'}]}
 assertP3NativeCodeContent(JSON.stringify(native),JSON.stringify(source))
 for(const modify of [value=>value.body[0].api='post:other',value=>value.body[0].id='changed',value=>value.data.id='u:other',value=>value.body=[]]){
  const changed=structuredClone(native);modify(changed);assert.throws(()=>assertP3NativeCodeContent(JSON.stringify(changed),JSON.stringify(source)))
 }
 assert.throws(()=>assertP3NativeCodeContent('{"type":"page","data":{"id":"u:new"}}','{"type":"page","data":{}}'))
 assert.throws(()=>assertP3NativeCodeContent('{"type":"page","id":"u:changed"}','{"type":"page","id":"u:original"}'))
 assert.throws(()=>assertP3NativeCodeContent('{"type":"page","definitions":{"payload":{"type":"form","id":"u:new"}}}','{"type":"page","definitions":{"payload":{"type":"form"}}}'))
})

function nativeAdapter(initial, calls = [], format = value => value) {
  let draft = initial, clipboard = 'original clipboard'
  return {
    async goto(url) { calls.push(['goto', url]) },
    async waitForFunction(_callback, args) { calls.push(['wait', args]) },
    async evaluate(callback, args) {
      if (callback.name === 'p3Control') return 'actual-control-' + args.text
      if (callback.name === 'p3EditorObservation') return {draft: null, statuses: []}
      if (String(callback).includes("closest('.editor-tab-icon')")) return 'html > body:nth-child(2) > a:nth-child(1)'
      if (String(callback).includes('writeText')) { clipboard = args; return }
      return false
    },
    async click(selector) { calls.push(['click', selector]) },
    async focus(selector) { calls.push(['focus', selector]) },
    async setClipboardPermission(state) { calls.push(['permission', state]) },
    async readClipboard() { return clipboard },
    async press(selector, key) {
      calls.push(['press', selector, key])
      if (key === 'ControlOrMeta+C') clipboard = draft
      if (key === 'ControlOrMeta+V') draft = format(clipboard)
    },
  }
}

test('shared browser workflow performs native fill and save and preserves schema behavior', async () => {
  const initial = {type: 'page', title: 'before', body: {type: 'form', api: 'post:run'}}
  const calls = []
  const adapter = nativeAdapter(JSON.stringify(initial), calls)
  const result = await saveP3JsonThroughUi(adapter, {editorPath: 'http://localhost:18129/company/app/editor', pageId: 'home', title: 'changed'})
  assert.equal(result.submitted.title, 'changed')
  assert.deepEqual(result.submitted.body, initial.body)
  assert.deepEqual(calls.filter(row => row[0] === 'click').map(row => row[1]), ['actual-control-Reload', 'html > body:nth-child(2) > a:nth-child(1)', 'actual-control-Save'])
  assert.equal(calls.filter(row => row[0] === 'press' && row[2] === 'ControlOrMeta+V').length, 1)
  assert.equal(await adapter.readClipboard(), 'original clipboard')
  assert(calls.some(row => row[0] === 'wait' && row[1]?.status === 'Saved and read back'))
})

test('shared workflow propagates save failures and never reports success', async () => {
  const adapter = nativeAdapter('{"type":"page"}')
  adapter.click = async selector => { if (selector === 'actual-control-Save') throw Error('HTTP 503') }
  await assert.rejects(saveP3JsonThroughUi(adapter, {editorPath: 'http://localhost/company/app/editor', pageId: 'home', title: 'changed'}), /503/)
})

test('native code read copies a complete long draft and restores the prior clipboard', async () => {
  const draft = JSON.stringify({type: 'page', body: '长文本'.repeat(20000), title: 'last field'})
  const adapter = nativeAdapter(draft)
  assert.equal((await readP3EditorThroughUi(adapter)).draft, draft)
  assert.equal(await adapter.readClipboard(), 'original clipboard')
  await replaceP3CodeThroughUi(adapter, draft.replace('last field', 'changed field'))
  assert.equal(JSON.parse((await readP3EditorThroughUi(adapter)).draft).title, 'changed field')
  assert.equal(await adapter.readClipboard(), 'original clipboard')
})

test('native code copy failure restores the clipboard and propagates failure', async () => {
  const adapter = nativeAdapter('{"type":"page"}')
  const press = adapter.press
  adapter.press = async (selector, key) => {
    if (key === 'ControlOrMeta+C') throw Error('Copy failed')
    return press(selector, key)
  }
  await assert.rejects(readP3EditorThroughUi(adapter), /Copy failed/)
  assert.equal(await adapter.readClipboard(), 'original clipboard')
})

test('native code paste failure restores the clipboard and propagates failure', async () => {
  const adapter = nativeAdapter('{"type":"page"}')
  const press = adapter.press
  adapter.press = async (selector, key) => {
    if (key === 'ControlOrMeta+V') throw Error('Paste failed')
    return press(selector, key)
  }
  await assert.rejects(replaceP3CodeThroughUi(adapter, '{"type":"page","title":"changed"}'), /Paste failed/)
  assert.equal(await adapter.readClipboard(), 'original clipboard')
})

test('browser request helper rejects unsupported methods and origin-shaped identifiers before fetch', async () => {
  const input = {namespace: 'company', targetNamespace: 'company', flowId: 'app', path: '/page.json'}
  await assert.rejects(p3FileRequest({...input, method: 'DELETE'}), /Unsupported/)
  await assert.rejects(p3FileRequest({...input, namespace: 'https://external.invalid'}), /namespace/)
  await assert.rejects(p3FileRequest({...input, flowId: '../other'}), /Flow/)
  for (const delta of [{kind:'related-file',method:'PUT',sourcePath:'/home.json'}, {kind:'related-file'}, {kind:'related-file',sourcePath:'/../home.json'}, {kind:'file',sourcePath:'/home.json'}, {kind:'tree',method:'PUT'}, {kind:'../file'}]) {
    await assert.rejects(p3FileRequest({...input,...delta}))
  }
})

test('related GET uses exact sourcePath and production session without write headers', async context => {
  let observed
  context.mock.method(globalThis,'fetch',async (url,options) => {
    observed={url,options}
    return new Response(JSON.stringify({readonly:true,canWrite:false}),{status:200,headers:{'Content-Type':'application/json'}})
  })
  const result=await p3FileRequest({namespace:'company.team',flowId:'app',targetNamespace:'company',path:'/parent.json',kind:'related-file',sourcePath:'/pages/home.json'})
  assert.equal(observed.url,'/company.team/app/editor-api/related-file?sourcePath=%2Fpages%2Fhome.json&namespace=company&path=%2Fparent.json')
  assert.equal(observed.options.credentials,'same-origin');assert.equal(observed.options.redirect,'error')
  assert.equal(observed.options.method,'GET');assert.deepEqual(observed.options.headers,{})
  assert.equal(result.path,observed.url);assert.equal(result.body.canWrite,false)
})

test('native code submission records actual formatted bytes while rejecting changed content', async () => {
  const adapter=nativeAdapter('{"type":"page"}',[],value=>JSON.stringify(JSON.parse(value)))
  assert.equal(await replaceP3CodeThroughUi(adapter,'{\n  "type": "page"\n}'),'{"type":"page"}')
  const changed=nativeAdapter('{"type":"page"}',[],()=>'{"type":"page","title":"changed"}')
  await assert.rejects(replaceP3CodeThroughUi(changed,'{"type":"page"}'),/requested schema/)
})
