import assert from 'node:assert/strict'

// Capture before Chromium discards a resource. No fetch, routing, or body substitution.
export async function startP3WireCapture(page, base) {
 const session=await page.context().newCDPSession(page), rows=new Map(), requests=new Map()
 const limit=2*1024*1024
 session.on('Network.requestWillBeSent',({requestId,request,frameId,loaderId})=>{
  rows.delete(requestId);requests.delete(requestId)
  const url=new URL(request.url)
  if(request.method==='GET'&&url.origin===base&&/\/editor-api\/(file|tree)$/.test(url.pathname))requests.set(requestId,{url:request.url,frameId,loaderId})
 })
 session.on('Network.responseReceived',({requestId,response,type})=>{
  const url=new URL(response.url)
  const request=requests.get(requestId)
  if(!request||request.url!==response.url||type!=='Fetch'||url.origin!==base||!url.pathname.match(/\/editor-api\/(file|tree)$/)||response.status!==200)return
  const headers=Object.fromEntries(Object.entries(response.headers).map(([k,v])=>[k.toLowerCase(),v]))
  const length=Number(headers['content-length'])
  if(!Number.isSafeInteger(length)||length<=0||length>limit||headers['content-encoding']&&headers['content-encoding']!=='identity')return
  const row={...request,length,parts:[],size:0};rows.set(requestId,row)
  row.initial=session.send('Network.streamResourceContent',{requestId}).then(({bufferedData})=>Buffer.from(bufferedData,'base64'),()=>null)
 })
 session.on('Network.dataReceived',({requestId,data})=>{
  const row=rows.get(requestId)
  if(!row||!data||row.size>row.length)return
  const chunk=Buffer.from(data,'base64');row.size+=chunk.length;row.parts.push(chunk)
 })
 for(const kind of ['loadingFinished','loadingFailed'])session.on('Network.'+kind,e=>{
  const row=rows.get(e.requestId);if(row)row.terminal=kind==='loadingFinished'?'finished':e.canceled&&e.errorText==='net::ERR_ABORTED'?'aborted':'failed'
 })
 await session.send('Network.enable',{maxTotalBufferSize:32*1024*1024,maxResourceBufferSize:limit})
 // Request an uncompressed representation in this P3 browser session so
 // decoded CDP bytes can be checked against the original Content-Length.
 // This changes compression negotiation only; no response interception.
 await session.send('Network.setAcceptedEncodings',{encodings:[]})
 return {async read(event,original){
  const row=rows.get(event.requestId)
  if(!row||!original?.frameId||!original?.loaderId||row.frameId!==original.frameId||row.loaderId!==original.loaderId||row.url!==event.url||!['finished','aborted'].includes(row.terminal))return null
  const first=await row.initial
  if(!first||first.length+row.size!==row.length)return null
  const bytes=Buffer.concat([first,...row.parts]);assert.equal(bytes.length,row.length)
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
 },async dispose(){rows.clear();requests.clear();await session.detach()}}
}
