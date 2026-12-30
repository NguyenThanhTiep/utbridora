import assert from 'node:assert/strict';
import fs from 'node:fs';
import {hash} from './common.mjs';
import {threshold,GiB} from './fix02a-policy.mjs';
import {assertOwned,ordered} from './fix02a-trial-context.mjs';
import {assertSnapshotStopped} from './fix02a-persistence.mjs';
export const TARGET='4b8786d6cbb8552de30a98a8558496bf8cdd14a906f7a4e7143207ceed0c2861';
export const A_HASH='c6be64f61a6f47dfe42d0014e6787c1f3f347a50d2bc58c89350ff36aa93e00e';
export const RAM_FLOOR=6322648679,FULL_STACK_GUARD=8201696871;
export function validateSnapshotA(snapshot){assert.equal(snapshot.configurationSha256,A_HASH);assert.equal(hash(Buffer.from(JSON.stringify(ordered(snapshot.configuration)))),A_HASH,'SNAPSHOT_A_CONFIGURATION_DRIFT');return true;}
// Keep the authorization result while the socket is attached. Node may detach it
// before IncomingMessage 'end'; all callback failures must reject, not escape.
export function consumeTrustedResponse(response,request,limit=16*1048576){
 const trusted=response.socket?.authorized===true;
 return new Promise((resolve,reject)=>{const chunks=[];let size=0;
  response.on('data',bytes=>{size+=bytes.length;if(size>limit){const e=Error('RESPONSE_LIMIT');request.destroy(e);reject(e);}else chunks.push(bytes);});
  response.once('error',reject);response.once('aborted',()=>reject(Error('RESPONSE_ABORTED')));
  response.once('end',()=>{try{assert(trusted,'TLS_NOT_TRUSTED');resolve({status:response.statusCode,bytes:Buffer.concat(chunks)});}catch(e){reject(e);}});
 });
}
export function budget(row){const b=threshold(row.total,row.processes.reduce((n,p)=>n+p.workingSet,0),2*GiB);return {...b,required:Math.max(RAM_FLOOR,b.required)};}
export class RamWindow{
 constructor(first){this.frequency=BigInt(first.monotonicFrequency);this.start=BigInt(first.monotonicTicks);this.deadline=this.start+900n*this.frequency;this.streak=0;this.previous=null;this.samples=[];}
 elapsed(row){assert.equal(BigInt(row.monotonicFrequency),this.frequency);return Number(BigInt(row.monotonicTicks)-this.start)/Number(this.frequency);}
 live(row){return BigInt(row.monotonicTicks)<this.deadline&&this.elapsed(row)>=0;}
 observe(row){const b=budget(row);let valid=this.live(row)&&Number.isFinite(Date.parse(row.utc))&&row.available>=0&&row.available<=row.total&&row.collectionMs<=5000;
  if(this.previous){const ticks=Number(BigInt(row.monotonicTicks)-BigInt(this.previous.monotonicTicks))/Number(this.frequency);valid&&=ticks>=10&&ticks<20&&Date.parse(row.utc)>Date.parse(this.previous.utc);}
  this.streak=valid&&row.available>=b.required?this.streak+1:0;this.previous=row;const result={...row,budget:b,streak:this.streak,elapsedSec:this.elapsed(row)};this.samples.push(result);return result;
 }
 invalidate(){this.streak=0;this.previous=null;}
}
export function validateIdentity(meta,binding,{before=false}={}){
 assert.equal(binding.expected.id,TARGET);assert.equal(binding.expected.snapshotHash,A_HASH);assert.equal(binding.plan.id,TARGET);assert.equal(binding.plan.owner,binding.expected.owner);
 assertOwned(meta,binding.plan,{containers:[]});assert.equal(meta.networks[binding.plan.network].NetworkID,binding.expected.networkId);
 if(before){assert.equal(meta.state,'exited');assert.equal(meta.exit,0);assert.equal(meta.pid,0);assert.equal(meta.started,binding.expected.started);assert.equal(meta.finished,binding.expected.finished);}
 return true;
}
export function validateStorage(storage){assert.equal(storage.containerId,TARGET);assert.equal(storage.entries.length,7);for(const [kind,size]of [['flow',20419],['keystore',1050]])assert.equal(storage.entries.find(x=>x.kind===kind)?.stat.size,size,'Stopped '+kind+' size changed');return true;}
export function oneStart(file,binding){assert.equal(binding.expected.id,TARGET);const intent={at:new Date().toISOString(),containerId:TARGET,nonce:binding.nonce,parent:binding.parent,attempt:binding.attempt,kind:'ONE_INTENTIONAL_START',maxCalls:1};const fd=fs.openSync(file,'wx');try{fs.writeFileSync(fd,JSON.stringify(intent,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}return intent;}
export class ResumeMutationAudit{
 constructor(ids){this.ids=new Set(ids);assert.equal(this.ids.size,4);this.events=[];this.b=false;this.c=false;}
 before(route,method='GET',body){assert(route.startsWith('/')&&!route.includes('://'));const auth=route==='/access/token'&&method==='POST';if(!['GET','HEAD'].includes(method)&&!auth){const m=route.match(/^\/controller-services\/([a-f0-9-]{36})\/run-status$/);assert(this.b&&!this.c&&method==='PUT'&&m&&this.ids.has(m[1])&&body?.state==='ENABLED','MUTATION_FORBIDDEN_BEFORE_B_OR_OUTSIDE_KNOWN_SERVICE_ENABLE');}
  this.events.push({at:new Date().toISOString(),route,method,kind:auth?'AUTHENTICATION':['GET','HEAD'].includes(method)?'READ_ONLY':'CONFIGURATION_MUTATION',beforeB:!this.b});
 }
 acceptB(proof){assert(proof.observableConfigurationEqual&&proof.statesAccepted&&proof.importantSensitiveDataVerified,'IMPORTANT_SENSITIVE_CONFIGURATION_UNKNOWN');this.b=true;}
}
export function compareResumeSnapshots(a,b,allowHold=true){
 assertSnapshotStopped(a);assertSnapshotStopped(b);assert.equal(a.configuration.ports.length,24);assert.equal(b.configuration.ports.length,24);
 const unknown=[];
 function visit(x,y,p){if(x&&typeof x==='object'&&x.kind){assert.deepEqual(y,x,'Sensitive representation changed '+p);unknown.push({path:p,kind:x.kind,status:'UNKNOWN',reason:'Opaque API value or prior HMAC comparison basis unavailable'});return;}if(Array.isArray(x)){assert(Array.isArray(y)&&y.length===x.length,'Array differs '+p);x.forEach((v,i)=>visit(v,y[i],p+'/'+i));}else if(x&&typeof x==='object'){assert.deepEqual(Object.keys(y??{}).sort(),Object.keys(x).sort(),'Keys differ '+p);for(const k of Object.keys(x))visit(x[k],y[k],p+'/'+k);}else assert.deepEqual(y,x,'Configuration differs '+p);}
 visit(ordered(a.configuration),ordered(b.configuration),'configuration');const allowedDifferences=[];
 for(const x of a.observations.services){const y=b.observations.services.find(s=>s.id===x.id);assert(y);if(x.state!==y.state){assert(allowHold&&x.state==='ENABLED'&&y.state==='DISABLED','Unexpected service state');allowedDifferences.push({id:x.id,from:x.state,to:y.state});}}
 return {observableConfigurationEqual:true,statesAccepted:true,importantSensitiveDataVerified:unknown.length===0,sensitiveValues:unknown,allowedDifferences,configurationHashRepresentsOpaqueMarkers:true,status:unknown.length?'INCONCLUSIVE_SENSITIVE_VALUES_UNKNOWN':'PASS_SCOPED'};
}
export function dockerAllowed(args,{started=false}={}){
 const [verb,...rest]=args;const read=['ps','inspect','info','version'];if(read.includes(verb))return true;
 if(['image','network','volume'].includes(verb)&&['inspect','ls'].includes(rest[0]))return true;
 if(verb==='start'){assert.deepEqual(rest,[TARGET]);return true;}
 if(verb==='kill'){assert(started);assert.deepEqual(rest,['--signal=TERM',TARGET]);return true;}
 if(verb==='attach'){assert(started);assert.deepEqual(rest,['--sig-proxy=false',TARGET]);return true;}
 if(['exec','logs'].includes(verb)){assert(started);assert(rest.includes(TARGET),'Exact target required');assert(!rest.some(x=>/^[a-f0-9]{64}$/.test(x)&&x!==TARGET));return true;}
 throw Error('DOCKER_VERB_FORBIDDEN_'+verb);
}
