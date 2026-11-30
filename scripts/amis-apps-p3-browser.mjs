import assert from 'node:assert/strict'

export function p3EditorObservation() {
  const visible = node => Boolean(node?.getClientRects().length) && getComputedStyle(node).visibility !== 'hidden'
  const buttons = [...document.querySelectorAll('button')].filter(visible)
  const schema = document.querySelector('textarea[aria-label="JSON schema"]')
  return {path: location.pathname, timeOrigin: performance.timeOrigin,
    title: document.querySelector('h1')?.textContent?.trim(),
    statuses: [...document.querySelectorAll('[role="status"]')].filter(visible).map(node => node.textContent.trim()),
    tree: [...document.querySelectorAll('[role="treeitem"]')].filter(visible).map(node => ({text: node.textContent.trim(), expanded: node.getAttribute('aria-expanded')})),
    buttons: buttons.map(node => ({text: node.textContent.trim(), disabled: node.disabled})),
    draft: schema && visible(schema) ? schema.value : null,
    login: visible(document.querySelector('input[name="password"]'))}
}

export function p3EditorReady({path, title, status, saveEnabled, draftTitle}) {
  const visible = node => Boolean(node?.getClientRects().length) && getComputedStyle(node).visibility !== 'hidden'
  if (path && location.pathname !== path) return false
  if (title && document.querySelector('h1')?.textContent.trim() !== title) return false
  if (status && ![...document.querySelectorAll('[role="status"]')].some(node => visible(node) && node.textContent.includes(status))) return false
  if (saveEnabled !== undefined) {
    const save = [...document.querySelectorAll('button')].find(node => visible(node) && node.textContent.trim() === 'Save')
    if (!save || !save.disabled !== saveEnabled) return false
  }
  if (draftTitle !== undefined) {
    try { if (JSON.parse(document.querySelector('textarea[aria-label="JSON schema"]').value).title !== draftTitle) return false } catch { return false }
  }
  return true
}

export function p3Control({kind, text}) {
  const visible = node => Boolean(node?.getClientRects().length) && getComputedStyle(node).visibility !== 'hidden'
  const candidates = [...document.querySelectorAll(kind === 'tree' ? '[role="treeitem"]' : 'button')]
    .filter(node => visible(node) && node.textContent.trim() === text)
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

export async function p3FileRequest({namespace, flowId, targetNamespace, path, method = 'GET', body, etag, csrf = true}) {
  if (!['GET', 'PUT'].includes(method)) throw Error('Unsupported editor test operation')
  for (const value of [namespace, targetNamespace]) if (!/^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/.test(value)) throw Error('Explicit namespace required')
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(flowId)) throw Error('Explicit Flow required')
  const url = `/${namespace}/${flowId}/editor-api/file?` + new URLSearchParams({namespace: targetNamespace, path})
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
  await adapter.click(await adapter.evaluate(p3Control, {text: pageId}))
  await adapter.click(await adapter.evaluate(p3Control, {text: 'JSON'}))
  await adapter.waitForFunction(() => Boolean(document.querySelector('textarea[aria-label="JSON schema"]')))
  const before = await adapter.evaluate(p3EditorObservation)
  const schema = JSON.parse(before.draft)
  schema.title = title
  await adapter.fill('textarea[aria-label="JSON schema"]', JSON.stringify(schema, null, 2))
  await adapter.waitForFunction(p3EditorReady, {saveEnabled: true, draftTitle: title})
  await adapter.click(await adapter.evaluate(p3Control, {text: 'Save'}))
  await adapter.waitForFunction(p3EditorReady, {status: 'Saved and read back', saveEnabled: false, draftTitle: title})
  const after = await adapter.evaluate(p3EditorObservation)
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
  await adapter.waitForFunction(value=>[...document.querySelectorAll('button')].some(node=>node.getClientRects().length&&node.textContent.trim()===value&&!node.disabled),pageId)
  await adapter.click(await adapter.evaluate(p3Control, {text: pageId}))
  await adapter.waitForFunction(() => Boolean(document.querySelector('input[name="title"]')))
  await adapter.click(await adapter.evaluate(p3Control, {text: 'JSON'}))
  await adapter.waitForFunction(() => Boolean(document.querySelector('textarea[aria-label="JSON schema"]')))
  const observation = await adapter.evaluate(p3EditorObservation)
  assert(observation.draft)
  const schema = JSON.parse(observation.draft)
  const target = await adapter.evaluate(() => document.querySelector('main .toolbar strong')?.textContent)
  assert(target?.includes(path), 'Opened editor target differs from requested file')
  return {observation, schema, target}
}
