import test from 'node:test'
import assert from 'node:assert/strict'
import {assertAiActivatedReport} from '../application-project-ai-report.mjs'
import {aiBrowserCaseIdsByMode} from '../application-project-ai-browser.mjs'
const inputs={image:'formal-image',jarSha256:'formal-jar'}
function fixture(){return {schemaVersion:1,stage:'ai-activated',completed:true,failure:null,sourceSha256:Object.fromEntries(['application-project-ai-runtime.mjs','application-project-ai-browser.mjs','application-project-ai-controls.mjs','application-project-ai-deployment.mjs','ai-model-transport.mjs'].map(name=>[name,'a'.repeat(64)])),modes:['A','B'].map(mode=>({mode,listTotal:{expected:mode==='A'?3:1,verified:true,source:'raw-function-response',functionResponses:1},status:'passed',image:inputs.image,jarAbsent:mode==='A',jarSha256:mode==='A'?null:inputs.jarSha256,configurationSha256:'a'.repeat(64),runtime:{verified:true},browser:{completed:true,checks:aiBrowserCaseIdsByMode[mode].map(id=>({id,status:'passed',passed:true,evidence:{business:{unchanged:true},expectedDenied:true,revocation:{businessRevoked:true,aiExecuteRetained:true}}})),diagnostics:{unclassified:[]}},entryDenials:['zero-ai','read-only-ai'].map(kind=>({id:'ai-activated-'+kind+'-entry',status:'passed',passed:true,providerConfigured:true,noAiSideEffects:true,noBusinessSideEffects:true,noModelRequests:true,requests:[403,kind==='zero-ai'?403:200,403,403].map(status=>({status}))})),revocation:{completed:true,denied:true,readRetained:true,chatStatus:403,modelContinued:true,tool:'read_execution',functionResponses:1,disconnected:0,noBusinessSideEffects:true,business:{completed:true,unchanged:true,storageChecked:true,queueChecked:true,observedMs:5000},threadId:'thread-id',status:'IDLE',continuationDeadlineMs:60000,continuationElapsedMs:1000}})),cleanup:[{resource:'original-compose',restored:true},{resource:'model-transport',closed:true},...['A','B'].map(mode=>({resource:'owned-ai-data',mode,removed:true}))]}}
test('activated report requires both actual browser matrices and diagnostic gate',()=>{assert.equal(assertAiActivatedReport(fixture(),inputs).browserCases,15);for(const mode of [0,1]){const report=fixture();delete report.modes[mode].browser.diagnostics;assert.throws(()=>assertAiActivatedReport(report,inputs))}})
test('business completion cannot hide browser errors or unfinished cases',()=>{for(const mutate of [report=>report.modes[1].browser.diagnostics.unclassified.push('error'),report=>report.modes[0].browser.diagnosticFailure='collector failed',report=>report.modes[1].browser.checks[0].status='not_run']){const report=fixture();mutate(report);assert.throws(()=>assertAiActivatedReport(report,inputs))}})

test('published AI provider reports require all six exact cases and reject skips renames and omissions',async()=>{
 const {aiProviderHostCases,assertAiProviderHostReports}=await import('../application-project-ai-report.mjs')
 const reports=Object.fromEntries(Object.entries(aiProviderHostCases).map(([suite,names])=>[suite,'<testsuite tests="'+names.length+'" failures="0" errors="0" skipped="0">'+names.map(name=>'<testcase classname="io.kestra.webserver.rbac.'+suite+'" name="'+name+'()"/>').join('')+'</testsuite>']))
 assert.equal(assertAiProviderHostReports(reports).tests,6)
 for(const value of [{...reports,AiProvidersHttpTest:reports.AiProvidersHttpTest.replace('aiReadAlone','renamed')},{...reports,AiProvidersNativeHttpTest:reports.AiProvidersNativeHttpTest.replace('/>','><skipped/></testcase>')},Object.fromEntries(Object.entries(reports).slice(1))])assert.throws(()=>assertAiProviderHostReports(value))
})

test('rejects global AI totals for the restricted production mode',()=>{const report=fixture();report.modes[1].listTotal.expected=3;assert.throws(()=>assertAiActivatedReport(report,inputs),/AI list total/)});


test('wait revocation requires continued model, exact tool boundary evidence and observed business state',()=>{
 for(const missingOrWrong of [{disconnected:1},{modelContinued:false},{chatStatus:409},{status:'RUNNING'},{functionResponses:0},
   {tool:'restart_execution'},{business:undefined},{continuationElapsedMs:60001}]){
   const report=fixture();Object.assign(report.modes[1].revocation,missingOrWrong)
   assert.throws(()=>assertAiActivatedReport(report,inputs))
 }
 const report=fixture();report.modes[1].revocation.business.observedMs=4999
 assert.throws(()=>assertAiActivatedReport(report,inputs))
})
