import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {runAmisP4} from './run-amis-apps-p4.mjs'
import {amisP4EditorFaultExpectations} from './amis-apps-p4-cases.mjs'

// Standalone stage, not a substitute for the P0–P4 sequence or delivery gate.
export function p4StageOptions({prepared,lock,rootCommit,directory,playwrightModule,expected}) {
 assert.equal(prepared.prepared,true,'Verified prepared inputs required')
 assert.match(rootCommit,/^[a-f0-9]{40}$/,'Exact current SHA required')
 for(const key of Object.keys(lock))assert.deepEqual(prepared.selected[key],lock[key],key)
 assert.equal(prepared.probeJar,prepared.selected.probeJar,'Prepared probe differs')
 assert.equal(lock.stage,'P3','P4 requires the published P3 selection')
 return {
  directory,port:18149,selected:{...prepared.selected,rootCommit},probeJar:prepared.probeJar,
  expected:{...structuredClone(expected),editorFaultCases:amisP4EditorFaultExpectations(),invalidConfigStatus:500,invalidConfigContentType:'application/problem+json'},
  browser:{driver:'playwright',playwrightModule},
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  assert.equal(process.argv[2],'full','Only the complete P4 stage is supported')
  const read=path=>JSON.parse(readFileSync(path))
  const rootCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  const options=p4StageOptions({prepared:read(process.argv[3]??'.work/amis-p0-inputs/runner-options.json'),
   lock:read('deployment/amis-apps-release.json'),rootCommit,directory:resolve('.work/p4-stage-run'),
   playwrightModule:resolve('.work/amis-ci-browser/node_modules/playwright/index.mjs'),expected:read('scripts/amis-apps-expected-http.json')})
  const report=await runAmisP4(options)
  console.log(JSON.stringify({rootCommit,profile:'full',scope:'standalone-p4',summary:report.summary,resources:report.resources}))
 }catch{console.error('Standalone P4 failed; inspect owned report and preparation evidence');process.exitCode=1}
}
