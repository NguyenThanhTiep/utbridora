import {randomUUID} from 'node:crypto';
import {fs,path,assert,root,hash,sleep,exec,load} from './common.mjs';
import {csv,unicode,s10,scenarioSpecs} from './tier05-fixtures.mjs';
import {assertRun,assertS10,assertNoEffects,assertAttempts,terminalCoverage} from './tier05-assertions.mjs';
import {run as apiCases} from './api-cases.mjs';
export function createCases(s){
 const j=s.j,wire=j.has('wire.json')?j.read('wire.json'):[],responses=new Map(),manifestBefore=new Map();let plan=[];
 const persist=()=>j.save('cases.json',plan),snapshot=async(label)=>{const x=await s.session.sql('snapshot',{scope:s.activeCase.scope.scope});j.save(label+'-'+Date.now()+'.json',x);return x;};
 const block=message=>{const error=Error(message);error.code='BLOCKED_SAFE_RESUME_REVIEW_REQUIRED';throw error;};
 const locate=async code=>{const t=await s.client.tree(s.groupId),p=s.client.flatten(t).flatMap(g=>g.flow.processors).find(p=>p.component.name.startsWith('DF-PROC-'+code));assert(p,'Missing processor '+code);return p;};
 async function wait(test,label,timeout=90000){const end=Date.now()+timeout;while(Date.now()<end){s.ensure();const result=await test();if(result)return result;await sleep(1000);}throw Error('CASE_DEADLINE_'+label);}
 function bodyFile(row,bytes){const dir=path.join(j.dir,'wire-bodies');fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,row.bodyHash);if(fs.existsSync(file))assert.equal(hash(fs.readFileSync(file)),row.bodyHash);else fs.writeFileSync(file,bytes,{flag:'wx'});return file;}
 async function capture(row,body){row.caseId=s.activeCase?.uuid??'READINESS';row.key=row.headers['idempotency-key'];row.mode=row.headers['x-delivery-mode']??'PREPARE';bodyFile(row,body);wire.push({...row,phase:'REQUEST_OBSERVED'});j.save('wire.json',wire);}
 async function observe(row){const current=wire.find(r=>r.wireId===row.wireId);assert(current);Object.assign(current,row,{phase:'OUTCOME_OBSERVED'});j.save('wire.json',wire);}
 async function before(row){const c=s.activeCase;if(!c)return null;
  if(row.headers['x-delivery-mode']==='MANIFEST_CHECK')manifestBefore.set(row.wireId,await snapshot('manifest-before'));
  if(c.spec.injectStatus&&row.headers['x-delivery-mode']==='CHUNK')return {status:c.spec.injectStatus};
  return null;
 }
 async function after(row,body){const c=s.activeCase;if(!c)return false;responses.set(row.wireId,body);
  const mode=row.headers['x-delivery-mode']??'PREPARE';
  if(mode==='MANIFEST_CHECK'){const original=manifestBefore.get(row.wireId);assert(original);assertNoEffects(original,await snapshot('manifest-after'));manifestBefore.delete(row.wireId);c.manifestVerified=(c.manifestVerified??0)+1;persist();}
  if(row.status>=200&&row.status<300){const state=await snapshot('committed-'+mode.toLowerCase());const ack=JSON.parse(body);const runId=mode==='PREPARE'?row.responseHeaders['df-run-id']:row.headers['x-run-id'];assert(/^[a-f0-9-]{36}$/.test(runId));c.runs??=[];if(!c.runs.includes(runId))c.runs.push(runId);
   if(mode==='PREPARE')assert(state.ingest_receipt.some(r=>r.run_id===runId&&r.receipt_kind==='PREPARE'));
   if(mode==='CHUNK'){
    assert(state.ingest_receipt.some(r=>r.id===ack.receiptId&&r.run_id===runId&&r.chunk_key===ack.chunkKey));
    if(c.spec.dropAck&&!c.dropped){c.dropped={receipt:ack,state,wireId:row.wireId};persist();return true;}
    if(c.dropped){assert.deepEqual(ack,c.dropped.receipt);assertNoEffects(c.dropped.state,state);c.replayVerified=true;}
    if(c.spec.restart==='CHUNK'&&ack.chunkSeq===0&&!c.barrier){const p=await locate('011');const current=await s.client.request('/processors/'+p.id);assert.equal(current.component.config.concurrentlySchedulableTaskCount,1,'Restart barrier requires one HTTP task');await s.client.request('/processors/'+p.id+'/run-status','PUT',{revision:{version:current.revision.version},state:'STOPPED',disconnectedNodeAcknowledged:false});c.currentHolds=[p.id];c.barrier={mode:'CHUNK',runId,receiptId:ack.receiptId,state};}
   }
   persist();
  }return false;
 }
 async function prepare(){
  if(j.has('cases.json')){plan=j.read('cases.json');assert.deepEqual(plan.map(c=>c.spec),scenarioSpecs);}
  else{plan=scenarioSpecs.map(spec=>({spec,uuid:randomUUID(),generation:randomUUID(),tasksGeneration:randomUUID(),status:'PENDING'}));persist();}
  const positive=s.baseline.diagnostics.filter(d=>!d.port.startsWith('ERROR'));for(const d of positive)await s.client.state(d.processor,'STOPPED');
  return {cases:plan.length,ids:plan.map(c=>c.spec.id),allRuntimeResultsRequireActualEvidence:true};
 }
 function paths(c){const prefix='/dataflow/inbox/fix02/'+path.basename(j.dir)+'/'+(c.location??c.uuid);return {journal:prefix+'/journal',tasks:prefix+'/tasks'};}
 async function bind(c){const ctx=s.ctx;await s.client.configure({groupId:s.groupId,caseId:c.location??c.uuid,scope:c.scope,paths:paths(c),secrets:{...ctx.secrets,truststorePath:s.truststorePath}});c.bound=true;persist();}
 async function publish(c,source,bytes,generation,{expectRejected=false}={}){const helper=path.join(root,'dataflow/nifi/integration/tier05-publish.ps1');
  s.ensure();
  const {spawn}=await import('node:child_process');const result=await new Promise((ok,no)=>{const p=spawn('powershell.exe',['-NoProfile','-File',helper,'-Session',j.dir,'-CaseId',c.location??c.uuid,'-Source',source,'-Generation',generation],{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='';const timer=setTimeout(()=>p.kill(),15000);p.stdout.on('data',b=>out+=b);p.stderr.resume();p.once('error',no);p.once('close',code=>{clearTimeout(timer);code===0?ok(JSON.parse(out)):no(Error('OWNED_PRODUCER_FAILED'));});p.stdin.on('error',()=>{});p.stdin.end(bytes.toString('base64'));});
  if(expectRejected){assert.equal(result.status,'PRODUCER_REJECTED');c.producerRejection=result;persist();return result;}
  assert(!['PRODUCER_REJECTED'].includes(result.status),'Producer rejected pipeline fixture');assert.equal(result.generation,generation);assert.equal(hash(fs.readFileSync(result.file)),hash(bytes));c.published??=[];if(!c.published.some(x=>x.generation===generation&&x.file===result.file))c.published.push({...result,sha256:hash(bytes)});persist();return result;
 }
 async function start(c,holds=[]){c.currentHolds=holds;persist();await s.client.startGroup(s.groupId,{holds});}
 async function stop(){await s.client.stopGroup(s.groupId);for(const d of s.baseline.diagnostics.filter(d=>!d.port.startsWith('ERROR')))await s.client.state(d.processor,'STOPPED');}
 async function pumpTerminals(){const c=s.activeCase;const positive=s.baseline.diagnostics.filter(d=>!d.port.startsWith('ERROR'));let pending=false;for(const d of positive)if((await s.client.queue(d.connection)).status.aggregateSnapshot.flowFilesQueued)pending=true;if(!pending)return;
  const holds=[...(c.currentHolds??[])];await stop();c.terminals??=[];
  for(const d of positive){for(const f of await s.client.queuedContents(d.connection)){const row=wire.find(r=>r.caseId===c.uuid&&r.originalUuid===f.uuid&&r.bodyHash===f.sha256&&r.status===200);assert(row,'Terminal must match an observed successful Original HTTP request');assert(d.port===(row.mode==='CHUNK'?'CHUNK_ACK':'EMPTY_ACK'));if(!c.terminals.some(t=>t.uuid===f.uuid))c.terminals.push({...f,port:d.port,wireId:row.wireId,runId:row.headers['x-run-id']});}persist();
   if((await s.client.queue(d.connection)).status.aggregateSnapshot.flowFilesQueued){await s.client.state(d.processor,'RUNNING');await wait(async()=>!(await s.client.queue(d.connection)).status.aggregateSnapshot.flowFilesQueued,'DRAIN_CAPTURED_SUCCESS',10000);await s.client.state(d.processor,'STOPPED');}}
  await start(c,holds);
 }
 async function runFor(generation){return wait(async()=>{await pumpTerminals();const state=await snapshot('poll');const r=state.ingestion_batch.find(r=>r.file_generation===generation&&r.state==='COMPLETE');return terminalCoverage(r,s.activeCase.terminals)?{run:r,state}:null;},'COMPLETE_AND_TERMINAL_ACK');}
 async function queueProof(){const result={};for(const g of s.client.flatten(await s.client.tree(s.groupId)))for(const con of g.flow.connections){const q=await s.client.queue(con.id);if(q.status.aggregateSnapshot.flowFilesQueued)result[con.id]=await s.client.queuedContents(con.id);}for(const d of s.baseline.diagnostics){const q=await s.client.queue(d.connection);if(q.status.aggregateSnapshot.flowFilesQueued)result[d.connection]=await s.client.queuedContents(d.connection);}return result;}
 async function held(p){return wait(async()=>{const t=await s.client.tree(s.groupId);for(const g of s.client.flatten(t))for(const con of g.flow.connections.filter(con=>con.component.destination.id===p.id)){const rows=await s.client.queuedContents(con.id);if(rows.length)return {connection:con.id,rows};}return null;},'HELD_QUEUE');}
 async function restartHeld(c){await stop();const before=await snapshot('restart-before'),queues=await queueProof();assert(Object.values(queues).some(rows=>rows.length),'Restart needs retained FlowFile');c.restartIntent={before,queues};persist();await s.restartNifi();const afterState=await snapshot('restart-after');assertNoEffects(before,afterState);const afterQueues=await queueProof();for(const[id,rows]of Object.entries(queues))assert.deepEqual(afterQueues[id],rows,'UUID/hash changed during clean restart');c.restarted=true;persist();await start(c);}
 async function error(c,expectStatus,expectAttempts){
  const own=()=>wire.filter((r,i)=>i>=(c.errorStart??0)&&r.caseId===c.uuid&&(expectStatus===409?r.status===409:r.mode==='CHUNK'));
  const last=await wait(async()=>{const rows=own();if(rows.length<expectAttempts)return null;const p=rows.at(-1);for(const d of s.baseline.diagnostics.filter(d=>d.port.startsWith('ERROR'))){for(const f of await s.client.queuedContents(d.connection))if(f.uuid===p.originalUuid&&f.sha256===p.bodyHash)return p;}return null;},'ERROR_RETAINED');
  await sleep(16000);s.ensure();const rows=own();assert.equal(rows.length,expectAttempts);assert.equal(last.status,expectStatus);
  assertAttempts(rows,{key:last.key,expected:expectAttempts,status:expectStatus,bodyHash:last.bodyHash,originalUuid:last.originalUuid});c.error={status:expectStatus,attempts:expectAttempts,uuid:last.originalUuid,hash:last.bodyHash};persist();
 }
 async function replayWire(c,row){const bytes=fs.readFileSync(path.join(j.dir,'wire-bodies',row.bodyHash));const headers={...row.headers};delete headers['x-correlation-id'];delete headers['x-dataflow-trace-uuid'];if(row.mode==='PREPARE'){Object.assign(headers,{'Content-Type':'application/octet-stream','X-File-Name':'journal-'+c.generation+'.ready.csv','X-Source-Format':'CSV','X-Schema-Version':'1','X-Business-Week':'2026-12-21'});}return s.ctx.backend.request(row.path,bytes,headers);}
 async function validateCompleted(c){const state=await snapshot('case-final');for(let i=0;i<c.runs.length;i++)assertRun(state,c.runs[i],c.spec.counts[i]??c.spec.counts[0]);if(c.spec.id==='S10'){assertS10(state,c.runs);const expected=JSON.parse(s10().tasks).records;const actual=state.source_record.filter(r=>r.run_id===c.runs[1]&&r.record_kind==='OCCURRENCE').sort((a,b)=>+a.ordinal-+b.ordinal).map(r=>{const cells=typeof r.original_cells==='string'?JSON.parse(r.original_cells):r.original_cells;return cells.native;});assert.deepEqual(actual,expected,'NiFi must preserve the full native task records');}
  for(const runId of c.runs){const raw=state.source_record.find(r=>r.run_id===runId&&r.record_kind==='RAW_FILE');assert(raw);const ref=path.resolve(s.ctx.backend.rawRoot,raw.raw_ref);assert(ref.startsWith(s.ctx.backend.rawRoot+path.sep));assert.equal(hash(fs.readFileSync(ref)),raw.raw_hash);assert(c.published.some(p=>p.sha256===raw.raw_hash));}
  for(const id of c.runs){const batch=state.ingestion_batch.find(r=>r.id===id);assert(terminalCoverage(batch,c.terminals),'Need actual terminal ACK, not only a SQL commit');assert.equal(state.audit_log.filter(r=>r.resource_ref===id&&r.event_type==='RAW_PREPARED').length,1);assert.equal(state.audit_log.filter(r=>r.resource_ref===id&&r.event_type==='INGEST_CHUNK_COMMITTED').length,Math.ceil(+batch.record_count/20));}
  if(c.spec.id==='UNICODE_BOM_MULTILINE')assert.deepEqual(state.source_record.filter(r=>c.runs.includes(r.run_id)&&r.record_kind==='OCCURRENCE').map(r=>+r.physical_start_line).sort((a,b)=>a-b),[2,4]);
  if(c.spec.dropAck){assert(c.replayVerified);const rows=wire.filter(r=>r.caseId===c.uuid&&r.mode==='CHUNK');assert.equal(rows.length,2);assertAttempts(rows,{key:rows[0].key,expected:2,status:200,bodyHash:rows[0].bodyHash,originalUuid:rows[0].originalUuid});}
  assert(c.manifestVerified>=c.runs.length);c.final={runs:c.runs,receiptIds:state.ingest_receipt.filter(r=>c.runs.includes(r.run_id)).map(r=>r.id),effects:state.audit_log.filter(r=>c.runs.includes(r.resource_ref)).length};persist();return state;
 }
 async function one(c){
  s.activeCase=c;c.scope??=s.ctx.backend.scopes[c.spec.scope];assert(c.scope);const continuing=c.status==='IN_PROGRESS';c.status='IN_PROGRESS';persist();
  if(c.spec.api){if(continuing)block('Interrupted API-negative requires review, not blind replay');await publish(c,'journal',c.spec.api==='rows201'?csv(201):Buffer.from('bad'),c.generation,{expectRejected:true});const startIndex=s.ctx.backend.requests.length;await apiCases(s.ctx,{names:[c.spec.api]});c.level='REAL_PRODUCER_REJECTION_AND_REAL_API_SQL_NOT_NIFI';c.apiRequests=s.ctx.backend.requests.length-startIndex;c.status='PASS_SCOPED_RUNTIME';persist();return;}
  if(continuing){if(!(c.bound&&c.published?.length))block('Ambiguous pre-publish interruption; review journal');if(c.spec.restart||c.spec.conflict||c.spec.rollback||c.spec.revoke)block('Controlled checkpoint must finish its explicit recovery path; arbitrary interruption requires review');const t=await s.client.tree(s.groupId);const allowed=new Set([c.scope.journal,c.scope.tasks]);for(const g of s.client.flatten(t))for(const con of g.flow.connections){for(const f of await s.client.listing(con.id)){const details=(await s.client.request('/flowfile-queues/'+con.id+'/flowfiles/'+f.uuid)).flowFile;const a=details.attributes??{};if(!(allowed.has(a['df.connection.id'])||c.published.some(p=>p.generation===a['df.file.generation'])))block('Unknown queued ownership; do not release');}}}
  else await bind(c);
  if(c.spec.revoke){await start(c);await publish(c,'journal',csv(1),c.generation);await runFor(c.generation);await stop();await validateCompleted(c);const prior=wire.find(r=>r.caseId===c.uuid&&r.mode==='CHUNK'&&r.status===200);assert(prior);c.priorComplete={row:prior,runId:c.runs[0]};c.runs=[];c.generation=randomUUID();c.location=randomUUID();c.errorStart=wire.length;persist();await bind(c);}
  const processor=c.spec.restart==='PREPARE'?'007':c.spec.rollback||c.spec.revoke?'011':null,p=processor?await locate(processor):null;
  await start(c,p?[p.id]:[]);
  if(!continuing){if(c.spec.id==='S10'){const data=s10();await publish(c,'journal',data.journal,c.generation);await runFor(c.generation);await publish(c,'tasks',data.tasks,c.tasksGeneration);}else await publish(c,'journal',c.spec.id==='UNICODE_BOM_MULTILINE'?unicode():csv(c.spec.counts[0]),c.generation);}
  if(c.spec.restart==='PREPARE'){await held(p);const state=await snapshot('prepare-committed');assert(state.ingest_receipt.some(r=>r.run_id===c.runs[0]&&r.receipt_kind==='PREPARE'));await restartHeld(c);}
  if(c.spec.restart==='CHUNK'){await wait(()=>c.barrier,'FIRST_CHUNK_COMMITTED');await held(await locate('011'));await restartHeld(c);}
  if(c.spec.rollback||c.spec.revoke){const heldData=await held(p);const route='/flowfile-queues/'+heldData.connection+'/flowfiles/'+heldData.rows[0].uuid+'/content';const content=await s.client.raw(route);assert.equal(content.status,200);const rows=JSON.parse(content.bytes);const beforeState=await snapshot('fault-before');
   if(c.spec.rollback){const first=rows[0];const fault=await s.session.sql('fault-chunk',{...c.scope,rawRoot:s.ctx.backend.rawRoot,storageOwner:s.ctx.backend.owner,verifier:s.ctx.backend.verifier,runId:first.runId??c.runs[0],chunkKey:first.chunkKey,correlation:randomUUID(),bodyBase64:content.bytes.toString('base64')});assert.equal(fault.sqlCode,1142);assertNoEffects(beforeState,await snapshot('rollback-after'));c.rollbackProof={level:'REAL_SERVICE_SQL_FAULT_NOT_HTTP_INJECTED',sqlCode:1142};}
   else{await s.session.sql('grant-fixture',{...c.scope,connection:c.scope.scope,action:'REVOKE'});c.revokedBaseline=await snapshot('revoked-before-dispatch');}
   await s.client.state(p.id,'RUNNING');
  }
  if(c.spec.injectStatus){await error(c,c.spec.injectStatus,c.spec.injectStatus===429?1:3);const state=await snapshot('injected-after');for(const id of c.runs)assert.equal(state.ingest_receipt.filter(r=>r.run_id===id&&r.receipt_kind==='CHUNK').length,0);c.level='REAL_NIFI_CONTROLLED_TRANSPORT_FAULT_NOT_BACKEND_STATUS';}
  else if(c.spec.revoke){await error(c,403,1);assertNoEffects(c.revokedBaseline,await snapshot('revoke-denied'));const replay=await replayWire(c,c.priorComplete.row);assert.equal(replay.status,403);assertNoEffects(c.revokedBaseline,await snapshot('cached-receipt-replay-denied'));const bytes=fs.readFileSync(path.join(j.dir,'wire-bodies',c.priorComplete.row.bodyHash));const bad=await s.ctx.backend.request(c.priorComplete.row.path,bytes,{...c.priorComplete.row.headers,Authorization:'Bearer '+randomUUID()});assert.equal(bad.status,401);assertNoEffects(c.revokedBaseline,await snapshot('bad-credential-denied'));c.level='REAL_NIFI_CURRENT_GRANT_DENIAL_WITH_SEPARATE_API_CACHED_REPLAY';}
  else{
   await runFor(c.spec.id==='S10'?c.tasksGeneration:c.generation);await stop();const completed=await validateCompleted(c);
   const prepareRow=wire.find(r=>r.caseId===c.uuid&&r.mode==='PREPARE'&&r.status===201);
   if(c.spec.replay){const response=await replayWire(c,prepareRow);assert.equal(response.status,200);assertNoEffects(completed,await snapshot('prepare-replay'));c.level='REAL_PIPELINE_WITH_SEPARATE_API_REPLAY';}
   if(c.spec.conflict){c.location=randomUUID();persist();await bind(c);await start(c);await publish(c,'journal',Buffer.from(csv(1).toString().replace('Synthetic work','Changed work')),c.generation);await error(c,409,1);assertNoEffects(completed,await snapshot('real409-after'));c.level='REAL_NIFI_BACKEND409_IMMUTABLE_PUBLISHED_FILES';}
   if(c.spec.restart==='CHUNK'){const first=wire.find(r=>r.caseId===c.uuid&&r.mode==='CHUNK'&&r.headers['x-chunk-seq']==='0');const response=await replayWire(c,first);assert.equal(response.status,200);assert.equal(response.json.runState,'PARTIAL');assertNoEffects(completed,await snapshot('historical-chunk-replay'));}
   if(c.spec.id==='S10')assert.equal(wire.filter(r=>r.caseId===c.uuid).length,6);
   c.level??='REAL_PRODUCER_NIFI_BACKEND_MYSQL';
  }
  await stop();c.status='PASS_SCOPED_RUNTIME';c.physicalNiFiRequests=wire.filter(r=>r.caseId===c.uuid).length;persist();
 }
 async function runAll(){for(const c of plan){if(c.status==='PASS_SCOPED_RUNTIME')continue;try{await one(c);}catch(error){c.failure={at:new Date().toISOString(),status:error.code?.startsWith('BLOCKED')?'BLOCKED':'FAIL',code:error.code??'CASE_ASSERTION_OR_EXECUTION_FAILED',message:j.redact(error.message)};persist();try{j.save('failure-queues-'+Date.now()+'.json',await queueProof());j.save('failure-diagnostics-'+Date.now()+'.json',await s.client.diagnostics(s.groupId));}catch{}throw error;}}return {cases:plan.length,status:'RUNTIME_SCENARIOS_COMPLETED_REQUIRES_REVIEW'};}
 async function finalSql(){for(const c of plan){s.activeCase=c;const state=await snapshot('final-observer');if(c.final)for(const id of c.final.receiptIds)assert(state.ingest_receipt.some(r=>r.id===id));}return {observedCases:plan.length};}
 async function evidence(){const uuids=[...new Set(wire.map(r=>r.originalUuid).filter(Boolean))];for(const uuid of uuids){const p=await s.client.provenance({uuid});assert(p.provenanceEvents?.length,'Missing native provenance');j.save('provenance-'+uuid+'.json',p);j.save('lineage-'+uuid+'.json',await s.client.lineage(uuid));const rows=wire.filter(r=>r.originalUuid===uuid&&r.status===200&&r.mode!=='PREPARE');if(rows.length){const guard=await locate('012');assert(p.provenanceEvents.some(e=>e.componentId===guard.id),'ACK must traverse the native guard');}}
  j.save('final-diagnostics.json',await s.client.diagnostics(s.groupId));
  const business=wire.filter(r=>r.caseId!=='READINESS');j.save('case-summary.json',{at:new Date().toISOString(),canonicalCases:plan.length,levels:plan.map(c=>({id:c.spec.id,status:c.status,level:c.level,requests:c.physicalNiFiRequests??0,apiRequests:c.apiRequests??0})),requestsReceivedAtRelay:business.length,requestsForwardedToBackend:business.filter(r=>r.forwarded===true).length,controlledTransportResponses:business.filter(r=>r.forwarded===false).length,uncertainOutcomes:business.filter(r=>r.phase!=='OUTCOME_OBSERVED').length,readinessExcluded:true,fullTasks:'PARTIAL',fullGateAtoE:'NOT_RUN',runtimeAcceptanceRequiresReview:true});}
 return {capture,before,after,observe,prepare,runAll,finalSql,evidence,count:scenarioSpecs.length};
}
