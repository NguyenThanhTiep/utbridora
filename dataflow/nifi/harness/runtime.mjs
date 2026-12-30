import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import https from 'node:https';
import net from 'node:net';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID, X509Certificate, createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import {readPhysical,sampleDeltaMs} from './memory-sampling.mjs';

// One owned NiFi only. Commands are allowlisted modules in this directory.
const exec = promisify(execFile), home = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(home, '../../..');
const dir = path.resolve(process.argv[2] ?? '');
const pg02Mode=process.argv.includes('--pg02');
assert(dir.startsWith(path.join(root, 'dataflow/runtime/target/'+(pg02Mode?'g3b2a-':'g3b1-'))));
const key = path.basename(dir), project = 'utb-dataflow-' + key.toLowerCase();
const fixMode=process.argv.includes('--fix01');
if(pg02Mode){assert(!fixMode);assert(!process.argv.includes('--resume-retained'),'No encrypted-flow resume for G3B.2A');if(fs.existsSync(path.join(dir,'run-state.json'))){const p=JSON.parse(fs.readFileSync(path.join(dir,'run-state.json'),'utf8'));assert(process.argv.includes('--resume-created')&&p.created?.status==='created'&&!p.about&&!p.beforeStarts?.some(s=>s.passed)&&!fs.existsSync(path.join(dir,'flow-ids.json')),'G3B.2A resume-created only for a certified never-started bootstrap');}}
if(fixMode){assert(key.startsWith('g3b1-fix01-'));assert(!process.argv.includes('--resume-retained')&&!process.argv.includes('--resume-created'),'FIX01 requires a fresh namespace');}
const previous=fs.existsSync(path.join(dir,'run-state.json'))?JSON.parse(fs.readFileSync(path.join(dir,'run-state.json'),'utf8')):undefined;
const retainedResume=process.argv.includes('--resume-retained');
if(fs.existsSync(path.join(dir,'run-state.json'))){fs.copyFileSync(path.join(dir,'run-state.json'),path.join(dir,'prior-runtime-'+Date.now()+'.json'));}
const image = 'apache/nifi@sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672';
const dockerArgs = ['--config=' + path.join(root, 'dataflow/runtime/.g1b-docker-config'), '--host=npipe:////./pipe/dockerDesktopLinuxEngine'];
const env = { ...process.env, COMPOSE_DISABLE_ENV_FILE: '1' };
const GiB = 2 ** 30, MiB = 2 ** 20, port = 18444;
const secrets = { user: 'g3b1-' + randomUUID().slice(0, 8), password: randomUUID() + randomUUID(),
    serviceKey: randomUUID() + randomUUID(), trustPassword: randomUUID(), sensitiveKey: randomUUID() };
