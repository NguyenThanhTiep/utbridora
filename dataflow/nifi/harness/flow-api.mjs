import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
export function api(ctx){
 const {request,sleep,ensure,dir,rawRequest}=ctx;
 const stateFile=path.join(dir,'flow-ids.json');
 const state=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):{processors:{},services:{},ports:{},links:{},harness:{}};
 const save=()=>ctx.save('flow-ids.json',state);
 const view=id=>request('/processors/'+id);
 async function configure(id,properties,extra={}){
  const e=await view(id),ds=Object.values(e.component.config.descriptors??{});
  const mapped=Object.fromEntries(Object.entries(properties).map(([k,v])=>{
   const d=ds.find(d=>d.name===k||d.displayName===k);const vals=(d?.allowableValues??[]).map(x=>x.allowableValue?.value??x.value);
   const exact=typeof v==='string'?(vals.find(x=>String(x).toLowerCase()===v.toLowerCase())??v):v;
   if(vals.length&&v!==null&&!String(v).includes('#{'))assert(vals.includes(exact),'Enum '+k+'='+v);
   return[d?.name??k,exact];}));
  const {sensitiveDynamicPropertyNames,...configExtra}=extra;
  const sensitiveNames=new Set([...ds.filter(d=>d.dynamic&&d.sensitive).map(d=>d.name),...(sensitiveDynamicPropertyNames??[])]);
  for(const[k,v]of Object.entries(mapped))if(v===null)sensitiveNames.delete(k);
  return request('/processors/'+id,'PUT',{revision:{version:e.revision.version},component:{id,config:{properties:mapped,...configExtra,...(sensitiveNames.size?{sensitiveDynamicPropertyNames:[...sensitiveNames]}:{})}}});
 }
 async function createProcessor(key,type,group,position,comments=''){
  if(state.processors[key]||state.harness[key])return state.processors[key]??state.harness[key];
  const installed=state.catalog.processors.find(p=>p.type.endsWith('.'+type));assert(installed,'Missing '+type);
  const e=await request('/process-groups/'+group+'/processors','POST',{revision:{version:0},component:{name:(key.startsWith('H-')?key:'DF-PROC-'+key)+' '+type,type:installed.type,bundle:installed.bundle,position,comments,
   config:{concurrentlySchedulableTaskCount:1,schedulingStrategy:'TIMER_DRIVEN',schedulingPeriod:key==='001'||key==='002'?'5 sec':'0 sec',penaltyDuration:'5 sec'}}});
  (key.startsWith('H-')?state.harness:state.processors)[key]=e.id;save();return e.id;
 }
 async function port(name,kind){
  if(state.ports[name])return state.ports[name];
  const endpoint=kind==='INPUT_PORT'?'input-ports':'output-ports';
  const e=await request('/process-groups/'+state.pg+'/'+endpoint,'POST',{revision:{version:0},component:{name,position:{x:kind==='INPUT_PORT'?0:2100,y:Object.keys(state.ports).length*100},comments:'P05 contract boundary; fail closed until PG02 connected'}});
  state.ports[name]={id:e.id,groupId:state.pg,type:kind};save();return state.ports[name];
 }
 const processor=(id,group=state.pg)=>({id,groupId:group,type:'PROCESSOR'});
 async function connect(name,from,to,relationships,group=state.pg){
  if(state.links[name]){
   const e=await request('/connections/'+state.links[name]);const combined=[...new Set([...(e.component.selectedRelationships??[]),...relationships])];
   if(combined.length!==(e.component.selectedRelationships??[]).length)await request('/connections/'+e.id,'PUT',{revision:{version:e.revision.version},component:{id:e.id,selectedRelationships:combined}});
   return state.links[name];
  }
  const e=await request('/process-groups/'+group+'/connections','POST',{revision:{version:0},component:{name,source:from,destination:to,selectedRelationships:relationships,
   backPressureObjectThreshold:3,backPressureDataSizeThreshold:'128 KB',flowFileExpiration:'0 sec'}});
  state.links[name]=e.id;save();return e.id;
 }
 async function runOnce(id){
  let e;for(let i=0;i<30;i++){ensure();e=await view(id);if(e.component.state==='STOPPED'&&e.component.validationStatus==='VALID'&&!(e.status?.aggregateSnapshot?.activeThreadCount>0))break;
   if(i===29)throw new Error(e.component.name+' not ready: '+JSON.stringify({state:e.component.state,validation:e.component.validationStatus,errors:e.component.validationErrors}));await sleep(200);}
  await request('/processors/'+id+'/run-status','PUT',{revision:{version:e.revision.version},state:'RUN_ONCE',disconnectedNodeAcknowledged:false});
  await sleep(150);
  for(let i=0;i<40;i++){e=await view(id);if(e.component.state==='STOPPED'&&!(e.status?.aggregateSnapshot?.activeThreadCount>0))return;await sleep(200);}throw new Error('RUN_ONCE did not stop');
 }
 async function snapshot(connection){
  const base='/flowfile-queues/'+connection;
  const start=await request(base+'/listing-requests','POST');const route=base+'/listing-requests/'+start.listingRequest.id;
  try{for(let i=0;i<30;i++){const e=(await request(route)).listingRequest;if(e.finished){assert(!e.failureReason);return e.flowFileSummaries??[];}await sleep(100);}throw new Error('Bounded queue listing timeout');}
  finally{await request(route,'DELETE');}
 }
 const attrs=async(connection,uuid)=>(await request('/flowfile-queues/'+connection+'/flowfiles/'+uuid)).flowFile;
 const content=async(connection,uuid)=>{const r=await rawRequest('/flowfile-queues/'+connection+'/flowfiles/'+uuid+'/content');assert.equal(r.status,200);return r.buffer;};
 async function capture(label,connection){const rows=await snapshot(connection);const data=[];for(const row of rows){const meta=await attrs(connection,row.uuid),empty=Number(row.size)===0,bytes=empty?Buffer.alloc(0):await content(connection,row.uuid);data.push({uuid:row.uuid,attributes:meta.attributes,bytes:bytes.length,hash:ctx.hash(bytes),content:bytes.toString('utf8'),contentAvailability:empty?'ZERO_BYTES_NO_CLAIM_EXPECTED':'CONTENT_CLAIM_READ'});}
  ctx.save('captures/'+label+'.json',data);return data;}
 async function service(key,type,properties){
  let id=state.services[key];if(!id){const installed=state.catalog.services.find(s=>s.type.endsWith('.'+type));assert(installed,'Missing service '+type);
   const e=await request('/process-groups/'+state.pg+'/controller-services','POST',{revision:{version:0},component:{name:key,type:installed.type,bundle:installed.bundle}});id=e.id;state.services[key]=id;save();}
  let e=await request('/controller-services/'+id);const ds=Object.values(e.component.descriptors??{});
  const mapped=Object.fromEntries(Object.entries(properties).map(([k,v])=>{const d=ds.find(d=>d.name===k||d.displayName===k);const vals=(d?.allowableValues??[]).map(x=>x.allowableValue?.value??x.value);return[d?.name??k,typeof v==='string'?(vals.find(x=>String(x).toLowerCase()===v.toLowerCase())??v):v];}));
  if(Object.entries(mapped).every(([k,v])=>e.component.properties[k]===v))return e;
  if(e.component.state==='ENABLED'){
   await request('/controller-services/'+id+'/run-status','PUT',{revision:{version:e.revision.version},state:'DISABLED',disconnectedNodeAcknowledged:false});
   for(let i=0;i<30;i++){e=await request('/controller-services/'+id);if(e.component.state==='DISABLED')break;await sleep(200);}
   assert.equal(e.component.state,'DISABLED');
  }
  return request('/controller-services/'+id,'PUT',{revision:{version:e.revision.version},component:{id,properties:mapped}});
 }
 async function enableService(id){let e=await request('/controller-services/'+id);if(e.component.state!=='ENABLED')await request('/controller-services/'+id+'/run-status','PUT',{revision:{version:e.revision.version},state:'ENABLED',disconnectedNodeAcknowledged:false});
  for(let i=0;i<40;i++){e=await request('/controller-services/'+id);if(e.component.state==='ENABLED')return e;await sleep(200);}throw new Error('Service enable timeout');}
 return{state,save,view,configure,createProcessor,port,processor,connect,runOnce,snapshot,attrs,content,capture,service,enableService};
}
