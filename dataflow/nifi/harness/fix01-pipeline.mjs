import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const {api}=await import('./flow-api.mjs?v='+Date.now());
export function pipeline(ctx){
 const a=api(ctx),s=a.state,p=s.processors,L=s.links,h=s.harness;
 const inv=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-inventory.json'),'utf8')),specs=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-spec.json'),'utf8'));
 async function wait(link,n=1){for(let i=0;i<60;i++){ctx.ensure();const rows=await a.snapshot(link);if(rows.length>=n)return rows;await ctx.sleep(150);}throw new Error('FIX01 expected queue '+link+' n>='+n);}
 async function capture(label,key,n=1){await wait(L[key],n);return a.capture(label,L[key]);}
 async function toSplit(name,{resumeHttpInput=false}={}){
  for(const[key,id]of Object.entries(p)){const e=await a.view(id);assert.equal(e.component.state,'STOPPED');assert.equal(e.component.validationStatus,'VALID',key+': '+JSON.stringify(e.component.validationErrors));}
  const info=inv.find(x=>x.name===name),spec=specs.find(x=>x.name===name);assert.equal(info?.status,'PURE_PARSER_FIXTURE_READY');
  const fixture=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-data',spec.generation+'.json'),'utf8')),raw=fs.readFileSync(path.join(ctx.dir,'raw',spec.file));assert.equal(ctx.hash(raw),info.rawHash);
  const filename=spec.source+'-'+spec.generation+'.ready.'+(spec.source==='journal'?'csv':'json'),folder=path.join(ctx.dir,'inbox',spec.source),target=path.join(folder,filename);
  const r={name,generation:spec.generation,runId:info.run,records:info.records,expectedChunks:info.chunks,rawHash:info.rawHash,publication:'SYNTHETIC_FIXTURE_ATOMIC_STAGE; not a new producer acceptance test',at:new Date().toISOString()};
  if(!resumeHttpInput){
  assert(!fs.existsSync(target));const pending=target+'.part',fd=fs.openSync(pending,'wx');try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  const latest=Math.max(0,...fs.readdirSync(folder).filter(n=>n.endsWith('.ready.csv')||n.endsWith('.ready.json')).map(n=>fs.statSync(path.join(folder,n)).mtimeMs));
  const mtime=Math.max(Math.floor(Date.now()/1000)*1000,latest+1000);if(mtime>Date.now())await ctx.sleep(mtime-Date.now());fs.utimesSync(pending,new Date(mtime),new Date(mtime));fs.renameSync(pending,target);
  const sourceLink=spec.source==='journal'?'001-003':'002-003';await ctx.sleep(6200);await a.runOnce(p[spec.source==='journal'?'001':'002']);const listed=await capture(name+'-listed',sourceLink);assert.equal(listed.length,1);assert.equal(listed[0].attributes.filename,filename);r.listedUuid=listed[0].uuid;
  await a.runOnce(p['003']);const fetched=await capture(name+'-fetched','003-004');assert.equal(fetched.length,1);assert.equal(fetched[0].hash,info.rawHash);assert.equal(fetched[0].uuid,r.listedUuid);
  await a.runOnce(p['004']);const rawRequest=await capture(name+'-raw-request','RAW_REQUEST-HARNESS');assert.equal(rawRequest[0].hash,info.rawHash);assert.equal(rawRequest[0].attributes['df.config.generation'],spec.generation);assert.equal(rawRequest[0].attributes['df.config.connectionId'],info.connection);
  await a.runOnce(h['H-RAW-DISPATCH']);const httpInput=await capture(name+'-http-input','RAW_SEND-005');assert.equal(httpInput[0].uuid,r.listedUuid);assert.equal(httpInput[0].hash,info.rawHash);
  }else{const existing=await capture(name+'-http-input-resumed','RAW_SEND-005');assert.equal(existing.length,1);assert.equal(existing[0].hash,info.rawHash);assert.equal(existing[0].attributes['df.config.generation'],spec.generation);r.listedUuid=existing[0].uuid;r.resume='Original retained raw input before any HTTP; no publication/list/fetch repeated';}
  await a.runOnce(p['005']);const response=await capture(name+'-prepare-response','RAW_RESPONSE-HARNESS');assert.equal(response.length,1);assert.deepEqual(JSON.parse(response[0].content),fixture.envelopes);assert.equal(response[0].attributes['invokehttp.status.code'],'201');r.responseUuid=response[0].uuid;r.syntheticBoundary='HTTPS_API009_NO_SQL';
  await a.runOnce(h['H-PREPARE-GUARD']);await wait(L['PREPARE_OK-016']);await a.runOnce(p['016']);const manifest=await capture(name+'-manifest','MANIFEST_REQUEST-HARNESS');assert.equal(manifest.length,1);assert.deepEqual(JSON.parse(manifest[0].content),fixture.envelopes);
  for(const[k,v]of Object.entries({'df.expected.runId':info.run,'df.expected.connectionId':info.connection,'df.expected.recordCount':String(info.records),'df.expected.chunkCount':String(info.chunks)}))assert.equal(manifest[0].attributes[k],v);
  if(info.records===0){const before=await a.view(p['009']),link=L['H-MANIFEST-GUARD-VALIDATED_MANIFEST'];let e=await ctx.request('/connections/'+link);await ctx.request('/connections/'+link,'PUT',{revision:{version:e.revision.version},component:{id:link,destination:a.processor(h['H-COLLECT-CHUNK_REQUEST'],s.root)}});await a.runOnce(h['H-MANIFEST-GUARD']);await wait(link);await a.runOnce(h['H-COLLECT-CHUNK_REQUEST']);e=await ctx.request('/connections/'+link);await ctx.request('/connections/'+link,'PUT',{revision:{version:e.revision.version},component:{id:link,destination:s.ports.VALIDATED_MANIFEST}});const after=await a.view(p['009']);assert.equal(after.status.aggregateSnapshot.taskCount,before.status.aggregateSnapshot.taskCount);assert.equal((await a.snapshot(L['VALIDATED_MANIFEST-006'])).length,0);r.empty='SYNTHETIC_EMPTY_GUARD; no006/no009';r.splitterInvocations=0;r.children=[];return{r,info,spec,fixture};}
  await a.runOnce(h['H-MANIFEST-GUARD']);await wait(L['VALIDATED_MANIFEST-006']);await a.runOnce(p['006']);const converted=await capture(name+'-converted','006-008');assert.deepEqual(JSON.parse(converted[0].content),fixture.envelopes);
  await a.runOnce(p['008']);const normalized=await capture(name+'-normalized','008-009');const expected=fixture.envelopes.map(x=>({...x,normalized:{title:x.fields.title===null?null:x.fields.title.trim(),status:x.fields.status===null?null:x.fields.status.toUpperCase()}}));assert.deepEqual(JSON.parse(normalized[0].content),expected);
  assert(!Object.keys(normalized[0].attributes).some(k=>k.startsWith('fragment.')),'Harness must not seed fragment attributes before009');
  await a.runOnce(p['009']);r.children=await capture(name+'-direct-native-split','009-010',info.chunks);assert.equal(r.children.length,info.chunks);
  r.children=r.children.map(child=>{const b=JSON.parse(child.content);return{...child,observedIndex:child.attributes['fragment.index'],independentSeq:b[0].chunkSeq,independentCount:b.length};});
  ctx.save(name+'-direct-child-proof.json',{at:new Date().toISOString(),before010:true,beforeAnyHarnessAttributeUpdate:true,children:r.children});return{r,info,spec,fixture,expected};
 }
 return{a,s,p,L,h,inv,specs,wait,capture,toSplit};
}
