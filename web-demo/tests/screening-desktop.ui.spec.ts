import {test,expect,type Page} from '@playwright/test';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const enterprise='22222222-2222-4222-8222-222222222222',school='33333333-3333-4333-8333-333333333333',templateId=id(99);
async function setup(page:Page,opts:{references?:boolean;count?:number;bad?:'cooperation'|'enterprise'|'school'|'missing'|'failed';hold?:boolean}={}){
  const calls:{path:string;method:string;body:unknown}[]=[],errors:string[]=[],now=Date.now(),scopes=Array.from({length:opts.count||3},(_,i)=>({cooperationId:id(i+1),enterpriseOrgId:enterprise,schoolOrgId:school,label:'Công ty Kiểm nghiệm · Đại học Cần Thơ · Đợt '+id(i+1).slice(-8),canManage:true,canTemplate:true,canDelegate:true}));
  let active=0,maxActive=0,titleSuffix='';let release=()=>{};const gate=opts.hold?new Promise<void>(resolve=>release=resolve):Promise.resolve();
  const plans=scopes.map((scope,i)=>({plan:{id:id(i+20),cooperationId:scope.cooperationId,method:'INTERVIEW',state:i===1?'PUBLISHED':'DRAFT',version:1,opensAt:new Date(now+3600000).toISOString(),activityClosesAt:new Date(now+7200000).toISOString(),decisionDueAt:new Date(now+10800000).toISOString(),closesAt:new Date(now+14400000).toISOString(),templateId:null,rubric:['Có minh chứng'],rounds:[{roundNo:1,title:'Phỏng vấn chuyên môn',method:'INTERVIEW',templateId:null,rubric:['Diễn giải số liệu']}],progressionMode:'MANAGER'},capabilities:['MANAGE','INTERVIEW','ASSESS','DELEGATE'],label:scope.label}));
  const titles=['Thực tập kiểm soát chất lượng','Thực tập quan trắc môi trường','Thực tập phân tích mẫu'];
  const templates=[{id:templateId,title:'Đề phân tích mẫu có minh chứng',state:'PUBLISHED',version:2,durationMinutes:45,answerMode:'TEXT',instructions:'Mô tả quy trình và đối chiếu sai số.',criteria:['Có căn cứ','Có đơn vị đo'],enterpriseOrgId:enterprise,schoolOrgId:school}];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname.slice('/api/v1'.length);calls.push({path,method:req.method(),body:req.method()==='GET'?null:req.postDataJSON()});
    if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'synthetic'}});
    if(path==='/screening/status')return route.fulfill({json:{enabled:true,available:true}});
    if(path==='/screening/manage-scopes')return route.fulfill({json:{content:scopes,nextCursor:null}});
    if(path.startsWith('/screening/manage-scopes/')&&path.endsWith('/template-options'))return route.fulfill({json:{content:templates,nextCursor:null}});
    if(path==='/screening/plans')return route.fulfill({json:{content:plans,nextCursor:null}});
    if(path==='/screening/case-cards')return route.fulfill({json:{content:[],nextCursor:null}});
    if(path.startsWith('/screening/next-actions'))return route.fulfill({json:{source:'java',version:'fixture',actions:[],coverage:'Dữ liệu mô phỏng theo phạm vi.'}});
    if(path.startsWith('/enterprise/cooperations/')){
      const scope=scopes.find(s=>path.endsWith('/'+s.cooperationId))!;active++;maxActive=Math.max(active,maxActive);await gate;active--;
      if(opts.bad==='failed')return route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}});
      const index=scopes.indexOf(scope),cooperation={...scope};
      if(opts.bad==='cooperation')cooperation.cooperationId=id(999);
      if(opts.bad==='enterprise')cooperation.enterpriseOrgId=id(999);
      if(opts.bad==='school')cooperation.schoolOrgId=id(999);
      return route.fulfill({json:{cooperation,demand:{data:{title:opts.bad==='missing'?'':(opts.bad?'WRONG_SCOPE_SECRET':titles[index%3]+titleSuffix),schoolOrgId:school,required:{dateRange:{startDate:'2027-01-11',endDate:'2027-04-04'}}}}}});
    }
    if(path.endsWith('/template-options')||path.startsWith('/screening/templates?'))return route.fulfill({json:{content:templates,nextCursor:null}});
    if(path==='/screening/templates')return route.fulfill({json:{content:templates,nextCursor:null}});
    if(path==='/screening/templates/'+templateId)return route.fulfill({json:templates[0]});
    if(path.endsWith('/options'))return route.fulfill({json:plans.find(p=>path.includes('/'+p.plan.id+'/'))});
    if(path.endsWith('/proposals'))return route.fulfill({json:{content:[],nextCursor:null}});
    if(path.endsWith('/delegation-context'))return route.fulfill({json:{enterpriseName:'Công ty Kiểm nghiệm',schoolName:'Đại học Cần Thơ',termCode:'2026-2027-HK1',allowedCapabilities:['MANAGE','ASSESS','INTERVIEW'],members:[],assignments:[],nextMemberCursor:null,nextAssignmentCursor:null}});
    return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
  });
  await page.goto('/tests/fixtures/screening-desktop.html'+(opts.references===false?'':'?references=1'));
  await page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();
  await expect(page.getByRole('complementary',{name:'Danh sách kế hoạch tuyển chọn'})).toBeVisible();
  return {calls,errors,plans,release,max:()=>maxActive,title:(suffix:string)=>{titleSuffix=suffix;}};
}
const picker=(page:Page)=>page.getByRole('complementary',{name:'Danh sách kế hoạch tuyển chọn'});
test('desktop screening shows real demand names and structured cards with secondary references',async({page},info)=>{
  const f=await setup(page);await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Thực tập kiểm soát chất lượng');
  await expect(picker(page)).not.toContainText('Đợt 00000001');await expect(picker(page)).toContainText('Hợp tác #00000001');
  const boxes=await page.locator('.screening-plan-workbench').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' '));expect(boxes).toHaveLength(2);
  await picker(page).getByRole('button',{name:/Thực tập kiểm soát chất lượng/}).click();
  await expect(page.getByRole('region',{name:'Chi tiết kế hoạch tuyển chọn'})).toBeVisible();
  await expect(page.getByRole('region',{name:'Chi tiết kế hoạch tuyển chọn'})).toContainText('Thực tập kiểm soát chất lượng');
  expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);
  await page.screenshot({path:info.outputPath('SCREENING_PLANS_DESKTOP.png'),fullPage:true});
});
test('desktop screening search and status filters operate on loaded plans without writes',async({page})=>{
  const f=await setup(page);await expect(picker(page).locator('.screening-plan-card-title').first()).toContainText('Thực tập');
  await picker(page).locator('.screening-plan-card').nth(1).click();await expect(picker(page).locator('.screening-plan-card-title').nth(1)).toHaveText('Thực tập quan trắc môi trường');await page.getByLabel('Tìm kế hoạch',{exact:true}).fill('quan trắc');await expect(picker(page).locator('.screening-plan-card')).toHaveCount(1);
  await page.getByLabel('Trạng thái kế hoạch',{exact:true}).selectOption('DRAFT');await expect(picker(page)).toContainText('Không có kế hoạch khớp bộ lọc');
  await page.getByRole('button',{name:'Xóa bộ lọc kế hoạch'}).click();await expect(picker(page).locator('.screening-plan-card')).toHaveCount(3);
  expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);
});
for(const bad of ['cooperation','enterprise','school','missing','failed']as const)test(`desktop screening rejects mismatched or unavailable name source ${bad}`,async({page})=>{
  const f=await setup(page,{bad});await expect.poll(()=>f.calls.filter(c=>c.path.startsWith('/enterprise/cooperations/')).length).toBe(1);
  await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Đại học Cần Thơ');await expect(page.getByText('WRONG_SCOPE_SECRET')).toHaveCount(0);expect(f.errors).toEqual([]);
});
test('desktop screening does not probe cooperation reads without the existing grant',async({page})=>{
  const f=await setup(page,{references:false});await expect(picker(page).locator('.screening-plan-card')).toHaveCount(3);
  expect(f.calls.filter(c=>c.path.startsWith('/enterprise/cooperations/'))).toEqual([]);await expect(picker(page)).not.toContainText('Đợt 00000001');expect(f.errors).toEqual([]);
});
test('desktop screening loads only selected reference once and keeps all selection IDs',async({page})=>{
  const f=await setup(page,{count:7,hold:true});await expect.poll(()=>f.max()).toBe(1);expect(f.calls.filter(c=>c.path.startsWith('/enterprise/cooperations/'))).toHaveLength(1);f.release();await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Thực tập kiểm soát chất lượng');await picker(page).locator('.screening-plan-card').nth(1).click();await expect(picker(page).locator('.screening-plan-card-title').nth(1)).toHaveText('Thực tập quan trắc môi trường');await picker(page).locator('.screening-plan-card').first().click();expect(f.calls.filter(c=>c.path.startsWith('/enterprise/cooperations/'))).toHaveLength(2);
  expect(f.max()).toBe(1);await expect(picker(page).locator('.screening-plan-card')).toHaveCount(7);expect(f.errors).toEqual([]);
});
test('desktop screening discards late name responses after grant loss',async({page})=>{
  const f=await setup(page,{hold:true});await expect.poll(()=>f.max()).toBe(1);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('test-screening-grants',{detail:[]})));f.release();
  await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Đại học Cần Thơ');await expect(picker(page)).not.toContainText('Thực tập kiểm soát chất lượng');expect(f.errors).toEqual([]);
});
test('desktop screening reload refreshes presentation names and never sends a command',async({page})=>{
  const f=await setup(page);await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Thực tập kiểm soát chất lượng');f.title(' đã cập nhật');
  await page.getByRole('button',{name:'Tải lại tuyển chọn'}).click();await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Thực tập kiểm soát chất lượng đã cập nhật');
  expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);
});
test('desktop screening template library has named status cards and keeps published content read-only',async({page},info)=>{
  const f=await setup(page);await page.getByRole('button',{name:'Đề tự luận/thực hành',exact:true}).click();
  await page.getByRole('button',{name:'Đề phân tích mẫu có minh chứng · Đã công bố',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Tên đề',exact:true})).toHaveCount(0);await expect(page.getByRole('article',{name:'Nội dung đề đã phát hành'})).toContainText('Mô tả quy trình và đối chiếu sai số.');await expect(page.getByRole('button',{name:'Sao chép thành đề mới'})).toBeEnabled();
  expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);await page.screenshot({path:info.outputPath('SCREENING_TEMPLATES_DESKTOP.png'),fullPage:true});
});
test('desktop screening selecting a plan synchronizes the known create scope and keeps its IDs',async({page})=>{
  const f=await setup(page);await picker(page).locator('.screening-plan-card').nth(1).click();await expect(picker(page).locator('.screening-plan-card-title').nth(1)).toHaveText('Thực tập quan trắc môi trường');
  const tools=page.locator('details.screening-create-tools');await tools.locator(':scope > summary').click();
  await expect(page.getByRole('combobox',{name:'Phạm vi tạo kế hoạch/đề',exact:true})).toHaveValue(f.plans[1].plan.cooperationId);
  expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);
});
test.describe('desktop screening fact timezone',()=>{
  test.use({timezoneId:'America/Los_Angeles'});
  test('desktop screening date facts explicitly use Vietnam time across browser timezones',async({page})=>{
    const f=await setup(page);await expect(picker(page).locator('.screening-plan-card-title').first()).toContainText('Thực tập');await picker(page).getByRole('button',{name:/Thực tập kiểm soát chất lượng/}).click();
    const facts=page.getByRole('region',{name:'Chi tiết kế hoạch tuyển chọn'}).locator('.ws-date-facts');
    await expect(facts).toContainText('Giờ Việt Nam');await expect(facts.locator('time').first()).toHaveAttribute('datetime',f.plans[0].plan.opensAt);
    const text=await facts.locator('time').first().innerText(),date=new Date(f.plans[0].plan.opensAt);
    const hour=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',hourCycle:'h23'}).formatToParts(date).find(p=>p.type==='hour')!.value;
    expect(text).toContain(' · '+hour+':');expect(f.errors).toEqual([]);
  });
});

