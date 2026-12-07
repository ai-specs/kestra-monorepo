import assert from 'node:assert/strict'
import {readFileSync,realpathSync,lstatSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {parsePublishedFlow} from './published-flow-yaml.mjs'

const namespacePattern=/^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/
const itemPattern=/^[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
/** Consume the immutable artifact only; namespace relocation is explicit per source namespace. */
export function loadAmisP2Examples(releaseDirectory,namespaceMap) {
  assert(namespaceMap&&typeof namespaceMap==='object'&&!Array.isArray(namespaceMap))
  const root=realpathSync(releaseDirectory)
  const provenance=JSON.parse(readFileSync(resolve(root,'release-provenance.json')))
  const load=path=>{
    assert(typeof path==='string'&&/^examples\/p2\/[a-z0-9.-]+\.(?:json|yaml|html)$/.test(path),'Exact published P2 example required')
    let ancestor=root
    for(const part of path.split('/')) {
      ancestor=resolve(ancestor,part)
      assert(!lstatSync(ancestor).isSymbolicLink(),'Published example must not traverse a symlink')
    }
    const file=resolve(root,path),actual=realpathSync(file)
    assert(actual.startsWith(root+sep)&&!lstatSync(file).isSymbolicLink()&&lstatSync(file).isFile(),'Published example must be a regular file')
    const bytes=readFileSync(file)
    assert.match(provenance.files?.[path]??'',/^[a-f0-9]{64}$/)
    assert.equal(hash(bytes),provenance.files[path],'Published P2 example hash differs')
    if(path.endsWith('.html'))return bytes.toString('utf8')
    return path.endsWith('.yaml')?parsePublishedFlow(bytes):JSON.parse(bytes)
  }
  const manifest=load('examples/p2/scenarios.json')
  assert.equal(manifest.schemaVersion,1)
  assert(Array.isArray(manifest.scenarios)&&manifest.scenarios.length>0)
  const seen=new Set(),tuples=new Set()
  const scenarios=manifest.scenarios.map(item=>{
    assert.match(item.id,/^[a-z0-9][a-z0-9-]*$/);assert(!seen.has(item.id),'Duplicate P2 scenario');seen.add(item.id)
    assert.match(item.namespace,namespacePattern)
    const namespace=namespaceMap[item.namespace];assert.match(namespace??'',namespacePattern,'Explicit namespace relocation required')
    assert.match(item.flowId,/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/)
    const tuple=namespace+'/'+item.flowId;assert(!tuples.has(tuple),'Relocated P2 Flow collision');tuples.add(tuple)
    const flow=load(item.flow);assert.equal(flow.namespace,item.namespace);assert.equal(flow.id,item.flowId)
    assert(Array.isArray(item.pages)&&item.pages.length>0&&Array.isArray(item.apis)&&item.apis.length>0)
    const pageTriggers=flow.triggers?.filter(t=>t.type==='io.kestra.plugin.amis.apps.PageTrigger')??[]
    const apiTriggers=flow.triggers?.filter(t=>t.type==='io.kestra.plugin.amis.apps.ApiTrigger')??[]
    assert.equal(pageTriggers.length,item.pages.length);assert.equal(apiTriggers.length,item.apis.length)
    const pageIds=new Set(),apiIds=new Set(),filePaths=new Set(),htmlPaths=new Set()
    const pages=item.pages.map(page=>{
      assert.match(page.pageId,itemPattern);assert(!pageIds.has(page.pageId),'Duplicate published page');pageIds.add(page.pageId)
      assert.match(page.namespaceFile,/^\/p2\/[a-z0-9.-]+\.json$/)
      assert.match(page.htmlNamespaceFile,/^\/p2\/[a-z0-9.-]+\.html$/)
      assert(!filePaths.has(page.namespaceFile),'Ambiguous schema destination');filePaths.add(page.namespaceFile)
      assert(!htmlPaths.has(page.htmlNamespaceFile),'Ambiguous HTML destination');htmlPaths.add(page.htmlNamespaceFile)
      const schema=load(page.schema);assert.equal(schema.type,'page')
      const html=load(page.html);assert.match(html,/<html/)
      const declarations=pageTriggers.filter(t=>t.pageId===page.pageId);assert.equal(declarations.length,1)
      assert.equal(declarations[0].html,'nsfile://'+page.htmlNamespaceFile)
      return {...structuredClone(page),schema,html,source:{schemaPath:page.schema,schemaSha256:provenance.files[page.schema],htmlPath:page.html,htmlSha256:provenance.files[page.html]}}
    })
    for(const api of item.apis) {
      assert.match(api.apiId,itemPattern);assert(!apiIds.has(api.apiId),'Duplicate published API');apiIds.add(api.apiId)
      const declarations=apiTriggers.filter(t=>t.apiId===api.apiId);assert.equal(declarations.length,1)
      assert.equal(declarations[0].id,api.triggerId);assert.equal(declarations[0].resultOutput??'response',api.resultOutput)
      assert(flow.outputs?.some(o=>o.id===api.resultOutput),'Published output declaration absent')
    }
    return {...structuredClone(item),namespace,flow:{...structuredClone(flow),namespace},pages,source:{flowPath:item.flow,flowSha256:provenance.files[item.flow]}}
  })
  return {schemaVersion:1,scenarios,manifestSha256:provenance.files['examples/p2/scenarios.json']}
}

export async function seedAmisP2Examples(client,examples) {
  const observations=[]
  for(const item of examples.scenarios) {
    const pages=[]
    for(const page of item.pages) {
      for(const [file,bytes,type,name] of [[page.htmlNamespaceFile,page.html,'text/html','page.html'],[page.namespaceFile,JSON.stringify(page.schema),'application/json','schema.json']]) {
        const path='/api/v1/main/namespaces/'+item.namespace+'/files?'+new URLSearchParams({path:file})
        const body=new FormData();body.append('fileContent',new Blob([bytes],{type}),name)
        const written=await client.request(path,{method:'POST',body});assert.equal(written.status,200);await written.body?.cancel()
        const readback=await client.request(path);assert.equal(readback.status,200);assert.equal(await readback.text(),bytes)
      }
      pages.push({pageId:page.pageId,namespaceFile:page.namespaceFile,htmlNamespaceFile:page.htmlNamespaceFile,source:page.source,readback:true})
    }
    const response=await client.request('/api/v1/main/flows',{method:'POST',headers:{'Content-Type':'application/x-yaml'},body:JSON.stringify(item.flow)})
    assert.equal(response.status,200,'P2 example must pass actual host validation')
    const flow=await response.json();assert.equal(flow.namespace,item.namespace);assert.equal(flow.id,item.flowId)
    assert(Number.isSafeInteger(flow.revision)&&flow.revision>0,'Saved Flow revision absent')
    observations.push({id:item.id,namespace:item.namespace,flowId:item.flowId,revision:flow.revision,pages,apis:item.apis,source:item.source})
  }
  return observations
}
