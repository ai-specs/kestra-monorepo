import test from 'node:test'
import assert from 'node:assert/strict'
import {parsePublishedFlow} from '../published-flow-yaml.mjs'

test('published Flow accepts block YAML and preserves quoted expressions and types',()=>{
  const value=parsePublishedFlow(Buffer.from("id: page-app\nnamespace: company.team\ninputs:\n  - id: enabled\n    type: BOOL\n    defaults: false\noutputs:\n  - id: response\n    type: JSON\n    value: '{{ outputs.responseValue.value }}'\n"))
  assert.equal(value.inputs[0].defaults,false)
  assert.equal(value.outputs[0].value,'{{ outputs.responseValue.value }}')
})
test('historical JSON-formatted YAML remains supported',()=>{
  const flow={id:'page-app',namespace:'company.team',tasks:[]}
  assert.deepEqual(parsePublishedFlow(Buffer.from(JSON.stringify(flow))),flow)
})
test('malformed YAML duplicate keys and nonmapping roots fail closed',()=>{
  for(const source of ['id: [','id: first\nid: second','- array','null','plain scalar'])
    assert.throws(()=>parsePublishedFlow(Buffer.from(source)))
})
