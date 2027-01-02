import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export function publicRoute(value) {
  try {
    const url=new URL(value);
    const pathname=url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi,':id').replace(/\/[0-9]{4,}(?=\/|$)/g,'/:id');
    return {origin:url.origin,path:pathname,queryKeys:[...new Set(url.searchParams.keys())].sort()};
  } catch { return {origin:'UNKNOWN',path:'UNKNOWN',queryKeys:[]}; }
}

export function publicConsole(value,scrub=text=>text) {
  return scrub(String(value)).replace(/https?:\/\/[^\s"'<>]+/g,raw=>{
    const safe=publicRoute(raw);return safe.origin+safe.path+(safe.queryKeys.length?'?[parameters]':'');
  });
}
export function publicCsrfConflictCode(body) {
  const candidate=body?.error?.code??body?.code??body?.errorCode??body?.error;
  return ['CONFLICT','CSRF_INVALID','SESSION_EXPIRED','ACCESS_DENIED'].includes(candidate)?candidate:'UNKNOWN_ERROR_CODE';
}

export function createBrowserObserver({directory,mode,attempt,sourceCommit,scriptSha256,scrub}) {
  if(!directory)return null;
  const root=path.resolve(directory);fs.mkdirSync(root,{recursive:true});
  const stem=(mode+'-'+attempt).replace(/[^a-zA-Z0-9_.-]/g,'-');
  const file=path.join(root,stem+'-telemetry.json');
  const data={format:'g7-r2-browser-observation-v1',at:new Date().toISOString(),mode,sourceCommit,scriptSha256,
    scenario:process.env.G7_R2_SCENARIO||mode,phase:'START',events:[],captures:[],status:'RUNNING',
    privacy:'NO_HEADERS_NO_PAYLOAD_NO_COOKIES; UUID routes redacted; legacy counters kept separately'};
  const requests=new WeakMap(),pageMeta=new WeakMap();let sequence=0,contextSequence=0;
  const safeText=value=>publicConsole(value,scrub);
  // One writer per observation; Windows scanners can hold the destination during rename.
  const save=()=>fs.writeFileSync(file,JSON.stringify(data,null,2));
  const event=(kind,fields={})=>{const row={at:new Date().toISOString(),phase:data.phase,kind,...fields};data.events.push(row);save();return row;};
  const phase=name=>{data.phase=name;event('phase',{name});};
  async function watch(page,role){
    const contextId='context-'+(++contextSequence);const meta={role,contextId};pageMeta.set(page,meta);const recent=new Map(),initiators=new Map();
    page.on('request',request=>{
      const key=request.method()+' '+request.url();
      const row=event('request',{...meta,id:++sequence,...publicRoute(request.url()),method:request.method(),resource:request.resourceType(),
        page:publicRoute(page.url()).path,startedAt:Date.now(),initiator:initiators.get(key)||null});requests.set(request,row);recent.set(key,row);
    });
    page.on('response',response=>{
      const request=response.request(),prior=requests.get(request);
      event('response',{...meta,id:prior?.id,...publicRoute(response.url()),method:request.method(),status:response.status(),
        durationMs:prior?Date.now()-prior.startedAt:null,page:publicRoute(page.url()).path});
      if(response.status()===409&&publicRoute(response.url()).path==='/api/v1/auth/csrf') {
        const identity={...meta,id:prior?.id,phase:data.phase,path:'/api/v1/auth/csrf',status:409};
        void response.json().then(body=>event('csrf-conflict-diagnostic',{...identity,errorCode:publicCsrfConflictCode(body)}))
          .catch(()=>event('observation-limit',{...identity,detail:'CSRF_ERROR_CODE_BODY_NOT_AVAILABLE'}));
      }
    });
    page.on('requestfailed',request=>{
      const prior=requests.get(request);event('requestfailed',{...meta,id:prior?.id,...publicRoute(request.url()),method:request.method(),
        error:safeText(request.failure()?.errorText||'UNKNOWN'),durationMs:prior?Date.now()-prior.startedAt:null});
    });
    page.on('console',message=>{
      if(!['error','warning'].includes(message.type()))return;
      const location=message.location();event('console',{...meta,level:message.type(),text:safeText(message.text()),
        location:{...publicRoute(location.url),line:location.lineNumber,column:location.columnNumber},page:publicRoute(page.url()).path});
    });
    page.on('pageerror',error=>event('uncaught',{...meta,text:safeText(error.message),page:publicRoute(page.url()).path}));
    try {
      const cdp=await page.context().newCDPSession(page);
      cdp.on('Network.requestWillBeSent',value=>{
        // Never retain the CDP request object: it also contains private headers and body.
        const stack=(value.initiator?.stack?.callFrames||[]).slice(0,8).map(frame=>({
          functionName:safeText(frame.functionName),...publicRoute(frame.url),line:frame.lineNumber,column:frame.columnNumber}));
        const key=value.request.method+' '+value.request.url;const detail={type:value.initiator?.type||'UNKNOWN',stack};
        initiators.set(key,detail);const row=recent.get(key);if(row)row.initiator=detail;
      });
      await cdp.send('Network.enable');
    } catch {event('observation-limit',{...meta,detail:'CDP_INITIATOR_NOT_AVAILABLE'});}
    phase('LOGIN_'+role.toUpperCase());return contextId;
  }
  async function capture(name,page,{fullPage=false,nativeSurface=false}={}){
    if(page.isClosed())return;
    const animations=await page.evaluate(async()=>{
      const pending=document.getAnimations().filter(a=>a.playState==='running'&&Number.isFinite(a.effect?.getComputedTiming().endTime));
      let timer;const result=await Promise.race([Promise.allSettled(pending.map(a=>a.finished)),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3000);})]);
      clearTimeout(timer);return {waited:pending.length,cancelled:result?.filter(x=>x.status==='rejected').length??null,timedOut:result===null};
    });
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const metrics=await page.evaluate(()=>{
      const box=element=>{const r=element.getBoundingClientRect(),s=getComputedStyle(element);return {x:r.x,y:r.y,width:r.width,height:r.height,
        scrollHeight:element.scrollHeight,clientHeight:element.clientHeight,overflowY:s.overflowY,overflowX:s.overflowX,position:s.position,
        padding:s.padding,margin:s.margin,gap:s.gap,display:s.display,alignContent:s.alignContent,gridColumns:s.gridTemplateColumns,gridColumn:s.gridColumn,fontSize:s.fontSize,fontFamily:s.fontFamily};};
      const selectors=['.topbar','.page-header','.dataflow-context-controls','.dataflow-tabs','.dataflow-panel','.dataflow-table-region',
        '.dataflow-drawer','.dataflow-drawer-head','.dataflow-drawer-body','.dataflow-drawer-foot','.dataflow-report-text','.dataflow-actions','.dataflow-feedback',
        '.swr-editor','.swr-fields','.swr-action-bar','.wr-detail-card','.wr-report-reader','.wr-mentor-form','dialog[open]'];
      const surfaces=selectors.flatMap(selector=>[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length).map((element,index)=>({selector,index,...box(element)})));
      const controls=[...document.querySelectorAll('main button,main input,main select,main textarea,dialog[open] button,dialog[open] textarea,dialog[open] select')]
        .filter(element=>element.getClientRects().length).map(element=>{
          const r=element.getBoundingClientRect(),point=document.elementFromPoint(Math.min(innerWidth-1,Math.max(0,r.x+r.width/2)),Math.min(innerHeight-1,Math.max(0,r.y+r.height/2)));
          return {tag:element.tagName,label:(element.getAttribute('aria-label')||element.labels?.[0]?.textContent||element.textContent||'').trim().slice(0,100),
            ...box(element),inViewport:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,hit:!!point&&(point===element||element.contains(point)),disabled:element.disabled||false};
        });
      return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,rootCssZoom:getComputedStyle(document.documentElement).getPropertyValue('zoom'),bodyCssZoom:getComputedStyle(document.body).getPropertyValue('zoom')},scroll:{x:scrollX,y:scrollY},
        page:{scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,scrollHeight:document.documentElement.scrollHeight},surfaces,controls};
    });
    const nameSafe=String(data.captures.length+1).padStart(3,'0')+'-'+name.replace(/[^a-zA-Z0-9_.-]/g,'-'),shot=stem+'-'+nameSafe+'-viewport.png';
    if(nativeSurface){
      const session=await page.context().newCDPSession(page);
      try{const result=await session.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});fs.writeFileSync(path.join(root,shot),Buffer.from(result.data,'base64'));}
      finally{await session.detach();}
    }else await page.screenshot({path:path.join(root,shot),fullPage:false});
    const row={at:new Date().toISOString(),name,phase:data.phase,...pageMeta.get(page),page:publicRoute(page.url()).path,image:shot,metrics,animations,captureMethod:nativeSurface?'CDP_NATIVE_SURFACE_NO_VIEWPORT_OVERRIDE':'PLAYWRIGHT_VIEWPORT'};
    if(fullPage){row.fullPageImage=stem+'-'+nameSafe+'-full.png';await page.screenshot({path:path.join(root,row.fullPageImage),fullPage:true});}
    data.captures.push(row);save();return row;
  }
  async function capturePair(name,page,options={}){
    const previous=page.viewportSize();
    for(const width of [1366,1920]){
      await page.setViewportSize({width,height:width===1366?768:1080});await capture(name+'-'+width,page,options);
    }
    if(previous)await page.setViewportSize(previous);
  }
  function finish(status,legacy){
    data.status=status;data.finishedAt=new Date().toISOString();
    const signatures=new Set(data.events.filter(x=>x.kind==='console'&&x.level==='error').map(x=>x.role+'|'+x.text+'|'+x.location.path));
    data.totals={consoleErrors:data.events.filter(x=>x.kind==='console'&&x.level==='error').length,uniqueConsoleSignatures:signatures.size,
      requests:data.events.filter(x=>x.kind==='request').length,errorResponses:data.events.filter(x=>x.kind==='response'&&x.status>=400).length,
      requestFailures:data.events.filter(x=>x.kind==='requestfailed').length,uncaught:data.events.filter(x=>x.kind==='uncaught').length,
      legacyConsoleErrors:legacy?.console?.length??null,legacyBoundaryViolations:legacy?.boundaryViolations?.length??null};
    const main=data.events.filter(x=>x.phase!=='TEARDOWN');
    data.mainFlowTotals={consoleErrors:main.filter(x=>x.kind==='console'&&x.level==='error').length,
      errorResponses:main.filter(x=>x.kind==='response'&&x.status>=400).length,
      requestFailures:main.filter(x=>x.kind==='requestfailed').length,uncaught:main.filter(x=>x.kind==='uncaught').length};
    save();return {file:path.basename(file),totals:data.totals,captures:data.captures.length};
  }
  const actor=(page,role)=>{const meta=pageMeta.get(page);if(meta)meta.role=role;};
  save();return {phase,watch,capture,capturePair,finish,event,actor};
}
