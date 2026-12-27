import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {amisP2Cases} from './amis-apps-p2-cases.mjs'
import {p1ControlSelector,p1NetworkTrace} from './amis-apps-p1-browser.mjs'
import {setTimeout as wait} from 'node:timers/promises'

// Serialized unchanged by both browser adapters. Never return cookies or CSRF values.
export function p2Document() {
 const config=document.getElementById('amis-bootstrap')
 const visible=n=>Boolean(n?.getClientRects().length)&&getComputedStyle(n).visibility!=='hidden'
 return {path:location.pathname,url:location.href,timeOrigin:performance.timeOrigin,bootstrap:config?JSON.parse(config.textContent):null,text:document.body?.innerText??'',login:visible(document.querySelector('input[name="password"]')),sessions:Object.keys(sessionStorage).filter(k=>k.startsWith('amis.execution.v2:')).map(key=>({key,value:JSON.parse(sessionStorage.getItem(key))})),formResults:[...document.querySelectorAll('.cxd-Panel,.dark-Panel')].map(scope=>{const submit=[...scope.querySelectorAll('button')].find(n=>/^Submit (alpha|beta)$/.test(n.textContent.trim()));const apiId=submit?.textContent.trim().split(' ')[1];if(!apiId)return null;return {apiId,text:scope.innerText,templates:[...scope.querySelectorAll('.cxd-TplField,.dark-TplField')].filter(visible).map(n=>n.textContent.trim())}}).filter(Boolean),apis:[...document.querySelectorAll('[data-api-id]')].map(n=>({apiId:n.dataset.apiId,text:n.innerText,result:n.querySelector('pre')?.textContent??null,active:[...n.querySelectorAll('button')].some(b=>visible(b)&&b.textContent.trim()==='Cancel request')}))}
}
// A closed POST alone says nothing about the first GET timer. Require a
// completed poll for each still-active execution before leaving the document.
export function p2ReloadReady(trace,activeUrls) {
 return trace.length>0 && trace.every(row=>row.responses.length>0) && activeUrls.every(url=>
   trace.some(row=>row.method==='GET' && row.url===url && row.responses.some(r=>r.kind==='http-response' && r.status===202)))
}
export function p2RecoveredRequest(row,trace){
 assert(row&&typeof row==='object');assert(Array.isArray(trace));
 if(row.responses?.length)return true;
 return trace.some(other=>other!==row&&other.url===row.url&&other.method===row.method&&other.documentId!==row.documentId&&other.documentUrl===row.documentUrl&&other.responses?.length)
}

// A 403 response event records headers, not the end of the capability fetch.
// Before leaving this denial document, wait for its own resource timing entry.
export function p2DenialCapabilitySettled() {
 if(location.pathname !== '/ui/access-denied')return true
 const url=new URL('/api/v1/main/extensions/rbac/capabilities',location.origin).href
 return performance.getEntriesByName(url,'resource').some(entry=>entry.initiatorType==='fetch'&&entry.responseEnd>0)
}

