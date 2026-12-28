import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

// Works on retained reports as well as newly generated ones. No secret data in results.
export function verify(dir, name, approved, lock) {
  const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim()
  assert.equal(git('rev-parse','HEAD'),approved)
  assert.equal(git('status','--porcelain'),'')
  const work=join(dir,'.work')
  const read=file=>JSON.parse(readFileSync(join(work,file)))
  if(name==='upgrade') {
    for(const mode of ['a','b'])execFileSync('node',['scripts/check-upstream-upgrade-report.mjs',
      join(work,'ci/upstream-upgrade/mode-'+mode+'-report.json'),mode.toUpperCase(),lock.hostImage],{cwd:dir})
  } else if(name==='compose-merge') {
    // The merge job already ran the unchanged checker inside the merger; the
    // local verification reruns it over the persisted merged report.
    execFileSync('node',['scripts/check-application-project-report.mjs',join(work,'ci/application-projects/report.json'),
      lock.hostImage,lock.rbacJarSha256,approved,lock.hostCommit,lock.rbacCommit],{cwd:dir})
  } else if(name==='compose-main'||name==='compose-security') {
    // Shard reports are partial by design; the merge job owns the final check.
    const shard=JSON.parse(readFileSync(join(work,'ci/application-projects/report.json')))
    assert.equal(shard.mode,'run')
    assert.equal(shard.inputs.rootCommit,approved)
    assert.equal(shard.resources.cleaned,true)
    const fragments=shard.fragments||{}
    for(const name2 of (name==='compose-security'?['security']:['rest','mcp','aggregates','ui'])) {
      assert(fragments[name2]!==undefined,name+' shard must carry fragment '+name2)
    }
    if(name==='compose-security')assert.equal(fragments.security.completed,true)
    else for(const name2 of ['rest','mcp','aggregates','ui'])assert.equal(fragments[name2]?.completed??true,true,name2+' fragment failed')
  } else {
    // Each AMIS stage job verifies exactly its own stage report; P0-P4
    // case counts mirror the formal selection matrix.
    const stages = { 'amis-p0':0, 'amis-p1':1, 'amis-p2':2, 'amis-p3':3, 'amis-p4':4 }
    assert(stages[name]!==undefined, `unknown amis job ${name}`)
    const passed = [44,24,24,19,14][stages[name]]
    const r=read(`amis-p${stages[name]}-run/report.json`)
    assert.equal(r.completed,true);assert.equal(r.synthetic,false);assert.equal(r.stage,'P'+stages[name])
    assert.equal(r.inputs.rootCommit,approved)
    for(const k of ['hostCommit','amisCommit','rbacCommit','hostImage','amisJarSha256','rbacJarSha256'])assert.equal(r.inputs[k],lock[k])
    assert.deepEqual(r.summary,{passed,failed:0,skipped:0,notRun:0})
    assert.equal(r.cases.length,passed);assert(r.cases.every(c=>c.status==='passed'))
  }
}
