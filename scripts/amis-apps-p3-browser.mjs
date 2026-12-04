import assert from 'node:assert/strict'

export function p3EditorObservation() {
  const visible = node => Boolean(node?.getClientRects().length) && getComputedStyle(node).visibility !== 'hidden'
  const buttons = [...document.querySelectorAll('button')].filter(visible)
  return {path: location.pathname, timeOrigin: performance.timeOrigin,
    title: document.querySelector('main')?.getAttribute('aria-label'),
    statuses: [...document.querySelectorAll('[role="status"]')].filter(visible).map(node => node.textContent.trim()),
    tree: [...document.querySelectorAll('[role="treeitem"]')].filter(visible).map(node => ({text: node.getAttribute('aria-label')??node.textContent.trim(), expanded: node.getAttribute('aria-expanded')})),
    buttons: buttons.map(node => ({text: node.getAttribute('aria-label')??node.textContent.trim(), disabled: node.disabled})),
    draft: null,
    login: visible(document.querySelector('input[name="password"]'))}
}

export function p3EditorReady({path, title, status, saveEnabled, draftTitle}) {
  const visible = node => Boolean(node?.getClientRects().length) && getComputedStyle(node).visibility !== 'hidden'
  if (path && location.pathname !== path) return false
  if (title && document.querySelector('main')?.getAttribute('aria-label') !== title) return false
  if (status && ![...document.querySelectorAll('[role="status"]')].some(node => visible(node) && node.textContent.includes(status))) return false
  if (saveEnabled !== undefined) {
    const save = [...document.querySelectorAll('button')].find(node => visible(node) && (node.getAttribute('aria-label')??node.textContent.trim()) === 'Save')
    if (!save || !save.disabled !== saveEnabled) return false
  }
  if (draftTitle !== undefined) throw Error('Draft title must be checked through the native code UI')
  return true
}

export function p3Control({kind, text}) {
  const visible = node => Boolean(node?.getClientRects().length) && getComputedStyle(node).visibility !== 'hidden'
  const candidates = [...document.querySelectorAll(kind === 'tree' ? '[role="treeitem"]' : 'button')]
    .filter(node => visible(node) && (kind==='tree'?(node.getAttribute('aria-label')??node.textContent.trim()):(node.getAttribute('aria-label')??node.textContent.trim())) === text)
  if (candidates.length !== 1) throw Error('Expected one actual editor control: ' + text)
  if (candidates[0].disabled) throw Error('Editor control is disabled: ' + text)
  const parts = []
  let node = candidates[0]
  while (node && node !== document.documentElement) {
    const index = [...node.parentElement.children].filter(child => child.tagName === node.tagName).indexOf(node) + 1
    parts.unshift(node.tagName.toLowerCase() + ':nth-of-type(' + index + ')')
    node = node.parentElement
  }
  return 'html > ' + parts.join(' > ')
}

export async function p3FileRequest({namespace, flowId, targetNamespace, path, method = 'GET', body, etag, csrf = true, kind = 'file', sourcePath}) {
  if (!['GET', 'PUT'].includes(method)) throw Error('Unsupported editor test operation')
  if (!['file', 'tree', 'related-file'].includes(kind) || kind !== 'file' && method !== 'GET') throw Error('Unsupported editor endpoint operation')
  if (kind === 'related-file' && !/^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.json$/.test(sourcePath ?? '')) throw Error('Canonical sourcePath required')
  if (kind !== 'related-file' && sourcePath !== undefined) throw Error('sourcePath requires related-file')
  for (const value of [namespace, targetNamespace]) if (!/^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/.test(value)) throw Error('Explicit namespace required')
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(flowId)) throw Error('Explicit Flow required')
  const url = `/${namespace}/${flowId}/editor-api/${kind}?` + new URLSearchParams({...(kind === 'related-file' ? {sourcePath} : {}), namespace: targetNamespace, path})
  const headers = {}
  if (method === 'PUT') {
    headers['Content-Type'] = 'application/json'
    if (etag !== undefined) headers['If-Match'] = etag
    if (csrf) {
      const token = document.querySelector('meta[name="csrf-token"]')?.content
      if (!token) throw Error('Production CSRF missing')
      headers['X-CSRF-TOKEN'] = token
    }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(url, {method, headers, credentials: 'same-origin', redirect: 'error',
      signal: controller.signal, ...(body === undefined ? {} : {body})})
    const text = await response.text()
    let json
    try { json = JSON.parse(text) } catch {}
    return {method, path: url, status: response.status, contentType: response.headers.get('content-type'),
      etag: response.headers.get('etag'), text, ...(json ? {body: json} : {})}
  } finally { clearTimeout(timer) }
}

