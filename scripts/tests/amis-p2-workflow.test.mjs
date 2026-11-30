// Workflow option generation only. No production run, identity or Docker is used.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync,statSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
const root=resolve('.'),text=readFileSync('.github/workflows/compose-acceptance.yml','utf8')
const match=/<<'AMIS_P2_OPTIONS_JS'\n([\s\S]*?)\n\s*AMIS_P2_OPTIONS_JS/.exec(text)
assert(match)
const code=match[1].split('\n').map(line=>line.slice(10)).join('\n')
function setup(t,stage) {
 mkdirSync('.work',{recursive:true})
 const area=mkdtempSync(resolve('.work/p2-workflow-synthetic-'))
 t.after(()=>rmSync(area,{recursive:true,force:true}))
 const path='.work/amis-ci-browser/node_modules/playwright'
 mkdirSync(join(area,path),{recursive:true});writeFileSync(join(area,path,'index.mjs'),'// synthetic module path only')
 mkdirSync(join(area,'.work/amis-p0-inputs'))
 const prepared={prepared:true,selected:{stage,synthetic:'formal-reader-is-not-executed-here'},probeJar:'/synthetic/probe.jar'}
 writeFileSync(join(area,'.work/amis-p0-inputs/runner-options.json'),JSON.stringify(prepared))
 const output=join(area,'github-output');writeFileSync(output,'')
 return {area,prepared,output,run:()=>execFileSync('node',['--input-type=module','-e',code],{cwd:area,env:{...process.env,GITHUB_OUTPUT:output},stdio:'pipe'})}
}

test('P2 exact same formal release follows P0 and P1 without a second PostgreSQL',t=>{
 const f=setup(t,'P2');f.run();const path=join(f.area,'.work/amis-p2-run-options.json'),options=JSON.parse(readFileSync(path))
 assert.deepEqual(options.selected,f.prepared.selected);assert.equal(options.probeJar,f.prepared.probeJar);assert.equal(statSync(path).mode&0o777,0o600)
 assert.equal(readFileSync(f.output,'utf8'),'required=true\n');assert(text.indexOf('Execute real AMIS P1 production A B matrix')<text.indexOf('Execute real AMIS P2 A B matrix'))
 const upload=text.slice(text.indexOf('      - name: Upload isolated P2 production evidence'),text.indexOf('      - name: Stage only sanitized AMIS evidence'))
 assert(upload.includes('include-hidden-files: true')&&upload.includes('if-no-files-found: error'));assert(upload.includes('path: .work/amis-p2-public/'));assert(!upload.includes('**'))
})
for(const stage of ['P0','P1'])test('earlier '+stage+' stage creates no P2 evidence claim',t=>{const f=setup(t,stage);f.run();assert(!existsSync(join(f.area,'.work/amis-p2-run-options.json')));assert.equal(readFileSync(f.output,'utf8'),'')})
test('P3 retains the complete P2 production regression',t=>{const f=setup(t,'P3');f.run();const options=JSON.parse(readFileSync(join(f.area,'.work/amis-p2-run-options.json')));assert.deepEqual(options.selected,f.prepared.selected);assert.equal(readFileSync(f.output,'utf8'),'required=true\n')})
test('unknown stage fails before P2 private options',t=>{const f=setup(t,'unknown');assert.throws(f.run);assert(!existsSync(join(f.area,'.work/amis-p2-run-options.json')))})
