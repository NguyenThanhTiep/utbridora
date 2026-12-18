// Run through run-tax-demo.cmd: Docker/server ownership is checked before this process starts.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {pdf}=require('./helpers.cjs');
const fixture=require('./scenarios.json');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const fixtureHash=digest(JSON.stringify(fixture));
const marker=s=>'MÔ PHỎNG MST 20261130 / '+s.key;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function guard(environment){
  if(!/^[a-f0-9-]{36}$/.test(environment.TAX_DEMO_SERVER||'')||!environment.TAX_DEMO_PASSWORD)throw Error('Use run-tax-demo.cmd apply with the owned local Docker demo.');
}
function matches(s,v){
  return v.enterpriseOrgId===s.org.id&&v.schoolOrgId===fixture.school.id&&v.data?.schoolOrgId===fixture.school.id&&v.data.contactName===marker(s)&&v.data.registrationCode===s.code&&v.data.registeredName===s.name&&v.data.address===s.address;
}
function assertAssessment(s,a){
  if(a.state!=='COMPLETED'||a.assessment?.provider!=='mock'||a.assessment.verdict!==s.expected||s.taxpayerStatus&&a.assessment.taxpayerStatus!==s.taxpayerStatus||s.lookupStatus&&a.assessment.lookupStatus!==s.lookupStatus)throw Error('Unexpected MOCK assessment for '+s.key+'; no decision applied.');
}
async function waitForFile(c,id,sleep=pause){
  for(let i=0;i<90;i++){
    const f=await c.request('/files/'+id+'/metadata');
    if(f.scanStatus==='CLEAN')return f;
    if(['REJECTED','INFECTED','ERROR'].includes(f.scanStatus))throw Error('Evidence is not CLEAN; submission blocked.');
    await sleep(1000);
  }
  throw Error('Scanner timeout; retain journal and retry later.');
}
async function waitForAssessment(c,id,sleep=pause){
  for(let i=0;i<90;i++){
    const a=await c.request('/school/verifications/'+id+'/tax-check','GET',undefined,fixture.school.id);
    if(a.state==='COMPLETED')return a;
    if(a.state==='FAILED')throw Error('Tax worker failed; retain journal.');
    await sleep(1000);
  }
  throw Error('MOCK worker timeout; retain journal and retry later.');
}
async function run({environment=process.env,fetcher=fetch,stateDir='/state',sleep=pause,log=console.log}={}){
  guard(environment);
  fs.mkdirSync(stateDir,{recursive:true});
  // A crash leaves the lock in place deliberately: never race two seed processes.
  const lock=path.join(stateDir,'seed.lock');
  let lockFd;
  try{lockFd=fs.openSync(lock,'wx',0o600);}catch{throw Error('Seed is already running or left a lock. See the recovery instructions.');}
  const journalFile=path.join(stateDir,'journal.private.json');
  const clients=new Map();
  let journal;
  try{
    journal=fs.existsSync(journalFile)?JSON.parse(fs.readFileSync(journalFile,'utf8')):{server:environment.TAX_DEMO_SERVER,fixtureHash,cases:{},operations:{}};
    if(journal.server!==environment.TAX_DEMO_SERVER||journal.fixtureHash!==fixtureHash)throw Error('Journal belongs to a different server/fixture; refusing to reuse it.');
    const save=()=>{
      const temporary=journalFile+'.tmp';
      fs.writeFileSync(temporary,JSON.stringify(journal,null,2)+'\n',{mode:0o600});
      fs.renameSync(temporary,journalFile);
    };
    class Client{
      constructor(email){this.email=email;this.cookies=new Map();this.csrf=null;}
      async request(url,method='GET',body,org){
        if(!/^\/(auth|enterprise|school|files)(\/|$)/.test(url)||url.includes('..'))throw Error('Invalid seed API path.');
        const headers={Origin:'http://localhost:8080'};
        if(org)headers['X-Organization-Id']=org;
        if(method!=='GET'){
          if(!this.csrf)this.csrf=await this.request('/auth/csrf');
          headers[this.csrf.headerName]=this.csrf.token;
          // Login/logout keys are ephemeral; journals must never fingerprint a password.
          if(url.startsWith('/auth/'))headers['Idempotency-Key']=crypto.randomUUID();
          else{
            const fingerprint=body instanceof FormData?digest(JSON.stringify(await Promise.all([...body].map(async([k,v])=>[k,typeof v==='string'?v:{name:v.name,sha256:digest(Buffer.from(await v.arrayBuffer()))}])))):digest(JSON.stringify(body??null));
            const scope=body instanceof FormData?body.get('resourceId'):(org??'SELF');
            const name=this.email+'|'+scope+'|'+method+'|'+url;
            const previous=journal.operations[name];
            if(previous&&previous.fingerprint!==fingerprint)throw Error('Pending operation payload changed; inspect the journal instead of creating duplicate data.');
            const operation=previous??{key:crypto.randomUUID(),fingerprint};
            journal.operations[name]=operation;save();headers['Idempotency-Key']=operation.key;
          }
        }
        headers.Cookie=[...this.cookies].map(([k,v])=>k+'='+v).join('; ');
        if(body!==undefined&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
        const response=await fetcher('http://127.0.0.1:8080/api/v1'+url,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(35000)});
        for(const cookie of response.headers.getSetCookie()){const pair=cookie.split(';')[0],i=pair.indexOf('=');this.cookies.set(pair.slice(0,i),pair.slice(i+1));}
        const value=response.status===204?null:await response.json().catch(()=>null);
        if(!response.ok)throw Error(method+' '+url.split('?')[0]+' returned '+response.status+'; no automatic retry of a mutation.');
        return value;
      }
    }
    async function client(email){
      if(clients.has(email))return clients.get(email);
      const c=new Client(email);
      await c.request('/auth/login','POST',{email,password:environment.TAX_DEMO_PASSWORD});
      c.csrf=null;c.csrf=await c.request('/auth/csrf');clients.set(email,c);return c;
    }
    const reviewer=await client(fixture.school.email);
    for(const s of fixture.cases){
      const owner=await client(s.org.email),org=s.org.id;
      const j=journal.cases[s.key]??={};save();
      let v;
      if(j.verificationId)v=await owner.request('/enterprise/verifications/'+j.verificationId,'GET',undefined,org);
      else{
        // Adopt the already-created local fixtures, including the original November 30 demo.
        const candidates=[];
        for(let page=0;page<100;page++){
          const rows=await owner.request('/enterprise/verifications?size=100&page='+page,'GET',undefined,org);
          candidates.push(...rows.content.filter(x=>x.data?.contactName===marker(s)));
          if(page+1>=rows.totalPages)break;
          if(page===99)throw Error('Too many verification pages; stop instead of assuming no existing fixture.');
        }
        if(candidates.length>1)throw Error('Duplicate scenario markers; manual review required.');
        v=candidates[0];
      }
      if(v&&!matches(s,v))throw Error('Existing scenario was edited; preserving it and stopping: '+s.key);
      if(!v)v=await owner.request('/enterprise/verifications','POST',{schoolOrgId:fixture.school.id,previousVerificationId:null,registrationCode:s.code,registeredName:s.name,address:s.address,contactName:marker(s),contactEmail:s.org.email,contactPhone:'0900000000',evidenceFileIds:[]},org);
      j.verificationId=v.verificationId;save();
      if(v.data.evidenceFileIds.length>1)throw Error('Unexpected evidence set; preserving the existing record.');
      j.fileId??=v.data.evidenceFileIds[0];
      if(!j.fileId){
        if(v.state!=='DRAFT')throw Error('Submitted record has no demo evidence; do not overwrite.');
        const form=new FormData();form.set('resourceType','ENTERPRISE_VERIFICATION');form.set('resourceId',v.verificationId);form.set('purpose','VERIFICATION');form.set('file',new Blob([pdf(s)],{type:'application/pdf'}),'DEMO-NOT-LEGAL-'+s.key+'.pdf');
        const uploaded=await owner.request('/files','POST',form);j.fileId=uploaded.fileId;save();
      }
      const file=await waitForFile(owner,j.fileId,sleep);
      // Only accept this fixture's synthetic PDF, never silently adopt arbitrary evidence.
      if(file.sha256!==digest(pdf(s)))throw Error('Evidence bytes differ from the synthetic fixture; no changes applied.');
      if(!v.data.evidenceFileIds.includes(j.fileId)){
        if(v.state!=='DRAFT')throw Error('Only drafts may receive fixture evidence.');
        v=await owner.request('/enterprise/verifications/'+v.verificationId,'PATCH',{expectedVersion:v.version,data:{...v.data,evidenceFileIds:[j.fileId]}},org);
      }
      const expectedState=s.finalState??'SUBMITTED';
      if(expectedState==='DRAFT'){
        if(v.state!=='DRAFT')throw Error('Demo draft was submitted by a user; preserving it.');
      }else{
        if(!['DRAFT','SUBMITTED',expectedState].includes(v.state))throw Error('Demo record has another decision; preserving it.');
        if(v.state==='DRAFT')v=await owner.request('/enterprise/verifications/'+v.verificationId+'/submit','PATCH',{expectedVersion:v.version},org);
        const assessment=await waitForAssessment(reviewer,v.verificationId,sleep);assertAssessment(s,assessment);
        if(s.decision&&v.state==='SUBMITTED')v=await reviewer.request('/school/verifications/'+v.verificationId+'/decision','PATCH',{expectedVersion:v.version,decision:s.decision,reasonCode:s.decision==='REQUEST_INFO'?'ADDITIONAL_INFO_REQUIRED':null,decisionRef:'DEMO-MST-20261130-'+s.key,missingFields:s.decision==='REQUEST_INFO'?['registeredName']:[]},fixture.school.id);
        j.verdict=assessment.assessment.verdict;
      }
      if(v.state!==expectedState)throw Error('Unexpected final workflow state: '+s.key);
      if(s.decision&&v.decisionRef!=='DEMO-MST-20261130-'+s.key)throw Error('Existing decision has another reference; preserving it.');
      j.state=v.state;j.complete=true;save();log(s.key+' '+v.state+' '+(j.verdict??'NOT_SUBMITTED'));
    }
    journal.status='EIGHT_SYNTHETIC_MOCK_CASES_READY';save();
    return journal.status;
  }finally{
    for(const c of clients.values()){try{await c.request('/auth/logout','POST');}catch{}}
    fs.closeSync(lockFd);fs.unlinkSync(lock);
  }
}
if(require.main===module){
  if(process.argv[2]!=='--apply'){console.log('Plan only: use run-tax-demo.cmd apply. No network request made.');}
  else run().then(console.log).catch(error=>{console.error(error.message);process.exitCode=1;});
}
module.exports={run,guard,matches,assertAssessment,waitForFile,fixtureHash};
