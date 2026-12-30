import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const {api}=await import('./flow-api.mjs?v='+Date.now());
export async function run(ctx,action){const a=api(ctx),out={at:new Date().toISOString(),queues:{},processors:{},queries:[]};
 for(const[name,id]of Object.entries(a.state.links)){const e=await ctx.request('/connections/'+id);const st=e.status?.aggregateSnapshot;out.queues[name]={id,objects:st?.flowFilesQueued,bytes:st?.bytesQueued,backPressureObjectThreshold:e.component.backPressureObjectThreshold,backPressureDataSizeThreshold:e.component.backPressureDataSizeThreshold};}
 for(const[key,id]of Object.entries(a.state.processors)){const e=await a.view(id);assert.equal(e.component.state,'STOPPED');out.processors[key]={id,state:e.component.state,validation:e.component.validationStatus,bulletins:e.bulletins,counts:e.status?.aggregateSnapshot};}
 const journeys=JSON.parse(fs.readFileSync(path.join(ctx.dir,'journey-results.json'),'utf8'));const uuids=[journeys[0].listed.uuid,journeys[0].response.uuid,...journeys.find(x=>x.name==='count-200').chunks.slice(0,1).map(x=>x.uuid)];
 for(const uuid of uuids){const query=await ctx.request('/provenance','POST',{provenance:{request:{maxResults:100,searchTerms:{FlowFileUUID:{value:uuid,inverse:false}}}}});const id=query.provenance.id;
  try{for(let i=0;i<40;i++){const r=(await ctx.request('/provenance/'+id)).provenance;if(r.finished){out.queries.push({uuid,result:r});break;}await ctx.sleep(200);}}finally{await ctx.request('/provenance/'+id,'DELETE');}
  const created=await ctx.request('/provenance/lineage','POST',{lineage:{request:{lineageRequestType:'FLOWFILE',uuid}}});const lid=created.lineage.id;
  try{for(let i=0;i<40;i++){const r=(await ctx.request('/provenance/lineage/'+lid)).lineage;if(r.finished){out.queries.at(-1).lineage=r;break;}await ctx.sleep(200);}}finally{await ctx.request('/provenance/lineage/'+lid,'DELETE');}
 }
 // Provenance CONTENT_READ correctly records the synthetic NiFi login as actor. Redact that identifier;
 // credential material must still never appear in attributes/events.
 const text=JSON.stringify(out).split(ctx.secrets.user).join('SYNTHETIC_OPERATOR');for(const[name,value]of Object.entries(ctx.secrets))if(name!=='user')assert(!text.includes(value),'Credential material in provenance: '+name);ctx.save('provenance-'+(action.label??'final')+'.json',JSON.parse(text));
 return{queries:out.queries.length,events:out.queries.map(x=>({uuid:x.uuid,events:x.result?.results?.provenanceEvents?.length,lineageNodes:x.lineage?.results?.nodes?.length})),queueCount:Object.keys(out.queues).length};}
