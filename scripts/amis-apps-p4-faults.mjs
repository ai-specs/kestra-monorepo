import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {ProductionOAuthClient} from './production-oauth-client.mjs'
import {amisFaultVariants} from './amis-apps-fault-cases.mjs'

const counters = ['flowLookup', 'flowMeta', 'schemaStorage', 'storageCalls', 'namespaceResolve', 'flowAuthorization']
const listeners = ['flowRepositoryListener', 'flowMetaStoreListener', 'storageListener', 'namespaceFactoryListener', 'authorizationListener']
const sources = ['database', 'queue', 'storage']
const sha = /^[a-f0-9]{64}$/
function snapshot(raw) {
  assert(raw?.generation && raw.integrity === 'ok', 'Probe integrity/generation required')
  for (const key of listeners) assert.equal(raw.readiness?.[key], true, 'Probe readiness: ' + key)
  for (const key of counters) assert(Number.isSafeInteger(raw[key]) && raw[key] >= 0, 'Probe counter: ' + key)
  return structuredClone(raw)
}

function safeObservation(value) {
  const digest = value => sha.test(value) ? value : null
  const sourceHashes = value => Object.fromEntries(sources.map(key => [key, digest(value?.[key])]))
  return {windowMs: Number.isFinite(value?.windowMs) ? value.windowMs : null,
    before: digest(value?.before), immediate: digest(value?.immediate), sources: sources.filter(key => value?.sources?.includes(key)),
    beforeSources: sourceHashes(value?.beforeSources),
    samples: Array.isArray(value?.samples) ? value.samples.map(sample => ({elapsedMs: Number.isFinite(sample.elapsedMs) ? sample.elapsedMs : null, hash: digest(sample.hash), sources: sourceHashes(sample.sources)})) : []}
}
function observation(value) {
  assert(value?.windowMs >= 5000, 'Observation requires >=5000ms')
  assert.deepEqual([...value.sources].sort(), sources)
  assert(sha.test(value.before)); assert.equal(value.immediate, value.before)
  for (const key of sources) assert(sha.test(value.beforeSources?.[key]))
  assert(value.samples?.length && value.samples.at(-1).elapsedMs >= value.windowMs)
  let last = -1
  for (const sample of value.samples) {
    assert(sample.elapsedMs >= last); last = sample.elapsedMs
    assert.equal(sample.hash, value.before)
    for (const key of sources) assert.equal(sample.sources?.[key], value.beforeSources[key])
  }
  return safeObservation(value)
}
export function amisP4FaultVariants(mode) {
  return amisFaultVariants(mode).filter(row => ['missing-extension', 'disabled-extension', 'missing-authorization', 'duplicate-authorization', 'unavailable-authorization'].includes(row.name))
    .map(row => ({...row, status: row.name === 'missing-authorization' ? 401 : row.status === 404 ? mode === 'A' ? 404 : 403 : 503}))
}

/** Deployment fragment, never a deployment owner or browser/complete P4 gate.
 * Caller supplies five exact requests: editor-document GET, editor-asset GET,
 * tree GET, file GET, file-put PUT (including real CSRF, ETag and changed JSON).
 * paths and response expectations come from independently audited published inputs.
 * positive({client, phase}) must assert all five original-graph operations including
 * persisted file readback and return {passed:true}; it must not widen grants.
 * B additionally supplies noEntry {account, permissionControl}: control asserts real
 * native Flow/file permissions, returns {passed:true}, without granting AMIS entry.
 * persist receives safe partial reports; caller owns artifact storage and deployment.
 * Synthetic tests must pass synthetic:true; they are never production evidence.
 */
