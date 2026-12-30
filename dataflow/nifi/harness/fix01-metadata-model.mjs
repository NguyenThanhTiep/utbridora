// Independent expected-value oracle. No production EL is evaluated or imported here.
export function metadataModel(a){
 const errors=[],uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s),nat=(name,digits)=>{const v=a[name];if(typeof v!=='string'||!new RegExp('^(0|[1-9][0-9]{0,'+(digits-1)+'})$').test(v)){errors.push('INTEGER:'+name);return NaN;}return Number(v);};
 for(const n of['df.expected.runId','df.expected.connectionId','df.config.connectionId','df.chunk.runId','df.chunk.connectionId','df.chunk.key'])if(!uuid(a[n]))errors.push('UUID:'+n);
 if(a['df.expected.connectionId']!==a['df.config.connectionId'])errors.push('CONFIG_BINDING');if(a['df.chunk.runId']!==a['df.expected.runId'])errors.push('RUN_BINDING');if(a['df.chunk.connectionId']!==a['df.expected.connectionId'])errors.push('CONNECTION_BINDING');
 const n=nat('df.expected.recordCount',3),k=nat('df.expected.chunkCount',2),seq=nat('df.chunk.seq',2),index=nat('fragment.index',2),fc=nat('fragment.count',2),rc=nat('record.count',2);
 if(!(n>=1&&n<=200))errors.push('N_RANGE');if(k!==Math.ceil(n/20))errors.push('K_CEIL');if(!(seq>=0&&seq<k))errors.push('SEQ_RANGE');if(index!==seq)errors.push('INDEX_EQUALITY');if(fc!==k)errors.push('FRAGMENT_COUNT');if(!(rc>=1&&rc<=20&&rc===Math.min(20,n-20*seq)))errors.push('RECORD_COUNT');return{accept:errors.length===0,errors};
}
