import {planAmisP3Actors} from './amis-apps-p3-actors.mjs'
export const amisP4SourceFiles=Object.freeze(['scripts/run-amis-apps-p4.mjs','scripts/amis-apps-p4-faults.mjs','scripts/amis-apps-p4-cases.mjs',
  'scripts/check-amis-apps-p4-report.mjs','scripts/amis-apps-production-environment.mjs','scripts/amis-apps-managed-compose.mjs',
  'scripts/amis-apps-p4-management-browser.mjs'])
export const amisP4RequestIds = Object.freeze(['editor-document', 'editor-asset', 'tree', 'file', 'file-put'])
export const amisP4Cases = Object.freeze([
  ...['A', 'B'].flatMap(mode => [
    `${mode}-production-editor-put-readback-and-native-nine`,
    `${mode}-missing-extension-editor-fail-closed`,
    `${mode}-disabled-extension-editor-fail-closed`,
    ...(mode === 'B' ? ['B-missing-authorization-editor-fail-closed', 'B-duplicate-authorization-editor-fail-closed',
      'B-unavailable-authorization-editor-fail-closed', 'B-no-entry-native-flow-file-authorized-editor-denied'] : []),
    `${mode}-invalid-max-sync-concurrency-and-recovery`,
  ]),
  'B-equivalent-entry-permissions-reused-without-api-change',
  'B-production-management-tabs-have-no-new-application',
])
export function planAmisP4Actors() {
  const plan = planAmisP3Actors()
  plan.actors.push({key: 'editor-no-entry', username: 'amis-editor-no-entry', scopeKeys: ['amis-editor-write']})
  return plan
}
/** Fixed published fail-closed contract, never generated from tested responses.
 * Missing/disabled routes use native A404/B403; removed RBAC invalidates the
 * retained session (401); ambiguous/unavailable authorization fails with 503.
 * Host problem responses use the same MIME as the fixed P0 expectation matrix.
 */
export function amisP4EditorFaultExpectations() {
  return Object.fromEntries(['A','B'].map(mode=>[mode,Object.fromEntries([
    ['missing-extension',mode==='A'?404:403],['disabled-extension',mode==='A'?404:403],
    ...(mode==='B'?[['missing-authorization',401],['duplicate-authorization',503],['unavailable-authorization',503],['no-entry',403]]:[]),
  ].map(([name,status])=>[name,Object.fromEntries(amisP4RequestIds.map(id=>[id,{status,contentType:'application/problem+json'}]))]))]))
}
