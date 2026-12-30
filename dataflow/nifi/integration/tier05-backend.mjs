// Tier05 derived adapter; original start-backend.mjs remains unchanged.
import {X509Certificate} from 'node:crypto';
import https from 'node:https';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {fs,path,assert,exec,root,GiB,save,load,hash,screen,sleep} from './common.mjs';
import {jdk} from './java-tool.mjs';
import {ownedPath} from './tier05-storage.mjs';

export async function run(ctx, action={}) {
 ctx.ensure();assert(!ctx.backend,'Backend already belongs to this controller');await ctx.own();
 const attempt=action.attempt??'01';assert(/^[0-9]{2}$/.test(attempt));
 const names=['S10','empty','rows20','rows21','rows200','rows201','largeRaw','zeroByte','malformed','unicodeBOM','nativeJSON','manifestBad','auth','conflict','rollback','largeChunk','revoke','alias'];
 const resume=action.resume===true; const previous=resume?load(ctx.dir,'03-backend-ready.json'):undefined;
 const scopes=resume?load(ctx.dir,'03-scope-catalogue-'+attempt+'.json'):{};for(const name of (resume?[]:names)){const x=Object.fromEntries(['scope','journal','tasks','subject','caseId','term','school','enterprise'].map(k=>[k,randomUUID()]));scopes[name]=x;await ctx.javaTool('seed',x);}
 ctx.save('03-scope-catalogue-'+attempt+'.json',scopes);
 const privateDir=ownedPath(path.join(ctx.dir,'private','backend-'+attempt));fs.mkdirSync(privateDir,{recursive:true});
 const tlsEnv={...process.env,DF_TLS_PASSWORD:ctx.secrets.keyPassword};
 const keystore=ownedPath(path.join(privateDir,'backend.p12')),certificate=ownedPath(path.join(ctx.dir,'backend-public-'+attempt+'.pem')),truststore=ownedPath(path.join(privateDir,'backend-trust.p12'));
 if(resume){assert.equal(previous.databaseUuid,ctx.serverUuid);assert.equal(hash(fs.readFileSync(certificate)),previous.publicCertificateSha256);const x509=new X509Certificate(fs.readFileSync(certificate));assert(x509.checkHost('localhost'));assert(Date.parse(x509.validTo)>Date.now(),'Do not reset expired retained identity');assert(fs.existsSync(keystore)&&fs.existsSync(truststore));}
 if(!resume){assert(!fs.existsSync(keystore),'Do not replace a retained TLS identity');
 await exec(path.join(jdk,'keytool.exe'),['-J-Xmx64m','-genkeypair','-alias','dataflow-backend','-keyalg','EC','-groupname','secp256r1','-dname','CN=localhost,OU=G3B2B,O=UTB DataFlow','-ext','SAN=dns:localhost,ip:127.0.0.1','-validity','7','-storetype','PKCS12','-keystore',keystore,'-storepass:env','DF_TLS_PASSWORD','-keypass:env','DF_TLS_PASSWORD'],{env:tlsEnv,windowsHide:true,timeout:20000});
 await exec(path.join(jdk,'keytool.exe'),['-J-Xmx64m','-exportcert','-rfc','-alias','dataflow-backend','-keystore',keystore,'-storepass:env','DF_TLS_PASSWORD','-file',certificate],{env:tlsEnv,windowsHide:true,timeout:10000});
 await exec(path.join(jdk,'keytool.exe'),['-J-Xmx64m','-importcert','-noprompt','-alias','dataflow-backend','-file',certificate,'-storetype','PKCS12','-keystore',truststore,'-storepass:env','DF_TLS_PASSWORD'],{env:tlsEnv,windowsHide:true,timeout:10000});
 }
 const {verifier}=await ctx.javaTool('verifier');
 const owner=resume?previous.storageOwner:randomUUID(),rawRoot=ownedPath(path.join(ctx.dir,'raw-'+attempt));if(!resume){fs.mkdirSync(rawRoot);fs.writeFileSync(path.join(rawRoot,'.dataflow-owner'),owner);}else assert.equal(fs.readFileSync(ownedPath(path.join(rawRoot,'.dataflow-owner')),'utf8'),owner);
 const credentialExpiresAt=resume?previous.credentialExpiresAt:new Date(Date.now()+24*3600000).toISOString();assert(Date.parse(credentialExpiresAt)>Date.now(),'Do not reset an expired retained service credential');
 await ctx.admit('BACKEND');
 const netstat=await exec('netstat.exe',['-ano','-p','tcp'],{windowsHide:true});const port=[18089].find(n=>!new RegExp(':'+n+'\\s+\\S+\\s+LISTENING').test(netstat.stdout));assert(port,'No approved backend port available');
 const properties={debug:false,trace:false,'spring.config.location':'classpath:/application.properties','spring.main.banner-mode':'off',
  'dataflow.runtime.mode':'local-demo','dataflow.runtime.http-port':port,'dataflow.runtime.utb-origin':'http://127.0.0.1:18088',
  'dataflow.database.enabled':true,'dataflow.database.host':'127.0.0.1','dataflow.database.port':13308,'dataflow.database.schema':'utb_dataflow_demo','dataflow.database.server-uuid':ctx.serverUuid,'dataflow.database.password':ctx.secrets.appPassword,
  'dataflow.ingestion.enabled':true,'dataflow.ingestion.raw-root':rawRoot,'dataflow.ingestion.storage-owner':owner,
  'dataflow.ingestion-grants.bindings':[{'alias':'opaque-g3b2b','client-id':'g3b2b-nifi','credential-id':'g3b2b-credential','enabled':true}],
  'dataflow.service-security.clients':[{'client-id':'g3b2b-nifi',kind:'NIFI',enabled:true,operations:['RAW_PREPARE','INGEST_CHUNK'],'case-ids':[],'connection-ids':Object.values(scopes).flatMap(x=>[x.journal,x.tasks]),credentials:[{'credential-id':'g3b2b-credential',enabled:true,'expires-at':credentialExpiresAt,verifier}]}],
  'dataflow.integration.control-stdin':true,'dataflow.integration.control-token':ctx.secrets.controlToken,
  'server.ssl.enabled':true,'server.ssl.key-store':'file:'+keystore.replaceAll('\\','/'),'server.ssl.key-store-type':'PKCS12','server.ssl.key-store-password':ctx.secrets.keyPassword,'server.ssl.key-alias':'dataflow-backend',
  'server.shutdown':'graceful','spring.lifecycle.timeout-per-shutdown-phase':'10s','server.tomcat.threads.max':12,'server.tomcat.threads.min-spare':2,'server.tomcat.max-connections':20,'server.tomcat.accept-count':20};
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^SPRING_|^DATAFLOW_|^DF_|^UTB_DF|JAVA_TOOL_OPTIONS|JDK_JAVA_OPTIONS|_JAVA_OPTIONS|^LOGGING_/i.test(k)));
 env.SPRING_APPLICATION_JSON=JSON.stringify(properties);
 const built=load(ctx.dir,'active-build.json'),jar=path.join(built.module,'target/dataflow-backend-0.1.0-SNAPSHOT.jar');
 await ctx.admit('BACKEND_IMMEDIATE');
 const child=spawn(path.join(jdk,'java.exe'),['-Xms32m','-Xmx192m','-XX:MaxMetaspaceSize=160m','-XX:ReservedCodeCacheSize=32m','-XX:MaxDirectMemorySize=32m','-Xss512k','-XX:ActiveProcessorCount=2','-XX:+UseSerialGC','-jar',jar],{env,cwd:ctx.dir,windowsHide:true,stdio:['pipe','pipe','pipe']});
 let closed=false,exitCode,pendingOut='',pendingErr='';
 const scrub=s=>{for(const v of [...Object.values(ctx.secrets),verifier])if(typeof v==='string'&&v.length>=16)s=s.split(v).join('[REDACTED]');return s;};
 const log=(kind,b)=>{let text=(kind==='out'?pendingOut:pendingErr)+b.toString('utf8'),last=text.lastIndexOf('\n');if(last>=0)fs.appendFileSync(path.join(ctx.dir,'03-backend-'+kind+'.log'),scrub(text.slice(0,last+1)));text=text.slice(last+1);if(kind==='out')pendingOut=text;else pendingErr=text;};
 child.stdout.on('data',b=>log('out',b));child.stderr.on('data',b=>log('err',b));child.stdin.on('error',()=>{});
 child.once('close',code=>{closed=true;exitCode=code;log('out',Buffer.from('\n'));log('err',Buffer.from('\n'));ctx.backendStopped();});
 async function stop(){if(!closed){child.stdin.end('STOP '+ctx.secrets.controlToken+'\n');for(let n=0;n<80&&!closed;n++)await sleep(200);if(!closed){child.kill();throw Error('Owned backend graceful shutdown timed out; force-stop recorded');}}ctx.save('03-backend-stop.json',{at:new Date().toISOString(),pid:child.pid,exit:exitCode,graceful:true});assert.equal(exitCode,0);}
 ctx.registerBackend(child,stop);
 const ca=fs.readFileSync(certificate),requests=[];
 async function request(url,body,headers={},options={}) {
  ctx.ensure();
  const bytes=Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body));const correlation=headers['X-Correlation-Id']??randomUUID();
  return new Promise((resolve,reject)=>{
   const q=https.request({host:'127.0.0.1',port,path:url,method:'POST',ca,servername:'localhost',rejectUnauthorized:true,headers:{'Content-Type':'application/json','Content-Length':bytes.length,'X-Correlation-Id':correlation,...(options.unauthenticated?{}:{Authorization:'Bearer '+ctx.secrets.serviceToken}),...headers},timeout:15000},res=>{const chunks=[],tlsAuthorized=res.socket.authorized,cipher=res.socket.getCipher();res.on('error',reject);res.on('data',b=>chunks.push(b));res.on('end',()=>{try{const raw=Buffer.concat(chunks),row={at:new Date().toISOString(),path:url,connection:headers['X-Connection-Id'],generation:headers['X-File-Generation'],key:headers['Idempotency-Key'],seq:headers['X-Chunk-Seq'],correlation,inputBytes:bytes.length,inputHash:hash(bytes),status:res.statusCode,headers:res.headers,body:raw.toString('utf8'),tlsAuthorized,cipher};requests.push(row);ctx.save('03-http-observations-'+attempt+'.json',requests);resolve({...row,json:raw.length?JSON.parse(raw.toString('utf8')):null});}catch(e){reject(e);}});});q.once('timeout',()=>q.destroy(Error('Owned backend fixed request timeout15s')));q.once('error',reject);q.end(bytes);
  });
 }
 ctx.backend={port,child,request,requests,scopes,rawRoot,owner,verifier,certificate,truststore,keystore,stop};
 for(let i=0;i<80;i++){ctx.ensure();assert(!closed,'Backend exited before readiness; inspect sanitized owned log');const s=await exec('netstat.exe',['-ano','-p','tcp'],{windowsHide:true});if(s.stdout.split(/\r?\n/).some(line=>new RegExp('127[.]0[.]0[.]1:'+port+'\\s+\\S+\\s+LISTENING\\s+'+child.pid+'\\s*$').test(line))){const r=await request('/internal/v1/raw-files:prepare',Buffer.alloc(0),{'Content-Type':'application/octet-stream'},{unauthenticated:true});assert.equal(r.status,401);assert(r.tlsAuthorized);break;}if(i===79)throw Error('Owned backend readiness deadline');await sleep(500);}
 const state={credentialExpiresAt,at:new Date().toISOString(),status:'PASS_REAL_SPRING_BOOT_HTTPS_READY',pid:child.pid,port,jarSha256:hash(fs.readFileSync(jar)),scopeCount:names.length,serviceIdentity:'g3b2b-nifi/g3b2b-credential',runtimeAuthority:'JdbcIngestionAuthority',mockAuthority:false,databaseUuid:ctx.serverUuid,rawRoot,storageOwner:owner,publicCertificateSha256:hash(ca),tls:'OWNED_SELF_SIGNED_TRUST_ANCHOR_AND_SAN_VERIFIED',jvmProcessBudgetBytes:.75*GiB,heapBytes:192*1048576,control:'OPT_IN_STDIN_TOKEN_GRACEFUL_CONTEXT_CLOSE',credentialsLogged:false};ctx.save('03-backend-ready.json',state);return state;
}
