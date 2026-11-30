const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {run,guard,assertAssessment,waitForFile}=require('./seed.cjs');
const fixture=require('./scenarios.json');
const environment={TAX_DEMO_SERVER:'00000000-0000-0000-0000-000000000001',TAX_DEMO_PASSWORD:'TEST-ONLY-NOT-A-REAL-CREDENTIAL'};
function fakeServer(){
  const records=[],files=new Map(),sessions=new Map(),keys=new Map(),writes=[];
  let sequence=0,dropUpload=false,rejectFile=false;
  const response=(value,status=200,cookie)=>new Response(status===204?null:JSON.stringify(value),{status,headers:{'Content-Type':'application/json',...(cookie?{'Set-Cookie':cookie}:{})}});
  async function fetcher(url,options){
    assert.ok(url.startsWith('http://127.0.0.1:8080/api/v1/'));
    assert.equal(options.redirect,'error');
    const route=url.slice('http://127.0.0.1:8080/api/v1'.length),method=options.method;
    const input=typeof options.body==='string'?JSON.parse(options.body):options.body;
    if(route==='/auth/csrf')return response({headerName:'X-CSRF-TOKEN',token:'test-csrf'});
    if(route==='/auth/login'){
      const token='session'+(++sequence);sessions.set(token,input.email);return response({},200,'SESSION='+token+'; HttpOnly');
    }
    const token=options.headers.Cookie.split('=')[1],email=sessions.get(token);
    assert.ok(email,'Authenticated session required');
    if(route==='/auth/logout')return response(null,204);
    if(method!=='GET')assert.equal(options.headers['X-CSRF-TOKEN'],'test-csrf');
    const org=options.headers['X-Organization-Id'];
    const key=email+'|'+method+'|'+route+'|'+options.headers['Idempotency-Key'];
    if(method!=='GET'&&keys.has(key))return response(keys.get(key));
    let value;
    if(route.startsWith('/enterprise/verifications?'))value={content:records.filter(v=>v.enterpriseOrgId===org),totalPages:1};
    else if(route==='/enterprise/verifications'&&method==='POST'){
      value={verificationId:crypto.randomUUID(),enterpriseOrgId:org,schoolOrgId:input.schoolOrgId,data:input,state:'DRAFT',version:1};records.push(value);
    }else if(route==='/files'&&method==='POST'){
      const bytes=Buffer.from(await input.get('file').arrayBuffer());
      value={fileId:crypto.randomUUID(),sha256:crypto.createHash('sha256').update(bytes).digest('hex'),scanStatus:rejectFile?'REJECTED':'CLEAN'};files.set(value.fileId,value);
    }else if(/^\/files\/.+\/metadata$/.test(route))value=files.get(route.split('/')[2]);
    else{
      const id=route.split('/')[3],v=records.find(r=>r.verificationId===id);assert.ok(v,'Existing verification');
      if(method==='GET'&&route.endsWith('/tax-check')){
        const s=fixture.cases.find(s=>v.data.contactName.endsWith(s.key));
        value={state:'COMPLETED',assessment:{provider:'mock',verdict:s.expected,taxpayerStatus:s.taxpayerStatus,lookupStatus:s.lookupStatus}};
      }else if(method==='PATCH'){
        assert.equal(v.version,input.expectedVersion,'CAS version');
        if(route.endsWith('/submit')){assert.ok(files.get(v.data.evidenceFileIds[0]).scanStatus==='CLEAN');v.state='SUBMITTED';}
        else if(route.endsWith('/decision')){assert.equal(email,fixture.school.email);assert.ok(input.decisionRef.startsWith('DEMO-'));v.state=input.decision==='APPROVE'?'APPROVED':'NEEDS_CHANGES';v.decisionRef=input.decisionRef;}
        else v.data=input.data;
        v.version++;value=v;
      }else value=v;
    }
    assert.ok(value,'Supported API request: '+route);
    if(method!=='GET'){
      writes.push(route);keys.set(key,JSON.parse(JSON.stringify(value)));
      if(route==='/files'&&dropUpload){dropUpload=false;throw Error('Network disconnected after upload commit');}
    }
    return response(value);
  }
  return {fetcher,records,files,writes,dropUpload:()=>dropUpload=true,rejectFiles:()=>rejectFile=true};
}
async function withState(work){const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'mst-seed-'));try{return await work(stateDir);}finally{fs.rmSync(stateDir,{recursive:true,force:true});}}
const options=(stateDir,server)=>({stateDir,fetcher:server.fetcher,environment,sleep:async()=>{},log:()=>{}});
test('no ownership proof means zero HTTP calls',async()=>withState(async stateDir=>{
  let calls=0;await assert.rejects(run({stateDir,environment:{},fetcher:async()=>calls++}),/owned local Docker/);assert.equal(calls,0);
}));
test('all eight workflow fixtures and replay without duplicate mutations',async()=>withState(async stateDir=>{
  const server=fakeServer();await run(options(stateDir,server));
  assert.equal(server.records.length,8);assert.equal(server.files.size,8);
  assert.deepEqual(server.records.map(v=>v.state),['SUBMITTED','SUBMITTED','SUBMITTED','SUBMITTED','SUBMITTED','NEEDS_CHANGES','APPROVED','DRAFT']);
  const writes=server.writes.length;await run(options(stateDir,server));assert.equal(server.writes.length,writes);
  const journal=fs.readFileSync(path.join(stateDir,'journal.private.json'),'utf8');
  assert.ok(!journal.includes(environment.TAX_DEMO_PASSWORD));assert.ok(!journal.includes('test-csrf'));assert.ok(!journal.includes('SESSION='));
}));
test('lost upload response resumes with persisted idempotency key',async()=>withState(async stateDir=>{
  const server=fakeServer();server.dropUpload();await assert.rejects(run(options(stateDir,server)),/disconnected/);
  await run(options(stateDir,server));assert.equal(server.records.length,8);assert.equal(server.files.size,8);
}));
test('rejected evidence cannot be submitted or approved',async()=>withState(async stateDir=>{
  const server=fakeServer();server.rejectFiles();await assert.rejects(run(options(stateDir,server)),/not CLEAN/);
  assert.equal(server.records[0].state,'DRAFT');assert.equal(server.writes.filter(x=>x.endsWith('/submit')||x.endsWith('/decision')).length,0);
}));
test('operator-edited scenario stops without overwriting it',async()=>withState(async stateDir=>{
  const server=fakeServer();await run(options(stateDir,server));server.records[0].data.address='User changed this';
  const writes=server.writes.length;await assert.rejects(run(options(stateDir,server)),/was edited/);assert.equal(server.writes.length,writes);
}));
test('journal cannot be reused on another database server',async()=>withState(async stateDir=>{
  const server=fakeServer();await run(options(stateDir,server));let calls=0;
  await assert.rejects(run({...options(stateDir,server),environment:{...environment,TAX_DEMO_SERVER:'00000000-0000-0000-0000-000000000002'},fetcher:async()=>calls++}),/different server/);assert.equal(calls,0);
}));
test('LIVE source and wrong verdict never qualify for simulated approval',()=>{
  for(const assessment of [{provider:'casso',verdict:'MATCHED_ACTIVE'},{provider:'mock',verdict:'INFO_MISMATCH'}])assert.throws(()=>assertAssessment(fixture.cases[0],{state:'COMPLETED',assessment}),/no decision applied/);
});
test('scanner timeout remains blocked',async()=>{
  let reads=0;await assert.rejects(waitForFile({request:async()=>{reads++;return {scanStatus:'PENDING'};}},'file',async()=>{}),/timeout/);assert.equal(reads,90);
});
