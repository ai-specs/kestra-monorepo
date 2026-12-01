import test from 'node:test'
import assert from 'node:assert/strict'
import {canonicalP4Policy} from '../amis-apps-p4-management-browser.mjs'
test('policy comparison normalizes documented sets while preserving revision and ordered values',()=>{
 const first={revision:2,supportedScopeKeys:['b','a'],grants:[{resource:'FLOW',actions:['READ','LIST'],ids:['b','a']}],ordered:['b','a']}
 const second={...first,supportedScopeKeys:['a','b'],grants:[{resource:'FLOW',actions:['LIST','READ'],ids:['a','b']}]}
 assert.deepEqual(canonicalP4Policy(first),canonicalP4Policy(second))
 assert.notDeepEqual(canonicalP4Policy(first),canonicalP4Policy({...second,revision:3}))
 assert.notDeepEqual(canonicalP4Policy(first),canonicalP4Policy({...second,ordered:['a','b']}))
})
