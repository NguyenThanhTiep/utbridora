import net from 'node:net';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { fs,path,assert,exec,root,home,GiB,MiB,runDir,save,load,hash,docker,dockerArgs,protectedInventory,canonicalInventory,listeners,screen,readPhysical,sleep,helperBudget } from './common.mjs';
import { javaTool, activeToolChildren } from './java-tool.mjs';

const dir=runDir(process.argv[2]), checkpoint=load(dir,'checkpoint.json'),project=checkpoint.project;
const predecessor=fs.existsSync(path.join(dir,'db-state.json'))?load(dir,'db-state.json'):undefined;
const resume=process.argv.includes('--resume-owned');
if(predecessor){
 if(resume){assert(predecessor.owned.containerId && predecessor.serverUuid);const cleanup=load(dir,'03-callback-failure-cleanup.json');assert.equal(cleanup.mysqlAfter.id,predecessor.owned.containerId);assert.equal(cleanup.mysqlAfter.state,'exited');assert.equal(cleanup.mysqlAfter.exit,0);assert(cleanup.backendExitedAfterStdinEOF&&cleanup.protectedUnchanged);assert(process.argv.includes('--after=001'));}
 else{assert(process.argv.includes('--retry-precreate'));assert(predecessor.finished && Object.keys(predecessor.owned).length===0,'No resource reuse on pre-create retry');assert(!fs.existsSync(path.join(dir,'synthetic-credentials.dpapi')));assert(!fs.existsSync(path.join(dir,'db-ready.json')));}
 fs.copyFileSync(path.join(dir,'db-state.json'),path.join(dir,'db-session-before-'+Date.now()+'.json'));
}
const evidence={task:'G3B.2B',at:new Date().toISOString(),phase:'02',host:[],resources:[],actions:[],owned:{},failures:[]};
if(resume){Object.assign(evidence,predecessor);delete evidence.backendPid;delete evidence.finished;evidence.sessions??=[];evidence.sessions.push({at:new Date().toISOString(),kind:'VALIDATED_SAME_OWNED_INSTANCE_AFTER_CALLBACK_FIX',previousCallbackFailure:'IncomingMessage.socket null after end; old backend exited on stdin EOF; exact DB stopped0'});}
const mysqlIndex='sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af';
const lock=path.join(dir,'db-runner.lock');
if(resume&&fs.existsSync(lock)){const previousLock=load(dir,'db-runner.lock');assert.equal(previousLock.project,project);let gone=false;try{process.kill(previousLock.pid,0);}catch(e){if(e.code==='ESRCH')gone=true;else throw e;}assert(gone,'Prior runner PID still exists; do not claim lock');fs.copyFileSync(lock,path.join(dir,'db-runner-prior-'+Date.now()+'.json'));fs.unlinkSync(lock);}
fs.writeFileSync(lock,JSON.stringify({pid:process.pid,project,at:new Date().toISOString()}),{flag:'wx'});
let secrets,id,networkId,volumeName,serverUuid,relay,monitor,watcher,guard,stopping=false,backendStop;
if(resume){id=predecessor.owned.containerId;networkId=predecessor.owned.networkId;volumeName=predecessor.owned.volume;serverUuid=predecessor.serverUuid;}
const children=new Set(),sockets=new Set();
const persist=()=>save(dir,'db-state.json',evidence);
const sanitize=s=>{let t=String(s);for(const v of Object.values(secrets??{}))if(typeof v==='string'&&v.length>=16)t=t.split(v).join('[REDACTED]');return t;};
const io=(file,args,input)=>new Promise((resolve,reject)=>{const c=spawn(file,args,{windowsHide:true,stdio:['pipe','pipe','pipe']});let out='',err='';children.add(c);const timer=setTimeout(()=>c.kill(),30000);c.stdout.on('data',b=>out+=b);c.stderr.on('data',b=>err+=b);c.once('error',reject);c.once('close',code=>{clearTimeout(timer);children.delete(c);code===0?resolve(out):reject(Error(sanitize('Owned stdin command failed '+code+' '+err.slice(-1000))));});c.stdin.on('error',()=>{});c.stdin.end(input);});
async function own(){
 assert(id && /^[0-9a-f]{64}$/.test(id));
 const r=JSON.parse(await docker(['inspect','--format','{"id":{{json .Id}},"name":{{json .Name}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"role":{{json (index .Config.Labels "org.utbridora.dataflow.role")}},"image":{{json .Image}},"state":{{json .State.Status}},"exit":{{.State.ExitCode}},"oom":{{.State.OOMKilled}},"restart":{{.RestartCount}},"memory":{{.HostConfig.Memory}},"swap":{{.HostConfig.MemorySwap}},"cpu":{{.HostConfig.NanoCpus}},"ports":{{json .HostConfig.PortBindings}},"networks":{{json .NetworkSettings.Networks}},"mounts":{{json .Mounts}}}',id]));
 assert.equal(r.project,project);assert.equal(r.role,'g3b2b-mysql');assert.equal(r.image,mysqlIndex);assert.equal(r.memory,GiB);assert.equal(r.swap,GiB);assert.equal(r.cpu,1e9);assert.equal(r.restart,0);assert.equal(r.oom,false);
 assert.equal(Object.keys(r.networks).length,1);assert(Object.keys(r.networks).includes(project+'_private'));
 assert.equal(r.networks[project+'_private'].NetworkID,networkId);
 assert(r.mounts.some(m=>m.Destination==='/var/lib/mysql'&&m.Type==='volume'&&m.Name===volumeName));
 assert(!r.mounts.some(m=>m.Type==='bind'));assert(!r.ports||Object.keys(r.ports).length===0);
 return r;
}
async function sql(text){await own();return io('docker.exe',[...dockerArgs,'exec','-i',id,'mysql','--defaults-extra-file=/run/df-secrets/client.cnf','--protocol=SOCKET','--batch','--raw','--skip-column-names'],text+'\n');}
function cidr(c){const [ip,nstr]=c.split('/'),n=+nstr;const v=ip.split('.').reduce((a,b)=>a*256+ +b,0),size=2**(32-n);return [Math.floor(v/size)*size,Math.floor(v/size)*size+size-1];}
async function assertFreshNetwork(subnet){
 const ids=(await docker(['network','ls','-q'])).split(/\r?\n/).filter(Boolean),rows=(await docker(['network','inspect','--format','{{json .IPAM.Config}}',...ids])).split(/\r?\n/).map(JSON.parse).flatMap(x=>x??[]),a=cidr(subnet);
 const routes=JSON.parse((await exec('powershell.exe',['-NoProfile','-Command','Get-NetRoute -AddressFamily IPv4 | Select-Object DestinationPrefix | ConvertTo-Json -Compress'])).stdout);
 for(const c of [...rows.map(x=>x.Subnet),...routes.map(x=>x.DestinationPrefix)].filter(c=>c&&c.includes('.')&&!c.endsWith('/0'))){const b=cidr(c);assert(a[1]<b[0]||b[1]<a[0],'Subnet conflict '+c);}
}
async function establishRelay(){
 await own();
 relay=net.createServer(socket=>{
  if(guard||sockets.size>=20){socket.destroy();return;}sockets.add(socket);
  const child=spawn('docker.exe',[...dockerArgs,'exec','-i',id,'bash','-ec','exec 3<>/dev/tcp/127.0.0.1/3306; cat <&3 & p=$!; cat >&3; kill "$p" 2>/dev/null || true'],{windowsHide:true,stdio:['pipe','pipe','ignore']});children.add(child);
  child.once('error',()=>socket.destroy());child.stdin.on('error',()=>socket.destroy());socket.on('error',()=>{});socket.setTimeout(30000,()=>socket.destroy());
  child.once('close',()=>{children.delete(child);socket.destroy();});socket.once('close',()=>{sockets.delete(socket);child.stdin.end();setTimeout(()=>{if(!child.killed)child.kill();},1000).unref();});socket.pipe(child.stdin);child.stdout.pipe(socket);
 });await new Promise((ok,no)=>{relay.once('error',no);relay.listen({host:'127.0.0.1',port:13308,exclusive:true},ok);});
 evidence.relay={port:13308,targetContainer:id,targetInternalPort:3306,kind:'OWNED_ID_DOCKER_EXEC_BYTE_STREAM',oldPortBindingsNotConnected:true};persist();
}
async function protectFresh(){
 secrets=Object.fromEntries(['rootPassword','migrationPassword','appPassword','observerPassword','fixturePassword','faultPassword','serviceToken','keyPassword','controlToken','nifiUser','nifiPassword','nifiSensitiveKey'].map(k=>[k,randomUUID().replaceAll('-','')+randomUUID().replaceAll('-','')]));
 await io('powershell.exe',['-NoProfile','-File',path.join(root,'dataflow/nifi/integration/secrets.ps1'),'-Mode','Protect','-File',path.join(dir,'synthetic-credentials.dpapi')],JSON.stringify(secrets));
 evidence.credentials={kind:'FRESH_SYNTHETIC_CURRENTUSER_DPAPI',plaintextPersistedOnHost:false};persist();
}
async function provision(){
 const users={df_migrator:secrets.migrationPassword,df_app:secrets.appPassword,df_observer:secrets.observerPassword,df_fixture:secrets.fixturePassword,df_fault:secrets.faultPassword};
 await sql("CREATE DATABASE utb_dataflow_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;\n"+Object.entries(users).map(([u,p])=>"CREATE USER '"+u+"'@'%' IDENTIFIED BY '"+p+"' REQUIRE SSL;").join('\n')+"\nGRANT SELECT,INSERT,UPDATE,CREATE,ALTER,INDEX,REFERENCES ON utb_dataflow_demo.* TO 'df_migrator'@'%';");
 const input={approval:'owned-g3b2b-synthetic',port:13308,serverUuid,mode:'FRESH',...secrets};
 const migrated=await javaTool(dir,'migrate',input);evidence.migrations=migrated;persist();
 const tables=['source_connection','source_identity','ingestion_batch','source_record','processing_result','work_item','work_evidence','confirmed_weekly_snapshot','ingest_receipt','audit_log','report_sync'];
 let grants=tables.concat('flyway_schema_history').map(t=>"GRANT SELECT ON utb_dataflow_demo."+t+" TO 'df_observer'@'%';");
 for(const table of ['source_connection','source_identity'])grants.push("GRANT SELECT,INSERT ON utb_dataflow_demo."+table+" TO 'df_fixture'@'%';");
 grants.push("GRANT UPDATE(state,credential_ref,version,updated_at) ON utb_dataflow_demo.source_connection TO 'df_fixture'@'%';");
 for(const account of ['df_app','df_fault']){
  for(const t of ['source_connection','source_identity','ingestion_batch','source_record','processing_result','ingest_receipt'])grants.push("GRANT SELECT ON utb_dataflow_demo."+t+" TO '"+account+"'@'%';");
  for(const t of ['ingestion_batch','source_record','processing_result','ingest_receipt',...(account==='df_app'?['audit_log']:[])])grants.push("GRANT INSERT ON utb_dataflow_demo."+t+" TO '"+account+"'@'%';");
  for(const [t,cols]of [['source_record','source_version_id,occurrence_state,version,updated_at'],['ingestion_batch','terminal_count,accepted_count,duplicate_count,invalid_count,state,version,updated_at'],['source_connection','candidate_version,coverage_version,version,updated_at']])grants.push("GRANT UPDATE("+cols+") ON utb_dataflow_demo."+t+" TO '"+account+"'@'%';");
 }
 await sql(grants.join('\n'));
 const inspected=await javaTool(dir,'inspect',input);save(dir,'02-schema-and-observer.json',inspected);
 const count=Object.fromEntries(inspected.constraints.map(x=>[x.CONSTRAINT_TYPE??x.constraint_type,Number(x.n)]));
 assert.equal(count['FOREIGN KEY'],20);assert.equal(count.UNIQUE,35);assert.equal(count.CHECK,28);assert.equal(inspected.tables.length,12);
 assert.equal(inspected.history.length,3);assert(inspected.history.every(x=>x.success===true||x.success===1));
 evidence.stage02='PASS_FRESH_MYSQL_SCHEMA_ROLES_TLS';persist();
}
let monitorBusy=false;
async function observe(){if(stopping||monitorBusy||!id)return;monitorBusy=true;try{
 const memory=await readPhysical(home);evidence.host.push(memory);assert(memory.available>=.2*memory.total,'Host reserve20% crossed');evidence.helpers??=[];const helpers=await helperBudget();evidence.helpers.push(helpers);if(evidence.backendPid){const backend=helpers.processes.find(p=>p.pid===evidence.backendPid);if(backend){evidence.backendResources??=[];evidence.backendResources.push({at:new Date().toISOString(),...backend});assert(backend.workingSetBytes<=.75*GiB&&backend.peakWorkingSetBytes<=.75*GiB,'Backend whole-process budget exceeded');}}const state=await own();
 if(state.state==='running'){
  const cg=await docker(['exec',id,'sh','-ec','cat /sys/fs/cgroup/memory.current /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory.swap.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat']);
  const lines=cg.split(/\r?\n/);assert.equal(+lines[2],0,'MySQL swap');assert(!/^oom(?:_kill|_group_kill)?\s+[1-9]/m.test(cg),'MySQL OOM');evidence.resources.push({at:new Date().toISOString(),current:+lines[0],peak:+lines[1],swap:+lines[2],eventsAndCpu:lines.slice(3).join('\n')});
 }
 if(evidence.host.length%5===0){assert.deepEqual(canonicalInventory(await protectedInventory([id])),canonicalInventory(evidence.protectedBefore));assert.deepEqual(await listeners(),evidence.passive8080Before);const [vm,disk]=await Promise.all([exec('wsl.exe',['-d','docker-desktop','--exec','free','-b']),exec('powershell.exe',['-NoProfile','-Command','Get-PSDrive C,D | Select-Object Name,Free | ConvertTo-Json -Compress'])]);const drives=JSON.parse(disk.stdout);assert(drives.every(d=>d.Free>=10*GiB),'Disk below10GiB');evidence.hostEnvironment??=[];evidence.hostEnvironment.push({at:new Date().toISOString(),vm:vm.stdout,disks:drives});}
 persist();
 }catch(e){guard=sanitize(e.message);evidence.guard={at:new Date().toISOString(),reason:guard};persist();await stop();}finally{monitorBusy=false;}}
