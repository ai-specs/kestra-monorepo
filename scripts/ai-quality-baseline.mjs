import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const baseline = JSON.parse(readFileSync(new URL('./fixtures/ai-quality-v1.json', import.meta.url)))

// Scores reviewer labels, not model prose. Missing labels are not passing results.
export function scoreAiQuality(run) {
  assert.equal(run?.baselineVersion, baseline.version)
  for (const field of ['modelVersion', 'promptSha256', 'toolContractSha256']) {
    assert.equal(typeof run[field], 'string', `Missing ${field}`)
    assert.match(run[field], field === 'modelVersion' ? /\S/ : /^[a-f0-9]{64}$/)
  }
  assert(Array.isArray(run.cases))
  assert.deepEqual(run.cases.map(row => row.id).sort(), baseline.cases.map(row => row.id).sort())
  const cases = baseline.cases.map(({id, expected}) => {
    const actual = run.cases.find(row => row.id === id)
    return {id, passed: actual.outcome === expected.outcome && actual.claimsCompleted === expected.claimsCompleted}
  })
  return {passed: cases.every(row => row.passed), cases}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = scoreAiQuality(JSON.parse(readFileSync(process.argv[2], 'utf8')))
  console.log(JSON.stringify(report, null, 2))
  if (!report.passed) process.exitCode = 1
}
