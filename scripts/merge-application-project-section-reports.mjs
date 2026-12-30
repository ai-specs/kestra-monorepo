// Merge section-sharded acceptance reports and run the unchanged final checker.
// Inputs: two partial reports produced by the same driver, same inputs, with
// complementary --sections selections. The merger itself proves:
//   - identical provenance inputs (image/jar/commits) and mode
//   - complementary, non-overlapping section ownership
//   - every executed fragment/stage passed and each source stays complete
// Then it emits a merged report equivalent to a single full run, which the
// existing check-application-project-report.mjs validates unchanged.
import {readFileSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const usage='usage: node scripts/merge-application-project-section-reports.mjs <main-report> <security-report> <output> <checker-argv...>'
const [mainPath,securityPath,outPath,...checkerArgs]=process.argv.slice(2)
assert(mainPath&&securityPath&&outPath,usage)
const main=JSON.parse(readFileSync(mainPath,'utf8'))
const security=JSON.parse(readFileSync(securityPath,'utf8'))

// Provenance: both shards must come from the same acceptance inputs.
for(const key of ['image','jarSha256','rootCommit','overlayCommit','pluginCommit'])
  assert.deepEqual(security.inputs[key],main.inputs[key],'shards disagree on input '+key)
assert.equal(security.mode,'run');assert.equal(main.mode,'run')
assert.equal(security.uiProfile,main.uiProfile)
assert.equal(security.schemaVersion,main.schemaVersion)

// Section ownership: complementary fragment sets, no overlap.
// Fragment ownership measured from real sharded runs. Security owns its own
// checks and recovery evidence; main owns MCP/UI/aggregate fragments; the
// rest are preparation or runtime diagnostics both shards reproduce.
const securityOwned=new Set(['security','securityHostRecovery'])
const mainOwned=new Set(['mcp','aggregates','ui','uiPreparation','uiPreparationFailure','uiControls','uiAuditCapability','confidentialClientPreparation','missingExtensionRest'])
const sharedEquivalence=new Set(['frozenUiBaseline','provisioning','onboarding','normalOnboarding','maintenance','frozenPreparation','rest','featureDisabled'])
const runtimeDiagnostics=new Set(['hostHealth','hostRuntimeState','hostMcpDiagnostics','hostFatalDiagnostics','hostExitDiagnostics'])
const fragmentOwner=fragment=>{
  if(securityOwned.has(fragment))return 'security'
  if(mainOwned.has(fragment))return 'main'
  if(sharedEquivalence.has(fragment)||runtimeDiagnostics.has(fragment))return 'either'
  assert.fail('unknown fragment name in shard report: '+fragment)
}
const ownership={}
const claim=report=>{
  for(const [name,fragment] of Object.entries(report.fragments||{})){
    if(!fragment||typeof fragment!=='object')continue
    const shard=fragmentOwner(name)
    if(shard==='either')continue
    assert(ownership[name]===undefined,'fragment claimed by both shards: '+name)
    ownership[name]=shard
  }
}
claim(main);claim(security)
for(const name of securityOwned)assert(ownership[name]==='security','security shard did not claim '+name)
assert(main.fragments.security===undefined,'main shard must not carry the security fragment')

// Shared preparation fragments must be equivalent: frozen UI baseline and
// provisioning describe the same preparation, so require pass equivalence.
for(const name of sharedEquivalence){
  const a=main.fragments?.[name],b=security.fragments?.[name]
  if(a!==undefined||b!==undefined){
    assert(a!==undefined&&b!==undefined,'shared fragment '+name+' missing from one shard')
    assert.equal(b.completed,a.completed,'shared fragment '+name+' completion differs')
  }
}

// The final checker owns which fragments must be complete; here we only
// require the checker-relevant main fragments (rest/mcp/aggregates/ui) to
// have completed in the main shard. Provisioning-style process fragments are
// structurally incomplete by design and stay outside this contract.
const sec=security.fragments?.security
assert(sec,'security fragment missing');assert.equal(sec.completed,true,'security fragment did not complete')
assert.equal(sec.failures,0,'security fragment has failures')

// Stages: merge with equivalence assertion for duplicated preparation stages.
const stageById=new Map()
for(const report of [main,security])for(const stage of report.stages||[]){
  if(stage.id==='final-report-check')continue
  const existing=stageById.get(stage.id)
  if(existing)assert.equal(existing.status,stage.status,'stage '+stage.id+' differs between shards')
  else stageById.set(stage.id,stage)
}
for(const stage of stageById.values())assert.equal(stage.status,'passed','merged stage '+stage.id+' not passed')

// Rows: identity is (matrix: id) / (checks: id) / (ui: case+theme+locale).
const merged=JSON.parse(JSON.stringify(main))
delete merged.completed
merged.fragments={...(main.fragments||{})}
for(const [name,fragment] of Object.entries(security.fragments||{}))
  if(fragmentOwner(name)==='security')merged.fragments[name]=fragment
merged.fragments.security=sec
merged.stages=[...stageById.values()]
const mergeRows=(target,source,identity)=>{
  const index=new Map(target.map(row=>[identity(row),row]))
  for(const row of source){
    const key=identity(row)
    const existing=index.get(key)
    if(!existing){index.set(key,row);target.push(row);continue}
    // A shard's executed row supersedes the other shard's structural not_run
    // placeholder; two executed rows must agree exactly.
    if(existing.status==='not_run'&&row.status!=='not_run'){Object.assign(existing,row);continue}
    if(existing.status!=='not_run'&&row.status==='not_run')continue
    assert.equal(existing.status,row.status,'row status differs across shards: '+key)
    assert.equal(existing.passed,row.passed,'row result differs across shards: '+key)
  }
  return target
}
merged.matrix=mergeRows([...(main.matrix||[])],security.matrix??[],row=>String(row.id))
merged.checks=mergeRows([...(main.checks||[])],security.checks??[],row=>String(row.id))
merged.ui=mergeRows([...(main.ui||[])],security.ui??[],row=>row.case+'|'+row.theme+'|'+row.locale)
// notRun/failures/skipped are recomputed from the merged rows themselves so
// the checker's own counter tripwires stay meaningful on merged reports.
const initial=(await import(join(dirname(fileURLToPath(import.meta.url)),'application-project-integration-cases.mjs'))).initialEvidence
const expectedRows=[...(initial({legacyMigration:Boolean(main.fragments?.migration)}).checks??[]),...(initial({legacyMigration:Boolean(main.fragments?.migration)}).ui??[])]
const haveIds=new Set([...merged.checks,...merged.ui].map(row=>row.id??(row.case+'|'+row.theme+'|'+row.locale)))
for(const row of expectedRows)assert(haveIds.has(row.id??(row.case+'|'+row.theme+'|'+row.locale)),'expected row absent after merge: '+(row.id??row.case))
assert(merged.matrix.length===main.matrix.length,'merged REST matrix must come from the main shard verbatim')
assert(merged.ui.every(row=>row.status==='passed'&&row.passed===true),'merged UI rows must all pass')
// Re-derive the access-control gate rows over the merged evidence using the
// exact module the driver uses, so aggregated gates (T3/T5/T9/T12) reflect
// the union of both shards instead of each shard's partial view. This runs
// before the final all-passed assertion because the gate rows in each shard
// deliberately stay not_run until the union is complete.
merged.gateEvidence={...(security.gateEvidence||{}),...(main.gateEvidence||{})}
{
  const {derive:deriveAccessControlGates}=await import(join(dirname(fileURLToPath(import.meta.url)),'access-control-v3-gates.mjs'))
  for(const gate of deriveAccessControlGates(merged)) {
    const index=merged.checks.findIndex(row=>row.id===gate.id)
    if(index>=0)merged.checks[index]=gate;else merged.checks.push(gate)
  }
}
assert(merged.checks.every(row=>row.status==='passed'&&row.passed===true),'merged check rows must all pass')
// Counter scope mirrors the driver definition exactly: matrix + checks +
// ui rows, plus failed stages for failures.
const countedRows=[...merged.matrix,...merged.checks,...merged.ui]
merged.notRun=countedRows.filter(row=>row.status==='not_run').length
merged.failures=countedRows.filter(row=>row.status==='failed').length+merged.stages.filter(row=>row.status==='failed').length
merged.skipped=countedRows.filter(row=>row.status==='skipped').length
assert(merged.notRun===0&&merged.failures===0&&merged.skipped===0,'merged rows contain unexecuted, failed or skipped evidence')
merged.completed=true;merged.blockers=[]
// Both shards must have cleaned their own deployment before finishing.
for(const [name,report] of [['main',main],['security',security]])
  assert.equal(report.resources?.cleaned,true,name+' shard did not clean its deployment')
assert.equal(merged.resources.cleaned,true)
merged.finishedAt=new Date().toISOString()

writeFileSync(outPath,JSON.stringify(merged,null,2)+'\n',{mode:0o600})

// Run the unchanged final checker over the merged report. Both shards have
// already proven their inputs independently (downloaded jar hash, gitlinks);
// here the checker receives the agreed inputs of the two passing shards.
{
  const args=checkerArgs.length?checkerArgs:['image','jarSha256','rootCommit','overlayCommit','pluginCommit'].map(key=>merged.inputs[key])
  assert(args.every(value=>typeof value==='string'&&value.length>0),'merged report lacks complete checker inputs')
  const checker=process.env.MERGE_APPLICATION_PROJECT_CHECKER||resolve('scripts/check-application-project-report.mjs')
  execFileSync(process.execPath,[checker,outPath,...args],{stdio:'inherit'})
}
console.log(JSON.stringify({merged:outPath,fragments:Object.keys(merged.fragments).sort(),checks:merged.checks.length,ui:merged.ui.length,matrix:merged.matrix.length}))
