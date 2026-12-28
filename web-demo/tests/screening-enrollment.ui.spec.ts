import { expect, test, type Page } from '@playwright/test';
const self='11111111-1111-4111-8111-111111111111',planId='33333333-3333-4333-8333-333333333333',first='44444444-4444-4444-8444-444444444444',second='44444444-4444-4444-8444-444444444445',templateId='55555555-5555-4555-8555-555555555555';
async function fixture(page:Page,{mode='AUTO',student=true,state='INVITED',progress='AWAITING_ACCEPTANCE',create=false,planVersion=3}:{mode?:string;student?:boolean;state?:string;progress?:string;create?:boolean;planVersion?:number}={}){
 const now=Date.now(),rounds=[{roundNo:1,title:'Bài thực hành bản vẽ',method:'WRITTEN',templateId,rubric:['Đúng phương pháp']},{roundNo:2,title:'Phỏng vấn chuyên môn',method:'INTERVIEW',templateId:null,rubric:['Giải thích căn cứ']}];
 const plan={id:planId,cooperationId:self,method:'WRITTEN',progressionMode:mode,state:'PUBLISHED',version:planVersion,opensAt:new Date(now-60000).toISOString(),activityClosesAt:new Date(now+7200000).toISOString(),decisionDueAt:new Date(now+9000000).toISOString(),closesAt:new Date(now+10000000).toISOString(),templateId,rubric:rounds[0].rubric,rounds};
 let currentState=state,currentProgress=progress;
 const commands:{path:string;body:Record<string,unknown>}[]=[];
 const row=(id=first)=>({id,planId,proposalItemId:self,roundNo:id===first?1:2,planRoundNo:id===first?1:2,roundCount:2,studentUserId:student?self:second,method:id===first?'WRITTEN':'INTERVIEW',state:id===first?currentState:'CONFIRMED',latestAllowedAt:plan.decisionDueAt,version:4,planVersion:3,progressionMode:mode,progressionState:currentProgress,activityAllowed:!['ACCEPT_CHANGES','SOURCE_BLOCKED'].includes(currentProgress),capabilities:currentProgress==='ACCEPT_CHANGES'?['READ','ACCEPT_PLAN','WITHDRAW']:currentProgress==='SOURCE_BLOCKED'?['READ']:id===second?['READ','WITHDRAW']:student?['READ',currentState==='INVITED'?'RESPOND':'WITHDRAW']:['READ','MANAGE',...(currentProgress==='READY'?['ADVANCE']:[])],roundProgress:rounds.map((r,i)=>({...r,caseId:i===0?first:currentProgress==='ROUND_IN_PROGRESS'?second:null,state:i===0?currentState:currentProgress==='ROUND_IN_PROGRESS'?'CONFIRMED':'NOT_INVITED',passed:i===0&&currentState==='RESULT_PUBLISHED'}))});
 await page.route('**/api/v1/**',route=>{
  const req=route.request(),path=new URL(req.url()).pathname.replace('/api/v1','');
  if(path.startsWith('/screening/next-actions'))return route.fulfill({json:{source:'java',version:'fixture',actions:[],coverage:'Synthetic current scope'}});
  if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture'}});
  if(path==='/screening/status')return route.fulfill({json:{enabled:true,available:true}});
  if(path==='/collaboration/status'||path==='/meetings/status')return route.fulfill({json:{enabled:false}});
  if(req.method()!=='GET'){
   commands.push({path,body:req.postDataJSON()});
   if(path.endsWith('/respond')){currentState='CONFIRMED';currentProgress='ROUND_IN_PROGRESS';return route.fulfill({json:row()});}
   if(path.endsWith('/accept-plan')){currentProgress='ROUND_IN_PROGRESS';return route.fulfill({json:{id:first,nextCaseId:second}});}
   if(path.endsWith('/advance')){currentProgress='ROUND_IN_PROGRESS';return route.fulfill({json:{id:second,nextCaseId:second}});}
   return route.fulfill({json:row()});
  }
  if(path==='/screening/manage-scopes')return route.fulfill({json:{content:create?[{cooperationId:self,enterpriseOrgId:self,schoolOrgId:second,label:'Doanh nghiệp C14 · Trường C14',canManage:true,canTemplate:true,canDelegate:false}]:[],nextCursor:null}});
  if(path==='/screening/plans')return route.fulfill({json:{content:[],nextCursor:null}});
  if(path==='/screening/case-cards')return route.fulfill({json:{content:create?[]:[{case:row(),label:'Tuyển thực tập xây dựng C14'}],nextCursor:null}});
  if(path==='/screening/cases/'+first)return route.fulfill({json:row()});
  if(path==='/screening/cases/'+second)return route.fulfill({json:row(second)});
  if(path==='/screening/plans/'+planId)return route.fulfill({json:plan});
  if(path.endsWith('/template-options'))return route.fulfill({json:{content:[],nextCursor:null}});
  if(path.endsWith('/result')&&currentState==='RESULT_PUBLISHED')return route.fulfill({json:{id:templateId,screeningCaseId:first,outcome:'PASS',feedback:'Có căn cứ và phương pháp',revision:1,publishedAt:new Date(now).toISOString(),version:2,caseVersion:4,supersedesResultId:null,correctionPending:false,effectiveForDecision:false}});
  if(path.endsWith('/meeting-options'))return route.fulfill({json:{participants:[]}});
  return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
 });
 await page.goto('/tests/fixtures/screening.html'+(create?'':'?case='+first));
 return {commands,plan};
}
test('student reads all rounds and accepts plan once with current plan version',async({page})=>{
 const f=await fixture(page);const accept=page.getByRole('button',{name:'Xác nhận tham gia tuyển chọn',exact:true});await expect(accept).toBeDisabled();
 await expect(page.getByRole('region',{name:'Tiến trình các vòng tuyển chọn'}).or(page.locator('[aria-label="Tiến trình các vòng tuyển chọn"]'))).toContainText('Phỏng vấn chuyên môn');
 await page.getByRole('checkbox',{name:/Tôi đã đọc tất cả các vòng/}).check();await accept.click();
 await expect.poll(()=>f.commands.length).toBe(1);expect(f.commands[0]).toEqual({path:'/screening/cases/'+first+'/respond',body:{expectedVersion:4,decision:'ACCEPT',expectedPlanVersion:3}});
 await expect(accept).toHaveCount(0);expect(f.commands.some(c=>c.path.endsWith('attempts:start'))).toBe(false);
});
test('manager opens next round with reason without sending a second invitation',async({page})=>{
 const f=await fixture(page,{student:false,mode:'MANAGER',state:'RESULT_PUBLISHED',progress:'READY'});
 const open=page.getByRole('button',{name:'Cho tiếp tục vòng tiếp theo',exact:true});await expect(open).toBeDisabled();
 await page.getByLabel('Căn cứ cho tiếp tục',{exact:true}).fill('Đã rà soát kết quả đạt');await open.click();
 await expect.poll(()=>f.commands.length).toBe(1);expect(f.commands[0]).toEqual({path:'/screening/cases/'+first+'/advance',body:{expectedVersion:4,reasonCode:'CONTINUE_APPROVED',decisionRef:'Đã rà soát kết quả đạt'}});
 await expect(page.getByRole('button',{name:'Mở vòng 2 · Phỏng vấn',exact:true})).toBeVisible();
});
test('student follows opened round and is not asked to accept again',async({page})=>{
 const f=await fixture(page,{state:'RESULT_PUBLISHED',progress:'ROUND_IN_PROGRESS'});
 await page.getByRole('button',{name:'Mở vòng 2 · Phỏng vấn',exact:true}).click();
 await expect(page.getByRole('heading',{name:/Hồ sơ phỏng vấn · Vòng 2/})).toBeVisible();
 await expect(page.getByRole('button',{name:'Xác nhận tham gia tuyển chọn',exact:true})).toHaveCount(0);expect(f.commands).toEqual([]);
});
test('changed plan requires explicit new agreement and exposes no active chat or assessment',async({page})=>{
 const f=await fixture(page,{state:'RESULT_PUBLISHED',progress:'ACCEPT_CHANGES'});
 const accept=page.getByRole('button',{name:'Xác nhận thay đổi kế hoạch',exact:true});await expect(accept).toBeDisabled();
 await expect(page.getByText('Kế hoạch đã bổ sung yêu cầu.',{exact:false})).toBeVisible();
 await page.getByRole('checkbox',{name:/Tôi đã đọc tất cả các vòng/}).check();await accept.click();
 await expect.poll(()=>f.commands.length).toBe(1);expect(f.commands[0].body).toEqual({expectedVersion:4,expectedPlanVersion:3});
});
for(const progress of ['SOURCE_BLOCKED','FAILED','ACTIVITY_CLOSED','STOPPED'])test('blocked progression has explanation and no continue action: '+progress,async({page})=>{
 const f=await fixture(page,{student:false,mode:'MANAGER',state:'RESULT_PUBLISHED',progress});
 await expect(page.locator('[aria-label="Tham gia toàn bộ kế hoạch"]')).toBeVisible();await expect(page.getByRole('button',{name:'Cho tiếp tục vòng tiếp theo',exact:true})).toHaveCount(0);expect(f.commands).toEqual([]);
});
test('legacy plan preserves its separate round response without new checkbox',async({page})=>{
 const f=await fixture(page,{mode:'EACH_ROUND'});await expect(page.locator('[aria-label="Tham gia toàn bộ kế hoạch"]')).toHaveCount(0);
 await page.getByRole('button',{name:'Xác nhận tham gia tuyển chọn',exact:true}).click();await expect.poll(()=>f.commands.length).toBe(1);
 expect(f.commands[0].body).toEqual({expectedVersion:4,decision:'ACCEPT'});
});
test('new plan defaults to auto progression and offers a manager gate and legacy choice',async({page})=>{
 await fixture(page,{create:true,student:false});await page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();
 await page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true}).click();
 const mode=page.getByLabel('Cách mời và chuyển vòng',{exact:true});await expect(mode).toHaveValue('AUTO');await mode.selectOption('MANAGER');await expect(page.getByText('người quản lý chọn cho tiếp tục',{exact:false})).toBeVisible();await mode.selectOption('EACH_ROUND');await expect(page.getByText('Mỗi vòng gửi lời mời',{exact:false})).toBeVisible();
});
test('desktop plan journey is readable without horizontal overflow',async({page})=>{
 await page.setViewportSize({width:1440,height:1100});await fixture(page,{student:false,mode:'MANAGER',state:'RESULT_PUBLISHED',progress:'READY'});
 const journey=page.locator('[aria-label="Tham gia toàn bộ kế hoạch"]');await expect(journey).toBeVisible();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await journey.screenshot({path:'D:/HKDN-TTTV-UTH/outputs/screening-plan-enrollment-20261213/CHUYEN_VONG_KE_HOACH.png'});
});

test('plan and case read-version mismatch prevents acknowledging unseen requirements',async({page})=>{
 const f=await fixture(page,{planVersion:4});await expect(page.getByRole('checkbox',{name:/Tôi đã đọc tất cả các vòng/})).toBeDisabled();await expect(page.getByRole('button',{name:'Xác nhận tham gia tuyển chọn',exact:true})).toBeDisabled();expect(f.commands).toEqual([]);
});
