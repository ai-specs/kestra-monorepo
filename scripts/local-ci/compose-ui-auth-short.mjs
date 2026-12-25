import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {readFileSync,mkdirSync,mkdtempSync,cpSync,writeFileSync,symlinkSync,chmodSync,realpathSync,rmSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {parse,stringify} from 'yaml'
const profile=process.argv[2]??'ui-auth'
assert(['ui-auth','subject-revoke'].includes(profile))
const root=process.cwd(),git=(cwd,...a)=>execFileSync('git',a,{cwd,encoding:'utf8'}).trim()
assert.equal(git(root,'branch','--show-current'),'main');assert.equal(git(root,'status','--porcelain'),'')
const sha=git(root,'rev-parse','HEAD'),inputs=realpathSync(process.env.LOCAL_INPUTS??'.work/local-ci-inputs')
const options=JSON.parse(readFileSync(join(inputs,'runner-options.json'))),lock=JSON.parse(readFileSync('deployment/amis-apps-release.json'))
for(const key of Object.keys(lock))assert.deepEqual(options.selected[key],lock[key],key)
const area=mkdtempSync(resolve('.work/compose-ui-auth-act.')),src=join(area,'src'),bin=join(area,'bin')
const clone=(from,to,commit)=>{git(root,'clone','--quiet','--local','--no-hardlinks',from,to);git(to,'checkout','--quiet','--detach',commit)}
clone(root,src,sha)
for(const name of ['kestra-overlay','kestra-plugin-rbac'])clone(join(root,name),join(src,name),git(src,'rev-parse','HEAD:'+name))
mkdirSync(join(src,'.work'),{recursive:true});cpSync(join(inputs,'public-release'),join(src,'.work/ci'),{recursive:true});symlinkSync(join(root,'node_modules'),join(src,'node_modules'))
// Prove this prerequisite is reconstructed, rather than inherited from cached inputs.
rmSync(join(src,'.work/ci/image'),{force:true})
// The formal selector does not emit this preparation-only convenience file.
rmSync(join(src,'.work/ci/release-selection.json'),{force:true})
mkdirSync(bin);for(const [from,to]of [['act-download.py','gh'],['act-docker.py','docker']]){cpSync(join(root,'scripts/local-ci',from),join(bin,to));chmodSync(join(bin,to),0o700)}
symlinkSync(execFileSync('which',['docker'],{encoding:'utf8'}).trim(),join(bin,'docker-native'))
const env={COMPOSE_SHORT_PROFILE:profile,LOCAL_INPUTS:inputs,LOCAL_ARCHIVES:resolve(process.env.LOCAL_ARCHIVES??'.work/local-ci-archives'),LOCAL_GH:execFileSync('which',['gh'],{encoding:'utf8'}).trim(),NODE_PATH:join(root,'.work/amis-ci-browser/node_modules'),PATH:bin+':'+process.env.PATH,TMPDIR:join(src,'.work')}
const steps=[{name:'Prepare verified immutable image input',run:`cd '${src}'\nnode scripts/prepare-compose-ui-auth-image.mjs .work/ci`},{name:'Run production UI auth navigation only',run:`cd '${src}'\nnode scripts/run-compose-ui-auth-short.mjs .work/ci`},{name:'Stage bounded diagnostic evidence',if:'always()',run:`cd '${src}'\nnode scripts/stage-compose-ui-auth-short.mjs`}]
writeFileSync(join(area,'local.yml'),stringify({name:'Local production UI auth short',on:'push',jobs:{diagnostic:{'runs-on':'ubuntu-24.04','timeout-minutes':15,env,steps}}},{lineWidth:0}))
console.log(JSON.stringify({sha,evidence:area}))
const run=spawnSync('act',['push','-W',join(area,'local.yml'),'-P','ubuntu-24.04=-self-hosted','--secret-file','/dev/null','--env-file','/dev/null','--var-file','/dev/null','--no-cache-server'],{cwd:src,encoding:'utf8',timeout:15*60*1000,maxBuffer:16*1024*1024})
writeFileSync(join(area,'act.log'),String(run.stdout??'')+String(run.stderr??''))
console.log(String(run.stdout??'').slice(-3500));console.error(String(run.stderr??'').slice(-1500))
assert.equal(git(root,'rev-parse','HEAD'),sha)
assert.equal(run.status,0,'Production UI auth short failed; retained evidence: '+area)
const report=JSON.parse(readFileSync(join(src,'.work/ui-auth-short-public/report.json')))
assert.equal(report.inputs.rootCommit,sha);assert.equal((profile==='ui-auth'?report.fragments.uiAuthDiagnostic:report.fragments.subjectRevokeDiagnostic.diagnostic).completed,true)
assert.equal(report.resources.cleaned,true);assert.equal(report.completed,false)
console.log(JSON.stringify({sha,evidence:area,scope:profile==='ui-auth'?'production-ui-auth-only':'rest-subject-revoke-only',passed:true,formalComposePassed:false}))