export async function runAmisP4Faults({mode, base, env, originalVariant, account, requests, expected,
  positive, noEntry, probe = env?.probe, clientFactory = () => new ProductionOAuthClient(base), persist, synthetic = false, faultNames, native}) {
  assert(['A', 'B'].includes(mode)); assert.equal(new URL(base).origin, base)
  assert.equal(env?.current?.mode, mode); assert.equal(typeof env.reconfigure, 'function')
  assert(originalVariant && typeof originalVariant === 'object' && !Array.isArray(originalVariant))
  assert(originalVariant.amisPresent !== false && originalVariant.amisEnabled !== false)
  assert(mode === 'A' ? originalVariant.rbacPresent !== true : originalVariant.rbacPresent !== false)
  assert(!originalVariant.testJvmProperties || Object.keys(originalVariant.testJvmProperties).length === 0)
  assert.equal(typeof positive, 'function'); assert.equal(typeof persist, 'function')
  assert.equal(typeof probe?.waitForReady, 'function', 'Live restart readiness barrier required')
  assert.deepEqual(requests?.map(row => [row.id, row.method]), [['editor-document','GET'], ['editor-asset','GET'], ['tree','GET'], ['file','GET'], ['file-put','PUT']])
  for (const row of requests) {
    const url = new URL(row.path, base)
    assert(row.path.startsWith('/') && !row.path.startsWith('//') && url.origin === base && !url.hash)
    assert(!Object.keys(row.options ?? {}).some(key => ['method','redirect','signal'].includes(key)))
    assert(!Object.keys(row.options?.headers ?? {}).some(key => /authorization|cookie/i.test(key)), 'Identity must come from production client')
  }
  assert(requests.at(-1).options?.body, 'Explicit changed PUT body required')
  const allVariants = amisP4FaultVariants(mode)
  const names = [...allVariants.map(row => row.name), ...(mode === 'B' ? ['no-entry'] : [])]
  if (faultNames) assert(Array.isArray(faultNames) && faultNames.length && new Set(faultNames).size === faultNames.length && faultNames.every(name => names.includes(name)))
  const variants = allVariants.filter(row => !faultNames || faultNames.includes(row.name))
  const includeNoEntry = mode === 'B' && (!faultNames || faultNames.includes('no-entry'))
  const validateAccount = value => {
    assert(value?.username && value.password)
    if (mode === 'B') assert(Array.isArray(value.expectedScopeKeys))
  }
  validateAccount(account)
  if (includeNoEntry) { validateAccount(noEntry?.account); assert.equal(typeof noEntry.permissionControl, 'function') }
  for (const name of [...variants.map(row => row.name), ...(includeNoEntry ? ['no-entry'] : [])]) {
    for (const request of requests) {
      const value = expected?.[name]?.[request.id]
      assert.equal(value?.status, name === 'no-entry' ? 403 : variants.find(row => row.name === name).status, 'Exact published fail-closed status required')
      assert(Object.hasOwn(value, 'contentType') && (value.contentType === null || typeof value.contentType === 'string'))
    }
  }
  const report = {stage: 'P4', scope: 'editor HTTP fault fragment only', synthetic, completed: false, cases: []}
  // Never serialize identities, request bodies, response bodies, headers or thrown private messages.
  const save = async () => { try { await persist(structuredClone(report)) } catch { report.completed = false; report.persistenceFailure = true; throw Error('P4 persistence failed') } }
  const identities = new WeakMap()
  const login = async value => {
    const client = await clientFactory()
    const logout = await client.request('/oidc/logout', {redirect: 'manual'})
    assert([200,302,303,307,308].includes(logout.status)); await logout.body?.cancel()
    const auth = await client.login(value.username, value.password)
    assert(auth?.authenticated === true && auth.credentialsSubmitted === true)
    let proof = {authenticated: true, credentialsSubmitted: true, subject: value.username}
    if (mode === 'B') {
      const identity = await client.verifiedUiIdentity({applicationGroupId: 'main', subject: value.username, audience: 'kestra-ui'})
      assert.deepEqual([...identity.applicationGroupScopes].sort(), [...value.expectedScopeKeys].sort())
      assert(Number.isSafeInteger(identity.authorizationVersion) && identity.authorizationVersion > 0)
      proof = {...proof, signatureVerified: true, applicationGroupScopes: identity.applicationGroupScopes, authorizationVersion: identity.authorizationVersion}
    }
    identities.set(client, proof)
    return client
  }
  const stable = async () => {
    assert.equal(env.current.mode, mode)
    assert.equal((await env.current.effects.waitForIdle()).active, 0)
    const value = await env.current.effects.waitForStable()
    assert(value.windowMs >= 5000 && value.samples?.at(-1)?.elapsedMs >= value.windowMs)
  }
  const allowed = async phase => {
    const client = await login(account)
    await stable()
    const result = await positive({client, phase, mode})
    assert.equal(result?.passed, true, 'Caller must verify original graph positive and readback')
    return {passed: true, identity: identities.get(client)}
  }
  try {
    report.baseline = await allowed('baseline'); await save()
    for (const fault of [...variants, ...(includeNoEntry ? [{name: 'no-entry'}] : [])]) {
      const row = {name: fault.name, status: 'running', checks: [], restoration: {status: 'pending'}}
      report.cases.push(row); await save()
      let failure
      try {
        const client = await login(fault.name === 'no-entry' ? noEntry.account : account)
        row.identity = identities.get(client)
        if (fault.name === 'no-entry') assert.equal((await noEntry.permissionControl({client, mode})).passed, true)
        const beforeRestart = snapshot(await probe.snapshot())
        if (fault.variant) {
          await env.reconfigure(structuredClone(fault.variant))
          const ready = snapshot(await probe.waitForReady({previousGeneration: beforeRestart.generation}))
          assert.notEqual(ready.generation, beforeRestart.generation)
          row.crossJvm = {sourceGeneration: beforeRestart.generation, faultGeneration: ready.generation, newIdentityRequestedDuringFault: false}
        }
        await stable()
        for (const request of requests) {
          const check = {id: request.id, method: request.method, path: request.path, expected: {status: expected[fault.name][request.id].status, contentType: expected[fault.name][request.id].contentType}}
          row.checks.push(check)
          check.before = snapshot(await probe.snapshot())
          let denied
          try { denied = await env.current.effects.observeDenied(() => client.request(request.path, {...request.options, method: request.method, redirect: 'manual', signal: AbortSignal.timeout(30000)}), async response => {
            check.status = response.status; check.contentType = response.headers.get('content-type')
            const bytes = Buffer.from(await response.arrayBuffer())
            check.responseSha256 = createHash('sha256').update(bytes).digest('hex')
            assert.equal(check.status, check.expected.status); assert.equal(check.contentType, check.expected.contentType)
          }, {windowMs: 5000, intervalMs: 250}) }
          catch (error) {
            check.observationFailed = true
            // Keep only the observer's documented scalar/hash evidence, never raw errors.
            if (error.sideEffects) check.sideEffects = safeObservation(error.sideEffects)
            check.after = snapshot(await probe.snapshot())
            check.lookupDelta = Object.fromEntries(counters.map(key => [key, check.after[key] - check.before[key]]))
            throw Error('Denied observation failed')
          }
          check.sideEffects = safeObservation(denied.observation)
          check.after = snapshot(await probe.snapshot()); assert.equal(check.after.generation, check.before.generation)
          check.lookupDelta = Object.fromEntries(counters.map(key => [key, check.after[key] - check.before[key]]))
          for (const key of counters) assert.equal(check.lookupDelta[key], 0, 'Protected lookup: ' + key)
          observation(check.sideEffects)
          check.passed = true; await save()
        }
        if (native) { row.native = await native({client, fault: fault.name}); assert.equal(row.native?.status, 'passed') }
        row.status = 'passed'
      } catch (error) { failure = true; row.status = 'failed'; row.failure = 'Fault assertion or observation failed'; if(error.evidence)row.native = error.evidence; if(error.p4Positive)row.failedPositive = error.p4Positive }
      finally {
        try {
          await env.reconfigure(structuredClone(originalVariant))
          row.restoration.control = await allowed('restore-' + fault.name)
          row.restoration.status = 'passed'
        } catch { failure = true; row.status = 'failed'; row.restoration.status = 'failed' }
        await save()
      }
      if (failure) throw Error('P4 fault failed')
    }
    report.completed = true; await save()
  } catch {
    report.completed = false
    try { await save() } catch { /* report still attached to the thrown error */ }
    const error = Error('P4 editor fault fragment failed; inspect safe report'); error.report = structuredClone(report); throw error
  }
  return structuredClone(report)
}
