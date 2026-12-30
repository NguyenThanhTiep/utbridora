// Exact pure slices from pinned executed comparator and its unchanged dependencies. No runtime imports.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const A_HASH='c6be64f61a6f47dfe42d0014e6787c1f3f347a50d2bc58c89350ff36aa93e00e';
export const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
export function assertSnapshotStopped(snapshot){
 const c=snapshot.configuration,o=snapshot.observations;assert.equal(c.groups.length,3);assert.equal(c.processors.length,18);assert.equal(new Set(c.processors.map(p=>p.type)).size,10);assert.equal(c.services.length,4);assert.equal(c.connections.length,60);assert.equal(c.contexts.length,2);assert(o.processors.every(p=>p.state==='STOPPED'&&p.active===0));assert(o.ports.every(p=>p.state==='STOPPED'));assert(o.queues.every(q=>q.objects===0&&q.bytes===0));
}

export function validateSnapshotA(snapshot){assert.equal(snapshot.configurationSha256,A_HASH);assert.equal(hash(Buffer.from(JSON.stringify(ordered(snapshot.configuration)))),A_HASH,'SNAPSHOT_A_CONFIGURATION_DRIFT');return true;}

export function compareResumeSnapshots(a,b,allowHold=true){
 assertSnapshotStopped(a);assertSnapshotStopped(b);assert.equal(a.configuration.ports.length,24);assert.equal(b.configuration.ports.length,24);
 const unknown=[];
 function visit(x,y,p){if(x&&typeof x==='object'&&x.kind){assert.deepEqual(y,x,'Sensitive representation changed '+p);unknown.push({path:p,kind:x.kind,status:'UNKNOWN',reason:'Opaque API value or prior HMAC comparison basis unavailable'});return;}if(Array.isArray(x)){assert(Array.isArray(y)&&y.length===x.length,'Array differs '+p);x.forEach((v,i)=>visit(v,y[i],p+'/'+i));}else if(x&&typeof x==='object'){assert.deepEqual(Object.keys(y??{}).sort(),Object.keys(x).sort(),'Keys differ '+p);for(const k of Object.keys(x))visit(x[k],y[k],p+'/'+k);}else assert.deepEqual(y,x,'Configuration differs '+p);}
 visit(ordered(a.configuration),ordered(b.configuration),'configuration');const allowedDifferences=[];
 for(const x of a.observations.services){const y=b.observations.services.find(s=>s.id===x.id);assert(y);if(x.state!==y.state){assert(allowHold&&x.state==='ENABLED'&&y.state==='DISABLED','Unexpected service state');allowedDifferences.push({id:x.id,from:x.state,to:y.state});}}
 return {observableConfigurationEqual:true,statesAccepted:true,importantSensitiveDataVerified:unknown.length===0,sensitiveValues:unknown,allowedDifferences,configurationHashRepresentsOpaqueMarkers:true,status:unknown.length?'INCONCLUSIVE_SENSITIVE_VALUES_UNKNOWN':'PASS_SCOPED'};
}

export function fieldDiff(a,b){const changes=[],unknown=[];function visit(x,y,p){if(x&&typeof x==='object'&&x.kind){unknown.push({path:p,kind:x.kind,status:'UNKNOWN'});if(JSON.stringify(x)!==JSON.stringify(y))changes.push({path:p,reason:'Sensitive representation changed',expectedKind:x.kind,actualKind:y?.kind});return;}if(Array.isArray(x)){if(!Array.isArray(y)||x.length!==y.length){changes.push({path:p,expectedCount:x.length,actualCount:y?.length});return;}x.forEach((v,i)=>visit(v,y[i],p+'/'+i));}else if(x&&typeof x==='object'){for(const k of new Set([...Object.keys(x),...Object.keys(y??{})]))visit(x[k],y?.[k],p+'/'+k);}else if(JSON.stringify(x)!==JSON.stringify(y))changes.push({path:p,expected:x??null,actual:y??null});}visit(ordered(a.configuration),ordered(b.configuration),'configuration');return {changes,unknown,observableConfigurationEqual:changes.length===0};}

export function retryComparison(a,b){validateSnapshotA(a);const diff=fieldDiff(a,b);if(diff.changes.length)return {...diff,status:'FAIL_OBSERVABLE_CONFIGURATION_DRIFT',importantSensitiveDataVerified:false};return {...compareResumeSnapshots(a,b),diff};}
