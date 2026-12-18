const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const repo=path.resolve(__dirname,'../..'),web=path.join(repo,'web-demo'),cfg=JSON.parse(fs.readFileSync(process.env.NEW_ACCOUNT_MATRIX_CONFIG,'utf8').replace(/^\uFEFF/,''));
const transitionsOnly=process.env.NEW_ACCOUNT_TRANSITIONS_ONLY==='true';
const port=process.env.NEW_ACCOUNT_MATRIX_PORT||'5195';
const {chromium,request}=require(path.join(web,'node_modules/@playwright/test')),base='http://127.0.0.1:'+port,out=transitionsOnly?path.join(cfg.out,'session-transitions'):cfg.out;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));fs.mkdirSync(path.join(out,'screenshots'),{recursive:true});
const results=[],failures=[],check=(condition,message)=>{if(!condition)failures.push(message);};
const save=()=>fs.writeFileSync(path.join(out,'BROWSER_RESULT.json'),JSON.stringify({recordedAt:new Date().toISOString(),status:failures.length?'FAIL':'PASS',desktopOnly:true,mockedBrowserApis:false,isolatedBackend:cfg.backend,businessWritesToDemo8080:false,scenarios:results,failures},null,2)+'\n');
async function ready(page){await page.getByTestId('workspace-navigation').waitFor();await page.waitForFunction(()=>{const s=document.querySelector('.navigation-scope-status');return s&&!s.textContent.includes('Đang kiểm tra');});try{await page.waitForLoadState('networkidle',{timeout:15000});}catch{}}
async function entries(page){const nav=page.getByTestId('workspace-navigation'),titles=[];for(const group of await nav.locator('.workspace-nav-group').all()){const toggle=group.locator('.workspace-nav-toggle');if(await toggle.getAttribute('aria-expanded')!==null){if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();titles.push(...await group.locator('.workspace-nav-item span').allTextContents());}else titles.push((await toggle.innerText()).trim());}return titles;}
async function shot(page,name){await page.screenshot({path:path.join(out,'screenshots',name+'.png'),animations:'disabled'});}
(async()=>{
 const log=fs.openSync(path.join(out,'VITE.log'),'a'),server=cp.spawn(process.execPath,[path.join(web,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',port,'--strictPort'],{cwd:web,env:{...process.env,API_PROXY_TARGET:cfg.backend},stdio:['ignore',log,log],windowsHide:true});let browser;
 try{
  for(let i=0;;i++){if(server.exitCode!==null)throw Error('Isolated Vite server stopped');try{if((await fetch(base+'/dang-nhap')).ok)break;}catch{}if(i>100)throw Error('Isolated Vite startup timeout');await sleep(200);}
  browser=await chromium.launch({headless:true});
  const anonymous=await request.newContext({baseURL:base,extraHTTPHeaders:{Origin:base}});try{
   const c=await(await anonymous.get('/api/v1/auth/csrf')).json(),login=await anonymous.post('/api/v1/auth/login',{headers:{[c.headerName]:c.token},data:{email:cfg.pendingEmail,password:cfg.password}}),apps=await anonymous.get('/api/v1/organization-applications');
   check(login.status()===401,'UNVERIFIED_REGISTRATION must not sign in');check(apps.status()===401,'UNVERIFIED_REGISTRATION must not access applications');
   const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.goto(base+'/dang-ky-to-chuc');await page.getByRole('heading',{name:'Đăng ký tổ chức',exact:true}).waitFor();await shot(page,'UNVERIFIED_REGISTRATION');await page.close();results.push({key:'UNVERIFIED_REGISTRATION',loginStatus:login.status(),applicationsStatus:apps.status(),accountCreatedBeforeProof:false});
  }finally{await anonymous.dispose();}
  for(const a of transitionsOnly?[]:cfg.scenarios){const result={key:a.key,api:{},pageErrors:[],blockedCommands:[],browserHttpErrors:[]},client=await request.newContext({baseURL:base,extraHTTPHeaders:{Origin:base}});let context;
   try{
    const c=await(await client.get('/api/v1/auth/csrf')).json(),login=await client.post('/api/v1/auth/login',{headers:{[c.headerName]:c.token},data:{email:a.email,password:cfg.password}});check(login.status()===200,a.key+' login');if(login.status()!==200)throw Error(a.key+' cannot login');
    const get=async(p,headers)=>{const r=await client.get('/api/v1'+p,{headers});let body;try{body=await r.json();}catch{}return {status:r.status(),body};};
    for(const [name,url]of Object.entries({identity:'/auth/me',grants:'/auth/me/permissions',status:'/onboarding/status',eligibility:'/partner-discovery/eligibility',capabilities:'/auth/me/navigation-school-scopes',mandates:'/organization-mandates?page=0&size=100',applications:'/organization-applications?page=0&size=100',invitations:'/organization-member-invitations/me?page=0&size=100'}))result.api[name]=await get(url);
    result.api.admin=await get('/admin/users?page=0&size=1');result.api.enterpriseDemands=await get('/enterprise/demands?page=0&size=1',{'X-Organization-Id':cfg.enterpriseId});
    result.api.roster=await get('/school/student-rosters?schoolOrgId='+cfg.schoolId+'&termCode=NEW-ACCOUNT-MATRIX',{'X-Organization-Id':cfg.schoolId});
    result.api.importJobs=await get('/school/student-imports?termId='+cfg.termId+'&page=0&size=6',{'X-Organization-Id':cfg.schoolId});
    result.api.discovery=await get('/partner-discovery?page=0&size=1');
    check(result.api.status.body.emailVerifiedForOnboarding===a.emailVerified,a.key+' email proof state');check(result.api.eligibility.body.eligible===a.emailVerified,a.key+' discovery eligibility');check(result.api.discovery.status===(a.emailVerified?200:403),a.key+' discovery guard');
    check([403,404].includes(result.api.admin.status),a.key+' must not access Admin');
    const memberRoles=result.api.identity.body.memberships.map(m=>m.role);check(a.expectedRole?memberRoles.includes(a.expectedRole):memberRoles.length===0,a.key+' membership');
    check(a.key==='ENTERPRISE_APPROVED_REPRESENTATIVE'?result.api.enterpriseDemands.status===200:[403,404].includes(result.api.enterpriseDemands.status),a.key+' enterprise scope guard');
    const hasImport=result.api.capabilities.body.some(c=>c.permissionCode==='schoolRosterImport:manage');
    if(a.hasDelegation){check(hasImport,a.key+' delegated import scope');check(result.api.importJobs.status===200,a.key+' import jobs after delegation');}
    if(a.key==='SCHOOL_MEMBER_NO_DELEGATION'){check(!hasImport,a.key+' no delegated import scope');check([403,404].includes(result.api.importJobs.status),a.key+' import denied before delegation');}
    if(a.applicationId){const app=result.api.applications.body.content.find(x=>x.id===a.applicationId);check(app?.state===a.applicationState,a.key+' application state without grants');check(result.api.grants.body.length===0,a.key+' no grant before approval');}
    context=await browser.newContext({storageState:await client.storageState(),viewport:{width:1440,height:1000}});const page=await context.newPage();
    await page.route('**/api/v1/**',async route=>{if(!['GET','HEAD'].includes(route.request().method())&&!(route.request().method()==='POST'&&new URL(route.request().url()).pathname==='/api/v1/auth/activity')){result.blockedCommands.push(route.request().method()+' '+new URL(route.request().url()).pathname);await route.abort();}else await route.continue();});
    page.on('pageerror',e=>result.pageErrors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.pathname.startsWith('/api/')&&r.status()>=400)result.browserHttpErrors.push({path:u.pathname,query:u.search,status:r.status()});});
    await page.goto(base+'/tai-khoan');await ready(page);result.visibleMenu=await entries(page);await shot(page,a.key+'-menu');
    check(!result.visibleMenu.includes('Tổng quan quản trị'),a.key+' Admin menu hidden');check(result.visibleMenu.includes('Danh sách và kích hoạt')===hasImport,a.key+' import menu matches delegated scope');
    if(!a.expectedRole)check(!result.visibleMenu.includes('Nhu cầu thực tập')&&!result.visibleMenu.includes('Tiếp nhận thực tập'),a.key+' business menu hidden before membership');
    await page.goto(base+'/onboarding');await ready(page);result.onboardingHeadings=await page.locator('main h2,main h3').allTextContents();check(await page.getByRole('button',{name:'Tạo hồ sơ tổ chức',exact:true}).count()===(a.emailVerified?1:0),a.key+' create application entry matches email proof');
    if(!a.emailVerified)check(await page.getByRole('heading',{name:'Xác thực email trước khi tạo hồ sơ',exact:true}).count()===1,a.key+' email verification instructions');
    await shot(page,a.key+'-onboarding');
    if(a.expectedRole==='SCHOOL_STAFF'){
     await page.goto(base+'/school/overview');await ready(page);result.schoolOverview={headings:await page.locator('main h2,main h3').allTextContents(),alerts:await page.locator('main [role=alert]').allTextContents()};
     if(a.hasDelegation){const nav=page.getByTestId('workspace-navigation'),group=nav.getByRole('button',{name:'Sinh viên',exact:true});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await nav.getByRole('button',{name:'Danh sách và kích hoạt',exact:true}).click();await ready(page);const select=page.getByLabel('Kỳ theo dõi',{exact:true});if(await select.count())await select.selectOption(cfg.termId);try{await page.waitForLoadState('networkidle',{timeout:15000});}catch{}result.rosterHeadings=await page.locator('main h2,main h3').allTextContents();await shot(page,a.key+'-roster');}
     else {await page.goto(base+'/school/students');await ready(page);result.directRosterWithoutDelegation={headings:await page.locator('main h2,main h3').allTextContents(),alerts:await page.locator('main [role=alert]').allTextContents(),uploadFields:await page.locator('input[type=file]:enabled').count()};await shot(page,a.key+'-direct-roster');}
    }
    check(result.pageErrors.length===0,a.key+' browser runtime errors');check(result.blockedCommands.length===0,a.key+' no browser business commands');
   }catch(e){result.error=e.message;failures.push(a.key+': '+e.message);}
   finally{if(context)await context.close();try{const c=await(await client.get('/api/v1/auth/csrf')).json();await client.post('/api/v1/auth/logout',{headers:{[c.headerName]:c.token}});}catch{}await client.dispose();results.push(result);save();console.log(JSON.stringify({key:a.key,failures:failures.filter(f=>f.startsWith(a.key)),httpDenied:result.browserHttpErrors.length}));}
  }
  // Exercise changes against an already signed-in session using real test-backend commands.
  const loginAs=async a=>{const client=await request.newContext({baseURL:base,extraHTTPHeaders:{Origin:base}});const c=await(await client.get('/api/v1/auth/csrf')).json();const r=await client.post('/api/v1/auth/login',{headers:{[c.headerName]:c.token},data:{email:a.email,password:cfg.password}});if(r.status()!==200)throw Error('Transition login '+a.key);return client;};
  const signInAgain=async(client,a)=>{const c=await(await client.get('/api/v1/auth/csrf')).json();return client.post('/api/v1/auth/login',{headers:{[c.headerName]:c.token},data:{email:a.email,password:cfg.password}});};
  const logout=async c=>{try{const x=await(await c.get('/api/v1/auth/csrf')).json();await c.post('/api/v1/auth/logout',{headers:{[x.headerName]:x.token}});}catch{}await c.dispose();};
  const invited=cfg.scenarios.find(a=>a.key==='MEMBER_INVITATION_PENDING'),inviteClient=await loginAs(invited);
  try{const list=await(await inviteClient.get('/api/v1/organization-member-invitations/me')).json(),invitation=list.content.find(i=>i.state==='PENDING'),c=await(await inviteClient.get('/api/v1/auth/csrf')).json();if(!invitation)throw Error('Pending invitation missing');
   const accept=await inviteClient.post('/api/v1/organization-member-invitations/'+invitation.id+'/accept',{headers:{[c.headerName]:c.token},data:{token:null,displayName:null,newPassword:null,expectedVersion:invitation.version}}),stale=await inviteClient.get('/api/v1/auth/me');check(accept.status()===200,'MEMBER_ACCEPTED accepts actual invitation');check(stale.status()===401,'MEMBER_ACCEPTED invalidates existing session');
   const fresh=await signInAgain(inviteClient,invited),me=await(await inviteClient.get('/api/v1/auth/me')).json();check(fresh.status()===200&&me.memberships.some(m=>m.role==='SCHOOL_STAFF'),'MEMBER_ACCEPTED fresh login sees membership');results.push({key:'MEMBER_ACCEPTED_SESSION_TRANSITION',acceptStatus:accept.status(),oldSessionStatus:stale.status(),freshLoginStatus:fresh.status(),actualIsolatedApiCommands:true});
  }finally{await logout(inviteClient);}
  const staff=cfg.scenarios.find(a=>a.key==='SCHOOL_MEMBER_NO_DELEGATION'),representative=cfg.scenarios.find(a=>a.key==='SCHOOL_APPROVED_REPRESENTATIVE'),staffClient=await loginAs(staff),ownerClient=await loginAs(representative);
  try{const me=await(await staffClient.get('/api/v1/auth/me')).json(),mandates=await(await ownerClient.get('/api/v1/organization-mandates')).json(),mandate=mandates.content.find(m=>m.organizationId===cfg.schoolId&&m.effective),c=await(await ownerClient.get('/api/v1/auth/csrf')).json();if(!mandate)throw Error('Active school mandate missing');
   const body={subjectUserId:me.userId,expectedMandateVersion:mandate.version,permissionCodes:['schoolRosterImport:manage'],profileReadFields:[],validFrom:new Date().toISOString(),validUntil:new Date(Date.now()+3600000).toISOString(),decisionRef:'SYNTHETIC-HTTP-GRANT-TRANSITION'};
   const grant=await ownerClient.post('/api/v1/school/terms/'+cfg.termId+'/root-delegations',{headers:{[c.headerName]:c.token,'Idempotency-Key':crypto.randomUUID()},data:body}),stale=await staffClient.get('/api/v1/auth/me');check(grant.status()===200,'DELEGATION_GRANTED actual root command');check(stale.status()===401,'DELEGATION_GRANTED invalidates old session');
   const fresh=await signInAgain(staffClient,staff),caps=await(await staffClient.get('/api/v1/auth/me/navigation-school-scopes')).json();check(fresh.status()===200&&caps.some(s=>s.permissionCode==='schoolRosterImport:manage'),'DELEGATION_GRANTED fresh scope');
   const ctx=await browser.newContext({storageState:await staffClient.storageState(),viewport:{width:1440,height:1000}});try{const page=await ctx.newPage();await page.goto(base+'/tai-khoan');await ready(page);const menu=await entries(page);check(menu.includes('Danh sách và kích hoạt'),'DELEGATION_GRANTED refreshed menu');await shot(page,'DELEGATION_GRANTED_AFTER_RELOGIN');
    const termResponse=await staffClient.get('/api/v1/terms?schoolOrgId='+cfg.schoolId+'&page=0&size=100'),termBody=await termResponse.json();
    await page.goto(base+'/school/students?orgId='+cfg.schoolId+'&termId='+cfg.termId);await ready(page);await sleep(800);const fields=await page.locator('input[type=file]:enabled').count(),selectors=await page.locator('main select').evaluateAll(ss=>ss.map(s=>({label:s.labels?.[0]?.textContent,value:s.value,options:[...s.options].map(o=>({value:o.value,text:o.textContent}))})));await shot(page,'DELEGATION_GRANTED_ROSTER_DETAIL');
    check(termResponse.status()===200&&termBody.content.some(t=>t.termId===cfg.termId&&t.status==='ACTIVE'),'DELEGATION_GRANTED active term visible');check(fields>0,'DELEGATION_GRANTED scoped roster upload ready');
    results.push({key:'DELEGATION_GRANTED_SESSION_TRANSITION',grantStatus:grant.status(),oldSessionStatus:stale.status(),freshLoginStatus:fresh.status(),capabilities:caps,visibleMenu:menu,actualIsolatedApiCommands:true,termReference:{status:termResponse.status(),body:termBody},rosterUi:{enabledUploadFields:fields,selectors,headings:await page.locator('main h2,main h3').allTextContents()},rosterUiReady:fields>0});}finally{await ctx.close();}
  }finally{await logout(staffClient);await logout(ownerClient);}
  save();if(failures.length)throw Error(failures.length+' matrix checks failed; see BROWSER_RESULT.json');
 }finally{
  if(browser)await browser.close();if(server.exitCode===null){if(process.platform==='win32')cp.spawnSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});else server.kill('SIGTERM');}fs.closeSync(log);
 }
})().catch(e=>{save();console.error(e.message);process.exitCode=1;});
