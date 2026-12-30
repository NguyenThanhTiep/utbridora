import {fs,path,root} from './common.mjs';
export const header='schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision\n';
export const csv=n=>Buffer.from(header+Array.from({length:n},(_,i)=>`1,J${i+1},AN01,2026-12-22,W${i+1},Synthetic work ${i+1},done,2026-12-22T10:00:00+07:00,1\n`).join(''));
export const unicode=()=>Buffer.from('\ufeff'+header+'1,U1,AN01,2026-12-22,W1,"Đối soát, dữ liệu\r\nLogistics",done,2026-12-22T10:00:00+07:00,1\n1,U2,AN01,2026-12-22,W2,Second,done,2026-12-22T11:00:00+07:00,1\n');
export const s10=()=>({journal:fs.readFileSync(path.join(root,'dataflow/demo/fixtures/journal.csv')),tasks:fs.readFileSync(path.join(root,'dataflow/demo/fixtures/tasks.json'))});
export const scenarioSpecs=[
 {id:'S10',scope:'S10',counts:[11,9]},
 {id:'EMPTY',scope:'empty',counts:[0]},
 {id:'MALFORMED',scope:'malformed',api:'malformed'},
 ...[0,20,21,200,201].map(n=>({id:'BOUNDARY_'+n,scope:n===0?'empty':n===201?'rows201':'rows'+n,counts:n>200?undefined:[n],api:n>200?'rows201':undefined})),
 {id:'UNICODE_BOM_MULTILINE',scope:'unicodeBOM',counts:[2]},
 {id:'MANIFEST_READ_ONLY',scope:'rows20',counts:[1],manifestReadOnly:true},
 {id:'GENERATION_REPLAY',scope:'conflict',counts:[1],replay:true},
 {id:'C-F04-14',scope:'conflict',counts:[1],conflict:true},
 {id:'ACK_LOSS',scope:'rows20',counts:[1],dropAck:true},
 {id:'RETRY_EXHAUSTED',scope:'rows20',counts:[1],injectStatus:503},
 {id:'HTTP409',scope:'conflict',counts:[1],conflict:true},
 {id:'HTTP429',scope:'rows20',counts:[1],injectStatus:429},
 {id:'ROLLBACK',scope:'rollback',counts:[1],rollback:true},
 {id:'CURRENT_GRANTS',scope:'revoke',counts:[1],revoke:true},
 {id:'C-F04-08',scope:'rows21',counts:[1],restart:'PREPARE'},
 {id:'C-F04-09',scope:'rows21',counts:[21],restart:'CHUNK'}
];
