import assert from 'node:assert/strict'
import {parseDocument} from 'yaml'

export function parsePublishedFlow(bytes) {
  const document=parseDocument(bytes.toString('utf8'),{uniqueKeys:true})
  assert.equal(document.errors.length,0,'Invalid published Flow YAML')
  const value=document.toJS({maxAliasCount:100})
  assert(value&&typeof value==='object'&&!Array.isArray(value),'Published Flow must be a YAML mapping')
  return value
}
