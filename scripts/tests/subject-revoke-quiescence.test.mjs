import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('revoked stream waits for allowed queue quiescence before starting unchanged denial windows',()=>{
 const source=readFileSync('scripts/application-project-security-cases.mjs','utf8')
 const fragment=source.slice(source.indexOf("await check('rest-subject-revoke'"),source.indexOf("await check('management-target-action-cross-scope-denied'"))
 const success=fragment.indexOf("'authorized-stream-execution-settled'")
 const stable=fragment.indexOf("await quiesceBusiness('subject-revocation-authorized-stream-settled')")
 const old=fragment.indexOf("await deny(oldClient,businessPath")
 const fresh=fragment.indexOf("await deny(fresh,businessPath")
 assert(success>=0&&stable>success&&old>stable&&fresh>old)
 assert(fragment.includes("await restore('subject-project-scopes'"))
 assert(fragment.includes("await restore('subject-revocation-stream-resources'"))
 const quiescent=source.slice(source.indexOf('async function quiesceBusiness'),source.indexOf('async function restore'))
 assert(quiescent.includes('current.hash!==last.hash'))
 assert(quiescent.includes('now-start<=30000'))
 assert(quiescent.includes('performance.now()-stableSince<5000'))
 const denial=source.slice(source.indexOf('async function deny('),source.indexOf('async function quiesceBusiness'))
 assert(denial.includes('sample.hash===before.hash'))
 assert(denial.includes('windowMs>=5000'))
})

test('subject-only diagnostic does not silently promote full security acceptance',()=>{
 const security=readFileSync('scripts/application-project-security-cases.mjs','utf8')
 assert(security.includes("assert.equal(fixture.securityDiagnostic,'rest-subject-revoke'"))
 assert(security.includes('if(fixture.securityDiagnostic&&id!==fixture.securityDiagnostic)return'))
 assert(security.includes("scope:'rest-subject-revoke-only'"))
 const selected=security.indexOf('if(fixture.securityDiagnostic){report.diagnostic=')
 assert(selected>security.indexOf("await check('rest-subject-revoke'"))
 assert(selected<security.indexOf("await check('management-target-action-cross-scope-denied'"))
 const driver=readFileSync('scripts/blackbox-application-projects.mjs','utf8')
 assert(driver.includes("Subject revoke diagnostic requires non-final isolated run"))
 assert(driver.includes("report.development.outcome='subject-revoke-only'"))
})
