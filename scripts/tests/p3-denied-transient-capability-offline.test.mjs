import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

// Offline replay of a real remote P3 failure: the B-revocation-refresh-logout
// case left the denial page, whose in-flight GET /api/v1/main/extensions/
// rbac/capabilities probe was cancelled by the navigation before any request
// event was recorded. The classifier must explain it from the retained event
// neighbourhood alone; the fixture is the sanitized retained evidence.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..')
const {events}=JSON.parse(readFileSync(resolve(root,'scripts/tests/fixtures/p3-denied-transient-capability-events.json'),'utf8'))
const base='http://127.0.0.1:18139'

test('denial page transient capability probe cancelled by navigation is classified, not an error',async()=>{
  const {classifyAccessControlDiagnostics}=await import(resolve(root,'scripts/access-control-browser-diagnostics.mjs'))
  const out=classifyAccessControlDiagnostics({events,base})
  const event=events.find(row=>row.id==='event:706')
  assert(event&&event.kind==='request-failed'&&event.cancelled===true&&event.message==='net::ERR_ABORTED')
  const classification=(out.classifications||[]).find(row=>row.id==='event:706')
  assert(classification,'event:706 must be classified')
  assert(['cancelled-read-on-document-unload','cancelled-denial-page-transient-read'].includes(classification.reason))
  assert(!(out.errors||[]).some(row=>row.id==='event:706'),'event:706 must not remain an unexplained error')
})
