import assert from 'node:assert/strict'
import {createHash, randomUUID} from 'node:crypto'
import {createAmisRevocationControls} from './amis-apps-revocation.mjs'
import {createAmisUiOAuth} from './amis-apps-ui-oauth.mjs'

const hash = value => createHash('sha256').update(value).digest('hex')

export function createP3Controls({environment, admin, scenario, actor, caseId, peer}) {
  const observations = []
  const baselines = new Map()
  const revocation = createAmisRevocationControls({base: environment.base, admin: environment.current.admin})
  let oauth, revoked = false
  const target = args => {
    assert.equal(args.caseId, caseId)
    assert([scenario.namespace, scenario.namespace.slice(0, scenario.namespace.lastIndexOf('.'))].includes(args.namespace))
    assert([scenario.namespaceFile, scenario.otherNamespaceFile].includes(args.path))
  }
  async function readFile(namespace, path) {
    const url = '/api/v1/main/namespaces/' + namespace + '/files?' + new URLSearchParams({path})
    const session = revoked ? await environment.login(environment.current.admin) : admin
    const response = await session.request(url)
    assert.equal(response.status, 200)
    const text = await response.text()
    return {namespace, path, text, sha256: hash(text)}
  }
  async function control(action, args = {}) {
    assert.equal(args.caseId, caseId)
    let result
    if (action === 'read-file') {
      target(args); result = await readFile(args.namespace, args.path)
    } else if (action === 'external-save') {
      target(args); assert.equal(args.namespace, scenario.namespace)
      assert(typeof args.text === 'string' && Buffer.byteLength(args.text) <= 1_048_576)
      const body = new FormData()
      body.append('fileContent', new Blob([args.text], {type: 'application/json'}), 'schema.json')
      const response = await admin.request('/api/v1/main/namespaces/' + args.namespace + '/files?' + new URLSearchParams({path: args.path}), {method: 'POST', body})
      assert.equal(response.status, 200); await response.body?.cancel()
      result = await readFile(args.namespace, args.path); assert.equal(result.text, args.text)
    } else if (action === 'effects-before') {
      await environment.current.effects.waitForIdle(); await environment.current.effects.waitForStable()
      const observationId = randomUUID()
      baselines.set(observationId, environment.current.effects.snapshot())
      result = {observationId}
    } else if (action === 'effects-after') {
      const before = baselines.get(args.observationId)
      assert(before, 'Unknown effects observation')
      const samples = [], started = Date.now()
      for (;;) {
        const current = environment.current.effects.snapshot()
        samples.push({elapsedMs: Date.now() - started, hash: current.hash, sources: current.sources})
        assert.equal(current.hash, before.hash, 'Denied operation changed database, storage or queue')
        if (Date.now() - started >= 30000) break
        await new Promise(done => setTimeout(done, 250))
      }
      baselines.delete(args.observationId)
      result = {observationId: args.observationId, before: before.sources, after: samples.at(-1).sources,
        beforeHash: before.hash, samples, windowMs: samples.at(-1).elapsedMs}
    } else if (action === 'prepare-refresh') {
      assert.equal(environment.current.mode, 'B')
      const session = await environment.login(actor)
      oauth = await createAmisUiOAuth({base: environment.base, client: session,
        clientSecret: environment.privateInputs.clientSecret, namespace: scenario.namespace, flowId: scenario.flowId,
        expectedSubject: actor.username, groupId: 'main', expectedScopeKeys: actor.scopeKeys})
      result = oauth.evidence()
    } else if (action === 'revoke') {
      assert.equal(environment.current.mode, 'B'); assert(!revoked)
      if (!oauth) await control('prepare-refresh', {caseId})
      result = await revocation.revokeSubjectGrants({operationId: 'p3-revoke', subject: actor.username})
      revoked = true; result = {...result, revoked: true}
    } else if (action === 'refresh') {
      assert(oauth && revoked)
      result = await oauth.refresh({protocolOnly: true})
      assert.equal(result.status, 400); assert.equal(result.error, 'invalid_grant')
    } else if (action === 'peer-prepare' || action === 'peer-save') {
      assert(peer, 'Real peer browser implementation required')
      if (action === 'peer-prepare') target(args)
      result = await peer(action, args)
      assert.equal(result.browser, true)
    } else throw Error('Unknown root P3 control action: ' + action)
    observations.push({action, result})
    return result
  }
  return {control, observations, async finish() {
    assert.equal(baselines.size, 0, 'Unfinished denied-write observation')
    if (revoked) await revocation.restore({operationId: 'p3-revoke'})
    return revocation.publicEvidence()
  }}
}
