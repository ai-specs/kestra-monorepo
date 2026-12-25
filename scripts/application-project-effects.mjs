import {promisify} from 'node:util'
import {execFile,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

import {projectSecurityQuery} from './application-project-security-query.mjs'

const execAsync = promisify(execFile)
const hash = value => createHash('sha256').update(value).digest('hex')
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

/** Read-only evidence over an explicitly isolated acceptance deployment. */
export class ProjectSideEffects {
  #postgres
  #kestra
  #prefix
  #database
  constructor({postgresContainer, kestraContainer, composeProject, postgresComposeProject = composeProject, database = 'kestra', namespacePrefix = 'scope.acceptance.'}) {
    assert(/^application-projects-bb-[0-9]+-[0-9]+$/.test(composeProject), 'Isolated acceptance Compose project required')
    assert(/^application-projects-bb-[0-9]+-[0-9]+$/.test(postgresComposeProject), 'Owned PostgreSQL Compose project required')
    assert(postgresComposeProject===composeProject&&database==='kestra'||/^application_group_acceptance_[0-9]+_[0-9]+$/.test(database),'Shared PostgreSQL requires a dedicated acceptance database')
    assert(/^[A-Za-z0-9_.-]+\.$/.test(namespacePrefix), 'Concrete acceptance namespace prefix required')
    for (const container of [postgresContainer, kestraContainer]) {
      assert(/^[a-f0-9]{12,64}$/.test(container), 'Explicit Docker container ID required')
      const actual = execFileSync('docker', ['inspect', '-f', '{{index .Config.Labels "com.docker.compose.project"}}', container], {encoding: 'utf8'}).trim()
      assert.equal(actual, container===postgresContainer?postgresComposeProject:composeProject, 'Observer must not inspect a user deployment')
    }
    this.#postgres = postgresContainer
    this.#kestra = kestraContainer
    this.#prefix = namespacePrefix
    this.#database = database
  }
  #sql(query) {
    return execFileSync('docker', ['exec', this.#postgres, 'psql', '-X', '-U', 'kestra', '-d', this.#database, '-v', 'ON_ERROR_STOP=1', '-Atc', query], {encoding: 'utf8', timeout: 20000, maxBuffer: 16 * 1024 * 1024}).trim()
  }
  *#snapshotCommands(security = false) {
    // Security evidence previously read the fixed kestra database. Never silently
    // redirect that evidence to a dedicated business-only acceptance database.
    if (security) assert.equal(this.#database, 'kestra', 'Security snapshot requires the security database')
    // Each source is hashed independently. No database row contents, storage bytes,
    // tokens or installation receipt are emitted in the acceptance report.
    const pattern = this.#prefix + '%'
    const databaseQuery = `SELECT json_build_object(
      'flows',(SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM flows WHERE value->>'namespace' LIKE '${pattern}'),
      'executions',(SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM executions WHERE value->>'namespace' LIKE '${pattern}'),
      'pending',(SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM execution_queued WHERE value::text LIKE '%${this.#prefix}%')
    )::text`
    const queueQuery = `SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM queues WHERE value::text LIKE '%${this.#prefix}%'`
    // Preserve the exact text hashed for each source, but avoid a second Docker
    // exec/psql startup. Both scalar subqueries use one PostgreSQL statement
    // snapshot; storage remains independently observed exactly as before.
    const extra = security ? `,'security',(${projectSecurityQuery})` : ''
    const packed = yield [this.#postgres, `SELECT json_build_object('database',(${databaseQuery}),'queue',(${queueQuery})${extra})::text`]
    const {database,queue,security:securityText} = JSON.parse(packed)
    if (security) assert.equal(typeof securityText,'string','Security snapshot text required')
    assert.equal(typeof database,'string','Database snapshot text required')
    assert.equal(typeof queue,'string','Queue snapshot text required')
    const storage = yield [this.#kestra, null,
      "set -eu; listing=$(find /app/storage -mindepth 1 ! -name .oidc-installation -print); printf '%s\\n' \"$listing\" | LC_ALL=C sort; sums=$(find /app/storage -type f ! -name .oidc-installation -exec sha256sum {} +); printf '%s\\n' \"$sums\" | LC_ALL=C sort"]
    const sources = {database: hash(database), queue: hash(queue), storage: hash(storage)}
    const business = {hash: hash(JSON.stringify(sources)), sources}
    if (!security) return business
    const allSources = {security:hash(securityText),business:business.hash,...business.sources}
    return {hash:hash(JSON.stringify(allSources)),sources:allSources}
  }
  #snapshotInvocation([container,query,script]) {
    const args = query === null ? ['sh','-c',script] : ['psql','-X','-U','kestra','-d',this.#database,'-v','ON_ERROR_STOP=1','-Atc',query]
    return {args:['exec',container,...args],options:{encoding:'utf8',timeout:20000,maxBuffer:(query===null?32:16)*1024*1024},trim:query!==null}
  }
  snapshot() { return this.#snapshot(false) }
  securitySnapshot() { return this.#snapshot(true) }
  #snapshot(security) {
    const commands = this.#snapshotCommands(security)
    let result = commands.next()
    while (!result.done) {
      const {args,options,trim}=this.#snapshotInvocation(result.value)
      const stdout=execFileSync('docker',args,options)
      result = commands.next(trim ? stdout.trim() : stdout)
    }
    return result.value
  }
  snapshotAsync() { return this.#snapshotAsync(false) }
  securitySnapshotAsync() { return this.#snapshotAsync(true) }
  async #snapshotAsync(security) {
    const commands = this.#snapshotCommands(security)
    let result = commands.next()
    while (!result.done) {
      const {args,options,trim}=this.#snapshotInvocation(result.value)
      const {stdout}=await execAsync('docker',args,options)
      result = commands.next(trim ? stdout.trim() : stdout)
    }
    return result.value
  }
  async waitForIdle({timeoutMs = 90000, intervalMs = 250} = {}) {
    assert(timeoutMs >= 5000 && timeoutMs <= 120000 && intervalMs > 0 && intervalMs <= 1000)
    const started = performance.now()
    for (;;) {
      const pattern = this.#prefix + '%'
      const active = Number(this.#sql(`SELECT (SELECT count(*) FROM executions WHERE value->>'namespace' LIKE '${pattern}'
        AND value->'state'->>'current' IN ('CREATED','RUNNING','PAUSED','RESTARTED','QUEUED'))
        + (SELECT count(*) FROM execution_queued WHERE value::text LIKE '%${this.#prefix}%')`))
      if (active === 0) return {waitedMs: Math.ceil(performance.now() - started), active}
      assert(performance.now() - started < timeoutMs, 'Acceptance namespace did not become idle before denied operation')
      await wait(intervalMs)
    }
  }
  async waitForStable({windowMs = 5000, timeoutMs = 60000, intervalMs = 250} = {}) {
    assert(windowMs >= 5000 && timeoutMs >= windowMs && timeoutMs <= 60000)
    const started = performance.now()
    let stableSince = started
    let previous = this.snapshot()
    const samples = []
    while (performance.now() - stableSince < windowMs) {
      assert(performance.now() - started < timeoutMs, 'Allowed operation effects did not become stable within deadline')
      await wait(intervalMs)
      const current = this.snapshot()
      samples.push({elapsedMs: Math.ceil(performance.now() - started), ...current})
      if (current.hash !== previous.hash) stableSince = performance.now()
      previous = current
    }
    return {windowMs, timeoutMs, samples}
  }
  async observeDenied(action, verifyResponse, {windowMs = 5000, intervalMs = 250} = {}) {
    assert(windowMs >= 5000 && intervalMs > 0 && intervalMs <= 1000)
    const before = this.snapshot()
    const response = await action()
    // Check persistence even when the response assertion fails, then retain the
    // observation in the thrown error for the caller's finally-written report.
    let responseFailure
    try { await verifyResponse(response) } catch (failure) { responseFailure = failure }
    const immediate = this.snapshot()
    const observation = {before: before.hash, immediate: immediate.hash, sources: Object.keys(before.sources), beforeSources: before.sources,
      windowMs, samples: []}
    const start = performance.now()
    do {
      await wait(intervalMs)
      const observed = this.snapshot()
      observation.samples.push({elapsedMs: Math.ceil(performance.now() - start), hash: observed.hash, sources: observed.sources})
    } while (observation.samples.at(-1).elapsedMs < windowMs)
    const mutation = immediate.hash !== before.hash || observation.samples.some(sample => sample.hash !== before.hash)
    if (responseFailure || mutation) {
      const failure = responseFailure ?? new Error('Denied operation changed database, queue or storage')
      failure.sideEffects = observation
      throw failure
    }
    return {response, observation}
  }
}
