import {randomUUID} from 'node:crypto';
import {fs,path,assert,root,load,hash} from './common.mjs';
const HEADER='schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision\n';
const csv=n=>Buffer.from(HEADER+Array.from({length:n},(_,i)=>`1,J${i+1},AN01,2026-12-22,W${i+1},Synthetic work ${i+1},done,2026-12-22T10:00:00+07:00,1\n`).join(''));
const normalize=rows=>structuredClone(rows).map(r=>({...r,normalized:{title:typeof r.fields.title==='string'?r.fields.title.trim():r.fields.title,status:typeof r.fields.status==='string'?r.fields.status.trim().toUpperCase():r.fields.status}}));

export async function run(ctx,action={}){
 const b=ctx.backend;assert(b,'Backend readiness prerequisite');ctx.ensure();
 const resultPath=path.join(ctx.dir,'03-api-cases.json'),history=fs.existsSync(resultPath)?load(ctx.dir,'03-api-cases.json'):[];
 const selected=action.names??Object.keys(b.scopes);
 const unresolved=history.filter(r=>r.status==='FAIL'&&!history.some(p=>p.name===r.name&&p.scope===r.scope&&p.status==='PASS'));
 assert(unresolved.every(r=>selected.includes(r.name)),'Unresolved prior API case');
 const snapshot=async(scope,label)=>{const value=await ctx.javaTool('snapshot',{scope});ctx.save('03-sql-'+label+'.json',value);return value;};
 async function prepare(s,bytes,format='CSV',generation=randomUUID(),kind='journal'){
  const r=await b.request('/internal/v1/raw-files:prepare',bytes,{'Content-Type':'application/octet-stream','X-File-Generation':generation,'Idempotency-Key':generation,'X-Connection-Id':s[kind],'X-File-Name':generation+'.ready.'+(format==='CSV'?'csv':'json'),'X-Source-Format':format,'X-Schema-Version':'1','X-Business-Week':'2026-12-21'});
  return {...r,generation,runId:r.headers['df-run-id'],connection:s[kind],bytes};
 }
 const dispatch=(p,mode,rows,seq,key)=>b.request('/internal/v1/ingest-chunks',rows,{'X-Connection-Id':p.connection,'X-Run-Id':p.runId,'X-Delivery-Mode':mode,'Idempotency-Key':key??p.runId,...(seq===undefined?{}:{'X-Chunk-Seq':String(seq)})});
 async function complete(s,p,label,repeat=false){
  assert.equal(p.status,201);assert(Array.isArray(p.json));const count=p.json.length;assert.equal(+p.headers['df-record-count'],count);assert.equal(+p.headers['df-expected-chunks'],Math.ceil(count/20));
  const before=await snapshot(s.scope,label+'-before-manifest');
  const mc=await dispatch(p,'MANIFEST_CHECK',Buffer.from(p.body));assert.equal(mc.status,200);assert.equal(mc.json.recordCount,count);assert.equal(mc.json.runId,p.runId);assert.equal(mc.json.connectionId,p.connection);
  if(repeat){const replay=await dispatch(p,'MANIFEST_CHECK',Buffer.from(p.body));assert.equal(replay.status,200);assert.deepEqual(replay.json,mc.json);}
  assert.deepEqual(await snapshot(s.scope,label+'-after-manifest'),before,'MANIFEST_CHECK must be read-only');
  const receipts=[];
  for(let seq=0;seq<Math.ceil(count/20);seq++){
   const rows=normalize(p.json.slice(seq*20,(seq+1)*20));assert(rows.every((r,i)=>r.chunkSeq===seq&&r.ordinal===seq*20+i+1));
   const ack=await dispatch(p,'CHUNK',rows,seq,rows[0].chunkKey);assert.equal(ack.status,200);assert.equal(ack.json.chunkSeq,seq);assert.equal(ack.json.chunkKey,rows[0].chunkKey);assert.equal(ack.json.terminalCount,rows.length);assert.equal(ack.json.accepted+ack.json.duplicate+ack.json.invalid,rows.length);receipts.push({request:rows,receipt:ack.json});
  }
  const after=await snapshot(s.scope,label+'-complete');const run=after.ingestion_batch.find(x=>x.id===p.runId);assert(run);assert.equal(run.state,'COMPLETE');assert.equal(+run.terminal_count,count);
  const occurrence=after.source_record.filter(x=>x.run_id===p.runId&&x.record_kind==='OCCURRENCE');assert.equal(occurrence.length,count);
  const raw=after.source_record.find(x=>x.run_id===p.runId&&x.record_kind==='RAW_FILE');assert(raw);assert.equal(raw.raw_hash,hash(p.bytes));
  const rawPath=path.resolve(b.rawRoot,raw.raw_ref);assert(rawPath.startsWith(b.rawRoot+path.sep));assert.equal(hash(fs.readFileSync(rawPath)),hash(p.bytes));
  const sqlReceipts=after.ingest_receipt.filter(x=>x.run_id===p.runId);assert.equal(sqlReceipts.filter(x=>x.receipt_kind==='PREPARE').length,1);assert.equal(sqlReceipts.filter(x=>x.receipt_kind==='CHUNK').length,receipts.length);
  for(const r of receipts)assert(sqlReceipts.some(x=>x.id===r.receipt.receiptId&&x.chunk_key===r.receipt.chunkKey));
  return {runId:p.runId,count,receipts,after};
 }
 for(const name of selected){
  ctx.ensure();const s=b.scopes[name];assert(s,name);if(history.some(r=>r.name===name&&r.scope===s.scope&&r.status==='PASS'))continue;
  const attempt=history.filter(r=>r.name===name).length+1,label=name+'-a'+attempt,row={name,scope:s.scope,attempt,at:new Date().toISOString(),level:'REAL_SPRING_BOOT_HTTPS_REAL_MYSQL_API_CLIENT_NO_NIFI'},start=b.requests.length;
  try{
   if(name==='S10'){
    const j=await complete(s,await prepare(s,fs.readFileSync(path.join(root,'dataflow/demo/fixtures/journal.csv'))),label+'-journal');
    const t=await complete(s,await prepare(s,fs.readFileSync(path.join(root,'dataflow/demo/fixtures/tasks.json')),'JSON',randomUUID(),'tasks'),label+'-tasks');
    assert.equal(j.count,11);assert.equal(t.count,9);assert.equal(b.requests.length-start,6);const data=t.after;assert.equal(data.source_record.filter(x=>x.record_kind==='OCCURRENCE').length,20);assert.equal(data.ingest_receipt.length,4);row.runs=[j.runId,t.runId];row.terminalCount=20;row.receipts=data.ingest_receipt.map(x=>({id:x.id,kind:x.receipt_kind,seq:x.chunk_seq}));row.classification=data.ingestion_batch.map(x=>({run:x.id,accepted:x.accepted_count,duplicate:x.duplicate_count,invalid:x.invalid_count}));
   }else if(name==='empty'||/^rows(20|21|200)$/.test(name)){
    const n=name==='empty'?0:+name.slice(4),p=await prepare(s,csv(n));const result=await complete(s,p,label,true);row.count=n;row.chunkSizes=result.receipts.map(x=>x.receipt.terminalCount);
    if(n===21){const before=await snapshot(s.scope,label+'-before-replay-after-complete'),first=result.receipts[0],replay=await dispatch(p,'CHUNK',first.request,0,first.receipt.chunkKey);assert.equal(replay.status,200);assert.deepEqual(replay.json,first.receipt);assert.equal(replay.json.runState,'PARTIAL');assert.deepEqual(await snapshot(s.scope,label+'-after-replay-after-complete'),before);row.replayHistoricalPartialAfterComplete=true;}
   }else if(['rows201','largeRaw','zeroByte','malformed'].includes(name)){
    const bytes=name==='rows201'?csv(201):name==='largeRaw'?Buffer.alloc(2*1024*1024+1,65):name==='zeroByte'?Buffer.alloc(0):Buffer.from(HEADER+'"unterminated');const p=await prepare(s,bytes);const expected=name==='largeRaw'?413:422;assert.equal(p.status,expected);row.httpStatus=p.status;row.code=p.json.error.code;row.after=await snapshot(s.scope,label+'-negative');
   }else if(name==='unicodeBOM'){
    const data=Buffer.from('\ufeff'+HEADER+'1,U1,AN01,2026-12-22,W1,"\u0110\u1ed1i so\u00e1t, d\u1eef li\u1ec7u\r\nLogistics",done,2026-12-22T10:00:00+07:00,1\r\n1,U2,AN01,2026-12-22,W2,Second,done,2026-12-22T11:00:00+07:00,1\r\n');const r=await complete(s,await prepare(s,data),label);assert.equal(r.count,2);row.count=2;row.locators=r.after.source_record.filter(x=>x.record_kind==='OCCURRENCE').map(x=>x.physical_start_line).sort((a,b)=>a-b);assert.deepEqual(row.locators,[2,4]);
   }else if(name==='nativeJSON'){
    const records=Array.from({length:3},(_,i)=>({taskKey:'N'+i,assigneeAccountId:'TASK-AN',workRef:'WN'+i,title:'Native '+i,status:'DONE',createdAt:'2026-12-21T08:00:00+07:00',updatedAt:'2026-12-22T10:00:00+07:00',sourceRevision:'1'}));records[1].title=null;delete records[2].title;const data=Buffer.from(JSON.stringify({schemaVersion:'1',sourceMode:'FULL_WEEK_SNAPSHOT',taskSystemId:'TASKSYS',projectId:'ABC',capturedAt:'2026-12-22T10:00:00+07:00',records}));const r=await complete(s,await prepare(s,data,'JSON',randomUUID(),'tasks'),label);assert.equal(r.count,3);const native=r.after.source_record.filter(x=>x.record_kind==='OCCURRENCE').sort((a,b)=>a.ordinal-b.ordinal).map(x=>typeof x.original_cells==='string'?JSON.parse(x.original_cells):x.original_cells);assert.equal(native[1].native.title,null);assert(!Object.hasOwn(native[2].native,'title'));row.nativeNullAndMissingPreserved=true;
   }else if(name==='manifestBad'){
    const p=await prepare(s,csv(2));assert.equal(p.status,201);const before=await snapshot(s.scope,label+'-before');row.variants=[];
    for(const variant of ['order','ordinal','count','content','run','key']){let body=structuredClone(p.json),copy={...p};if(variant==='order')body.reverse();if(variant==='ordinal')body[0].ordinal=2;if(variant==='count')body.pop();if(variant==='content')body[0].fields.title='changed';if(variant==='run')copy.runId=randomUUID();const r=await dispatch(copy,'MANIFEST_CHECK',body,undefined,variant==='key'?randomUUID():copy.runId);const expected=variant==='run'?404:variant==='key'?400:409;assert.equal(r.status,expected,variant);row.variants.push({variant,status:r.status,code:r.json.error.code});}
    assert.deepEqual(await snapshot(s.scope,label+'-after'),before);
   }else if(name==='auth'){
    const before=await snapshot(s.scope,label+'-before');const headers={'Content-Type':'application/octet-stream','X-Connection-Id':s.journal,'X-File-Generation':randomUUID(),'X-File-Name':'auth.ready.csv','X-Source-Format':'CSV','X-Schema-Version':'1','X-Business-Week':'2026-12-21'};headers['Idempotency-Key']=headers['X-File-Generation'];const bad=await b.request('/internal/v1/raw-files:prepare',csv(1),{...headers,Authorization:'Bearer '+randomUUID().replaceAll('-','')});assert.equal(bad.status,401);const outside=await b.request('/internal/v1/raw-files:prepare',csv(1),{...headers,'X-Connection-Id':randomUUID()});assert.equal(outside.status,403);assert.deepEqual(await snapshot(s.scope,label+'-after'),before);row.credential401=true;row.outsideConnection403=true;
   }else if(name==='conflict'){
    const generation=randomUUID(),p=await prepare(s,csv(1),'CSV',generation);assert.equal(p.status,201);const before=await snapshot(s.scope,label+'-before-replay');const replay=await prepare(s,csv(1),'CSV',generation);assert.equal(replay.status,200);assert.equal(replay.runId,p.runId);assert.equal(replay.body,p.body);assert.deepEqual(await snapshot(s.scope,label+'-after-replay'),before);const conflict=await prepare(s,csv(2),'CSV',generation);assert.equal(conflict.status,409);assert.equal(conflict.json.error.code,'DF_FILE_VERSION_CONFLICT');assert.deepEqual(await snapshot(s.scope,label+'-after-conflict'),before);row.F04_14='PASS_REAL_API_ONLY_NIFI_409_NOT_RUN';
   }else if(name==='rollback'){
    const p=await prepare(s,csv(1));assert.equal(p.status,201);const rows=normalize(p.json),before=await snapshot(s.scope,label+'-before');row.fault=await ctx.javaTool('fault-chunk',{...s,rawRoot:b.rawRoot,storageOwner:b.owner,verifier:b.verifier,runId:p.runId,chunkKey:rows[0].chunkKey,correlation:randomUUID(),bodyBase64:Buffer.from(JSON.stringify(rows)).toString('base64')});assert.equal(row.fault.sqlCode,1142);assert.deepEqual(await snapshot(s.scope,label+'-after-fault'),before);const recovery=await dispatch(p,'CHUNK',rows,0,rows[0].chunkKey);assert.equal(recovery.status,200);assert.equal(recovery.json.terminalCount,1);row.httpRecovery=true;row.rollbackLevel='SERVICE_REAL_SQL_FAULT_NOT_HTTP_FAULT';
   }else if(name==='largeChunk'){
    const p=await prepare(s,csv(1));assert.equal(p.status,201);const before=await snapshot(s.scope,label+'-before'),data=Buffer.from(JSON.stringify([{...normalize(p.json)[0],normalized:{title:'X'.repeat(2*1024*1024),status:'DONE'}}]));const r=await dispatch(p,'CHUNK',data,0,p.json[0].chunkKey);assert.equal(r.status,413);assert.equal(r.json.error.code,'DF_INPUT_LIMIT');assert.deepEqual(await snapshot(s.scope,label+'-after'),before);row.actualChunkBytes=data.length;
   }else if(name==='revoke'||name==='alias'){
    const p=await prepare(s,csv(1)),r=await complete(s,p,label);const receipt=r.receipts[0];row.fixture=await ctx.javaTool('grant-fixture',{...s,connection:name==='revoke'?s.scope:s.journal,action:name==='revoke'?'REVOKE':'BAD_ALIAS'});const before=await snapshot(s.scope,label+'-after-fixture');const replay=await dispatch(p,'CHUNK',receipt.request,0,receipt.receipt.chunkKey);assert.equal(replay.status,403);assert.deepEqual(await snapshot(s.scope,label+'-after-denial'),before);row.cachedSuccessDenied=true;
   }else throw Error('Unknown approved case '+name);
   row.status='PASS';row.physicalRequests=b.requests.length-start;row.logicalHttpUnits=new Set(b.requests.slice(start).map(x=>x.path+'/'+x.key)).size;row.requestCorrelations=b.requests.slice(start).map(x=>x.correlation);history.push(row);ctx.save('03-api-cases.json',history);console.log('B2B API '+name+' PASS '+row.physicalRequests+' requests');
  }catch(error){row.status='FAIL';row.error=error.stack;row.physicalRequests=b.requests.length-start;history.push(row);ctx.save('03-api-cases.json',history);throw error;}
 }
 return {level:'REAL_HTTPS_REAL_MYSQL_API_ONLY',passNames:new Set(history.filter(r=>r.status==='PASS').map(r=>r.name)).size,selected:selected.length,nifiIntegration:'NOT_RUN',faultRollback:'SERVICE_SQL_SEPARATE_FROM_HTTP'};
}
