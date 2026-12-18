import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {verifyP2SchemaBytes,verifyP2Recovery,runAmisP2BrowserCase,p2RecoveredRequest} from '../amis-apps-p2-browser.mjs'
const bytes=Buffer.from('{\n  "type": "page", "title": "中文"\n}\n')
const value={status:200,revision:'4',contentType:'application/json;charset=UTF-8',bytesBase64:bytes.toString('base64'),schemaSha256:createHash('sha256').update(bytes).digest('hex')}
test('an unpaired old-document request is accepted only when the same new-document request has a response',()=>{
 const row={url:'http://synthetic.invalid/api',method:'GET',documentId:'old',documentUrl:'http://synthetic.invalid/page',responses:[]}
 const recovered={...row,documentId:'new',responses:[{}]}
 assert.equal(p2RecoveredRequest(row,[row,recovered]),true)
 assert.equal(p2RecoveredRequest(row,[row]),false)
 assert.equal(p2RecoveredRequest(row,[row,{...recovered,url:'http://synthetic.invalid/other'}]),false)
 assert.equal(p2RecoveredRequest(row,[row,{...recovered,documentUrl:'http://synthetic.invalid/other-page'}]),false)
})

test('synthetic raw schema oracle preserves Chinese, whitespace and LF',()=>assert.equal(verifyP2SchemaBytes(value,bytes,4).byteLength,bytes.length))
for(const [name,delta]of Object.entries({reencoded:{bytesBase64:Buffer.from(JSON.stringify(JSON.parse(bytes))).toString('base64')},wrongRevision:{revision:'5'},wrongDigest:{schemaSha256:'a'.repeat(64)},notJson:{contentType:'text/html'},notSuccess:{status:409}}))test('schema rejects '+name,()=>assert.throws(()=>verifyP2SchemaBytes({...value,...delta},bytes,4)))
const options={namespace:'company.amis.a',flowId:'multi-app',pageId:'home',apiIds:['alpha','beta']}
const sessions=['alpha','beta'].map(api=>({key:'amis.execution.v2:company.amis.a/multi-app/home/'+api,value:{version:2,phase:'pending',apiUrl:'/company.amis.a/multi-app/apis/'+api,executionId:'synthetic-'+api,executionUrl:'/company.amis.a/multi-app/apis/'+api+'/executions/synthetic-'+api}}))
test('synthetic per API recovery keeps original IDs',()=>assert.deepEqual(verifyP2Recovery(sessions,options),sessions))
for(const [name,mutate]of Object.entries({crossApi:s=>s[0].value.apiUrl=s[1].value.apiUrl,body:s=>s[0].value.inputs={},unconfirmed:s=>s[0].value.phase='submitting',missingApi:s=>s.pop(),duplicateApi:s=>s[1]=s[0]}))test('recovery rejects '+name,()=>{const s=structuredClone(sessions);mutate(s);assert.throws(()=>verifyP2Recovery(s,options))})
test('unknown browser case cannot silently run default scenario',async()=>{await assert.rejects(runAmisP2BrowserCase({}, {id:'A-invented',base:'http://synthetic.invalid',account:{},scenario:{},control:async()=>{}}))})
import {p2Document,p2Locale,p2FormControl,p2Ready,p2Http,p2DenialCapabilitySettled} from '../amis-apps-p2-browser.mjs'
import {p1ControlSelector} from '../amis-apps-p1-browser.mjs'
test('settled error must belong to requested API and have no active request',()=>{
 const priorDocument=globalThis.document,priorComputedStyle=globalThis.getComputedStyle
 let active=true,text='409'
 const button={textContent:'Cancel request',getClientRects:()=>[{}]}
 const area={dataset:{apiId:'alpha'},get innerText(){return text},querySelectorAll:()=>active?[button]:[]}
 globalThis.document={querySelectorAll:()=>[area],body:{innerText:'stale 409'},querySelector:()=>null}
 globalThis.getComputedStyle=()=>({visibility:'visible'})
 try{
  const expected={settledError:{apiId:'alpha',text:'409'}}
  assert.equal(p2Ready(expected),false);active=false;text='Waiting';assert.equal(p2Ready(expected),false)
  text='HTTP 409';assert.equal(p2Ready(expected),true)
  assert.equal(p2Ready({settledError:{apiId:'beta',text:'409'}}),false)
 }finally{globalThis.document=priorDocument;globalThis.getComputedStyle=priorComputedStyle}
})
function syntheticNavigation({failClick=false}={}){
 const base='http://synthetic.invalid',prefix='/company.amis.a/multi-app';let current=base+'/oidc/login',time=1,login=true
 const actions=[],records=[]
 const document=()=>({url:current,path:new URL(current).pathname,timeOrigin:time,login,bootstrap:login?null:{flowRevision:4,pageIds:['home','detail'],apiIds:['alpha','beta']},sessions:[],apis:[]})
 const adapter={synthetic:true,redactSecrets(){},async goto(url){actions.push(['goto',url]);current=url;time++;if(url.endsWith('/home')){current=base+'/oidc/login';login=true}},async fill(selector,value){actions.push(['fill',selector,value])},async click(selector){actions.push(['click',selector]);if(failClick&&selector==='Open detail')throw Error('synthetic password=private-secret failure');if(selector==='button[type="submit"]'){login=false;current=base+prefix+'/home';time++}if(selector==='Open detail'){current=base+prefix+'/detail';time++}if(selector==='Open home'){current=base+prefix+'/home';time++}},async reload(){actions.push(['reload']);time++},async evaluate(fn,arg){if(fn===p2Document)return document();if(fn===p2Http)return {path:arg.path,method:arg.method||'GET',status:200,body:{version:1,namespace:'company.amis.a',flowId:'multi-app',flowRevision:4,pageIds:['home','detail'],apiIds:['alpha','beta']}};if(fn===p2Locale)return {selected:'en',actual:'en'};if(fn===p1ControlSelector)return arg.text;if(fn.toString().includes('history.back')){current=base+prefix+'/detail';time++;return}throw Error('Unexpected synthetic evaluation')},async waitForFunction(){},async diagnostics(){return{events:[],documents:[],integrity:[]}},async diagnosticEvidenceReference(){return{kind:'immutable-browser-diagnostics',path:'/synthetic-not-formal',sha256:'a'.repeat(64)}},artifactReferences(){return[]},async captureFailure(){actions.push(['capture-failure'])}}
 const options={id:'A-same-flow-pages-navigation-refresh-and-history',base,account:{username:'synthetic-user',password:'private-secret'},scenario:{namespace:'company.amis.a',flowId:'multi-app',apis:[{apiId:'alpha'},{apiId:'beta'}]},marker:'synthetic',record:async r=>records.push(structuredClone(r)),control:async()=>({}),onAuthenticated:async subject=>({subject,signatureVerified:true})}
 return{adapter,options,actions,records}
}
test('shared synthetic navigation uses actual adapter click/reload sequence and marks test transport',async()=>{const x=syntheticNavigation();const report=await runAmisP2BrowserCase(x.adapter,x.options);assert.equal(report.synthetic,true);assert.equal(report.scope,'test-transport');assert.equal(report.completed,true);assert.deepEqual(x.actions.filter(a=>a[0]==='click').map(a=>a[1]),['button[type="submit"]','Open detail','Open home']);assert.equal(x.actions.filter(a=>a[0]==='reload').length,1);assert.equal(report.trace.length,0);assert(x.records.length>=7)})
test('failed native interaction retains partial checks and redacts private credential',async()=>{const x=syntheticNavigation({failClick:true});await assert.rejects(runAmisP2BrowserCase(x.adapter,x.options));const partial=x.records.at(-1);assert.equal(partial.completed,false);assert.equal(partial.failure.phase,'native-detail-navigation');assert.equal(partial.checks.at(-1).status,'failed');assert(!JSON.stringify(partial).includes('private-secret'));assert(x.actions.some(a=>a[0]==='capture-failure'))})

