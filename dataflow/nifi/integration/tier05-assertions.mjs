import assert from 'node:assert/strict';
export function terminalCoverage(run,terminals=[]){if(!run||run.state!=='COMPLETE')return false;const rows=terminals.filter(t=>t.runId===run.id),count=+run.record_count;return rows.length===Math.max(1,Math.ceil(count/20))&&new Set(rows.map(t=>t.uuid)).size===rows.length&&rows.every(t=>/^[a-f0-9-]{36}$/.test(t.uuid)&&/^[a-f0-9]{64}$/.test(t.sha256)&&t.port===(count===0?'EMPTY_ACK':'CHUNK_ACK'));}
export function assertNoEffects(before,after){assert.deepEqual(after,before,'Unexpected durable effects');}
export function assertRun(snapshot,runId,count){
 const run=snapshot.ingestion_batch.find(r=>r.id===runId);assert(run);assert.equal(run.state,'COMPLETE');assert.equal(+run.terminal_count,count);
 const occurrences=snapshot.source_record.filter(r=>r.run_id===runId&&r.record_kind==='OCCURRENCE');assert.equal(occurrences.length,count);
 const receipts=snapshot.ingest_receipt.filter(r=>r.run_id===runId);assert.equal(receipts.filter(r=>r.receipt_kind==='PREPARE').length,1);
 const chunks=receipts.filter(r=>r.receipt_kind==='CHUNK');assert.equal(chunks.length,Math.ceil(count/20));assert.equal(new Set(chunks.map(r=>+r.chunk_seq)).size,chunks.length);
 assert.equal(+run.accepted_count + +run.duplicate_count + +run.invalid_count,count);
 return {count,receipts:receipts.length};
}
export function assertS10(snapshot,runs){
 assert.equal(runs.length,2);assertRun(snapshot,runs[0],11);assertRun(snapshot,runs[1],9);
 assert.equal(snapshot.ingest_receipt.filter(r=>runs.includes(r.run_id)).length,4);
 const effects=snapshot.audit_log.filter(r=>runs.includes(r.resource_ref)&&['RAW_PREPARED','INGEST_CHUNK_COMMITTED'].includes(r.event_type));assert.equal(effects.length,4);
}
export function assertAttempts(observations,{key,expected,status,bodyHash,originalUuid}){
 const rows=observations.filter(r=>r.key===key);assert.equal(rows.length,expected);assert(expected>=1&&expected<=3);
 if([409,429].includes(status))assert.equal(expected,1);
 for(const r of rows){assert.equal(r.bodyHash,bodyHash);assert.equal(r.originalUuid,originalUuid);}
 for(let i=1;i<rows.length;i++)assert(Date.parse(rows[i].at)-Date.parse(rows[i-1].at)>=5000);
}
export const CASES=[
 ['S10','JOURNAL_11_TASKS_9'],['EMPTY','ZERO_CHUNKS'],['MALFORMED','REJECT'],
 ...[0,20,21,200,201].map(n=>['BOUNDARY_'+n,n>200?'REJECT':String(Math.ceil(n/20))+'_CHUNKS']),
 ['UNICODE_BOM_MULTILINE','LOCATOR_AND_NATIVE_TYPES'],['MANIFEST_READ_ONLY','SQL_UNCHANGED'],
 ['GENERATION_REPLAY','ORIGINAL_RECEIPT_NO_EFFECT'],['C-F04-14','409_NO_OVERWRITE_NO_RETRY'],
 ['ACK_LOSS','OBSERVER_COMMIT_THEN_RETRY_SAME_RECEIPT'],['RETRY_EXHAUSTED','MAX_3_SAME_ORIGINAL'],
 ['HTTP409','ONE_REQUEST'],['HTTP429','ONE_REQUEST'],['ROLLBACK','SQL_UNCHANGED_THEN_RECOVERY'],
 ['CURRENT_GRANTS','REVOKED_REPLAY_DENIED'],['C-F04-08','RESTART_AFTER_PREPARE'],['C-F04-09','RESTART_AFTER_CHUNK']
].map(([id,expected])=>({id,expected,status:'SOURCE_IMPLEMENTED',runtime:'NOT_RUN'}));
