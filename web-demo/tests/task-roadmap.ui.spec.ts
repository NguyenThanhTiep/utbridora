import {test,expect,type Page} from '@playwright/test';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const members=Array.from({length:5},(_,n)=>({caseId:id(n+20),displayLabel:'Sinh viên '+(n+1),activeTasks:n,revisionTasks:0,overdueTasks:0,weightedLoad:n*2}));
const phases=Array.from({length:6},(_,i)=>({name:['Phân tích và thiết kế','Cơ sở dữ liệu và phân quyền','Quản lý sản phẩm','Giỏ hàng và đơn hàng','Báo cáo và kiểm thử','Triển khai và nghiệm thu'][i],goal:'Chuẩn bị kết quả có căn cứ cho mốc '+(i+1),fromWeek:i*2+1,toWeek:i*2+2,deliverable:'Tài liệu và minh chứng của mốc '+(i+1),criteria:'Đối chiếu yêu cầu và ghi kết quả kiểm thử'}));
export async function fixture(page:Page){
  const state={calls:[] as {path:string;body:any}[],writes:[] as {key:string;body:string}[],saved:[] as {taskId:string;title:string}[],fallback:false,denied:false,hold:false,release:()=>{},malformed:false};
  let release:()=>void=()=>{};let waiting=Promise.resolve();const stored=new Map<string,unknown>();
  state.release=()=>release();
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.replace('/api/v1','');
    if(!['127.0.0.1','localhost'].includes(url.hostname))throw Error('External network prohibited');
    if(!url.pathname.startsWith('/api/v1/'))return route.continue();
    const payload=req.postDataJSON();let body:unknown={};
    if(p==='/auth/csrf')body={headerName:'X-CSRF-TOKEN',token:'synthetic'};
    else if(p==='/t3/mock-saved')body=state.saved;
    else if(p.startsWith('/t3/tasks/')){
      if(state.denied)return route.fulfill({status:403,json:{error:{code:'ACCESS_DENIED',message:'Denied'}}});
      const task=state.saved.find(t=>p.endsWith(t.taskId));if(!task)throw Error('Unknown saved task');
      body={...task,groupId:id(7),assignments:[{assignmentId:id(200)}]};
    }
    else if(p.endsWith('/ai-roadmap-context'))body={groupId:id(7),window:{startDate:'2027-01-01',endDate:'2027-06-01'},members};
    else if(p.endsWith('/ai-roadmap-draft')){
      state.calls.push({path:p,body:payload});if(state.hold){waiting=new Promise(resolve=>release=resolve);await waiting;}
      body={groupId:id(7),mode:state.fallback?'fallback':'gemini',modelUsed:'synthetic',notice:state.fallback?'Khung nội bộ để nhập tay; cần bổ sung mục tiêu.':null,window:{startDate:payload.startDate,endDate:'2027-03-25'},framework:{name:'Lộ trình website bán hàng',goal:payload.goal,phases}};
    }else if(p.endsWith('/ai-task-plan/validate')){if(state.denied)return route.fulfill({status:403,json:{error:{code:'ACCESS_DENIED',message:'Access denied'}}});body={groupId:id(7)};}
    else if(p.endsWith('/ai-task-plan/commit')){
      const key=req.headers()['idempotency-key'];state.writes.push({key,body:req.postData()!});
      if(!stored.has(key)){const tasks=payload.tasks.map((t:any,n:number)=>({...t,taskId:id(100+state.saved.length+n),assignments:t.caseIds.map((caseId:string)=>({caseId}))}));state.saved.push(...tasks);stored.set(key,{groupId:id(7),createdCount:tasks.length,tasks});}
      body=stored.get(key);
    }else if(p.endsWith('/ai-task-plan')){
      state.calls.push({path:p,body:payload});if(state.hold){waiting=new Promise(resolve=>release=resolve);await waiting;}
      if(state.malformed)return route.fulfill({status:503,json:{error:{code:'DEPENDENCY_UNAVAILABLE',message:'Unavailable'}}});
      const due=payload.phaseEnd||'2027-01-14';
      body={groupId:id(7),mode:state.fallback?'fallback':'gemini',modelUsed:'synthetic',canCommit:true,privacySummary:'Ẩn danh trước xử lý',notice:state.fallback?'Gợi ý nội bộ; tiếp tục nhập tay.':null,termEndDate:'2027-06-01',members,
        tasks:[0,1,2].map(n=>({draftId:'draft-'+n,title:['Đặc tả yêu cầu','Chuẩn bị minh chứng','Kiểm tra kết quả'][n],description:'Mục tiêu: đối chiếu yêu cầu. Sản phẩm: tài liệu có căn cứ. Tiêu chí: kiểm tra đầy đủ nguồn.',priority:'NORMAL',dueAt:due+'T10:00:00Z',assignees:[members[n]],reason:'Theo tải công việc; chưa có dữ liệu chuyên môn',warnings:[],checklist:['Đọc yêu cầu','Ghi nguồn'],dependencies:['Đối chiếu với Mentor trước khi tiếp tục']}))};
    }else if(p.endsWith('/mentor-next-actions/resolve')){
      if(state.denied)return route.fulfill({status:409,json:{error:{code:'AI_CONTEXT_CHANGED',message:'Changed'}}});
      body={key:url.searchParams.get('key'),label:'Xem nhiệm vụ đã giao',reason:'Đã lưu',missing:[],allowed:true,taskId:id(100),assignmentId:id(200),version:'v1'};
    }else if(p.endsWith('/mentor-next-actions'))body={groupId:id(7),source:'java',coverage:'Chỉ nhóm và hồ sơ được phép; tối đa 20 nhiệm vụ trong trang đầu.',actions:[
      {key:'TASK:'+id(100),label:'Xem nhiệm vụ đã giao',reason:'Nhiệm vụ đã được xác nhận; mở đúng nhiệm vụ.',missing:[],allowed:true,taskId:id(100),assignmentId:null,version:'v1'},
      {key:'REVIEW:'+id(200),label:'Xem bài nộp chờ nhận xét',reason:'Cần kiểm tra quyền theo hồ sơ.',missing:['Bản nộp hoặc quyền đã thay đổi'],allowed:false,taskId:id(100),assignmentId:id(200),version:'v1'},
    ]};else throw Error('Unmocked API '+p);
    await route.fulfill({json:body});
  });
  await page.goto('/tests/fixtures/task-roadmap.html');return state;
}
export async function setupRoadmap(page:Page){
  await page.getByRole('button',{name:'Lập lộ trình thực tập',exact:true}).click();await page.getByRole('button',{name:'Đọc nhóm phụ trách',exact:true}).click();
  await page.getByLabel('Mục tiêu thực tập',{exact:true}).fill('Nhóm 5 sinh viên hoàn thành sản phẩm có kiểm thử');
  await page.getByLabel('Dự án hoặc yêu cầu công việc',{exact:true}).fill('Website quản lý bán hàng');
  await page.getByLabel('Công nghệ hoặc kỹ năng (nếu có)',{exact:true}).fill('Spring Boot, React, MySQL');
  await page.getByLabel('Số tuần',{exact:true}).fill('12');
}
export async function framework(page:Page){await setupRoadmap(page);await page.getByRole('button',{name:'Tạo khung lộ trình bằng AI',exact:true}).click();await page.getByRole('button',{name:'Áp dụng khung vào phiên',exact:true}).click();}
export async function detail(page:Page){await page.getByRole('button',{name:'Tạo nhiệm vụ cho giai đoạn đã chọn',exact:true}).click();await expect(page.getByRole('button',{name:'Thêm gợi ý 1',exact:true})).toBeVisible();}
export async function add(page:Page,n=1){await page.getByRole('button',{name:'Thêm gợi ý '+n,exact:true}).click();await expect(page.getByRole('button',{name:new RegExp('^(Đã thêm gợi ý |Thêm gợi ý )'+n+'$')})).toBeDisabled();}

