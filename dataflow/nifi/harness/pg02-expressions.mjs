import{metadataPredicate}from'./build-flow.mjs';
// Production EL only. Expected routes are computed by the separate pg02-model module.
export const quote=s=>"'"+String(s).replaceAll('\\','\\\\').replaceAll("'","\\'")+"'";
export const attr=n=>'${'+quote(n)+':replaceNull(\'\')}';
export const call=(s,f,...args)=>s.slice(0,-1)+':'+f+'('+args.join(',')+')}';
export const eq=(a,b)=>call(a,'equals',b),is=(a,b)=>eq(attr(a),quote(b));
export const and=(...v)=>v.reduce((a,b)=>call(a,'and',b)),or=(...v)=>v.reduce((a,b)=>call(a,'or',b)),not=s=>call(s,'not');
export const matches=(s,re)=>call(s,'matches',quote(re));
export const nat=(s,d=3)=>call(call(call(s,'replaceAll',quote('(?s)^(?!(?:0|[1-9][0-9]{0,'+(d-1)+'})$).*$'),quote('-1')),'replaceEmpty',quote('-1')),'toNumber');
export const uuid='^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$';
const ge=(a,n)=>call(a,'ge',String(n)),le=(a,n)=>call(a,'le',String(n));
const U='[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}',N='(?:0|[1-9][0-9]{0,2})',W='[\\x09\\x0a\\x0d ]*';
export const manifestFields={kind:'"MANIFEST_CHECK"',state:'"VALIDATED"',connectionId:'"'+U+'"',runId:'"'+U+'"',recordCount:N,expectedChunks:N};
export const chunkFields={receiptId:'"'+U+'"',kind:'"CHUNK"',connectionId:'"'+U+'"',runId:'"'+U+'"',chunkSeq:N,chunkKey:'"'+U+'"',state:'"COMMITTED"',terminalCount:N,accepted:N,duplicate:N,invalid:N,runState:'"(?:PARTIAL|COMPLETE)"'};
function shape(fields){const keys=Object.keys(fields),pair='(?:'+Object.entries(fields).map(([k,v])=>'"'+k+'"'+W+':'+W+v).join('|')+')';return'^'+W+'\\{'+keys.map(k=>'(?=[\\s\\S]*"'+k+'"'+W+':)').join('')+W+pair+'(?:'+W+','+W+pair+'){'+(keys.length-1)+'}'+W+'\\}'+W+'$';}
export const shapes={manifest:shape(manifestFields),chunk:shape(chunkFields)};
export function receiptProperties(){const receipt=attr('df.receipt'),safeJson=call(call(receipt,'isJson'),'ifElse',receipt,quote('{}'));
 const header=n=>'${literal(${allMatchingAttributes('+quote('(?i)^df[.]http[.]response[.]'+n+'$')+'):join(\',\')}):replaceNull(\'\')}';
 const type=header('content-type'),encoding=header('content-encoding');
 const values={'df.ack.checkedCounter':attr('df.http.retries'),'df.ack.checkedTx':attr('invokehttp.tx.id'),'df.ack.ascii':matches(receipt,'^[\\x09\\x0A\\x0D\\x20-\\x7E]*$'),
  'df.ack.media':matches(type,'(?i)^application/json[ \\t]*(?:;[ \\t]*charset[ \\t]*=[ \\t]*(?:utf-8|"utf-8")[ \\t]*)?$'),
  'df.ack.encoding':matches(encoding,'(?i)^(?:identity)?$'),'df.ack.length':call(receipt,'length'),
  'df.ack.manifestShape':matches(receipt,shapes.manifest),'df.ack.chunkShape':matches(receipt,shapes.chunk)};
 for(const k of new Set([...Object.keys(manifestFields),...Object.keys(chunkFields)]))values['df.ack.'+k]=call(call(safeJson,'jsonPath',quote('$.'+k)),'replaceNull',quote(''));
 return values;
}
export function routePredicates(){const r=nat(attr('df.http.retries'),1),d=nat(attr('df.dispatch.counter'),1),budgetOpen=call(attr('df.http.exhausted'),'isEmpty'),validR=and(ge(r,0),le(r,2),budgetOpen),sameCounter=eq(r,d),tx=not(call(attr('invokehttp.tx.id'),'isEmpty'));
 const send=and(validR,sameCounter,not(tx),call(attr('df.ack.checkedCounter'),'isEmpty'));
 const returned=and(validR,sameCounter,tx),current=and(returned,eq(attr('df.ack.checkedCounter'),attr('df.http.retries')),eq(attr('df.ack.checkedTx'),attr('invokehttp.tx.id')));
 const run=attr('df.expected.runId'),conn=attr('df.expected.connectionId'),n=nat(attr('df.expected.recordCount')),k=nat(attr('df.expected.chunkCount'),2);
 const counts=or(and(eq(n,'0'),eq(k,'0')),and(ge(n,1),le(n,200),ge(k,1),le(k,10),call(n,'gt',call(call(k,'minus','1'),'multiply','20')),le(n,call(k,'multiply','20'))));
 const expected=and(matches(run,uuid),matches(conn,uuid),eq(conn,attr('df.config.connectionId')),is('df.config.schemaVersion','1'),counts);
 const boundary=and(is('df.ack.media','true'),is('df.ack.encoding','true'),is('df.ack.ascii','true'),ge(nat(attr('df.ack.length'),4),1),le(nat(attr('df.ack.length'),4),4096));
 const ackBase=and(current,is('invokehttp.status.code','200'),expected,boundary,eq(attr('df.ack.runId'),run),eq(attr('df.ack.connectionId'),conn));
 const m=and(ackBase,is('df.stage','MANIFEST'),is('df.ack.manifestShape','true'),eq(nat(attr('df.ack.recordCount')),n),eq(nat(attr('df.ack.expectedChunks')),k));
 const empty=and(m,eq(n,'0'),eq(k,'0')),nonempty=and(m,ge(n,1));
 const count=nat(attr('record.count'),2),accepted=nat(attr('df.ack.accepted')),duplicate=nat(attr('df.ack.duplicate')),invalid=nat(attr('df.ack.invalid'));
 const c=and(ackBase,is('df.stage','CHUNK'),is('df.ack.chunkShape','true'),metadataPredicate(),eq(attr('df.ack.runId'),attr('df.chunk.runId')),eq(attr('df.ack.connectionId'),attr('df.chunk.connectionId')),eq(nat(attr('df.ack.chunkSeq')),nat(attr('df.chunk.seq'),2)),eq(attr('df.ack.chunkKey'),attr('df.chunk.key')),is('df.ack.state','COMMITTED'),eq(nat(attr('df.ack.terminalCount')),count),ge(accepted,0),ge(duplicate,0),ge(invalid,0),eq(call(call(accepted,'plus',duplicate),'plus',invalid),count),or(is('df.ack.runState','PARTIAL'),is('df.ack.runState','COMPLETE')));
 const retry=and(ge(r,1),le(r,2),ge(d,0),call(d,'lt',r),budgetOpen);
 return{raw_send:and(send,is('df.stage','RAW')),manifest_send:and(send,is('df.stage','MANIFEST'),expected),chunk_send:and(send,is('df.stage','CHUNK'),is('df.config.schemaVersion','1'),metadataPredicate()),
  raw_prepare_valid:and(returned,is('df.stage','RAW'),or(is('invokehttp.status.code','200'),is('invokehttp.status.code','201'))),
  raw_contract_error:and(returned,is('df.stage','RAW'),matches(attr('invokehttp.status.code'),'^2[0-9]{2}$'),not(or(is('invokehttp.status.code','200'),is('invokehttp.status.code','201')))),
  manifest_ack_valid_empty:empty,manifest_ack_valid_nonempty:nonempty,chunk_ack_valid:c,
  contract_error:and(current,or(is('df.stage','MANIFEST'),is('df.stage','CHUNK')),not(or(empty,nonempty,c))),
  raw_retry:and(retry,is('df.stage','RAW')),manifest_retry:and(retry,is('df.stage','MANIFEST')),chunk_retry:and(retry,is('df.stage','CHUNK'))};
}
