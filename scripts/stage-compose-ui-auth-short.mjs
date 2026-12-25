import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync,realpathSync,lstatSync} from 'node:fs'
import {resolve,dirname,join} from 'node:path'
const index='.work/compose-ui-auth-short-index.json'
if(!existsSync(index)){console.log('No deployment report index; inspect setup step failure');process.exit(0)}
const {reportPath}=JSON.parse(readFileSync(index)),report=JSON.parse(readFileSync(reportPath))
assert(report.nonFinal===true&&report.completed===false,'Must not stage diagnostic as full acceptance')
const dir=dirname(realpathSync(reportPath)),output=resolve('.work/ui-auth-short-public')
mkdirSync(output,{recursive:true})
writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600})
const events=join(dir,'ui-auth/auth-events.json')
if(existsSync(events)){
 assert(lstatSync(events).isFile()&&!lstatSync(events).isSymbolicLink()&&realpathSync(events).startsWith(dir+'/'))
 copyFileSync(events,join(output,'auth-events.json'))
}

const metrics=join(dir,'report-persistence-metrics.json')
if(existsSync(metrics))copyFileSync(metrics,join(output,'report-persistence-metrics.json'))
