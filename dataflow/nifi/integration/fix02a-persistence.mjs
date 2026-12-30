import http from 'node:http';
import {createHmac,randomBytes} from 'node:crypto';
import {assert,hash} from './common.mjs';
import {ordered} from './fix02a-trial-context.mjs';

export const exclusions={
 processor:['validationErrors','validationStatus','validationImpact','referencingComponents'],
 service:['state','validationErrors','validationStatus','validationImpact','referencingComponents'],
 group:['contents','runningCount','stoppedCount','invalidCount','disabledCount','activeRemotePortCount','inactiveRemotePortCount','inputPortCount','outputPortCount','activeThreadCount','localInputPortCount','localOutputPortCount','publicInputPortCount','publicOutputPortCount','versionedFlowState','versionedFlowSnapshot'],
 port:['validationErrors','validationStatus'],
 context:['boundProcessGroups']
};
export const exclusionReasons={
 revisionAndTimestamp:'Entity revision/URI/timestamps are outside component configuration and not compared.',
 diagnostics:'Validation/bulletin/counter observations are retained separately. They may change under the deliberate service hold; snapshot C must be VALID.',
 serviceState:'Only ENABLED -> DISABLED hold is permitted in B. Configuration and references must match before enabling; C requires ENABLED.',
 groupContents:'Contents are captured as explicit full component sets. Counts are checked from those sets.',
 referenceDiagnostics:'Referencing/bound component IDs, names, parent groups and reference types are retained; affected-component revisions/state/validation are observed separately, not treated as parameter configuration.',
 sensitiveValues:'Parameter references are compared literally. Clear sensitive responses are compared using an in-memory HMAC; opaque API responses remain explicitly opaque. No key or plaintext is exported.'
};
const sorted=rows=>[...rows].sort((a,b)=>String(a.id??a.name).localeCompare(String(b.id??b.name)));
const omit=(value,names)=>Object.fromEntries(Object.entries(value).filter(([key])=>!names.includes(key)));
export function sensitiveNormalizer(key=randomBytes(32)){
 return value=>{
  if(typeof value==='string'&&/^#\{[A-Za-z0-9_]+\}$/.test(value))return {kind:'PARAMETER_REFERENCE',reference:value};
  if(value===undefined||value===null)return {kind:'API_OPAQUE_NULL'};
  if(typeof value==='string'&&/^\*+$/.test(value))return {kind:'API_OPAQUE_MASK'};
  return {kind:'CONTENT_HMAC_NOT_PLAINTEXT',digest:createHmac('sha256',key).update(JSON.stringify(value)).digest('hex')};
 };
}
function normalizeDescriptors(descriptors={}){return Object.fromEntries(Object.entries(descriptors).map(([k,v])=>[k,{...v,...(Array.isArray(v.allowableValues)?{allowableValues:[...v.allowableValues].sort((a,b)=>JSON.stringify(ordered(a)).localeCompare(JSON.stringify(ordered(b))))}:{})}]));}
function referenceIdentity(row){const c=row.component??row;return {id:c.id??row.id,processGroupId:c.processGroupId??c.parentGroupId,referenceType:c.referenceType,name:c.name};}
function secureProperties(properties={},descriptors={},protect){return Object.fromEntries(Object.entries(properties).map(([name,value])=>[name,descriptors[name]?.sensitive?protect(value):value]));}
export function normalizeProcessor(component,protect){const c=structuredClone(omit(component,exclusions.processor));if(c.config){c.config.properties=secureProperties(c.config.properties,c.config.descriptors,protect);c.config.descriptors=normalizeDescriptors(c.config.descriptors);}if(c.relationships)c.relationships=sorted(c.relationships);if(c.config?.autoTerminatedRelationships)c.config.autoTerminatedRelationships.sort();if(c.config?.retriedRelationships)c.config.retriedRelationships.sort();return ordered(c);}
export function normalizeService(component,protect){const c=structuredClone(omit(component,exclusions.service));c.properties=secureProperties(c.properties,c.descriptors,protect);c.descriptors=normalizeDescriptors(c.descriptors);c.referencingComponentIds=sorted((component.referencingComponents??[]).map(r=>({id:r.id??r.component?.id}))).map(r=>r.id);return ordered(c);}
export function normalizeContext(component,protect){const c=structuredClone(omit(component,exclusions.context));c.parameters=(c.parameters??[]).map(row=>{const p=row.parameter??row;return {...(row.parameter?omit(row,['parameter']):{}),parameter:{...omit(p,['referencingComponents']),referencingComponents:sorted((p.referencingComponents??[]).map(referenceIdentity)),value:p.sensitive?protect(p.value):p.value}};}).sort((a,b)=>a.parameter.name.localeCompare(b.parameter.name));c.boundProcessGroupIds=sorted((component.boundProcessGroups??[]).map(g=>({id:g.id??g.component?.id}))).map(g=>g.id);return ordered(c);}

export class PersistenceAudit{
 constructor(){this.cycle=0;this.imports=0;this.events=[];this.bCompared=false;this.aFrozen=false;this.cFrozen=false;this.serviceIds=new Set();}
 begin(cycle){assert([1,2].includes(cycle));assert(cycle===this.cycle+1);this.cycle=cycle;}
 before(route,method='GET',body){
  const mutation=!['GET','HEAD'].includes(method),authentication=route==='/access/token'&&method==='POST';
  if(mutation&&!authentication){
   if(this.cycle===1)assert(!this.aFrozen,'Snapshot A frozen; no configuration replay');
   else{assert(this.cycle===2&&this.bCompared&&!this.cFrozen,'Snapshot B must be captured and compared before a configuration mutation');const match=route.match(/^\/controller-services\/([a-f0-9-]{36})\/run-status$/);assert(method==='PUT'&&match&&this.serviceIds.has(match[1])&&body?.state==='ENABLED','Only known internal service enable is permitted after B');}
   if(route.endsWith('/process-groups/upload')){assert.equal(this.cycle,1);assert.equal(this.imports,0,'Import must happen exactly once');this.imports++;}
  }
  this.events.push({at:new Date().toISOString(),cycle:this.cycle,route,method,kind:authentication?'AUTHENTICATION':mutation?'CONFIGURATION_MUTATION':'READ_ONLY',beforeB:this.cycle===2&&!this.bCompared});
 }
 markA(snapshot){assert.equal(this.cycle,1);assert.equal(this.imports,1);this.serviceIds=new Set(snapshot.observations.services.map(s=>s.id));this.aFrozen=true;}
 markB(comparison){assert.equal(this.cycle,2);assert(comparison.configurationEqual&&comparison.statesAccepted);this.bCompared=true;}
 markC(){assert(this.bCompared);this.cFrozen=true;}
}

export async function captureSnapshot({request,groupId,protect,label}){
 const configuration={groups:[],processors:[],services:[],ports:[],connections:[],contexts:[]};
 const observations={processors:[],services:[],ports:[],queues:[],groupStates:[],parameterReferences:[]};const contextIds=new Set();
 async function visit(id){
  const group=(await request('/process-groups/'+id)).component;
  const flow=(await request('/flow/process-groups/'+id)).processGroupFlow.flow;
  const metadata=structuredClone(omit(group,exclusions.group));
  if(group.parameterContext?.id){contextIds.add(group.parameterContext.id);metadata.parameterContext={id:group.parameterContext.id,name:group.parameterContext.name};}
  configuration.groups.push(metadata);
  observations.groupStates.push({id,counts:{processors:flow.processors.length,services:flow.controllerServices?.length??0,connections:flow.connections.length},parameterContext:group.parameterContext?.id??null});
  for(const item of flow.processors){const entity=await request('/processors/'+item.id),c=entity.component;configuration.processors.push(normalizeProcessor(c,protect));observations.processors.push({id:c.id,name:c.name,state:c.state,validation:c.validationStatus,errors:c.validationErrors??[],active:entity.status.aggregateSnapshot.activeThreadCount});}
  const services=(await request('/flow/process-groups/'+id+'/controller-services')).controllerServices.filter(s=>s.component.parentGroupId===id);
  for(const item of services){const c=(await request('/controller-services/'+item.id)).component;configuration.services.push(normalizeService(c,protect));observations.services.push({id:c.id,name:c.name,state:c.state,validation:c.validationStatus,errors:c.validationErrors??[]});}
  for(const [prefix,ports]of [['input-ports',flow.inputPorts],['output-ports',flow.outputPorts]])for(const item of ports){const c=(await request('/'+prefix+'/'+item.id)).component;configuration.ports.push(omit(c,exclusions.port));observations.ports.push({id:c.id,state:c.state,validation:c.validationStatus,errors:c.validationErrors??[]});}
  for(const item of flow.connections){const entity=await request('/connections/'+item.id),c=structuredClone(entity.component);if(c.selectedRelationships)c.selectedRelationships.sort();configuration.connections.push(c);observations.queues.push({id:c.id,objects:entity.status.aggregateSnapshot.flowFilesQueued,bytes:entity.status.aggregateSnapshot.bytesQueued});}
  for(const child of flow.processGroups)await visit(child.id);
 }
 await visit(groupId);
 for(const id of contextIds){const component=(await request('/parameter-contexts/'+id)).component;configuration.contexts.push(normalizeContext(component,protect));for(const row of component.parameters??[]){const p=row.parameter??row;observations.parameterReferences.push({id:component.id+':'+p.name,name:p.name,references:(p.referencingComponents??[]).map(r=>{const c=r.component??r;return {...referenceIdentity(r),state:c.state,activeThreadCount:c.activeThreadCount,validationErrors:c.validationErrors??[]};})});}}
 for(const key of Object.keys(configuration))configuration[key]=sorted(configuration[key]);
 for(const key of Object.keys(observations))observations[key]=sorted(observations[key]);
 const canonical=ordered(configuration);const snapshot={at:new Date().toISOString(),label,configuration:canonical,configurationSha256:hash(Buffer.from(JSON.stringify(canonical))),observations:ordered(observations),exclusionReasons};
 assertSnapshotStopped(snapshot);return snapshot;
}
export function assertSnapshotStopped(snapshot){
 const c=snapshot.configuration,o=snapshot.observations;assert.equal(c.groups.length,3);assert.equal(c.processors.length,18);assert.equal(new Set(c.processors.map(p=>p.type)).size,10);assert.equal(c.services.length,4);assert.equal(c.connections.length,60);assert.equal(c.contexts.length,2);assert(o.processors.every(p=>p.state==='STOPPED'&&p.active===0));assert(o.ports.every(p=>p.state==='STOPPED'));assert(o.queues.every(q=>q.objects===0&&q.bytes===0));
}
export function compareSnapshots(a,b,{allowServiceHold=false,requireValid=false}={}){
 assertSnapshotStopped(a);assertSnapshotStopped(b);assert.deepEqual(b.configuration,a.configuration,'Runtime IDs, configuration, relationship or Parameter Context changed');
 const allowedDifferences=[];for(const expected of a.observations.services){const actual=b.observations.services.find(s=>s.id===expected.id);assert(actual);if(actual.state!==expected.state){assert(allowServiceHold&&expected.state==='ENABLED'&&actual.state==='DISABLED','Unexpected controller service state');allowedDifferences.push({id:actual.id,from:expected.state,to:actual.state,reason:'Declared startup hold; enable only after snapshot B comparison'});}}
 if(requireValid){assert(b.observations.services.every(s=>s.state==='ENABLED'));assert(b.observations.processors.every(p=>p.validation==='VALID'));}
 return {configurationEqual:true,statesAccepted:true,allowedDifferences,validationDifferences:b.observations.processors.filter(p=>a.observations.processors.find(q=>q.id===p.id)?.validation!==p.validation).map(p=>({id:p.id,validation:p.validation,reason:allowServiceHold?'Recorded under service hold; C must be VALID':'Diagnostic state'})),configurationSha256:b.configurationSha256};
}

const storagePaths=[['flow','/opt/nifi/nifi-current/conf/flow.json.gz',false],['keystore','/opt/nifi/nifi-current/conf/fix02a-api.p12',false],...['state','flowfile_repository','content_repository','provenance_repository','database_repository'].map(n=>[n,'/opt/nifi/nifi-current/'+n,true])];
export async function stoppedStorage(ctx,transport=http){
 const identity=await ctx.own();assert.equal(identity.state,'exited');assert.equal(identity.exit,0);const entries=[];
 for(const [kind,file,directory]of storagePaths){
  await ctx.own();const result=await new Promise((ok,no)=>{const q=transport.request({socketPath:'\\\\.\\pipe\\dockerDesktopLinuxEngine',path:'/v1.54/containers/'+identity.id+'/archive?path='+encodeURIComponent(file),method:'HEAD',headers:{Host:'docker'},timeout:10000},r=>{r.resume();r.once('end',()=>ok({status:r.statusCode,stat:r.headers['x-docker-container-path-stat']}));r.once('error',no);});q.once('error',no);q.once('timeout',()=>q.destroy(Error('OWNED_STORAGE_HEAD_TIMEOUT')));q.end();});
  assert.equal(result.status,200,'Owned stopped path not present: '+kind);assert(result.stat);const stat=JSON.parse(Buffer.from(result.stat,'base64').toString());assert.equal(stat.name,file.split('/').at(-1),'Storage path identity mismatch');assert(Number.isFinite(stat.size)&&Number.isFinite(stat.mode));assert(Number.isFinite(Date.parse(stat.mtime)));assert(!stat.linkTarget,'No linked repository or key path');assert.equal(Boolean((stat.mode>>>0)&0x80000000),directory,'File/directory type mismatch');if(!directory)assert(stat.size>0);entries.push({kind,path:file,stat});
 }
 return {at:new Date().toISOString(),containerId:identity.id,finishedAt:identity.finished,entries,method:'Docker archive HEAD metadata only; no GET, key bytes or file export',mounts:identity.mounts};
}
export async function keyFingerprints(ctx){
 const text=await ctx.command(['sh','-ec',"cd /opt/nifi/nifi-current; sha256sum conf/fix02a-api.p12; df_key=$(sed -n 's/^nifi[.]sensitive[.]props[.]key=//p' conf/nifi.properties); test -n \"$df_key\"; printf '%s\\n' \"$df_key\" | sha256sum; unset df_key; sha256sum conf/flow.json.gz"]);
 const values=text.trim().split(/\r?\n/).map(s=>s.split(/\s+/)[0]);assert.equal(values.length,3);assert(values.every(v=>/^[a-f0-9]{64}$/.test(v)));return {keystore:values[0],sensitiveKey:values[1],flowFile:values[2],note:'Computed inside own new container; no key or keystore material exported. Flow-file hash is observational, not required byte equality.'};
}
