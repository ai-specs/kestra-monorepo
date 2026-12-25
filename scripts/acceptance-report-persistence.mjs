import {writeFileSync,renameSync} from 'node:fs'

/** Preserve every JSON field and every checkpoint; omit presentation whitespace.
 * No batching/debounce: callers may continue to await each atomic replacement.
 * As before, a failed write/rename throws and never reports persistence success.
 */
export function writeAcceptanceReport(path,report,io={writeFileSync,renameSync}) {
 const text=JSON.stringify(report)+'\n'
 io.writeFileSync(path+'.tmp',text,{mode:0o600})
 io.renameSync(path+'.tmp',path)
}
