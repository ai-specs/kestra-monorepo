import {launchChromium} from './ci-toolchain/launch-chromium.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {createPlaywrightApplicationProjectAdapter} from './application-project-browser-adapters.mjs'
import {verifyP1UiIdentity,verifyP1CredentialSubmission} from './amis-apps-p1-browser-driver.mjs'
import {classifyAccessControlDiagnostics} from './access-control-browser-diagnostics.mjs'
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function canonicalP4Policy(value,key=''){
 if(Array.isArray(value)){
  const items=value.map(item=>canonicalP4Policy(item))
  return ['scopeKeys','supportedScopeKeys','actions','ids','grants','managementGrants','audiences','applicationGroupIds'].includes(key)?items.sort((left,right)=>JSON.stringify(left).localeCompare(JSON.stringify(right))):items
 }
 return value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([left],[right])=>left.localeCompare(right)).map(([name,item])=>[name,canonicalP4Policy(item,name)])):value
}
export async function runP4ManagementBrowser({environment,browser,outputDirectory}){
 assert.equal(environment.current.mode,'B');assert.equal(browser.driver,'playwright')
 const directory=resolve(outputDirectory);assert(directory.startsWith(resolve('.work')+'/'));mkdirSync(directory,{recursive:true,mode:0o700})
 const module=await import(pathToFileURL(browser.playwrightModule)),instance=await launchChromium(module.chromium, {headless:true}),context=await instance.newContext({viewport:{width:1280,height:900}}),page=await context.newPage()
 const base=environment.base,account=environment.current.admin,group='/api/v1/main/extensions/rbac/application-groups/main',app=group+'/applications/~a2VzdHJhLXVp'
 const adapter=await createPlaywrightApplicationProjectAdapter(page,{artifactDirectory:join(directory,'screenshots'),diagnosticDirectory:join(directory,'diagnostics'),secrets:[account.password],timeoutMs:45000})
 let report={completed:false,synthetic:false,checks:[]}
 const save=()=>writeFileSync(join(directory,'report.json'),JSON.stringify(report,null,2),{mode:0o600})
 try{
  const session=await environment.login(account)
  const get=async path=>{const r=await session.request(path);assert.equal(r.status,200);return canonicalP4Policy(await r.json())}
  const baseline={group:await get(group),application:await get(app),permission:await get(app+'/permissions/amis-admin-entry')}
  assert(baseline.permission.grants.some(g=>g.resource==='EXTENSION_ROUTE'&&g.ids.includes('amis-apps')))
  await adapter.goto(base+'/oidc/logout');await adapter.goto(base+'/ui/main/extensions/rbac/application-groups/main/overview')
  await adapter.waitForFunction(()=>Boolean(document.querySelector('input[name="username"]')))
  await adapter.fill('input[name="username"]',account.username);await adapter.fill('input[name="password"]',account.password);await adapter.click('button[type="submit"]')
  await adapter.waitForFunction(()=>location.pathname.endsWith('/application-groups/main/overview')&&document.querySelector('[data-test="extension-container"]')?.shadowRoot?.querySelector('main[data-test="access-control-root"]')?.getAttribute('aria-busy')==='false')
  const tokens=(await context.cookies(base)).filter(c=>c.name==='JWT');assert.equal(tokens.length,1)
  const jwks=await (await fetch(base+'/oidc/jwks')).json();report.identity=verifyP1UiIdentity(tokens[0].value,{base,subject:account.username,mode:'B',jwks})
  const observe=()=>adapter.evaluate(()=>{const root=document.querySelector('[data-test="extension-container"]').shadowRoot;return {path:location.pathname,tabs:[...root.querySelectorAll('[role="tab"]')].map(x=>x.textContent.trim()),text:root.textContent}})
  const before=await observe();report.navigation={before};save();assert.equal(before.tabs.filter(x=>/Applications|应用/.test(x)).length,1);assert(!before.tabs.some(x=>/amis|flow apps/i.test(x)))
  for(let round=0;round<2;round++){
   await adapter.click('[data-test="extension-container"] [id="tab-scopes"]');await adapter.waitForFunction(()=>/\/scopes\//.test(location.pathname)&&document.querySelector('[data-test="extension-container"]')?.shadowRoot?.querySelector('main[data-test="access-control-root"]')?.getAttribute('aria-busy')==='false')
   await adapter.click('[data-test="extension-container"] [id="tab-applications"]');await adapter.waitForFunction(()=>{const root=document.querySelector('[data-test="extension-container"]')?.shadowRoot;return /\/applications\//.test(location.pathname)&&root?.textContent.includes('kestra-ui')&&root.querySelector('main[data-test="access-control-root"]')?.getAttribute('aria-busy')==='false'})
   const after={group:await get(group),application:await get(app),permission:await get(app+'/permissions/amis-admin-entry')};assert.deepEqual(after,baseline)
   report.checks.push({id:'existing-entry-reused-'+round,status:'passed',beforeSha256:hash(baseline),afterSha256:hash(after),permissionKey:after.permission.key,grantCount:after.permission.grants.length})
  }
  const after=await observe();assert.deepEqual(after.tabs,before.tabs);report.navigation={before,after};report.checks.push({id:'existing-management-tabs-only',status:'passed',tabs:after.tabs})
  const raw=await adapter.diagnosticEvidenceReference(),diagnostics=JSON.parse(readFileSync(raw.path));assert.deepEqual(diagnostics.integrity,[])
  report.login=verifyP1CredentialSubmission(diagnostics.events,base,account.username)
  report.diagnostics={reference:raw,...classifyAccessControlDiagnostics({events:diagnostics.events,base})};assert.deepEqual(report.diagnostics.errors,[])
  report.completed=true;save();return report
 }catch(error){report.failure=String(error.message);try{report.failureObservation=await adapter.evaluate(()=>{const root=document.querySelector('[data-test="extension-container"]')?.shadowRoot;return {path:location.pathname,tabs:[...root?.querySelectorAll('[role="tab"]')??[]].map(node=>({text:node.textContent.trim(),selected:node.getAttribute('aria-selected')})),text:root?.textContent}});report.failureDiagnostics=await adapter.diagnosticEvidenceReference()}catch{}save();throw error}finally{await adapter.dispose();await context.close();await instance.close()}
}
