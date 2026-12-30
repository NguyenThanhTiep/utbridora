import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {fs,path,root,assert,dockerArgs,sleep,canonicalInventory} from './common.mjs';
import {dockerAllowed,TARGET} from './fix02a-cycle2-core.mjs';
const tools=path.join(root,'dataflow/nifi/integration');
export class AuditedOps{
 constructor(dir){this.dir=dir;this.jobs=[];this.started=false;this.counter=0;fs.mkdirSync(path.join(dir,'helpers'),{recursive:true});}
 launch(role,bin,args,{input,hold=false,timeoutMs=30000}={}){
  const name=String(++this.counter).padStart(4,'0')+'-'+role.replace(/[^a-zA-Z0-9-]/g,'-'),base=path.join(this.dir,'helpers',name),spec={role,nonce:randomUUID(),requestedAt:new Date().toISOString(),bin,args,cwd:root,timeoutMs,audit:base+'-audit.json'};
  fs.writeFileSync(base+'-command.json',JSON.stringify(spec,null,2));
  const child=spawn('powershell.exe',['-NoProfile','-File',path.join(tools,'fix02a-cycle2-worker.ps1'),'-Envelope',base+'-command.json'],{cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const job={name,role,child,spec,stderr:[],stdout:[],requests:[],closed:false};this.jobs.push(job);
  const record=(mechanism)=>{const e={at:new Date().toISOString(),mechanism,workerPid:child.pid};job.requests.push(e);fs.appendFileSync(base+'-requests.ndjson',JSON.stringify(e)+'\n');};
  record('SPAWN_AUDITED_POWERSHELL_WORKER_NO_SECRET_ARGUMENTS');child.stdin.on('error',()=>{});
  child.stderr.on('data',b=>{if(job.stderr.reduce((n,x)=>n+x.length,0)<1024*1024)job.stderr.push(b);});
  job.done=new Promise(resolve=>{child.once('error',e=>{job.error=e.message;});child.once('close',(code,signal)=>{job.closed=true;job.code=code;job.signal=signal;job.closedUtc=new Date().toISOString();fs.writeFileSync(base+'-wrapper-close.json',JSON.stringify({workerPid:child.pid,code,signal,at:job.closedUtc,error:job.error??null},null,2));resolve(job);});});
  job.end=(why='STDIN_EOF')=>{record(why);if(!child.stdin.writableEnded)child.stdin.end();};
  if(input!==undefined){record('SECRET_OR_BINARY_INPUT_STREAM_NO_PAYLOAD_RECORDED');child.stdin.end(input);}else if(!hold)job.end();
  return job;
 }
 async wait(job,ms=job.spec.timeoutMs+10000){let timer;try{return await Promise.race([job.done,new Promise((_,no)=>{timer=setTimeout(()=>{job.end('CONTROLLER_DEADLINE_EOF_NO_KILL');no(Error('HELPER_UNRESOLVED_'+job.name));},ms);})]);}finally{clearTimeout(timer);}}
 async run(role,bin,args,options={}){const job=this.launch(role,bin,args,options);job.child.stdout.on('data',b=>job.stdout.push(b));await this.wait(job);assert.equal(job.code,0,'AUDITED_HELPER_EXIT_'+job.name+'_'+job.code);const a=JSON.parse(fs.readFileSync(job.spec.audit));assert.equal(a.observedExitCode,0);assert(!a.error&&!a.timeout,'AUDITED_HELPER_LIFECYCLE_INCOMPLETE');return Buffer.concat(job.stdout);}
 async docker(args,options={}){dockerAllowed(args,{started:this.started});return (await this.run('docker-'+args[0],'docker.exe',[...dockerArgs,...args],options)).toString().trim();}
 dockerStream(role,args,options={}){dockerAllowed(args,{started:this.started});return this.launch(role,'docker.exe',[...dockerArgs,...args],options);}
 async passive(){return (await this.run('passive-listeners','netstat.exe',['-ano','-p','tcp'])).toString().split(/\r?\n/).map(s=>s.trim()).filter(s=>/:8080\s+\S+\s+LISTENING/.test(s)).sort();}
 async portFree(){const t=(await this.run('loopback-port-check','netstat.exe',['-ano','-p','tcp'])).toString();assert(!/:18443\s+\S+\s+LISTENING/.test(t),'LOOPBACK_18443_OCCUPIED');}
 async inventory(){
  const ids=(await this.docker(['ps','-aq','--no-trunc'])).split(/\r?\n/).filter(Boolean);
  const format='{"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"state":{{json .State.Status}},"started":{{json .State.StartedAt}},"finished":{{json .State.FinishedAt}},"restart":{{.RestartCount}},"oom":{{.State.OOMKilled}},"ports":{{json .HostConfig.PortBindings}},"networks":{{json .NetworkSettings.Networks}},"mounts":{{json .Mounts}}}';
  const containers=ids.length?canonicalInventory((await this.docker(['inspect','--format',format,...ids])).split(/\r?\n/).map(JSON.parse)):[];
  const netIds=(await this.docker(['network','ls','-q','--no-trunc'])).split(/\r?\n/).filter(Boolean);
  const networks=netIds.length?(await this.docker(['network','inspect','--format','{"id":{{json .Id}},"name":{{json .Name}},"internal":{{.Internal}},"created":{{json .Created}},"project":{{json (index .Labels "com.docker.compose.project")}},"session":{{json (index .Labels "org.utbridora.dataflow.session")}},"ipam":{{json .IPAM.Config}},"endpoints":{{json .Containers}}}',...netIds])).split(/\r?\n/).map(JSON.parse).sort((a,b)=>a.id.localeCompare(b.id)):[];
  const names=(await this.docker(['volume','ls','-q'])).split(/\r?\n/).filter(Boolean);
  const volumes=names.length?(await this.docker(['volume','inspect','--format','{"name":{{json .Name}},"driver":{{json .Driver}},"created":{{json .CreatedAt}},"project":{{json (index .Labels "com.docker.compose.project")}},"session":{{json (index .Labels "org.utbridora.dataflow.session")}}}',...names])).split(/\r?\n/).map(JSON.parse).sort((a,b)=>a.name.localeCompare(b.name)):[];
  return {containers,networks,volumes,passive8080:await this.passive()};
 }
 async own(){return JSON.parse(await this.docker(['inspect','--format','{"id":{{json .Id}},"name":{{json .Name}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"session":{{json (index .Config.Labels "org.utbridora.dataflow.session")}},"owner":{{json (index .Config.Labels "org.utbridora.dataflow.owner")}},"role":{{json (index .Config.Labels "org.utbridora.dataflow.role")}},"image":{{json .Image}},"state":{{json .State.Status}},"pid":{{.State.Pid}},"started":{{json .State.StartedAt}},"finished":{{json .State.FinishedAt}},"exit":{{.State.ExitCode}},"oom":{{.State.OOMKilled}},"restart":{{.RestartCount}},"memory":{{.HostConfig.Memory}},"swap":{{.HostConfig.MemorySwap}},"cpu":{{.HostConfig.NanoCpus}},"privileged":{{.HostConfig.Privileged}},"restartPolicy":{{json .HostConfig.RestartPolicy.Name}},"networkMode":{{json .HostConfig.NetworkMode}},"ports":{{json .HostConfig.PortBindings}},"mounts":{{json .Mounts}},"networks":{{json .NetworkSettings.Networks}}}',TARGET]));}
 async environment({prestart=false}={}){
  const info=JSON.parse(await this.docker(['info','--format','{"os":{{json .OSType}},"arch":{{json .Architecture}},"memory":{{json .MemTotal}},"cpus":{{json .NCPU}}}']));assert.equal(info.os,'linux');assert(['amd64','x86_64'].includes(info.arch));assert(info.cpus>=2);
  const wsl=(await this.run('wsl-running-metadata','wsl.exe',['--list','--verbose'])).toString().replaceAll('\0','');assert(/docker-desktop\s+Running/.test(wsl),'DO_NOT_START_STOPPED_WSL');
  const vm=(await this.run('vm-read-only','wsl.exe',['-d','docker-desktop','--exec','sh','-ec','cat /proc/meminfo; cat /proc/loadavg; df -B1 /mnt/docker-desktop-disk'])).toString();const available=+(vm.match(/^MemAvailable:\s+(\d+)/m)?.[1]??0)*1024, disk=+(vm.split(/\r?\n/).find(x=>/\s\/mnt\/docker-desktop-disk\s*$/.test(x))?.trim().split(/\s+/)[3]??0);
  assert(available>=(prestart?2*1073741824+256*1048576:256*1048576),'VM_AVAILABLE_GUARD');assert(disk>=10*1073741824,'DOCKER_DISK_GUARD');return {at:new Date().toISOString(),info,wsl,vm,vmAvailable:available,dockerDiskFree:disk};
 }
 async closeAll(){for(const job of this.jobs.filter(j=>!j.closed)){job.end('CLEANUP_STDIN_EOF_NO_KILL');try{await this.wait(job,12000);}catch{}}return this.audit();}
 audit(){return this.jobs.map(job=>({name:job.name,role:job.role,workerPid:job.child.pid,closed:job.closed,code:job.code,signal:job.signal,audit:fs.existsSync(job.spec.audit)?JSON.parse(fs.readFileSync(job.spec.audit)):null,requests:job.requests}));}
}
