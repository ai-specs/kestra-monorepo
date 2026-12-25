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
  sql(`CREATE TABLE rbac_application_group_invalidation(group_id text,revision int);
   CREATE TABLE rbac_application_group_state(group_id text,value jsonb);
   CREATE TABLE rbac_application_group_bootstrap(singleton_id int,value jsonb);
   CREATE TABLE rbac_application_group_retired(group_id text,value jsonb);
   CREATE TABLE oidc_user(username text,name text,email text,email_verified boolean,user_state text,password_change_required boolean,roles jsonb,directory_revision int,authentication_version int,ignored_session text);
   CREATE TABLE oidc_user_auth_method(id text,user_id text,type text,state text,credential text,name text)`)
  const originalSecurityQuery=`SELECT json_build_object(
      'invalidation',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY group_id),'')) FROM rbac_application_group_invalidation t),
      'directory',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY group_id),'')) FROM rbac_application_group_state t),
      'directoryBootstrap',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY singleton_id),'')) FROM rbac_application_group_bootstrap t),
      'retiredGroups',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY group_id),'')) FROM rbac_application_group_retired t),
      'accounts',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY username),'')) FROM (SELECT username,name,email,email_verified,user_state,password_change_required,roles,directory_revision,authentication_version FROM oidc_user) t),
      'authenticationMethods',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY id),'')) FROM (SELECT id,user_id,type,state,credential,name FROM oidc_user_auth_method) t))::text`
  const securityReference=()=>{
   const state=sql(originalSecurityQuery),business=reference()
   const sources={security:hash(state),business:business.hash,...business.sources}
   return {hash:hash(JSON.stringify(sources)),sources}
  }
  const observer=new ProjectSideEffects({postgresContainer:id,kestraContainer:id,composeProject:project})
  const compare=async()=>{const old=reference();assert.deepEqual(observer.snapshot(),old);assert.deepEqual(await observer.snapshotAsync(),old);await compareSecurity();return old}
  const compareSecurity=async()=>{
   const original=securityReference()
   assert.deepEqual(observer.securitySnapshot(),original)
   assert.deepEqual(await observer.securitySnapshotAsync(),original)
   return original
  }
  let securityBefore=await compareSecurity()
  for(const [table,values] of [
   ['rbac_application_group_invalidation',"('g',1)"],
   ['rbac_application_group_state',`('g','{"nested":"中文"}')`],
   ['rbac_application_group_bootstrap',`(1,'{"state":true}')`],
   ['rbac_application_group_retired',`('g','{}')`],
   ['oidc_user',`('account','private-security-value','x@example.test',true,'ACTIVE',false,'["admin"]',1,1,'ignored')`],
   ['oidc_user_auth_method',"('method','account','PASSWORD','ACTIVE','private-credential','password')"],
  ]){
   sql(`INSERT INTO ${table} VALUES ${values}`)
   const next=await compareSecurity()
   assert.notEqual(next.sources.security,securityBefore.sources.security,`${table} mutation must remain visible`)
   assert.equal(next.sources.business,securityBefore.sources.business)
   assert(!JSON.stringify(next).includes('private-credential'))
   securityBefore=next
  }
  sql("UPDATE oidc_user SET ignored_session='new session'")
  assert.deepEqual(await compareSecurity(),securityBefore,'excluded session field stays excluded')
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
  for(const table of ['rbac_application_group_invalidation','rbac_application_group_state','rbac_application_group_bootstrap','rbac_application_group_retired','oidc_user','oidc_user_auth_method']){
   sql(`ALTER TABLE ${table} RENAME TO unavailable_security_state`)
   assert.throws(()=>observer.securitySnapshot());await assert.rejects(observer.securitySnapshotAsync())
   assert.deepEqual(observer.snapshot(),reference(),'business-only observer must not require security tables')
   sql(`ALTER TABLE unavailable_security_state RENAME TO ${table}`)
  }
  const otherDatabase=new ProjectSideEffects({postgresContainer:id,kestraContainer:id,composeProject:project,database:'application_group_acceptance_123_456'})
  assert.throws(()=>otherDatabase.securitySnapshot(),/Security snapshot requires/)
  await assert.rejects(otherDatabase.securitySnapshotAsync(),/Security snapshot requires/)
  const times={}
  for(const [name,read] of [['original',securityReference],['batched',()=>observer.securitySnapshot()]]){
   const started=performance.now()
   for(let i=0;i<5;i++)read()
   times[name]=Math.round(performance.now()-started)
  }
  console.log('TIMING: five security samples (no fixed observation window; not full Compose): '+JSON.stringify(times))
  await compareSecurity()
  sql('DROP TABLE queues')
  assert.throws(()=>observer.snapshot());await assert.rejects(observer.snapshotAsync())
  assert.throws(()=>observer.securitySnapshot());await assert.rejects(observer.securitySnapshotAsync())
  assert.throws(()=>new ProjectSideEffects({postgresContainer:id,kestraContainer:id,composeProject:'application-projects-bb-1-2'}),/Observer must not inspect/)
  console.log('PASS: sync/async source hashes unchanged; all business, six security tables and storage mutations detected; missing table and foreign owner rejected')
 }finally{
  if(id){
   assert.equal(docker('inspect','-f','{{index .Config.Labels "owner"}}',id).trim(),project)
   docker('rm','-f','-v',id)
  }
  assert.equal(docker('ps','-aq','--filter',`label=owner=${project}`).trim(),'')
  console.log(`CLEAN: ${project} container removed with anonymous volumes; no published ports or networks created`)
 }
})
