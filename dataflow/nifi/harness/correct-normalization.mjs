import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {retainError} from './retain-error.mjs';
const {api}=await import('./flow-api.mjs?v='+Date.now());
export async function run(ctx){const a=api(ctx),s=a.state,p=s.processors,L=s.links;
 const retained=[];let errors=await a.snapshot(L['ERROR-HARNESS']);
 while(errors.length){const rows=await a.capture('pending-error-before-correction-'+retained.length,L['ERROR-HARNESS']);const row=rows[0];const proof=await retainError(ctx,a,row,'pending-correction-'+retained.length);retained.push({...proof,attributes:row.attributes});errors=await a.snapshot(L['ERROR-HARNESS']);}
 const fpath=path.join(ctx.dir,'f04-results.json'),f04=JSON.parse(fs.readFileSync(fpath,'utf8'));const removed=f04.find(x=>x.id==='C-F04-11');
 const spec=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-spec.json'),'utf8')).find(x=>x.name==='f04-removed');
 const found=retained.find(x=>x.attributes.filename?.includes(spec.generation));assert(found,'Missing-file failure not found among retained error FlowFiles');
 removed.priorDriverFailure={status:removed.status,error:removed.error,end:removed.end};removed.status='PASS';removed.actual={kind:'ERROR_RETAINED',...found};removed.correction='Driver initially observed before the5sec penalized error passed the output port; real missing-file failure now captured and retained';delete removed.error;ctx.save('f04-results.json',f04);
 await a.configure(p['008'],{'/normalized/title':null,'/normalized/status':null,
  '/normalized/title[not(isEmpty(/fields/title))]':'trim(/fields/title)','/normalized/title[isEmpty(/fields/title)]':'/fields/title',
  '/normalized/status[not(isEmpty(/fields/status))]':'toUpperCase(/fields/status)','/normalized/status[isEmpty(/fields/status)]':'/fields/status'});
 const results=JSON.parse(fs.readFileSync(path.join(ctx.dir,'journey-results.json'),'utf8'));const row=results.find(x=>x.name==='json-native');
 const fixture=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-data',row.generation+'.json'),'utf8'));
 const attrs=Object.fromEntries(Object.entries(row.manifest.attributes).filter(([k])=>k.startsWith('df.')||k.startsWith('df-')));
 await a.configure(s.harness['H-SEED'],{'Custom Text':JSON.stringify(fixture.envelopes),'Batch Size':'1','Data Format':'Text','Unique FlowFiles':'false',...attrs});await a.runOnce(s.harness['H-SEED']);
 row.parseCorrectionFailure={error:row.error,retained:retained.filter(x=>x.attributes['record.error.message'])};row.stage=6;row.retryAlreadyReleased=true;delete row.status;delete row.error;ctx.save('journey-results.json',results);
 ctx.save('normalization-null-correction.json',{retained,method:'Four mutually exclusive RecordPath targets selected by immutable source null/empty; no update ordering dependency; same normalized fields only'});
 return{retained:retained.map(x=>({uuid:x.uuid,connection:x.connection})),recordPath:'DISJOINT_SOURCE_PREDICATES'};
}
