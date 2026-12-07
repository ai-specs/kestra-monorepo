import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,symlinkSync,renameSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {loadAmisP2Examples,seedAmisP2Examples} from '../amis-apps-p2-fixture.mjs'
// Explicitly synthetic artifacts exercise the consumer; they are never publication evidence.
function artifact(mutate=()=>{}) {
 const root=mkdtempSync(join(tmpdir(),'amis-p2-consumer-test-'))
 const scenario={id:'multi-app',namespace:'company.p2',flowId:'multi-app',flow:'examples/p2/multi-app.yaml',pages:['home','detail'].map(pageId=>({pageId,namespaceFile:'/p2/'+pageId+'.json',schema:'examples/p2/'+pageId+'.json',htmlNamespaceFile:'/p2/'+pageId+'.html',html:'examples/p2/'+pageId+'.html'})),apis:['alpha','beta'].map(apiId=>({apiId,triggerId:'invoke'+apiId,resultOutput:apiId+'Response'}))}
 const flow={namespace:scenario.namespace,id:scenario.flowId,triggers:[...scenario.pages.map(p=>({type:'io.kestra.plugin.amis.apps.PageTrigger',id:'page'+p.pageId,pageId:p.pageId,html:'nsfile://'+p.htmlNamespaceFile})),...scenario.apis.map(a=>({type:'io.kestra.plugin.amis.apps.ApiTrigger',id:a.triggerId,apiId:a.apiId,resultOutput:a.resultOutput}))],outputs:scenario.apis.map(a=>({id:a.resultOutput,type:'JSON',value:'{{ outputs.responseValue.value }}'}))}
 const files={'examples/p2/scenarios.json':{schemaVersion:1,scenarios:[scenario]},'examples/p2/multi-app.yaml':flow,'examples/p2/home.json':{type:'page',title:'Home'},'examples/p2/detail.json':{type:'page',title:'Detail'},'examples/p2/home.html':'<html><body>home</body></html>','examples/p2/detail.html':'<html><body>detail</body></html>'}
 mutate({files,scenario,flow})
 mkdirSync(join(root,'examples/p2'),{recursive:true});const provenance={files:{}}
 for(const[path,value]of Object.entries(files)){const bytes=typeof value==='string'?value:JSON.stringify(value);writeFileSync(join(root,path),bytes);provenance.files[path]=createHash('sha256').update(bytes).digest('hex')}
 writeFileSync(join(root,'release-provenance.json'),JSON.stringify(provenance))
 return root
}
function withArtifact(mutate,run){const dir=artifact(mutate);try{return run(dir)}finally{rmSync(dir,{recursive:true,force:true})}}
const relocation={'company.p2':'company.amis.a'}
test('published same-Flow pages and API outputs retain separate exact source bindings',()=>withArtifact(()=>{},dir=>{
 const result=loadAmisP2Examples(dir,relocation),item=result.scenarios[0]
 assert.equal(item.namespace,'company.amis.a');assert.equal(item.flow.namespace,'company.amis.a')
 assert.deepEqual(item.pages.map(p=>p.schema.title),['Home','Detail']);assert.deepEqual(item.apis.map(a=>a.resultOutput),['alphaResponse','betaResponse'])
 assert.notEqual(item.pages[0].source.schemaSha256,item.pages[1].source.schemaSha256)
}))
for(const[name,mutate,pattern]of[
 ['undeclared-page',({scenario})=>scenario.pages[0].pageId='fake',/length|1/],
 ['wrong-schema-path',({flow})=>flow.triggers[0].html='nsfile:///p2/other.html',/equal/],
 ['wrong-trigger-binding',({scenario})=>scenario.apis[0].triggerId='invokeBeta',/equal/],
 ['wrong-output-binding',({scenario})=>scenario.apis[0].resultOutput='betaResponse',/equal/],
 ['missing-output',({flow})=>flow.outputs.pop(),/output declaration/],
 ['duplicate-page',({scenario})=>scenario.pages[1].pageId='home',/Duplicate/],
 ['duplicate-api',({scenario})=>scenario.apis[1].apiId='alpha',/Duplicate/],
 ['schema-destination-collision',({scenario})=>scenario.pages[1].namespaceFile=scenario.pages[0].namespaceFile,/Ambiguous/],
 ['html-destination-collision',({scenario})=>scenario.pages[1].htmlNamespaceFile=scenario.pages[0].htmlNamespaceFile,/Ambiguous/],
 ['extra-trigger',({flow})=>flow.triggers.push({...flow.triggers[0],id:'extra'}),/equal/],
 ['manifest-escape',({scenario})=>scenario.flow='../sibling.yaml',/Exact published/],
 ['invalid-schema-root',({files})=>files['examples/p2/home.json'].type='service',/equal/],
 ['relocated-flow-collision',({files,scenario})=>files['examples/p2/scenarios.json'].scenarios.push({...scenario,id:'second'}),/collision/]
])test('formal consumer rejects '+name,()=>withArtifact(mutate,dir=>assert.throws(()=>loadAmisP2Examples(dir,relocation),pattern)))
test('artifact content changes fail despite unchanged metadata',()=>withArtifact(()=>{},dir=>{
 writeFileSync(join(dir,'examples/p2/home.json'),'{"type":"page","title":"tampered"}')
 assert.throws(()=>loadAmisP2Examples(dir,relocation),/hash differs/)
}))
test('explicit relocation cannot default to source namespace',()=>withArtifact(()=>{},dir=>assert.throws(()=>loadAmisP2Examples(dir,{}),/relocation/)))
test('symlink input cannot substitute a hash-valid adjacent source',()=>withArtifact(()=>{},dir=>{
 const original=join(dir,'examples/p2/home.json'),adjacent=join(dir,'other.json');writeFileSync(adjacent,'{"type":"page","title":"Home"}');rmSync(original);symlinkSync(adjacent,original)
 assert.throws(()=>loadAmisP2Examples(dir,relocation),/symlink|regular file/)
}))
test('hash-valid example directory cannot be substituted through an ancestor symlink',()=>withArtifact(()=>{},dir=>{
 renameSync(join(dir,'examples/p2'),join(dir,'saved-p2'))
 symlinkSync(join(dir,'saved-p2'),join(dir,'examples/p2'))
 assert.throws(()=>loadAmisP2Examples(dir,relocation),/symlink/)
}))
test('seeding requires real saved content and revision, not only successful status',async()=>{
 const dir=artifact();try{
  const examples=loadAmisP2Examples(dir,relocation);let requests=0
  const client={request:async(path,{method}={})=>{requests++;return new Response(JSON.stringify(method==='POST'?{}:{type:'page',title:'WRONG'}),{status:200})}}
  await assert.rejects(seedAmisP2Examples(client,examples),/equal/);assert.equal(requests,2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
