/** Narrow source-based classifications. A matching message alone never passes. */
export function classifyAccessControlDiagnostics({events,base,requests=[],expectedTransportFailures=[],identityWindows=[]}) {
  const at=event=>Date.parse(event.observedAt)
  const byRequest=new Map(),byDocument=new Map()
  for(const event of events){if(event.requestId){const list=byRequest.get(event.requestId)??[];list.push(event);byRequest.set(event.requestId,list)}const list=byDocument.get(event.documentId)??[];list.push(event);byDocument.set(event.documentId,list)}
  const navigation=events.filter(event=>event.kind==='document-navigation')
  const order=new Map(events.map((event,index)=>[event.id,index]))
  const same=(left,right)=>left.requestId===right.requestId&&left.documentId===right.documentId&&left.url===right.url
  const indexed=new Map(),classifications=[]
  const add=(event,reason,evidence)=>{indexed.set(event.id,{id:event.id,reason,evidence});classifications.push(indexed.get(event.id))}
  const exactRequests=event=>requests.some(request=>request.requestId===event.requestId&&request.source?.documentId===event.documentId&&base+request.path===event.url&&request.method===event.method&&request.status===event.status&&request.expectedStatuses.includes(event.status))
  const epochMutations=new Set(['ui-application-register-remove','ui-permission-many-to-many','ui-subject-grant-revoke','ui-subject-delete-keeps-account','ui-user-delete-all-groups','ui-user-delete-execution-retained','ui-user-delete-audit-retained'])
  const staleEditors=new Set(['ui-403-no-side-effects','ui-secret-revoked-editor-rejected'])
  const uniqueOriginal=response=>{
    const matches=(byRequest.get(response.requestId)??[]).filter(request=>request.kind==='request'&&same(request,response)&&request.method===response.method&&order.get(request.id)<order.get(response.id))
    return matches.length===1?matches[0]:undefined
  }
  const epochRecovery=(event,record)=>{
    const old=identityWindows.find(window=>window.kind==='authenticated-session'&&/^[a-f0-9]{64}$/.test(window.subjectHash??'')&&window.documentIds?.includes(event.documentId)&&at(event)>=Date.parse(window.startedAt)&&at(event)<=Date.parse(window.finishedAt))
    if(!old)return undefined
    return identityWindows.find(next=>{
      if(next.kind!=='production-login'||next.subjectHash!==old.subjectHash||!Number.isFinite(Date.parse(next.authenticatedAt))||Date.parse(next.authenticatedAt)<=at(event)||Date.parse(next.authenticatedAt)-at(event)>60000)return false
      const logout=events.find(row=>row.id===next.logoutEventId&&row.kind==='http-response'&&row.url===base+'/oidc/logout'&&row.status===307&&at(row)>at(event)&&uniqueOriginal(row))
      const credentials=events.filter(row=>row.kind==='http-response'&&row.url===base+'/oidc/login'&&row.method==='POST'&&row.status===303&&row.observedAt===next.authenticatedAt&&next.documentIds?.includes(row.documentId)&&uniqueOriginal(row))
      const verified=requests.find(row=>row.method==='GET'&&new URL(base+row.path).pathname==='/api/v1/main/extensions/rbac/capabilities'&&row.status===200&&row.expectedStatuses.includes(200)&&next.documentIds?.includes(row.source?.documentId)&&events.some(response=>response.kind==='http-response'&&response.status===200&&response.method==='GET'&&response.requestId===row.requestId&&response.documentId===row.source.documentId&&response.url===base+row.path&&at(response)>=Date.parse(next.authenticatedAt)&&uniqueOriginal(response)))
      return Boolean(logout&&credentials.length===1&&verified&&record)
    })
  }
  const epoch401Proof=event=>{
    if(event.kind!=='http-error'||event.status!==401||new URL(event.url).origin!==base||!uniqueOriginal(event))return undefined
    const url=new URL(event.url),capability=url.pathname==='/api/v1/main/extensions/rbac/capabilities'&&event.method==='GET'&&[...url.searchParams.keys()].every(key=>key==='applicationGroupId')&&url.searchParams.getAll('applicationGroupId').length<=1
    const record=requests.find(row=>{
      const sameDocument=row.source?.documentId===event.documentId
      if(!sameDocument||!row.postWriteView?.businessContentHidden)return false
      if(capability) {
        if(!epochMutations.has(row.case)||!['POST','PUT','DELETE'].includes(row.method)||row.status<200||row.status>=300||!row.expectedStatuses.includes(row.status))return false
        const mutation=events.find(response=>response.kind==='http-response'&&response.requestId===row.requestId&&response.documentId===event.documentId&&response.url===base+row.path&&response.method===row.method&&response.status===row.status&&uniqueOriginal(response)&&at(event)>=at(response)&&at(event)-at(response)<=1000)
        if(!mutation||!/^\/api\/v1\/main\/extensions\/rbac\/(?:application-groups\/[^/]+\/(?:applications|scope-grants)(?:\/|$)|users\/detail$)/.test(new URL(mutation.url).pathname))return false
        if(row.postWriteView.reauthenticationRequired===true&&row.postWriteView.source?.documentId===event.documentId&&row.postWriteView.source.timeOrigin===row.source.timeOrigin)return true
        const proof=row.loadingSource?.replacement
        if(!proof||row.loadingSource.unloaded!==true||row.loadingSource.source?.documentId!==event.documentId||proof.source?.documentId!==event.documentId||proof.responseEventId!==mutation.id||JSON.stringify(proof.source)!==JSON.stringify(row.source)||JSON.stringify(row.loadingSource.source)!==JSON.stringify(row.source)||!Number.isFinite(proof.source.timeOrigin)||!Number.isFinite(proof.replacement?.timeOrigin)||new URL(proof.source.url).origin!==base)return false
        const original=uniqueOriginal(mutation),next=events.find(item=>item.id===proof.navigationEventId),routes=events.filter(item=>proof.routeEventIds?.includes(item.id))
        const route=routes.at(-1)
        const routeProven=route&&routes.length===proof.routeEventIds.length&&routes.every(item=>item.kind==='document-route'&&item.documentId===proof.replacement?.documentId&&item.frameId===original?.frameId&&new URL(item.url).origin===base&&order.get(item.id)>order.get(next?.id))&&route.url===proof.replacement.url+(proof.replacement.query??'')
        return next?.kind==='document-navigation'&&original?.frameId&&proof.requestEventId===original.id&&next.frameId===original.frameId&&next.documentId!==event.documentId&&next.documentId===proof.replacement?.documentId&&new URL(next.url).origin===base&&order.get(next.id)>order.get(event.id)&&proof.replacement.timeOrigin>proof.source.timeOrigin&&(new URL(next.url).pathname===new URL(proof.replacement.url).pathname||routeProven)&&JSON.stringify(row.postWriteView.source)===JSON.stringify(proof.replacement)
      }
      return staleEditors.has(row.case)&&row.authorizationStage==='stale-epoch'&&row.status===401&&row.expectedStatuses.length===1&&row.expectedStatuses[0]===401&&row.requestId===event.requestId&&base+row.path===event.url&&row.method===event.method
        &&(row.case==='ui-403-no-side-effects'&&event.method==='PUT'&&/^\/api\/v1\/main\/extensions\/rbac\/application-groups\/[^/]+\/applications\/~[A-Za-z0-9_-]+\/permissions\/[^/]+$/.test(url.pathname)
          ||row.case==='ui-secret-revoked-editor-rejected'&&event.method==='POST'&&/^\/api\/v1\/main\/extensions\/rbac\/application-groups\/[^/]+\/applications\/~[A-Za-z0-9_-]+\/credentials\/rotate$/.test(url.pathname))
    })
    const recovery=record&&epochRecovery(event,record)
    return recovery?{record,recovery,capability}:undefined
  }
  const explicitLogoutProbe=event=>{
    if(event.kind!=='http-error'||event.status!==401||event.method!=='GET'||event.url!==base+'/api/v1/main/extensions/rbac/capabilities')return undefined
    const original=uniqueOriginal(event)
    if(!original?.frameId||!/^root-ui-[a-f0-9]{24}$/.test(original.acceptanceRequestId??'')||original.initiatorStack?.[0]?.functionName!=='eval')return undefined
    const record=requests.find(row=>row.case==='ui-read-write-separation'&&row.method==='GET'&&row.path==='/api/v1/main/extensions/rbac/capabilities'&&row.status===401&&row.expectedStatuses.length===1&&row.expectedStatuses[0]===401&&row.requestId===event.requestId&&row.source?.documentId===event.documentId&&row.source.path==='/oidc/login'&&row.source.url===base+'/oidc/login')
    if(!record||new URL(event.documentUrl).origin!==base||new URL(event.documentUrl).pathname!=='/oidc/login')return undefined
    const committed=navigation.find(row=>row.documentId===event.documentId&&row.frameId===original.frameId&&new URL(row.url).origin===base&&new URL(row.url).pathname==='/oidc/login'&&order.get(row.id)<order.get(original.id))
    const logout=events.findLast(row=>row.kind==='http-response'&&row.method==='GET'&&row.url===base+'/oidc/logout'&&row.status===307&&uniqueOriginal(row)?.frameId===original.frameId&&order.get(row.id)<order.get(committed?.id)&&at(event)-at(row)>=0&&at(event)-at(row)<=5000)
    const old=identityWindows.find(window=>window.kind==='authenticated-session'&&/^[a-f0-9]{64}$/.test(window.subjectHash??'')&&window.documentIds?.includes(event.documentId)&&at(event)>=Date.parse(window.startedAt)&&at(event)<=Date.parse(window.finishedAt))
    const next=identityWindows.find(window=>window.kind==='production-login'&&Date.parse(window.startedAt)>=at(event)&&Date.parse(window.authenticatedAt)>at(event)&&Date.parse(window.authenticatedAt)-at(event)<=60000&&events.some(row=>row.kind==='http-response'&&row.method==='POST'&&row.url===base+'/oidc/login'&&row.status===303&&row.observedAt===window.authenticatedAt&&window.documentIds?.includes(row.documentId)&&uniqueOriginal(row)?.frameId===original.frameId))
    return committed&&logout&&old&&next?{logoutEventId:logout.id,loginDocumentEventId:committed.id,oldWindow:old.id,nextWindow:next.id}:undefined
  }
  const newsFailures=events.filter(failed=>failed.kind==='request-failed'&&failed.method==='GET'&&failed.message==='net::ERR_FAILED'&&new URL(failed.url).origin==='https://api.kestra.io'&&new URL(failed.url).pathname==='/v1/feeds'&&(byRequest.get(failed.requestId)??[]).some(request=>request.kind==='request'&&same(request,failed)&&request.method==='GET'))
  for(const event of events) {
    const feedFailures=newsFailures.filter(failed=>failed.documentId===event.documentId&&Math.abs(at(failed)-at(event))<=100)
    if(feedFailures.length===1) {
      const failed=feedFailures[0]
      const cors=(byDocument.get(failed.documentId)??[]).find(item=>item.kind==='console-error'&&Math.abs(at(item)-at(failed))<=100&&item.source==='javascript'&&item.message===`Access to XMLHttpRequest at '${failed.url}' from origin '${base}' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.`)
      const network=event.kind==='console-error'&&event.source==='network'&&same(event,failed)&&event.message==='Failed to load resource: net::ERR_FAILED'
      const axios=event.kind==='page-error'&&/^AxiosError: Network Error\n/.test(event.message)&&event.stack?.length===1&&event.stack[0].functionName==='h.onerror'&&event.stack[0].url.startsWith(base+'/ui/assets/vendor-')&&event.scriptUrl===event.stack[0].url
      if(cors&&(event.id===cors.id||network||axios)) {add(event,'host-news-feed-cors-failure',{requestId:failed.requestId,documentId:failed.documentId,failedEventId:failed.id,corsEventId:cors.id,url:failed.url});continue}
    }
    const related=byRequest.get(event.requestId)??[]
    const original=related.find(request=>request.kind==='request'&&same(request,event)&&request.method===event.method)
    if(event.kind==='request-failed'&&event.message==='net::ERR_ABORTED'&&event.cancelled===true&&original) {
      const denied=related.filter(response=>response.kind==='http-error'&&same(response,event)
        &&indexed.get(response.id)?.reason==='native-menu-management-capability-denial')
      const elapsed=at(event)-at(original)
      if(denied.length===1&&denied[0].fromServiceWorker===true&&denied[0].contentLength==='24'
        &&at(event)>at(denied[0])&&elapsed>=0) {
        add(event,'native-menu-refused-response-body-cancelled',{requestId:event.requestId,documentId:event.documentId,
          responseEventId:denied[0].id,elapsedMs:elapsed});continue
      }
    }
    if(event.kind==='http-error'&&event.status===403&&event.method==='GET'
      &&event.url===base+'/api/v1/main/extensions/rbac/capabilities'&&uniqueOriginal(event)
      &&original?.resourceType==='Fetch'&&original.frameId&&original.documentUrl===event.documentUrl) {
      const source=new URL(original.documentUrl),initiator=original.initiatorStack?.[0]
      const nativePage=source.origin===base&&/^\/ui\/main\/(?:flows(?:\/edit\/[^/]+\/[^/]+\/(?:edit|overview|executions))?|kv|namespaces)$/.test(source.pathname)
      const nativeScript=initiator?.functionName&&Number.isInteger(initiator.line)&&Number.isInteger(initiator.column)
        &&initiator.url.startsWith(base+'/ui/assets/app-')&&new URL(initiator.url).pathname.endsWith('.js')
      const document=events.find(row=>['document-navigation','document-route'].includes(row.kind)&&row.documentId===event.documentId&&row.frameId===original.frameId
        &&new URL(row.url).origin===base&&new URL(row.url).pathname===source.pathname&&order.get(row.id)<order.get(original.id))
      if((nativePage||source.origin===base&&['/ui/access-denied','/ui/main/dashboards','/ui/main/ai'].includes(source.pathname))&&nativeScript&&document) {
        add(event,'native-menu-management-capability-denial',{requestId:event.requestId,documentId:event.documentId,
          requestEventId:original.id,navigationEventId:document.id,initiator});continue
      }
    }
    if(event.kind==='request-failed'&&original&&event.method==='GET'&&original.resourceType==='Script'
      &&event.resourceType==='Other'&&event.cancelled===false&&event.message==='net::ERR_BLOCKED_BY_RESPONSE'
      &&event.blockedReason==='coep-frame-resource-needs-coep-header'
      &&event.documentUrl===base+'/ui/main/preferences'&&original.documentUrl===event.documentUrl
      &&new URL(event.url).origin===base&&/^\/ui\/assets\/editor\.worker-[A-Za-z0-9_-]+\.js$/.test(new URL(event.url).pathname)
      &&at(event)>=at(original)&&at(event)-at(original)<=1000) {
      const replacement=navigation.find(next=>next.frameId===original.frameId&&next.documentId!==event.documentId
        &&order.get(next.id)>order.get(original.id)&&order.get(next.id)<order.get(event.id)
        &&at(event)>=at(next)&&at(event)-at(next)<=100
        &&new URL(next.url).origin===base&&new URL(next.url).pathname==='/ui/main/extensions/rbac/application-groups')
      if(replacement){add(event,'old-preferences-editor-worker-blocked-after-document-unload',
        {requestId:event.requestId,documentId:event.documentId,navigationEventId:replacement.id,nextDocumentId:replacement.documentId,
          blockedReason:event.blockedReason});continue}
    }
    if(['http-error','request-failed'].includes(event.kind)&&new URL(event.url).origin==='https://api.kestra.io'&&new URL(event.documentUrl??'').pathname!=='/ui/main/extensions/rbac'){add(event,'host-telemetry-external-error',{requestId:event.requestId,documentId:event.documentId,status:event.status??null,message:event.message});continue}
    if(event.kind==='console-error'&&event.source==='network'&&event.message==='Failed to load resource: net::ERR_CONNECTION_REFUSED'&&new URL(event.url).origin==='https://api.kestra.io'&&new URL(event.url).pathname==='/v1/feeds'){
      const companion=(byRequest.get(event.requestId)??[]).find(response=>response.kind==='request-failed'&&same(response,event)&&response.method==='GET'&&response.message==='net::ERR_CONNECTION_REFUSED')
      if(companion){add(event,'host-telemetry-external-console-error',{requestId:event.requestId,documentId:event.documentId,networkEventId:companion.id,message:event.message});continue}
    }
    if(event.kind==='console-error'&&event.source==='network'&&/^Failed to load resource: the server responded with a status of (\d{3}) \(\)$/.test(event.message)) {
      const match=event.message.match(/^Failed to load resource: the server responded with a status of (\d{3}) \(\)$/)
      const companion=(byRequest.get(event.requestId)??[]).find(response=>['http-error','request-failed'].includes(response.kind)&&response.requestId===event.requestId&&response.documentId===event.documentId&&response.url===event.url&&new URL(response.url).origin==='https://api.kestra.io'&&new URL(response.documentUrl??'').pathname!=='/ui/main/extensions/rbac'&&(response.kind==='request-failed'||response.status===Number(match[1])))
      if(companion){add(event,'host-telemetry-external-console-error',{requestId:event.requestId,documentId:event.documentId,networkEventId:companion.id,status:event.status??null,message:event.message});continue}
    }
    if(event.kind==='http-error'&&event.status===401&&new URL(event.url).origin===base&&new URL(event.url).pathname.startsWith('/api/v1/main/extensions/rbac/')) {
      const logoutProof=explicitLogoutProbe(event)
      if(logoutProof){add(event,'explicit-read-write-logout-anonymous-probe',{requestId:event.requestId,documentId:event.documentId,...logoutProof});continue}
      const proof=epoch401Proof(event)
      if(proof){add(event,proof.capability?'post-mutation-capability401-with-verified-recovery':'stale-editor401-with-verified-recovery',{requestId:event.requestId,documentId:event.documentId,case:proof.record.case,mutationRequestId:proof.record.requestId,recoveryWindow:proof.recovery.id});continue}
    }
    if(event.kind==='http-error'&&original&&exactRequests(event)&&!(event.status===401&&new URL(event.url).origin===base&&new URL(event.url).pathname.startsWith('/api/v1/main/extensions/rbac/'))){add(event,'explicit-business-denial',{requestId:event.requestId,documentId:event.documentId});continue}
    if(event.kind==='request-failed'&&expectedTransportFailures.some(item=>item.case==='ui-secret-response-lost-once'&&same(item,event)&&item.message===event.message)){add(event,'explicit-once-only-response-drop',{requestId:event.requestId,documentId:event.documentId});continue}
    if(event.kind==='request-failed'&&original&&event.message==='net::ERR_ABORTED'&&event.cancelled===true) {
      const url=new URL(event.url),path=url.pathname
      const read=event.method==='GET'&&url.origin===base&&(path.startsWith('/api/v1/')||path.startsWith('/ui/assets/')||path==='/ui-extensions/main/manifest')
      const query=event.method==='POST'&&url.origin===base&&['/api/v1/main/dashboards/charts/preview','/api/v1/main/namespaces/autocomplete','/api/v1/main/ui/flows/execution-capabilities','/api/v1/main/executions/latest'].includes(path)
      const feed=event.method==='GET'&&event.url.startsWith('https://api.kestra.io/v1/feeds?')
      const next=navigation.find(next=>order.get(next.id)>order.get(original.id)&&next.frameId===original.frameId&&next.documentId!==event.documentId)
      if((read||query||feed)&&next&&Math.abs(at(next)-at(event))<=1000){add(event,'cancelled-read-on-document-unload',{requestId:event.requestId,documentId:event.documentId,nextDocumentId:next.documentId,navigationEventId:next.id});continue}
      // A transient denial page can issue its read-only capability probe
      // without any recorded request event: the navigation away cancels the
      // in-flight fetch before the request event is observed. Require the
      // denial page itself, a same-frame departure navigation within 1s, and
      // an API read target, mirroring the proven unload-cancellation proof.
      if(original===undefined&&event.method==='GET'&&url.origin===base&&path.startsWith('/api/v1/')) {
        const departure=events.find(row=>row.kind==='document-navigation'&&row.frameId===event.frameId&&row.documentId!==event.documentId&&order.get(row.id)>order.get(event.id)&&Math.abs(at(row)-at(event))<=1000&&new URL(row.documentUrl).pathname==='/ui/access-denied'===false)
        if(departure&&new URL(event.documentUrl).pathname==='/ui/access-denied'){add(event,'cancelled-denial-page-transient-read',{requestId:event.requestId,documentId:event.documentId,navigationEventId:departure.id});continue}
      }
      if(event.method==='GET'&&event.url===base+'/ui-extensions/main/manifest') {
        const route=(byDocument.get(event.documentId)??[]).find(route=>route.kind==='document-route'&&order.get(route.id)>order.get(event.id)&&at(route)-at(event)<=1000&&route.url!==original.documentUrl)
        const replacement=(byDocument.get(event.documentId)??[]).find(response=>response.kind==='http-response'&&response.url===event.url&&response.status===200&&response.requestId!==event.requestId&&order.get(response.id)>order.get(event.id)&&at(response)-at(event)<=1000)
        if(route&&replacement){add(event,'superseded-host-manifest-during-canonical-route',{requestId:event.requestId,documentId:event.documentId,routeEventId:route.id,replacementRequestId:replacement.requestId,replacementEventId:replacement.id});continue}
      }
      if(event.method==='GET'&&event.resourceType==='Fetch'&&event.url===base+'/api/v1/main/extensions/rbac/capabilities'&&original.frameId&&original.initiatorStack?.[0]?.functionName&&Number.isInteger(original.initiatorStack[0].line)&&Number.isInteger(original.initiatorStack[0].column)&&original.initiatorStack[0].url.startsWith(base+'/ui/assets/app-')) {
        const source=new URL(original.documentUrl)
        const canonical=source.origin===base&&/^\/ui\/main\/extensions\/rbac\/application-groups\/[^/]+\/applications$/.test(source.pathname)
        const route=canonical&&(byDocument.get(event.documentId)??[]).find(route=>{
          if(route.kind!=='document-route'||order.get(route.id)<=order.get(event.id)||at(route)-at(event)>1000)return false
          const target=new URL(route.url)
          return target.origin===source.origin&&target.search===source.search&&target.pathname.startsWith(source.pathname+'/')&&/^~[A-Za-z0-9_-]+$/.test(target.pathname.slice(source.pathname.length+1))
        })
        const replacement=(byDocument.get(event.documentId)??[]).find(response=>response.kind==='http-response'&&response.url===event.url&&response.status===200&&response.requestId!==event.requestId&&order.get(response.id)>order.get(event.id)&&at(response)-at(event)<=1000&&(byRequest.get(response.requestId)??[]).some(request=>request.kind==='request'&&request.method==='GET'&&request.documentId===event.documentId&&request.frameId===original.frameId&&order.get(request.id)>order.get(event.id)&&JSON.stringify(request.initiatorStack?.[0])===JSON.stringify(original.initiatorStack[0])))
        if(route&&replacement){add(event,'superseded-host-capability-during-canonical-selection',{requestId:event.requestId,documentId:event.documentId,routeEventId:route.id,replacementRequestId:replacement.requestId,replacementEventId:replacement.id,initiator:original.initiatorStack[0]});continue}
      }
    }
    // Unassigned or revoked subjects stay on the denial page where capability
    // and host-config probes are expected to be rejected with 401/403. A
    // service worker may replay such probes from cache long after the short
    // identity window closed; cache replays are not live UI requests, so no
    // window binding is required. Live network probes (onboarding domain)
    // keep their stricter proven-logout attribution. Runs before the
    // original-request guard because replays may lack a request event.
    if(event.kind==='http-error'&&event.method==='GET'&&[401,403].includes(event.status)&&[base+'/api/v1/configs',base+'/api/v1/main/extensions/rbac/capabilities'].includes(event.url)&&event.fromServiceWorker===true&&typeof event.documentUrl==='string'&&new URL(event.documentUrl).pathname==='/ui/access-denied'){add(event,'denial-page-cached-capability-rejection',{documentId:event.documentId,url:event.url,status:event.status,requestId:event.requestId});continue}
    if(event.kind!=='http-error'||!original||event.method!=='GET')continue
    const url=new URL(event.url)
    if(url.origin!==base)continue
    const window=identityWindows.find(window=>/^[a-f0-9]{64}$/.test(window.subjectHash??'')&&at(event)>=Date.parse(window.startedAt)&&at(event)<=Date.parse(window.finishedAt)&&window.documentIds?.includes(event.documentId)&&['production-login','authenticated-session'].includes(window.kind))
    if(event.status===403&&url.pathname==='/api/v1/configs'&&window&&window.businessAdmin===false&&(window.kind==='authenticated-session'||Number.isFinite(Date.parse(window.authenticatedAt))&&at(event)>=Date.parse(window.authenticatedAt))){add(event,'restricted-account-host-config-denial',{subjectHash:window.subjectHash,documentId:event.documentId,identityWindow:window.id});continue}
    const logout=events.find(item=>item.id===window?.logoutEventId&&item.kind==='http-response'&&item.url===base+'/oidc/logout'&&item.status===307&&Math.abs(at(item)-at(event))<=1000)
    if(event.status===401&&url.pathname==='/api/v1/main/extensions/rbac/capabilities'&&event.documentUrl===base+'/ui/access-denied'&&window?.kind==='production-login'&&logout){add(event,'logged-out-denial-page-capability-probe',{documentId:event.documentId,identityWindow:window.id,logoutEventId:logout.id});continue}
    if(event.status===403&&url.pathname==='/api/v1/main/extensions/rbac/capabilities') {
      const mutation=(byDocument.get(event.documentId)??[]).find(response=>response.kind==='http-response'&&['POST','PUT','DELETE'].includes(response.method)&&response.status>=200&&response.status<300&&new URL(response.url).origin===base&&/^\/api\/v1\/main\/extensions\/rbac\/(?:application-groups\/[^/]+\/(?:applications|scope-grants)(?:\/|$)|users\/detail$)/.test(new URL(response.url).pathname)&&at(event)-at(response)>=0&&at(event)-at(response)<=1000&&requests.some(request=>request.requestId===response.requestId&&request.source?.documentId===response.documentId&&base+request.path===response.url&&request.method===response.method&&request.status===response.status&&request.expectedStatuses.includes(response.status)&&request.postWriteView?.reauthenticationRequired===true&&request.postWriteView?.businessContentHidden===true))
      const recovery=window?.kind==='authenticated-session'&&identityWindows.find(next=>next.kind==='production-login'&&next.subjectHash===window.subjectHash&&Date.parse(next.authenticatedAt)>at(event)&&Date.parse(next.authenticatedAt)-at(event)<=60000&&requests.some(request=>request.method==='GET'&&request.path==='/api/v1/main/extensions/rbac/capabilities'&&request.status===200&&request.expectedStatuses.includes(200)&&next.documentIds.includes(request.source?.documentId)))
      if(mutation&&recovery)add(event,'post-mutation-session-denial-with-verified-recovery',{requestId:event.requestId,documentId:event.documentId,subjectHash:window.subjectHash,mutationRequestId:mutation.requestId,mutationEventId:mutation.id,recoveryWindow:recovery.id})
    }
  }
  for(const event of events.filter(event=>event.kind==='console-error')) {
    const response=(byRequest.get(event.requestId)??[]).find(response=>same(response,event)&&indexed.has(response.id)&&['http-error','request-failed'].includes(response.kind))
    if(event.source==='network'&&response&&(/^Failed to load resource: the server responded with a status of (400|401|403|404|409|412|428|503) /.test(event.message)||indexed.get(response.id).reason==='explicit-once-only-response-drop'&&event.message==='Failed to load resource: net::ERR_FAILED')){add(event,'network-console-for-classified-request',{requestId:event.requestId,responseEventId:response.id,documentId:event.documentId});continue}
    const first=event.message.split('\n')[0]
    const errorStack=[...event.message.matchAll(/\bat (?:async )?([^\s(]+) \((https?:\/\/[^\s)]+):(\d+):(\d+)\)/g)].map(match=>({functionName:match[1],url:match[2],line:Number(match[3])-1,column:Number(match[4])-1}))
    const originFrames=[...(event.stack??[]),...errorStack]
    const auth=first==='Error during authentication check: TypeError: Failed to fetch'
    // The host authentication loader also runs on extension routes. Require a
    // successful original login-config response before classifying that route's
    // double catch/handler logs; message/path matching alone is insufficient.
    const extensionAuthPath=auth&&/^\/ui\/main\/extensions\/rbac\/application-groups\/[^/]+\/applications\/~[A-Za-z0-9_-]+$/.test(new URL(event.documentUrl).pathname)
    if(auth&&(new URL(event.documentUrl).pathname==='/ui/main/dashboards'||extensionAuthPath)) {
      const cohort=(byDocument.get(event.documentId)??[]).filter(item=>item.kind==='console-error'&&item.message===event.message&&Math.abs(at(item)-at(event))<=10)
      const candidates=(byDocument.get(event.documentId)??[]).filter(failed=>failed.kind==='request-failed'&&failed.url===base+'/api/v1/configs/login'&&failed.method==='GET'&&at(event)>=at(failed)&&at(event)-at(failed)<=100&&indexed.get(failed.id)?.reason==='cancelled-read-on-document-unload')
      // The extension route previously required a successful 200 response before
      // the aborted read. A first-load cancellation may abort before any response
      // arrives; accept that only when the abort is the proven unload cancellation
      // of an actual request that never got any response.
      if(extensionAuthPath&&!candidates.every(failed=>{
        const related=byRequest.get(failed.requestId)??[]
        if(related.some(response=>response.kind==='http-response'&&same(response,failed)&&response.status===200&&order.get(response.id)<order.get(failed.id)&&at(failed)>=at(response)&&at(failed)-at(response)<=100))return true
        return !related.some(response=>response.kind==='http-response'&&same(response,failed))&&related.some(request=>request.kind==='request'&&same(request,failed)&&order.get(request.id)<order.get(failed.id))
      }))continue
      const sameFrame=(a,b)=>a.url===b.url&&a.functionName===b.functionName&&a.line===b.line
      const single=cohort.find(item=>item.stack?.length===1),double=cohort.find(item=>item.stack?.length===2)
      if(cohort.length===2&&candidates.length===1&&single&&double&&sameFrame(single.stack[0],double.stack[1])
        &&cohort.every(item=>item.stack.every(frame=>frame.url.startsWith(base+'/ui/assets/app-')&&typeof frame.functionName==='string'&&frame.functionName.length>0))
        &&single.stack[0].url===double.stack[0].url&&single.stack[0].functionName!==double.stack[0].functionName) {
        const failed=candidates[0];add(event,'host-auth-login-double-log-on-proven-document-unload',{documentId:event.documentId,requestId:failed.requestId,abortedEventId:failed.id,navigationEventId:indexed.get(failed.id).evidence.navigationEventId,consoleEventIds:cohort.map(item=>item.id)});continue
      }
    }
    // The extension page logs its own catch prefix when a fetch loses the
    // unload race. Require the same document to hold exactly one request-failed
    // already classified as the proven unload cancellation of a host fetch,
    // host asset stacks, and the same frame leaving right after the log.
    if(first==='[UiExtension] TypeError: Failed to fetch'&&event.requestId===undefined&&event.stack?.length&&event.stack.every(frame=>frame.url.startsWith(base+'/ui/assets/'))) {
      const cancellations=(byDocument.get(event.documentId)??[]).filter(failed=>failed.kind==='request-failed'&&indexed.get(failed.id)?.reason==='cancelled-read-on-document-unload'&&Math.abs(at(failed)-at(event))<=100)
      const nav=events.find(item=>item.kind==='document-navigation'&&item.frameId===String(event.documentId).split(':')[1]&&item.documentId!==event.documentId&&Date.parse(item.observedAt)>=at(event)&&Date.parse(item.observedAt)-at(event)<=500)
      if(cancellations.length&&nav){add(event,'extension-page-fetch-cancelled-on-proven-document-unload',{documentId:event.documentId,abortedEventIds:cancellations.map(item=>item.id),navigationEventId:nav.id});continue}
    }
    if(auth&&new URL(event.documentUrl).pathname==='/ui/main/dashboards'&&event.stack?.length&&event.stack.every(frame=>frame.url.startsWith(base+'/ui/assets/app-'))) {
      const candidates=(byDocument.get(event.documentId)??[]).filter(failed=>failed.kind==='request-failed'&&failed.url===base+'/api/v1/configs'&&failed.method==='GET'&&indexed.get(failed.id)?.reason==='cancelled-read-on-document-unload'&&Math.abs(at(event)-at(failed))<=100&&(byRequest.get(failed.requestId)??[]).some(response=>response.kind==='http-response'&&same(response,failed)&&response.status===200&&order.get(response.id)<order.get(failed.id)&&at(failed)-at(response)>=0&&at(failed)-at(response)<=100))
      const cohort=(byDocument.get(event.documentId)??[]).filter(item=>item.kind==='console-error'&&item.message===event.message&&Math.abs(at(item)-at(event))<=100)
      if(candidates.length===1&&cohort.length===1){const failed=candidates[0];add(event,'host-auth-config-body-cancelled-on-proven-document-unload',{documentId:event.documentId,requestId:failed.requestId,abortedEventId:failed.id,navigationEventId:indexed.get(failed.id).evidence.navigationEventId});continue}
      // Slow hosts may load the dashboard with concurrent config reads whose
      // response bodies are cancelled together during the same unload; the
      // pages merge the catches into a single log line. Every cancelled read
      // must still carry its own prior 200 response and proven cancellation.
      if(event.requestId===undefined&&candidates.length>1&&candidates.length<=4&&cohort.length>=1&&cohort.length<=candidates.length){add(event,'host-auth-config-concurrent-bodies-cancelled-on-proven-document-unload',{documentId:event.documentId,requestIds:candidates.map(item=>item.requestId),abortedEventIds:candidates.map(item=>item.id),consoleEventIds:cohort.map(item=>item.id),navigationEventId:indexed.get(candidates[0].id).evidence.navigationEventId});continue}
    }
    if(first==='TypeError: 200 Failed to fetch'&&['/ui/main/dashboards','/ui/main/flows'].includes(new URL(event.documentUrl).pathname)&&event.stack?.length&&event.stack.every(frame=>frame.url.startsWith(base+'/ui/assets/mf-shared-'))) {
      const candidates=(byDocument.get(event.documentId)??[]).filter(failed=>failed.kind==='request-failed'&&failed.method==='POST'&&failed.url===base+'/api/v1/main/dashboards/charts/preview'&&indexed.get(failed.id)?.reason==='cancelled-read-on-document-unload'&&Math.abs(at(event)-at(failed))<=100&&(byRequest.get(failed.requestId)??[]).some(response=>response.kind==='http-response'&&same(response,failed)&&response.status===200&&order.get(response.id)<order.get(failed.id)&&at(failed)-at(response)>=0&&at(failed)-at(response)<=100))
      if(candidates.length===1&&(byDocument.get(event.documentId)??[]).filter(item=>item.kind==='console-error'&&item.message===event.message&&Math.abs(at(item)-at(event))<=10&&JSON.stringify(item.stack)===JSON.stringify(event.stack)).length===1){const abort=candidates[0];add(event,'host-dashboard-response-body-cancelled-on-document-unload',{documentId:event.documentId,requestId:abort.requestId,abortedEventId:abort.id,navigationEventId:indexed.get(abort.id).evidence.navigationEventId});continue}
      // Concurrent chart reads lose their response bodies in the same document unload.
      // Attribute the exact cohort, rather than guessing a single request for each log.
      const cohort=(byDocument.get(event.documentId)??[]).filter(item=>item.kind==='console-error'&&item.message===event.message&&Math.abs(at(item)-at(event))<=10&&JSON.stringify(item.stack)===JSON.stringify(event.stack))
      const navIds=new Set(candidates.map(item=>indexed.get(item.id).evidence.navigationEventId))
      if(candidates.length>1&&cohort.length===candidates.length&&navIds.size===1&&new Set(candidates.map(item=>item.requestId)).size===candidates.length&&candidates.every(item=>Math.abs(at(item)-at(event))<=10)) {
        add(event,'host-dashboard-concurrent-response-bodies-cancelled-on-document-unload',{documentId:event.documentId,requestIds:candidates.map(item=>item.requestId),abortedEventIds:candidates.map(item=>item.id),consoleEventIds:cohort.map(item=>item.id),navigationEventId:[...navIds][0]});continue
      }
    }
    const native=first==='TypeError: Failed to fetch'&&['/ui/main/dashboards','/ui/main/namespaces','/ui/main/flows'].includes(new URL(event.documentUrl).pathname)
    if((auth||native)&&event.stack?.length&&event.stack.every(frame=>!frame.url||frame.url.startsWith(base+'/ui/assets/'))) {
      const abort=(byDocument.get(event.documentId)??[]).find(failed=>indexed.get(failed.id)?.reason==='cancelled-read-on-document-unload'&&Math.abs(at(event)-at(failed))<=100&&(!auth||failed.url===base+'/api/v1/main/extensions/rbac/capabilities'||failed.url===base+'/ui-extensions/main/manifest'||failed.url===base+'/api/v1/configs/login'||failed.url===base+'/api/v1/configs')&&(byRequest.get(failed.requestId)??[]).some(request=>request.kind==='request'&&same(request,failed)&&request.initiatorStack?.some(origin=>origin.functionName&&originFrames.some(frame=>frame.url===origin.url&&frame.functionName===origin.functionName&&frame.line===origin.line))))
      if(abort)add(event,'host-fetch-console-for-proven-document-unload',{documentId:event.documentId,abortedEventId:abort.id,navigationEventId:indexed.get(abort.id).evidence.navigationEventId})
    }
  }
  const errors=events.filter(event=>['console-error','page-error','request-failed','http-error','diagnostic-integrity-error'].includes(event.kind)&&!indexed.has(event.id))
  return {classifications,errors}
}
