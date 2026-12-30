import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import{retainError}from'./retain-error.mjs';
const {pipeline}=await import('./fix01-pipeline.mjs?v='+Date.now());
export async function run(ctx){assert.equal(JSON.parse(fs.readFileSync(path.join(ctx.dir,'index-rule-transition.json'),'utf8')).status,'PASS_ONLY_INDEX_EQUALITY_CHANGED');
 const z=pipeline(ctx),{a,p,L,h,wait,capture}=z,results=[],delivered=new Set(),runSeq=new Set();
 const names=['s10-journal','s10-tasks','count-1','count-19','count-20','count-21','count-200','csv-multiline','json-native','count-0'];
 for(const name of names){const row={name,oldCaseId:'J/'+name,status:'RUNNING',start:new Date().toISOString(),chunks:[]};results.push(row);ctx.save('native-journey-results.json',results);
  try{const {r,info,expected}=await z.toSplit(name);Object.assign(row,{runId:info.run,generation:r.generation,records:info.records,expectedChunks:info.chunks,rawHash:r.rawHash,syntheticBoundary:r.syntheticBoundary});
   if(!info.records){assert.equal(r.children.length,0);Object.assign(row,{status:'PASS',chunkCount:0,splitterInvocations:r.splitterInvocations,emptyBoundary:r.empty,end:new Date().toISOString()});ctx.save('native-journey-results.json',results);continue;}
   const nativeById=new Map(r.children.map(child=>[child.uuid,child]));row.directChildren=r.children.map(child=>({uuid:child.uuid,nativeIndex:child.observedIndex,independentPayloadSeq:child.independentSeq,records:child.independentCount,hash:child.hash,fragmentIdentifier:child.attributes['fragment.identifier']}));
   assert.deepEqual(row.directChildren.map(x=>Number(x.nativeIndex)).sort((a,b)=>a-b),Array.from({length:info.chunks},(_,i)=>i));
   for(let i=0;i<info.chunks;i++){
    await a.runOnce(p['010']);const extracted=await capture(name+'-'+i+'-010','010-017');assert.equal(extracted.length,1);const input=extracted[0],native=nativeById.get(input.uuid);assert(native);assert.equal(input.hash,native.hash);const body=JSON.parse(input.content),seq=body[0].chunkSeq;
    assert.equal(input.attributes['fragment.index'],String(seq));assert.equal(input.attributes['df.chunk.seq'],String(seq));assert.equal(input.attributes['df.chunk.key'],body[0].chunkKey);
    const expectedBody=expected.filter(e=>e.chunkSeq===seq);assert.deepEqual(body,expectedBody);assert.equal(body.length,Math.min(20,info.records-20*seq));
    assert.equal(input.attributes['fragment.count'],String(info.chunks));assert.equal(input.attributes['record.count'],String(body.length));
    await a.runOnce(p['017']);await ctx.sleep(150);
    const errors=await a.snapshot(L['ERROR-HARNESS']);if(errors.length){const rejected=await a.capture(name+'-'+i+'-unexpected-error',L['ERROR-HARNESS']);row.unexpectedError=await retainError(ctx,a,rejected[0],name+'-unexpected');throw new Error('Valid native child reached ERROR');}
    const valid=await capture(name+'-'+i+'-017','017-015');assert.equal(valid.length,1);assert.equal(valid[0].uuid,native.uuid);assert.equal(valid[0].hash,native.hash);assert.equal(valid[0].attributes['RouteOnAttribute.Route'],'VALID_METADATA');
    await a.runOnce(p['015']);const terminal=await capture(name+'-'+i+'-015-CHUNK_REQUEST','CHUNK_REQUEST-HARNESS');assert.equal(terminal.length,1);const out=terminal[0];assert.equal(out.uuid,native.uuid);assert.equal(out.hash,native.hash);assert.deepEqual(JSON.parse(out.content),body);
    for(const key of['df.expected.runId','df.expected.connectionId','df.expected.recordCount','df.expected.chunkCount','df.chunk.runId','df.chunk.connectionId','df.chunk.seq','df.chunk.key','df.config.generation','df.config.correlation'])assert.equal(out.attributes[key],input.attributes[key]);
    assert.equal(out.attributes['df.stage'],'CHUNK');assert.equal(out.attributes['df.http.retries'],'0');assert(!delivered.has(out.uuid));delivered.add(out.uuid);const business=info.run+'/'+seq;assert(!runSeq.has(business));runSeq.add(business);
    row.chunks.push({uuid:out.uuid,runId:info.run,seq,index:Number(input.attributes['fragment.index']),records:body.length,fragmentCount:Number(input.attributes['fragment.count']),recordCount:Number(input.attributes['record.count']),key:body[0].chunkKey,fragmentIdentifier:input.attributes['fragment.identifier'],ordinals:body.map(x=>x.ordinal),nativeHash:native.hash,after010Hash:input.hash,after017Hash:valid[0].hash,atChunkRequestHash:out.hash,route:'VALID_METADATA',initializer015Calls:1,syntheticSeed:false});ctx.save('native-journey-results.json',results);
    await a.runOnce(h['H-COLLECT-CHUNK_REQUEST']);assert.equal((await a.snapshot(L['CHUNK_REQUEST-HARNESS'])).length,0);
   }
   assert.deepEqual(row.chunks.flatMap(x=>x.ordinals).sort((a,b)=>a-b),Array.from({length:info.records},(_,i)=>i+1));assert.equal(row.chunks.length,info.chunks);row.chunkCount=row.chunks.length;row.status='PASS';row.end=new Date().toISOString();ctx.save('native-journey-results.json',results);
  }catch(error){row.status='FAIL';row.error=error.stack;row.end=new Date().toISOString();ctx.save('native-journey-results.json',results);throw error;}
 }
 const nonempty=results.filter(x=>x.records>0);assert.equal(nonempty.length,9);assert.equal(nonempty.reduce((n,x)=>n+x.records,0),284);assert.equal(delivered.size,19);assert.equal(runSeq.size,19);
 const events=JSON.parse(await ctx.d('new FIX01 synthetic API009 observations',['exec',ctx.id,'cat','/tmp/g3b1-fixture-events.json']));ctx.save('synthetic-http-events.json',events);assert(events.every(x=>x.boundary==='SYNTHETIC_NO_SQL'&&x.status===201));
 const summary={status:'PASS_9_NATIVE_JOURNEYS_19_CHILDREN_PLUS_EMPTY',nativeJourneys:9,nativeRecords:284,nativeChunks:19,uniqueDeliveredUuids:delivered.size,emptyChunks:0,newHttpChunkRequests:0,verification:'NIFI_RUNTIME_VERIFIED',boundaries:'API009_AND_MANIFEST_SYNTHETIC; no SQL or PG02'};ctx.save('native-summary.json',summary);return summary;
}
