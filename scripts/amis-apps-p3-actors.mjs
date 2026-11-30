import {planAmisActors} from './amis-apps-actors.mjs'

export function p3ActorKey(id) {
  if (id.startsWith('A-')) return 'admin'
  return ({'B-complete-list-filters-exact-file-read-scope':'editor-tree',
    'B-readonly-account-opens-but-cannot-save':'editor-read',
    'B-runtime-only-account-cannot-use-editor':'allow-a',
    'B-exact-file-update-does-not-authorize-other-file':'editor-exact',
    'B-revocation-refresh-logout-and-account-switch':'editor-revoke'})[id] ?? 'editor-runtime'
}

/** Existing runtime actors remain; editor grants are separately maintained scopes. */
export function planAmisP3Actors() {
  const plan = planAmisActors()
  const namespace = plan.namespaceA
  const grant = (resource, actions, ids = []) => ({scope: 'NAMESPACE', tenant: 'main', namespace,
    resource, actions, ids, allIds: ids.length === 0})
  const flowRead = grant('FLOW', ['READ'])
  const fileRead = grant('NAMESPACE_FILE', ['READ'])
  const fileList = grant('NAMESPACE_FILE', ['LIST'])
  const definitions = [
    {key: 'amis-editor-read', name: 'AMIS editor file reading', grants: [flowRead, fileRead, fileList]},
    {key: 'amis-editor-write', name: 'AMIS editor file writing', grants: [flowRead, fileRead, fileList, grant('NAMESPACE_FILE', ['UPDATE'])]},
    {key: 'amis-editor-exact', name: 'AMIS editor exact file writing', grants: [flowRead, fileRead, fileList,
      grant('NAMESPACE_FILE', ['UPDATE'], ['/pages/home.json'])]},
    {key: 'amis-editor-tree', name: 'AMIS editor listed namespace with filtered file reading', grants: [flowRead,
      grant('NAMESPACE_FILE', ['READ'], ['/pages/home.json']),
      fileList]},
    {key: 'amis-editor-revoke', name: 'AMIS revocable editor writing', grants: [flowRead, fileRead, fileList, grant('NAMESPACE_FILE', ['UPDATE'])]},
  ]
  plan.scopes.push(...definitions.map(item => ({...item, description: 'Explicit P3 acceptance policy; not a product default'})))
  plan.scopes.push({key: 'amis-editor-parent-read', name: 'AMIS editor parent file reading',
    description: 'Explicit parent reading only; no parent writes',
    grants: [{...grant('NAMESPACE_FILE', ['READ', 'LIST']), namespace: 'company.amis'}]})
  plan.actors.push(...[
    ['editor-read', 'amis-editor-read'], ['editor-write', 'amis-editor-write'],
    ['editor-exact', 'amis-editor-exact'], ['editor-tree', 'amis-editor-tree'],
    ['editor-revoke', 'amis-editor-revoke'],
  ].map(([key, scope]) => ({key, username: 'amis-' + key, scopeKeys: ['amis-entry-a', scope]})))
  plan.actors.push({key: 'editor-runtime', username: 'amis-editor-runtime',
    scopeKeys: ['amis-entry-a', 'amis-flow-a', 'amis-editor-write', 'amis-editor-parent-read']})
  return plan
}
