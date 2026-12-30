import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {fs,path,root,assert,dockerArgs,hash} from './common.mjs';
import {AuditedOps} from './fix02a-cycle2-ops.mjs';
import {TARGET,dockerAllowed} from './fix02a-cycle2-core.mjs';
const here=path.join(root,'dataflow/nifi/integration');
export class RetryOps extends AuditedOps{
 constructor(dir,supportDll){super(dir);this.supportDll=null;this.startCalled=0;this.startPermit=false;}
 launch(role,bin,args,{input,hold=false,timeoutMs=30000}={}){
  const name=String(++this.counter).padStart(4,'0')+'-'+role.replace(/[^a-zA-Z0-9-]/g,'-'),base=path.join(this.dir,'helpers',name),spec={role,ownerPid:process.pid,nonce:randomUUID(),requestedAt:new Date().toISOString(),bin,args,cwd:root,timeoutMs,audit:base+'-audit.json',supportDll:this.supportDll};
  fs.writeFileSync(base+'-command.json',JSON.stringify(spec,null,2),{flag:'wx'});
  const child=spawn('powershell.exe',['-NoProfile','-File',path.join(here,'fix02a-retry01-worker.ps1'),'-Envelope',base+'-command.json'],{cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const job={name,role,child,spec,stderr:[],stdout:[],requests:[],closed:false};this.jobs.push(job);
  const record=mechanism=>{const e={at:new Date().toISOString(),mechanism,workerPid:child.pid};job.requests.push(e);fs.appendFileSync(base+'-requests.ndjson',JSON.stringify(e)+'\n');};
  record('SPAWN_NO_SECRET_ARGUMENTS_BUILTIN_RUNSPACE_NO_COMPILER');child.stdin.on('error',()=>{});
  child.stderr.on('data',b=>{if(job.stderr.reduce((n,x)=>n+x.length,0)<1048576)job.stderr.push(b);});
  job.done=new Promise(resolve=>{child.once('error',e=>{job.error=e.code??e.name;});child.once('close',(code,signal)=>{Object.assign(job,{closed:true,code,signal,closedUtc:new Date().toISOString()});fs.writeFileSync(base+'-wrapper-close.json',JSON.stringify({workerPid:child.pid,code,signal,at:job.closedUtc,error:job.error??null},null,2));resolve(job);});});
  job.end=(why='STDIN_EOF')=>{record(why);if(!child.stdin.writableEnded)child.stdin.end();};
  if(input!==undefined){record('PRIVATE_STREAM_INPUT_NO_PAYLOAD_LOG');child.stdin.end(input);}else if(!hold)job.end();return job;
 }
 async docker(args,options={}){dockerAllowed(args,{started:this.started});if(args[0]==='start'){assert(this.startPermit&&this.startCalled===0,'RETRY01_START_RIGHT_UNAVAILABLE');assert.deepEqual(args,['start',TARGET]);this.startCalled++;this.startPermit=false;fs.writeFileSync(path.join(this.dir,'start-dispatch.json'),JSON.stringify({at:new Date().toISOString(),id:TARGET,count:this.startCalled}),{flag:'wx'});}return super.docker(args,options);}
 async processRows(ids){assert(ids.length&&ids.every(n=>Number.isInteger(n)&&n>0));const script='$ErrorActionPreference="Stop";$dfRows=@(foreach($dfId in @('+[...new Set(ids)].join(',')+')){try{$dfP=Get-Process -Id $dfId -ErrorAction Stop;[pscustomobject]@{pid=$dfId;exists=$true;name=$dfP.ProcessName;createdUtc=$dfP.StartTime.ToUniversalTime().ToString("o")}}catch [Microsoft.PowerShell.Commands.ProcessCommandException]{[pscustomobject]@{pid=$dfId;exists=$false}}});ConvertTo-Json -InputObject $dfRows -Compress';return JSON.parse((await this.run('exact-process-identity','powershell.exe',['-NoProfile','-Command',script])).toString());}
}