test('post-execution snapshots retain the served declaration after variants without an embedded bootstrap',async()=>{
 const value=syntheticNavigation(),evaluate=value.adapter.evaluate.bind(value.adapter)
 let revision=1
 value.options.id='A-missing-and-invalid-output-fail-closed'
 value.options.control=async action=>{if(action==='variant')revision++;return {revision}}
 value.adapter.evaluate=async(fn,arg)=>{
  if(fn===p2Document)return {...await evaluate(fn,arg),bootstrap:null}
  if(fn===p2FormControl)return '[data-test="marker"]'
  if(fn===p2Http&&arg.method==='POST')return {path:arg.path,method:'POST',status:409}
  if(fn===p2Http){const result=await evaluate(fn,arg);result.body.flowRevision=revision;return result}
  return evaluate(fn,arg)
 }
 const report=await runAmisP2BrowserCase(value.adapter,value.options)
 assert.equal(report.completed,true)
 assert.equal(report.checks.find(row=>row.id==='canonical-home').observation.bootstrap.flowRevision,1)
 assert.equal(report.checks.find(row=>row.id==='invalid-output').observation.bootstrap.flowRevision,3)
 assert.equal(report.requests.filter(row=>row.path.endsWith('/bootstrap')).length,3)
})

test('P2 controls bind inputs inside rendered AMIS panel without native form element',()=>{
 const element=({text='',name,button=false})=>({name,textContent:text,dataset:{},getClientRects:()=>[{}],setAttribute(key,value){this.dataset[key]=value}})
 const input=element({name:'marker'}),button=element({text:'Submit alpha',button:true})
 const scope={querySelectorAll:selector=>selector==='button'?[button]:selector==='input'?[input]:[],innerText:'Alpha operation'}
 button.closest=selector=>selector==='.cxd-Panel,.dark-Panel'?scope:null
 const priorDocument=globalThis.document,priorComputedStyle=globalThis.getComputedStyle
 globalThis.document={querySelectorAll:selector=>selector==='button'?[button]:[]}
 globalThis.getComputedStyle=()=>({visibility:'visible'})
 try{assert.equal(p2FormControl({apiId:'alpha',name:'marker'}),'[data-p2-control="p2-alpha-marker"]')}
 finally{globalThis.document=priorDocument;globalThis.getComputedStyle=priorComputedStyle}
})

