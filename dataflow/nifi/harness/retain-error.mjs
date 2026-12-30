import assert from 'node:assert/strict';
export async function retainError(ctx,a,row,label){
 const s=a.state,root=s.root,h=s.harness;
 const route=await a.createProcessor('H-ERROR-RETENTION','RouteOnAttribute',root,{x:3200,y:800},'Diagnostic retention by exact FlowFile UUID. Never exported. No errors terminated.');
 const unmatched=await a.createProcessor('H-HOLD-UNMATCHED','UpdateAttribute',root,{x:3700,y:800},'STOPPED retained errors; never run.');
 await a.configure(unmatched,{}, {autoTerminatedRelationships:['success']});
 await a.connect('H-ERROR-unmatched',a.processor(route,root),a.processor(unmatched,root),['unmatched'],root);
 await a.configure(h['H-COLLECT-ERROR'],{}, {autoTerminatedRelationships:[]});
 await a.connect('H-ERROR-RETENTION-in',a.processor(h['H-COLLECT-ERROR'],root),a.processor(route,root),['success'],root);
 const relationship='hold_'+row.uuid.replaceAll('-','');
 const hold=await a.createProcessor('H-'+relationship,'UpdateAttribute',root,{x:3700,y:Object.keys(h).length*70},'STOPPED '+label+'; original failure FlowFile retained. Never run.');
 await a.configure(hold,{}, {autoTerminatedRelationships:['success']});
 await a.configure(route,{'Routing Strategy':'Route to Property name',[relationship]:"${uuid:equals('"+row.uuid+"')}"});
 const link=await a.connect(relationship,a.processor(route,root),a.processor(hold,root),[relationship],root);
 await a.runOnce(h['H-COLLECT-ERROR']);await a.runOnce(route);
 for(let i=0;i<20;i++){const rows=await a.snapshot(link);if(rows.some(x=>x.uuid===row.uuid))break;await ctx.sleep(100);}
 const captured=await a.capture('retained-'+label+'-'+row.uuid,link);
 assert(captured.some(x=>x.uuid===row.uuid&&x.hash===row.hash),'Failure UUID/content not retained');
 return{uuid:row.uuid,connection:link,hash:row.hash,collector:hold};
}
