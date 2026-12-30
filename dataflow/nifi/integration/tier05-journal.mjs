import {randomUUID} from 'node:crypto';
import {fs,path,assert,hash,root} from './common.mjs';
export function journal(directory,{resume=false}={}){
 const dir=path.resolve(directory);assert.equal(path.dirname(dir),path.join(root,'dataflow/runtime/target'));assert.equal(fs.realpathSync(path.dirname(dir)),path.dirname(dir));assert(/^g3b2b-fix02-[A-Za-z0-9-]{1,80}$/.test(path.basename(dir)));
 if(!resume){assert(!fs.existsSync(dir));fs.mkdirSync(dir);}else assert.equal(fs.realpathSync(dir),dir);
 const snapshots=path.join(dir,'journal');if(!fs.existsSync(snapshots))fs.mkdirSync(snapshots);assert.equal(fs.realpathSync(snapshots),snapshots);
 const lease=path.join(dir,'runner.lock'),token=randomUUID();
 if(fs.existsSync(lease)){assert(resume);const prev=JSON.parse(fs.readFileSync(lease));let gone=false;try{process.kill(prev.pid,0);}catch(e){if(e.code==='ESRCH')gone=true;else throw e;}assert(gone,'Prior owner PID still exists');fs.renameSync(lease,path.join(snapshots,'prior-lease-'+Date.now()+'.json'));}
 fs.writeFileSync(lease,JSON.stringify({pid:process.pid,token,at:new Date().toISOString()}),{flag:'wx'});
 let serial=fs.readdirSync(snapshots).length;const secrets=new Set();
 function redact(value){let text=typeof value==='string'?value:JSON.stringify(value);for(const s of secrets)text=text.split(s).join('[REDACTED]');return text;}
 function save(name,value){assert(/^[A-Za-z0-9_.-]+\.json$/.test(name));const text=redact(JSON.stringify(value,null,2))+'\n';const snap=String(++serial).padStart(7,'0')+'-'+name;fs.writeFileSync(path.join(snapshots,snap),text,{flag:'wx'});const temp=path.join(dir,'.'+randomUUID()+'.part');fs.writeFileSync(temp,text,{flag:'wx'});fs.renameSync(temp,path.join(dir,name));}
 function read(name){assert(/^[A-Za-z0-9_.-]+\.json$/.test(name));return JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));}
 return {dir,save,read,has:name=>fs.existsSync(path.join(dir,name)),redact,addSecrets(values){for(const v of values)if(typeof v==='string'&&v.length>=16){secrets.add(v);secrets.add(v.slice(0,16));secrets.add(v.slice(-16));}},release(){const own=JSON.parse(fs.readFileSync(lease));assert.equal(own.token,token);fs.unlinkSync(lease);},manifest(){return fs.readdirSync(snapshots).map(name=>({name,sha256:hash(fs.readFileSync(path.join(snapshots,name)))}));}};
}
