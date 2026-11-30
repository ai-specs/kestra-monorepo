import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planAmisActors} from '../amis-apps-actors.mjs'
import {planAmisP3Actors} from '../amis-apps-p3-actors.mjs'

test('P3 retains every existing runtime actor and grant', () => {
  const before = planAmisActors(), after = planAmisP3Actors()
  assert.deepEqual(after.scopes.slice(0, before.scopes.length), before.scopes)
  assert.deepEqual(after.actors.slice(0, before.actors.length), before.actors)
})
test('editor scopes do not imply execution, runtime grants or policy administration', () => {
  const plan = planAmisP3Actors()
  const scopes = plan.scopes.filter(scope => scope.key.startsWith('amis-editor-') && scope.key !== 'amis-editor-parent-read')
  assert.equal(scopes.length, 5)
  for (const scope of scopes) for (const grant of scope.grants) {
    assert(['FLOW', 'NAMESPACE_FILE'].includes(grant.resource))
    assert.equal(grant.namespace, 'company.amis.a')
    if (grant.resource === 'FLOW') assert.deepEqual(grant.actions, ['READ'])
  }
})
test('exact UPDATE differs from broad read and only targets the chosen file', () => {
  const scope = planAmisP3Actors().scopes.find(s => s.key === 'amis-editor-exact')
  const write = scope.grants.find(g => g.actions.includes('UPDATE'))
  assert.deepEqual(write.ids, ['/pages/home.json']); assert.equal(write.allIds, false)
  assert(scope.grants.some(g => g.resource === 'NAMESPACE_FILE' && g.actions.includes('READ') && g.allIds))
})
test('tree requires complete namespace LIST and restricts file READ independently', () => {
  const scope = planAmisP3Actors().scopes.find(s => s.key === 'amis-editor-tree')
  const read = scope.grants.find(g => g.resource === 'NAMESPACE_FILE' && g.actions.includes('READ'))
  const list = scope.grants.find(g => g.resource === 'NAMESPACE_FILE' && g.actions.includes('LIST'))
  assert.deepEqual(read.ids, ['/pages/home.json'])
  assert.equal(read.allIds, false)
  assert.deepEqual(list.ids, []); assert.equal(list.allIds, true)
})
test('editor actors explicitly receive entry and one editor scope only', () => {
  const plan = planAmisP3Actors()
  const actors = plan.actors.filter(actor => actor.key.startsWith('editor-') && actor.key !== 'editor-runtime')
  assert.equal(actors.length, 5)
  for (const actor of actors) {
    assert.equal(actor.scopeKeys.length, 2); assert.equal(actor.scopeKeys[0], 'amis-entry-a')
    assert(plan.scopes.some(scope => scope.key === actor.scopeKeys[1]))
  }
})
