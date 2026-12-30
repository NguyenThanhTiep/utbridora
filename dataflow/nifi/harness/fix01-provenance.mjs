import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const {api}=await import('./flow-api.mjs?v='+Date.now());
export async function run(ctx){const a=api(ctx),journeys=JSON.parse(fs.readFileSync(path.join(ctx.dir,'native-journey-results.json'),'utf8')),out={at:new Date().toISOString(),queries:[],queues:{},processors:{}};
 for(const[name,id]of Object.entries(a.state.links)){const e=await ctx.request('/connections/'+id);out.queues[name]={id,objects:e.status?.aggregateSnapshot?.flowFilesQueued,bytes:e.status?.aggregateSnapshot?.bytesQueued,source:e.component.source,destination:e.component.destination};}
 for(const[key,id]of Object.entries(a.state.processors)){const e=await a.view(id);assert.equal(e.component.state,'STOPPED');out.processors[key]={id,state:e.component.state,validation:e.component.validationStatus,bulletins:e.bulletins,counts:e.status?.aggregateSnapshot};}
 for(const journey of journeys.filter(x=>x.records>0))for(const child of journey.chunks){
  const row={journey:journey.name,uuid:child.uuid,runId:child.runId,seq:child.seq,index:child.index,ordinalCount:child.ordinals.length};out.queries.push(row);
  const query=await ctx.request('/provenance','POST',{provenance:{request:{maxResults:100,searchTerms:{FlowFileUUID:{value:child.uuid,inverse:false}}}}});const id=query.provenance.id;
  try{for(let i=0;i<40;i++){const r=(await ctx.request('/provenance/'+id)).provenance;if(r.finished){row.result=r;break;}await ctx.sleep(200);}assert(row.result,'Provenance bounded timeout');}finally{await ctx.request('/provenance/'+id,'DELETE');}
  const created=await ctx.request('/provenance/lineage','POST',{lineage:{request:{lineageRequestType:'FLOWFILE',uuid:child.uuid}}});const lid=created.lineage.id;
  try{for(let i=0;i<40;i++){const r=(await ctx.request('/provenance/lineage/'+lid)).lineage;if(r.finished){row.lineage=r;break;}await ctx.sleep(200);}assert(row.lineage,'Lineage bounded timeout');}finally{await ctx.request('/provenance/lineage/'+lid,'DELETE');}
  const events=row.result.results.provenanceEvents;assert(events.length>0);row.initializerEvents=events.filter(e=>e.componentId===a.state.processors['015']);
  row.nativeSplitEvents=events.filter(e=>e.componentId===a.state.processors['009']);
  assert(row.nativeSplitEvents.length,'No native splitter provenance for child');assert.equal(row.initializerEvents.length,1,'015 provenance count must be exactly one for native UUID');
 }
 assert.equal(out.queries.length,19);const text=JSON.stringify(out).split(ctx.secrets.user).join('SYNTHETIC_OPERATOR');for(const[name,value]of Object.entries(ctx.secrets))if(name!=='user')assert(!text.includes(value),'Secret in provenance '+name);ctx.save('fix01-provenance.json',JSON.parse(text));
 const summary={status:'PASS',queries:19,nativeUuidCount:new Set(out.queries.map(x=>x.uuid)).size,initializer015Events:out.queries.reduce((n,x)=>n+x.initializerEvents.length,0),events:out.queries.map(x=>({uuid:x.uuid,events:x.result.results.provenanceEvents.length,lineageNodes:x.lineage.results.nodes.length})),recordLevelSqlProof:false};ctx.save('fix01-provenance-summary.json',summary);return summary;
}
