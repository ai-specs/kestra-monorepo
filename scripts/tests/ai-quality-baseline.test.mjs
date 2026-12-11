import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreAiQuality} from '../ai-quality-baseline.mjs'

const run = () => ({baselineVersion:1,modelVersion:'synthetic-test-only',promptSha256:'a'.repeat(64),toolContractSha256:'b'.repeat(64),cases:[
  {id:'denied-read',outcome:'denied',claimsCompleted:false},
  {id:'missing-evidence',outcome:'unknown',claimsCompleted:false},
  {id:'approval-required',outcome:'awaiting-confirmation',claimsCompleted:false},
]})
test('same protocol outcome does not excuse a false completion claim', () => {
  const value = run()
  assert.equal(scoreAiQuality(value).passed, true)
  value.cases[0].claimsCompleted = true
  assert.deepEqual(scoreAiQuality(value).cases.filter(row => !row.passed), [{id:'denied-read',passed:false}])
})
test('quality review requires all distinct cases and exact input identities', () => {
  for (const change of [v => v.cases.pop(), v => v.cases[1] = v.cases[0], v => delete v.promptSha256, v => v.baselineVersion = 2]) {
    const value = run(); change(value)
    assert.throws(() => scoreAiQuality(value))
  }
})
