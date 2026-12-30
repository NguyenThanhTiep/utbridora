import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const {api}=await import('./flow-api.mjs?v='+Date.now());

export function metadataPredicate(){
 const uuid='^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$';
 const attr=n=> '${'+"'"+n+"'"+':replaceNull(\'\')}';
 const call=(x,f,...args)=>x.slice(0,-1)+':'+f+'('+args.join(',')+')}';
 const quote=x=>"'"+x+"'";
 const match=(n,p)=>call(attr(n),'matches',quote(p));
 const eq=(a,b)=>call(attr(a),'equals',attr(b));
 const nat=(n,digits)=>call(call(match(n,'^(0|[1-9][0-9]{0,'+(digits-1)+'})$'),'ifElse',attr(n),"'-999'"),'toNumber');
 const n=nat('df.expected.recordCount',3),k=nat('df.expected.chunkCount',2),seq=nat('df.chunk.seq',2),count=nat('record.count',2),index=nat('fragment.index',2),fragments=nat('fragment.count',2);
 const cmp=(x,fn,y)=>call(x,fn,String(y)),and=(...xs)=>xs.reduce((a,b)=>call(a,'and',b)),or=(a,b)=>call(a,'or',b);
 const remainder=call(n,'minus',call(seq,'multiply','20'));
 return and(...['df.expected.runId','df.expected.connectionId','df.config.connectionId','df.chunk.runId','df.chunk.connectionId','df.chunk.key'].map(x=>match(x,uuid)),
  eq('df.expected.connectionId','df.config.connectionId'),eq('df.chunk.runId','df.expected.runId'),eq('df.chunk.connectionId','df.expected.connectionId'),
  cmp(n,'ge',1),cmp(n,'le',200),cmp(k,'ge',1),cmp(k,'le',10),cmp(n,'gt',call(call(k,'minus','1'),'multiply','20')),cmp(n,'le',call(k,'multiply','20')),
  cmp(seq,'ge',0),cmp(seq,'lt',k),cmp(count,'ge',1),cmp(count,'le',20),
  or(and(cmp(remainder,'ge',20),cmp(count,'equals',20)),and(cmp(remainder,'lt',20),cmp(count,'equals',remainder))),
  cmp(index,'equals',seq),cmp(fragments,'equals',k));
}

