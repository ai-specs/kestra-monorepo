#!/usr/bin/env node
import {validateAmisReleaseExpected} from './amis-apps-release.mjs'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash,randomUUID} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,lstatSync,realpathSync} from 'node:fs'
import {dirname,join,resolve,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {download as downloadOci} from './amis-apps-oci.mjs'
import {download as downloadActions} from './amis-apps-actions.mjs'
import {download as downloadReleases} from './amis-apps-releases.mjs'
import {validateReleaseLocator} from './plugin-release.mjs'
import {artifactRunner, validateArtifactLocator} from './plugin-actions-artifact.mjs'

const repository=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const execute=promisify(execFile),hex=/^[a-f0-9]{64}$/,commit=/^[a-f0-9]{40}$/
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const defaultRunner=(command,args,{cwd,env}={})=>command==='gh'?artifactRunner(command,args):execute(command,args,{cwd,env:{...process.env,...env},encoding:'buffer',timeout:1200000,maxBuffer:512*1024*1024})
function safeProbeFailure(error) {
  const scrub=value=>{
    const text=Buffer.isBuffer(value)?value.toString('utf8'):typeof value==='string'?value:''
    return text.replace(/\x1b\[[0-9;]*[A-Za-z]/g,'')
      .replace(/Bearer\s+[^\s"']+/gi,'Bearer [REDACTED]')
      .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[REDACTED-JWT]')
      .replace(/(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)/g,'[REDACTED-TOKEN]')
      .replace(/((?:password|client[_-]?secret|access[_-]?token|refresh[_-]?token|id[_-]?token|csrf[_-]?token|authorization|cookie|secret|token)["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;]+)/gi,'$1[REDACTED]')
      .replace(/https?:\/\/[^\s/@]+:[^\s/@]+@/g,'https://[REDACTED]@')
      .slice(0,65536)
  }
  const exit=Number.isInteger(error?.code)?error.code:Number.isInteger(error?.status)?error.status:null
  const signal=['SIGTERM','SIGKILL','SIGABRT','SIGINT','SIGSEGV'].includes(error?.signal)?error.signal:null
  const category=error?.code==='ETIMEDOUT'||error?.killed===true?'timeout':error instanceof assert.AssertionError?'validation':exit!==null?'process-exit':signal?'process-signal':'external-command'
  return {schemaVersion:1,stage:'compile-root-probe',category,exit,signal,stdout:scrub(error?.stdout),stderr:scrub(error?.stderr),scope:'Known probe compilation command output only; no environment, command line or arbitrary exception message'}
}
const repositories={hostCommit:'kestra-overlay',amisCommit:'kestra-plugin-amis-apps',rbacCommit:'kestra-plugin-rbac'}
const fields=['stage','hostCommit','amisCommit','rbacCommit','hostImage','hostExecutableSha256','amisJarSha256','rbacJarSha256','expectedJavaTests']
function regular(path) {
  const stat=lstatSync(path)
  assert(stat.isFile()&&!stat.isSymbolicLink()&&realpathSync(path)===path,'Regular file without symlink ancestry required: '+path)
  return readFileSync(path)
}
function json(path){return JSON.parse(regular(path).toString('utf8'))}
function selectionValue(value) {
  assert(value&&typeof value==='object'&&!Array.isArray(value),'Selection object required')
  const deliveryFields=value.amisRelease?['amisRelease','rbacRelease']:[value.amisArtifact?'amisArtifact':'amisArtifactImage']
  assert.deepEqual(Object.keys(value).sort(),[...fields,...deliveryFields,...(['P2','P3'].includes(value.stage)?['uiUnitTests']:[])].sort(),'Exact selection fields required')
  validateAmisReleaseExpected({stage:value.stage,expectedTests:value.expectedJavaTests,...(['P2','P3'].includes(value.stage)?{uiUnitTests:value.uiUnitTests}:{})})
  for(const key of Object.keys(repositories))assert(commit.test(value[key]),'Invalid selection commit: '+key)
  for(const key of ['hostExecutableSha256','amisJarSha256','rbacJarSha256'])assert(hex.test(value[key]),'Invalid selection hash: '+key)
  assert.match(value.hostImage,/^ghcr\.io\/ai-specs\/kestra-overlay@sha256:[a-f0-9]{64}$/)
  if(value.amisRelease){
    for(const [key,source,jar]of [['amisRelease','amisCommit','amisJarSha256'],['rbacRelease','rbacCommit','rbacJarSha256']]){
      validateReleaseLocator(value[key])
      assert.equal(value[key].tagName,'commit-'+value[source])
      assert.equal(value[key].assets.jar.digest,'sha256:'+value[jar])
    }
  }
  else if(value.amisArtifact){validateArtifactLocator(value.amisArtifact);assert.equal(value.amisArtifact.name,'kestra-amis-apps')}
  else assert.match(value.amisArtifactImage,/^ghcr\.io\/ai-specs\/kestra-plugin-amis-apps-artifact@sha256:[a-f0-9]{64}$/)
  assert(Number.isSafeInteger(value.expectedJavaTests)&&value.expectedJavaTests>0,'Exact positive Java test count required')
  return structuredClone(value)
}

/** Preparation only; never starts a container or executes business acceptance.
 * options: {directory: NEW absolute root .work child, selectionFile?: path}.
 * selectionFile defaults to deployment/amis-apps-release.json; selection may be
 * supplied directly for programmatic callers/tests. Never reads .env or adjacent
 * submodule sources. Public checkouts and pinned consumer scripts live in the new area.
 * downloadAmis is a synthetic unit seam. Releases are the permanent channel;
 * Actions and OCI remain for explicit historical selections, without fallback.
 * runner(command,argv,{cwd?,env?}) receives argv, never shell command text.
 */
export async function prepareAmisAppsAcceptance(options,{runner=defaultRunner,downloadAmis,compilerJar=runner===defaultRunner ? process.env.AMIS_PROBE_COMPILER_JAR : undefined}={}) {
  assert(options&&typeof options.directory==='string','New output directory required')
  assert(!options.selection||!options.selectionFile,'Choose selection or selectionFile')
  const selection=selectionValue(options.selection??json(resolve(options.selectionFile??join(repository,'deployment/amis-apps-release.json'))))
  const area=resolve(options.directory)
  assert(area.startsWith(join(repository,'.work')+sep),'Output must be a new root .work child')
  mkdirSync(join(repository,'.work'),{recursive:true,mode:0o700})
  assert.equal(realpathSync(join(repository,'.work')),join(repository,'.work'),'Root .work symlink forbidden')
  assert.equal(realpathSync(dirname(area)),dirname(area),'Symlink output parent forbidden')
  mkdirSync(area,{mode:0o700})
  const commands=[],report={schemaVersion:1,prepared:false,scope:'Formal input preparation only; no business/UI/P0 acceptance executed',selection,steps:[],cleanup:{hostContainer:'not-created'}}
  const write=(name,value)=>writeFileSync(join(area,name),JSON.stringify(value,null,2)+'\n',{mode:0o600})
  const save=()=>{write('preparation-report.json',report);write('commands.json',commands)}
  const run=async(command,args,extra={})=>{
    commands.push({command,args:[...args],...(extra.cwd?{cwd:extra.cwd}:{})})
    let value
    try {value=await runner(command,args,extra)} catch(error){value=error;throw error}
    finally {
      if(extra.env?.AMIS_PROBE_COMPILER_JAR){
        const lines=String(value?.stderr??'').split('\n')
        report.compilerSource=lines.find(line=>/^compiler-source=(cache|ghcr)$/.test(line))?.split('=')[1] ?? 'maven-or-unavailable'
        report.compilerDownloads=lines.filter(line=>/^compiler-download attempt=[123] host=(repo\.maven\.apache\.org|repo1\.maven\.org) status=\d{3} curl=\d{1,3} wait=\d{1,2} reason=(done|failed|jitter|retry-after|budget-exhausted)$/.test(line)).slice(0,3)
      }
    }
    assert(value&&(typeof value.stdout==='string'||Buffer.isBuffer(value.stdout)),'Runner stdout required')
    return String(value.stdout).trim()
  }
  const step=async(name,action)=>{
    const row={name,status:'running'};report.steps.push(row);save()
    try{row.evidence=await action();row.status='passed';save();return row.evidence}
    catch(cause){row.status='failed';save();throw cause}
  }
  save();write('selection.json',selection)
  let selected
  try {
    const rootCommit=await step('root-selection',async()=>{
      const root=await run('git',['-C',repository,'rev-parse','HEAD']);assert(commit.test(root),'Root commit required')
      const tree=await run('git',['-C',repository,'ls-tree','HEAD','--',...Object.values(repositories)])
      const links=new Map(tree.split('\n').map(line=>{const match=/^160000 commit ([a-f0-9]{40})\t(.+)$/.exec(line);assert(match,'Exact root gitlink required');return [match[2],match[1]]}))
      assert.equal(links.size,3,'Three independent gitlinks required')
      for(const [key,name]of Object.entries(repositories))assert.equal(links.get(name),selection[key],'Root gitlink differs: '+name)
      const images=regular(join(repository,'.env.example')).toString('utf8').split(/\r?\n/).filter(line=>line.startsWith('KESTRA_IMAGE='))
      assert.deepEqual(images,['KESTRA_IMAGE='+selection.hostImage],'.env.example host image differs')
      return root
    })
    const amis=await step(selection.amisRelease?'formal-amis-release':selection.amisArtifact?'formal-amis-actions':'formal-amis-oci',async()=>{
      const location=selection.amisRelease??selection.amisArtifact??selection.amisArtifactImage
      const directory=join(area,selection.amisRelease?'amis-release':selection.amisArtifact?'amis-actions':'amis-oci')
      const downloader=downloadAmis??(selection.amisRelease?downloadReleases:selection.amisArtifact?downloadActions:downloadOci)
      const result=await downloader(location,directory,{
        stage:selection.stage,amisCommit:selection.amisCommit,hostImage:selection.hostImage,hostExecutableSha256:selection.hostExecutableSha256,
        jarSha256:selection.amisJarSha256,expectedTests:selection.expectedJavaTests,...(['P2','P3'].includes(selection.stage)?{uiUnitTests:selection.uiUnitTests}:{}),
      },{runner})
      if(selection.amisRelease)assert.deepEqual(result.release,selection.amisRelease)
      else if(selection.amisArtifact)assert.deepEqual(result.artifact,selection.amisArtifact)
      else assert.equal(result.image,selection.amisArtifactImage)
      assert.equal(result.releaseDirectory,join(directory,'release'))
      assert.equal(digest(regular(join(result.releaseDirectory,'kestra-amis-apps.jar'))),selection.amisJarSha256)
      assert.equal(result.audit?.stage,selection.stage);assert.equal(result.audit.commit,selection.amisCommit)
      assert.equal(result.audit.java.tests,selection.expectedJavaTests)
      assert.equal(result.audit.java.failures,0);assert.equal(result.audit.java.errors,0);assert.equal(result.audit.java.skipped,0)
      // UI/source/report correctness is enforced by the existing release reader.
      return result
    })
    const publicRoot=join(area,'public'),publicEvidence=join(area,'public-release')
    const publication=await step(selection.rbacRelease?'public-release-selection':'public-actions-selection',async()=>{
      mkdirSync(publicRoot);mkdirSync(join(publicRoot,'scripts'));mkdirSync(publicEvidence)
      const selector=regular(join(repository,'scripts/select-application-project-release.py'))
      const selectorPath=join(publicRoot,'scripts/select-application-project-release.py')
      writeFileSync(selectorPath,selector,{mode:0o600,flag:'wx'})
      const consumerSourceHashes={}
      if(selection.rbacRelease)for(const name of ['plugin-release.mjs','plugin-actions-artifact.mjs']){
        const bytes=regular(join(repository,'scripts',name))
        writeFileSync(join(publicRoot,'scripts',name),bytes,{mode:0o600,flag:'wx'})
        consumerSourceHashes[name]=digest(bytes)
      }
      for(const [key,name]of [['hostCommit','kestra-overlay'],['rbacCommit','kestra-plugin-rbac']]) {
        const checkout=join(publicRoot,name),remote=`https://github.com/ai-specs/${name}.git`
        await run('git',['clone','--no-checkout','--depth','1','--',remote,checkout])
        await run('git',['-C',checkout,'fetch','--depth','1','origin',selection[key]])
        await run('git',['-C',checkout,'checkout','--detach',selection[key]])
        assert.equal(await run('git',['-C',checkout,'rev-parse','HEAD']),selection[key],'Public checkout commit differs')
        assert.equal(await run('git',['-C',checkout,'rev-parse','--abbrev-ref','HEAD']),'HEAD','Public checkout must have detached HEAD')
        assert.equal(await run('git',['-C',checkout,'rev-parse','--show-toplevel']),checkout,'Independent public checkout required')
        assert.equal(await run('git',['-C',checkout,'config','--get','remote.origin.url']),remote,'Public remote differs')
      }
      writeFileSync(join(publicEvidence,'image'),selection.hostImage+'\n',{mode:0o600,flag:'wx'})
      const selectorArgs=[selectorPath,publicEvidence]
      if(selection.rbacRelease){
        const path=join(publicEvidence,'release-selection.json')
        writeFileSync(path,JSON.stringify(Object.fromEntries(['rbacCommit','rbacJarSha256','hostImage','hostExecutableSha256','rbacRelease'].map(key=>[key,selection[key]]))),{mode:0o600,flag:'wx'})
        selectorArgs.push('--release-selection',path)
      }
      else selectorArgs.push('--legacy-actions')
      await run('python3',selectorArgs)
      const evidence=json(join(publicEvidence,'release-evidence.json'))
      for(const key of ['overlayRunId','pluginRunId','pluginArtifactId'])assert(Number.isSafeInteger(evidence[key])&&evidence[key]>0,'Positive public Actions receipt required: '+key)
      assert.equal(evidence.jarSha256,selection.rbacJarSha256)
      if(selection.rbacRelease)assert.deepEqual(evidence.pluginRelease,selection.rbacRelease)
      const runs=[]
      for(const [name,key,shaKey,workflow]of [['kestra-overlay','overlayRunId','hostCommit','overlay.yml'],['kestra-plugin-rbac','pluginRunId','rbacCommit','build.yml']]) {
        if(name==='kestra-plugin-rbac'&&selection.rbacRelease){
          const snapshot=evidence.pluginSourceCiEvidence
          assert.equal(snapshot.headSha,selection.rbacCommit)
          assert.equal(snapshot.status,'completed');assert.equal(snapshot.conclusion,'success')
          assert.equal(evidence.pluginRunId,selection.rbacRelease.sourceRunId)
          write(name+'-source-ci.json',snapshot)
          runs.push({repository:name,runId:evidence[key],commit:selection[shaKey],source:'release-ci-snapshot'})
          continue
        }
        const runEvidence=JSON.parse(await run('gh',['api',`repos/ai-specs/${name}/actions/runs/${evidence[key]}`]))
        for(const [field,expected]of Object.entries({id:evidence[key],head_sha:selection[shaKey],head_branch:'main',event:'push',status:'completed',conclusion:'success',path:'.github/workflows/'+workflow}))assert.equal(runEvidence[field],expected,'Public source CI differs: '+field)
        assert.equal(runEvidence.head_repository?.full_name,'ai-specs/'+name)
        write(name+'-source-ci.json',runEvidence);runs.push({repository:name,runId:evidence[key],commit:selection[shaKey]})
      }
      const rbacJar=join(publicEvidence,'plugin-artifact/build/libs/kestra-rbac-authorizer.jar')
      assert.equal(digest(regular(rbacJar)),selection.rbacJarSha256,'Downloaded RBAC jar SHA differs')
      const host=json(join(publicEvidence,'plugin-artifact/.integration/host-provenance.json'))
      assert.equal(host.image,selection.hostImage,'RBAC host image differs')
      assert.equal(host.sha256,selection.hostExecutableSha256,'RBAC host executable SHA differs')
      return {evidence,runs,selectorSha256:digest(selector),consumerSourceHashes,rbacJar}
    })
    const hostPath=join(area,'host-executable.jar')
    await step('formal-host-executable',async()=>{
      const owner='amis-acceptance-preparer-'+randomUUID();let containerId,owned=false,failure
      try {
        await run('docker',['pull','--platform','linux/amd64',selection.hostImage])
        const id=await run('docker',['create','--platform','linux/amd64','--label','owner='+owner,selection.hostImage,'/artifact-only'])
        assert(hex.test(id),'Full actual host container ID required');containerId=id
        report.cleanup={hostContainer:'created',owner,containerId};save()
        const inspect=JSON.parse(await run('docker',['inspect',id]));assert.equal(inspect.length,1)
        assert.equal(inspect[0].Id,id);owned=inspect[0].Config?.Labels?.owner===owner
        assert(owned,'Host container owner differs; foreign container must not be removed')
        assert.equal(inspect[0].Config.Image,selection.hostImage,'Host container image differs')
        assert.equal(inspect[0].State?.Running,false,'Host extraction container must never run')
        assert.equal(inspect[0].State?.Status,'created','Host extraction container must remain created')
        await run('docker',['cp',id+':/app/kestra',hostPath])
        assert.equal(digest(regular(hostPath)),selection.hostExecutableSha256,'Formal executable SHA differs')
        writeFileSync(join(area,'host-executable.sha256'),selection.hostExecutableSha256+'  host-executable.jar\n',{mode:0o600,flag:'wx'})
      }catch(error){failure=error}
      finally {
        if(containerId&&owned){try{await run('docker',['rm',containerId]);report.cleanup.hostContainer='removed'}catch(error){report.cleanup.hostContainer='remove-failed';failure??=error}}
        else if(containerId)report.cleanup.hostContainer='ownership-unverified-retained'
        save()
      }
      if(failure)throw failure
      return {path:hostPath,sha256:selection.hostExecutableSha256,owner,containerId,started:false}
    })
    const probe=await step('compile-root-probe',async()=>{
      const out=join(area,'probe-build')
      try {
      await run('bash',[join(repository,'scripts/amis-apps-probe/compile.sh')],{cwd:repository,env:{AMIS_PROBE_HOST_JAR:hostPath,AMIS_PROBE_HOST_SHA256:selection.hostExecutableSha256,AMIS_PROBE_OUT:out,
        AMIS_PROBE_COMPILER_JAR:compilerJar || join(area,'micronaut-inject-java-4.10.33.jar')}})
      const compile=json(join(out,'compile-report.json')),probeJar=join(out,'amis-apps-probe.jar')
      assert.equal(compile.hostSha256,selection.hostExecutableSha256)
      assert.equal(compile.jdk,'25');assert.equal(compile.runtimeHost,false)
      assert.equal(compile.compiler,'micronaut-inject-java:4.10.33')
      assert.equal(compile.compilerSha256,'01e63084f1b466f5202aee78f3b7a7a19a1900c1bc8b35985284a21e741784f0')
      assert(hex.test(compile.sourceHash));assert.match(compile.selfTest,/^PASS:/)
      for(const name of ['flowRepositoryListener','flowMetaStoreListener','namespaceFactoryListener','storageListener','authorizationListener'])assert.equal(compile.readiness?.[name],'present')
      assert(hex.test(compile.probeJarSha256));assert.equal(digest(regular(probeJar)),compile.probeJarSha256)
      return {probeJar,probeJarSha256:compile.probeJarSha256,compileReport:join(out,'compile-report.json'),sourceHash:compile.sourceHash}
      } catch(error) {write('probe-build-failure.json',safeProbeFailure(error));throw error}
    })
    selected={...selection,rootCommit,expectedTests:selection.expectedJavaTests,amisReleaseDirectory:amis.releaseDirectory,amisJar:join(amis.releaseDirectory,'kestra-amis-apps.jar'),rbacJar:publication.rbacJar,
      hostExecutable:hostPath,probeJar:probe.probeJar,probeJarSha256:probe.probeJarSha256}
    const result={schemaVersion:1,prepared:true,scope:report.scope,rootDirectory:repository,selected,probeJar:probe.probeJar,
      evidenceDirectory:area,amisEvidence:join(area,'preparation-report.json'),publicEvidence:join(publicEvidence,'release-evidence.json')}
    write('runner-options.json',result);report.prepared=true;report.runnerOptions=join(area,'runner-options.json');save()
    return result
  }catch(cause){
    report.prepared=false;report.failure={phase:report.steps.find(row=>row.status==='failed')?.name??'preparation',message:cause instanceof assert.AssertionError?cause.message.split('\n')[0]:'External command or filesystem failure; retained steps and commands must be reviewed'};save()
    const error=new Error('AMIS acceptance preparation failed: '+report.failure.phase);error.report=structuredClone(report);error.evidenceDirectory=area;error.cause=cause;throw error
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{assert.equal(process.argv.length,3,'Usage: node scripts/prepare-amis-apps-acceptance.mjs OPTIONS_JSON');const result=await prepareAmisAppsAcceptance(json(resolve(process.argv[2])));console.log(JSON.stringify(result,null,2))}
  catch(error){console.error(error.evidenceDirectory?JSON.stringify({prepared:false,evidenceDirectory:error.evidenceDirectory,message:error.message}):'Invalid AMIS preparation options');process.exitCode=1}
}