/** Both browser adapters perform real clicks/fills; this module owns no browser. */
export async function saveP3JsonThroughUi(adapter, {editorPath, pageId, title}) {
  assert(typeof title === 'string' && title)
  await adapter.goto(editorPath)
  await adapter.waitForFunction(p3EditorReady, {path: new URL(editorPath).pathname, title: 'AMIS Editor'})
  await adapter.waitForFunction(()=>[...document.querySelectorAll('.toolbar button')].some(node=>node.getAttribute('aria-label')==='Reload'&&!node.disabled))
  await adapter.click(await adapter.evaluate(p3Control, {text: 'Reload'}))
  await openP3CodeThroughUi(adapter)
  const before = await readP3EditorThroughUi(adapter)
  const schema = JSON.parse(before.draft)
  schema.title = title
  await replaceP3CodeThroughUi(adapter, JSON.stringify(schema, null, 2))
  await adapter.waitForFunction(p3EditorReady, {saveEnabled: true})
  await adapter.click(await adapter.evaluate(p3Control, {text: 'Save'}))
  await adapter.waitForFunction(p3EditorReady, {status: 'Saved and read back', saveEnabled: false})
  const after = await readP3EditorThroughUi(adapter)
  assert.equal(JSON.parse(after.draft).title, title)
  return {before, after, submitted: schema}
}

export async function loginP3Editor(adapter, {base, namespace, flowId, account, onAuthenticated}) {
  const editorPath = `/${namespace}/${flowId}/editor`
  await adapter.goto(base + '/oidc/logout')
  await adapter.goto(base + editorPath)
  await adapter.waitForFunction(() => Boolean(document.querySelector('input[name="username"]')))
  await adapter.fill('input[name="username"]', account.username)
  await adapter.fill('input[name="password"]', account.password)
  await adapter.click('button[type="submit"]')
  await adapter.waitForFunction(p3EditorReady, {path: editorPath, title: 'AMIS Editor'})
  const identity = await onAuthenticated(account.username)
  assert.equal(identity.subject, account.username)
  assert.equal(identity.issuer, base); assert.equal(identity.signatureVerified, true)
  return {identity, document: await adapter.evaluate(p3EditorObservation)}
}

export async function openP3FileThroughUi(adapter, {pageId, path}) {
  await adapter.waitForFunction(value=>Boolean(document.querySelector('input[name="title"]'))&&[...document.querySelectorAll('button')].some(node=>node.getClientRects().length&&(node.getAttribute('aria-label')??node.textContent.trim())===value&&!node.disabled),'Reload')
  await adapter.click(await adapter.evaluate(p3Control, {text: 'Reload'}))
  await adapter.waitForFunction(target=>Boolean(document.querySelector('main .toolbar strong')?.textContent.includes(target)
    &&document.querySelector('input[name="title"]')&&[...document.querySelectorAll('button')].some(node=>node.getAttribute('aria-label')==='Reload'&&!node.disabled)),path)
  await openP3CodeThroughUi(adapter)
  const observation = await readP3EditorThroughUi(adapter)
  assert(observation.draft)
  const schema = JSON.parse(observation.draft)
  const target = await adapter.evaluate(() => document.querySelector('main .toolbar strong')?.textContent)
  assert(target?.includes(path), 'Opened editor target differs from requested file')
  return {observation, schema, target}
}

export const p3CodeInput = '.ae-CodePanel textarea.inputarea'

