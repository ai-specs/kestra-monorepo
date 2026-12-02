import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {nativeEditorCases,validateNativeEditorArtifact} from '../amis-apps-p3-published-report.mjs'

test('native editor published report binds exact cases sources assets and screenshot bytes',t=>{
  const directory=mkdtempSync(join(tmpdir(),'native-editor-report-'));t.after(()=>rmSync(directory,{recursive:true,force:true}))
  const bytes=Buffer.from('synthetic screenshot'),digest=createHash('sha256').update(bytes).digest('hex')
  writeFileSync(join(directory,'case.png'),bytes)
  const expected={commit:'a'.repeat(40),editorSources:{'main.jsx':'b'.repeat(64)},assets:{'index.html':'c'.repeat(64)}}
  const report={schemaVersion:1,scope:'TEST TRANSPORT ONLY',inputs:{commit:expected.commit,source:expected.editorSources,assets:expected.assets},originalReportSha256:'d'.repeat(64),passed:5,failed:0,skipped:0,notRun:0,cases:nativeEditorCases.map(name=>({name,status:'passed',attachments:[{path:'case.png',sha256:digest}]}))}
  const save=()=>writeFileSync(join(directory,'report.json'),JSON.stringify(report))
  save();assert.equal(validateNativeEditorArtifact(directory,expected).passed,5)
  report.cases.reverse();save();assert.throws(()=>validateNativeEditorArtifact(directory,expected))
  report.cases.reverse();report.skipped=1;save();assert.throws(()=>validateNativeEditorArtifact(directory,expected))
  report.skipped=0;save();writeFileSync(join(directory,'case.png'),'tampered');assert.throws(()=>validateNativeEditorArtifact(directory,expected))
})
