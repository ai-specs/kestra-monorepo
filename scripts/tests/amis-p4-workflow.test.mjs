import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('P4 follows prior production matrices with one runner and isolated evidence',()=>{
 const text=readFileSync('.github/workflows/compose-acceptance.yml','utf8'),job=text.slice(text.indexOf('  amis-p0:'))
 assert(job.includes('timeout-minutes: 125'))
 assert(job.indexOf('Execute P3 production integration')<job.indexOf('Execute P4 production hardening'))
 assert(job.includes('node scripts/run-amis-apps-p4.mjs "$GITHUB_WORKSPACE/.work/amis-p4-run-options.json"'))
 assert(job.includes('expected.invalidConfigStatus=500'))
 const upload=job.slice(job.indexOf('      - name: Upload P4'),job.indexOf('      - name: Stage only sanitized'))
 assert(upload.includes('include-hidden-files: true'));assert(upload.includes('if-no-files-found: error'));assert(upload.includes('path: .work/amis-p4-public/'))
 assert(!/docker run|docker compose|pg_isready/.test(job))
})