export function assertP3NativeCodeContent(actualText,requestedText){
 const requested=JSON.parse(requestedText)
 function comparable(value,expected,businessData=false){
  if(Array.isArray(value))return value.map((child,index)=>comparable(child,expected?.[index],businessData))
  if(!value||typeof value!=='object')return value
  if(!businessData&&value.type==='page'&&value.body&&typeof value.body==='object'&&!Array.isArray(value.body))value={...value,body:[value.body]}
  if(!businessData&&expected?.type==='page'&&expected.body&&typeof expected.body==='object'&&!Array.isArray(expected.body))expected={...expected,body:[expected.body]}
  const result={}
  for(const key of Object.keys(value).sort()){
   const child=value[key]
   if(!businessData&&typeof value.type==='string'){
    if(key==='id'&&typeof child==='string'&&child.startsWith('u:')&&expected?.id===undefined)continue
    if(value.type==='form'&&key==='feat'&&child==='Insert'&&expected?.feat===undefined)continue
    if(value.type==='page'&&key==='asideResizor'&&child===false&&expected?.asideResizor===undefined)continue
    if(value.type==='page'&&key==='pullRefresh'&&child?.disabled===true&&Object.keys(child).length===1&&expected?.pullRefresh===undefined)continue
   }
   result[key]=comparable(child,expected?.[key],businessData||['data','definitions','api','initApi','schemaApi','submitApi','requestAdaptor','adaptor'].includes(key))
  }
  return result
 }
 assert.deepEqual(comparable(JSON.parse(actualText),requested),comparable(requested,requested),'Native Code changed requested schema business content')
}

export async function openP3CodeThroughUi(adapter) {
  if (!await adapter.evaluate(() => Boolean(document.querySelector('.ae-CodePanel textarea.inputarea')?.getClientRects().length))) {
    const selector=await adapter.evaluate(()=>{
      const node=document.querySelector('svg.icon-editor-code')?.closest('.editor-tab-icon')
      if(!node)throw Error('Native code tab unavailable')
      const parts=[]
      for(let current=node;current?.parentElement;current=current.parentElement){const siblings=[...current.parentElement.children];parts.unshift(current.tagName.toLowerCase()+':nth-child('+(siblings.indexOf(current)+1)+')')}
      return 'html > '+parts.join(' > ')
    })
    await adapter.click(selector)
  }
  await adapter.waitForFunction(() => Boolean(document.querySelector('.ae-CodePanel textarea.inputarea')?.getClientRects().length))
}

export async function readP3EditorThroughUi(adapter) {
  await adapter.setClipboardPermission('granted')
  const previous = await adapter.readClipboard()
  try {
    const marker = 'p3-copy-' + Date.now() + '-' + Math.random()
    await adapter.evaluate(value => navigator.clipboard.writeText(value), marker)
    await adapter.focus(p3CodeInput)
    await adapter.press(p3CodeInput, 'ControlOrMeta+A')
    await adapter.press(p3CodeInput, 'ControlOrMeta+C')
    await adapter.waitForFunction(async value => await navigator.clipboard.readText() !== value, marker)
    const draft = await adapter.readClipboard()
    assert(draft, 'Native code selection must contain the complete draft')
    return {...await adapter.evaluate(p3EditorObservation), draft}
  } finally {
    await adapter.evaluate(value => navigator.clipboard.writeText(value), previous)
  }
}

export async function replaceP3CodeThroughUi(adapter, text) {
  await adapter.setClipboardPermission('granted')
  const previous = await adapter.readClipboard()
  try {
    await adapter.focus(p3CodeInput)
    await adapter.press(p3CodeInput, 'ControlOrMeta+A')
    await adapter.evaluate(value => navigator.clipboard.writeText(value), text)
    await adapter.press(p3CodeInput, 'ControlOrMeta+V')
    await adapter.press(p3CodeInput, 'Tab')
  } finally {
    await adapter.evaluate(value => navigator.clipboard.writeText(value), previous)
  }
  await adapter.waitForFunction(()=>[...document.querySelectorAll('button')].some(node=>node.getAttribute('aria-label')==='Reload'&&!node.disabled))
  const actual = (await readP3EditorThroughUi(adapter)).draft
  assertP3NativeCodeContent(actual,text)
  return actual
}