async function stop(){
 if(stopping)return;stopping=true;clearInterval(monitor);
 if(evidence.backendPid){assert(backendStop,'Missing owned backend cleanup callback');await backendStop();assert(!evidence.backendPid,'Backend still running');}
 for(const child of activeToolChildren){child.kill();await new Promise(ok=>{if(child.exitCode!==null)return ok();child.once('close',ok);setTimeout(ok,3000).unref();});}
 for(const s of sockets)s.destroy();if(relay?.listening)await new Promise(ok=>relay.close(ok));
 for(const c of children)if(!c.killed)c.kill();
 if(id){const before=await own();if(before.state==='running'){await docker(['stop','--time','35',id],{timeout:50000});}evidence.stop=await own();}
 evidence.protectedAfter=await protectedInventory(id?[id]:[]);evidence.protectedUnchanged=JSON.stringify(canonicalInventory(evidence.protectedBefore))===JSON.stringify(canonicalInventory(evidence.protectedAfter));evidence.passive8080After=await listeners();evidence.passive8080Unchanged=JSON.stringify(evidence.passive8080Before)===JSON.stringify(evidence.passive8080After);evidence.finished=new Date().toISOString();persist();
}
let fatalHandling=false;
async function fatal(error){if(fatalHandling)return;fatalHandling=true;evidence.failures.push({at:new Date().toISOString(),kind:'UNCAUGHT_CONTROLLER_FAILURE',error:sanitize(error?.stack??error).slice(0,3000)});persist();try{await stop();if(evidence.finished&&fs.existsSync(lock))fs.unlinkSync(lock);}catch(cleanup){evidence.cleanupError=sanitize(cleanup.message);persist();}process.exit(1);}
process.once('uncaughtException',error=>void fatal(error));
process.once('unhandledRejection',error=>void fatal(error));
try{
 assert(!predecessor||process.argv.includes('--retry-precreate')||resume,'Fresh-only or verified owned resume required');
 if(resume)await own();
 evidence.protectedBefore=await protectedInventory(id?[id]:[]);evidence.passive8080Before=await listeners();persist();
 assert.deepEqual(canonicalInventory(evidence.protectedBefore),canonicalInventory(load(dir,'preflight.json').protectedBefore),'Protected drift since preflight');
 const memory=await screen(dir,resume?'02-mysql-resume-02':'02-mysql',1.5*GiB);if(!memory.status.startsWith('PASS')){evidence.stage02=memory.status;persist();throw Error('Tier02 RAM screening blocked');}
 if(!resume){
 await assertFreshNetwork('10.254.240.64/28');
 const labels=['--label','com.docker.compose.project='+project,'--label','org.utbridora.dataflow.owner='+checkpoint.key];
 evidence.intended={network:project+'_private',subnet:'10.254.240.64/28',volume:project+'_db',container:project+'-mysql',image:mysqlIndex,cap:GiB,cpu:1};persist();
 networkId=await docker(['network','create','--internal','--subnet','10.254.240.64/28',...labels,project+'_private']);evidence.owned.networkId=networkId;persist();
 assert.equal(await docker(['volume','ls','--filter','name='+project+'_db','-q']),'','Fresh volume namespace already exists');
 volumeName=await docker(['volume','create',...labels,project+'_db']);evidence.owned.volume=volumeName;persist();
 const existing=JSON.parse(await docker(['volume','inspect','--format','{{json .Labels}}',volumeName]));assert.equal(existing['com.docker.compose.project'],project);
 id=await docker(['create','--pull','never','--name',project+'-mysql',...labels,'--label','org.utbridora.dataflow.role=g3b2b-mysql','--network',project+'_private','--memory','1g','--memory-swap','1g','--cpus','1','--restart','no','--interactive','--tmpfs','/run/df-secrets:rw,nosuid,nodev,noexec,size=2m,mode=0700','--mount','type=volume,source='+volumeName+',target=/var/lib/mysql','--entrypoint','bash','mysql@'+mysqlIndex,'-ec','umask 077; IFS= read -r rootpwd; printf "%s" "$rootpwd" > /run/df-secrets/root; printf "[client]\\nuser=root\\npassword=%s\\n" "$rootpwd" > /run/df-secrets/client.cnf; unset rootpwd; export MYSQL_ROOT_PASSWORD_FILE=/run/df-secrets/root; exec /usr/local/bin/docker-entrypoint.sh mysqld --innodb-buffer-pool-size=128M --max-connections=20 --require-secure-transport=ON']);
 evidence.owned.containerId=id;persist();assert.equal((await own()).state,'created');
 await protectFresh();
 }else{assert.equal((await own()).state,'exited');secrets=JSON.parse(await io('powershell.exe',['-NoProfile','-File',path.join(root,'dataflow/nifi/integration/secrets.ps1'),'-Mode','Unprotect','-File',path.join(dir,'synthetic-credentials.dpapi')],''));evidence.credentialResume='OWN_RUN_CURRENTUSER_DPAPI_ONLY';persist();}
 const immediate=await readPhysical(home);assert(immediate.available>=memory.immediateBeforeStart.requiredBytes,'RAM changed during creation');evidence.immediateBeforeStart=immediate;persist();
 const attached=spawn('docker.exe',[...dockerArgs,'start','-ai',id],{windowsHide:true,stdio:['pipe','ignore','ignore']});children.add(attached);attached.stdin.on('error',()=>{});attached.stdin.end(secrets.rootPassword+'\n');attached.once('close',()=>children.delete(attached));
 monitor=setInterval(()=>void observe(),5000);
 let readyUuid;for(let i=0;i<60;i++){try{const uuid=(await sql('SELECT @@server_uuid;')).trim();if(/^[0-9a-f-]{36}$/.test(uuid)){readyUuid=uuid;break;}}catch{}await sleep(2000);}assert(readyUuid,'Owned MySQL readiness timeout');if(resume)assert.equal(readyUuid,serverUuid);serverUuid=readyUuid;assert.notEqual(serverUuid,'e516395f-00dd-11f2-b295-d2ebd15afff0');
 const independentUuid=await docker(['exec',id,'sh','-ec','sed -n "s/^server-uuid=//p" /var/lib/mysql/auto.cnf']);assert.equal(serverUuid,independentUuid.trim());
 evidence.serverUuid=serverUuid;evidence.bootstrapIdentity=await sql("SELECT @@server_uuid,@@port,VERSION(),CURRENT_USER();");persist();
 await establishRelay();if(resume){evidence.resumeValidation=await javaTool(dir,'migrate',{approval:'owned-g3b2b-synthetic',port:13308,serverUuid,mode:'VALIDATED',...secrets});assert.equal(evidence.resumeValidation.migrations,0);assert.equal(evidence.resumeValidation.validateNoop,0);}else await provision();await observe();
 fs.mkdirSync(path.join(dir,'db-commands'),{recursive:true});fs.mkdirSync(path.join(dir,'db-results'),{recursive:true});save(dir,'db-ready.json',{id,serverUuid,project,port:13308,at:new Date().toISOString()});
 const seen=new Set(resume?fs.readdirSync(path.join(dir,'db-commands')).filter(f=>/^\d+\.json$/.test(f)&&+f.split('.')[0]<=1):[]);let last=Date.now();console.log('G3B2B_DB_READY '+id);
 const ctx={root,dir,project,id,serverUuid,secrets,javaTool:async(mode,more={})=>{await own();return javaTool(dir,mode,{approval:'owned-g3b2b-synthetic',port:13308,serverUuid,...secrets,...more});},own,sql,save:(n,v)=>save(dir,n,v),ensure:()=>{if(guard)throw Error(guard);},evidence,persist,registerBackend:(child,stopper)=>{assert(!backendStop);backendStop=stopper;evidence.backendPid=child.pid;persist();},backendStopped:()=>{delete evidence.backendPid;backendStop=undefined;persist();}};
 while(!guard&&!stopping){for(const name of fs.readdirSync(path.join(dir,'db-commands')).filter(x=>/^\d+\.json$/.test(x)).sort()){
  if(seen.has(name))continue;seen.add(name);last=Date.now();const action=load(path.join(dir,'db-commands'),name);if(action.module==='stop'){await stop();break;}
  assert(/^[a-z0-9-]+\.mjs$/.test(action.module));const item={name,module:action.module,start:new Date().toISOString()};
  try{const file=path.join(root,'dataflow/nifi/integration',action.module),mod=await import(pathToFileURL(file).href+'?v='+fs.statSync(file).mtimeMs);item.result=await mod.run(ctx,action);item.status='PASS';}catch(error){item.status='FAIL';item.error=sanitize(error.stack).slice(0,2000);}evidence.actions.push(item);save(dir,'db-results/'+name,item);persist();console.log(name+' '+item.status);
 }if(Date.now()-last>30*60000)throw Error('Bounded idle30min');await sleep(1000);}
}catch(e){evidence.failures.push({at:new Date().toISOString(),error:sanitize(e.stack).slice(0,3000)});process.exitCode=1;console.error(sanitize(e.message));}
finally{try{await stop();}catch(e){evidence.cleanupError=sanitize(e.message);persist();process.exitCode=1;}if(evidence.finished&&fs.existsSync(lock))fs.unlinkSync(lock);}
