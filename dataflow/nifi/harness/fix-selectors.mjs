import fs from 'node:fs';
import path from 'node:path';
const {api}=await import('./flow-api.mjs?v='+Date.now());
export async function run(ctx){
 const a=api(ctx),s=a.state,c=JSON.parse(fs.readFileSync(path.join(ctx.dir,'connections.json'),'utf8'));
 const selector="${absolute.path:equals('/dataflow/inbox/journal/'):ifElse('"+c.journal+"',${absolute.path:equals('/dataflow/inbox/tasks/'):ifElse('"+c.tasks+"','')})}";
 const format="${absolute.path:equals('/dataflow/inbox/journal/'):ifElse('CSV',${absolute.path:equals('/dataflow/inbox/tasks/'):ifElse('JSON','')})}";
 const e=await ctx.request('/parameter-contexts/'+s.parameterContext);
 await ctx.request('/parameter-contexts/'+s.parameterContext,'PUT',{revision:{version:e.revision.version},component:{id:s.parameterContext,parameters:[{parameter:{name:'DF_CONNECTION_SELECTOR',sensitive:false,value:selector}},{parameter:{name:'DF_FORMAT_SELECTOR',sensitive:false,value:format}}]}});
 await a.configure(s.processors['004'],{'df.config.connectionId':'#{DF_CONNECTION_SELECTOR}','df.config.sourceFormat':'#{DF_FORMAT_SELECTOR}'});
 const port=await a.port('DIAGNOSTIC_RAW_REINITIALIZE','INPUT_PORT');
 await a.connect('DIAGNOSTIC_RAW-004',port,a.processor(s.processors['004']),[]);
 const link=s.links['H-RAW-DISPATCH-RAW_SEND'];let ce=await ctx.request('/connections/'+link);
 await ctx.request('/connections/'+link,'PUT',{revision:{version:ce.revision.version},component:{id:link,destination:port}});
 const pe=await ctx.request('/input-ports/'+port.id);await ctx.request('/input-ports/'+port.id+'/run-status','PUT',{revision:{version:pe.revision.version},state:'RUNNING',disconnectedNodeAcknowledged:false});
 await a.runOnce(s.harness['H-RAW-DISPATCH']);await ctx.sleep(250);await a.runOnce(s.processors['004']);
 ce=await ctx.request('/connections/'+link);await ctx.request('/connections/'+link,'PUT',{revision:{version:ce.revision.version},component:{id:link,destination:s.ports.RAW_SEND}});
 return{selector:'whole parameter containing trusted EL; no nested parameter literal',reprocessed:'original queued raw before any HTTP',diagnosticPort:port.id};
}
