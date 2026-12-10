import test from 'node:test'
import assert from 'node:assert/strict'
import {redactOwnedServiceLog} from '../owned-service-log.mjs'

test('owned service logs retain SQL cancellation and transaction diagnostics',()=>{
  const text='ERROR: canceling statement due to user request\nERROR: current transaction is aborted\nqueue-postgres fatal error'
  assert.equal(redactOwnedServiceLog(text),text)
})
for(const text of ['password=local-value','Authorization: Bearer abc','Cookie: session=abc','client_secret=abc','url?code=abc','url?sig=abc','eyJabcdefghijk.abcdefghijk.abcdefghijk','Host needs a password','token counter reset'])test('owned log redacts sensitive line '+text.split(/[=:?]/)[0],()=>{
  assert.equal(redactOwnedServiceLog('before\n'+text+'\nafter'),'before\n[credential-bearing line redacted]\nafter')
})

for(const [text,expected] of [
  ['jdbc:postgresql://kestra:local-value@postgres:5432/kestra','jdbc:postgresql://kestra:[redacted]@postgres:5432/kestra'],
  ['connecting to https://user:local-value@example.invalid/path','connecting to https://user:[redacted]@example.invalid/path'],
  ['id was eyJabcdefghijk','id was [redacted]'],
  ['https://example.invalid/cb?key=local-value&x=1','https://example.invalid/cb?key=[redacted]&x=1'],
  ['using github_pat_abcdefghij and ghp_abcdefghij','using [redacted] and [redacted]'],
  ['queue-postgres fatal error for user kestra','queue-postgres fatal error for user kestra']
])test('owned log masks a keyword-free secret value and keeps the rest of the line '+text.slice(0,24),()=>{
  assert.equal(redactOwnedServiceLog('before\n'+text+'\nafter'),'before\n'+expected+'\nafter')
})
test('owned log keeps the whole-line rule ahead of value masking',()=>{
  assert.equal(redactOwnedServiceLog('password=https://user:local-value@example.invalid/'),'[credential-bearing line redacted]')
  assert.equal(redactOwnedServiceLog(undefined),'')
  assert.equal(redactOwnedServiceLog(null),'')
})
