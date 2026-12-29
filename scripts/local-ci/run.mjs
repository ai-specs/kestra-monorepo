import {spawn,execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,rmSync,realpathSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {verify} from './act-results.mjs'
const repo=process.cwd(), git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
const head=git('rev-parse','HEAD'), jobs=['amis-p0','amis-p1','amis-p2','amis-p3','amis-p4','upgrade','compose-main','compose-security','compose-merge']
const mode=process.argv[2]??'all'
assert([...jobs,'all','resume','status','push'].includes(mode))
const root=resolve('.work/local-ci',head), file=join(root,'results.json')
const json=p=>JSON.parse(readFileSync(p))
const workflowSha256=createHash('sha256').update(readFileSync('.github/workflows/compose-acceptance.yml')).digest('hex')
let state,results
function load(){
 state=existsSync(file)?json(file):{approved:head,workflowSha256,results:{}}
 assert(state.approved===head && workflowSha256===state.workflowSha256)
 results=state.results
}
const save=()=>{writeFileSync(file+'.tmp',JSON.stringify(state,null,2));renameSync(file+'.tmp',file)}
const lock=resolve('.work/local-ci/active')
if(mode==='status'){
 load()
 console.log(file,existsSync(lock)?'执行锁存在':'未锁定')
 for(const name of jobs) console.log(name,results[name]??'未运行')
 process.exit(!existsSync(lock)&&jobs.every(reusable)?0:1)
}
assert.equal(git('status','--porcelain'),'','需要干净的候选提交')
mkdirSync(root,{recursive:true})
mkdirSync(lock)
function reusable(name){
 const r=results[name]
 if(!r?.verified || r.status!==0)return false
 try{verify(join(r.dir,name),name,head,json('deployment/amis-apps-release.json'));return true}
 catch{console.error(name,'不能复用报告');return false}
}
async function run(name,inputs){
 if(name==='compose-merge'){
  const main=results['compose-main'],security=results['compose-security']
  assert(main?.verified&&security?.verified,'本地合并作业需要两个分片作业先通过')
  process.env.LOCAL_MAIN_REPORT=join(main.dir,'compose-main','.work/ci/application-projects/report.json')
  process.env.LOCAL_SECURITY_REPORT=join(security.dir,'compose-security','.work/ci/application-projects/report.json')
 }
 const r=results[name]={started:new Date().toISOString(),verified:false}
 save()
 const child=spawn(process.execPath,[fileURLToPath(new URL('act-kestra.mjs',import.meta.url)),repo,inputs,head,name],{stdio:['ignore','pipe','inherit']})
 let output=''
 child.stdout.on('data',chunk=>{
  output+=chunk; process.stdout.write(chunk)
  if(!r.dir && output.includes('\n')){r.dir=output.split('\n')[0];save()}
 })
 const status=await new Promise(resolve=>{child.on('error',()=>resolve(null));child.on('close',resolve)})
 r.dir=output.split('\n')[0];r.status=status;r.finished=new Date().toISOString()
 r.seconds=(Date.parse(r.finished)-Date.parse(r.started))/1000
 if(status===0){
  const report=json(join(r.dir,'results.json'))
  assert(report.approved===head && report.workflowSha256===workflowSha256)
  Object.assign(r,report.results[name])
 }
 save()
 if(!r.verified)process.exitCode=1
}
try{
 load()
 if(mode==='push'){
  assert(jobs.every(reusable),'必须先通过全部本地验收作业')
  execFileSync('python3',['scripts/local-ci/push_kestra.py',repo,'--local',file,'--push'],{stdio:'inherit'})
 }else{
  const inputs=realpathSync(process.env.LOCAL_INPUTS||'.work/local-ci-inputs')
  if(existsSync('.work/local-ci-archives'))process.env.LOCAL_ARCHIVES??=resolve('.work/local-ci-archives')
  const queue=jobs.filter(n=>mode==='all'||mode===n||(mode==='resume'&&!reusable(n)))
  const count=Number(process.env.LOCAL_JOBS??3)
  assert([1,2,3].includes(count))
  for(const n of queue)results[n]={verified:false,status:null}
  save()
  // Local resource guard: each AMIS stage runs a full JVM+PostgreSQL+
  // Chromium stack in its own Linux container; two of them on one host
  // miss editor readiness timeouts (measured). AMIS jobs therefore share
  // one serial chain while the host-side upgrade+compose chain runs in
  // parallel: the measured onboarding restart counters fail when an AMIS
  // container overlaps the compose stack on this hardware.
  const chain={amis:Promise.resolve(),host:Promise.resolve()}
  const enqueue=n=>{
   const lane=n.startsWith('amis-')?'amis':'host' // compose-main→security→merge keep queue order on the host lane
   const p=chain[lane].then(()=>run(n,inputs))
   chain[lane]=p.catch(()=>{})
   return p
  }
  await Promise.all(Array.from({length:count},async()=>{
   while(queue.length){try{await enqueue(queue.shift())}catch(e){console.error(e);process.exitCode=1}}
  }))
  assert.equal(git('rev-parse','HEAD'),head)
 }
}finally{rmSync(lock,{recursive:true})}
