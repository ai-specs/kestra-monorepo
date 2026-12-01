// Pure plan tests; not production evidence.
import test from 'node:test'
import assert from 'node:assert/strict'
import {amisP4Cases,planAmisP4Actors} from '../amis-apps-p4-cases.mjs'
import {planAmisP3Actors} from '../amis-apps-p3-actors.mjs'
test('P4 exact named matrix has A4 B10 and no duplicates',()=>{
 assert.equal(amisP4Cases.length,14);assert.equal(new Set(amisP4Cases).size,14)
 assert.equal(amisP4Cases.filter(id=>id.startsWith('A-')).length,4)
 assert.equal(amisP4Cases.filter(id=>id.startsWith('B-')).length,10)
})
test('P4 reuses P3 scopes and adds no-entry native Flow/file actor only',()=>{
 const previous=planAmisP3Actors(),plan=planAmisP4Actors()
 assert.deepEqual(plan.scopes,previous.scopes);assert.deepEqual(plan.actors.slice(0,-1),previous.actors)
 const actor=plan.actors.at(-1);assert.equal(actor.key,'editor-no-entry');assert.deepEqual(actor.scopeKeys,['amis-editor-write'])
 const grants=plan.scopes.find(scope=>scope.key===actor.scopeKeys[0]).grants
 assert(!grants.some(grant=>grant.resource==='EXTENSION_ROUTE'))
 assert(grants.some(grant=>grant.resource==='FLOW'&&grant.actions.includes('READ')))
 for(const action of ['READ','LIST','UPDATE'])assert(grants.some(grant=>grant.resource==='NAMESPACE_FILE'&&grant.actions.includes(action)))
})
