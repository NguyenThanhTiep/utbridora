import fs from 'node:fs';
import path from 'node:path';
import {api} from './flow-api.mjs';
export async function run(ctx){
 const a=api(ctx),s=a.state;
 fs.mkdirSync(path.join(ctx.dir,'captures'),{recursive:true});
 s.catalog={processors:(await ctx.request('/flow/processor-types')).processorTypes,services:(await ctx.request('/flow/controller-service-types')).controllerServiceTypes};
 s.root=(await ctx.request('/flow/process-groups/root')).processGroupFlow.id;
 if(!s.pg)s.pg=(await ctx.request('/process-groups/'+s.root+'/process-groups','POST',{revision:{version:0},component:{name:'PG-01 Source Ingestion and Normalization',comments:'G3B.1 / P05 / DF-PIPE-001. PG02 is absent; only explicit boundary ports.',position:{x:400,y:300}}})).id;
 a.save();
 // Keys are strings: preserve canonical three-digit inventory.
 const canonical={'001':'ListFile','002':'ListFile','003':'FetchFile','004':'UpdateAttribute','005':'InvokeHTTP','006':'ConvertRecord','008':'UpdateRecord','009':'SplitRecord','010':'EvaluateJsonPath','015':'UpdateAttribute','016':'UpdateAttribute','017':'RouteOnAttribute'};
 const descriptors={};let i=0;
 for(const[key,type]of Object.entries(canonical)){const id=await a.createProcessor(key,type,s.pg,{x:(i%4)*500+200,y:Math.floor(i/4)*300+100},'DF-PROC-'+key+'; see P05. No business state writes.');const e=await a.view(id);descriptors[key]={type:e.component.type,bundle:e.component.bundle,config:e.component.config,relationships:e.component.relationships};i++;}
 for(const[key,type]of Object.entries({LEXICAL_READER:'JsonTreeReader',LEXICAL_WRITER:'JsonRecordSetWriter',PRIVATE_TLS:'StandardSSLContextService'})){
  await a.service(key,type,{}); const e=await ctx.request('/controller-services/'+s.services[key]);descriptors[key]=e.component;}
 ctx.save('installed-descriptors.json',descriptors);a.save();return{pg:s.pg,processors:Object.keys(s.processors).length,services:Object.keys(s.services).length};
}
