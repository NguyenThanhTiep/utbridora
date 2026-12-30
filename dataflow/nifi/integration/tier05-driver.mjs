import {randomUUID,X509Certificate} from 'node:crypto';
import {fs,path,assert,root,load,hash,exec,GiB,sleep} from './common.mjs';
import {metadataPreflight,retained} from './tier05-preflight.mjs';
import {retainedSession} from './tier05-retained.mjs';import {journal} from './tier05-journal.mjs';
import {createResourceGuard} from './tier05-resources.mjs';import {run as backendRun} from './tier05-backend.mjs';
import {startHttpsRelay} from './tier05-https-relay.mjs';import {reverseTunnel} from './tier05-tunnel.mjs';import {nifiClient} from './tier05-nifi.mjs';
import {createCases} from './tier05-cases.mjs';import {KEY,UUID,orchestrate} from './tier05-policy.mjs';
export async function executeFix02({directory,resume=false,phaseAuthorization}){
 assert.equal(phaseAuthorization,'G3B.2B-FIX02');assert.equal(process.env.UTB_DATAFLOW_PHASE_AUTHORIZATION,'G3B.2B-FIX02','Explicit new-phase authorization required; FIX01 must not execute stack');
 const j=journal(directory,{resume}),abort=new AbortController();let session,guard,ctx,client,relay,tunnel,cases,cleanup=false,preserved=false,backendPid,activeCase;
 const baseline=load(retained,'04-runtime-validation.json'),groupId=baseline.runtimeId;
 const ensure=()=>{if(!cleanup){abort.signal.throwIfAborted();guard?.ensure();tunnel?.ensure();}};
 const sourceManifest=()=>fs.readdirSync(path.join(root,'dataflow/nifi/integration')).filter(f=>/\.(mjs|py|ps1|sh|java)$/.test(f)).sort().map(f=>({file:f,sha256:hash(fs.readFileSync(path.join(root,'dataflow/nifi/integration',f)))}));
 const admit=async label=>{assert.deepEqual(sourceManifest(),j.read('code-manifest.json'));const result=await guard.admit(label);assert.deepEqual(sourceManifest(),j.read('code-manifest.json'),'Source drift before start');return result;};
 const signal=()=>abort.abort(Error('CONTROLLED_OWNER_INTERRUPT'));process.once('SIGINT',signal);process.once('SIGTERM',signal);
 const save=(name,value)=>j.save(name,value);
 const state={j,groupId,baseline,ensure,save,get client(){return client;},get ctx(){return ctx;},get session(){return session;},get activeCase(){return activeCase;},set activeCase(v){activeCase=v;},resume,
  async reconnectNifi(){client?.close();if(tunnel)await tunnel.stop();const storage=await session.captureNifiStorage();const started=await session.startNifi({encryptedFlowArchiveSha256:storage['flow.json.gz'],keystoreArchiveSha256:storage['g3b2b-api.p12']});client=nifiClient({ca:started.ca,secrets:await session.credentials(),ensure});await client.login();await client.enableServices(groupId);tunnel=await reverseTunnel({containerId:session.identity.owned[1].id,verifyOwned:session.verifyOwned});await client.validateGroup(groupId);},
  async restartNifi(){await client.stopGroup(groupId);guard.markStopping(session.identity.owned[1].id);await session.stopNifi();await state.reconnectNifi();guard.markStarting(session.identity.owned[1].id);},
 };
 const driver={
  async preflight(){const proof=await metadataPreflight();save('preflight.json',proof);
   const code=sourceManifest();
   if(resume)assert.deepEqual(j.read('code-manifest.json'),code,'Review source changes before resuming an existing session');else save('code-manifest.json',code);
   const built=load(retained,'active-build.json');assert(path.resolve(built.module).startsWith(retained+path.sep));assert.equal(hash(fs.readFileSync(path.join(built.module,'target/dataflow-backend-0.1.0-SNAPSHOT.jar'))),load(retained,'03-backend-ready.json').jarSha256);
   return {protected:proof.protectedCount,sourceFiles:code.length};},
  async ownership(){
   const config=load(retained,'checkpoint.json');const profile={retained:KEY,uuid:UUID,db:config.ownedContainers[0],nifi:config.ownedContainers[1],project:config.project,groupId};
   if(resume)assert.deepEqual(j.read('owner.json'),profile);else save('owner.json',profile);
   const ids=load(retained,'final-safety.json').owned;
   guard=createResourceGuard({containers:ids.map(x=>({id:x.id,cap:x.cap})),backendPid:()=>backendPid,save,stopOnFailure:async error=>{abort.abort(error);if(session){guard.markStopping(session.identity.owned[1].id);try{await session.stopNifi();}catch(stopError){save('emergency-stop-error.json',{message:j.redact(stopError.message)});}}}});
   session=await retainedSession({directory,admit,authorization:phaseAuthorization,journal:j,ensure});guard.start();
   const built=load(retained,'active-build.json');if(j.has('active-build.json'))assert.deepEqual(j.read('active-build.json'),built);else save('active-build.json',built);return profile;
  },
  async mysql(){return session.startMysql();},
  async backend(){const secrets=await session.credentials();ctx={dir:j.dir,root,secrets,serverUuid:UUID,evidence:{resources:[]},ensure,save,admit,own:()=>session.verifyOwned(session.identity.owned[0].id),javaTool:(mode,input)=>session.sql(mode,input),registerBackend(child){backendPid=child.pid;},backendStopped(){backendPid=undefined;}};
   await backendRun(ctx,{attempt:'01',resume});j.addSecrets([ctx.backend.verifier]);return {pid:backendPid,port:ctx.backend.port};},
  async https(){
   const certificate=fs.readFileSync(ctx.backend.certificate),trust=fs.readFileSync(ctx.backend.truststore),name=path.basename(j.dir);
   const tlsDir=path.join(retained,'nifi/tls');assert.equal(fs.realpathSync(tlsDir),tlsDir);
   for(const [suffix,bytes]of [['p12',trust],['pem',certificate]]){const dest=path.join(tlsDir,name+'.'+suffix);if(fs.existsSync(dest))assert.equal(hash(fs.readFileSync(dest)),hash(bytes));else fs.writeFileSync(dest,bytes,{flag:'wx'});}
   state.truststorePath='/dataflow/tls/'+name+'.p12';state.certificatePath='/dataflow/tls/'+name+'.pem';
   cases=createCases(state);relay=await startHttpsRelay({port:18099,backendPort:18089,pfx:fs.readFileSync(ctx.backend.keystore),passphrase:ctx.secrets.keyPassword,ca:certificate,capture:cases.capture,before:cases.before,fault:cases.after,observe:cases.observe,onFailure:error=>abort.abort(error)});
   return {port:relay.port,backendPort:18089,certificateSha256:hash(new X509Certificate(certificate).raw),upstreamVerification:true};
  },
  async nifi(){const storage=await session.captureNifiStorage(),started=await session.startNifi({encryptedFlowArchiveSha256:storage['flow.json.gz'],keystoreArchiveSha256:storage['g3b2b-api.p12']});client=nifiClient({ca:started.ca,secrets:ctx.secrets,ensure});await client.login();await client.enableServices(groupId);return {version:'2.13.0',storage};},
  async connections(){tunnel=await reverseTunnel({containerId:session.identity.owned[1].id,verifyOwned:session.verifyOwned});
   // The readiness probe has no credential and must return401 through the exact TLS path.
   const result=JSON.parse(await session.tlsProbe(state.certificatePath));assert.equal(result.status,401);assert.equal(result.peerCertSha256,hash(new X509Certificate(fs.readFileSync(ctx.backend.certificate)).raw));save('tls-tunnel-readiness.json',result);return result;},
  async groups(){const proof=await client.validateGroup(groupId);for(const d of baseline.diagnostics){const p=await client.request('/processors/'+d.processor);assert.equal(p.component.state,'STOPPED');if(!d.port.startsWith('ERROR')&&!resume){const q=await client.queue(d.connection);assert.equal(q.status.aggregateSnapshot.flowFilesQueued,0,'Do not discard retained positive output');}}
   save('production-inventory.json',{processors:proof.processors.map(p=>({id:p.id,name:p.component.name,type:p.component.type})),connections:proof.connections.map(c=>({id:c.id,name:c.component.name})),services:proof.services.map(s=>({id:s.id,state:s.component.state}))});return {processors:18,connections:60,services:4};},
  async publish(){return cases.prepare();},async observe(){return cases.runAll();},async sql(){return cases.finalSql();},
  async evidence(){await cases.evidence();return {canonicalCases:cases.count,status:'RUNTIME_EXECUTED_REQUIRES_REVIEW',fullTasks:'PARTIAL',fullGates:'NOT_RUN'};},
  async stopAdmission(){cleanup=true;if(client){for(const g of client.flatten(await client.tree(groupId)))for(const p of g.flow.processors.filter(p=>p.component.type.endsWith('.ListFile')))await client.state(p.id,'STOPPED');}},
  async stopNifi(){if(session){try{if(client){for(const d of baseline.diagnostics.filter(d=>!d.port.startsWith('ERROR')))await client.state(d.processor,'STOPPED');await client.stopGroup(groupId);}}finally{guard?.markStopping(session.identity.owned[1].id);await session.stopNifi();}}},
  async stopBackend(){if(ctx?.backend)await ctx.backend.stop();},
  async stopRelays(){client?.close();if(tunnel)await tunnel.stop();if(relay)await relay.stop();if(session)await session.stopRelays();},
  async stopMysql(){if(session){guard?.markStopping(session.identity.owned[0].id);await session.stopMysql();}},
  async verifyPreservation(){await guard?.stop();const proof=session?await session.verifyPreservation():await metadataPreflight();preserved=true;return proof;}
 };
 try{const result=await orchestrate(driver,{signal:abort.signal,record:row=>{const history=j.has('orchestration.json')?j.read('orchestration.json'):[];history.push({at:new Date().toISOString(),...row});save('orchestration.json',history);}});save('result.json',result);return result;}
 catch(error){save('result.json',{status:error.code?.startsWith('BLOCKED')||error.message?.startsWith('BLOCKED')?'BLOCKED':'FAIL',code:error.code??'RUNTIME_NOT_ACCEPTED',message:j.redact(error.message)});throw error;}
 finally{process.removeListener('SIGINT',signal);process.removeListener('SIGTERM',signal);save('journal-manifest.json',j.manifest());if(preserved)j.release();}
}
