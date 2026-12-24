import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {runAmisP3} from './run-amis-apps-p3.mjs'

const profile = process.argv[2]
const cases = new Map([
  ['refresh', ['A-production-login-direct-editor-and-refresh']],
  ['conflict', ['B-two-sessions-conflict-preserves-losing-draft']],
  ['cancel', ['A-invalid-schema-save-has-no-delayed-effects', 'B-runtime-only-account-cannot-use-editor', 'B-target-substitution-and-csrf-denied-without-effects']],
])
assert(profile === 'full' || cases.has(profile), 'Unknown short profile')
const prepared = JSON.parse(readFileSync(process.argv[3] ?? '.work/amis-p0-inputs/runner-options.json'))
const lock = JSON.parse(readFileSync('deployment/amis-apps-release.json'))
assert.equal(prepared.prepared, true)
for (const key of Object.keys(lock)) assert.deepEqual(prepared.selected[key], lock[key], key)
const rootCommit = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim()
const report = await runAmisP3({
  directory:resolve('.work/p3-short-run'), port:18149, caseIds:cases.get(profile),
  selected:{...prepared.selected,rootCommit}, probeJar:prepared.probeJar,
  browser:{driver:'playwright',playwrightModule:resolve('.work/amis-ci-browser/node_modules/playwright/index.mjs')},
}, {diagnosticSubset:profile !== 'full'})
console.log(JSON.stringify({rootCommit,profile,scope:profile === 'full' ? 'standalone-p3' : 'diagnostic-only',summary:report.summary,resources:report.resources}))