test('pending readiness requires a confirmed execution identity in recovery storage',()=>{
 const area={dataset:{apiId:'alpha'},innerText:'Cancel request',querySelectorAll:()=>[]},key='amis.execution.v2:company.amis.a/multi-app/home/alpha'
 const priorDocument=globalThis.document,priorSessionStorage=globalThis.sessionStorage,priorLocation=globalThis.location,priorComputedStyle=globalThis.getComputedStyle
 const storage=value=>{const item={[key]:JSON.stringify(value)};Object.defineProperty(item,'getItem',{enumerable:false,value:lookup=>lookup===key?item[key]:null});return item}
 globalThis.document={querySelector:()=>null,querySelectorAll:()=>[area],body:{innerText:''},getElementById:()=>null}
 globalThis.sessionStorage=storage({phase:'submitting',apiUrl:'/alpha'})
 globalThis.location={pathname:'/company.amis.a/multi-app/home'}
 globalThis.getComputedStyle=()=>({visibility:'visible'})
 try{assert.equal(p2Ready({apiId:'alpha',pending:true}),false);globalThis.sessionStorage=storage({phase:'pending',apiUrl:'/alpha',executionId:'1',executionUrl:'/alpha/executions/1'});assert.equal(p2Ready({apiId:'alpha',pending:true}),true)}
 finally{globalThis.document=priorDocument;globalThis.sessionStorage=priorSessionStorage;globalThis.location=priorLocation;globalThis.getComputedStyle=priorComputedStyle}
})

test('denial-page departure waits for the current document capability fetch body', () => {
 const descriptors=Object.fromEntries(['location','performance'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]))
 const origin='http://127.0.0.1:18129'
 let entries=[]
 try {
  Object.defineProperty(globalThis,'location',{configurable:true,value:{origin,pathname:'/ui/access-denied'}})
  Object.defineProperty(globalThis,'performance',{configurable:true,value:{getEntriesByName(url,type){
   assert.equal(url,origin+'/api/v1/main/extensions/rbac/capabilities');assert.equal(type,'resource');return entries
  }}})
  assert.equal(p2DenialCapabilitySettled(),false)
  entries=[{initiatorType:'fetch',responseEnd:0},{initiatorType:'script',responseEnd:1}]
  assert.equal(p2DenialCapabilitySettled(),false)
  entries.push({initiatorType:'fetch',responseEnd:2})
  assert.equal(p2DenialCapabilitySettled(),true)
  location.pathname='/oidc/login';entries=[]
  assert.equal(p2DenialCapabilitySettled(),true)
 } finally {
  for(const [key,descriptor] of Object.entries(descriptors)) {
   if(descriptor)Object.defineProperty(globalThis,key,descriptor)
   else delete globalThis[key]
  }
 }
})

test('reload waits for both active polls, not just POSTs or a recovered request',async()=>{
 const {p2ReloadReady}=await import('../amis-apps-p2-browser.mjs')
 const poll=url=>({method:'GET',url,responses:[{kind:'http-response',status:202}]})
 const posts=['a','b'].map(url=>({...poll(url),method:'POST'}))
 const active=['a','b']
 assert(!p2ReloadReady(posts,active))
 assert(!p2ReloadReady([...posts,poll('a')],active))
 assert(!p2ReloadReady([...posts,poll('a'),poll('b'),{...poll('a'),responses:[]}],active))
 assert(p2ReloadReady([...posts,poll('a'),poll('b')],active))
 assert(p2ReloadReady([...posts,poll('b')],['b']))
 assert(p2ReloadReady(posts,[]))
})
