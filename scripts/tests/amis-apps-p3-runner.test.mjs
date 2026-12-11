import {test} from 'node:test'
import assert from 'node:assert/strict'
import {amisP3Cases} from '../amis-apps-p3-cases.mjs'
import {p3ActorKey,p3IntegrationScenario} from '../run-amis-apps-p3.mjs'
import {planAmisP3Actors} from '../amis-apps-p3-actors.mjs'

test('fixed P3 integration matrix has exactly 19 unique cases and explicit actors', () => {
  const plan = planAmisP3Actors()
  assert.equal(amisP3Cases.length, 19); assert.equal(new Set(amisP3Cases).size, 19)
  for (const id of amisP3Cases) {
    const key = p3ActorKey(id)
    if (id.startsWith('A-')) assert.equal(key, 'admin')
    else assert(plan.actors.some(actor => actor.key === key), 'Missing ordinary production actor for ' + id)
  }
})
test('readonly and runtime-only checks never use the administrator identity', () => {
  assert.equal(p3ActorKey('B-readonly-account-opens-but-cannot-save'), 'editor-read')
  assert.equal(p3ActorKey('B-runtime-only-account-cannot-use-editor'), 'allow-a')
  assert.equal(p3ActorKey('B-exact-file-update-does-not-authorize-other-file'), 'editor-exact')
  assert.equal(p3ActorKey('B-revocation-refresh-logout-and-account-switch'), 'editor-revoke')
})

test('integration reference is confined to a fresh test schema and preserves published provenance', () => {
  const published={namespaceFile:'/pages/home.json',schema:{type:'page',definitions:{existing:{type:'string'}}},otherSchema:{type:'page'},source:{schemaSha256:'published-hash'},flow:{id:'editor-app'}}
  const original=structuredClone(published),scenario=p3IntegrationScenario(published)
  assert.deepEqual(scenario.schema.definitions.existing,published.schema.definitions.existing)
  assert.deepEqual(scenario.source,published.source);assert.deepEqual(scenario.otherSchema,published.otherSchema)
  scenario.flow.id='changed';assert.deepEqual(published,original)
  assert.notEqual(p3IntegrationScenario(published).schema,scenario.schema)
})

test('only exact write comparison declares the second schema', () => {
  const published = {otherNamespaceFile:'/pages/other.json',flow:{triggers:[]}}
  const scenario = p3IntegrationScenario(published, 'B-exact-file-update-does-not-authorize-other-file')
  assert.equal(scenario.flow.triggers[0].html, 'nsfile:///pages/other.html')
  assert.equal(p3IntegrationScenario(published, 'B-complete-list-filters-exact-file-read-scope').flow.triggers.length, 0)
  assert.deepEqual(published.flow.triggers, [])
})
