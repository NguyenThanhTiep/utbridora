import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const {api}=await import('./flow-api.mjs?v='+Date.now());
const exec=promisify(execFile);
import {retainError} from './retain-error.mjs';
export async function run(ctx,action){
 assert(!ctx.fixMode,'FIX01 requires fix01-native-journeys.mjs; this legacy driver records historical BLOCKED outcomes');
 const a=api(ctx),s=a.state,p=s.processors,h=s.harness,L=s.links;
 const inv=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-inventory.json'),'utf8'));
 const specs=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-spec.json'),'utf8'));
 const resultsFile=path.join(ctx.dir,'journey-results.json');
 const results=fs.existsSync(resultsFile)?JSON.parse(fs.readFileSync(resultsFile,'utf8')):[];
 const save=()=>ctx.save('journey-results.json',results);
 async function waitQueue(id,n=1){for(let i=0;i<24;i++){ctx.ensure();const rows=await a.snapshot(id);if(rows.length>=n)return rows;await ctx.sleep(200);}throw new Error('Expected queue '+id+' count>='+n);}
 async function capture(name,link){await waitQueue(L[link]);return a.capture(name,L[link]);}
 function payload(row){return JSON.parse(row.content);}
 async function validate(){for(const[key,id]of Object.entries(p)){const e=await a.view(id);assert.equal(e.component.validationStatus,'VALID',key+': '+JSON.stringify(e.component.validationErrors));assert.equal(e.component.state,'STOPPED');}}
 await validate();
 for(const name of action.cases??['s10-journal','s10-tasks','count-0','count-1','count-19','count-20','count-21','count-200','csv-multiline','json-native']){
  if(results.some(r=>r.name===name&&['PASS','BLOCKED_CONTRACT_FRAGMENT_INDEX'].includes(r.status)))continue;
  const info=inv.find(x=>x.name===name),spec=specs.find(x=>x.name===name);assert(info&&spec);assert.equal(info.status,'PURE_PARSER_FIXTURE_READY');
  const expected=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-data',spec.generation+'.json'),'utf8')).envelopes;
  let row=results.find(x=>x.name===name&&x.status!=='PASS');if(!row){row={name,start:new Date().toISOString(),generation:spec.generation,records:info.records,expectedChunks:info.chunks,stage:0,segments:[],chunks:[]};results.push(row);save();}
  const advance=n=>{row.stage=n;save();};
  try{
   if(row.stage<1){
    const output=await exec('powershell.exe',['-NoProfile','-File',path.join(ctx.home,'publish.ps1'),'-Run',ctx.dir,'-Case',name],{windowsHide:true,timeout:15000,maxBuffer:2**20});
    row.publication=JSON.parse(output.stdout.trim());assert(['PUBLISHED','REUSED'].includes(row.publication.status),JSON.stringify(row.publication));advance(1);
   }
   if(row.stage<2){
    const sourceLink=spec.source==='journal'?'001-003':'002-003';
    const existing=await a.snapshot(L[sourceLink]);if(!existing.some(x=>x.filename?.includes(spec.generation))){await ctx.sleep(6200);await a.runOnce(p[spec.source==='journal'?'001':'002']);}
    const entries=await capture(name+'-listed',sourceLink);const found=entries.find(x=>x.attributes.filename.includes(spec.generation));assert(found,'Generation not listed');
    row.listed={uuid:found.uuid,attributes:found.attributes};advance(2);
   }
   if(row.stage<3){
    await a.runOnce(p['003']);const raw=await capture(name+'-fetched','003-004');assert.equal(raw.length,1);assert.equal(raw[0].uuid,row.listed.uuid);assert.equal(raw[0].hash,info.rawHash);assert.equal(raw[0].bytes,info.rawBytes);row.raw=raw[0];delete row.raw.content;advance(3);
   }
   if(row.stage<4){
    if((await a.snapshot(L['003-004'])).length)await a.runOnce(p['004']);const raw=await capture(name+'-raw-request','RAW_REQUEST-HARNESS');assert.equal(raw.length,1);assert.equal(raw[0].uuid,row.listed.uuid);assert.equal(raw[0].hash,info.rawHash);
    const attrs=raw[0].attributes;assert.equal(attrs['df.config.generation'],spec.generation);assert.equal(attrs['df.config.connectionId'],info.connection);assert.equal(attrs['df.stage'],'RAW');assert.equal(attrs['df.http.retries'],'0');row.rawAttributes=attrs;advance(4);
   }
   if(row.stage<5){
    await a.runOnce(h['H-RAW-DISPATCH']);const input=await capture(name+'-http-input','RAW_SEND-005');assert.equal(input[0].hash,info.rawHash);assert.equal(input[0].uuid,row.listed.uuid);
    await a.runOnce(p['005']);const response=await capture(name+'-prepare-response','RAW_RESPONSE-HARNESS');assert.equal(response.length,1);assert.deepEqual(payload(response[0]),expected);
    assert.equal(response[0].attributes['invokehttp.status.code'],'201');row.response={uuid:response[0].uuid,hash:response[0].hash,attributes:response[0].attributes};row.segments.push({processor:'005',verification:'NIFI_RUNTIME_VERIFIED',boundary:'SYNTHETIC_API009_NO_SQL'});advance(5);
   }
   if(row.stage<6){
    await a.runOnce(h['H-PREPARE-GUARD']);await waitQueue(L['PREPARE_OK-016']);await a.runOnce(p['016']);
    const manifest=await capture(name+'-manifest-request','MANIFEST_REQUEST-HARNESS');assert.equal(manifest.length,1);assert.deepEqual(payload(manifest[0]),expected);
    assert.equal(manifest[0].attributes['df.expected.runId'],info.run);assert.equal(manifest[0].attributes['df.expected.connectionId'],info.connection);
    assert.equal(manifest[0].attributes['df.expected.recordCount'],String(info.records));assert.equal(manifest[0].attributes['df.expected.chunkCount'],String(info.chunks));
    row.manifest={uuid:manifest[0].uuid,hash:manifest[0].hash,attributes:manifest[0].attributes};advance(6);
   }
   if(info.records===0){
    // Simulated EMPTY guard ends outside PG01. No production guard or splitter success is fabricated.
    row.emptyBoundary='SYNTHETIC_EMPTY_MANIFEST_ACK; not sent to006';
    // Existing success connection would still forward. Use a separate root collector by rerouting only harness connection.
    const link=L['H-MANIFEST-GUARD-VALIDATED_MANIFEST'];const e=await ctx.request('/connections/'+link);
    const collector=h['H-COLLECT-CHUNK_REQUEST'];
    await ctx.request('/connections/'+link,'PUT',{revision:{version:e.revision.version},component:{id:link,destination:a.processor(collector,s.root)}});
    await a.runOnce(h['H-MANIFEST-GUARD']);await waitQueue(link);await a.runOnce(collector);
    const after=await ctx.request('/connections/'+link);await ctx.request('/connections/'+link,'PUT',{revision:{version:after.revision.version},component:{id:link,destination:s.ports.VALIDATED_MANIFEST}});
    assert.equal((await a.snapshot(L['VALIDATED_MANIFEST-006'])).length,0);row.status='PASS';row.chunkCount=0;row.end=new Date().toISOString();save();continue;
   }
   if(row.stage<7){if(!row.retryAlreadyReleased)await a.runOnce(h['H-MANIFEST-GUARD']);await waitQueue(L['VALIDATED_MANIFEST-006']);row.segments.push({guard:'MANIFEST_CHECK NONEMPTY',verification:'SYNTHETIC_BOUNDARY',noBackendCall:true});await a.runOnce(p['006']);
    const converted=await capture(name+'-converted','006-008');assert.deepEqual(payload(converted[0]),expected);row.convertedHash=converted[0].hash;advance(7);}
   if(row.stage<8){await a.runOnce(p['008']);const normalized=await capture(name+'-normalized','008-009');const target=expected.map(e=>({...e,normalized:{title:e.fields.title===null?null:e.fields.title.trim(),status:e.fields.status===null?null:e.fields.status.toUpperCase()}}));assert.deepEqual(payload(normalized[0]),target);row.normalizedHash=normalized[0].hash;advance(8);}
   if(row.stage<9){await a.runOnce(p['009']);await waitQueue(L['009-010'],info.chunks);row.splitQueue=await a.snapshot(L['009-010']);assert.equal(row.splitQueue.length,info.chunks);advance(9);}
   while(row.chunks.length<info.chunks){
    const i=row.chunks.length;let chunk;
    const already=await a.snapshot(L['ERROR-HARNESS']);
    if(already.length){const held=await a.capture(name+'-chunk-'+i+'-rejected',L['ERROR-HARNESS']);assert.equal(held.length,1);chunk=held[0];}
    else{
     await a.runOnce(p['010']);const extracted=await capture(name+'-chunk-'+i+'-extracted','010-017');assert.equal(extracted.length,1);
     await a.runOnce(p['017']);await ctx.sleep(100);
     const accepted=await a.snapshot(L['017-015']);
     if(accepted.length){await a.runOnce(p['015']);const final=await capture(name+'-chunk-'+i,'CHUNK_REQUEST-HARNESS');assert.equal(final.length,1);chunk=final[0];}
     else{const rejected=await capture(name+'-chunk-'+i+'-rejected','ERROR-HARNESS');assert.equal(rejected.length,1);chunk=rejected[0];}
    }
    const body=payload(chunk),seq=body[0].chunkSeq;
    const target=expected.filter(x=>x.chunkSeq===seq).map(e=>({...e,normalized:{title:e.fields.title===null?null:e.fields.title.trim(),status:e.fields.status===null?null:e.fields.status.toUpperCase()}}));
    assert.deepEqual(body,target);assert.equal(body.length,Math.min(20,info.records-20*seq));
    const at=chunk.attributes;assert.equal(at['fragment.count'],String(info.chunks));assert.equal(at['record.count'],String(body.length));
    assert.equal(at['df.chunk.seq'],String(seq));assert.equal(at['df.chunk.key'],body[0].chunkKey);
    const rejected=at['RouteOnAttribute.Route']==='INVALID_METADATA';
    if(rejected){assert.equal(at['fragment.index'],String(seq),'Unexpected fragment mismatch beyond documented zero-based installed behavior');row.fragmentFinding='G3B1-F01';}
    else{assert.equal(at['fragment.index'],String(seq));assert.equal(at['df.stage'],'CHUNK');}
    const result={uuid:chunk.uuid,seq,key:body[0].chunkKey,count:body.length,ordinals:body.map(x=>x.ordinal),hash:chunk.hash,attributes:at,accepted:!rejected};
    if(rejected)result.retained=await retainError(ctx,a,chunk,name+'-'+seq);
    else{await a.runOnce(h['H-COLLECT-CHUNK_REQUEST']);assert.equal((await a.snapshot(L['CHUNK_REQUEST-HARNESS'])).length,0);}
    row.chunks.push(result);save();
   }
   const ordinals=row.chunks.flatMap(x=>x.ordinals).sort((a,b)=>a-b);assert.deepEqual(ordinals,Array.from({length:info.records},(_,i)=>i+1));assert.equal(new Set(row.chunks.map(x=>x.seq)).size,info.chunks);
   row.chunkCount=row.chunks.length;row.acceptedChunks=row.chunks.filter(x=>x.accepted).length;row.status=row.fragmentFinding?'BLOCKED_CONTRACT_FRAGMENT_INDEX':'PASS';row.end=new Date().toISOString();save();
  }catch(error){row.status='FAIL';row.error=error.stack;row.end=new Date().toISOString();save();
   const diagnostics={};for(const[key,id]of Object.entries(p)){const e=await a.view(id);diagnostics[key]={state:e.component.state,validation:e.component.validationStatus,errors:e.component.validationErrors,bulletins:e.bulletins,status:e.status?.aggregateSnapshot};}
   ctx.save(name+'-failure-diagnostics.json',diagnostics);throw error;}
 }
 const events=JSON.parse(await ctx.d('owned synthetic request observations',['exec',ctx.id,'cat','/tmp/g3b1-fixture-events.json']));ctx.save('synthetic-http-events.json',events);
 for(const row of results.filter(x=>['PASS','BLOCKED_CONTRACT_FRAGMENT_INDEX'].includes(x.status))){const request=events.find(x=>x.generation===row.generation);assert(request);assert.equal(request.rawHash,inv.find(x=>x.name===row.name).rawHash);}
 return{cases:results.map(x=>({name:x.name,status:x.status,chunks:x.chunkCount})),boundary:'SYNTHETIC_API_AND_MANIFEST_NO_SQL'};
}
