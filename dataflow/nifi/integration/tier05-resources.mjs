import {assert,GiB,MiB,home,readPhysical,helperBudget,docker,exec,sleep} from './common.mjs';
import {sampleDeltaMs} from '../harness/memory-sampling.mjs';
export function remainingBudget({total,helperWorkingSet,backend,containers}){
 const helper=Math.max(.75*GiB,Math.ceil((helperWorkingSet+256*MiB)/MiB)*MiB);
 const backendGrowth=Math.max(0,.75*GiB-(backend?.workingSetBytes??0));
 const containerGrowth=containers.reduce((n,c)=>n+Math.max(0,c.cap-(c.running?c.current:0)),0);
 return {requiredBytes:Math.ceil(.2*total+helper+backendGrowth+containerGrowth),reserveBytes:Math.ceil(.2*total),helperBytes:helper,backendGrowth,containerGrowth};
}
export function createResourceGuard({containers,backendPid=()=>null,save,stopOnFailure,read,wait=sleep,now=()=>performance.now()}){
 let violation,monitor,busy=false;const history=[],stopping=new Set();
 async function readNow(){
  const helpers=await helperBudget(),pid=backendPid(),backend=helpers.processes.find(p=>p.pid===pid);
  const usage=[];
  for(const c of containers){const state=JSON.parse(await docker(['inspect','--format','{"state":{{json .State.Status}},"oom":{{.State.OOMKilled}},"restarts":{{.RestartCount}}}',c.id]));assert(!state.oom&&state.restarts===0);
   let row={...c,running:state.state==='running',current:0};
   if(row.running){try{const lines=(await docker(['exec',c.id,'sh','-ec','cat /sys/fs/cgroup/memory.current /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory.swap.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat'])).split(/\r?\n/);assert.equal(+lines[2],0,'Container swap');assert(!/^oom(?:_kill|_group_kill)?\s+[1-9]/m.test(lines.slice(3).join('\n')),'Container OOM');row={...row,current:+lines[0],peak:+lines[1],swap:+lines[2],eventsAndCpu:lines.slice(3).join('\n')};}catch(error){if(!stopping.has(c.id))throw error;const final=JSON.parse(await docker(['inspect','--format','{"state":{{json .State.Status}},"exit":{{.State.ExitCode}},"oom":{{.State.OOMKilled}}}',c.id]));assert(final.state==='exited'&&final.exit===0&&!final.oom,'Unexpected stop transition');row={...row,running:false,controlledStopTransition:true};}}usage.push(row);
  }
  const vm=(await exec('wsl.exe',['-d','docker-desktop','--exec','free','-b'])).stdout,vmAvailable=+(vm.match(/^Mem:\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+(\d+)/m)?.[1]??0);
  const disks=JSON.parse((await exec('powershell.exe',['-NoProfile','-Command','Get-PSDrive C,D | Select-Object Name,Free | ConvertTo-Json -Compress'])).stdout);
  const df=(await exec('wsl.exe',['-d','docker-desktop','--exec','df','-B1','/mnt/docker-desktop-disk'])).stdout;const dockerDiskAvailable=+df.trim().split(/\r?\n/).at(-1).trim().split(/\s+/)[3];
  const physical=await readPhysical(home);return {...physical,backend,helperWorkingSet:Math.max(0,helpers.workingSetBytes-(backend?.workingSetBytes??0)),containers:usage,vmAvailable,disks,dockerDiskAvailable};
 }
 read??=readNow;assert.equal(typeof stopOnFailure,'function');
 function validate(row){assert(row.available>=.2*row.total,'WINDOWS_RESERVE20');assert(row.disks.every(d=>d.Free>=10*GiB)&&row.dockerDiskAvailable>=10*GiB,'DISK_RESERVE');if(row.backend){assert(row.backend.workingSetBytes<=.75*GiB&&row.backend.peakWorkingSetBytes<=.75*GiB,'BACKEND_PROCESS_BUDGET');}}
 async function sample(){if(violation)throw violation;const row=await read();validate(row);const calculated=remainingBudget({total:row.total,...row});row.budget=calculated;history.push(row);await save('resource-history.json',history);return row;}
 async function admit(label){
  let streak=0,previous;const start=now(),samples=[];
  while(now()-start<=180000){const r=await sample(),interval=!previous||sampleDeltaMs(previous,r)>=10000&&Date.parse(r.utc)-Date.parse(previous.utc)>=10000;
   const vmNeed=r.budget.containerGrowth+256*MiB;streak=r.available>=r.budget.requiredBytes&&r.vmAvailable>=vmNeed&&interval?streak+1:0;samples.push(r);previous=r;
   if(streak===3){const immediate=await sample();assert(immediate.available>=immediate.budget.requiredBytes&&immediate.vmAvailable>=immediate.budget.containerGrowth+256*MiB,'RAM_CHANGED_BEFORE_START');await save('screen-'+label+'-'+Date.now()+'.json',{status:'PASS_FRESH_FOUR_SAMPLES',samples,immediate});return immediate;}
   if(now()-start+10000>180000)break;await wait(10000);
  }
  await save('screen-'+label+'-'+Date.now()+'.json',{status:'BLOCKED_INSUFFICIENT_RAM',samples});throw Error('BLOCKED_INSUFFICIENT_RAM');
 }
 function start(){assert(!monitor);monitor=setInterval(()=>{if(busy)return;busy=true;void sample().catch(async e=>{violation=e;clearInterval(monitor);await stopOnFailure(e);}).finally(()=>{busy=false;});},5000);}
 return {admit,sample,start,markStopping(id){stopping.add(id);},markStarting(id){stopping.delete(id);},ensure(){if(violation)throw violation;},async stop(){clearInterval(monitor);while(busy)await wait(20);if(violation)throw violation;},history};
}
