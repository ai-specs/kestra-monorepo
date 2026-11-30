import {test} from 'node:test'
import assert from 'node:assert/strict'
import {amisP3Cases} from '../amis-apps-p3-cases.mjs'
import {p3ActorKey} from '../run-amis-apps-p3.mjs'
import {planAmisP3Actors} from '../amis-apps-p3-actors.mjs'

test('fixed P3 integration matrix has exactly 21 unique cases and explicit actors', () => {
  const plan = planAmisP3Actors()
  assert.equal(amisP3Cases.length, 21); assert.equal(new Set(amisP3Cases).size, 21)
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
