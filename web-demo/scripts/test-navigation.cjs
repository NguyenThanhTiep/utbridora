// Owns a static-only server and its test runner; never reuses the demo or an existing listener.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const cwd=path.resolve(__dirname,'..'),port=process.env.NAVIGATION_TEST_PORT||'5190';
const report=path.resolve(cwd,process.env.NAVIGATION_REPORT_PATH||'test-results/navigation-stage4/UI_RESULTS.json');
const env={...process.env,NAVIGATION_TEST_PORT:port,NAVIGATION_EXTERNAL_FIXTURE_SERVER:'1',NAVIGATION_REPORT_PATH:report};
const server=cp.spawn(process.execPath,['tests/navigation/server.cjs'],{cwd,env,stdio:['ignore','pipe','pipe'],windowsHide:true});
let serverError='',ready=false,closed=false,runner;
server.stderr.on('data',b=>serverError+=b.toString());server.stdout.on('data',b=>{if(b.toString().includes('NAVIGATION_FIXTURE_READY'))ready=true;});server.on('exit',()=>{closed=true;});
const stop=()=>{if(!closed)server.kill();};
process.on('exit',stop);process.on('SIGINT',()=>{runner?.kill();stop();process.exitCode=130;});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 for(let i=0;!ready;i++){
  if(closed)throw Error('Owned fixture server failed: '+serverError);
  if(i>=100)throw Error('Owned fixture server did not start');await pause(100);
 }
 runner=cp.spawn(process.execPath,['node_modules/@playwright/test/cli.js','test','--config','playwright.navigation.config.ts',...process.argv.slice(2)],{cwd,env,stdio:'inherit',windowsHide:true});
 const code=await new Promise(resolve=>runner.on('exit',resolve));stop();
 for(let i=0;!closed&&i<40;i++)await pause(50);
 fs.mkdirSync(path.dirname(report),{recursive:true});
 fs.writeFileSync(path.join(path.dirname(report),'FIXTURE_SERVER_LIFECYCLE.json'),JSON.stringify({host:'127.0.0.1',port,pid:server.pid,ownedServerStopped:closed,runnerExitCode:code,noBackendProxy:true},null,2)+'\n');
 if(!closed)throw Error('Owned fixture server did not exit');process.exitCode=code??1;
})().catch(e=>{console.error(e);stop();process.exitCode=1;});
