import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const {api}=await import('./flow-api.mjs?v='+Date.now());
export async function run(ctx){
 const a=api(ctx),s=a.state,p=s.processors,L=s.links;
 await a.configure(p['008'],{'/normalized/title':"trim(/fields/title[not(isEmpty(.)) or . = ''])",'/normalized/status':"toUpperCase(/fields/status[not(isEmpty(.)) or . = ''])"});
 const source=await a.capture('json-native-original-failed-normalization',L['008-009']);assert.equal(source.length,1);
 const port=await a.port('DIAGNOSTIC_FAILED_NORMALIZATION','OUTPUT_PORT');
 const hold=await a.createProcessor('H-HOLD-FAILED-NORMALIZATION','UpdateAttribute',s.root,{x:3800,y:200},'STOPPED failed-attempt content, preserved for review. Never run.');
 await a.configure(hold,{}, {autoTerminatedRelationships:['success']});
 const holdLink=await a.connect('FAILED-NORMALIZATION-HOLD',port,a.processor(hold,s.root),[],s.root);
 let ce=await ctx.request('/connections/'+L['008-009']);await ctx.request('/connections/'+ce.id,'PUT',{revision:{version:ce.revision.version},component:{id:ce.id,destination:port}});
 let pe=await ctx.request('/output-ports/'+port.id);await ctx.request('/output-ports/'+port.id+'/run-status','PUT',{revision:{version:pe.revision.version},state:'RUNNING',disconnectedNodeAcknowledged:false});
 for(let j=0;j<30;j++){if((await a.snapshot(holdLink)).length)break;await ctx.sleep(100);}
 const retained=await a.capture('json-native-failed-normalization-retained',holdLink);assert.equal(retained[0].uuid,source[0].uuid);assert.equal(retained[0].hash,source[0].hash);
 ce=await ctx.request('/connections/'+L['008-009']);await ctx.request('/connections/'+ce.id,'PUT',{revision:{version:ce.revision.version},component:{id:ce.id,destination:a.processor(p['009'])}});
 const results=JSON.parse(fs.readFileSync(path.join(ctx.dir,'journey-results.json'),'utf8'));const row=results.find(x=>x.name==='json-native');
 const fixture=JSON.parse(fs.readFileSync(path.join(ctx.dir,'fixture-data',row.generation+'.json'),'utf8'));
 const attrs=Object.fromEntries(Object.entries(row.manifest.attributes).filter(([k])=>k.startsWith('df.')||k.startsWith('df-')));
 await a.configure(s.harness['H-SEED'],{'Custom Text':JSON.stringify(fixture.envelopes),'Batch Size':'1','Data Format':'Text','Unique FlowFiles':'false',...attrs});
 await a.runOnce(s.harness['H-SEED']);
 row.failedNormalization={uuid:source[0].uuid,connection:holdLink,hash:source[0].hash,error:row.error};
 row.normalizationRetryBoundary='Actual API009 Original fixture re-seeded at VALIDATED_MANIFEST; new FlowFile UUID; guard simulated';row.stage=7;
 // ConvertRecord still must execute; stage6 indicates an existing already released fixture at006 input.
 row.stage=6;row.retryAlreadyReleased=true;delete row.error;delete row.status;ctx.save('journey-results.json',results);
 return{nullPreservation:'Filtered source RecordPath excludes null while retaining empty strings; unmatched replacement is null',oldFailedAttemptRetained:row.failedNormalization,boundary:row.normalizationRetryBoundary};
}
