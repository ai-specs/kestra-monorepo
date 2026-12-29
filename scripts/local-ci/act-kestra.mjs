// Run only reviewed Kestra workflow bodies: AMIS uses Linux, Compose/upgrade use the host.
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,realpathSync,cpSync,openSync,closeSync,chmodSync,symlinkSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {verify} from './act-results.mjs'
const [checkout,cache,approved,...jobs]=process.argv.slice(2)
assert(approved?.match(/^[a-f0-9]{40}$/),'Supply the reviewed full commit SHA')
const repo=realpathSync(checkout), inputs=realpathSync(cache)
process.umask(0o077)
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim()
const json=file=>JSON.parse(readFileSync(file))
const hash=data=>createHash('sha256').update(data).digest('hex')
const wf='.github/workflows/compose-acceptance.yml'
const source=execFileSync('git',['show',approved+':'+wf],{cwd:repo,encoding:'utf8'})
assert.equal(hash(source),'6c5b023b1a74f5eed00d36c400d1ab585a72b031f6e6dae435c08dbc1c21544c','Review changed workflow before host execution')
assert.equal(git(repo,'rev-parse','HEAD'),approved,'Use the reviewed checkout')
assert.equal(git(repo,'status','--porcelain'),'','Clean checkout required')
const {parse,stringify}=createRequire(join(repo,'package.json'))('yaml')
const plan=parse(source)
const base=mkdtempSync(join(repo,'.work/act-local-'))
console.log(base)
const prepared=json(join(inputs,'runner-options.json'))
const s=prepared.selected
const lock=JSON.parse(git(repo,'show',approved+':deployment/amis-apps-release.json'))
for(const key of Object.keys(lock))assert.deepEqual(s[key],lock[key],key)
assert.equal(git(repo,'diff','--name-only',s.rootCommit,approved,'--','scripts/amis-apps-probe','scripts/prepare-amis-apps-acceptance.mjs','deployment/amis-apps-release.json'),'','Rebuild changed inputs')
for(const k of ['hostExecutable','amisJar','rbacJar','probeJar']) {
  assert(realpathSync(s[k]).startsWith(inputs+'/'))
  assert.equal(hash(readFileSync(s[k])),s[k+'Sha256'],k)
}
assert.equal(s.probeJar,prepared.probeJar)
if(jobs.some(job=>!job.startsWith('amis-'))||!jobs.length)assert.equal(json(join(repo,'.work/amis-ci-browser/node_modules/playwright/package.json')).version,'1.61.1')
assert.equal(process.versions.node.split('.')[0],'24')
assert(prepared.prepared && prepared.rootDirectory===repo)
assert.equal(realpathSync(s.amisReleaseDirectory),join(inputs,'amis-release/release'))
const names=jobs.length?jobs:['upgrade','amis-p0','amis-p1','amis-p2','amis-p3','amis-p4','compose-main','compose-security','compose-merge']
assert(names.length===new Set(names).size)
for(const name of names)assert(['upgrade','amis-p0','amis-p1','amis-p2','amis-p3','amis-p4','compose-main','compose-security','compose-merge'].includes(name),`Unknown job ${name}`)
const results={}
const workflowSha256=hash(source)
assert(!git(repo,'ls-tree','--name-only',approved,'--','.actrc','.env','.secrets','.vars','.input'),'No local act overrides in source')
for(const name of names){
 assert(['upgrade','amis-p0','amis-p1','amis-p2','amis-p3','amis-p4','compose-main','compose-security','compose-merge'].includes(name))
 // Local single-job replay drops the remote-only needs dependency: inputs
 // are host-injected and P0 regression is enforced by the reviewed SHA+results.
 const job=structuredClone(plan.jobs[name]);delete job.needs
 const dir=join(base,name)
 const clone=(from,to,sha)=>{
   git(repo,'clone','--quiet','--local','--no-hardlinks','--no-checkout',from,to)
   git(to,'checkout','-q','--detach',sha)
   git(to,'remote','set-url','origin',`https://github.com/ai-specs/${from.split('/').at(-1)}.git`)
   assert.equal(git(to,'rev-parse','HEAD'),sha)
 }
 clone(repo,dir,approved)
 if(!name.startsWith('amis-'))for(const [sub,key]of [['kestra-overlay','hostCommit'],['kestra-plugin-rbac','rbacCommit']]){
   assert.equal(git(dir,'rev-parse','HEAD:'+sub),s[key]);clone(join(repo,sub),join(dir,sub),s[key])
 }
 const work=join(dir,'.work');mkdirSync(work,{recursive:true})
 if(name.startsWith('amis-')){
   mkdirSync(join(work,'amis-p0-inputs'))
   writeFileSync(join(work,'amis-p0-inputs/runner-options.json'),JSON.stringify({...prepared,rootDirectory:dir,selected:{...s,rootCommit:approved}}),{mode:0o600})
 }else{
   cpSync(join(inputs,'public-release'),join(work,'ci'),{recursive:true})
   assert.equal(hash(readFileSync(join(work,'ci/plugin-artifact/build/libs/kestra-rbac-authorizer.jar'))),lock.rbacJarSha256)
 }
 const cacheEnv=[]
 const linux=name.startsWith('amis-')
 let platform,runnerImage
 if(linux){
   const arch=execFileSync('docker',['info','--format','{{.Architecture}}'],{encoding:'utf8'}).trim()
   platform={aarch64:'linux/arm64',arm64:'linux/arm64',x86_64:'linux/amd64',amd64:'linux/amd64'}[arch]
   assert(platform,'Unsupported Docker architecture')
   runnerImage='catthehacker/ubuntu:act-24.04'
   const tools=join(work,'locked-tools')
   execFileSync('bash',[join(dir,'scripts/ci-toolchain/extract.sh'),readFileSync(join(dir,'scripts/ci-toolchain/image.lock'),'utf8').trim(),platform,tools],{stdio:['ignore','stderr','stderr']})
   cacheEnv.push('--env','AMIS_LOCAL_TOOLS='+tools)
 }
 if(!name.startsWith('amis-')){
   const dir=join(base,'bin');mkdirSync(dir,{recursive:true})
   cpSync(new URL('./act-download.py',import.meta.url),join(dir,'gh'));chmodSync(join(dir,'gh'),0o700)
   cpSync(new URL('./act-docker.py',import.meta.url),join(dir,'docker'));chmodSync(join(dir,'docker'),0o700)
   if(!existsSync(join(dir,'docker-native')))symlinkSync(execFileSync('which',['docker'],{encoding:'utf8'}).trim(),join(dir,'docker-native'))
   cacheEnv.push('--env','LOCAL_INPUTS='+inputs,'--env','LOCAL_ARCHIVES='+realpathSync(process.env.LOCAL_ARCHIVES || base),'--env','LOCAL_GH='+execFileSync('which',['gh'],{encoding:'utf8'}).trim(),'--env','LOCAL_BIN='+dir)
 }
 // Persistence mode passthrough. Local CI defaults to the journal-only
 // checkpoint store (validated by the dual-write and journal-only full local
 // Compose runs); an explicit ACCEPTANCE_REPORT_PERSISTENCE wins, so
 // 'full-snapshot' restores the original writer for comparison or rollback.
 // Remote workflows stay on the original writer: hosted runner disks cannot
 // hold the ~45GB object peak the journal accumulates during a full run.
 if(process.env.ACCEPTANCE_CHECKPOINT_STORE!==undefined)cacheEnv.push('--env','ACCEPTANCE_CHECKPOINT_STORE=1')
 if(process.env.ACCEPTANCE_REPORT_PERSISTENCE!==undefined)cacheEnv.push('--env','ACCEPTANCE_REPORT_PERSISTENCE='+(process.env.ACCEPTANCE_REPORT_PERSISTENCE==='checkpoint-store'?'checkpoint-store':'full-snapshot'))
 else cacheEnv.push('--env','ACCEPTANCE_REPORT_PERSISTENCE=checkpoint-store')
 const remoteOnly=[], adapted=[]
 const steps=[]
 for(const step of job.steps){
  const title=step.name||step.uses
  if(name==='compose-merge' && title==='Download the sharded acceptance reports'){
   assert(process.env.LOCAL_MAIN_REPORT&&process.env.LOCAL_SECURITY_REPORT,'local merge needs both shard report paths')
   delete step.uses;delete step.with
   step.run='mkdir -p "$LOCAL_DIR/.work/shards/compose-main-report/application-projects" "$LOCAL_DIR/.work/shards/compose-security-report/application-projects"\ncp "$LOCAL_MAIN_REPORT" "$LOCAL_DIR/.work/shards/compose-main-report/application-projects/report.json"\ncp "$LOCAL_SECURITY_REPORT" "$LOCAL_DIR/.work/shards/compose-security-report/application-projects/report.json"'
   adapted.push(title)
  }
  if(step.uses)assert(/^actions\/(checkout|setup-java|setup-node|cache\/(?:restore|save)|upload-artifact|download-artifact)@v4$/.test(step.uses))
  if(['actions/upload-artifact@v4','actions/download-artifact@v4','actions/cache/restore@v4','actions/cache/save@v4'].includes(step.uses) || /^(Checkout private|Authenticate )/.test(title)){
   remoteOnly.push(title);continue
  }
  if(step.uses || /^(Install fixed Chromium driver|Select and download independently|Prepare formal plugin Actions)/.test(title)){
   adapted.push(title);continue
  }
  if(title==='Install CI headless browser'){
   step.run=`echo "NODE_PATH=$LOCAL_REPO/.work/amis-ci-browser/node_modules" >> "$GITHUB_ENV"`;adapted.push(title)
  }
  if(title==='Install pinned composition YAML reader'){step.run='npm ci --offline --ignore-scripts --no-audit --no-fund';adapted.push(title)}
  if(title.startsWith('Collect diagnostics')){step.run=step.run.replace('docker logout ghcr.io','');remoteOnly.push('docker logout ghcr.io')}
  if((name==='compose-main'||name==='compose-security') && title.startsWith('Execute new-install') && process.env.LOCAL_COMPOSE_PORT){
   const port=Number(process.env.LOCAL_COMPOSE_PORT)
   assert(Number.isInteger(port)&&port>1024&&port<=65533&&![18139,18199].some(p=>p>=port&&p<=port+2),'Invalid or overlapping Compose port range')
   const cmd='blackbox-application-projects.mjs --run'
   assert(step.run.includes(cmd))
   step.run=step.run.replace(cmd,`${cmd} --port ${port}`)
   adapted.push(`Compose ports ${port}-${port+2}`)
  }
  delete step.env?.GH_TOKEN
  step.run='cd "$LOCAL_DIR"\nexport GITHUB_WORKSPACE="$LOCAL_DIR"\n'+step.run
  if(!name.startsWith('amis-'))step.run='export PATH="$LOCAL_BIN:$PATH"\n'+step.run
  step.run='export TMPDIR="$LOCAL_DIR/.work"\n'+step.run
  steps.push(step)
 }
 if(job.env){delete job.env.GH_TOKEN;if(job.env.ADMIN_UI_REPORT_DIR)job.env.ADMIN_UI_REPORT_DIR=join(work,'admin-ui')}
 job.steps=steps
 const yaml=join(base,name+'.yml');writeFileSync(yaml,stringify({name:'Local '+name,on:'push',jobs:{[name]:job}},{lineWidth:0}))
 assert(steps.some(step=>step.run.includes({'compose-main':'blackbox-application-projects.mjs --run','compose-security':'blackbox-application-projects.mjs --run','compose-merge':'merge-application-project-section-reports.mjs',upgrade:'upstream-upgrade-rehearsal.mjs --run','amis-p0':'run-amis-apps-p0.mjs','amis-p1':'run-amis-apps-p1.mjs','amis-p2':'run-amis-apps-p2.mjs','amis-p3':'run-amis-apps-p3.mjs','amis-p4':'run-amis-apps-p4.mjs'}[name])))
 const fd=openSync(join(base,name+'.log'),'wx',0o600)
 const [runner,...args]=process.platform==='darwin'?['/usr/bin/caffeinate','-i','act']:['act']
 const executor=linux?['-P','ubuntu-24.04='+runnerImage,'--container-architecture',platform,'--network','host','--pull=false',
   '--container-options',`--mount type=bind,source=${dir},target=${dir} --mount type=bind,source=${inputs},target=${inputs},readonly`]:['-P','ubuntu-24.04=-self-hosted']
 // act mounts its own cwd. Keep it distinct from the explicit Linux checkout mount.
 const shardEnv=[]
 for(const key of ['LOCAL_MAIN_REPORT','LOCAL_SECURITY_REPORT'])if(process.env[key]){shardEnv.push('--env',key+'='+process.env[key])}
 const proc=spawnSync(runner,[...args,'push','-W',yaml,...executor,'--no-cache-server','--secret-file','/dev/null','--env-file','/dev/null','--var-file','/dev/null',...cacheEnv,...shardEnv,'--env','LOCAL_DIR='+dir,'--env','LOCAL_REPO='+repo,'--rm'],{cwd:linux?base:dir,stdio:['ignore',fd,fd],env:{PATH:process.env.PATH,HOME:process.env.HOME,LANG:'en_US.UTF-8'}})
 closeSync(fd)
 let verified=false
 if(proc.status===0){
   try {verify(dir,name,approved,lock); verified=true}
   catch {console.error(name,'report verification failed; check local artifacts')}
 }
 results[name]={status:proc.status,remoteOnly,adapted,verified}
 console.log(name,verified?'已通过':'未取得通过证据', '远端专属（不计分）:',remoteOnly.length)
 writeFileSync(join(base,'results.json'),JSON.stringify({approved,workflowSha256,results},null,2))
 if(!verified)process.exitCode=1
}