test('framework generates once; phase request excludes other phases and preview has zero business writes',async({page})=>{
  const s=await fixture(page);await framework(page);expect(s.calls).toHaveLength(1);expect(s.writes).toHaveLength(0);
  await page.getByLabel('Giai đoạn đang chuẩn bị').selectOption('1');await detail(page);
  expect(s.calls).toHaveLength(2);expect(s.calls[1].body.phaseStart).toBe('2027-01-15');expect(s.calls[1].body.phaseEnd).toBe('2027-01-28');
  expect(s.calls[1].body.rawText).toContain(phases[1].name);expect(s.calls[1].body.rawText).not.toContain(phases[5].name);expect(s.writes).toHaveLength(0);
});
test('manual assignee edits survive rebalance with no extra AI request',async({page})=>{
  const s=await fixture(page);await framework(page);await detail(page);await add(page);
  await page.getByRole('button',{name:/Sinh viên 5.*việc chưa xong/}).click();
  await page.getByRole('button',{name:'Cân bằng tải',exact:true}).click();
  await expect(page.getByRole('button',{name:/Sinh viên 5.*việc chưa xong/})).toHaveAttribute('aria-pressed','true');expect(s.calls).toHaveLength(2);expect(s.writes).toHaveLength(0);
});
test('partial assignment keeps unchecked draft and supports another phase then login reload',async({page})=>{
  const s=await fixture(page);await framework(page);await detail(page);await add(page,1);await add(page,2);
  const cards=page.locator('.ai-draft-card');await cards.nth(1).getByRole('checkbox').uncheck();
  await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();await expect(page.getByText('Đã tạo thành công 1 nhiệm vụ vào Bảng công việc.',{exact:true})).toBeVisible();
  await expect(cards).toHaveCount(1);expect(s.saved).toHaveLength(1);
  await page.getByLabel('Giai đoạn đang chuẩn bị').selectOption('1');await detail(page);await add(page);await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();
  await expect.poll(()=>s.saved.length).toBe(2);expect(s.writes[0].key).not.toBe(s.writes[1].key);
  await page.getByLabel('Giai đoạn đang chuẩn bị').selectOption('0');await expect(cards).toHaveCount(1);
  await page.getByRole('button',{name:'Đăng nhập lại mô phỏng',exact:true}).click();await expect(page.getByLabel('Giai đoạn đang chuẩn bị')).toHaveCount(0);
  await page.getByRole('button',{name:'Đọc nhiệm vụ đã lưu mô phỏng',exact:true}).click();await expect(page.getByRole('region',{name:'Nhiệm vụ sau đăng nhập'}).locator('p')).toHaveCount(2);expect(s.saved).toHaveLength(2);
});
test('collapse and cancelled navigation preserve manual task edits',async({page})=>{
  await fixture(page);await framework(page);await detail(page);await add(page);await page.getByLabel('Tiêu đề nhiệm vụ',{exact:true}).fill('Bản sửa của Mentor');
  await page.getByRole('button',{name:'Thu gọn trợ lý',exact:true}).click();await page.getByRole('button',{name:'Mở trợ lý',exact:true}).click();await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toHaveValue('Bản sửa của Mentor');
  page.once('dialog',d=>d.dismiss());const allowed=await page.evaluate(()=>window.dispatchEvent(new Event('demand-before-leave',{cancelable:true})));expect(allowed).toBe(false);await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toHaveValue('Bản sửa của Mentor');
});
test('invalid weeks and insufficient placement range prevent provider calls',async({page})=>{
  const s=await fixture(page);await setupRoadmap(page);await page.getByLabel('Số tuần',{exact:true}).fill('13');await expect(page.getByText('Chọn thời lượng từ 2 đến 12 tuần.',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Tạo khung lộ trình bằng AI'})).toBeDisabled();
  await page.getByLabel('Số tuần',{exact:true}).fill('12');await page.getByLabel('Ngày bắt đầu lộ trình',{exact:true}).fill('2027-05-01');await expect(page.getByRole('button',{name:'Tạo khung lộ trình bằng AI'})).toBeDisabled();expect(s.calls).toHaveLength(0);
});
test('fallback and failed regeneration retain draft and identify session-only fields',async({page})=>{
  const s=await fixture(page);s.fallback=true;await framework(page);const roadmap=page.getByRole('region',{name:'Lộ trình thực tập',exact:true});await expect(roadmap).toContainText('Nguồn: AI UTBridora.');await expect(roadmap).toContainText('Khung nội bộ để nhập tay; cần bổ sung mục tiêu.');await detail(page);await add(page);await page.getByLabel('Tiêu đề nhiệm vụ',{exact:true}).fill('Giữ dữ liệu này');s.malformed=true;
  await page.getByRole('button',{name:'Tạo nhiệm vụ cho giai đoạn đã chọn',exact:true}).click();await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toHaveValue('Giữ dữ liệu này');
  await expect(page.getByText(/Chỉ tham khảo trong phiên · Checklist/)).toBeVisible();expect(s.writes).toHaveLength(0);
});
test('old phase response cannot populate another phase or overwrite edits',async({page})=>{
  const s=await fixture(page);await framework(page);s.hold=true;await page.getByRole('button',{name:'Tạo nhiệm vụ cho giai đoạn đã chọn',exact:true}).click();await expect.poll(()=>s.calls.length).toBe(2);
  await page.getByLabel('Giai đoạn đang chuẩn bị').selectOption('1');s.release();await expect(page.getByRole('button',{name:'Thêm gợi ý 1',exact:true})).toHaveCount(0);expect(s.writes).toHaveLength(0);
});
test('AI06 rechecks exact target and blocked F01 action: zero LLM and zero business writes',async({page})=>{
  const s=await fixture(page);await page.getByRole('button',{name:'Cập nhật gợi ý từ nhóm',exact:true}).click();await expect(page.getByRole('button',{name:'Xem bài nộp chờ nhận xét',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Xem nhiệm vụ đã giao',exact:true}).click();await expect(page.getByRole('status')).toContainText(id(100)+':'+id(200));expect(s.calls).toHaveLength(0);expect(s.writes).toHaveLength(0);
});
test('AI06 revoked before navigation never opens object',async({page})=>{
  const s=await fixture(page);await page.getByRole('button',{name:'Cập nhật gợi ý từ nhóm',exact:true}).click();s.denied=true;await page.getByRole('button',{name:'Xem nhiệm vụ đã giao',exact:true}).click();await expect(page.getByText(/Cần cập nhật dữ liệu/)).toBeVisible();await expect(page.getByText(/Đã mở đúng đối tượng/)).toHaveCount(0);expect(s.calls).toHaveLength(0);expect(s.writes).toHaveLength(0);
});
test('apply checks current scope before adding suggestion',async({page})=>{
  const s=await fixture(page);await framework(page);await detail(page);s.denied=true;await page.getByRole('button',{name:'Thêm gợi ý 1',exact:true}).click();await expect(page.locator('.ai-draft-card')).toHaveCount(0);expect(s.writes).toHaveLength(0);
});

async function quick(page:Page){await page.getByLabel('Những việc cần làm').fill('Chuẩn bị công việc có minh chứng');await page.getByRole('button',{name:'Gợi ý chia việc',exact:true}).click();await add(page);}
test('G4B regression quick manual recipient survives rebalance',async({page})=>{
  const s=await fixture(page);await quick(page);const person=page.getByRole('button',{name:/Sinh viên 5.*việc chưa xong/});await person.click();await page.getByRole('button',{name:'Cân bằng tải',exact:true}).click();await expect(person).toHaveAttribute('aria-pressed','true');expect(s.calls).toHaveLength(1);expect(s.writes).toHaveLength(0);
});
test('G4B regression quick partial commit preserves unchecked task',async({page})=>{
  const s=await fixture(page);await quick(page);await add(page,2);const cards=page.locator('.ai-draft-card');await cards.nth(1).getByRole('checkbox').uncheck();
  await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();await expect.poll(()=>s.saved.length).toBe(1);await expect(cards).toHaveCount(1);expect(s.writes).toHaveLength(1);
});
test('group metadata arriving during typing preserves user input and remains usable',async({page})=>{
  const s=await fixture(page);let release:()=>void=()=>{},requested=false;const held=new Promise<void>(r=>release=r);
  await page.route('**/ai-roadmap-context',async route=>{requested=true;await held;await route.fulfill({json:{groupId:id(7),window:{startDate:'2027-01-01',endDate:'2027-06-01'},members}});});
  await page.getByRole('button',{name:'Lập lộ trình thực tập',exact:true}).click();await page.getByRole('button',{name:'Đọc nhóm phụ trách',exact:true}).click();await expect.poll(()=>requested).toBe(true);
  await page.getByLabel('Mục tiêu thực tập',{exact:true}).fill('Nội dung đang nhập');release();await expect(page.getByLabel('Ngày bắt đầu lộ trình',{exact:true})).toHaveValue('2027-01-01');await expect(page.getByLabel('Mục tiêu thực tập',{exact:true})).toHaveValue('Nội dung đang nhập');expect(s.calls).toHaveLength(0);
});
test('cached phase preview survives phase changes without extra LLM calls',async({page})=>{
  const s=await fixture(page);await framework(page);await detail(page);await page.getByLabel('Giai đoạn đang chuẩn bị').selectOption('1');await page.getByLabel('Giai đoạn đang chuẩn bị').selectOption('0');await expect(page.getByRole('button',{name:'Thêm gợi ý 1',exact:true})).toBeVisible();expect(s.calls).toHaveLength(2);expect(s.writes).toHaveLength(0);
});
test('editing a task while regeneration waits never overwrites the manual draft',async({page})=>{
  const s=await fixture(page);await framework(page);await detail(page);await add(page);s.hold=true;await page.getByRole('button',{name:'Tạo nhiệm vụ cho giai đoạn đã chọn',exact:true}).click();await expect.poll(()=>s.calls.length).toBe(3);await page.getByLabel('Tiêu đề nhiệm vụ',{exact:true}).fill('Giữ bản sửa trong lúc chờ');s.release();await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toHaveValue('Giữ bản sửa trong lúc chờ');expect(s.writes).toHaveLength(0);
});
test('late AI06 resolve after switching group cannot navigate using old result',async({page})=>{
  const s=await fixture(page);let release:()=>void=()=>{},requested=false;const held=new Promise<void>(r=>release=r);
  await page.route(/mentor-next-actions\/resolve\?/,async route=>{requested=true;await held;await route.fulfill({json:{key:'TASK:'+id(100),label:'Xem nhiệm vụ đã giao',allowed:true,taskId:id(100),assignmentId:id(200),version:'v1'}});});
  await page.getByRole('button',{name:'Cập nhật gợi ý từ nhóm',exact:true}).click();await page.getByRole('button',{name:'Xem nhiệm vụ đã giao',exact:true}).click();await expect.poll(()=>requested).toBe(true);await page.getByRole('button',{name:'Đổi nhóm mô phỏng',exact:true}).click();release();await expect(page.getByText(/Đã mở đúng đối tượng/)).toHaveCount(0);expect(s.calls).toHaveLength(0);expect(s.writes).toHaveLength(0);
});
test('cancel roadmap preserves saved boundary and editable references never enter commit payload',async({page})=>{
  const s=await fixture(page);await framework(page);await detail(page);await add(page);
  await page.getByLabel('Checklist tham khảo nhiệm vụ 1',{exact:true}).fill('Ghi chú tham khảo riêng');
  page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Hủy lộ trình trong phiên',exact:true}).click();await expect(page.locator('.ai-draft-card')).toHaveCount(1);
  await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();await expect.poll(()=>s.saved.length).toBe(1);expect(s.writes[0].body).not.toContain('Ghi chú tham khảo riêng');expect(s.writes[0].body).not.toContain('checklist');
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Hủy lộ trình trong phiên',exact:true}).click();await expect(page.getByLabel('Giai đoạn đang chuẩn bị')).toHaveCount(0);expect(s.saved).toHaveLength(1);
});
test('AI06 opens exact newly saved task through canonical current read without more LLM or writes',async({page})=>{
  const s=await fixture(page);await quick(page);await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();await expect.poll(()=>s.saved.length).toBe(1);
  await page.getByRole('button',{name:'Xem nhiệm vụ vừa giao',exact:true}).click();await expect(page.getByText(/Đã mở đúng đối tượng/)).toContainText(s.saved[0].taskId+':'+id(200));expect(s.calls).toHaveLength(1);expect(s.writes).toHaveLength(1);
});
test('AI06 local draft guidance and revoked task navigation perform no additional effects',async({page})=>{
  const s=await fixture(page);await page.getByRole('button',{name:'Chuẩn bị chia việc nhanh',exact:true}).click();expect(s.calls).toHaveLength(0);expect(s.writes).toHaveLength(0);
  await quick(page);await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();await expect.poll(()=>s.saved.length).toBe(1);s.denied=true;await page.getByRole('button',{name:'Xem nhiệm vụ vừa giao',exact:true}).click();await expect(page.getByText(/Không thể mở nhiệm vụ/)).toBeVisible();await expect(page.getByText(/Đã mở đúng đối tượng/)).toHaveCount(0);expect(s.calls).toHaveLength(1);expect(s.writes).toHaveLength(1);
});

if(process.env.G4B_SCREENSHOTS)for(const viewport of [{width:1440,height:900},{width:1366,height:768}])test(`capture desktop ${viewport.width}`,async({page})=>{
  test.setTimeout(120_000);await page.setViewportSize(viewport);
  const root=process.env.G4B_SCREENSHOTS!;const fs=await import('node:fs/promises');await fs.mkdir(root,{recursive:true});
  const shot=async(name:string)=>{await page.screenshot({path:`${root}/${name}-${viewport.width}-viewport.png`,animations:'disabled'});await page.screenshot({path:`${root}/${name}-${viewport.width}-full.png`,fullPage:true,animations:'disabled'});};
  let s=await fixture(page);await page.getByLabel('Những việc cần làm').fill('Tổng hợp số liệu quan trắc, đối chiếu biểu đồ và chuẩn bị báo cáo');await shot('01-quick');
  await page.getByRole('button',{name:'Lập lộ trình thực tập',exact:true}).click();await shot('02-roadmap-input');await setupRoadmap(page);await shot('03-group-goal');
  await page.getByRole('button',{name:'Tạo khung lộ trình bằng AI',exact:true}).click();await expect(page.getByRole('button',{name:'Áp dụng khung vào phiên',exact:true})).toBeVisible();await shot('04-framework-12-weeks');
  await page.getByRole('button',{name:'Áp dụng khung vào phiên',exact:true}).click();await page.getByLabel('Giai đoạn đang chuẩn bị').scrollIntoViewIfNeeded();await shot('05-phase');
  await detail(page);await page.getByRole('region',{name:'Bản xem trước chia việc'}).scrollIntoViewIfNeeded();await shot('06-suggestions');await add(page);await page.locator('.ai-draft-assignees').scrollIntoViewIfNeeded();await shot('07-five-students');
  await page.getByLabel('Tiêu đề nhiệm vụ',{exact:true}).fill('Đặc tả đã được Mentor rà soát');await page.getByRole('button',{name:/Sinh viên 5.*việc chưa xong/}).click();await page.getByRole('button',{name:'Cân bằng tải',exact:true}).click();await shot('08-edit-balance');
  await add(page,2);await page.locator('.ai-draft-card').nth(1).getByRole('checkbox').uncheck();await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).scrollIntoViewIfNeeded();await shot('09-partial-confirmation');
  await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();await expect.poll(()=>s.saved.length).toBe(1);await page.getByText('Đã tạo thành công 1 nhiệm vụ vào Bảng công việc.',{exact:true}).scrollIntoViewIfNeeded();await shot('10-saved');
  await page.getByRole('button',{name:'Cập nhật gợi ý từ nhóm',exact:true}).click();await page.getByRole('region',{name:'Gợi ý bước tiếp theo'}).scrollIntoViewIfNeeded();await shot('11-ai06-allowed-blocked');
  await page.getByRole('button',{name:'Đăng nhập lại mô phỏng',exact:true}).click();await page.getByRole('button',{name:'Đọc nhiệm vụ đã lưu mô phỏng',exact:true}).click();await expect(page.getByRole('region',{name:'Nhiệm vụ sau đăng nhập'})).toBeVisible();await shot('14-new-session-saved-tasks');
  await page.unrouteAll({behavior:'wait'});s=await fixture(page);s.fallback=true;await framework(page);await shot('12-fallback');
  await page.getByRole('button',{name:'Sửa thiết lập',exact:true}).click();await page.getByLabel('Số tuần',{exact:true}).fill('13');await shot('13-validation');
});
