import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {parseLifecycleJUnit} from './access-control-v3-gates.mjs'
export const aiProviderHostCases=Object.freeze({
  AiProvidersOperationTest:['mapsOnlyTheExactNativeProviderRouteToTenantAiRead','rejectsOtherMethodsPathsHandlersAndTenantsEvenWithMainVariable'],
  AiProvidersHttpTest:['aiReadAloneAllowsOnlyThePublicProviderFields','zeroAiPermissionDeniesBeforeReadingProviderConfiguration','unknownMethodsAndLegacyGenerationDoNotGainPermission'],
  AiProvidersNativeHttpTest:['modeAKeepsTheNativeProviderRouteWithoutAiPermission'],
})
export function assertAiProviderHostReports(rawReports){
  assert.deepEqual(Object.keys(rawReports).sort(),Object.keys(aiProviderHostCases).sort())
  const cases=[]
  for(const [suite,names]of Object.entries(aiProviderHostCases)){
    const parsed=parseLifecycleJUnit(rawReports[suite]);assert.equal(parsed.status,'passed')
    assert(parsed.cases.every(row=>row.status==='passed'&&row.classname==='io.kestra.webserver.rbac.'+suite))
    assert.deepEqual(parsed.cases.map(row=>row.name.replace(/\(\)$/,'')).sort(),[...names].sort())
    cases.push(...parsed.cases)
  }
  return {tests:cases.length,cases,failures:0,skipped:0,notRun:0}
}

const aiRuntimeToolNames = Object.freeze({listFlows:'list_flows',restartExecution:'restart_execution',readExecution:'read_execution'})
export function assertAiToolAnnotations(raw) {
    assert.deepEqual(Object.keys(raw).sort(),Object.keys(aiRuntimeToolNames).sort(),'All actual published tool classes required')
    const names={},classMetadataSha256={}
    for(const [key,expected] of Object.entries(aiRuntimeToolNames)) {
        assert.equal(typeof raw[key],'string')
        const annotations=[...raw[key].matchAll(/dev\.langchain4j\.agent\.tool\.Tool\(\s+name="([^"]+)"/g)]
        assert.equal(annotations.length,1,'One actual Tool annotation required: '+key)
        assert.equal(annotations[0][1],expected,'Published tool name differs from contract: '+key)
        names[key]=annotations[0][1];classMetadataSha256[key]=createHash('sha256').update(raw[key]).digest('hex')
    }
    return {names,classMetadataSha256}
}
