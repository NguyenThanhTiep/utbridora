import {expect,test} from '@playwright/test';
const org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const user={userId:'fixture-user',email:'fixture@example.test',displayName:'Synthetic HR',memberships:[{role:'ENTERPRISE',organizationId:org}]};
const opted=process.env.VITE_ASSISTANT_QA_DEADLINE==='true';
test('Assistant dev QA deadline is scoped and retains input on timeout with manual retry',async({page})=>{
 await page.addInitScript(()=>{
  const original=window.setTimeout.bind(window);
  window.setTimeout=((fn:TimerHandler,ms?:number,...args:unknown[])=>original(fn,ms===30_000||ms===55_000?ms*.05:ms,...args)) as typeof window.setTimeout;
 });
 await page.route('**/api/v1/**',route=>route.fulfill({json:{content:[],totalPages:0}}));
 await page.route('**/api/v1/auth/me',route=>route.fulfill({json:user}));
 await page.route('**/api/v1/auth/me/permissions',route=>route.fulfill({json:[{role:'ENTERPRISE',organizationId:org,permissions:['cooperation:enterprise:create']}]}));
 await page.route('**/api/v1/cooperation/organizations',route=>route.fulfill({json:[{id:org,name:'Synthetic enterprise',type:'ENTERPRISE'}]}));
 await page.route('**/api/v1/auth/csrf',route=>route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture-csrf'}}));
 let calls=0;
 await page.route('**/api/v1/assistant/chat',async route=>{
  const n=++calls;
  if(n===2)await new Promise(r=>setTimeout(r,2000));
  if(n===3&&opted)await new Promise(r=>setTimeout(r,3400));
  try {await route.fulfill({json:{reply:'MODEL MOCK',mode:'mock',intent:'document_qa',confidence:0,actions:[],alternatives:[],suggestions:[],v02:{contractVersion:'0.2',modelMode:'MOCK',status:'ok',resetContext:true,sources:[{documentId:'TRIAL-PDF',version:'1',page:n===1?2:n===2?3:4}]}}});}
  catch { /* browser may abort a deliberately late routed request */ }
 });
 await page.goto('/enterprise/overview?orgId='+org);
 await page.getByRole('button',{name:'Mở trợ lý UTBridora'}).click();
 const input=page.getByRole('textbox',{name:'Câu hỏi cho trợ lý'}),send=page.getByRole('button',{name:'Gửi câu hỏi',exact:true}),log=page.getByRole('log',{name:'Cuộc trò chuyện'});
 const sources=log.getByRole('list',{name:'Nguồn tài liệu thử nghiệm'});
 await input.fill('prior');await send.click();await expect(sources).toContainText('trang 2');
 await input.fill('second');await send.click();await expect(sources).toHaveCount(0);
 if(opted){await expect(sources).toContainText('trang 3');await input.fill('third retained');await send.click();await expect(sources).toHaveCount(0);await expect(input).toHaveValue('third retained',{timeout:6000});}
 else await expect(input).toHaveValue('second',{timeout:5000});
 await expect(sources).toHaveCount(0);
 const before=calls;await page.waitForTimeout(900);expect(calls).toBe(before);
 await send.click();await expect(sources).toContainText('trang 4');await expect(input).toHaveValue('');expect(calls).toBe(before+1);
});
