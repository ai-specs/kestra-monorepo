import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {main} from './blackbox-application-projects.mjs'
const profile=process.env.COMPOSE_SHORT_PROFILE??'ui-auth'
assert(['ui-auth','subject-revoke'].includes(profile),'Unknown Compose short profile')
// Same public-release bundle that formal local Compose prepares and verifies.
const inputs=resolve(process.argv[2]??'.work/ci')
const evidence=JSON.parse(readFileSync(join(inputs,'release-evidence.json')))
const lock=JSON.parse(readFileSync('deployment/amis-apps-release.json'))
assert.equal(readFileSync(join(inputs,'image'),'utf8').trim(),lock.hostImage)
assert.equal(evidence.jarSha256,lock.rbacJarSha256)
assert.equal(evidence.pluginHostExecutableSha256,lock.hostExecutableSha256)
const result=await main(['--run','--allow-dirty-root','--browser','ci','--port',process.env.LOCAL_COMPOSE_PORT??'18128','--image',lock.hostImage,'--jar',join(inputs,'plugin-artifact/build/libs/kestra-rbac-authorizer.jar'),'--sha256',lock.rbacJarSha256,'--release-evidence',join(inputs,'release-evidence.json')],profile==='ui-auth'?{uiAuthDiagnostic:true}:{subjectRevokeDiagnostic:true})
writeFileSync('.work/compose-ui-auth-short-index.json',JSON.stringify(result)+'\n')
const report=JSON.parse(readFileSync(result.reportPath))
assert.equal(result.exitCode,2,'Short diagnostic must never be a formal pass')
assert.equal(report.completed,false)
assert.equal(report.nonFinal,true)
const fragment=profile==='ui-auth'?report.fragments.uiAuthDiagnostic:report.fragments.subjectRevokeDiagnostic?.diagnostic
assert.equal(fragment?.completed,true)
assert.equal(report.resources.cleaned,true)
assert.deepEqual(report.resources.cleanupInventory,{owner:report.resources.composeProject,ownerVerified:true,containers:0,networks:0,volumes:0})
console.log(JSON.stringify({scope:profile==='ui-auth'?'production-ui-auth-only':'rest-subject-revoke-only',formalComposePassed:false,reportPath:result.reportPath,checks:profile==='ui-auth'?fragment.checks:report.fragments.subjectRevokeDiagnostic.checks.filter(row=>row.id==='rest-subject-revoke').map(({id,status,passed})=>({id,status,passed})),cleanup:report.resources.cleanupInventory}))