const evidence = { key, project, started: new Date().toISOString(), invocations: [], host: [], resources: [], actions: [] };
let helperOverheadBytes=512*MiB;
async function measureHelpers(){if(!pg02Mode)return;const row=JSON.parse((await command('powershell.exe',['-NoProfile','-File',path.join(home,'pg02-helper-memory.ps1'),'-OwnerPid',String(process.pid)])).stdout);helperOverheadBytes=Math.max(helperOverheadBytes,Math.ceil((row.workingSetBytes+256*MiB)/MiB)*MiB);evidence.helperObservations??=[];evidence.helperObservations.push({...row,driverRssBytes:process.memoryUsage().rss,budgetBytes:helperOverheadBytes,freshSamplerAndMiscAdditionalBytes:256*MiB});}
if(retainedResume){assert(previous&&previous.project===project&&previous.protectedUnchanged===true);Object.assign(evidence,previous);delete evidence.finished;delete evidence.error;evidence.resumeSessions??=[];evidence.resumeSessions.push({at:new Date().toISOString(),reason:'Physical RAM recovered after cleanup; finish approved F04-07 only; fresh sampler/runtime guards'});}
let id=process.argv.includes('--resume-created')||retainedResume?previous?.id:undefined, token, ca, agent, relay, blocked, finishing = false, running = false, monitorBusy = false;
if(id){assert.equal(previous.project,project);if(!retainedResume)assert(!fs.existsSync(path.join(dir,'flow-ids.json')),'Resume-created only before any flow or encrypted parameter exists');}
let sample, watcher, monitor, fixture, attached;
const sockets = new Set(), children = new Set();
const save = (name, value) => fs.writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2) + '\n');
const persist = () => save('run-state.json', evidence);
function redact(value) {
    let result = String(value);
    for (const secret of [...Object.values(secrets), token].filter(Boolean)) result = result.split(secret).join('[REDACTED]');
    return result;
}
function ensure() { if (blocked) throw new Error(blocked); }
async function command(file, args, options = {}) {
    try { return await exec(file, args, { env, windowsHide: true, timeout: 15000, maxBuffer: 16 * MiB, ...options }); }
    catch (error) { throw new Error(redact(file + ': ' + (error.stderr || error.message)).slice(0, 3500)); }
}
async function d(label, args, timeout = 15000) {
    const start = new Date().toISOString();
    try { const result = await command('docker.exe', [...dockerArgs, ...args], { timeout });
        evidence.invocations.push({ label, start, exit: 0 }); return result.stdout.trim();
    } catch (error) { evidence.invocations.push({ label, start, exit: 1 }); throw error; }
}
async function listeners() {
    const { stdout } = await command('netstat.exe', ['-ano', '-p', 'tcp']);
    return stdout.split(/\r?\n/).map(s => s.trim()).filter(s => /:8080\s+\S+\s+LISTENING/.test(s)).sort();
}
const format = '{"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"role":{{json (index .Config.Labels "org.utbridora.dataflow.role")}},"status":{{json .State.Status}},"exit":{{.State.ExitCode}},"oom":{{.State.OOMKilled}},"started":{{json .State.StartedAt}},"finished":{{json .State.FinishedAt}},"restart":{{.RestartCount}},"ports":{{json .HostConfig.PortBindings}},"networks":{{json .NetworkSettings.Networks}},"mounts":{{json .Mounts}}}';
async function protectedMetadata() {
    const ids = (await d('protected inventory IDs only', ['ps', '-aq', '--no-trunc'])).split(/\r?\n/).filter(s => s && s !== id);
    if (!ids.length) throw new Error('Protected inventory unexpectedly empty');
    const rows = (await d('protected selected metadata, no Env', ['inspect', '--format', format, ...ids])).split(/\r?\n/).map(JSON.parse);
    return canonical(rows);
}
function canonical(value){if(Array.isArray(value))return value.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value;}
async function state() {
    assert.match(id, /^[0-9a-f]{64}$/);
    const value = JSON.parse(await d('owned NiFi identity', ['inspect', '--format', format, id]));
    assert.equal(value.name, '/' + project + '-nifi'); assert.equal(value.project, project);
    assert.equal(value.role, pg02Mode?'g3b2a-pg02':fixMode?'g3b1-fix01-pg01':'g3b1-pg01'); assert.equal(value.image, image.split('@')[1]);
    return value;
}
async function vmAndDisk() {
    const [memory, disk, host, load] = await Promise.all([
        command('wsl.exe', ['-d', 'docker-desktop', '--exec', 'free', '-b']),
        command('wsl.exe', ['-d', 'docker-desktop', '--exec', 'df', '-B1', '/mnt/docker-desktop-disk']),
        command('powershell.exe', ['-NoProfile', '-Command', 'Get-PSDrive C,D | Select-Object Name,Free | ConvertTo-Json -Compress']),
        command('wsl.exe',['-d','docker-desktop','--exec','sh','-ec','cat /proc/loadavg; head -n 1 /proc/stat'])]);
    const mem = memory.stdout.match(/^Mem:\s+(\d+)\s+\d+\s+\d+\s+\d+\s+\d+\s+(\d+)/m);
    const row = disk.stdout.trim().split(/\r?\n/).at(-1).trim().split(/\s+/);
    assert(mem); assert(Number(row[3]) >= 10 * GiB, 'Docker data disk below 10 GiB');
    const disks = JSON.parse(host.stdout); assert(disks.every(v => v.Free >= 10 * GiB));
    return { at: new Date().toISOString(), vmTotal: +mem[1], vmAvailable: +mem[2], vmSwap: memory.stdout.match(/^Swap:.+$/m)?.[0],
        dockerDiskAvailable: +row[3], hostDisks: disks,vmLoadAndCpu:load.stdout.trim() };
}
function beginMemory() {
    watcher = spawn('powershell.exe', ['-NoProfile', '-File', path.join(home, 'windows-memory.ps1'), '-Count', '0', '-IntervalSeconds', '2'],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let buffer = '';
    watcher.stdout.on('data', chunk => {
        buffer += chunk.toString(); let i;
        while ((i = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1); if (!line) continue;
            try { sample = JSON.parse(line); evidence.host.push(sample);
                if (running && sample.available < sample.total * .20) void emergency('Windows physical reserve20%');
            } catch { void emergency('Invalid physical memory sample'); }
        }
    });
    watcher.stderr.on('data', b => { evidence.memoryWatcherError = redact(b.toString()); });
}
async function screen(label,deadline=performance.now()+180000) {
    const samples = []; let streak = 0;
    while (performance.now()+10000<=deadline) {
        ensure(); const fresh=await readPhysical(home);
        const required = Math.ceil(Math.max(5.5 * GiB, .20 * fresh.total + 2 * GiB + helperOverheadBytes));
        const previous=samples.at(-1),delta=previous?{utcMs:Date.parse(fresh.utc)-Date.parse(previous.utc),monotonicMs:sampleDeltaMs(previous,fresh)}:null;
        const intervalOk=!delta||(delta.utcMs>=10000&&delta.monotonicMs>=10000);
        const freshOk=Math.abs(Date.now()-Date.parse(fresh.utc))<5000&&(!previous||fresh.samplerPid!==previous.samplerPid);
        if(!intervalOk||!freshOk)streak=0;
        samples.push({ ...fresh, required,delta,freshOk,intervalOk }); streak = freshOk&&fresh.available >= required ? streak + 1 : 0;
        if (streak >= 3) { const row = { label, samples, passed: true }; evidence.screens ??= []; evidence.screens.push(row); persist(); return; }
        if(performance.now()+20000>=deadline)break;
        await sleep(10000);
    }
    evidence.screens ??= []; evidence.screens.push({ label, samples, passed: false }); persist();
    throw new Error('BLOCKED_INSUFFICIENT_RAM');
}
async function metrics() {
    if (!running || monitorBusy || finishing) return; monitorBusy = true;
    try {
        const s = await state(); if (s.status !== 'running' || s.oom || s.restart) throw new Error('Unexpected owned NiFi state');
        const text = await d('owned cgroup metrics', ['exec', id, 'sh', '-ec',
            'cat /sys/fs/cgroup/memory.current /sys/fs/cgroup/memory.peak /sys/fs/cgroup/memory.swap.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat']);
        const lines = text.split('\n'), kv = Object.fromEntries(lines.slice(3).map(s => s.split(/\s+/)));
        const row = { at: new Date().toISOString(), current: +lines[0], peak: +lines[1], swap: +lines[2], counters: kv,
            hostAvailable: sample?.available, cpu: os.cpus().map(c => c.times) };
        evidence.resources.push(row);
        if(token&&fs.existsSync(path.join(dir,'flow-ids.json'))){const flow=JSON.parse(fs.readFileSync(path.join(dir,'flow-ids.json'),'utf8'));if(flow.pg)row.queues=(await request('/flow/process-groups/'+flow.pg+'/status')).processGroupStatus?.aggregateSnapshot;}
        if (row.swap || +kv.oom || +kv.oom_kill) throw new Error('Container swap/OOM');
        if (evidence.resources.length % 6 === 1) {
            evidence.disks ??= []; evidence.disks.push(await vmAndDisk());
            await measureHelpers();
            assert(JSON.stringify(await protectedMetadata())===JSON.stringify(evidence.protectedBefore), 'Protected metadata changed');
            assert.deepEqual(await listeners(), evidence.listenerBefore, '8080 listener changed');
        }
        persist();
    } catch (error) { if (!finishing && running) await emergency(error.message); }
    finally { monitorBusy = false; }
}
async function emergency(reason) { if (blocked) return; blocked = reason; evidence.guard = { at: new Date().toISOString(), reason }; persist(); await stopOwned(); }
function spawnOwned(args, input) {
    const child = spawn('docker.exe', [...dockerArgs, ...args], { env, windowsHide: true, stdio: ['pipe','pipe','pipe'] });
    children.add(child); child.on('close', () => children.delete(child));
    child.stdin.on('error', () => {}); child.stdout.on('data', () => {});
    child.stderr.on('data', () => {}); child.on('error', () => {});
    if (input !== undefined) child.stdin.end(input);
    return child;
}
function closeRelay() { agent?.destroy(); for (const socket of sockets) socket.destroy(); if (relay?.listening) relay.close(); }
async function startRelay() {
    relay = net.createServer(socket => {
        if (blocked || sockets.size >= 3) { socket.destroy(); return; } sockets.add(socket);
        const bridge = spawn('docker.exe', [...dockerArgs, 'exec', '-i', id, 'python3', '-Bu', '/dataflow/harness/tls-relay.py'],
            { env, windowsHide: true, stdio: ['pipe','pipe','ignore'] }); children.add(bridge);
        bridge.once('close', () => children.delete(bridge)); bridge.on('error', () => socket.destroy());
        socket.on('error', () => {}); bridge.stdin.on('error', () => socket.destroy());
        socket.setTimeout(20000, () => socket.destroy());
        socket.once('close', () => { sockets.delete(socket); bridge.kill(); });
        bridge.stdout.once('end', () => socket.destroy()); socket.pipe(bridge.stdin); bridge.stdout.pipe(socket);
    });
    await new Promise((resolve,reject) => { relay.once('error', reject); relay.listen({ host:'127.0.0.1',port,exclusive:true },resolve); });
}
async function rawRequest(route, method='GET', body, headers={}) {
    ensure(); const data = body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    return new Promise((resolve,reject) => {
        const req = https.request({ hostname:'127.0.0.1', port, servername:'localhost', ca, rejectUnauthorized:true,
            minVersion:'TLSv1.2', agent, path: '/nifi-api' + route, method,
            headers: { ...(token ? { Authorization:'Bearer ' + token } : {}), ...(data ? {'Content-Type':'application/json','Content-Length':data.length} : {}), ...headers } },res=>{
            let bytes=0; const chunks=[];
            res.on('data',b=>{ bytes+=b.length; if(bytes>20*MiB) req.destroy(new Error('Response size bound')); else chunks.push(b); });
            res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,buffer:Buffer.concat(chunks)})); res.on('error',reject);
        }); req.setTimeout(15000,()=>req.destroy(new Error('Bounded HTTPS timeout'))); req.on('error',reject); req.end(data);
    });
}
async function request(route,method='GET',body) {
    const r=await rawRequest(route,method,body); if(r.status<200||r.status>=300) throw new Error(redact(method+' '+route+' status'+r.status+' '+r.buffer.toString()).slice(0,2400));
    const text=r.buffer.toString('utf8'); try{return JSON.parse(text);}catch{return text;}
}
async function startOwned(label) {
    await measureHelpers();
    const deadline=performance.now()+180000;let admitted=false;
    while(performance.now()+10000<deadline){
        await screen(label,deadline); const resources=await vmAndDisk(); assert(resources.vmAvailable >= 2*GiB+128*MiB);
        await state(); const immediate=await readPhysical(home),last=evidence.screens.at(-1).samples.at(-1);
        const required=Math.ceil(Math.max(5.5*GiB,.20*immediate.total+2*GiB+helperOverheadBytes));
        const freshOk=immediate.samplerPid!==last.samplerPid&&sampleDeltaMs(last,immediate)>0&&Math.abs(Date.now()-Date.parse(immediate.utc))<5000;
        const passed=freshOk&&immediate.available>=required&&performance.now()<deadline;
        evidence.beforeStarts??=[];evidence.beforeStarts.push({...immediate,resources,label,required,freshOk,passed});persist();
        if(passed){admitted=true;break;}
    }
    if(!admitted)throw new Error('BLOCKED_INSUFFICIENT_RAM');
    attached = spawnOwned(['start','-ai',id], [secrets.user,secrets.password,secrets.serviceKey,secrets.trustPassword,secrets.sensitiveKey].join('\n')+'\n');
    running=true; await sleep(3000); await startRelay();
    const readinessDeadline=Date.now()+210000; let ready=false;
    while(Date.now()<readinessDeadline){ensure(); try{
        ca=await d('read owned public certificate',['exec',id,'cat','/tmp/g3b1-public.pem']);
        const cert=new X509Certificate(ca); assert(cert.checkHost('localhost')); assert(cert.checkIP('127.0.0.1'));
        agent?.destroy(); agent=new https.Agent({keepAlive:true,maxSockets:1}); token=undefined;
        const r=await rawRequest('/access/token','POST',new URLSearchParams({username:secrets.user,password:secrets.password}).toString(),{'Content-Type':'application/x-www-form-urlencoded'});
        if([200,201].includes(r.status)){token=r.buffer.toString();evidence.tls={fingerprint:cert.fingerprint256,hostnameVerified:true,transport:'loopback owned docker-exec byte relay'};ready=true;break;}
    }catch(error){evidence.lastReadinessError=redact(error.message);} await sleep(4000);}
    if(!ready)throw new Error('NiFi HTTPS not ready within210sec: '+evidence.lastReadinessError);
    fixture=spawnOwned(['exec',id,'python3','-Bu','/dataflow/harness/'+(pg02Mode?'pg02-fixture-server.py':'fixture-server.py')]);
    await sleep(700);
    evidence.about=await request('/flow/about');
    evidence.runtimeVersions=await d('owned Java Python OpenSSL NAR',['exec',id,'sh','-ec','java -version 2>&1; python3 --version; openssl version; id; find /opt/nifi/nifi-current/lib -name "*.nar" | wc -l']);
    assert.equal(evidence.about.about.version,'2.13.0'); persist(); console.log('READY '+id);
}
async function stopOwned() {
    if(!id||!running)return;
    running=false;
    const s=await state();
    if(s.status==='running'){
        try { await d('stop exact owned synthetic server',['exec',id,'python3','-c',
            'import os,signal; p="/tmp/g3b1-fixture.pid"; pid=int(open(p).read()); assert b"/dataflow/harness/'+(pg02Mode?'pg02-fixture-server.py':'fixture-server.py')+'" in open(f"/proc/{pid}/cmdline","rb").read().split(bytes([0])); os.kill(pid,signal.SIGTERM)']); }catch{}
        closeRelay(); await d('stop exact owned NiFi',['stop','--time','35',id],50000);
    }
    running=false; closeRelay(); evidence.stop=await state(); persist();
}
async function restart(label) { await stopOwned(); await startOwned(label); }

