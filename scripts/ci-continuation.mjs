import {execFileSync, spawnSync} from 'node:child_process'
import {appendFileSync, mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {resolve, dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'

const repository = 'ai-specs/kestra-monorepo'
const profiles = new Map([
  ['compose', ['compose-acceptance.yml', ['compose', 'upgrade', 'amis-p0']]],
  ['continuation', ['ci-continuation.yml', ['continuation']]],
])
const root = fileURLToPath(new URL('../', import.meta.url))
const ledger = resolve(root, '.work/pre-delivery-ledger.jsonl')
const kind = 'root-ci/v1'

function validate({scope, commit, runId}) {
  if (!profiles.has(scope) || !/^[0-9a-f]{40}$/.test(commit) || !Number.isSafeInteger(runId) || runId <= 0)
    throw Error('Expected scope, full commit SHA and numeric run ID')
}

export function decide(target, run, jobs) {
  validate(target)
  const [workflow, required] = profiles.get(target.scope)
  if (run.id !== target.runId || run.repository?.full_name !== repository ||
      run.head_repository?.full_name !== repository || run.head_sha !== target.commit ||
      run.path !== `.github/workflows/${workflow}` || !Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1 ||
      !['push', 'workflow_dispatch'].includes(run.event) ||
      (target.scope === 'compose' && run.head_branch !== 'main')) return 'unverified'
  if (run.status !== 'completed') return 'pending'
  if (run.conclusion !== 'success') return run.conclusion === 'cancelled' ? 'cancelled' : 'failed'
  if (!Array.isArray(jobs) || jobs.length !== required.length || !required.every(name => jobs.some(j =>
    j.name === name && j.run_id === run.id && j.head_sha === target.commit &&
    j.run_attempt === run.run_attempt && j.status === 'completed' && j.conclusion === 'success')))
    return 'unverified'
  return target.scope === 'compose' ? 'compose-passed' : 'checks-passed'
}

function api(path) {
  return JSON.parse(execFileSync('gh', ['api', `repos/${repository}/actions/runs/${path}`],
    {encoding:'utf8', timeout:30000, maxBuffer:8*1024*1024, stdio:['ignore','pipe','pipe']}))
}

export function query(target, get = api) {
  validate(target)
  const run = get(String(target.runId))
  if (run.conclusion !== 'success') return decide(target, run)
  const response = get(`${target.runId}/attempts/${run.run_attempt}/jobs?per_page=100`)
  if (response.total_count !== response.jobs.length) return 'unverified'
  const latest = get(String(target.runId))
  if (latest.run_attempt !== run.run_attempt) return 'unverified'
  return decide(target, latest, response.jobs)
}

const key = t => `${t.scope}:${t.commit}:${t.runId}`
export function pending(text) {
  const last = new Map()
  for (const line of text.split('\n').filter(Boolean)) {
    const entry = JSON.parse(line)
    if (entry.kind !== kind) continue // Original human-reviewed pre-deliveries stay separate.
    validate(entry)
    last.set(key(entry), entry)
  }
  return [...last.values()].filter(t => t.status !== (t.scope === 'compose' ? 'compose-passed' : 'checks-passed'))
}

function record({scope,commit,runId},status) {
  validate({scope,commit,runId})
  mkdirSync(resolve(root,'.work'), {recursive:true})
  appendFileSync(ledger, JSON.stringify({kind,repository,scope,commit,runId,status,time:new Date().toISOString()})+'\n', {mode:0o600})
}

function refresh(target) {
  let status
  try { status = query(target) } catch { status = 'unverified' }
  if (target.status !== status) record(target, status)
  console.log(key(target), status)
  return status
}

function local() {
  const dir = mkdtempSync(resolve(tmpdir(),'kestra-act-'))
  const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
  const commit = git('rev-parse','HEAD')
  const workflow = '.github/workflows/ci-continuation.yml'
  const files = [workflow, 'scripts/ci-continuation.mjs','scripts/tests/ci-continuation.test.mjs',
                 'scripts/ui-mutation-observation.mjs','scripts/tests/ui-mutation-observation.test.mjs']
  try {
    if (git('status','--porcelain','--',...files)) throw Error('Commit the checked files first')
    // Never expose the user's checkout, .env, private work files or Docker socket to the job.
    for (const file of files) {
      const path = resolve(dir,file)
      mkdirSync(dirname(path), {recursive:true})
      writeFileSync(path,execFileSync('git',['show',`${commit}:${file}`],{cwd:root}))
    }
    // act queries Git for event metadata; do not copy the source repository's .git.
    const env = {HOME:dir, PATH:process.env.PATH, GIT_CONFIG_NOSYSTEM:'1'}
    for (const args of [['init','-q','-b','snapshot'],['add','--',...files],
      ['-c','user.name=local','-c','user.email=local@localhost','commit','-qm',commit]]) {
      execFileSync('git',args,{cwd:dir,env})
    }
    const socket = execFileSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}).trim()
    if (!socket.startsWith('unix://')) throw Error('Local Docker context required')
    const log = spawnSync(process.env.ACT_BIN || 'act', ['push','-W',workflow,'-j','continuation',
      '-P','ubuntu-24.04=node:24-bookworm-slim','--pull=false','--network','none','--no-cache-server',
      '--container-daemon-socket=-','--secret-file','/dev/null','--env-file','/dev/null','--var-file','/dev/null','--rm'],
      {cwd:dir, env:{HOME:dir,PATH:process.env.PATH,DOCKER_HOST:socket},timeout:180000,
       encoding:'utf8',stdio:['ignore','pipe','pipe']})
    if (log.status !== 0) throw Error('act failed: ' + (log.error?.message ?? log.stderr?.slice(-800)))
    const output = log.stdout + log.stderr
    if (!output.includes('continuation-regressions-passed')) throw Error('Missing local test completion')
    console.log(output.split('\n').filter(l => /pass \d+|fail \d+|Job succeeded/.test(l)).join('\n'))
    if (git('rev-parse','HEAD') !== commit) throw Error('HEAD changed during check')
    console.log('Local continuation checks only:',commit)
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

function main([command, ...args]) {
  if (command === 'local' && !args.length) { local(); return 0 }
  if (command === 'resume' && args.length === 0) {
    const open = pending(readFileSync(ledger, 'utf8'))
    const results = open.map(refresh)
    if (!open.length) console.log('No open root-ci entries; not evidence of acceptance')
    return results.every(x => x.endsWith('-passed')) ? 0 : 1
  }
  if (command === 'track' && args.length === 3) {
    const target = {scope:args[0],commit:args[1],runId:Number(args[2]),status:'pending'}
    record(target, 'pending') // Persist before the network call, including timeouts.
    return refresh(target).endsWith('-passed') ? 0 : 1
  }
  if (command === 'require-compose' && args.length === 1) {
    const git = (...a) => execFileSync('git',a,{cwd:root,encoding:'utf8'}).trim()
    const commit = git('rev-parse','HEAD')
    const clean = () => !git('status','--porcelain','--ignore-submodules=none') && git('rev-parse','HEAD') === commit
    if (!clean()) throw Error('Expected a clean checkout')
    const target = {scope:'compose',commit,runId:Number(args[0])}
    const result = query(target)
    console.log(key(target),result)
    return result === 'compose-passed' && clean() ? 0 : 1
  }
  throw Error('Use local, track <continuation|compose> <sha> <run-id>, resume or require-compose <run-id>')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)) }
  catch (e) { console.error('Unverified:',e.message); process.exitCode=2 }
}
