// Synthetic loopback transport, real Chromium/CDP adapter. Not Kestra/UI acceptance.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launchChromium} from '../ci-toolchain/launch-chromium.mjs'
import {createPlaywrightApplicationProjectAdapter} from '../application-project-browser-adapters.mjs'
import {classifyAccessControlDiagnostics} from '../access-control-browser-diagnostics.mjs'
const enabled=process.env.BROWSER_AUTH_UNLOAD_LIVE==='1'
test('synthetic transport: actual Chromium preserves original auth response and unload cancellation',{skip:!enabled,timeout:45000},async()=>{
 const output=resolve(process.env.BROWSER_AUTH_UNLOAD_OUTPUT??'.work/browser-auth-unload-live')
 await mkdir(output,{recursive:true})
 const sockets=new Set()
 let pending,browser,adapter,base
 const server=createServer((req,res)=>{
  if(req.url==='/api/v1/configs/login'){
   pending=res
   res.writeHead(200,{'Content-Type':'application/json','Content-Length':'100000','Cache-Control':'no-store'})
   res.write('{"pending":') // Response headers delivered; original body deliberately remains incomplete.
  }else if(req.url==='/ui/assets/app-synthetic-auth.js'){
   res.writeHead(200,{'Content-Type':'text/javascript'})
   res.end(`async function authBody(){try{const r=await fetch('/api/v1/configs/login');window.syntheticHeaders=true;return await r.json()}catch(e){console.error('Error during authentication check:',e);throw e}}async function authHandler(){try{await authBody()}catch(e){console.error('Error during authentication check:',e)}}authHandler();`)
  }else{
   res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'})
   res.end(req.url==='/replacement'?'<title>replacement</title>':'<title>synthetic auth pending</title><script src="/ui/assets/app-synthetic-auth.js"></script>')
  }
 })
 server.on('connection',socket=>{sockets.add(socket);socket.once('close',()=>sockets.delete(socket))})
 let cleanup=false
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening');base='http://127.0.0.1:'+server.address().port
  const module=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE??'.work/amis-ci-browser/node_modules/playwright/index.mjs')).href)
  browser=await launchChromium(module.chromium,{headless:true})
  const page=await browser.newPage()
  adapter=await createPlaywrightApplicationProjectAdapter(page,{artifactDirectory:resolve(output,'screenshots'),diagnosticDirectory:resolve(output,'diagnostics'),timeoutMs:10000})
  await adapter.goto(base+'/ui/main/extensions/rbac/application-groups/kestra/applications/~c3ludGhldGlj')
  await adapter.waitForFunction(()=>window.syntheticHeaders===true)
  await adapter.goto(base+'/replacement')
  await adapter.waitForFunction(()=>document.title==='replacement')
  const diagnostic=await adapter.diagnostics()
  assert.equal(diagnostic.integrity.length,0)
  const events=diagnostic.events,requests=events.filter(x=>x.kind==='request'&&x.url===base+'/api/v1/configs/login')
  assert.equal(requests.length,1,'No replacement or replay request permitted')
  const request=requests[0],matches=events.filter(x=>x.requestId===request.requestId&&x.documentId===request.documentId)
  assert(matches.some(x=>x.kind==='http-response'&&x.status===200))
  const failure=matches.find(x=>x.kind==='request-failed')
  assert(failure,'Actual incomplete response must be cancelled on navigation')
  const result=classifyAccessControlDiagnostics({events,base})
  assert(result.classifications.some(x=>x.id===failure.id&&x.reason==='cancelled-read-on-document-unload'))
  await writeFile(resolve(output,'evidence.json'),JSON.stringify({scope:'synthetic transport; real Chromium/CDP; not production acceptance',requestId:request.requestId,events,classifications:result.classifications,unclassified:result.errors},null,2)+'\n')
  // Chromium versions may tear down the old execution context before either
  // catch callback can log. Do not synthesize missing logs or count them passed.
  const logs=events.filter(x=>x.kind==='console-error'&&x.message.startsWith('Error during authentication check:'))
  if(logs.length)assert.equal(result.errors.length,0,'Any emitted auth logs must have complete provenance')
  console.log('PASS: original 200 response, single request, actual unload cancellation; auth console events='+logs.length)
 }finally{
  try{await adapter?.dispose()}finally{try{await browser?.close()}finally{
   pending?.destroy();for(const socket of sockets)socket.destroy()
   if(server.listening)await new Promise((ok,bad)=>server.close(e=>e?bad(e):ok()))
   cleanup=!server.listening
   await writeFile(resolve(output,'cleanup.json'),JSON.stringify({loopbackServerClosed:cleanup,browserCloseAttempted:Boolean(browser),deploymentResourcesCreated:false})+'\n')
  }}
 }
 assert(cleanup)
})
