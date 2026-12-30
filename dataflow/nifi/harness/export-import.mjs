import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const {api}=await import('./flow-api.mjs?v='+Date.now());
export async function run(ctx){const a=api(ctx),s=a.state,p=s.processors;
 assert.equal(ctx.fixMode,true,'Current export requires the fresh FIX01 runtime and completed regression evidence');
 assert.equal(JSON.parse(fs.readFileSync(path.join(ctx.dir,'native-summary.json'),'utf8')).status,'PASS_9_NATIVE_JOURNEYS_19_CHILDREN_PLUS_EMPTY');
 for(const [file,count]of [['metadata-results.json',23],['index-regression-results.json',10],['boundary-results.json',5],['normalization-regression.json',10]]){const rows=JSON.parse(fs.readFileSync(path.join(ctx.dir,file),'utf8'));assert.equal(rows.length,count,file);assert(rows.every(x=>x.status==='PASS'),file);}
 const positions={'001':[100,100],'002':[100,360],'003':[550,230],'004':[1000,230],'005':[1850,300],'016':[550,750],'006':[550,1200],'008':[1000,1200],'009':[1450,1200],'010':[1900,1200],'017':[2350,1200],'015':[2800,1200]};
 const processorProof=[];for(const[key,id]of Object.entries(p)){let e=await a.view(id);assert.equal(e.component.state,'STOPPED');assert.equal(e.component.validationStatus,'VALID');const[x,y]=positions[key];e=await ctx.request('/processors/'+id,'PUT',{revision:{version:e.revision.version},component:{id,name:'DF-PROC-'+key+' '+e.component.type.split('.').at(-1),position:{x,y}}});
  processorProof.push({key,id,type:e.component.type,bundle:e.component.bundle,state:e.component.state,validation:e.component.validationStatus,properties:Object.fromEntries(Object.entries(e.component.config.properties).filter(([k])=>k!=='Authorization')),authorizationSensitive:e.component.config.descriptors.Authorization?.sensitive??null});}
 const portPositions={RAW_REQUEST:[1450,50],RAW_SEND:[1450,300],RAW_RESPONSE:[2250,300],PREPARE_OK:[100,750],MANIFEST_REQUEST:[1000,750],VALIDATED_MANIFEST:[100,1200],CHUNK_REQUEST:[3250,1200],TRANSIENT:[1850,650],ERROR:[2350,1700]};
 for(const[name,xy]of Object.entries(portPositions)){const port=s.ports[name],uri=(port.type==='INPUT_PORT'?'/input-ports/':'/output-ports/')+port.id;const e=await ctx.request(uri);await ctx.request(uri,'PUT',{revision:{version:e.revision.version},component:{id:port.id,position:{x:xy[0],y:xy[1]}}});}
 const downloaded=await ctx.rawRequest('/process-groups/'+s.pg+'/download');assert.equal(downloaded.status,200);const original=JSON.parse(downloaded.buffer.toString());ctx.save('pg01-runtime-download-final.json',original);
 const snapshot=structuredClone(original),flow=snapshot.flowContents;
 assert.equal(flow.processors.length,12);assert.equal(flow.processGroups.length,0);
 const diagnostic=[...flow.inputPorts,...flow.outputPorts].filter(x=>x.name.startsWith('DIAGNOSTIC_'));
 const ids=new Set(diagnostic.map(x=>x.identifier));flow.inputPorts=flow.inputPorts.filter(x=>!ids.has(x.identifier));flow.outputPorts=flow.outputPorts.filter(x=>!ids.has(x.identifier));
 const removed=flow.connections.filter(x=>ids.has(x.source.id)||ids.has(x.source.identifier)||ids.has(x.destination.id)||ids.has(x.destination.identifier));
 flow.connections=flow.connections.filter(x=>!removed.includes(x));
 // VersionedFlowSnapshot uses ENABLED/DISABLED, not RUNNING/STOPPED. Import is checked STOPPED via live API.
 const oldContext=flow.parameterContextName,newContext='DF_PG01_REQUIRED_CONFIGURATION';const context=snapshot.parameterContexts[oldContext];assert(context);
 context.name=newContext;context.description='G3B.1-FIX01 PG01 only. Required environment/service values intentionally unset. Installed NiFi2.13.0 native index equals independent zero-based chunkSeq; upgrade requires a native control.';
 for(const param of context.parameters){if(!['DF_SCHEMA_VERSION','DF_JOURNAL_PATH','DF_TASKS_PATH'].includes(param.name))delete param.value;}
 snapshot.parameterContexts={[newContext]:context};flow.parameterContextName=newContext;
 flow.comments='DF-PIPE-001 / PG01 only. G3B1-F01 corrected and runtime verified on pinned NiFi2.13.0: native fragment.index equals independently extracted zero-based df.chunk.seq. Whole T006 remains dependency-PARTIAL. No PG02, bypass or automatic API010; upgrade requires native control. See README and G3B.1 FIX01 evidence.';
 assert.equal(flow.inputPorts.length,3);assert.equal(flow.outputPorts.length,6);assert.equal(flow.controllerServices.length,3);
 const text=JSON.stringify(snapshot,null,2)+'\n';for(const secret of Object.values(ctx.secrets))assert(!text.includes(secret));assert(!text.includes('18743'));assert(!text.includes('DIAGNOSTIC_'));assert(!text.includes('H-METADATA'));assert(!text.includes('G3B1 PRIVATE'));
 const core=path.join(ctx.root,'dataflow/nifi/core-flow.json');
 const candidate=path.join(ctx.dir,'core-flow.candidate.json');fs.writeFileSync(candidate,text,'utf8');
 ctx.save('export-transformations.json',{downloadSha256:ctx.hash(downloaded.buffer),coreSha256:ctx.hash(Buffer.from(text)),removedDiagnosticPorts:diagnostic.map(x=>x.name),removedDiagnosticConnections:removed.map(x=>x.name),parameterValuesCleared:context.parameters.filter(x=>x.value===undefined).map(x=>x.name),productionProcessorsUnchanged:true,reason:'Retain failed diagnostic queues in live probe without exporting their ports; no production connection bypass or predicate relaxation'});
 ctx.save('final-processor-configuration.json',processorProof);
 const boundary='----dfg3b1'+randomUUID().replaceAll('-','');const fields={clientId:randomUUID(),disconnectedNodeAcknowledged:'false',groupName:'PG01 STOPPED Import Verification',positionX:'4200',positionY:'100'};const chunks=[];
 for(const[name,value]of Object.entries(fields))chunks.push(Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="'+name+'"\r\n\r\n'+value+'\r\n'));
 chunks.push(Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="core-flow.json"\r\nContent-Type: application/json\r\n\r\n'+text+'\r\n--'+boundary+'--\r\n'));
 const response=await ctx.rawRequest('/process-groups/'+s.root+'/process-groups/upload','POST',Buffer.concat(chunks),{'Content-Type':'multipart/form-data; boundary='+boundary});
 const statusBody=response.status<300?JSON.parse(response.buffer.toString()):response.buffer.toString().slice(0,2000);
 if(statusBody?.revision?.lastModifier===ctx.secrets.user)statusBody.revision.lastModifier='SYNTHETIC_OPERATOR';
 ctx.save('import-status.json',{status:response.status,body:statusBody});assert([200,201,202].includes(response.status),'NiFi supported upload status'+response.status);
 let imported=JSON.parse(response.buffer.toString());
 if(imported.request?.requestId){throw new Error('Async import response requires bounded completion handling; see import-status');}
 const importedId=imported.id??imported.component?.id;assert(importedId,'Imported PG ID missing');s.importedPg=importedId;a.save();
 const importedFlow=(await ctx.request('/flow/process-groups/'+importedId)).processGroupFlow.flow;
 assert.equal(importedFlow.processors.length,12);assert.equal(importedFlow.inputPorts.length,3);assert.equal(importedFlow.outputPorts.length,6);
 const proof=[];for(const entity of importedFlow.processors){const e=await a.view(entity.id);assert.equal(e.component.state,'STOPPED','Imported processor unexpectedly running');const reference=processorProof.find(x=>e.component.name.startsWith('DF-PROC-'+x.key+' '));assert(reference);assert.equal(e.component.type,reference.type);assert.deepEqual(e.component.bundle,reference.bundle);proof.push({id:e.id,name:e.component.name,state:e.component.state,validation:e.component.validationStatus,errors:e.component.validationErrors,type:e.component.type,bundle:e.component.bundle});}
 const reexport=await ctx.rawRequest('/process-groups/'+importedId+'/download');assert.equal(reexport.status,200);const roundtrip=JSON.parse(reexport.buffer.toString());ctx.save('import-roundtrip.json',roundtrip);
 assert.equal(roundtrip.flowContents.controllerServices.length,3);assert.equal(roundtrip.flowContents.connections.length,flow.connections.length);
 const describe=f=>{const nodes=[...f.processors,...f.inputPorts,...f.outputPorts],names=new Map(nodes.map(x=>[x.identifier,x.name]));return{processors:f.processors.map(x=>({name:x.name,type:x.type,bundle:x.bundle,props:structuredClone(x.properties),descriptors:x.propertyDescriptors,auto:[...x.autoTerminatedRelationships].sort(),period:x.schedulingPeriod,strategy:x.schedulingStrategy,tasks:x.concurrentlySchedulableTaskCount})).sort((a,b)=>a.name.localeCompare(b.name)),
  services:f.controllerServices.map(x=>({name:x.name,type:x.type,bundle:x.bundle,props:structuredClone(x.properties)})).sort((a,b)=>a.name.localeCompare(b.name)),
  ports:[...f.inputPorts,...f.outputPorts].map(x=>({name:x.name,type:x.componentType})).sort((a,b)=>a.name.localeCompare(b.name)),connections:f.connections.map(x=>{assert(names.has(x.source.id),'Unknown graph source');assert(names.has(x.destination.id),'Unknown graph destination');return{name:x.name,source:names.get(x.source.id),destination:names.get(x.destination.id),relationships:[...x.selectedRelationships].sort(),objects:x.backPressureObjectThreshold,bytes:x.backPressureDataSizeThreshold,expiration:x.flowFileExpiration,loadBalance:x.loadBalanceStrategy,compression:x.loadBalanceCompression,prioritizers:x.prioritizers};}).sort((a,b)=>a.name.localeCompare(b.name))};};
 // Service identifiers may be remapped; compare canonical names instead of raw UUID references.
 function mapped(f){const x=describe(f),names=Object.fromEntries(f.controllerServices.map(s=>[s.identifier,s.name]));for(const p of x.processors)for(const[k,v]of Object.entries(p.props))if(names[v])p.props[k]='SERVICE:'+names[v];return x;}
 assert.deepEqual(mapped(roundtrip.flowContents),mapped(flow));
 assert.equal(flow.connections.length,23);assert.equal(new Set(flow.processors.map(x=>x.type)).size,9);
 const old=JSON.parse(fs.readFileSync(core,'utf8')),oldMapped=mapped(old.flowContents),newMapped=mapped(flow);
 const before=oldMapped.processors.find(x=>x.name.startsWith('DF-PROC-017 ')),after=newMapped.processors.find(x=>x.name.startsWith('DF-PROC-017 '));
 const transition=JSON.parse(fs.readFileSync(path.join(ctx.dir,'index-rule-transition.json'),'utf8'));
 for(const key of['VALID_METADATA','INVALID_METADATA']){assert.notEqual(before.props[key],after.props[key]);const start=before.props[key].indexOf("${'fragment.index'");assert(start>=0);const end=before.props[key].indexOf("${'fragment.count'",start);assert(end>start);const segment=before.props[key].slice(start,end);assert.equal(segment.split(':plus(1)').length-1,1);assert.equal(after.props[key],before.props[key].slice(0,start)+segment.replace(':plus(1)','')+before.props[key].slice(end));before.props[key]=after.props[key];}
 assert.deepEqual(newMapped,oldMapped,'Changes beyond the approved017 comparison');
 assert.equal(flow.processors.find(x=>x.name.startsWith('DF-PROC-005 ')).propertyDescriptors.Authorization.sensitive,true);
 assert.deepEqual(snapshot.parameterContexts,old.parameterContexts[Object.keys(old.parameterContexts)[0]]?{[newContext]:{...old.parameterContexts[Object.keys(old.parameterContexts)[0]],name:newContext,description:context.description}}:null);
 const result={status:'PASS_STOPPED_IMPORT_WITH_UNSET_REQUIRED_PARAMETERS',importedId,candidateSha256:ctx.hash(Buffer.from(text)),priorCoreSha256:ctx.hash(fs.readFileSync(core)),corePublished:false,processors:proof,processorTypes:9,services:3,inputPorts:3,outputPorts:6,connections:flow.connections.length,diagnosticsExported:0,syntheticEndpointDefaults:0,sensitiveValuesExported:0,semanticGraphRoundtrip:'PASS',baselineSemanticDifference:'ONLY_017_INDEX_COMPARISON_AND_SCOPED_COMMENTS',normalProductionHandoff:'19_NATIVE_CHILDREN_TO_CHUNK_REQUEST_ONLY; NO_API010'};
 ctx.save('import-verification.json',result);return{status:result.status,importedId,processors:proof.length,connections:result.connections,candidateSha256:result.candidateSha256,corePublished:false};
}
