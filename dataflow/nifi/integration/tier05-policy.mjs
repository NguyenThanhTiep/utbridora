import assert from 'node:assert/strict';
export const GiB=1073741824, MiB=1048576;
export const UUID='ad9f9d47-029f-11f2-9c36-fa548c67da39';
export const KEY='g3b2b-20261228T085848196Z-b181fea9';
export const STATES=['preflight','ownership','mysql','backend','https','nifi','connections','groups','publish','observe','sql','evidence'];
export function budget(total,{mysql=GiB,spring=.75*GiB,helper=.75*GiB}={}){
 assert(Number.isSafeInteger(total)&&total>0);assert(mysql>=768*MiB);assert(spring>=512*MiB);assert(helper>=.75*GiB);
 return Math.ceil(.2*total+2*GiB+mysql+spring+helper);
}
export function requireResume({checkpoint,db,nifi,actualDb,actualNifi,network}){
 assert.equal(checkpoint.key,KEY);assert.equal(checkpoint.databaseUuid,UUID);assert.equal(db.serverUuid,UUID);
 assert.equal(actualDb.id,db.owned.containerId);assert.equal(actualNifi.id,nifi.owned.id);
 for(const [actual,prior,role]of [[actualDb,db.stop,'g3b2b-mysql'],[actualNifi,nifi.stop,'g3b2b-nifi']]){
  assert.equal(actual.project,checkpoint.project);assert.equal(actual.role,role);assert.equal(actual.owner,KEY);assert.equal(actual.image,prior.image);
  assert.equal(actual.memory,prior.memory);assert.equal(actual.swap,prior.swap);assert.equal(actual.cpu,prior.cpu);
  assert.equal(actual.oom,false);assert.equal(actual.restart,prior.restart);assert.equal(actual.state,'exited');assert.equal(actual.exit,0);
  assert.deepEqual(Object.keys(actual.networks),[checkpoint.project+'_private']);
  assert.equal(actual.networks[checkpoint.project+'_private'].NetworkID,db.owned.networkId);
  const mounts=x=>x.mounts.map(m=>({type:m.Type,source:m.Source,name:m.Name??null,destination:m.Destination,rw:m.RW})).sort((a,b)=>a.destination.localeCompare(b.destination));
  assert.deepEqual(mounts(actual),mounts(prior));assert.equal(Object.keys(actual.ports??{}).length,0);
 }
 assert.equal(network.id,db.owned.networkId);assert.equal(network.name,checkpoint.project+'_private');assert.equal(network.internal,true);
 assert.equal(network.labels['com.docker.compose.project'],checkpoint.project);assert.equal(network.labels['org.utbridora.dataflow.owner'],KEY);
 return {mode:'VALIDATED',provision:false,resetCredentials:false,restoreSensitiveKey:true};
}
// Checkpoint observations never authorize skipping readiness or current-authority checks.
export async function orchestrate(driver,{signal,record=()=>{}}={}){
 const done=[];let failure;
 try{for(const step of STATES){signal?.throwIfAborted();assert.equal(typeof driver[step],'function','Missing real adapter '+step);const value=await driver[step]();done.push(step);await record({step,status:'COMPLETED',value});}}
 catch(error){failure=error;await record({step:STATES[done.length],status:'FAILED',code:error.code??'STEP_FAILED'});}
 finally{
  // Always attempt every owned cleanup boundary, including partially-started steps.
  const cleanup=[];
  for(const step of ['stopAdmission','stopNifi','stopBackend','stopRelays','stopMysql','verifyPreservation']){
   try{assert.equal(typeof driver[step],'function','Missing cleanup adapter '+step);await driver[step]();cleanup.push({step,status:'COMPLETED'});}
   catch(error){cleanup.push({step,status:'FAILED'});failure??=error;}
  }
  await record({cleanup});
 }
 if(failure)throw failure;return {status:'EXECUTED_REQUIRES_EVIDENCE_ACCEPTANCE',steps:done};
}
export function safeObservation(request,response){
 const allowed=['x-correlation-id','x-connection-id','x-run-id','x-file-generation','idempotency-key','x-chunk-seq','x-delivery-mode'];
 return {at:new Date().toISOString(),method:request.method,path:request.url,status:response.statusCode,headers:Object.fromEntries(allowed.filter(k=>request.headers[k]!==undefined).map(k=>[k,request.headers[k]]))};
}
