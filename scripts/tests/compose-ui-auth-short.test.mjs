import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {main} from '../blackbox-application-projects.mjs'
import {parse} from 'yaml'
import {verifyComposeUiAuthImages} from '../prepare-compose-ui-auth-image.mjs'
for(const [name,args,runtime]of [
 ['formal mode',['--run'],{uiAuthDiagnostic:true}],
 ['static mode',['--static','--allow-dirty-root'],{uiAuthDiagnostic:true}],
 ['resource retention',['--run','--allow-dirty-root'],{uiAuthDiagnostic:true,retainOnFailure:true}],
 ['mixed profiles',['--run','--allow-dirty-root'],{uiAuthDiagnostic:true,legacyAuditDiagnostic:true}],
])test('production UI diagnostic rejects '+name+' before deployment',async()=>{
 await assert.rejects(main(args,runtime),/UI auth diagnostic requires/)
})
test('production UI short is bounded main-only, and retains original full workflow',()=>{
 const short=parse(readFileSync('.github/workflows/compose-ui-auth-short.yml','utf8'))
 const job=short.jobs['ui-auth-short']
 assert.equal(job.if,"github.ref == 'refs/heads/main'");assert.equal(job['timeout-minutes'],15)
 assert.equal(short.permissions.packages,'read')
 assert(job.steps.some(x=>x.run?.includes('run-compose-ui-auth-short.mjs')))
 assert(job.steps.some(x=>x.if==='always()'&&x.run?.includes('stage-compose-ui-auth-short.mjs')))
 const full=readFileSync('.github/workflows/compose-acceptance.yml','utf8')
 assert(!full.includes('run-compose-ui-auth-short'))
 const runner=readFileSync('scripts/run-compose-ui-auth-short.mjs','utf8')
 assert(runner.includes('report.nonFinal,true'));assert(runner.includes('report.completed,false'))
 assert(runner.includes('result.exitCode,2'));assert(runner.includes('report.resources.cleanupInventory'))
})

const image='ghcr.io/ai-specs/kestra-overlay@sha256:'+'a'.repeat(64)
test('cold image preparation requires all three public pins to agree',()=>{
 assert.equal(verifyComposeUiAuthImages({selected:image,deployment:image,plugin:image}),image)
 for(const key of ['selected','deployment','plugin'])assert.throws(()=>verifyComposeUiAuthImages({...{selected:image,deployment:image,plugin:image},[key]:'wrong'}))
 const job=parse(readFileSync('.github/workflows/compose-ui-auth-short.yml','utf8')).jobs['ui-auth-short']
 const prepare=job.steps.findIndex(x=>x.run?.includes('prepare-compose-ui-auth-image.mjs'))
 const consume=job.steps.findIndex(x=>x.run?.includes('select-application-project-release.py'))
 assert(prepare>=0&&prepare<consume)
 const local=readFileSync('scripts/local-ci/compose-ui-auth-short.mjs','utf8')
 assert(local.includes("rmSync(join(src,'.work/ci/image')"))
 assert(local.includes('prepare-compose-ui-auth-image.mjs'))
})

test('production runner consumes only outputs actually produced by the formal release selector',()=>{
 const runner=readFileSync('scripts/run-compose-ui-auth-short.mjs','utf8')
 assert(!runner.includes('release-selection.json'))
 for(const field of ['release-evidence.json','pluginHostExecutableSha256','evidence.jarSha256',"join(inputs,'image')"])assert(runner.includes(field))
 const local=readFileSync('scripts/local-ci/compose-ui-auth-short.mjs','utf8')
 assert(local.includes("rmSync(join(src,'.work/ci/release-selection.json')"))
})
