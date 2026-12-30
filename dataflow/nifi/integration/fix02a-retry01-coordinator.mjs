import {fileURLToPath} from 'node:url';
import {X509Certificate} from 'node:crypto';
import {fs,path,assert,load,sleep,hash} from './common.mjs';
import {captureSnapshot,sensitiveNormalizer} from './fix02a-persistence.mjs';
import {ResumeMutationAudit} from './fix02a-cycle2-core.mjs';
import {ManagedHttpsClient,retryComparison} from './fix02a-retry01-core.mjs';
export async function coordinate(input,rpc,onProgress=()=>{}){
 const {dir,credentials,ca}=input,binding=load(dir,'binding.json'),a=load(binding.attempt,'snapshot-A.json'),audit=new ResumeMutationAudit(a.observations.services.map(s=>s.id));let lastHeartbeat=Date.now();const heartbeat=()=>{lastHeartbeat=Date.now();};
 const state={https:'NOT_RUN',auth:'NOT_RUN',snapshotB:'NOT_CAPTURED',snapshotC:'NOT_RUN',persistence:'NOT_VERIFIED',imports:0,businessRequests:0,configurationWritesBeforeB:0,configurationWritesAfterB:0};
 const write=(n,v)=>fs.writeFileSync(path.join(dir,n),JSON.stringify(v,null,2)+'\n');
 const client=new ManagedHttpsClient({port:18443,ca,timeoutMs:10000,before:(route,method,body)=>{assert(Date.now()-lastHeartbeat<7000,'SUPERVISOR_HEARTBEAT_LOST');assert(route.startsWith('/nifi-api/'));audit.before(route.slice('/nifi-api'.length),method,body);write('mutation-audit.json',{events:audit.events,imports:0});},onEvent:e=>{fs.appendFileSync(path.join(dir,'https-events.ndjson'),JSON.stringify(e)+'\n');}});
 const request=async(route,method='GET',body)=>{const response=await client.send('/nifi-api'+route,method,body);assert(response.status>=200&&response.status<300,'NIFI_HTTP_'+response.status);return response.bytes.length?client.parseJson(response):{};};
 input.installHeartbeat?.(heartbeat);
 input.installAbort?.(()=>{lastHeartbeat=0;client.close();});
 try{
  const cert=new X509Certificate(ca);assert(cert.checkHost('localhost')&&cert.checkIP('127.0.0.1'));assert(Date.now()>=Date.parse(cert.validFrom)&&Date.now()<Date.parse(cert.validTo));
  const deadline=Date.now()+180000;let readReady=false;for(let i=0;i<18&&Date.now()<deadline;i++){
   try{const r=await client.send('/nifi-api/flow/about');if(r.status===401){readReady=true;break;}if(r.status===200){assert.equal(client.parseJson(r).about.version,'2.13.0');readReady=true;break;}assert([404,502,503].includes(r.status),'UNEXPECTED_PREAUTH_READ_STATUS_'+r.status);}
   catch(e){assert(['ECONNREFUSED','ECONNRESET','EPIPE','ETIMEDOUT'].includes(e.code)||e.message==='HTTP_DEADLINE','NON_TRANSIENT_HTTPS_READ_ERROR_'+(e.code??e.message));}await sleep(1500);
  }assert(readReady,'READ_ONLY_READINESS_DEADLINE');onProgress({stage:'READ_ONLY_HTTPS_READY'});
  client.timeoutMs=30000;const auth=await client.send('/nifi-api/access/token','POST',new URLSearchParams({username:credentials.user,password:credentials.password}).toString(),{'Content-Type':'application/x-www-form-urlencoded'});
  assert.equal(auth.status,201,'AUTH_REJECTED_OR_AMBIGUOUS_NO_RETRY');const token=auth.bytes.toString();assert(token.length>50&&token.split('.').length===3,'AUTH_RESPONSE_INVALID_NO_RETRY');client.token=token;client.timeoutMs=10000;
  const about=await request('/flow/about');assert.equal(about.about.version,'2.13.0');state.https='PASS_SCOPED';state.auth='PASS_SCOPED_COMPLETED_LOGIN_AND_AUTHENTICATED_GET';write('readiness.json',{at:new Date().toISOString(),about,https:state.https,auth:state.auth,loginAttempts:1,publicCertificateSha256:hash(Buffer.from(ca))});onProgress({stage:'AUTHENTICATED_ABOUT_PASS'});
  const groupId=load(binding.attempt,'cycle1-result.json').runtimeId,protect=sensitiveNormalizer();
  const b=await captureSnapshot({request,groupId,protect,label:'B_RETRY01_BEFORE_ANY_CONFIGURATION_MUTATION'});write('snapshot-B.json',b);state.snapshotB='RUNTIME_CAPTURED';onProgress({stage:'SNAPSHOT_B_SAVED'});
  const keys=await rpc('keyFingerprints'),oldKeys=load(binding.attempt,'key-fingerprints-A.json');write('key-fingerprints-B.json',keys);const comparison=retryComparison(a,b);comparison.keystoreFingerprintEqual=keys.keystore===oldKeys.keystore;comparison.sensitiveKeyFingerprintEqual=keys.sensitiveKey===oldKeys.sensitiveKey;comparison.flowByteShaEqualToA=keys.flowFile===oldKeys.flowFile;write('comparison-A-B.json',comparison);
  await rpc('bootLogCheck');
  if(!comparison.observableConfigurationEqual||!comparison.keystoreFingerprintEqual||!comparison.sensitiveKeyFingerprintEqual){state.persistence='FAIL_CONFIGURATION_OR_KEY_IDENTITY_DRIFT';state.snapshotC='NOT_RUN_GUARD_REJECTED';}
  else if(!comparison.importantSensitiveDataVerified){state.persistence='INCONCLUSIVE_SENSITIVE_VALUES_UNKNOWN';state.snapshotC='NOT_RUN_IMPORTANT_SENSITIVE_CONFIGURATION_UNKNOWN';}
  else{
   audit.acceptB(comparison);const todo=new Set(b.observations.services.filter(s=>s.state==='DISABLED').map(s=>s.id)),done=new Set(b.observations.services.filter(s=>s.state==='ENABLED').map(s=>s.id));
   while(todo.size){let changed=false;for(const id of todo){const s=b.configuration.services.find(s=>s.id===id),deps=Object.values(s.properties??{}).filter(v=>typeof v==='string'&&a.observations.services.some(x=>x.id===v));if(deps.some(d=>!done.has(d)))continue;const current=await request('/controller-services/'+id);if(current.component.state==='DISABLED')await request('/controller-services/'+id+'/run-status','PUT',{revision:{version:current.revision.version},state:'ENABLED',disconnectedNodeAcknowledged:false});done.add(id);todo.delete(id);changed=true;}assert(changed,'SERVICE_DEPENDENCY_CYCLE');}
   let c;for(let i=0;i<40;i++){c=await captureSnapshot({request,groupId,protect,label:'C_RETRY01_AFTER_PERMITTED_ENABLE'});if(c.observations.services.every(s=>s.state==='ENABLED'&&s.validation==='VALID')&&c.observations.processors.every(p=>p.validation==='VALID'))break;await sleep(500);}write('snapshot-C.json',c);const proof=retryComparison(a,c);assert(proof.importantSensitiveDataVerified&&proof.observableConfigurationEqual);assert(c.observations.services.every(s=>s.state==='ENABLED'&&s.validation==='VALID'));assert(c.observations.processors.every(p=>p.validation==='VALID'));write('comparison-A-C.json',proof);state.snapshotC='RUNTIME_CAPTURED';state.persistence='PASS_SCOPED_CLEAN_EMPTY_QUEUE_RESTART';audit.c=true;
  }
  const diagnostics=[];for(let i=0;i<3;i++){const x=(await request('/system-diagnostics')).systemDiagnostics.aggregateSnapshot;diagnostics.push({at:new Date().toISOString(),usedHeap:x.usedHeap,maxHeap:x.maxHeap,usedNonHeap:x.usedNonHeap,totalThreads:x.totalThreads,garbageCollection:x.garbageCollection??null});await sleep(2000);}write('diagnostics.json',diagnostics);
 }catch(e){state.error={code:e.code??e.name,message:String(e.message).replace(/Bearer\s+\S+/g,'Bearer [REDACTED]').slice(0,600)};}
 finally{client.close();state.configurationWritesBeforeB=audit.events.filter(e=>e.kind==='CONFIGURATION_MUTATION'&&e.beforeB).length;state.configurationWritesAfterB=audit.events.filter(e=>e.kind==='CONFIGURATION_MUTATION'&&!e.beforeB).length;write('mutation-audit.json',{imports:0,events:audit.events});state.finished=new Date().toISOString();write('coordinator-result.json',state);}
 return state;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.deepEqual(process.argv.slice(2),['--ipc-coordinator']);assert(process.send,'COORDINATOR_REQUIRES_SUPERVISOR_IPC');let heartbeat,abort,running=false;const pending=new Map();let next=0;
 process.on('message',m=>{if(m.type==='heartbeat'){if(m.safe===false)abort?.();else heartbeat?.();}if(m.type==='shutdown'){if(running)abort?.();else process.disconnect();}if(m.type==='rpc-result'){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error)):p.resolve(m.value);}}});
 const rpc=(method)=>new Promise((resolve,reject)=>{const id=++next;const timer=setTimeout(()=>{pending.delete(id);reject(Error('SUPERVISOR_RPC_TIMEOUT'));},20000);pending.set(id,{resolve:x=>{clearTimeout(timer);resolve(x);},reject:e=>{clearTimeout(timer);reject(e);}});process.send({type:'rpc',id,method});});
 process.on('message',async m=>{if(m.type!=='run'||running)return;running=true;try{const result=await coordinate({...m.input,installHeartbeat:f=>{heartbeat=f;},installAbort:f=>{abort=f;}},rpc,p=>process.send?.({type:'progress',...p}));process.send?.({type:'result',value:result});process.disconnect();process.exitCode=result.error?1:0;}catch(e){process.send?.({type:'coordinator-failed',code:e.code??e.name});process.disconnect();process.exitCode=1;}});
 process.send({type:'ready'});
}
