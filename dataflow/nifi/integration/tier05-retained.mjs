import net from 'node:net';import {spawn} from 'node:child_process';
import {fs,path,assert,root,load,hash,docker,dockerArgs,exec,sleep} from './common.mjs';
import {retained,metadataPreflight} from './tier05-preflight.mjs';
import {UUID} from './tier05-policy.mjs';
import {javaTool} from './java-tool.mjs';
import {opaqueFileDigest} from './tier05-storage.mjs';

// This module has no top-level runtime side effects. Every start needs a caller-supplied
// admission function that performs fresh physical/VM/disk screens for remaining growth.
export async function retainedSession({directory,admit,authorization,journal,ensure=()=>{}}){
 assert.equal(authorization,'G3B.2B-FIX02');assert.equal(typeof admit,'function');
 const dir=path.resolve(directory);assert.equal(path.dirname(dir),path.join(root,'dataflow/runtime/target'));assert(path.basename(dir).startsWith('g3b2b-fix02-'));assert(journal&&journal.dir===dir);
 const identity=await metadataPreflight(),db=load(retained,'db-state.json'),nifi=load(retained,'nifi-state.json');
 const children=new Set(),attachments=new Map(),sockets=new Set(),relays=[];const started=new Set(),pendingStops=new Map();let secrets;
 const evidence={at:new Date().toISOString(),status:'INITIALIZED_NOT_STARTED',identity,starts:[],stops:[]};
 const persist=()=>journal.save('session.json',evidence);persist();
 const io=(bin,args,input)=>new Promise((ok,no)=>{const c=spawn(bin,args,{windowsHide:true,stdio:['pipe','pipe','pipe']});children.add(c);let out='';const timer=setTimeout(()=>c.kill(),30000);c.stdout.on('data',b=>out+=b);c.stderr.resume();c.stdin.on('error',()=>{});c.once('error',no);c.once('close',code=>{clearTimeout(timer);children.delete(c);code===0?ok(out):no(Error('OWNED_COMMAND_FAILED_'+code));});c.stdin.end(input);});
 const credentials=async()=>{if(!secrets){secrets=JSON.parse(await io('powershell.exe',['-NoProfile','-File',path.join(root,'dataflow/nifi/integration/secrets.ps1'),'-Mode','Unprotect','-File',path.join(retained,'synthetic-credentials.dpapi')],''));journal.addSecrets(Object.values(secrets));}return secrets;};
 async function same(id){
  const expected=identity.owned.find(x=>x.id===id);assert(expected);
  const actual=JSON.parse(await docker(['inspect','--format','{"id":{{json .Id}},"image":{{json .Image}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"owner":{{json (index .Config.Labels "org.utbridora.dataflow.owner")}},"role":{{json (index .Config.Labels "org.utbridora.dataflow.role")}},"state":{{json .State.Status}},"exit":{{.State.ExitCode}},"oom":{{.State.OOMKilled}},"memory":{{.HostConfig.Memory}},"swap":{{.HostConfig.MemorySwap}},"cpu":{{.HostConfig.NanoCpus}},"restart":{{.RestartCount}},"networks":{{json .NetworkSettings.Networks}},"mounts":{{json .Mounts}}}',id]));
  assert.equal(actual.image,expected.image);assert.equal(actual.project,expected.project);assert.equal(actual.owner,expected.owner);assert.equal(actual.role,expected.role);assert.equal(actual.memory,expected.memory);assert.equal(actual.swap,expected.swap);assert.equal(actual.cpu,expected.cpu);assert.equal(actual.restart,0);assert.equal(actual.oom,false);assert.deepEqual(Object.keys(actual.networks),Object.keys(expected.networks));for(const name of Object.keys(expected.networks))assert.equal(actual.networks[name].NetworkID,expected.networks[name].NetworkID);
  const mounts=x=>x.map(m=>[m.Type,m.Source,m.Destination,m.RW]).sort((a,b)=>a[2].localeCompare(b[2]));assert.deepEqual(mounts(actual.mounts),mounts(expected.mounts));return actual;
 }
 async function start(id,kind,input){
  assert.equal((await same(id)).state,'exited');await admit(kind);assert.equal((await same(id)).state,'exited');
  const c=spawn('docker.exe',[...dockerArgs,'start','-ai',id],{windowsHide:true,stdio:['pipe','ignore','ignore']});attachments.set(c,id);c.once('error',()=>{});c.stdin.on('error',()=>{});c.stdin.end(input);c.once('close',()=>attachments.delete(c));started.add(id);evidence.starts.push({id,kind,at:new Date().toISOString()});persist();
 }
 async function byteRelay(port,id,command){
  await same(id);if(relays.some(r=>r.listening&&r.address().port===port))return;const server=net.createServer(socket=>{if(sockets.size>=20){socket.destroy();return;}sockets.add(socket);
   const child=spawn('docker.exe',[...dockerArgs,'exec','-i',id,...command],{windowsHide:true,stdio:['pipe','pipe','ignore']});children.add(child);child.once('error',()=>socket.destroy());child.stdin.on('error',()=>socket.destroy());socket.on('error',()=>{});socket.setTimeout(20000,()=>socket.destroy());socket.once('close',()=>{sockets.delete(socket);child.kill();});child.once('close',()=>{children.delete(child);socket.destroy();});socket.pipe(child.stdin);child.stdout.pipe(socket);
  });await new Promise((ok,no)=>{server.once('error',no);server.listen({host:'127.0.0.1',port,exclusive:true},ok);});relays.push(server);
 }
 async function startMysql(){
  const s=await credentials();await start(db.owned.containerId,'MYSQL',s.rootPassword+'\n');
  let uuid;for(let n=0;n<60;n++){try{uuid=(await io('docker.exe',[...dockerArgs,'exec','-i',db.owned.containerId,'mysql','--defaults-extra-file=/run/df-secrets/client.cnf','--protocol=SOCKET','-Nse','SELECT @@server_uuid'],'' )).trim();if(uuid===UUID)break;assert(!uuid,'Unexpected UUID');}catch(error){if(uuid&&uuid!==UUID)throw error;}await sleep(2000);}assert.equal(uuid,UUID);
  const independent=(await docker(['exec',db.owned.containerId,'sh','-ec','sed -n "s/^server-uuid=//p" /var/lib/mysql/auto.cnf'])).trim();assert.equal(independent,UUID);
  await byteRelay(13308,db.owned.containerId,['bash','-ec','exec 3<>/dev/tcp/127.0.0.1/3306; cat <&3 & p=$!; cat >&3; kill "$p" 2>/dev/null || true']);
  const migration=await javaTool(retained,'migrate',{approval:'owned-g3b2b-synthetic',port:13308,serverUuid:UUID,mode:'VALIDATED',...s});assert.equal(migration.migrations,0);assert.equal(migration.validateNoop,0);evidence.migration=migration;persist();return migration;
 }
 async function nifiStorage(){
  await same(nifi.owned.id);
  const result=await docker(['exec',nifi.owned.id,'sh','-ec','test -s /opt/nifi/nifi-current/conf/flow.json.gz; test -s /opt/nifi/nifi-current/conf/g3b2b-api.p12; sha256sum /opt/nifi/nifi-current/conf/flow.json.gz /opt/nifi/nifi-current/conf/g3b2b-api.p12; for p in state flowfile_repository content_repository provenance_repository; do test -d /opt/nifi/nifi-current/$p; done']);
  assert(/^[a-f0-9]{64}\s/m.test(result));return result;
 }
 async function captureNifiStorage(){await same(nifi.owned.id);const result={};for(const file of ['flow.json.gz','g3b2b-api.p12']){const archive=await exec('docker.exe',[...dockerArgs,'cp',nifi.owned.id+':/opt/nifi/nifi-current/conf/'+file,'-'],{encoding:'buffer',maxBuffer:16*1024*1024,windowsHide:true,timeout:15000});result[file]=opaqueFileDigest(archive.stdout,file).sha256;}journal.save('stopped-nifi-storage-'+Date.now()+'.json',result);return result;}
 async function startNifi({encryptedFlowArchiveSha256,keystoreArchiveSha256}={}){
  // Copy to stdout is captured as opaque bytes, never printed or persisted. This works
  // on the stopped owned container; it does not mount a second process on repositories.
  assert(/^[a-f0-9]{64}$/.test(encryptedFlowArchiveSha256??''),'Independent stopped-storage proof required');
  await same(nifi.owned.id);
  const before=await captureNifiStorage();assert.equal(before['flow.json.gz'],encryptedFlowArchiveSha256,'Retained encrypted flow changed; do not start');assert.equal(before['g3b2b-api.p12'],keystoreArchiveSha256,'Do not reset NiFi keystore');
  const s=await credentials();await start(nifi.owned.id,'NIFI',[s.nifiUser,s.nifiPassword,s.nifiSensitiveKey,s.keyPassword,'HOLD_FOR_FIX02_VALIDATION'].join('\n')+'\n');
  for(let n=0;n<100;n++){try{const proof=await nifiStorage();evidence.nifiStorage=proof;persist();break;}catch(error){if(n===99)throw error;}await sleep(1000);}
  const ca=Buffer.from(await docker(['exec',nifi.owned.id,'cat','/tmp/g3b2b-public.pem']));assert(ca.includes(Buffer.from('BEGIN CERTIFICATE')));
  await byteRelay(18443,nifi.owned.id,['python3','-Bu','/dataflow/harness/tls-relay.py']);return {ca,storage:evidence.nifiStorage};
 }
 async function stopContainer(id){if(pendingStops.has(id))return pendingStops.get(id);const work=(async()=>{const current=await same(id);if(started.has(id)&&current.state==='running')await docker(['stop','--time','35',id],{timeout:50000});const after=await same(id);assert.equal(after.state,'exited');assert.equal(after.exit,0);for(const [child,target]of attachments)if(target===id)child.kill();evidence.stops.push({id,at:new Date().toISOString()});persist();})();pendingStops.set(id,work);try{return await work;}finally{pendingStops.delete(id);}}
 async function stopRelays(){for(const socket of sockets)socket.destroy();for(const relay of relays)if(relay.listening)await new Promise(ok=>relay.close(ok));for(const child of children)child.kill();}
 return {dir,identity,credentials,startMysql,startNifi,captureNifiStorage,verifyOwned:same,stopNifi:()=>stopContainer(nifi.owned.id),stopMysql:()=>stopContainer(db.owned.containerId),stopRelays,
  async tlsProbe(caFile){assert(/^\/dataflow\/tls\/g3b2b-fix02-[A-Za-z0-9-]+\.pem$/.test(caFile));await same(nifi.owned.id);return docker(['exec',nifi.owned.id,'python3','/dataflow/integration/tier05-tls-probe.py',caFile]);},
  async sql(mode,input={}){ensure();await same(db.owned.containerId);assert(['snapshot','inspect','seed','grant-fixture','fault-chunk','verifier'].includes(mode));return javaTool(retained,mode,{approval:'owned-g3b2b-synthetic',port:13308,serverUuid:UUID,...await credentials(),...input});},
  async verifyPreservation(){const proof=await metadataPreflight();evidence.final=proof;evidence.status='STOPPED_METADATA_VERIFIED';persist();return proof;}};
}
