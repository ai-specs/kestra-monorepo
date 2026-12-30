import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'

// Structural assertions for the sharded compose jobs, mirroring the AMIS
// five-job structural guard. The text baseline hash in
// amis-p0-workflow.test.mjs still pins byte-level drift, but these tests keep
// the semantic contract meaningful across routine workflow edits instead of
// forcing a fifth manual rehash.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const require=createRequire(join(root,'package.json'))
const {parse}=require('yaml')
const workflow=readFileSync(join(root,'.github/workflows/compose-acceptance.yml'),'utf8')
const plan=parse(workflow)

test('compose shards run complementary section sets with independent input verification',()=>{
  const sections={ 'compose-main':'rest,mcp,aggregates,ui', 'compose-security':'rest,security' }
  for(const [name,sectionSet] of Object.entries(sections)){
    const job=plan.jobs[name]
    assert(job,`${name} job exists`)
    assert.equal(job.needs,undefined,`${name} must not depend on other compose jobs`)
    const execute=job.steps.find(step=>step.name&&step.name.startsWith('Execute new-install'))
    assert(execute,`${name} must execute the acceptance driver`)
    assert(execute.run.includes(`--sections ${sectionSet}`),`${name} must pin its own section set`)
    assert(execute.env.ACCEPTANCE_REPORT_PERSISTENCE==='checkpoint-store',`${name} keeps journal-only persistence`)
    const verify=job.steps.find(step=>step.name==='Verify shard inputs and cleanup independently')
    assert(verify,`${name} must independently verify shard inputs`)
    assert(verify.run.includes('jar_hash = hashlib.sha256(jar.read_bytes()).hexdigest()'),`${name} recomputes the jar hash`)
    assert(verify.run.includes("assert report['inputs'] == inputs"),`${name} asserts report inputs against recomputed values`)
    const upload=job.steps.find(step=>step.uses==='actions/upload-artifact@v4')
    assert(upload.with.name.startsWith(name+'-report-'),`${name} uploads its shard report`)
    assert(!job.steps.some(step=>step.name==='Verify persisted final report and cleanup'),`${name} must not run the single-report final check`)
  }
})

test('the merge job depends on both shards and owns the final checker with a real upload gate',()=>{
  const job=plan.jobs['compose-merge']
  assert(job,'compose-merge job exists')
  assert.deepEqual([...job.needs].sort(),['compose-main','compose-security'])
  const download=job.steps.find(step=>step.name==='Download the sharded acceptance reports')
  assert.equal(download.uses,'actions/download-artifact@v4')
  assert.equal(download.with.pattern,'compose-*-report-${{ github.run_id }}-*')
  const merge=job.steps.find(step=>step.name==='Merge sharded reports and run the unchanged final checker')
  assert(merge.run.includes('merge-application-project-section-reports.mjs'))
  assert(merge.run.includes('cp -R "$entry"/.'),'merge unions diagnostic directory contents')
  const sanitize=job.steps.find(step=>step.name==='Sanitize merged acceptance report')
  assert.equal(sanitize.id,'sanitize','sanitize step must carry the id the upload gate references')
  const upload=job.steps.find(step=>step.name==='Upload merged acceptance report')
  assert.equal(upload.if,"always() && steps.sanitize.outcome == 'success'")
  assert(upload.with.name==='compose-acceptance-${{ github.run_id }}-${{ github.run_attempt }}')
  assert.equal(upload.with['if-no-files-found'],'error')
})

test('the merge script recomputes row counters instead of zeroing them',()=>{
  const script=readFileSync(join(root,'scripts/merge-application-project-section-reports.mjs'),'utf8')
  assert(script.includes('const countedRows=[...merged.matrix,...merged.checks,...merged.ui]'),'counters must cover matrix+checks+ui like the driver')
  assert(script.includes("merged.notRun=countedRows.filter(row=>row.status==='not_run').length"),'notRun must be recomputed from merged rows')
  assert(script.includes("merged.failures=countedRows.filter(row=>row.status==='failed').length+merged.stages.filter(row=>row.status==='failed').length"),'failures must include failed stages like the driver')
  assert(script.includes("merged.skipped=countedRows.filter(row=>row.status==='skipped').length"),'skipped must be recomputed from merged rows')
  assert(!/merged\.notRun=0/.test(script),'counters must not be hard-zeroed')
  assert(!/securityHostRecovery===undefined/.test(script),'no unreachable securityHostRecovery branch')
})

test('checkpoint store short regression now triggers automatically on relevant changes',()=>{
  const short=readFileSync(join(root,'.github/workflows/checkpoint-store-short.yml'),'utf8')
  const shortPlan=parse(short)
  const triggers=shortPlan.on||shortPlan[true]
  assert(triggers.push,'push trigger must exist')
  assert(triggers.push.paths.includes('scripts/acceptance-report-checkpoint-store.mjs'))
  assert(short.includes("${{ inputs.expected_sha || github.sha }}"),'dispatch input falls back to the pushed SHA')
})
