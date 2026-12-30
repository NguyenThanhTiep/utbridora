import { spawn } from 'node:child_process';
import { fs, path, assert, exec, root, save, load, hash } from './common.mjs';
export const jdk = 'C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot/bin';
export const activeToolChildren = new Set();
export function classpath(dir) { const built=load(dir,fs.existsSync(path.join(dir,'active-build.json'))?'active-build.json':'offline-build-02.json');return [path.join(dir,'integration-classes'),path.join(built.module,'target/classes'),path.join(dir,'classpath/BOOT-INF/lib/*')].join(path.delimiter); }
export async function compileTool(dir) {
  const built=load(dir,fs.existsSync(path.join(dir,'active-build.json'))?'active-build.json':'offline-build-02.json'); assert.equal(built.exit,0);
  const archive=path.join(built.module,'target/dataflow-backend-0.1.0-SNAPSHOT.jar');
  const dest=path.join(dir,'classpath'); fs.mkdirSync(dest,{recursive:true});
  await exec(path.join(jdk,'jar.exe'),['-xf',archive,'BOOT-INF/lib'],{cwd:dest,windowsHide:true,timeout:20000});
  const source=path.join(root,'dataflow/nifi/integration/DatabaseTool.java');
  fs.mkdirSync(path.join(dir,'integration-classes'),{recursive:true});
  await exec(path.join(jdk,'javac.exe'),['-J-Xmx128m','-encoding','UTF-8','-cp',classpath(dir),'-d',path.join(dir,'integration-classes'),source],{windowsHide:true,timeout:30000});
  save(dir,'tool-compile.json',{at:new Date().toISOString(),status:'PASS',sourceSha256:hash(fs.readFileSync(source)),jarSha256:hash(fs.readFileSync(archive)),java:21});
}
export async function javaTool(dir, mode, input) {
  const proof=load(dir,'tool-compile.json');assert.equal(proof.sourceSha256,hash(fs.readFileSync(path.join(root,'dataflow/nifi/integration/DatabaseTool.java'))),'Recompile helper after edits');
  return new Promise((resolve,reject)=>{
    const child=spawn(path.join(jdk,'java.exe'),['-Xms16m','-Xmx128m','-XX:MaxMetaspaceSize=128m','-XX:ReservedCodeCacheSize=32m','-XX:ActiveProcessorCount=2','-XX:+UseSerialGC','-cp',classpath(dir),'vn.utbridora.dataflow.persistence.DatabaseTool',mode],{cwd:dir,windowsHide:true,stdio:['pipe','pipe','pipe']});
    activeToolChildren.add(child);
    let stdout='',stderr='';const timer=setTimeout(()=>child.kill(),mode==='migrate'?120000:45000);
    child.stdout.on('data',b=>{stdout+=b;});child.stderr.on('data',b=>{stderr+=b;});child.once('error',reject);
    child.once('close',code=>{clearTimeout(timer);activeToolChildren.delete(child);if(code!==0)return reject(new Error('Owned Java tool '+mode+' failed code='+code+' diagnostic='+stderr.replace(/[^A-Za-z0-9_= .:\r\n-]/g,'').slice(-800)));const line=stdout.split(/\r?\n/).findLast(s=>s.startsWith('B2B_RESULT='));if(!line)return reject(Error('Missing owned Java result'));resolve(JSON.parse(line.slice(11)));});
    child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(input));
  });
}
if(process.argv[2]==='compile') { await compileTool(path.resolve(process.argv[3])); console.log('INTEGRATION_TOOL_COMPILE_PASS'); }
