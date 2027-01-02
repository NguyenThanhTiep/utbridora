import { expect, test, type Page } from '@playwright/test';
const self='11111111-1111-4111-8111-111111111111',planId='33333333-3333-4333-8333-333333333333',caseId='44444444-4444-4444-8444-444444444444',templateId='55555555-5555-4555-8555-555555555555';
type Round={roundNo:number;title:string;method:string;templateId:string|null;rubric:string[]};
async function fixture(page:Page,{published=true,student=false,count=2,invitationNo=2}:{published?:boolean;student?:boolean;count?:number;invitationNo?:number}={}){
 const now=Date.now(),rounds:Round[]=Array.from({length:count},(_,i)=>({roundNo:i+1,title:i?'Phỏng vấn chuyên môn':'Bài thực hành bản vẽ',method:i?'INTERVIEW':'WRITTEN',templateId:i?null:templateId,rubric:[i?'Giải thích phương pháp':'Có căn cứ và đơn vị chính xác']}));
 const plan={id:planId,cooperationId:self,method:'WRITTEN',state:published?'PUBLISHED':'DRAFT',version:3,opensAt:new Date(now-60000).toISOString(),activityClosesAt:new Date(now+7200000).toISOString(),decisionDueAt:new Date(now+9000000).toISOString(),closesAt:new Date(now+10000000).toISOString(),templateId,rubric:rounds[0].rubric,rounds};
 let reviewing=false;
 const row=()=>({id:caseId,planId,proposalItemId:self,roundNo:invitationNo,planRoundNo:2,roundCount:rounds.length,studentUserId:self,method:'INTERVIEW',state:'RESULT_PUBLISHED',latestAllowedAt:plan.decisionDueAt,version:4,capabilities:['READ'],roundProgress:rounds.map((r,i)=>({...r,state:i===0&&reviewing?'RESULT_CORRECTION_PENDING':i<2?'RESULT_PUBLISHED':'NOT_INVITED',passed:i<2&&!(i===0&&reviewing)}))});
 const commands:{path:string;body:Record<string,unknown>}[]=[];
 await page.route('**/api/v1/**',route=>{
  const req=route.request(),u=new URL(req.url()),path=u.pathname.replace('/api/v1','');if(path.startsWith('/screening/next-actions'))return route.fulfill({json:{source:'java',version:'synthetic-version',actions:[],coverage:'Fixture Java rules; no LLM or business write.'}});
  if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture'}});
  if(path==='/screening/status')return route.fulfill({json:{enabled:true,available:true}});
  if(path==='/collaboration/status'||path==='/meetings/status')return route.fulfill({json:{enabled:false}});
  if(req.method()!=='GET'){
   const body=req.postDataJSON();commands.push({path,body});
   if(path.endsWith('/rounds')){rounds.push({roundNo:rounds.length+1,title:body.title,method:body.method,templateId:body.templateId,rubric:body.rubric});plan.version++;return route.fulfill({json:plan});}
   if(path.endsWith('/remove')){rounds.pop();plan.version++;return route.fulfill({json:plan});}
   return route.fulfill({json:row()});
  }
  const option={plan,capabilities:student?[]:['MANAGE'],label:'Tuyển thực tập xây dựng C14'};
  if(path==='/screening/manage-scopes')return route.fulfill({json:{content:[],nextCursor:null}});
  if(path==='/screening/plans')return route.fulfill({json:{content:student?[]:[option],nextCursor:null}});
  if(path==='/screening/case-cards')return route.fulfill({json:{content:student?[{case:row(),label:'Tuyển thực tập xây dựng C14'}]:[],nextCursor:null}});
  if(path==='/screening/plans/'+planId)return route.fulfill({json:plan});
  if(path.endsWith('/options'))return route.fulfill({json:option});
  if(path.endsWith('/template-options'))return route.fulfill({json:{content:[{id:templateId,title:'Đề thực hành khối lượng công trình',state:'PUBLISHED',version:1,durationMinutes:30,answerMode:'TEXT'}],nextCursor:null}});
  if(path.endsWith('/proposals'))return route.fulfill({json:{content:[{proposalItemId:self,version:5,label:'Hồ sơ DEMO14',latestAllowedAt:plan.closesAt,planRoundNo:2,method:'INTERVIEW'}],nextCursor:null}});
  if(path==='/screening/cases/'+caseId)return route.fulfill({json:row()});
  if(path.endsWith('/result'))return route.fulfill({json:{id:templateId,screeningCaseId:caseId,outcome:'PASS',feedback:'Đạt phỏng vấn',revision:1,publishedAt:new Date(now).toISOString(),version:2,caseVersion:4,supersedesResultId:null,correctionPending:false,effectiveForDecision:rounds.length===2&&!reviewing}});
  return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
 });
 await page.goto('/tests/fixtures/screening.html'+(student?'?case='+caseId:''));
 if(!student){await page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();await page.getByRole('button',{name:/Tuyển thực tập xây dựng C14/}).click();await page.getByRole('button',{name:'Các vòng',exact:true}).click();}
 return {commands,plan,reviewFirst:()=>{reviewing=true;}};
}
for(const published of [false,true])test(`manager appends required round with explicit published impact=${published}`,async({page})=>{
 const f=await fixture(page,{published});await page.getByRole('button',{name:'Thêm vòng tuyển chọn',exact:true}).click();
 await page.getByLabel('Tên vòng tuyển chọn',{exact:true}).fill('Trao đổi với trưởng nhóm');
 await page.getByLabel('Tiêu chí của vòng mới · mỗi dòng một tiêu chí',{exact:true}).fill('Hiểu phạm vi công việc\nCam kết thời gian phù hợp');
 const save=page.getByRole('button',{name:'Lưu vòng bắt buộc',exact:true});
 if(published){await expect(save).toBeDisabled();expect(f.commands).toEqual([]);await page.getByRole('checkbox',{name:'Tôi xác nhận bổ sung vòng bắt buộc và đã kiểm tra thời hạn còn lại.',exact:true}).check();}
 await save.click();await expect(page.getByRole('heading',{name:'Quy trình tuyển chọn · 3 vòng',exact:true})).toBeVisible();
 expect(f.commands).toEqual([{path:'/screening/plans/'+planId+'/rounds',body:{expectedVersion:3,title:'Trao đổi với trưởng nhóm',method:'INTERVIEW',templateId:null,rubric:['Hiểu phạm vi công việc','Cam kết thời gian phù hợp']}}]);
});
test('written round requires its own published template',async({page})=>{
 const f=await fixture(page,{published:false});await page.getByRole('button',{name:'Thêm vòng tuyển chọn',exact:true}).click();
 await page.getByLabel('Tên vòng tuyển chọn',{exact:true}).fill('Bài thực hành bổ sung');await page.getByLabel('Hình thức vòng mới',{exact:true}).selectOption('WRITTEN');
 await page.getByLabel('Tiêu chí của vòng mới · mỗi dòng một tiêu chí',{exact:true}).fill('Lập bảng tính đúng');
 await expect(page.getByRole('button',{name:'Lưu vòng bắt buộc',exact:true})).toBeDisabled();
 await page.getByLabel('Đề đã phát hành cho vòng mới',{exact:true}).selectOption(templateId);
 await page.getByRole('button',{name:'Lưu vòng bắt buộc',exact:true}).click();
 await expect.poll(()=>f.commands.length).toBe(1);expect(f.commands[0].body).toMatchObject({method:'WRITTEN',templateId});
});
test('invitation uses server-provided next round and does not silently restart round one',async({page})=>{
 const f=await fixture(page);await page.getByRole('button',{name:'Ứng viên',exact:true}).click();await page.getByRole('button',{name:'Mời ứng viên tuyển chọn',exact:true}).click();await page.getByLabel('Hồ sơ đủ quyền chia sẻ',{exact:true}).selectOption(self);
 await page.getByRole('button',{name:'Gửi lời mời tuyển chọn',exact:true}).click();await expect.poll(()=>f.commands.length).toBe(1);
 expect(f.commands[0].body).toMatchObject({proposalItemId:self,expectedProposalVersion:5,planVersion:3,planRoundNo:2});
});
test('published rounds cannot be removed and maximum five is explicit',async({page})=>{
 await fixture(page,{count:5});await expect(page.getByRole('button',{name:'Bỏ vòng nháp',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Thêm vòng tuyển chọn',exact:true})).toHaveCount(0);await expect(page.getByText('5 vòng đã tạo · Tối đa 5',{exact:true})).toBeVisible();
});
test('draft removes only final extra round after confirmation',async({page})=>{
 const f=await fixture(page,{published:false,count:3});await expect(page.getByRole('button',{name:'Bỏ vòng nháp',exact:true})).toHaveCount(1);
 await page.getByRole('button',{name:'Bỏ vòng nháp',exact:true}).click();const dialog=page.locator('dialog.workspace-confirm[open]');await expect(dialog).toBeVisible();expect(f.commands).toEqual([]);
 await dialog.getByRole('button',{name:'Bỏ vòng nháp',exact:true}).click();await expect(page.getByRole('heading',{name:'Quy trình tuyển chọn · 2 vòng',exact:true})).toBeVisible();expect(f.commands[0].path).toBe('/screening/plans/'+planId+'/rounds/3/remove');
});
test('student distinguishes passing one round from passing the whole process',async({page},info)=>{
 await page.setViewportSize({width:1440,height:1100});const f=await fixture(page,{student:true,count:3});
 await expect(page.getByRole('heading',{name:'Hồ sơ phỏng vấn · Vòng 2 / 3 · Lần mời 2',exact:true})).toBeVisible();
 const progress=page.getByRole('region',{name:'Tiến trình các vòng tuyển chọn'});await expect(progress).toContainText('Vòng 3');await expect(progress).toContainText('Chưa mời');
 await expect(page.getByText('Đã đạt vòng này. Chưa đủ điều kiện tiếp nhận: kiểm tra các vòng còn lại và hiệu lực nguồn.',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Thêm vòng tuyển chọn',exact:true})).toHaveCount(0);expect(f.commands).toEqual([]);
 await page.screenshot({path:info.outputPath('student-round-progress.png'),fullPage:true});
});
test('discarding an unsaved extra round restores all its fields without a command',async({page})=>{
 const f=await fixture(page,{published:false});await page.getByRole('button',{name:'Thêm vòng tuyển chọn',exact:true}).click();
 await page.getByLabel('Tên vòng tuyển chọn',{exact:true}).fill('Nháp chưa lưu');await page.getByLabel('Hình thức vòng mới',{exact:true}).selectOption('WRITTEN');
 await page.getByLabel('Đề đã phát hành cho vòng mới',{exact:true}).selectOption(templateId);
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Bỏ thay đổi chưa lưu',exact:true}).click();await page.locator('dialog.workspace-confirm[open]').getByRole('button',{name:'Bỏ thay đổi',exact:true}).click();await page.getByRole('button',{name:'Thêm vòng tuyển chọn',exact:true}).click();
 await expect(page.getByLabel('Tên vòng tuyển chọn',{exact:true})).toHaveValue('');await expect(page.getByLabel('Hình thức vòng mới',{exact:true})).toHaveValue('INTERVIEW');
 await expect(page.getByRole('button',{name:'Lưu vòng bắt buộc',exact:true})).toBeDisabled();expect(f.commands).toEqual([]);
});

for(const mode of ['append','review'] as const)test(`student revalidates cached acceptance readiness after ${mode} without case version change`,async({page})=>{
 const f=await fixture(page,{student:true,count:2});await expect(page.getByText('Kết quả đang đủ điều kiện cho bước quyết định tiếp nhận.',{exact:true})).toBeVisible();
 if(mode==='append')f.plan.rounds.push({roundNo:3,title:'Vòng bổ sung',method:'INTERVIEW',templateId:null,rubric:['Trao đổi công việc']});else f.reviewFirst();
 await expect(page.getByText('Đã đạt vòng này. Chưa đủ điều kiện tiếp nhận: kiểm tra các vòng còn lại và hiệu lực nguồn.',{exact:true})).toBeVisible();
 await expect(page.getByText('Kết quả đang đủ điều kiện cho bước quyết định tiếp nhận.',{exact:true})).toHaveCount(0);expect(f.commands).toEqual([]);
});

test('SC-12 re-invitation number never replaces the actual plan round in accessible case labels',async({page})=>{const f=await fixture(page,{student:true,invitationNo:7}),card=page.locator('.screening-case-sidebar').getByRole('button',{name:/Bài tự luận\/thực hành|Phỏng vấn/});await expect(card).toHaveAttribute('aria-label',/· Vòng 2 ·/);await expect(card).not.toHaveAttribute('aria-label',/· Vòng 7 ·/);await expect(card).toContainText('Vòng 2 / 2');await page.getByRole('button',{name:'Đóng chi tiết hồ sơ tuyển chọn',exact:true}).click();await card.click();await expect(page.getByRole('heading',{name:/Hồ sơ phỏng vấn · Vòng 2 \/ 2 · Lần mời 7/})).toBeVisible();expect(f.commands).toEqual([]);});
