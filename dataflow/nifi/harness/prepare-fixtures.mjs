import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID,createHash } from 'node:crypto';
const dir=path.resolve(process.argv[2]),root=path.resolve(''),spec=[];
const fix01=process.argv.includes('--fix01');
assert(dir.startsWith(path.join(root,'dataflow/runtime/target/g3b1-')));
for(const name of ['raw','fixture-data'])fs.mkdirSync(path.join(dir,name),{recursive:true});
const connections={journal:randomUUID(),tasks:randomUUID()};
const hash=b=>createHash('sha256').update(b).digest('hex');
function add(name,source,bytes){const file=name+(source==='journal'?'.csv':'.json');fs.writeFileSync(path.join(dir,'raw',file),bytes);
    spec.push({name,source,file,format:source==='journal'?'CSV':'JSON',connection:connections[source],generation:randomUUID()});}
const manifest=JSON.parse(fs.readFileSync('dataflow/demo/fixtures/manifest.json','utf8'));
for(const row of manifest.files){const b=fs.readFileSync('dataflow/demo/fixtures/'+row.file);assert.equal(hash(b),row.sha256);add('s10-'+row.file.split('.')[0],row.file.startsWith('journal')?'journal':'tasks',b);}
const header='schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision,description,evidenceRef,durationMinutes\n';
function csv(n){return Buffer.from(header+Array.from({length:n},(_,i)=>'1,J'+String(i+1).padStart(4,'0')+',0007,2026-12-22,W'+i+',"  Nh\u1eadt k\u00fd, ""th\u1eed"" '+i+'  ",done,2026-12-22T10:00:00+07:00,001,,,60\n').join(''));}
for(const n of (fix01?[0,1,19,20,21,200]:[0,1,19,20,21,200,201]))add('count-'+n,'journal',csv(n));
if(fix01)add('control-21','journal',csv(21));
add('csv-multiline','journal',Buffer.from('\uFEFF'+header+'1,00001,0007,2026-12-22,W1,"  D\u00f2ng m\u1ed9t, ""quote""\nD\u00f2ng hai  ",in_progress,2026-12-22T10:00:00+07:00,001,,,60\n'));
const taskRoot=JSON.parse(fs.readFileSync('dataflow/demo/fixtures/tasks.json','utf8'));
taskRoot.records=[{taskKey:'00042',workRef:null,assigneeAccountId:'0007',title:'  Ti\u1ebfng Vi\u1ec7t  ',status:'done',sourceRevision:'001',updatedAt:'2026-12-22T10:00:00+07:00',evidenceMetadata:[{number:7,boolean:true,object:{x:null}}]},
    {taskKey:12,assigneeAccountId:false,title:null,status:null,sourceRevision:null,updatedAt:'2026-12-22T10:00:00+07:00',evidenceMetadata:[]}];
add('json-native','tasks',Buffer.from(JSON.stringify(taskRoot)));
if(!fix01){add('zero-bytes','journal',Buffer.alloc(0));add('oversize-raw','journal',Buffer.alloc(2*1024*1024+1,65));
// A legal raw file may expand past the CHUNK transport cap. This is API/G3A admission, not a splitter truncation rule.
const large='\\'.repeat(360000);
add('expansion','journal',Buffer.from(header+'1,JX,0007,2026-12-22,WX,"'+large+'",done,2026-12-22T10:00:00+07:00,001,"'+large+'",,60\n'));
}
fs.writeFileSync(path.join(dir,'fixture-spec.json'),JSON.stringify(spec,null,2));
fs.writeFileSync(path.join(dir,'connections.json'),JSON.stringify(connections,null,2));
console.log('Prepared raw fixture specifications: '+spec.length);
