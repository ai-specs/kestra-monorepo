import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {ProjectSideEffects} from '../application-project-effects.mjs'

const enabled=process.env.PROJECT_EFFECTS_DOCKER_TEST==='1'
test('real PostgreSQL: batched snapshot preserves all original source hashes and failure paths',{skip:!enabled,timeout:120000},async t=>{
 const project=`application-projects-bb-${Date.now()}-${process.pid}`
 const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024})
 let id
 try{
  id=docker('run','-d','--network','none','--label',`com.docker.compose.project=${project}`,'--label',`owner=${project}`,'-e','POSTGRES_USER=kestra','-e','POSTGRES_DB=kestra','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:18').trim()
  const end=Date.now()+40000
  for(;;){try{assert(docker('logs',id).includes('PostgreSQL init process complete; ready for start up.'));assert.equal(docker('exec',id,'psql','-X','-U','kestra','-d','kestra','-Atc','SELECT 1').trim(),'1');break}catch{assert(Date.now()<end,'PostgreSQL readiness deadline');await new Promise(r=>setTimeout(r,200))}}
  const sql=q=>docker('exec',id,'psql','-X','-U','kestra','-d','kestra','-v','ON_ERROR_STOP=1','-Atc',q).trim()
  sql('CREATE TABLE flows(value jsonb);CREATE TABLE executions(value jsonb);CREATE TABLE execution_queued(value jsonb);CREATE TABLE queues(value jsonb)')
  docker('exec',id,'sh','-c','mkdir -p /app/storage; printf original > /app/storage/evidence')
  const hash=v=>createHash('sha256').update(v).digest('hex')
  // Frozen pre-batching query semantics; compare the exact strings, not SQL counts.
  const reference=()=>{
   const database=sql(`SELECT json_build_object(
      'flows',(SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM flows WHERE value->>'namespace' LIKE 'scope.acceptance.%'),
      'executions',(SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM executions WHERE value->>'namespace' LIKE 'scope.acceptance.%'),
      'pending',(SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM execution_queued WHERE value::text LIKE '%scope.acceptance.%')
    )::text`)
   const queue=sql("SELECT md5(coalesce(string_agg(value::text,'|' ORDER BY value::text),'')) FROM queues WHERE value::text LIKE '%scope.acceptance.%'")
   const storage=docker('exec',id,'sh','-c',"set -eu; listing=$(find /app/storage -mindepth 1 ! -name .oidc-installation -print); printf '%s\\n' \"$listing\" | LC_ALL=C sort; sums=$(find /app/storage -type f ! -name .oidc-installation -exec sha256sum {} +); printf '%s\\n' \"$sums\" | LC_ALL=C sort")
   const sources={database:hash(database),queue:hash(queue),storage:hash(storage)}
   return {hash:hash(JSON.stringify(sources)),sources}
  }
  const observer=new ProjectSideEffects({postgresContainer:id,kestraContainer:id,composeProject:project})
  const compare=async()=>{const old=reference();assert.deepEqual(observer.snapshot(),old);assert.deepEqual(await observer.snapshotAsync(),old);return old}
  let before=await compare()
  for(const table of ['flows','executions','execution_queued','queues']){
   sql(`INSERT INTO ${table} VALUES ('{"namespace":"scope.acceptance.test","payload":"private-not-in-report"}')`)
   const after=await compare();assert.notEqual(after.hash,before.hash,`${table} mutation must remain visible`);assert(!JSON.stringify(after).includes('private-not-in-report'));before=after
  }
  for(const table of ['flows','executions','execution_queued','queues']){
   sql(`INSERT INTO ${table} VALUES ('{"namespace":"scope.acceptance.second","payload":{"items":[3,2,1],"text":"中文"}}'), ('{"namespace":"outside.example","other":true}'), ('{"namespace":null}')`)
  }
  await compare()
  docker('exec',id,'sh','-c','printf changed > /app/storage/evidence')
  const changed=await compare();assert.notEqual(changed.sources.storage,before.sources.storage)
  sql('DROP TABLE queues')
  assert.throws(()=>observer.snapshot());await assert.rejects(observer.snapshotAsync())
  assert.throws(()=>new ProjectSideEffects({postgresContainer:id,kestraContainer:id,composeProject:'application-projects-bb-1-2'}),/Observer must not inspect/)
  console.log('PASS: sync/async source hashes unchanged; all four database sources and storage mutations detected; missing table and foreign owner rejected')
 }finally{
  if(id){
   assert.equal(docker('inspect','-f','{{index .Config.Labels "owner"}}',id).trim(),project)
   docker('rm','-f','-v',id)
  }
  assert.equal(docker('ps','-aq','--filter',`label=owner=${project}`).trim(),'')
  console.log(`CLEAN: ${project} container removed with anonymous volumes; no published ports or networks created`)
 }
})
