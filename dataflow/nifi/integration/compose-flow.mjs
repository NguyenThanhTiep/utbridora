import {randomUUID} from 'node:crypto';
import {fs,path,assert,root,runDir,save,hash} from './common.mjs';
const sourcePins={ 'core-flow.json':'b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9','pg02-flow.json':'95530b536aa5bb048f6feb9406ed90b819aed9e4b3cdfae0b4085d78072c5855' };
export function describeTree(flow){
 const names=new Map(),groups=[];function index(g,prefix){const at=prefix||'ROOT';names.set(g.identifier,at);groups.push([g,at]);for(const x of [...g.processors,...g.controllerServices,...g.inputPorts,...g.outputPorts])names.set(x.identifier,at+'/'+x.name);for(const child of g.processGroups)index(child,at+'/'+child.name);}index(flow,'');
 const properties=p=>Object.fromEntries(Object.entries(p).map(([k,v])=>[k,names.has(v)?'REF:'+names.get(v):v]));
 return groups.map(([g,at])=>({path:at,processors:g.processors.map(p=>({name:p.name,type:p.type,bundle:p.bundle,properties:properties(p.properties),descriptors:p.propertyDescriptors,auto:[...p.autoTerminatedRelationships].sort(),period:p.schedulingPeriod,strategy:p.schedulingStrategy,tasks:p.concurrentlySchedulableTaskCount,penalty:p.penaltyDuration})).sort((a,b)=>a.name.localeCompare(b.name)),services:g.controllerServices.map(s=>({name:s.name,type:s.type,bundle:s.bundle,properties:properties(s.properties)})).sort((a,b)=>a.name.localeCompare(b.name)),ports:[...g.inputPorts,...g.outputPorts].map(p=>({name:p.name,type:p.componentType})).sort((a,b)=>a.name.localeCompare(b.name)),connections:g.connections.map(c=>({name:c.name,source:names.get(c.source.id),destination:names.get(c.destination.id),relationships:[...c.selectedRelationships].sort(),objects:c.backPressureObjectThreshold,bytes:c.backPressureDataSizeThreshold,expiry:c.flowFileExpiration,prioritizers:c.prioritizers,loadBalance:c.loadBalanceStrategy})).sort((a,b)=>a.name.localeCompare(b.name))})).sort((a,b)=>a.path.localeCompare(b.path));
}
export function compose(dir){
 const docs=Object.entries(sourcePins).map(([file,pin])=>{const bytes=fs.readFileSync(path.join(root,'dataflow/nifi',file));assert.equal(hash(bytes),pin);return JSON.parse(bytes);});
 const [a,b]=docs.map(x=>x.flowContents),wrapper=structuredClone(a),id=randomUUID();
 Object.assign(wrapper,{identifier:id,name:'UTB DataFlow PG01 PG02 Integration',comments:'G3B.2B candidate; two business PGs, no business processor added; configure all parameters and connect retained terminal queues before execution.',position:{x:0,y:0},processGroups:[a,b],processors:[],controllerServices:[],inputPorts:[],outputPorts:[],connections:[],labels:[],funnels:[]});delete wrapper.instanceIdentifier;delete wrapper.parameterContextName;
 a.position={x:100,y:100};b.position={x:1500,y:100};
 const bridgeNames=['RAW_REQUEST','RAW_RESPONSE','MANIFEST_REQUEST','CHUNK_REQUEST','TRANSIENT','RAW_SEND','PREPARE_OK','VALIDATED_MANIFEST'];
 const manifest=[];
 const find=(g,name,kind)=>{const port=g[kind].find(p=>p.name===name);assert(port,name);return {id:port.identifier,type:port.componentType,groupId:g.identifier,name:port.name,comments:''};};
 function connection(name,source,destination){const c=structuredClone(a.connections[0]);Object.assign(c,{identifier:randomUUID(),name,source,destination,selectedRelationships:[''],groupIdentifier:id,bends:[],backPressureObjectThreshold:3,backPressureDataSizeThreshold:'128 KB',flowFileExpiration:'0 sec'});delete c.instanceIdentifier;wrapper.connections.push(c);return c;}
 for(const name of bridgeNames){const from=['RAW_SEND','PREPARE_OK','VALIDATED_MANIFEST'].includes(name)?b:a,to=from===a?b:a,c=connection('BRIDGE-'+name,find(from,name,'outputPorts'),find(to,name,'inputPorts'));manifest.push({name,sourceGroup:from.name,destinationGroup:to.name,connectionId:c.identifier});}
 for(const [g,name,target]of [[a,'ERROR','ERROR_PG01'],[b,'ERROR','ERROR_PG02'],[b,'EMPTY_ACK','EMPTY_ACK'],[b,'CHUNK_ACK','CHUNK_ACK']]){
  const port=structuredClone(b.outputPorts[0]);Object.assign(port,{identifier:randomUUID(),name:target,groupIdentifier:id,position:{x:3200,y:100+wrapper.outputPorts.length*160}});delete port.instanceIdentifier;wrapper.outputPorts.push(port);connection('TERMINAL-'+target,find(g,name,'outputPorts'),{id:port.identifier,type:'OUTPUT_PORT',groupId:id,name:target,comments:'Consumer must retain errors; no auto-termination'});
 }
 const result={...docs[0],flowContents:wrapper,parameterContexts:{...docs[0].parameterContexts,...docs[1].parameterContexts},externalControllerServices:{}};
 for(const context of Object.values(result.parameterContexts))for(const parameter of context.parameters)delete parameter.value;
 assert.equal(a.processors.length,12);assert.equal(b.processors.length,6);assert.equal(a.controllerServices.length,3);assert.equal(b.controllerServices.length,1);assert.equal(a.connections.length,23);assert.equal(b.connections.length,25);assert.equal(wrapper.connections.length,12);
 assert.equal(new Set([...a.processors,...b.processors].map(p=>p.type)).size,10);
 const ids=[];function visit(g){ids.push(g.identifier);for(const c of [...g.processors,...g.controllerServices,...g.inputPorts,...g.outputPorts,...g.connections])ids.push(c.identifier);for(const child of g.processGroups)visit(child);}visit(wrapper);assert.equal(new Set(ids).size,ids.length,'Versioned component identifiers collide');
 fs.writeFileSync(path.join(dir,'combined-flow.candidate.json'),JSON.stringify(result,null,2)+'\n');
 save(dir,'04-bridge-manifest.json',{at:new Date().toISOString(),status:'PASS_OFFLINE_COMPOSITION_ONLY',sourcePins,productionProcessors:18,processorTypes:10,businessProcessGroups:2,controllerServices:4,internalConnections:48,bridges:manifest,terminalConnections:4,totalConnections:60,allParametersUnset:true,noEndpointExecution:true,noRuntimePassClaim:true,candidateSha256:hash(fs.readFileSync(path.join(dir,'combined-flow.candidate.json')))});
 return result;
}
if(process.argv[2]==='build'){const dir=runDir(process.argv[3]);compose(dir);console.log('COMBINED_FLOW_OFFLINE_CANDIDATE_18_PROCESSORS_8_BRIDGES');}
