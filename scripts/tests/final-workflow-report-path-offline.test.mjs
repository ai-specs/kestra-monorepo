import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'

// The final single-report check no longer lives in the workflow's own Verify
// step: sharded runners produce partial reports and the merge job runs the
// unchanged checker through the merger. This test pins both halves:
// 1) the workflow invokes the merger with the shard report paths;
// 2) the merger passes the merged report file to the checker together with
//    the five inputs agreed by both shards.
test('workflow merges shards and the merger passes the report file to the unchanged checker',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'root-final-workflow-'))
 try {
  const workflow=await readFile(new URL('../../.github/workflows/compose-acceptance.yml',import.meta.url),'utf8')
  assert(workflow.includes('node scripts/merge-application-project-section-reports.mjs'),'workflow must call the section report merger')
  assert(workflow.includes('--sections rest,mcp,aggregates,ui'),'compose-main must run its own section set')
  assert(workflow.includes('--sections rest,security'),'compose-security must run its own section set')
  const root='1'.repeat(40),overlay='2'.repeat(40),plugin='3'.repeat(40),image='ghcr.io/ai-specs/kestra-overlay@sha256:'+'4'.repeat(64)
  const inputs={image,jarSha256:'5'.repeat(64),rootCommit:root,overlayCommit:overlay,pluginCommit:plugin}
  const base={schemaVersion:1,mode:'run',uiProfile:'integration',inputs,nonFinal:false,development:{allowDirtyRoot:false},resources:{cleaned:true,containersCreated:true},finishedAt:'2026-12-29T00:00:00.000Z'}
  const mainReport={...base,fragments:{rest:{completed:true,passed:true},mcp:{completed:true,passed:true},aggregates:{completed:true,passed:true},ui:{completed:true,passed:true},frozenUiBaseline:{completed:true,passed:true},provisioning:{completed:true,passed:true},maintenance:{completed:true,passed:true}},matrix:[{id:'rest-row',status:'passed',passed:true}],checks:[{id:'mcp-row',status:'passed',passed:true}],ui:[{case:'c',theme:'t',locale:'en',status:'passed',passed:true}],stages:[{id:'s1',status:'passed'}]}
  const securityReport={...base,fragments:{security:{completed:true,passed:true,failures:0},securityHostRecovery:{completed:true,passed:true},frozenUiBaseline:{completed:true,passed:true},provisioning:{completed:true,passed:true},rest:{completed:true,passed:true},maintenance:{completed:true,passed:true}},checks:[{id:'security-row',status:'passed',passed:true}],stages:[{id:'s2',status:'passed'}]}
  for(const [name,report] of [['main',mainReport],['security',securityReport]]){
    await mkdir(join(directory,'shards',name,'application-projects'),{recursive:true})
    await writeFile(join(directory,'shards',name,'application-projects','report.json'),JSON.stringify(report))
  }
  const argvFile=join(directory,'checker-argv.json')
  const fakeChecker=join(directory,'fake-checker.mjs')
  await writeFile(fakeChecker,'import {writeFileSync} from "node:fs"\nconst [report,...inputs]=process.argv.slice(2)\nwriteFileSync(process.env.CHECKER_ARGV,JSON.stringify({report,inputs}))\n')
  const outPath=join(directory,'merged','report.json')
  await mkdir(join(directory,'merged'),{recursive:true})
  // 合并器需要 initialEvidence 的完整行集合来断言 notRun=0；合成报告只有
  // 极少行，因此仅当 merge 行齐全时才可能通过。这里用一个合成 initial
  // 证据模块替代真实行集（驱动真实路径由本地/远端完整运行覆盖）。
  const fakeIntegration=join(directory,'application-project-integration-cases.mjs')
  const fakeGates=join(directory,'access-control-v3-gates.mjs')
  await writeFile(fakeGates,'export function derive(){return []}\n')
  await writeFile(fakeIntegration,'export const initialEvidence=()=>({checks:[{id:"mcp-row"},{id:"security-row"}],ui:[]})\n')
  const merger=join(directory,'merge.mjs')
  await writeFile(merger,(await readFile('scripts/merge-application-project-section-reports.mjs','utf8'))
    .replace(/application-project-integration-cases\.mjs/,'./application-project-integration-cases.mjs')
    .replace(/access-control-v3-gates\.mjs/,'./access-control-v3-gates.mjs'))
  execFileSync('node',[merger,
    join(directory,'shards','main','application-projects','report.json'),
    join(directory,'shards','security','application-projects','report.json'),
    outPath],{cwd:directory,env:{...process.env,CHECKER_ARGV:argvFile,MERGE_APPLICATION_PROJECT_CHECKER:fakeChecker}})
  const argv=JSON.parse(await readFile(argvFile,'utf8'))
  assert.equal(argv.report,outPath,'merger must pass the merged report file to the checker')
  assert.deepEqual(argv.inputs,[image,'5'.repeat(64),root,overlay,plugin],'merger must pass the five agreed inputs in checker order')
  const merged=JSON.parse(await readFile(outPath,'utf8'))
  assert.equal(merged.completed,true);assert.equal(merged.notRun,0)
  assert(merged.fragments.security.completed&&merged.fragments.mcp.completed)
  assert(merged.checks.some(row=>row.id==='security-row')&&merged.checks.some(row=>row.id==='mcp-row'))
  assert(merged.stages.some(row=>row.id==='s1')&&merged.stages.some(row=>row.id==='s2'))
 }finally{await rm(directory,{recursive:true,force:true})}
})
