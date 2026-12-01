// Synthetic helper transport only; does not run a production environment.
import test from 'node:test'
import assert from 'node:assert/strict'
import {p4Summary,p4EditorPositive,p4NativePermissionControl,runAmisP4} from '../run-amis-apps-p4.mjs'
function setup(problem){
 let text=JSON.stringify({type:'page',title:'before'}),revision=1
 const ids=['editor-document','editor-asset','tree','file','file-put'],requests=ids.map((id,index)=>({id,path:'/'+id,method:index===4?'PUT':'GET'}))
 const client={async request(path,options={}){
  if(path==='/editor-document')return new Response('<script id="editor-bootstrap"></script>')
  if(path==='/editor-asset')return new Response('asset',{headers:{'content-type':'text/javascript'}})
  if(path==='/tree')return Response.json([{path:'/pages/home.json',directory:false}])
  if(path==='/file')return Response.json({text,etag:'"'+revision+'"',canWrite:true})
  if(path==='/file-put'){assert.equal(options.headers['If-Match'],'"'+revision+'"');if(problem==='stale')return new Response(null,{status:412});text=options.body;revision++;return Response.json({text})}
  return new Response(problem==='readback'?'wrong':text)
 }}
 return {client,scenario:{namespace:'company.amis.a',flowId:'editor',namespaceFile:'/pages/home.json'},requestPlan:{requests,asset:{sha256:'d59386e0ae435e292f6b75e7f7b8be47b0557f8f89929fb91f12de7ce9fef6ed',contentType:'text/javascript'}}}
}
import {createHash} from 'node:crypto'
test('synthetic actual changed PUT and independent readback prepare current ETag for denial',async()=>{
 const opts=setup();opts.requestPlan.asset.sha256=createHash('sha256').update('asset').digest('hex')
 const result=await p4EditorPositive({...opts,phase:'synthetic'})
 assert.equal(result.saved.changed,true);assert.equal(result.saved.nativeSha256,result.saved.submittedSha256)
 assert.equal(opts.requestPlan.requests[4].options.headers['If-Match'],'"2"')
 assert(JSON.parse(opts.requestPlan.requests[4].options.body).title.endsWith('-must-not-save'))
})
for(const problem of ['stale','readback'])test('synthetic positive rejects '+problem+' and retains executed responses',async()=>{
 const opts=setup(problem);opts.requestPlan.asset.sha256=createHash('sha256').update('asset').digest('hex')
 await assert.rejects(p4EditorPositive({...opts,phase:'synthetic'}),error=>{assert.equal(error.p4Positive.checks.length,5);assert.equal(error.p4Positive.passed,false);return true})
})
test('summary preserves running and not_run as notRun',()=>assert.deepEqual(p4Summary([{status:'passed'},{status:'failed'},{status:'running'},{status:'not_run'}]),{passed:1,failed:1,skipped:0,notRun:2}))
test('P4 entry refuses synthetic transport before side effects',async()=>{
 await assert.rejects(runAmisP4({synthetic:true}),/does not accept synthetic/)
 await assert.rejects(runAmisP4({transport:{}}),/does not accept synthetic/)
})
test('synthetic no-entry permission probe actually issues native reads and changed write',async()=>{
 const paths=[],scenario={namespace:'company.amis.a',flowId:'editor',namespaceFile:'/pages/home.json'};let text='{"type":"page","title":"before"}'
 const client={async request(path,options={}){paths.push([path,options.method??'GET']);if(options.method==='POST')text=await options.body.get('fileContent').text();return new Response(path.includes('/flows/')?'{}':path.includes('/directory?')?'[]':text)}}
 const result=await p4NativePermissionControl({client,scenario});assert.equal(result.passed,true);assert.equal(paths.length,5);assert.equal(paths[3][1],'POST');assert.equal(result.submittedSha256,result.readback.sha256)
})
import {compareP4Permissions} from '../run-amis-apps-p4.mjs'
test('permission comparison normalizes public set order and preserves scopes and revisions',()=>{
 const before=[{path:'/test',status:200,value:{revision:1,supportedScopeKeys:['a','b'],items:[{scopeKeys:['a','b'],grants:[{actions:['READ','LIST'],resource:'NAMESPACE_FILE',ids:['/a','/b']}]}]}}]
 const after=structuredClone(before);after[0].value.supportedScopeKeys.reverse();after[0].value.items[0].grants[0].actions.reverse()
 const hashes=compareP4Permissions(before,after);assert.equal(hashes.beforeSha256,hashes.afterSha256)
 after[0].value.items[0].scopeKeys=['b'];assert.throws(()=>compareP4Permissions(before,after))
 after[0].value=structuredClone(before[0].value);after[0].value.revision=2;assert.throws(()=>compareP4Permissions(before,after))
})
