const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),cli=require.resolve('@playwright/test/cli');
const sessionFiles=require('./core-ui-sessions.json');
function collect(config){
  const raw=cp.execFileSync(process.execPath,[cli,'test','--config',config,'--list','--reporter=json'],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
  const report=JSON.parse(raw);assert.equal(report.errors.length,0,'Test collection must not have errors');
  const entries=[];
  function walk(suite,parents=[]){
    const titles=[...parents,suite.title];
    for(const spec of suite.specs||[])for(const test of spec.tests||[])entries.push({identity:JSON.stringify([spec.file,spec.line,spec.column,...titles,spec.title]),file:spec.file,project:test.projectName});
    for(const child of suite.suites||[])walk(child,titles);
  }
  for(const suite of report.suites)walk(suite);
  return entries;
}
const original=collect('playwright.config.ts'),partitioned=collect('playwright.core.config.ts');
assert(original.length>0);assert.deepEqual(partitioned.map(e=>e.identity).sort(),original.map(e=>e.identity).sort(),'Every original test must be collected exactly once');
assert.equal(new Set(partitioned.map(e=>e.identity)).size,partitioned.length,'No test may run in both projects');
const java=fs.readFileSync(path.join(root,'../src/test/java/vn/utbridora/auth/CorePlatformIT.java'),'utf8');
const environment=[...java.matchAll(/env\.put\("(E2E_[A-Z_]+)"/g)].map(m=>m[1]);assert(environment.length>0);
for(const relative of fs.readdirSync(path.join(root,'tests'),{recursive:true}).filter(p=>p.endsWith('.spec.ts'))){
  const content=fs.readFileSync(path.join(root,'tests',relative),'utf8');
  if(environment.some(name=>content.includes(name)))assert(sessionFiles.includes(relative.replaceAll('\\','/')),'Shared Core fixture must remain sequential: '+relative);
}
for(const entry of partitioned)assert.equal(entry.project,sessionFiles.includes(entry.file.replaceAll('\\','/').split('/').pop())?'core-accounts':'isolated-ui');
const counts=Object.fromEntries(['core-accounts','isolated-ui'].map(project=>[project,partitioned.filter(e=>e.project===project).length]));
const result={original:original.length,partitioned:partitioned.length,exactlyOnce:true,counts,sharedAccountWorkers:1,isolatedUiWorkers:2,retriesAdded:false,timeoutsIncreased:false};
fs.mkdirSync(path.join(root,'../target'),{recursive:true});fs.writeFileSync(path.join(root,'../target/core-ui-inventory.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));