export function p2Ready({path,login,authenticated,apiId,text,pending,results,settledError}) {
 const visible=n=>Boolean(n?.getClientRects().length)&&getComputedStyle(n).visibility!=='hidden'
 if(login!==undefined&&visible(document.querySelector('input[name="password"]'))!==login)return false
 if(authenticated&&!document.getElementById('amis-bootstrap')&&!document.querySelector('meta[name="amis-schema"]')&&!visible(document.querySelector('button[data-testid="return-to-login"]'))&&!document.body?.innerText.includes('Access denied'))return false
 if(path&&location.pathname!==path)return false
 if(text&&!document.body?.innerText.includes(text))return false
 if(settledError){const area=[...document.querySelectorAll('[data-api-id]')].find(node=>node.dataset.apiId===settledError.apiId);if(!area||!area.innerText.includes(settledError.text)||[...area.querySelectorAll('button')].some(node=>visible(node)&&node.textContent.trim()==='Cancel request'))return false}
 if(apiId){const area=[...document.querySelectorAll('[data-api-id]')].find(n=>n.dataset.apiId===apiId);if(!area)return false;if(pending){const key=Object.keys(sessionStorage).find(key=>key.startsWith('amis.execution.v2:')&&key.endsWith('/'+apiId));let value;try{value=key?JSON.parse(sessionStorage.getItem(key)):null}catch{}if(value?.phase!=='pending'||!value.executionId||!value.executionUrl)return false}}
 if(results)for(const api of results){const area=[...document.querySelectorAll('[data-api-id]')].find(n=>n.dataset.apiId===api);const submit=[...document.querySelectorAll('button')].find(n=>visible(n)&&n.textContent.trim()==='Submit '+api);const scope=submit?.closest('.cxd-Panel,.dark-Panel');const expected=(api==='alpha'?'Alpha':'Beta')+' result: P2-'+api.toUpperCase()+' / 3 / true';const initial=[...(scope?.querySelectorAll('.cxd-TplField,.dark-TplField')??[])].some(n=>visible(n)&&n.textContent.trim()===expected);if(!area?.querySelector('pre')&&!initial)return false}
 return true
}
export function p2Locale(){
 const selects=[...document.querySelectorAll('header select')];const select=document.querySelector('header label:first-of-type select')
 if(!select||select!==selects[0]||![...select.options].some(o=>o.value==='en'))throw Error('Native language select absent')
 return{selected:select.value,actual:document.documentElement.lang}
}
export function p2FormControl({apiId,name}) {
 const visible=n=>Boolean(n?.getClientRects().length)&&getComputedStyle(n).visibility!=='hidden'
 const button=[...document.querySelectorAll('button')].find(n=>visible(n)&&n.textContent.trim()==='Submit '+apiId)
 const scope=button?.closest('.cxd-Panel,.dark-Panel');if(!button||!scope)throw Error('Actual AMIS form absent: '+apiId)
 const inputs=[...scope.querySelectorAll('input')].filter(n=>n.name===name&&visible(n));if(inputs.length!==1)throw Error('Ambiguous AMIS input: '+name)
 const key='p2-'+apiId+'-'+name;inputs[0].setAttribute('data-p2-control',key);return '[data-p2-control="'+key+'"]'
}
export function p2ActionControl({apiId}) {
 const visible=n=>Boolean(n?.getClientRects().length)&&getComputedStyle(n).visibility!=='hidden'
 const button=[...document.querySelectorAll('button')].find(n=>visible(n)&&n.textContent.trim()==='Submit '+apiId)
 const scope=button?.closest('.cxd-Panel,.dark-Panel');if(!button||!scope)throw Error('Actual AMIS form absent: '+apiId)
 const labels=[...scope.querySelectorAll('label')].filter(n=>n.textContent.trim()==='Action')
 if(labels.length!==1)throw Error('Actual API Action label absent')
 const select=labels[0].closest('.cxd-Form-item,.dark-Form-item')?.querySelector('.cxd-Select,.dark-Select')
 if(!select||!visible(select))throw Error('Actual AMIS select absent')
 select.setAttribute('data-p2-action',apiId);return '[data-p2-action="'+apiId+'"]'
}
export function p2ApiButton({apiId,text}) {
 const visible=n=>Boolean(n?.getClientRects().length)&&getComputedStyle(n).visibility!=='hidden'
 const area=[...document.querySelectorAll('[data-api-id]')].find(n=>n.dataset.apiId===apiId)
 const buttons=[...(area?.querySelectorAll('button')??[])].filter(n=>visible(n)&&n.textContent.trim()===text)
 if(buttons.length!==1)throw Error('Actual API button absent: '+apiId+'/'+text)
 buttons[0].setAttribute('data-p2-button',apiId);return '[data-p2-button="'+apiId+'"]'
}
export async function p2Http({path,method='GET',body,revision,csrf=true}) {
 if(!path.startsWith('/')||path.startsWith('//'))throw Error('Same origin path required')
 const headers={...(body===undefined?{}:{'Content-Type':'application/json'}),...(revision===undefined?{}:{'X-AMIS-Flow-Revision':String(revision)})}
 if(csrf&&method!=='GET'){const token=document.querySelector('meta[name="csrf-token"]')?.content;if(!token)throw Error('Production CSRF absent');headers['X-CSRF-TOKEN']=token}
 const response=await fetch(path,{method,credentials:'same-origin',redirect:'manual',headers,...(body===undefined?{}:{body:JSON.stringify(body)})})
 const bytes=new Uint8Array(await response.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte)
 let json;try{json=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{}
 return {path,method,status:response.status,revision:response.headers.get('X-AMIS-Flow-Revision'),schemaSha256:response.headers.get('X-AMIS-Schema-SHA256'),contentType:response.headers.get('Content-Type'),bytesBase64:btoa(binary),...(json===undefined?{}:{body:json})}
}
export function verifyP2SchemaBytes(value,expectedBytes,revision) {
 assert.equal(value.status,200);assert.match(value.contentType??'',/^application\/json(?:;|$)/i)
 const bytes=Buffer.from(value.bytesBase64,'base64');assert.deepEqual(bytes,Buffer.from(expectedBytes),'Raw schema HTTP bytes differ')
 assert.equal(value.schemaSha256,createHash('sha256').update(bytes).digest('hex'));assert.equal(value.revision,String(revision))
 return {sha256:value.schemaSha256,byteLength:bytes.length,revision:value.revision}
}
export function verifyP2Recovery(sessions,{namespace,flowId,pageId,apiIds}) {
 const root=`amis.execution.v2:${namespace}/${flowId}/${pageId}/`
 const matching=sessions.filter(row=>row.key.startsWith(root))
 assert.deepEqual(matching.map(row=>row.key.slice(root.length)).sort(),[...apiIds].sort())
 for(const row of matching){assert.deepEqual(Object.keys(row.value).sort(),['version','phase','apiUrl','executionId','executionUrl'].sort());assert.equal(row.value.version,2);assert.equal(row.value.executionUrl,row.value.apiUrl+'/executions/'+row.value.executionId);assert.equal(row.value.phase,'pending');assert.match(row.value.executionId??'',/^[A-Za-z0-9_-]+$/);assert.equal(row.value.apiUrl,`/${namespace}/${flowId}/apis/${row.key.slice(root.length)}`);assert(!JSON.stringify(row.value).match(/"(?:data|body|inputs|token|password)"/),'Session retained payload or credential')}
 return matching
}
export async function runAmisP2BrowserCase(adapter,options) {
 const {id,base,account,scenario,marker,record=async()=>{},control}=options
 assert(amisP2Cases.includes(id));assert.equal(new URL(base).origin,base);assert.equal(typeof control,'function')
 const name=id.slice(2),prefix=`/${scenario.namespace}/${scenario.flowId}`,api=a=>prefix+'/apis/'+a
 const report={id,base,synthetic:adapter.synthetic===true,scope:adapter.synthetic?'test-transport':'production-page-interactions',completed:false,checks:[],trace:[],executionIds:[],requests:[],controls:[]}
 const secrets=[account.password];adapter.redactSecrets?.(secrets)
 const clean=value=>JSON.parse(JSON.stringify(value,(_k,v)=>typeof v==='string'?secrets.reduce((s,k)=>s.replaceAll(k,'[redacted]'),v).replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[redacted-jwt]'):v))
 let previous=0
 async function retain(){const d=await adapter.diagnostics();assert(d.events.length>=previous,'Immutable collector lost history');previous=d.events.length;report.trace=p1NetworkTrace(d.events,scenario.apis.map(a=>base+api(a.apiId)));report.executionIds=[...new Set(report.trace.flatMap(r=>r.url.match(/\/executions\/([^/?#]+)$/)?.slice(1)??[]))];report.collector=await adapter.diagnosticEvidenceReference();report.artifacts=adapter.artifactReferences();await record(clean(report))}
 async function step(key,action){const row={id:key,status:'running',startedAt:Date.now(),source:await adapter.evaluate(p2Document)};report.checks.push(row);try{row.observation=await action();row.status='passed';row.completedAt=Date.now();await retain();return row.observation}catch(error){row.status='failed';row.error=String(error.message);report.failure={phase:key,message:row.error};try{report.failure.observation=await Promise.race([adapter.evaluate(p2Document),wait(2000).then(()=>{throw Error('Failure DOM observation timed out')})])}catch(e){report.failure.observationError=String(e.message)}try{await adapter.captureFailure(error,'p2-'+key);await retain()}catch(e){report.retentionError=String(e.message)}error.report=clean(report);throw error}}
 const click=async text=>adapter.click(await adapter.evaluate(p1ControlSelector,{kind:'button',text}))
 const http=async(path,status,extra={})=>{const value=await adapter.evaluate(p2Http,{path,...extra});report.requests.push(value);assert.equal(value.status,status,'Unexpected HTTP '+path);return value}
 const rpc=async(action,args={})=>{const value=await control(action,args);report.controls.push({action,...value});return value}
 let observedBootstrap
 const snapshot=async()=>({...await adapter.evaluate(p2Document),bootstrap:observedBootstrap??null})
 let revision
 async function login(actor=account){await adapter.waitForFunction(p2DenialCapabilitySettled);await adapter.goto(base+'/oidc/logout');await adapter.goto(base+prefix+'/home');await adapter.waitForFunction(p2Ready,{login:true});await adapter.fill('input[name="username"]',actor.username);await adapter.fill('input[name="password"]',actor.password);await adapter.click('button[type="submit"]');await adapter.waitForFunction(p2Ready,{login:false,authenticated:true});const identity=await options.onAuthenticated(actor.username);assert.equal(identity.subject,actor.username);assert.equal(identity.signatureVerified,true);report.identities??=[];report.identities.push(identity);return identity}
 // A forwarded Flow HTML page embeds no bootstrap node: the same Flow's reserved bootstrap
 // route is the published contract both the runtime and this driver must consume.
 async function contract(expectedApis=['alpha','beta']){const value=await http(prefix+'/bootstrap',200);const body=value.body;assert.equal(body?.version,1);assert.equal(body.namespace,scenario.namespace);assert.equal(body.flowId,scenario.flowId);assert(Number.isInteger(body.flowRevision)&&body.flowRevision>0);assert.deepEqual(body.pageIds,['home','detail']);assert.deepEqual(body.apiIds,expectedApis);observedBootstrap=body;return body}
 async function loaded(page='home'){await adapter.waitForFunction(p2Ready,{path:prefix+'/'+page,text:'Submit alpha'});const locale=await adapter.evaluate(p2Locale);if(locale.selected!=='en')await adapter.selectOption('header label:first-of-type select','en');await adapter.waitForFunction(()=>document.documentElement.lang==='en');await adapter.waitForFunction(p2Ready,{path:prefix+'/'+page,text:'Submit alpha'});const state=await snapshot();const boot=await contract();revision=boot.flowRevision;return {...state,bootstrap:boot}}
 async function submit(a,action='save'){await adapter.fill(await adapter.evaluate(p2FormControl,{apiId:a,name:'marker'}),marker+'-'+a);if(action!=='save'){await adapter.click(await adapter.evaluate(p2ActionControl,{apiId:a}));await adapter.click(await adapter.evaluate(p1ControlSelector,{kind:'option',text:action}))}await click('Submit '+a)}
 async function results(apis=['alpha','beta']){await adapter.waitForFunction(p2Ready,{results:apis});const state=await snapshot();for(const a of apis){const recovered=state.apis.find(x=>x.apiId===a)?.result;if(recovered===null||recovered===undefined){const form=state.formResults.find(x=>x.apiId===a);assert(form?.templates.includes((a==='alpha'?'Alpha':'Beta')+' result: P2-'+a.toUpperCase()+' / 3 / true'),'Initial business result not visible in its own API form');continue}const value=JSON.parse(recovered);assert.equal(value.api,a);assert.equal(value.inputMarker,marker+'-'+a);assert.equal(value.marker,'P2-'+a.toUpperCase());assert.equal(value.quantity,3);assert.equal(value.enabled,true);assert.deepEqual(value.tags,['one','two']);assert(!((a==='alpha'?'betaOnly':'alphaOnly') in value));}return state}
 async function pending(apis){for(const a of apis)await adapter.waitForFunction(p2Ready,{apiId:a,pending:true});const state=await snapshot();return verifyP2Recovery(state.sessions,{...scenario,pageId:'home',apiIds:apis})}
 async function resume(apis){for(const a of apis)await adapter.click(await adapter.evaluate(p2ApiButton,{apiId:a,text:'Resume result query'}));return results(apis)}
 await adapter.goto(base+'/oidc/logout');await step('production-login',()=>login());await step('canonical-home',()=>loaded())
 if(name==='same-flow-pages-navigation-refresh-and-history'){
  await step('native-detail-navigation',async()=>{await click('Open detail');return loaded('detail')});await step('refresh-detail',async()=>{await adapter.reload();return loaded('detail')});await step('native-home-navigation',async()=>{await click('Open home');return loaded()});await step('history',async()=>{await adapter.evaluate(()=>history.back());return loaded('detail')})
 }else if(name==='refusal-and-revocation-have-no-delayed-effects'){
  await step('positive-control',async()=>{await submit('alpha');return results(['alpha'])})
  await step('csrf-denial',async()=>{await rpc('denial-begin');await http(api('alpha'),403,{method:'POST',body:{marker},csrf:false,revision});return rpc('denial-end')})
  if(id.startsWith('A-'))await step('anonymous-denial',async()=>{await adapter.goto(base+'/oidc/logout');await rpc('denial-begin');await http(api('alpha'),401,{method:'POST',body:{marker},csrf:false});return rpc('denial-end')})
  if(id.startsWith('B-'))for(const key of ['entry-only','zero-grant'])await step('denial-'+key,async()=>{const actor=await control('account',{key});secrets.push(actor.password);adapter.redactSecrets?.([actor.password]);await login(actor);await rpc('denial-begin');await http(prefix+'/schemas/p2/home.json',403);await http(api('alpha'),403,{method:'POST',body:{marker}});const effects=await rpc('denial-end');await adapter.waitForFunction(p2DenialCapabilitySettled);await adapter.click(await adapter.evaluate(()=>{const button=document.querySelector('button[data-testid="return-to-login"]');if(button?.getClientRects().length)return 'button[data-testid="return-to-login"]';const link=document.querySelector('a[href="/oidc/logout"]');if(!link?.getClientRects().length)throw Error('Visible denied-page logout absent');return 'a[href="/oidc/logout"]'}));await adapter.waitForFunction(p2Ready,{login:true});return effects})
  if(id.startsWith('B-')){
   await step('revocation-refresh',async()=>{
    await login();await loaded();await rpc('prepare-refresh');await rpc('revoke');await rpc('denial-begin',{tokens:true})
    const refreshed=await rpc('refresh');assert.equal(refreshed.success,false);assert.equal(refreshed.status,400);assert.equal(refreshed.error,'invalid_grant');assert.equal(refreshed.credentialsUnchanged,true);assert.deepEqual(refreshed.after,refreshed.before)
    await rpc('old-access-denial',{marker});const cookieDenials=[await http(prefix+'/schemas/p2/home.json',401),await http(api('alpha'),401,{method:'POST',body:{marker}})]
    return {cookieDenials,...await rpc('denial-end')}
   })
   await step('revoked-subject-fresh-login-zero-scope',async()=>{const identity=await login();assert.deepEqual(identity.applicationGroupScopes,[]);await rpc('denial-begin');await http(prefix+'/schemas/p2/home.json',403);await http(api('alpha'),403,{method:'POST',body:{marker}});const effects=await rpc('denial-end');await adapter.waitForFunction(p2DenialCapabilitySettled);return {identity,...effects}})
  }
 }else if(name==='missing-and-invalid-output-fail-closed'){
  await step('missing-output-no-start',async()=>{await rpc('variant',{id:'missing-output'});await adapter.reload();await loaded();await rpc('denial-begin');await http(api('alpha'),409,{method:'POST',body:{marker,action:'save'},revision});return rpc('denial-end')})
  await step('invalid-output',async()=>{await rpc('variant',{id:'invalid-output'});await adapter.reload();await loaded();await submit('alpha');await adapter.waitForFunction(p2Ready,{settledError:{apiId:'alpha',text:'409'}});return snapshot()});await step('restore',()=>rpc('restore'))
 }else if(name==='schema-only-update-is-independently-observed'){
  await step('raw-schema-original',async()=>{const source=await rpc('schema-bytes');const value=await http(prefix+'/schemas/p2/home.json',200,{revision});return verifyP2SchemaBytes(value,Buffer.from(source.bytesBase64,'base64'),revision)})
  await step('raw-schema-updated-without-flow-change',async()=>{const source=await rpc('schema-update');const value=await http(prefix+'/schemas/p2/home.json',200,{revision});const result=verifyP2SchemaBytes(value,Buffer.from(source.bytesBase64,'base64'),revision);await submit('alpha');await results(['alpha']);return result});await step('restore-schema',()=>rpc('schema-restore'))
 }else if(name==='declaration-update-disable-delete-and-recovery'){
  for(const mutation of ['update','disable-trigger','disable-flow','delete'])await step(mutation,async()=>{
   const before=await http(prefix+'/schemas/p2/home.json',mutation==='delete'?409:200)
   const changed=await rpc('mutation',{kind:mutation}),observations=[]
   const target=mutation==='disable-trigger'?api('alpha'):prefix+'/schemas/p2/home.json'
   const method=mutation==='disable-trigger'?'POST':'GET',expectedStatus=mutation==='update'?200:mutation==='disable-trigger'?404:mutation==='delete'&&changed.repository.status===404?404:409
   let value,lastOld={at:changed.startedAt,status:before.status,revision:before.revision,phase:'before-management-write'},firstNew=null
   do{value=await adapter.evaluate(p2Http,{path:target,method,...(method==='POST'?{body:{marker}}:{})});report.requests.push(value);const observation={at:Date.now(),status:value.status,revision:value.revision};observations.push(observation)
    if(value.status===expectedStatus&&(mutation!=='update'||value.revision===String(changed.revision))){firstNew=observation;break}
    if(value.status===200)lastOld=observation
    else assert.equal(value.status,503,'Unexpected lifecycle transition')
    assert(Date.now()-changed.startedAt<30000,'Lifecycle observation never reached final target');await adapter.evaluate(async()=>new Promise(resolve=>setTimeout(resolve,100)))
   }while(true)
   assert(firstNew.at-changed.startedAt<=30000)
   let positive=null,bootstrap
   if(mutation==='disable-trigger'){await adapter.reload();await adapter.waitForFunction(p2Ready,{path:prefix+'/home',text:'Submit beta'});bootstrap=await contract(['beta']);await submit('beta');positive=await results(['beta'])}
   return {changed,before,observedAt:firstNew.at,response:value,observations,lastOld,firstNew,temporary503:observations.filter(o=>o.status===503),positive,bootstrap}
  })
  await step('restore-and-execute',async()=>{await rpc('restore');await adapter.goto(base+prefix+'/home');await loaded();await submit('alpha');return results(['alpha'])})
 }else {
  if(name==='flow-revision-change-rejects-stale-page-and-poll')await step('revision-header-syntax',async()=>{await rpc('denial-begin');for(const revision of ['0','01','+1','2147483648','1,2'])await http(prefix+'/schemas/p2/home.json',400,{revision});return rpc('denial-end')})
  const single=name==='cross-flow-and-namespace-execution-rejected',apis=single?['alpha']:['alpha','beta']
  await step('explicit-submissions',async()=>{for(const a of apis)await submit(a,/parallel|cancel|restart|revision/.test(name)?'slow':'save');return snapshot()})
  if(/parallel|cancel|restart/.test(name)){
   const sessions=await step('confirmed-original-executions',()=>pending(apis));report.confirmed=sessions
   if(name.startsWith('cancel'))await step('cancel-alpha-only',async()=>{await adapter.click(await adapter.evaluate(p2ApiButton,{apiId:'alpha',text:'Cancel request'}));const state=await snapshot();assert(state.apis.find(x=>x.apiId==='beta').active,'Cancelling alpha stopped beta');return state})
   if(name.startsWith('restart')){
    await step('cancel-waiting-before-restart',async()=>{const before=await snapshot(),actions=[];for(const apiId of apis){const startedAt=Date.now();await adapter.click(await adapter.evaluate(p2ApiButton,{apiId,text:'Cancel request'}));actions.push({apiId,button:'Cancel request',startedAt,completedAt:Date.now()})}const state=await snapshot();assert(apis.every(a=>!state.apis.find(x=>x.apiId===a)?.active),'Cancel did not stop browser waiting');assert.deepEqual(verifyP2Recovery(state.sessions,{...scenario,pageId:'home',apiIds:apis}),sessions);return {before,actions,...state}})
    const completed=await step('server-executions-completed',()=>rpc('wait-confirmed-executions',{executionIds:sessions.map(row=>row.value.executionId),marker}))
    await step('owned-jvm-restart',()=>rpc('restart',{executionIds:sessions.map(row=>row.value.executionId),completion:completed}))
   }
   await step('reload-without-post',async()=>{
    const before=report.trace.filter(r=>r.method==='POST').length
    const activeUrls=sessions.filter(row=>!name.startsWith('restart') &&
      !(name.startsWith('cancel') && row.value.apiUrl===api('alpha'))).map(row=>base+row.value.executionUrl)
    const deadline=Date.now()+10000
    // Persisting the evidence between the last sample and reload lets another poll start.
    // Require the ready state to hold for two consecutive samples with an
    // unchanged trace: a newly started poll grows the trace and resets the
    // confirmation, so the reload lands inside a proven poll gap instead of
    // racing the next GET (which would truncate the stream without a closure).
    let readyStreak=0,traceSize=-1
    for(;;){
     const diagnostics=await adapter.diagnostics()
     const trace=p1NetworkTrace(diagnostics.events,scenario.apis.map(a=>base+api(a.apiId)))
     if(p2ReloadReady(trace,activeUrls)&&trace.length===traceSize)readyStreak++
     else readyStreak=0
     traceSize=trace.length
     if(readyStreak>=2)break
     assert(Date.now()<deadline,'Expected closed pending polls before reload')
     await wait(15)
    }
    await adapter.reload();await loaded();const state=await snapshot();const recovered=verifyP2Recovery(state.sessions,{...scenario,pageId:'home',apiIds:apis});assert.deepEqual(recovered,sessions);await retain();assert.equal(report.trace.filter(r=>r.method==='POST').length,before);return {...state,bootstrap:await contract()}})
   await step('resume-only-get',()=>resume(apis))
  }else if(name==='flow-revision-change-rejects-stale-page-and-poll'){
   const sessions=await step('confirmed-before-update',()=>pending(apis));await step('stale-page-and-poll',async()=>{await rpc('mutation',{kind:'update'});await rpc('denial-begin');await http(api('alpha'),409,{method:'POST',body:{marker},revision});await http(prefix+'/schemas/p2/home.json',409,{revision});for(const row of sessions)await http(row.value.apiUrl+'/executions/'+row.value.executionId,409);return rpc('denial-end')});await step('restore',()=>rpc('restore'))
  }else {
   await step('typed-isolated-results',()=>results(apis))
   if(name==='forged-api-and-cross-api-execution-rejected')await step('forged-and-cross-api',async()=>{await retain();const alpha=report.trace.find(r=>r.method==='GET'&&r.url.startsWith(base+api('alpha')+'/executions/'));assert(alpha);await rpc('denial-begin');await http(api('alpha'),400,{method:'POST',body:{apiId:'beta',marker},revision});await http(prefix+'/apis/forged',404,{method:'POST',body:{marker},revision});await http(api('beta')+'/executions/'+alpha.url.split('/').at(-1),404);return rpc('denial-end')})
   if(single)await step('cross-flow-namespace-polls',async()=>{await retain();const execution=report.executionIds[0];assert(execution);await rpc('denial-begin');await http('/'+scenario.namespace+'/other-app/apis/alpha/executions/'+execution,404);await http('/company.amis.b/multi-app/apis/alpha/executions/'+execution,id.startsWith('B-')?403:404);return rpc('denial-end')})
  }
 }
 await step('final-network-evidence',async()=>{const deadline=Date.now()+10000;do{await retain();if(report.trace.every(row=>row.responses.length))break;await wait(100);}while(Date.now()<deadline);for(const row of report.trace){assert(row.documentId&&row.requestId);assert(p2RecoveredRequest(row,report.trace),'Unpaired source request')}return {posts:report.trace.filter(r=>r.method==='POST').length,executionIds:report.executionIds}})
 report.completed=true;await retain();return clean(report)
}
