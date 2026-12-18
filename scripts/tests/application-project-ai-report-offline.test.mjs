import test from 'node:test'
import assert from 'node:assert/strict'
test('published AI provider reports require all six exact cases and reject skips renames and omissions',async()=>{
 const {aiProviderHostCases,assertAiProviderHostReports}=await import('../application-project-ai-report.mjs')
 const reports=Object.fromEntries(Object.entries(aiProviderHostCases).map(([suite,names])=>[suite,'<testsuite tests="'+names.length+'" failures="0" errors="0" skipped="0">'+names.map(name=>'<testcase classname="io.kestra.webserver.rbac.'+suite+'" name="'+name+'()"/>').join('')+'</testsuite>']))
 assert.equal(assertAiProviderHostReports(reports).tests,6)
 for(const value of [{...reports,AiProvidersHttpTest:reports.AiProvidersHttpTest.replace('aiReadAlone','renamed')},{...reports,AiProvidersNativeHttpTest:reports.AiProvidersNativeHttpTest.replace('/>','><skipped/></testcase>')},Object.fromEntries(Object.entries(reports).slice(1))])assert.throws(()=>assertAiProviderHostReports(value))
})

test('actual published tool metadata rejects stale names, missing and duplicated annotations', async()=>{
    const {assertAiToolAnnotations}=await import('../application-project-ai-report.mjs');
    const annotation=name=>'dev.langchain4j.agent.tool.Tool(\n name="'+name+'"\n value=["published tool"]\n)';
    const current={listFlows:annotation('list_flows'),restartExecution:annotation('restart_execution'),readExecution:annotation('read_execution')};
    assert.deepEqual(assertAiToolAnnotations(current).names,{listFlows:'list_flows',restartExecution:'restart_execution',readExecution:'read_execution'});
    for(const change of [{listFlows:annotation('list-flows')},{restartExecution:annotation('restart-execution')},{listFlows:''},{listFlows:current.listFlows+'\n'+current.listFlows}]) assert.throws(()=>assertAiToolAnnotations({...current,...change}));
    assert.throws(()=>assertAiToolAnnotations({listFlows:current.listFlows}));
});
