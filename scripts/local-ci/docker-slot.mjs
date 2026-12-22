// A link to the unique checkout's package file is both an atomic claim and an owner ID.
import {readlinkSync,symlinkSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

export function claim(slot, owner) {
  try { symlinkSync(owner,slot); return true }
  catch (e) { if(e.code==='EEXIST')return false; throw e }
}
export function release(slot, owner) {
  try { if(readlinkSync(slot)===owner)unlinkSync(slot) }
  catch(e) { if(e.code!=='ENOENT')throw e }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const start=Date.now(), slot=join(process.env.LOCAL_REPO,'.work/act-docker-slot')
  const owner=join(process.env.LOCAL_DIR,'package.json')
  console.log('等待本机独占验收环境',owner)
  while(!claim(slot,owner)){
    if(Date.now()-start>4*3600000)throw Error('等待超时，请检查占用者，禁止清理其他作业容器')
    await delay(1000)
  }
  console.log('取得独占环境，等待秒数',(Date.now()-start)/1000)
}
