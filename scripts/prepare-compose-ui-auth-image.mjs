import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
export function verifyComposeUiAuthImages({selected,deployment,plugin}){
 assert.match(selected,/^ghcr\.io\/ai-specs\/kestra-overlay@sha256:[a-f0-9]{64}$/)
 assert.equal(deployment,selected,'Deployment example must match release image')
 assert.equal(plugin,selected,'Plugin public host contract must match release image')
 return selected
}
export function prepareComposeUiAuthImage(directory){
 const single=(file,key)=>{const values=readFileSync(file,'utf8').split('\n').filter(x=>x.startsWith(key+'=')).map(x=>x.slice(key.length+1).trim());assert.equal(values.length,1,'Exact one '+key+' required');return values[0]}
 const selected=JSON.parse(readFileSync('deployment/amis-apps-release.json')).hostImage
 const image=verifyComposeUiAuthImages({selected,deployment:single('.env.example','KESTRA_IMAGE'),plugin:single('kestra-plugin-rbac/host-contract.properties','overlay.image')})
 const output=resolve(directory);assert(output.startsWith(resolve('.work')+'/'),'Isolated .work input directory required')
 mkdirSync(output,{recursive:true});writeFileSync(join(output,'image'),image+'\n',{mode:0o600})
 console.log('Verified immutable Compose image: '+image)
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)prepareComposeUiAuthImage(process.argv[2]??'.work/ci')