test('desktop drawer keeps plan draft on Escape and reopen and traps focus',async({page},info)=>{
 const f=await setup(page);const trigger=page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true});await trigger.click();
 const dialog=page.getByRole('dialog',{name:'Tạo kế hoạch tuyển chọn',exact:true});await expect(dialog).toBeVisible();
 const rubric=dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true});await rubric.fill('Bản soạn cần giữ lại');
 await dialog.getByRole('button',{name:'Thu gọn, giữ bản soạn',exact:true}).focus();await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();
 await trigger.click();await expect(rubric).toHaveValue('Bản soạn cần giữ lại');
 const first=dialog.getByRole('button',{name:'Thu gọn biểu mẫu, giữ bản soạn'}),last=dialog.getByRole('button',{name:'Bỏ bản soạn này'});await last.focus();await page.keyboard.press('Tab');await expect(first).toBeFocused();
 await first.focus();await page.keyboard.press('Shift+Tab');await expect(last).toBeFocused();
 await last.click();const confirm=page.getByRole('dialog',{name:'Bỏ bản soạn này?'});await expect(confirm).toBeVisible();await page.keyboard.press('Escape');await expect(confirm).not.toBeVisible();await expect(dialog).toBeVisible();await expect(rubric).toHaveValue('Bản soạn cần giữ lại');
 expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);await page.screenshot({path:info.outputPath('PLAN_DRAWER_DESKTOP.png')});
});
test('desktop AI drawer scrolls independently and keeps heading and footer in viewport',async({page},info)=>{
 const f=await setup(page);await page.getByRole('button',{name:'Tạo kế hoạch bằng AI',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Tạo kế hoạch bằng AI',exact:true});
 await dialog.getByLabel('Số vòng AI',{exact:true}).fill('5');const body=dialog.locator('.screening-editor-body');
 const m=await body.evaluate(n=>({height:n.clientHeight,scroll:n.scrollHeight}));expect(m.scroll).toBeGreaterThan(m.height);const before=await page.evaluate(()=>window.scrollY);await body.evaluate(n=>n.scrollTop=n.scrollHeight);expect(await body.evaluate(n=>n.scrollTop)).toBeGreaterThan(100);expect(await page.evaluate(()=>window.scrollY)).toBe(before);
 const heading=await dialog.locator('.screening-editor-heading').boundingBox(),footer=await dialog.locator('.screening-editor-footer').boundingBox();expect(heading!.y).toBeGreaterThanOrEqual(0);expect(footer!.y+footer!.height).toBeLessThanOrEqual(1000);
 await page.screenshot({path:info.outputPath('AI_DRAWER_SCROLL_DESKTOP.png')});expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);
});
test('desktop pending drawer exposes same-command retry and blocks collapse until resolved',async({page})=>{
 const f=await setup(page);let posts=0;const sends:{key:string|undefined;body:string|null}[]=[];
 await page.route('**/api/v1/screening/plans',async route=>{if(route.request().method()==='GET')return route.fallback();posts++;sends.push({key:route.request().headers()['idempotency-key'],body:route.request().postData()});return route.fulfill({status:posts===1?503:409,json:{errorCode:posts===1?'DEPENDENCY_UNAVAILABLE':'SCREENING_PLAN_CHANGED'}});});
 await page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Tạo kế hoạch tuyển chọn',exact:true});await dialog.getByRole('button',{name:'Tạo kế hoạch',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Thử lại thao tác tuyển chọn'})).toBeVisible();await expect(dialog.getByRole('button',{name:'Thu gọn, giữ bản soạn',exact:true})).toBeEnabled();await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(page.getByRole('button',{name:'Thử lại thao tác tuyển chọn',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Thử lại thao tác tuyển chọn',exact:true}).click();await expect(page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true})).toBeEnabled();expect(sends).toHaveLength(2);expect(sends[1]).toEqual(sends[0]);expect(f.errors).toEqual([]);
});

test('SC-X per-resource discard keeps the other AI plan draft and sends no business command',async({page})=>{
 const f=await setup(page);await page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true}).click();let dialog=page.getByRole('dialog',{name:'Tạo kế hoạch tuyển chọn',exact:true});await dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true}).fill('Nháp thủ công cần bỏ riêng');await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Tạo kế hoạch bằng AI',exact:true}).click();const ai=page.getByRole('dialog',{name:'Tạo kế hoạch bằng AI',exact:true});await ai.getByLabel('Số vòng AI',{exact:true}).fill('2');await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true}).click();await dialog.getByRole('button',{name:'Bỏ bản soạn này',exact:true}).click();await page.locator('dialog.workspace-confirm[open]').getByRole('button',{name:'Bỏ bản soạn này',exact:true}).click();await expect(dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true})).not.toHaveValue('Nháp thủ công cần bỏ riêng');await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Tạo kế hoạch bằng AI',exact:true}).click();await expect(ai.getByLabel('Số vòng AI',{exact:true})).toHaveValue('2');expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);
});
for(const viewport of [{width:1366,height:768},{width:1440,height:900},{width:1920,height:1080}])test('SC-04 compact two-column form and visible primary action '+viewport.width,async({page},info)=>{
 await page.setViewportSize(viewport);const f=await setup(page);await page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Tạo kế hoạch tuyển chọn',exact:true}),fieldset=dialog.locator('form > fieldset');await expect(fieldset).toBeVisible();const methodBox=await dialog.getByLabel('Hình thức tuyển chọn',{exact:true}).boundingBox(),openBox=await dialog.getByLabel('Mở hoạt động',{exact:true}).boundingBox();expect(Math.abs(methodBox!.y-openBox!.y)).toBeLessThan(2);expect(openBox!.x).toBeGreaterThan(methodBox!.x+methodBox!.width);
 const body=dialog.locator('.screening-editor-body'),save=dialog.getByRole('button',{name:'Tạo kế hoạch',exact:true});await body.evaluate(n=>n.scrollTop=n.scrollHeight);const box=await save.boundingBox();expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(viewport.height);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await dialog.getByLabel('Hạn quyết định',{exact:true}).fill('2000-01-01T12:00');await expect(dialog.getByLabel('Hạn quyết định',{exact:true})).toHaveAttribute('aria-invalid','true');await expect(dialog.getByText('Hạn quyết định phải cách hạn hoạt động ít nhất 30 phút.',{exact:true})).toBeVisible();await expect(save).toBeDisabled();expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);await page.screenshot({path:info.outputPath('PLAN_FORM_'+viewport.width+'.png')});
});

