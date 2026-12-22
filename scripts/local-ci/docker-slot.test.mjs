import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {claim,release} from './docker-slot.mjs'
test('只有持有者可以交还独占环境；等待者不能误删锁',t=>{
  const dir=mkdtempSync(join(tmpdir(),'act-slot-')),slot=join(dir,'slot')
  t.after(()=>rmSync(dir,{recursive:true}))
  assert(claim(slot,'amis'));assert(!claim(slot,'compose'))
  release(slot,'upgrade');assert(!claim(slot,'upgrade'))
  release(slot,'amis');assert(claim(slot,'compose'))
  release(slot,'amis');assert(!claim(slot,'upgrade'))
  release(slot,'compose');assert(claim(slot,'upgrade'))
})