try {
    if(fixMode||pg02Mode){const probe=JSON.parse(fs.readFileSync(path.join(dir,'sampler-preflight.json'),'utf8'));assert.equal(probe.status,'PASS_SAMPLER_ONLY_NO_START');const h=f=>createHash('sha256').update(fs.readFileSync(path.join(home,f))).digest('hex');assert.equal(probe.helperSha256,h('memory-sampling.mjs'));assert.equal(probe.windowsSamplerSha256,h('windows-memory.ps1'));evidence.task=pg02Mode?'G3B.2A':'G3B.1-FIX01';evidence.samplerProbe={at:probe.at,deltas:probe.deltas};evidence.helperBudget={bytes:512*MiB,nodeDriver:128*MiB,watcher:64*MiB,freshSampler:64*MiB,dockerCli:96*MiB,miscHost:160*MiB,stubAndRelay:'inside container2GiB',heapIncludedInContainer:true};}
    if(retainedResume){
        const baseline=JSON.parse(fs.readFileSync(path.join(dir,'source-baseline.json'),'utf8'));
        assert(baseline.files.every(f=>fs.existsSync(path.join(root,f.path))&&createHash('sha256').update(fs.readFileSync(path.join(root,f.path))).digest('hex')===f.sha256),'Inherited source drift before retained resume');
        const backup=path.join(dir,'synthetic-credentials.dpapi'),meta=JSON.parse(fs.readFileSync(path.join(dir,'credential-backup-metadata.json'),'utf8'));
        assert.equal(createHash('sha256').update(fs.readFileSync(backup)).digest('hex'),meta.sha256);
        const restored=JSON.parse((await command('powershell.exe',['-NoProfile','-File',path.join(home,'unprotect-secrets.ps1'),'-InputFile',backup])).stdout);
        assert.deepEqual(Object.keys(restored).sort(),Object.keys(secrets).sort());assert(Object.values(restored).every(v=>typeof v==='string'&&v.length>=12));Object.assign(secrets,restored);
        const importProof=JSON.parse(fs.readFileSync(path.join(dir,'import-verification.json'),'utf8'));assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'dataflow/nifi/core-flow.json'))).digest('hex'),importProof.coreSha256);
        assert.equal((await state()).status,'exited');
    }
    assert.equal((await command('git',['--no-optional-locks','rev-parse','--show-toplevel'],{cwd:root})).stdout.trim().replaceAll('\\','/'),root.replaceAll('\\','/'));
    assert.equal((await command('git',['--no-optional-locks','branch','--show-current'],{cwd:root})).stdout.trim(),'feature/utb-dataflow');
    const currentProtected=await protectedMetadata(),currentListener=await listeners();
    if(retainedResume){assert(JSON.stringify(currentProtected)===JSON.stringify(previous.protectedBefore),'Protected metadata drift before resume');assert.deepEqual(currentListener,previous.listenerBefore);}
    evidence.protectedBefore=currentProtected; evidence.listenerBefore=currentListener;
    assert.equal(evidence.protectedBefore.filter(c=>c.project==='utbridora-permissions-20261212').length,5);
    evidence.engine=await d('Linux Engine selected fields',['info','--format','{{.OSType}} {{.DockerRootDir}} {{.MemTotal}} {{.NCPU}}']); assert(evidence.engine.startsWith('linux '));
    evidence.image=JSON.parse(await d('cached NiFi image identity',['image','inspect',image,'--format','{"id":{{json .Id}},"digests":{{json .RepoDigests}},"os":{{json .Os}},"arch":{{json .Architecture}}}']));
    assert(evidence.image.digests.includes(image));assert.equal(evidence.image.arch,'amd64');assert.equal(evidence.image.os,'linux');
    evidence.diskBefore=await vmAndDisk();
    const inUse=(await command('netstat.exe',['-ano','-p','tcp'])).stdout; assert(!new RegExp(':'+port+'\\s+\\S+\\s+LISTENING').test(inUse));
    assert(!evidence.protectedBefore.some(c=>c.name.includes(project)));
    const namespaceNames=await d('namespace names pre-create',['network','ls','--format','{{.Name}}']);if(!id)assert(!namespaceNames.split(/\r?\n/).includes(project+'_private'));
    const volumeNames=await d('volume namespace pre-create',['volume','ls','--format','{{.Name}}']);if(!id)assert(!volumeNames.includes(project+'_'));
    const inbox=path.join(dir,'inbox'); const mounts=[];
    for(const name of ['journal','tasks'])fs.mkdirSync(path.join(inbox,name),{recursive:true});
    for(const name of ['state','flowfile_repository','content_repository','provenance_repository']){
        const source=path.join(dir,name);fs.mkdirSync(source,{recursive:true}); mounts.push(['bind',source,'/opt/nifi/nifi-current/'+name,false]);}
    fs.mkdirSync(path.join(dir,'fixture-data'),{recursive:true});
    mounts.push(['bind',inbox,'/dataflow/inbox',true],['bind',home,'/dataflow/harness',true],['bind',path.join(dir,'fixture-data'),'/dataflow/fixture-data',true]);
    for(const name of ['conf','database_repository','logs','python_extensions','nar_extensions'])mounts.push(['volume',project+'_'+name,'/opt/nifi/nifi-current/'+name,false]);
    const resumedPlan=id?JSON.parse(fs.readFileSync(path.join(dir,'resource-plan.json'),'utf8')):null;
    const plan={project,image,network:project+'_private',internal:true,memory:2*GiB,memorySwap:2*GiB,nanoCpus:2e9,heap:'1g',port,mounts,...(id?{subnet:resumedPlan.subnet}:{})};
    if(pg02Mode&&id){const actual=await state();assert.equal(actual.status,'created');assert.equal(actual.started,'0001-01-01T00:00:00Z');assert.deepEqual(canonical(actual.mounts),canonical(previous.created.mounts));assert.deepEqual(canonical(actual.networks),canonical(previous.created.networks));assert.equal(resumedPlan.project,project);const net=JSON.parse(await d('never-started owned network identity',['network','inspect','--format','{"internal":{{.Internal}},"subnet":{{json .IPAM.Config}},"project":{{json (index .Labels "com.docker.compose.project")}}}',plan.network]));assert(net.internal&&net.project===project&&net.subnet.some(x=>x.Subnet===plan.subnet));evidence.bootstrapResume={reason:'WorkingSet helper fixed before first start; no flow or sensitive initialization exists',priorRuntimePreserved:true,neverStarted:true};}
    save('resource-plan.json',plan);
    // No inherited inbox or repository mount is accepted.
    assert(mounts.filter(m=>m[0]==='bind').every(m=>path.resolve(m[1]).startsWith(dir)||path.resolve(m[1])===home));
    if(!id){
    const networkIds=(await d('IPAM inventory IDs',['network','ls','-q'])).split(/\r?\n/).filter(Boolean);
    const ipam=(await d('IPAM selected metadata',['network','inspect','--format','{"id":{{json .Id}},"name":{{json .Name}},"config":{{json .IPAM.Config}}}',...networkIds])).split(/\r?\n/).map(JSON.parse);
    const subnet=process.argv.find(x=>x.startsWith('--subnet='))?.slice(9)??'10.254.240.0/28';assert(/^10\.254\.\d{1,3}\.\d{1,3}\/28$/.test(subnet));
    const ipv4=s=>s.split('.').reduce((a,n)=>(a*256+ +n),0)>>>0;
    const range=s=>{const[a,b]=s.split('/');const size=2**(32-Number(b));return[Math.floor(ipv4(a)/size)*size,Math.floor(ipv4(a)/size)*size+size-1];};
    const candidate=range(subnet),overlap=s=>{const r=range(s);return candidate[0]<=r[1]&&r[0]<=candidate[1];};
    assert(!ipam.some(n=>(n.config??[]).some(c=>c.Subnet&&!c.Subnet.includes(':')&&overlap(c.Subnet))));
    const hostRoutes=JSON.parse((await command('powershell.exe',['-NoProfile','-Command','Get-NetRoute -AddressFamily IPv4 | Select-Object DestinationPrefix,NextHop,InterfaceAlias | ConvertTo-Json -Compress'])).stdout);
    assert(!hostRoutes.some(r=>r.DestinationPrefix!=='0.0.0.0/0'&&overlap(r.DestinationPrefix)));
    const vmRoutes=(await command('wsl.exe',['-d','docker-desktop','--exec','cat','/proc/net/route'])).stdout;
    const littleHex=s=>s.match(/../g).reverse().map(x=>parseInt(x,16)).join('.');
    assert(!vmRoutes.split(/\r?\n/).slice(1).filter(Boolean).some(row=>{const c=row.trim().split(/\s+/);if(c[1]==='00000000')return false;const mask=parseInt(c[7],16).toString(2).replaceAll('0','').length;return overlap(littleHex(c[1])+'/'+mask);}));
    save('ipam-and-routes.json',{subnet,ipam,hostRoutes,vmRoutes,reason:'Automatic predefined pools exhausted; explicit unused private subnet; no daemon/network changes'});
    plan.subnet=subnet;save('resource-plan.json',plan);
    await d('create owned internal network',['network','create','--internal','--subnet',subnet,'--label','com.docker.compose.project='+project,plan.network]);
    for(const [kind,source] of mounts.filter(m=>m[0]==='volume')) await d('create owned named volume',['volume','create','--label','com.docker.compose.project='+project,source]);
    const args=['create','-i','--pull=never','--name',project+'-nifi','--label','com.docker.compose.project='+project,'--label','org.utbridora.dataflow.role='+(pg02Mode?'g3b2a-pg02':fixMode?'g3b1-fix01-pg01':'g3b1-pg01'),
        '--network',plan.network,'--memory','2g','--memory-swap','2g','--cpus','2','--restart','no','--publish','127.0.0.1:'+port+':8443',
        '--tmpfs','/run/df-secrets:rw,nosuid,nodev,noexec,size=2m,uid=1000,gid=1000,mode=0700',
        '--env','NIFI_WEB_HTTPS_HOST=0.0.0.0','--env','NIFI_WEB_HTTPS_PORT=8443','--env','NIFI_WEB_PROXY_HOST=127.0.0.1:'+port,
        '--env','NIFI_JVM_HEAP_INIT=1g','--env','NIFI_JVM_HEAP_MAX=1g','--entrypoint','/bin/sh'];
    for(const[kind,source,target,ro]of mounts)args.push('--mount','type='+kind+',source='+source+',target='+target+(ro?',readonly':''));
    args.push(image,'/dataflow/harness/start.sh'); id=await d('create only owned NiFi cached image',args); assert.match(id,/^[0-9a-f]{64}$/);
    }
    evidence.id=id;
    const bounds=JSON.parse(await d('validate caps and isolation',['inspect','--format','{"memory":{{.HostConfig.Memory}},"swap":{{.HostConfig.MemorySwap}},"cpu":{{.HostConfig.NanoCpus}},"privileged":{{.HostConfig.Privileged}},"restart":{{json .HostConfig.RestartPolicy.Name}}}',id]));
    assert.deepEqual(bounds,{memory:2*GiB,swap:2*GiB,cpu:2e9,privileged:false,restart:'no'});
    evidence.created=await state(); beginMemory();await sleep(2500); monitor=setInterval(()=>void metrics(),5000);
    await startOwned(retainedResume?'F04-07 retained resume / corrected fresh sampler':'initial start');
    save('ready.json',{id,project,port,at:new Date().toISOString()});
    fs.mkdirSync(path.join(dir,'commands'),{recursive:true});fs.mkdirSync(path.join(dir,'results'),{recursive:true});
    const ctx={root,dir,home,id,project,port,request,rawRequest,d,save,evidence,persist,ensure,restart,secrets,fixMode,pg02Mode,
        hash:b=>createHash('sha256').update(b).digest('hex'),sleep};
    const after=retainedResume?process.argv.find(x=>/^--after=\d{3}$/.test(x))?.slice(8):undefined;if(retainedResume)assert(after,'Retained resume requires explicit command checkpoint');
    const seen=new Set(retainedResume?fs.readdirSync(path.join(dir,'commands')).filter(f=>/^\d+\.json$/.test(f)&&+f.split('.')[0]<=+after):[]);let lastAction=Date.now();
    while(!blocked){
        for(const file of fs.readdirSync(path.join(dir,'commands')).filter(f=>/^\d+\.json$/.test(f)).sort()){
            if(seen.has(file))continue;seen.add(file);lastAction=Date.now();const action=JSON.parse(fs.readFileSync(path.join(dir,'commands',file),'utf8'));
            if(action.module==='stop'){finishing=true;break;}
            assert(/^[a-z0-9-]+\.mjs$/.test(action.module));assert(!['runtime.mjs'].includes(action.module));if(pg02Mode)assert(action.module.startsWith('pg02-'),'Only G3B.2A modules in this namespace');
            const modulePath=path.join(home,action.module); const item={file,module:action.module,start:new Date().toISOString()};
            try{const mod=await import(pathToFileURL(modulePath).href+'?v='+fs.statSync(modulePath).mtimeMs);item.result=await mod.run(ctx,action);item.status='PASS';}
            catch(error){item.status='FAIL';item.error=redact(error.stack).slice(0,4500);}
            item.end=new Date().toISOString();evidence.actions.push(item);save('results/'+file,item);persist();console.log(file+' '+item.status);
        }
        if(finishing)break;
        if(Date.now()-lastAction>30*60*1000)throw new Error('Bounded idle30min reached');
        await sleep(1000);
    }
} catch(error){evidence.error=redact(error.stack);console.error(redact(error.message));process.exitCode=1;}
finally{
    finishing=true;clearInterval(monitor);await stopOwned().catch(e=>{evidence.cleanupError=redact(e.message);process.exitCode=1;});
    if(watcher&&!watcher.killed)watcher.kill();for(const child of children)if(!child.killed)child.kill();closeRelay();
    evidence.protectedAfter=await protectedMetadata().catch(e=>({error:e.message})); evidence.listenerAfter=await listeners().catch(()=>null);
    evidence.protectedUnchanged=JSON.stringify(evidence.protectedBefore)===JSON.stringify(evidence.protectedAfter);
    evidence.listenerUnchanged=JSON.stringify(evidence.listenerBefore)===JSON.stringify(evidence.listenerAfter);
    evidence.finished=new Date().toISOString();persist();console.log('STOPPED '+(id??'not-created'));
}