test('SC-04 manual plan creates once with canonical dates and scoped readback',async({page})=>{
 const f=await setup(page),writes:{path:string;body:Record<string,any>}[]=[];await page.route('**/api/v1/screening/plans',async route=>{if(route.request().method()==='GET')return route.fallback();const body=route.request().postDataJSON();writes.push({path:new URL(route.request().url()).pathname,body});const plan={...structuredClone(f.plans[0].plan),...body,id:id(100),version:1,state:'DRAFT',rounds:[{roundNo:1,title:'Vòng 1',method:body.method,templateId:null,rubric:body.rubric}]};f.plans.push({plan,capabilities:['MANAGE'],label:'Kế hoạch mới đã lưu'});return route.fulfill({status:201,json:plan});});
 await page.getByRole('button',{name:'Tạo kế hoạch tuyển chọn',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Tạo kế hoạch tuyển chọn',exact:true});await dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true}).fill('Bằng chứng thực hiện\nDiễn giải số liệu');expect(writes).toEqual([]);await dialog.getByRole('button',{name:'Tạo kế hoạch',exact:true}).dblclick();await expect.poll(()=>writes.length).toBe(1);expect(writes[0].body).toMatchObject({cooperationId:f.plans[0].plan.cooperationId,method:'INTERVIEW',progressionMode:'AUTO',templateId:null,rubric:['Bằng chứng thực hiện','Diễn giải số liệu']});expect(Date.parse(writes[0].body.decisionDueAt)-Date.parse(writes[0].body.activityClosesAt)).toBeGreaterThanOrEqual(30*60000);await expect.poll(()=>f.calls.some(c=>c.path==='/screening/plans/'+id(100)+'/options')).toBe(true);await page.getByRole('button',{name:'Các vòng',exact:true}).click();await expect(page.getByRole('region',{name:'Các vòng bắt buộc của kế hoạch'})).toContainText('Diễn giải số liệu');expect(f.errors).toEqual([]);
});
test('SC-09 publish and close retain plan ID version and explicit confirmation',async({page})=>{
 const f=await setup(page),plan=f.plans[0].plan,writes:{path:string;body:Record<string,any>}[]=[];await page.route('**/api/v1/screening/plans/*/publish',async route=>{writes.push({path:new URL(route.request().url()).pathname,body:route.request().postDataJSON()});plan.state='PUBLISHED';plan.version++;return route.fulfill({json:plan});});await page.route('**/api/v1/screening/plans/*/close',async route=>{writes.push({path:new URL(route.request().url()).pathname,body:route.request().postDataJSON()});plan.state='CANCELLED';plan.version++;return route.fulfill({json:plan});});
 await picker(page).getByRole('button',{name:/Thực tập kiểm soát chất lượng/}).click();await page.getByRole('button',{name:'Phát hành hoặc đóng kế hoạch',exact:true}).click();let dialog=page.getByRole('dialog',{name:'Phát hành hoặc đóng kế hoạch',exact:true});await expect(dialog.getByRole('button',{name:'Phát hành kế hoạch',exact:true})).toBeDisabled();expect(writes).toEqual([]);await dialog.getByLabel('Căn cứ phát hành/đóng',{exact:true}).fill('DEMO-R2-PUBLISH');await dialog.getByRole('button',{name:'Phát hành kế hoạch',exact:true}).click();await expect.poll(()=>writes.length).toBe(1);expect(writes[0]).toEqual({path:'/api/v1/screening/plans/'+plan.id+'/publish',body:{expectedVersion:1,reasonCode:'PLAN_PUBLISHED',decisionRef:'DEMO-R2-PUBLISH'}});await page.keyboard.press('Escape');await page.getByRole('button',{name:'Phát hành hoặc đóng kế hoạch',exact:true}).click();await dialog.getByLabel('Căn cứ phát hành/đóng',{exact:true}).fill('DEMO-R2-CLOSE');await dialog.getByRole('button',{name:'Đóng kế hoạch',exact:true}).click();await expect(page.locator('dialog.workspace-confirm[open]')).toContainText('Các vòng chưa hoàn tất');expect(writes).toHaveLength(1);await page.locator('dialog.workspace-confirm[open]').getByRole('button',{name:'Xác nhận đóng kế hoạch',exact:true}).click();await expect.poll(()=>writes.length).toBe(2);expect(writes[1]).toEqual({path:'/api/v1/screening/plans/'+plan.id+'/close',body:{expectedVersion:2,reasonCode:'MANUAL_CLOSE',decisionRef:'DEMO-R2-CLOSE'}});await expect(page.getByRole('region',{name:'Chi tiết kế hoạch tuyển chọn'})).toContainText('Đã hủy');expect(f.errors).toEqual([]);
});
test('SC-08 plan delegation grants and revokes only the selected member and version',async({page})=>{
 const f=await setup(page),plan=f.plans[0].plan,writes:{path:string;body:Record<string,any>}[]=[],assignments:Record<string,any>[]=[];await page.route('**/api/v1/screening/plans/*/delegation-context',route=>route.fulfill({json:{enterpriseName:'Công ty Kiểm nghiệm',schoolName:'Đại học Cần Thơ',termCode:'2026-2027-HK1',allowedCapabilities:['MANAGE','INTERVIEW','ASSESS'],delegationFrom:new Date(Date.now()-3600000).toISOString(),delegationUntil:plan.closesAt,members:[{userId:id(40),label:'Nhân sự thử R2',displayName:'Nhân sự thử R2'}],assignments,nextMemberCursor:null,nextAssignmentCursor:null}}));await page.route('**/api/v1/screening/plans/*/assignments',async route=>{const body=route.request().postDataJSON();writes.push({path:new URL(route.request().url()).pathname,body});const a={...body,id:id(41),active:true,version:1,displayName:'Nhân sự thử R2'};assignments.push(a);return route.fulfill({status:201,json:a});});await page.route('**/api/v1/screening/assignments/*/revoke',async route=>{writes.push({path:new URL(route.request().url()).pathname,body:route.request().postDataJSON()});assignments[0].active=false;assignments[0].version++;return route.fulfill({json:assignments[0]});});
 await picker(page).getByRole('button',{name:/Thực tập kiểm soát chất lượng/}).click();await page.getByRole('button',{name:'Phân công',exact:true}).click();await page.getByRole('button',{name:'Phân công người phụ trách',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Phân công người phụ trách',exact:true});await dialog.getByLabel('Thành viên nhận phân công',{exact:true}).selectOption(id(40));await dialog.getByLabel('Căn cứ phân công/thu hồi',{exact:true}).fill('R2-GRANT');await dialog.getByRole('button',{name:'Cấp phân công',exact:true}).click();await expect.poll(()=>writes.length).toBe(1);expect(writes[0].body).toMatchObject({userId:id(40),capabilities:['INTERVIEW','ASSESS'],decisionRef:'R2-GRANT'});await expect(dialog).toContainText('Còn phân công');await dialog.getByLabel('Căn cứ phân công/thu hồi',{exact:true}).fill('R2-REVOKE');await dialog.getByRole('button',{name:'Thu hồi phân công Nhân sự thử R2',exact:true}).click();expect(writes).toHaveLength(1);await page.locator('dialog.workspace-confirm[open]').getByRole('button',{name:'Xác nhận thu hồi phân công',exact:true}).click();await expect.poll(()=>writes.length).toBe(2);expect(writes[1]).toEqual({path:'/api/v1/screening/assignments/'+id(41)+'/revoke',body:{expectedVersion:1,reasonCode:'REVOKED',decisionRef:'R2-REVOKE'}});await expect(dialog).toContainText('Đã thu hồi');expect(f.errors).toEqual([]);
});
test('SC-11 template create edit publish read-only and copy preserve content and versions',async({page})=>{
 const f=await setup(page),writes:{path:string;method:string;body:Record<string,any>}[]=[],templates:Record<string,any>[]=[];await page.route('**/api/v1/screening/templates**',async route=>{const req=route.request(),path=new URL(req.url()).pathname;if(req.method()==='GET')return route.fulfill({json:{content:templates,nextCursor:null}});const body=req.postDataJSON();writes.push({path,method:req.method(),body});if(path.endsWith('/publish')){templates[0].state='PUBLISHED';templates[0].version++;}else if(req.method()==='POST')templates.unshift({...body,id:id(101),version:1,state:'DRAFT'});else templates[0]={...templates[0],...body,version:templates[0].version+1};return route.fulfill({status:req.method()==='POST'&&!path.endsWith('/publish')?201:200,json:templates[0]});});
 await page.getByRole('button',{name:'Đề tự luận/thực hành',exact:true}).click();await page.getByRole('button',{name:'Đề mới',exact:true}).click();const dialog=page.locator('dialog.screening-editor-dialog[open]');await dialog.getByLabel('Tên đề',{exact:true}).fill('Đề thử nghiệm R2');await dialog.getByLabel('Hướng dẫn và yêu cầu',{exact:true}).fill('Trình bày quy trình và minh chứng.');await dialog.getByLabel('Tiêu chí của đề, mỗi dòng một tiêu chí',{exact:true}).fill('Có căn cứ\nĐúng đơn vị đo');await dialog.getByLabel('Dạng bài nộp',{exact:true}).selectOption('URL');expect(writes).toEqual([]);await dialog.getByRole('button',{name:'Lưu đề nháp',exact:true}).click();await expect.poll(()=>writes.length).toBe(1);expect(writes[0].body).toMatchObject({title:'Đề thử nghiệm R2',enterpriseOrgId:enterprise,schoolOrgId:school,answerMode:'URL',criteria:['Có căn cứ','Đúng đơn vị đo']});await dialog.getByLabel('Tên đề',{exact:true}).fill('Đề thử nghiệm R2 đã sửa');await dialog.getByRole('button',{name:'Lưu đề nháp',exact:true}).click();await expect.poll(()=>writes.length).toBe(2);expect(writes[1]).toMatchObject({method:'PUT',path:'/api/v1/screening/templates/'+id(101),body:{expectedVersion:1,title:'Đề thử nghiệm R2 đã sửa'}});await dialog.getByLabel('Căn cứ phát hành đề',{exact:true}).fill('R2-TEMPLATE-PUBLISH');await dialog.getByRole('button',{name:'Phát hành đề',exact:true}).click();await expect.poll(()=>writes.length).toBe(3);expect(writes[2].body).toEqual({expectedVersion:2,reasonCode:'TEMPLATE_PUBLISHED',decisionRef:'R2-TEMPLATE-PUBLISH'});await expect(dialog.getByRole('article',{name:'Nội dung đề đã phát hành'})).toContainText('Đề thử nghiệm R2 đã sửa');await expect(dialog.getByLabel('Tên đề',{exact:true})).toHaveCount(0);await dialog.getByRole('button',{name:'Sao chép thành đề mới',exact:true}).click();await expect(dialog.getByLabel('Tên đề',{exact:true})).toHaveValue('Đề thử nghiệm R2 đã sửa (bản mới)');expect(writes).toHaveLength(3);expect(f.errors).toEqual([]);
});

for(const timezoneId of ['Asia/Ho_Chi_Minh','America/Los_Angeles'])test.describe('SC-04 exact edit round-trip '+timezoneId,()=>{
 test.use({timezoneId});
 test('SC-04 editing only rubric preserves every original Instant '+timezoneId,async({page})=>{
  const f=await setup(page),plan=f.plans[0].plan;
  Object.assign(plan,{opensAt:'2030-01-31T16:59:37.123Z',activityClosesAt:'2030-01-31T18:00:41.456Z',decisionDueAt:'2030-01-31T18:31:42.789Z',closesAt:'2030-02-01T00:01:43.987Z'});
  const dates={opensAt:plan.opensAt,activityClosesAt:plan.activityClosesAt,decisionDueAt:plan.decisionDueAt,closesAt:plan.closesAt},writes:Record<string,any>[]=[];
  await page.route('**/api/v1/screening/plans/'+plan.id,async route=>{expect(route.request().method()).toBe('PUT');const body=route.request().postDataJSON();writes.push(body);Object.assign(plan,body,{version:plan.version+1});return route.fulfill({json:plan});});
  await picker(page).locator('.screening-plan-card').first().click();await page.getByRole('button',{name:'Sửa kế hoạch nháp đã lưu',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Sửa kế hoạch nháp đã lưu',exact:true});await dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true}).fill('Chỉ sửa tiêu chí, giữ nguyên thời gian');await dialog.getByRole('button',{name:'Lưu kế hoạch nháp',exact:true}).click();await expect.poll(()=>writes.length).toBe(1);expect(writes[0]).toMatchObject({...dates,expectedVersion:1,rubric:['Chỉ sửa tiêu chí, giữ nguyên thời gian']});await expect(dialog.getByRole('button',{name:'Lưu kế hoạch nháp',exact:true})).toBeDisabled();expect(f.errors).toEqual([]);
 });
});
test('SC-04 stale version keeps the manual draft and never automatically resends',async({page})=>{
 const f=await setup(page),plan=f.plans[0].plan,writes:Record<string,any>[]=[];await page.route('**/api/v1/screening/plans/'+plan.id,async route=>{writes.push(route.request().postDataJSON());return route.fulfill({status:409,json:{errorCode:'VERSION_CONFLICT'}});});
 await picker(page).locator('.screening-plan-card').first().click();await page.getByRole('button',{name:'Sửa kế hoạch nháp đã lưu',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Sửa kế hoạch nháp đã lưu',exact:true});await dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true}).fill('Bản soạn cần đối chiếu khi xung đột');await dialog.getByRole('button',{name:'Lưu kế hoạch nháp',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Hồ sơ hoặc thời hạn đã thay đổi');await expect(dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true})).toHaveValue('Bản soạn cần đối chiếu khi xung đột');await page.keyboard.press('Escape');await page.getByRole('button',{name:'Sửa kế hoạch nháp đã lưu',exact:true}).click();await expect(dialog.getByLabel('Tiêu chí đánh giá, mỗi dòng một tiêu chí',{exact:true})).toHaveValue('Bản soạn cần đối chiếu khi xung đột');expect(writes).toHaveLength(1);expect(writes[0].expectedVersion).toBe(1);expect(f.errors).toEqual([]);
});

test('SC-X denied name lookup clears previously cached demand names with stale grant props',async({page})=>{const f=await setup(page);await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Thực tập kiểm soát chất lượng');let deniedReads=0;await page.route('**/api/v1/enterprise/cooperations/'+f.plans[1].plan.cooperationId,route=>{deniedReads++;return route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}});});await picker(page).locator('.screening-plan-card').nth(1).click();await expect.poll(()=>deniedReads).toBe(1);await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Đại học Cần Thơ');await expect(picker(page)).not.toContainText('Thực tập kiểm soát chất lượng');await picker(page).locator('.screening-plan-card').first().click();await expect(picker(page).locator('.screening-plan-card-title').first()).toHaveText('Đại học Cần Thơ');expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);});

test.describe('SC-08 authorized member label and time',()=>{test.use({timezoneId:'America/Los_Angeles'});test('SC-08 existing assignment reuses authorized member label and Vietnam deadline without writes',async({page})=>{const f=await setup(page);await page.route('**/api/v1/screening/plans/*/delegation-context',route=>route.fulfill({json:{members:[{userId:id(40),label:'Nhân sự có nhãn nguồn'}],assignments:[{id:id(41),userId:id(40),active:true,version:2,capabilities:['INTERVIEW'],effectiveUntil:'2027-01-31T23:30:41.123Z'}],allowedCapabilities:['INTERVIEW']}}));await picker(page).locator('.screening-plan-card').first().click();await page.getByRole('button',{name:'Phân công',exact:true}).click();await page.getByRole('button',{name:'Phân công người phụ trách',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Phân công người phụ trách',exact:true});await expect(dialog.getByRole('strong').filter({hasText:'Nhân sự có nhãn nguồn'})).toBeVisible();await expect(dialog).toContainText('01/02/2027 · 06:30:41 (giờ Việt Nam)');await expect(dialog.getByRole('button',{name:'Thu hồi phân công Nhân sự có nhãn nguồn',exact:true})).toBeDisabled();expect(f.calls.filter(c=>c.method!=='GET')).toEqual([]);expect(f.errors).toEqual([]);});});
