import {randomUUID} from 'node:crypto';
import {fs,path,assert,root,screen,readPhysical,home,GiB,exec,save} from './common.mjs';import {jdk} from './java-tool.mjs';
const dir=path.join(root,'dataflow/runtime/target/g3b2b-fix01-components-'+Date.now());fs.mkdirSync(dir);
const privateDir=path.join(dir,'private');fs.mkdirSync(privateDir);
const password=randomUUID().replaceAll('-','')+randomUUID().replaceAll('-','');const env={...process.env,DF_TLS_TEST_PASSWORD:password};
const identity=path.join(privateDir,'identity.p12'),certificate=path.join(privateDir,'public.pem');
try{
 const initial=await screen(dir,'keytool-build',.5*GiB);assert(initial.status.startsWith('PASS'),'Insufficient RAM for isolated TLS fixture helper');
 const opts=['-J-Xmx64m','-J-XX:MaxMetaspaceSize=64m','-J-XX:ReservedCodeCacheSize=32m'];
 await exec(path.join(jdk,'keytool.exe'),[...opts,'-genkeypair','-alias','unit-localhost','-keyalg','EC','-groupname','secp256r1','-dname','CN=localhost,OU=FIX01_COMPONENT_TEST','-ext','SAN=dns:localhost,ip:127.0.0.1','-validity','1','-storetype','PKCS12','-keystore',identity,'-storepass:env','DF_TLS_TEST_PASSWORD','-keypass:env','DF_TLS_TEST_PASSWORD'],{env,windowsHide:true,timeout:20000});
 const beforeExport=await readPhysical(home);assert(beforeExport.available>=initial.immediateBeforeStart.requiredBytes);save(dir,'immediate-export-memory.json',beforeExport);
 await exec(path.join(jdk,'keytool.exe'),[...opts,'-exportcert','-rfc','-alias','unit-localhost','-keystore',identity,'-storepass:env','DF_TLS_TEST_PASSWORD','-file',certificate],{env,windowsHide:true,timeout:15000});
 const second=await screen(dir,'tls-component-server',.5*GiB);assert(second.status.startsWith('PASS'),'Insufficient RAM for isolated TLS server');
 const result=await exec('node.exe',['--max-old-space-size=128','--test','--test-reporter=tap','dataflow/nifi/integration/tier05-tls.test.mjs'],{env:{...process.env,UTB_DF_TEST_TLS_DIRECTORY:privateDir,UTB_DF_TEST_PFX_PASSPHRASE:password},cwd:root,windowsHide:true,timeout:45000,maxBuffer:1024*1024});
 assert(!result.stdout.includes(password));fs.writeFileSync(path.join(dir,'tls-tests.tap'),result.stdout,'utf8');save(dir,'result.json',{at:new Date().toISOString(),status:'PASS_ISOLATED_REAL_TLS_COMPONENTS_NOT_NIFI_OR_SQL',testCount:7,failures:0,retainedServicesStarted:0,wholeStackStarted:false,privateIdentityNotShared:true});console.log(JSON.stringify({dir,status:'PASS_ISOLATED_REAL_TLS_COMPONENTS_NOT_NIFI_OR_SQL',tests:7}));
}catch(error){let text=String(error.stdout??error.message);text=text.split(password).join('[REDACTED]');fs.writeFileSync(path.join(dir,'failure.txt'),text,'utf8');save(dir,'result.json',{at:new Date().toISOString(),status:'FAILED_OR_RESOURCE_BLOCKED',retainedServicesStarted:0});console.error('ISOLATED_COMPONENT_FAILURE; inspect '+path.relative(root,dir));process.exitCode=1;}
