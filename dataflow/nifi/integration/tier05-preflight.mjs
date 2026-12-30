import {fs,path,root,hash,load,docker,protectedInventory,canonicalInventory,listeners,assert,exec} from './common.mjs';
import {KEY,UUID,budget,requireResume,STATES} from './tier05-policy.mjs';
export const retained=path.join(root,'dataflow/runtime/target',KEY);
export function configuration(){
 const checkpoint=load(retained,'checkpoint.json'),db=load(retained,'db-state.json'),nifi=load(retained,'nifi-state.json');
 assert.equal(checkpoint.key,KEY);assert.equal(db.serverUuid,UUID);assert.equal(checkpoint.status,'PARTIAL');
 assert(db.finished&&nifi.finished&&db.stop.exit===0&&nifi.stop.exit===0);
 for(const[f,pin]of Object.entries({'core-flow.json':'b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9','pg02-flow.json':'95530b536aa5bb048f6feb9406ed90b819aed9e4b3cdfae0b4085d78072c5855','combined-flow.json':'4e32a19c5e6caa58be5ac18b1c291a2f78696a5fd682369748df3df8628b633f'}))assert.equal(hash(fs.readFileSync(path.join(root,'dataflow/nifi',f))),pin);
 const graph=load(path.join(root,'dataflow/nifi'),'combined-flow.json').flowContents;
 assert.equal(graph.processGroups.length,2);assert.equal(graph.connections.length,12);
 assert.equal(graph.processGroups.reduce((n,g)=>n+g.processors.length,0),18);
 return {checkpoint,db,nifi,graph};
}
export async function metadataPreflight(){
 const config=configuration();const {checkpoint,db,nifi}=config;
 const git=(await exec('git.exe',['branch','--show-current'],{cwd:root})).stdout.trim();assert.equal(git,'feature/utb-dataflow');assert.equal(path.resolve((await exec('git.exe',['rev-parse','--show-toplevel'],{cwd:root})).stdout.trim()),root);assert.equal((await exec('git.exe',['rev-parse','HEAD'],{cwd:root})).stdout.trim(),'e5b2cc25ab62a050882fee15291412c9a5ab6f0f');
 const fmt='{"id":{{json .Id}},"role":{{json (index .Config.Labels "org.utbridora.dataflow.role")}},"project":{{json (index .Config.Labels "com.docker.compose.project")}},"owner":{{json (index .Config.Labels "org.utbridora.dataflow.owner")}},"image":{{json .Image}},"state":{{json .State.Status}},"exit":{{.State.ExitCode}},"restart":{{.RestartCount}},"oom":{{.State.OOMKilled}},"memory":{{.HostConfig.Memory}},"swap":{{.HostConfig.MemorySwap}},"cpu":{{.HostConfig.NanoCpus}},"ports":{{json .HostConfig.PortBindings}},"mounts":{{json .Mounts}},"networks":{{json .NetworkSettings.Networks}}}';
 const ids=[db.owned.containerId,nifi.owned.id],rows=(await docker(['inspect','--format',fmt,...ids])).split(/\r?\n/).map(JSON.parse);
 const network=JSON.parse(await docker(['network','inspect','--format','{"id":{{json .Id}},"name":{{json .Name}},"internal":{{.Internal}},"labels":{{json .Labels}}}',db.owned.networkId]));
 const mode=requireResume({...config,actualDb:rows[0],actualNifi:rows[1],network});
 const before=load(retained,'preflight.json'),current=await protectedInventory(ids),passive=await listeners();
 assert.deepEqual(canonicalInventory(current),canonicalInventory(before.protectedBefore));assert.deepEqual(passive,before.passive8080Before);
 return {at:new Date().toISOString(),status:'PASS_METADATA_ONLY_NOT_RESTART_PROOF',mode,owned:rows,network,protectedCount:current.length,protectedUnchanged:true,passive8080Unchanged:true,secretRead:false};
}
export function dryRun(){
 configuration();return {status:'PASS_OFFLINE_PLAN_ONLY',runtime:'NOT_RUN',steps:STATES,cleanup:['stopAdmission','stopNifi','stopBackend','stopRelays','stopMysql','verifyPreservation'],retainedUuid:UUID,migrationMode:'VALIDATED',budgets:{verified:budget(16849293312),candidateNotRuntimeValidated:budget(16849293312,{mysql:768*1048576,spring:512*1048576})},sourceCompleteness:'SOURCE_IMPLEMENTED_RUNTIME_VALIDATION_PENDING',runtimeEntry:'tier05-driver.mjs',caseDriver:'tier05-cases.mjs',fullStackRequiresSeparateFix02Authorization:true};
}
