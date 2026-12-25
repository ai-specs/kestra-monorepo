import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {runAmisP2} from './run-amis-apps-p2.mjs'

// Standalone stage, not a substitute for the P0–P4 sequence or delivery gate.
export function p2StageOptions({prepared,lock,rootCommit,directory,playwrightModule}) {
 assert.equal(prepared.prepared,true,'Verified prepared inputs required')
 assert.match(rootCommit,/^[a-f0-9]{40}$/,'Exact current SHA required')
 for(const key of Object.keys(lock))assert.deepEqual(prepared.selected[key],lock[key],key)
 assert.equal(prepared.probeJar,prepared.selected.probeJar,'Prepared probe differs')
 assert(['P2','P3'].includes(lock.stage),'P2 requires a published P2 or P3 selection')
 return {
  directory,port:18149,selected:{...prepared.selected,rootCommit},probeJar:prepared.probeJar,
  browser:{driver:'playwright',playwrightModule},
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  assert.equal(process.argv[2],'full','Only the complete P2 stage is supported')
  const read=path=>JSON.parse(readFileSync(path))
  const rootCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  const options=p2StageOptions({prepared:read(process.argv[3]??'.work/amis-p0-inputs/runner-options.json'),
   lock:read('deployment/amis-apps-release.json'),rootCommit,directory:resolve('.work/p2-stage-run'),
   playwrightModule:resolve('.work/amis-ci-browser/node_modules/playwright/index.mjs')})
  const report=await runAmisP2(options)
  console.log(JSON.stringify({rootCommit,profile:'full',scope:'standalone-p2',summary:report.summary,resources:report.resources}))
 }catch{console.error('Standalone P2 failed; inspect owned report and preparation evidence');process.exitCode=1}
}
