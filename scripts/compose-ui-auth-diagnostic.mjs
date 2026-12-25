/** Non-final production-browser navigation diagnostic. No test transport or interception. */
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {launchChromium} from './ci-toolchain/launch-chromium.mjs'
import {createPlaywrightApplicationProjectAdapter} from './application-project-browser-adapters.mjs'
import {classifyAccessControlDiagnostics} from './access-control-browser-diagnostics.mjs'

export async function runComposeUiAuthDiagnostic({base,account,output,record}) {
 assert(account?.username&&account.password&&typeof record==='function')
 const report={scope:'production host/plugin auth navigation only; not complete Compose acceptance',nonFinal:true,completed:false,checks:[],cleanup:{}}
 const persist=()=>record(structuredClone(report))
 let browser,context,adapter
 try{
  const {chromium}=createRequire(import.meta.url)('playwright')
  browser=await launchChromium(chromium,{headless:true});context=await browser.newContext({locale:'en-US'})
  const page=await context.newPage()
  adapter=await createPlaywrightApplicationProjectAdapter(page,{artifactDirectory:join(output,'screenshots'),diagnosticDirectory:join(output,'diagnostics'),secrets:[account.password]})
  const baseline=new Set((await adapter.diagnostics()).events.map(x=>x.id))
  const path='/ui/main/extensions/rbac/application-groups/kestra/applications/~'+Buffer.from('kestra-ui').toString('base64url')
  await adapter.goto(base+path)
  await adapter.waitForFunction(()=>location.pathname==='/oidc/login'&&Boolean(document.querySelector('input[name="username"]')))
  await adapter.fill('input[name="username"]',account.username);await adapter.fill('input[name="password"]',account.password)
  await adapter.click('button[type="submit"]')
  const ready=()=>adapter.waitForFunction(path=>location.pathname===path&&document.querySelector('[data-test="extension-container"]')?.shadowRoot?.querySelector('[data-test="application-permissions"]')&&document.querySelector('[data-test="extension-container"]')?.shadowRoot?.querySelector('main')?.getAttribute('aria-busy')==='false',path)
  await ready()
  report.checks.push({id:'production-login-and-application-page',status:'passed'});await persist()
  // These real, successive navigations exercise the old/new document boundary.
  // No response routing, artificial delay, token fabrication or replacement GET.
  for(const query of ['?permissionKey=diagnostic-no-match','?filters[key][EQUALS]=diagnostic-no-match','']){
   await adapter.goto(base+path+query)
   await ready()
  }
  report.checks.push({id:'production-deep-link-navigations-settled',status:'passed'});await persist()
  const diagnostics=await adapter.diagnostics(),events=diagnostics.events.filter(x=>!baseline.has(x.id))
  assert.equal(diagnostics.integrity.length,0)
  const result=classifyAccessControlDiagnostics({events,base})
  await mkdir(output,{recursive:true})
  const evidence=join(output,'auth-events.json')
  await writeFile(evidence,JSON.stringify({scope:report.scope,events,...result},null,2)+'\n',{mode:0o600})
  report.evidence={file:evidence,events:events.length,unclassified:result.errors.length,authDoubleLogClassifications:result.classifications.filter(x=>x.reason==='host-auth-login-double-log-on-proven-document-unload').length}
  assert.equal(result.errors.length,0,'Production navigation emitted unclassified browser errors; inspect auth-events.json')
  report.checks.push({id:'production-browser-errors-source-classified',status:'passed'})
  // Exercise actual logout from the application UI, not context disposal as logout.
  await adapter.goto(base+'/oidc/logout')
  await adapter.waitForFunction(()=>location.pathname==='/oidc/login'&&Boolean(document.querySelector('input[name="username"]')))
  report.checks.push({id:'production-logout',status:'passed'})
  report.completed=true
 }catch(error){report.error=String(error.message).replaceAll(account.password,'[redacted]');throw error}
 finally{
  for(const [name,close]of [['adapter',()=>adapter?.dispose()],['context',()=>context?.close()],['browser',()=>browser?.close()]]){
   try{await close();report.cleanup[name]=true}catch{report.completed=false;report.cleanup[name]=false}
  }
  await persist()
  assert(Object.values(report.cleanup).every(Boolean),'Browser diagnostic cleanup failed')
 }
 return report
}