export async function run(ctx){
 const a=api(ctx),s=a.state,p=s.processors;assert.equal(Object.keys(p).length,12);
 const connections=JSON.parse(fs.readFileSync(path.join(ctx.dir,'connections.json'),'utf8'));
 if(!s.parameterContext){
  const parameters={DF_API009_URL:['https://localhost:18743/internal/v1/raw-files:prepare',false],DF_SERVICE_AUTH_HEADER:['Bearer '+ctx.secrets.serviceKey,true],
   DF_TRUSTSTORE_PATH:['/run/df-secrets/fixture-trust.p12',false],DF_TRUSTSTORE_PASSWORD:[ctx.secrets.trustPassword,true],
   DF_JOURNAL_PATH:['/dataflow/inbox/journal',false],DF_TASKS_PATH:['/dataflow/inbox/tasks',false],DF_JOURNAL_CONNECTION:[connections.journal,false],
   DF_TASKS_CONNECTION:[connections.tasks,false],DF_SCHEMA_VERSION:['1',false],DF_BUSINESS_WEEK:['2026-12-21',false],
   DF_CONNECTION_SELECTOR:["${absolute.path:equals('/dataflow/inbox/journal/'):ifElse('"+connections.journal+"',${absolute.path:equals('/dataflow/inbox/tasks/'):ifElse('"+connections.tasks+"','')})}",false],
   DF_FORMAT_SELECTOR:["${absolute.path:equals('/dataflow/inbox/journal/'):ifElse('CSV',${absolute.path:equals('/dataflow/inbox/tasks/'):ifElse('JSON','')})}",false]};
  const e=await ctx.request('/parameter-contexts','POST',{revision:{version:0},component:{name:'G3B1 PRIVATE runtime-only',description:'Synthetic boundary. Export removes test values; no secrets in attributes.',parameters:Object.entries(parameters).map(([name,[value,sensitive]])=>({parameter:{name,value,sensitive}}))}});
  s.parameterContext=e.id;a.save();
  const group=await ctx.request('/process-groups/'+s.pg);await ctx.request('/process-groups/'+s.pg,'PUT',{revision:{version:group.revision.version},component:{id:s.pg,parameterContext:{id:e.id}}});
 }
 const nullable=t=>['null',t]; const fields=['externalId','studentRef','workRef','title','status','workDate','updatedAt'];
 const stringField=name=>({name,type:nullable('string'),default:null});
 const schema={type:'record',name:'LexicalEnvelopeV1',namespace:'vn.utbridora.dataflow',fields:[
  ...['schemaVersion','connectionId','runId'].map(name=>({name,type:'string'})),{name:'chunkSeq',type:'int'},{name:'chunkKey',type:'string'},{name:'ordinal',type:'int'},{name:'rawRef',type:'string'},
  {name:'locator',type:{type:'record',name:'LocatorV1',fields:[{name:'kind',type:'string'},{name:'logicalOrdinal',type:'int'},{name:'physicalStartLine',type:nullable('int'),default:null},stringField('jsonPointer')]}},
  stringField('sourceRevision'),{name:'fields',type:{type:'record',name:'LexicalFieldsV1',fields:fields.map(stringField)}},
  {name:'normalized',type:{type:'record',name:'NormalizedV1',fields:['title','status'].map(stringField)}},
  {name:'originalFields',type:{type:'map',values:nullable('string')}}]};
 ctx.save('lexical-schema.json',schema);
 await a.service('LEXICAL_READER','JsonTreeReader',{'Schema Access Strategy':'schema-text-property','Schema Text':JSON.stringify(schema)});
 await a.service('LEXICAL_WRITER','JsonRecordSetWriter',{'Schema Write Strategy':'no-schema','Schema Access Strategy':'inherit-record-schema','Output Grouping':'output-array','Pretty Print JSON':'false','Suppress Null Values':'never-suppress'});
 await a.service('PRIVATE_TLS','StandardSSLContextService',{'Truststore Filename':'#{DF_TRUSTSTORE_PATH}','Truststore Password':'#{DF_TRUSTSTORE_PASSWORD}','Truststore Type':'PKCS12','TLS Protocol':'TLS'});
 for(const id of Object.values(s.services))await a.enableService(id);
 const uuid='[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
 for(const[key,source,extension,param]of [['001','journal','csv','DF_JOURNAL_PATH'],['002','tasks','json','DF_TASKS_PATH']])
  await a.configure(p[key],{'Input Directory':'#{'+param+'}','Recurse Subdirectories':'false','File Filter':'^'+source+'-'+uuid+'\\.ready\\.'+extension+'\\z','Minimum File Age':'5 sec','Record Writer':null,'Listing Strategy':'timestamps'});
 await a.configure(p['003'],{'File to Fetch':'${absolute.path}/${filename}','Completion Strategy':'None'});
 await a.configure(p['004'],{'Delete Attributes Expression':'^(df\\.(expected|chunk|ack|http\\.response)\\..*|df\\.receipt|invokehttp\\..*|df-(run-id|connection-id|record-count|expected-chunks))$',
  'df.config.connectionId':'#{DF_CONNECTION_SELECTOR}',
  'df.config.sourceFormat':'#{DF_FORMAT_SELECTOR}','df.config.schemaVersion':'#{DF_SCHEMA_VERSION}','df.config.businessWeek':'#{DF_BUSINESS_WEEK}',
  'df.config.generation':"${filename:replaceFirst('^(journal|tasks)-',''):replaceFirst('\\.ready\\.(csv|json)$','')}",
  'df.config.correlation':"${filename:replaceFirst('^(journal|tasks)-',''):replaceFirst('\\.ready\\.(csv|json)$','')}",
  'df.stage':'RAW','df.http.retries':'0'});
 await a.configure(p['005'],{'HTTP Method':'POST','HTTP URL':'#{DF_API009_URL}','SSL Context Service':s.services.PRIVATE_TLS,'Request Content-Type':'application/octet-stream',
  'Response Generation Required':'false','Response Body Ignored':'false','Response Header Request Attributes Enabled':'false','Response Header Request Attributes Prefix':null,
  'Response Redirects Enabled':'false','Connection Timeout':'5 sec','Socket Read Timeout':'10 sec','Request Chunked Transfer-Encoding Enabled':'false',
  'Authorization':'#{DF_SERVICE_AUTH_HEADER}','X-Connection-Id':"${'df.config.connectionId'}",'X-File-Generation':"${'df.config.generation'}",'Idempotency-Key':"${'df.config.generation'}",'X-File-Name':'${filename}',
  'X-Source-Format':"${'df.config.sourceFormat'}",'X-Schema-Version':"${'df.config.schemaVersion'}",'X-Business-Week':"${'df.config.businessWeek'}",'X-Correlation-Id':"${'df.config.correlation'}"},
  {sensitiveDynamicPropertyNames:['Authorization']});
 const clear='^(df\\.(chunk|ack)\\..*|df\\.receipt|invokehttp\\..*|df\\.http\\.response\\..*)$';
 await a.configure(p['016'],{'Delete Attributes Expression':clear,'df.stage':'MANIFEST','df.http.retries':'0',
  'df.expected.runId':"${'df-run-id':replaceNull('')}",'df.expected.connectionId':"${'df-connection-id':replaceNull('')}",'df.expected.recordCount':"${'df-record-count':replaceNull('')}",'df.expected.chunkCount':"${'df-expected-chunks':replaceNull('')}"});
 for(const key of ['006','008','009'])await a.configure(p[key],{'Record Reader':s.services.LEXICAL_READER,'Record Writer':s.services.LEXICAL_WRITER});
 await a.configure(p['008'],{'Replacement Value Strategy':'record-path-value','/normalized/title':null,'/normalized/status':null,
  '/normalized/title[not(isEmpty(/fields/title))]':'trim(/fields/title)','/normalized/title[isEmpty(/fields/title)]':'/fields/title',
  '/normalized/status[not(isEmpty(/fields/status))]':'toUpperCase(/fields/status)','/normalized/status[isEmpty(/fields/status)]':'/fields/status'});
 await a.configure(p['009'],{'Records Per Split':'20'});
 await a.configure(p['010'],{'Destination':'flowfile-attribute','Return Type':'scalar','Path Not Found Behavior':'ignore','Null Value Representation':'empty string',
  'df.chunk.runId':'$[0].runId','df.chunk.connectionId':'$[0].connectionId','df.chunk.seq':'$[0].chunkSeq','df.chunk.key':'$[0].chunkKey'});
 const P=metadataPredicate();ctx.save('metadata-el.json',{VALID_METADATA:P,INVALID_METADATA:P.slice(0,-1)+':not()}'});
 await a.configure(p['017'],{'Routing Strategy':'Route to Property name','VALID_METADATA':P,'INVALID_METADATA':P.slice(0,-1)+':not()}'});
 await a.configure(p['015'],{'df.stage':'CHUNK','df.http.retries':'0'});
 for(const name of ['RAW_SEND','PREPARE_OK','VALIDATED_MANIFEST'])await a.port(name,'INPUT_PORT');
 for(const name of ['RAW_REQUEST','RAW_RESPONSE','MANIFEST_REQUEST','CHUNK_REQUEST','TRANSIENT','ERROR'])await a.port(name,'OUTPUT_PORT');
 const out=(key,rel,name)=>a.connect(key+'-'+name,a.processor(p[key]),s.ports[name],[rel]);
 const join=(from,to,rel='success')=>a.connect(from+'-'+to,a.processor(p[from]),a.processor(p[to]),[rel]);
 await join('001','003');await join('002','003');await join('003','004');await out('004','success','RAW_REQUEST');
 await a.connect('RAW_SEND-005',s.ports.RAW_SEND,a.processor(p['005']),[]);
 await out('005','Response','RAW_RESPONSE');await out('005','Retry','TRANSIENT');await out('005','Failure','TRANSIENT');await out('005','No Retry','ERROR');
 await a.connect('PREPARE_OK-016',s.ports.PREPARE_OK,a.processor(p['016']),[]);await out('016','success','MANIFEST_REQUEST');
 await a.connect('VALIDATED_MANIFEST-006',s.ports.VALIDATED_MANIFEST,a.processor(p['006']),[]);
 await join('006','008');await join('008','009');await join('009','010','splits');await join('010','017','matched');await join('017','015','VALID_METADATA');await out('015','success','CHUNK_REQUEST');
 for(const[key,rels]of Object.entries({'003':['not.found','permission.denied','failure'],'006':['failure'],'008':['failure'],'009':['failure'],'010':['failure','unmatched'],'017':['INVALID_METADATA','unmatched']}))for(const rel of rels)await out(key,rel,'ERROR');
 // Success transports with redundant content are deliberately terminated; failures never are.
 await a.configure(p['005'],{}, {autoTerminatedRelationships:['Original']});await a.configure(p['009'],{}, {autoTerminatedRelationships:['original']});
 for(const[name,output,input]of [['H-RAW-DISPATCH','RAW_REQUEST','RAW_SEND'],['H-PREPARE-GUARD','RAW_RESPONSE','PREPARE_OK'],['H-MANIFEST-GUARD','MANIFEST_REQUEST','VALIDATED_MANIFEST']]){
  const id=await a.createProcessor(name,'UpdateAttribute',s.root,{x:50,y:Object.keys(s.harness).length*120},'SYNTHETIC_BOUNDARY; manually release only after driver checks. Not exported.');
  await a.connect(output+'-HARNESS',s.ports[output],a.processor(id,s.root),[],s.root);
  await a.connect(name+'-'+input,a.processor(id,s.root),s.ports[input],['success'],s.root);
 }
 for(const name of ['CHUNK_REQUEST','TRANSIENT','ERROR']){
  const id=await a.createProcessor('H-COLLECT-'+name,'UpdateAttribute',s.root,{x:2900,y:Object.keys(s.harness).length*100},'Diagnostic collector; STOPPED until captured. ERROR is never drained.');
  await a.configure(id,{}, {autoTerminatedRelationships:['success']});await a.connect(name+'-HARNESS',s.ports[name],a.processor(id,s.root),[],s.root);
 }
 const seed=await a.createProcessor('H-SEED','GenerateFlowFile',s.root,{x:0,y:1500},'Synthetic validated Original only; not a manifest guard.');
 await a.configure(seed,{'Batch Size':'1','Custom Text':'[]','Data Format':'Text','Unique FlowFiles':'false'});
 await a.connect('H-SEED-VALIDATED',a.processor(seed,s.root),s.ports.VALIDATED_MANIFEST,['success'],s.root);
 // Ports run; processors stay STOPPED and are invoked one at a time by the driver.
 for(const port of Object.values(s.ports)){
  const route=(port.type==='INPUT_PORT'?'/input-ports/':'/output-ports/')+port.id;
  const e=await ctx.request(route);if(e.component.state!=='RUNNING')await ctx.request(route+'/run-status','PUT',{revision:{version:e.revision.version},state:'RUNNING',disconnectedNodeAcknowledged:false});
 }
 const proof=[];for(const[key,id]of Object.entries(p)){const e=await a.view(id);proof.push({key,id,state:e.component.state,validation:e.component.validationStatus,errors:e.component.validationErrors,config:e.component.config.properties,relationships:e.component.relationships});}
 // Never serialize actual sensitive property values. NiFi returns masked values; remove those too.
 for(const row of proof)delete row.config.Authorization;
 ctx.save('configuration-proof.json',proof);a.save();
 const invalid=proof.filter(x=>x.validation!=='VALID');assert.equal(invalid.length,0,JSON.stringify(invalid.map(x=>({key:x.key,errors:x.errors}))));
 return{productionProcessors:proof.length,stopped:proof.every(x=>x.state==='STOPPED'),ports:Object.keys(s.ports),services:3,guard:'HARNESS_SIMULATED_NOT_PG02'};
}
