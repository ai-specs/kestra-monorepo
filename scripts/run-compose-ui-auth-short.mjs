import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {main} from './blackbox-application-projects.mjs'
// Same public-release bundle that formal local Compose prepares and verifies.
const inputs=resolve(process.argv[2]??'.work/ci')
const evidence=JSON.parse(readFileSync(join(inputs,'release-evidence.json')))
const lock=JSON.parse(readFileSync('deployment/amis-apps-release.json'))
assert.equal(readFileSync(join(inputs,'image'),'utf8').trim(),lock.hostImage)
assert.equal(evidence.jarSha256,lock.rbacJarSha256)
assert.equal(evidence.pluginHostExecutableSha256,lock.hostExecutableSha256)
const result=await main(['--run','--allow-dirty-root','--browser','ci','--port',process.env.LOCAL_COMPOSE_PORT??'18128','--image',lock.hostImage,'--jar',join(inputs,'plugin-artifact/build/libs/kestra-rbac-authorizer.jar'),'--sha256',lock.rbacJarSha256,'--release-evidence',join(inputs,'release-evidence.json')],{uiAuthDiagnostic:true})
writeFileSync('.work/compose-ui-auth-short-index.json',JSON.stringify(result)+'\n')
const report=JSON.parse(readFileSync(result.reportPath))
assert.equal(result.exitCode,2,'Short diagnostic must never be a formal pass')
assert.equal(report.completed,false)
assert.equal(report.nonFinal,true)
assert.equal(report.fragments.uiAuthDiagnostic?.completed,true)
assert.equal(report.resources.cleaned,true)
assert.deepEqual(report.resources.cleanupInventory,{owner:report.resources.composeProject,ownerVerified:true,containers:0,networks:0,volumes:0})
console.log(JSON.stringify({scope:'production-ui-auth-only',formalComposePassed:false,reportPath:result.reportPath,checks:report.fragments.uiAuthDiagnostic.checks,cleanup:report.resources.cleanupInventory}))
