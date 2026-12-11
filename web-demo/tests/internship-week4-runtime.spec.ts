import { randomUUID } from 'node:crypto';
import { openWorkspacePage, signOutFromAccountMenu } from './helpers/workspace';
import { test, expect, type Browser, type Page } from '@playwright/test';
// No route.fulfill: Spring sessions/CSRF, T3 services and MySQL are provided by T312EvaluationBrowserIT.
const cfg:Record<string,string>|null=process.env.E2E_T312_CONFIG?JSON.parse(process.env.E2E_T312_CONFIG):null;
test.use({actionTimeout:15000});
test.describe.configure({mode:'serial'}); // A single persisted evaluation is followed through revisions.
test.beforeEach(()=>test.skip(!cfg,'Requires private T312EvaluationBrowserIT server'));
async function actor(browser:Browser,role:string) {
  const context=await browser.newContext(),page=await context.newPage();await page.goto('/dang-nhap');
  await page.getByLabel('Email',{exact:true}).fill(cfg![role+'Email']);await page.getByLabel('Mật khẩu',{exact:true}).fill(cfg!.password);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await openWorkspacePage(page, 'Đánh giá thực tập');
  if(role==='mentor'||role==='hr')await page.getByRole('combobox',{name:'Phân công đánh giá',exact:true}).selectOption(cfg![role+'Context']);
  if(role==='mentor')await page.getByRole('combobox',{name:'Hồ sơ trong nhóm',exact:true}).selectOption(cfg!.caseId);
  if(role==='student'||role==='outsider')await selectCase(page);
  if(role==='school'){
    const terms=page.getByRole('combobox',{name:'Kỳ đánh giá',exact:true});
    await expect(terms.locator('option[value="'+cfg!.termId+'"]')).toHaveText(/^Kỳ thực tập/);
    await terms.selectOption(cfg!.termId);
  }
  return {context,page};
}
async function selectCase(page:Page) {await page.getByLabel('Mã hồ sơ thực tập',{exact:true}).fill(cfg!.caseId);await page.getByRole('button',{name:'Mở đánh giá hồ sơ',exact:true}).click();}
async function policy(page:Page,title:string,enabled:boolean) {
  const panel=page.getByRole('region',{name:title,exact:true});await expect(panel).toBeVisible();
  await expect(panel.getByRole('checkbox'),await panel.innerText()).toBeVisible();await panel.getByRole('checkbox').setChecked(enabled);
  const saved=page.waitForResponse(r=>r.request().method()==='PUT' && r.url().includes('visibility'));
  await panel.getByRole('button',{name:'Lưu quyền xem điểm'}).click();expect((await saved).ok()).toBe(true);
  await expect(panel.getByRole('button',{name:'Lưu quyền xem điểm'})).toBeDisabled();
  await expect(panel.getByText('Trạng thái đã lưu: '+(enabled?'Bật':'Tắt'),{exact:false})).toBeVisible();
  if (title.startsWith('Quyền xem điểm')) {
    const status = panel.getByText('Trạng thái đã lưu:', {exact:false});
    const savedVersion = await status.innerText();
    const read = page.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('/grade-visibility'));
    await panel.getByRole('button',{name:'Tải lại chính sách'}).click();
    expect((await read).ok()).toBe(true);
    await expect(status).toHaveText(savedVersion);
    const conditions = panel.getByRole('region',{name:'Ba điều kiện hiển thị điểm'});
    await expect(conditions.getByText(enabled ? 'Bật' : 'Tắt',{exact:true})).toBeVisible();
    await expect(conditions.getByText('Chưa xác nhận',{exact:true})).toHaveCount(2);
  }
}
async function schoolRow(page:Page,state:'SUBMITTED' | 'PUBLISHED') {
  await page.getByRole('button',{name:'Tải danh sách đánh giá',exact:true}).click();
  await page.getByRole('region',{name:'Danh sách kết quả'}).getByRole('button',{name:new RegExp(' · '+(state === 'SUBMITTED' ? 'Chờ công bố' : 'Đã công bố')+'$')}).click();
}
async function publish(page:Page) {await schoolRow(page,'SUBMITTED');await page.getByLabel('Căn cứ quyết định').fill('T312-SCHOOL-DECISION');await page.getByRole('button',{name:'Công bố điểm',exact:true}).click();await expect(page.getByRole('region',{name:'Danh sách kết quả'}).getByRole('button',{name:/ · Đã công bố$/})).toBeVisible();}
async function revision(page:Page) {await schoolRow(page,'PUBLISHED');await page.getByLabel('Căn cứ quyết định').fill('T312-REVISION');await page.getByLabel('Mã lý do chỉnh sửa').fill('CORRECTION');await page.getByRole('button',{name:'Tạo bản chỉnh sửa',exact:true}).click();await expect(page.getByRole('region',{name:'Danh sách kết quả'}).getByRole('button',{name:/ · Bản nháp$/})).toBeVisible();}
async function result(page:Page,total?:string) {
  // Let the initial Case read finish before refreshing; otherwise refresh can abort
  // the response captured by the waiter immediately after a page reload.
  await expect(page.getByRole('region',{name:'Kết quả của sinh viên',exact:true})).toBeVisible();
  await expect(page.getByText('Đang kiểm tra quyền xem kết quả…',{exact:true})).toHaveCount(0);
  const response=page.waitForResponse(r=>r.url().includes('/t3/me/results?'));await page.getByRole('button',{name:'Tải lại kết quả',exact:true}).click();const r=await response,body=await r.json();
  if(total){expect(body.visibility).toBe('VISIBLE');expect(body.evaluation.state).toBe('PUBLISHED');await expect(page.getByRole('heading',{name:'Điểm tổng: '+total+' / 100',exact:true})).toBeVisible();}
  else {expect(body).toEqual({caseId:cfg!.caseId,visibility:'HIDDEN',evaluation:null,reasonCode:'NOT_AVAILABLE'});expect(await r.text()).not.toContain('total100');await expect(page.getByText('Kết quả chưa được phép hiển thị.',{exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Nội dung đánh giá'})).toHaveCount(0);}
}
async function exerciseTaskLifecycle(student:Page, mentor:Page, groupId:string) {
  const taskTitle='QA03 week 5 regression task';
  const caseId=cfg!.caseId;
  async function write(page:Page, path:string, method:'POST'|'PATCH', data:object, status:number, context?:string) {
    const csrf=await page.request.get('/api/v1/auth/csrf');
    expect(csrf.ok()).toBe(true);
    const {headerName,token}=await csrf.json();
    const headers:Record<string,string>={[headerName]:token,'Idempotency-Key':randomUUID()};
    if(context)headers['X-Context-Assignment-Id']=context;
    const response=await page.request.fetch(path,{method,headers,data});
    expect(response.status(),await response.text()).toBe(status);
    return response.json();
  }
  const task=await write(mentor,'/api/v1/t3/tasks','POST',{
    groupId,title:taskTitle,description:'Synthetic cross-role regression',
    dueAt:new Date(Date.now()+86400000).toISOString(),priority:'NORMAL',caseIds:[caseId],
  },201,cfg!.mentorContext);
  expect(task.assignments).toHaveLength(1);
  const assignment=task.assignments[0];
  expect(assignment).toMatchObject({caseId,state:'NEW',version:1});
  const endpoint='/api/v1/t3/assignments/'+assignment.assignmentId;
  const history=endpoint+'/submissions';
  const reviews=(id:string)=>'/api/v1/t3/submissions/'+id+'/reviews';
  async function state(expected:string,version:number) {
    const response=await student.request.get('/api/v1/t3/tasks/'+task.taskId);
    expect(response.ok()).toBe(true);
    expect((await response.json()).assignments).toEqual([
      expect.objectContaining({assignmentId:assignment.assignmentId,caseId,state:expected,version}),
    ]);
  }
  const submit=(version:number, url:string, status=201)=>write(student,history,'POST',{
    expectedAssignmentVersion:version,url,fileIds:[],note:null,
  },status);
  const review=(id:string,version:number,verdict:string,status=201)=>write(mentor,reviews(id),'POST',{
    expectedAssignmentVersion:version,verdict,comment:'QA03 '+verdict,
  },status,cfg!.mentorContext);
  const v1Url='https://example.test/qa03-week5/v1',v2Url='https://example.test/qa03-week5/v2';

  await submit(1,v1Url,409);
  const beforeStart=await student.request.get(history);
  expect(beforeStart.ok()).toBe(true);
  expect((await beforeStart.json()).content).toEqual([]);
  await write(student,endpoint+'/status','PATCH',{expectedVersion:1,state:'IN_PROGRESS'},200);
  await state('IN_PROGRESS',2);
  const v1=await submit(2,v1Url);
  await state('SUBMITTED',3);
  await review(v1.submissionId,3,'REQUEST_REVISION');
  await state('REVISION_REQUIRED',4);
  await write(student,endpoint+'/status','PATCH',{expectedVersion:4,state:'IN_PROGRESS'},200);
  await state('IN_PROGRESS',5);
  const v2=await submit(5,v2Url);
  await state('SUBMITTED',6);
  expect(await review(v1.submissionId,6,'ACCEPT',409)).toMatchObject({errorCode:'STALE_SUBMISSION'});
  await review(v2.submissionId,6,'ACCEPT');
  await state('COMPLETED',7);

  return async (capture=false)=>{
    const response=await student.request.get(history);
    expect(response.ok()).toBe(true);
    expect((await response.json()).content).toEqual([v2,v1]);
    expect(v1).toMatchObject({versionNo:1,url:v1Url});
    expect(v2).toMatchObject({versionNo:2,url:v2Url});
    for(const [id,verdict] of [[v1.submissionId,'REQUEST_REVISION'],[v2.submissionId,'ACCEPT']]) {
      const feedback=await student.request.get(reviews(id));
      expect(feedback.ok()).toBe(true);
      expect(await feedback.json()).toMatchObject({verdict});
    }
    if(capture) {
      await openWorkspacePage(student,'Nhiệm vụ & sản phẩm');
      await student.locator('article').getByRole('button',{name:taskTitle,exact:true}).click();
      await expect(student.getByRole('link',{name:'Mở URL bản v1',exact:true})).toHaveAttribute('href',v1Url);
      await expect(student.getByRole('link',{name:'Mở URL bản v2',exact:true})).toHaveAttribute('href',v2Url);
      await student.getByRole('link',{name:'Mở URL bản v1',exact:true}).scrollIntoViewIfNeeded();
      await student.screenshot({path:'../target/qa03-week5-history.png',fullPage:true,animations:'disabled'});
    }
  };
}

test(cfg?.qa03GroupId ? 'QA03_TUAN_5 same Case keeps both submissions through publication' :
  'T3-12 real four-role rubric submit, triple gate, revision, publication and CASE override',async({browser})=>{
  test.setTimeout(cfg?.qa03GroupId ? 220000 : 150000);const mentor=await actor(browser,'mentor'),school=await actor(browser,'school'),hr=await actor(browser,'hr'),student=await actor(browser,'student');
  const studentPaths:string[]=[];student.page.on('request',r=>{if(r.url().includes('/api/v1/t3/'))studentPaths.push(new URL(r.url()).pathname);});
  try {
    const verifyHistory=cfg!.qa03GroupId ? await exerciseTaskLifecycle(student.page,mentor.page,cfg!.qa03GroupId) : undefined;
    await verifyHistory?.();
    await mentor.page.getByLabel('Rubric áp dụng').selectOption(cfg!.templateId+':1');
    await mentor.page.getByLabel('Điểm Quality (0–5)',{exact:true}).fill('5');await mentor.page.getByLabel('Điểm Process (0–5)',{exact:true}).fill('3');
    await mentor.page.getByLabel('Nhận xét Quality',{exact:true}).fill('Private mentor feedback');
    await expect(mentor.page.getByText('Điểm dự kiến: 76.00',{exact:true})).toBeVisible();await mentor.page.getByRole('button',{name:'Tạo bản nháp đánh giá',exact:true}).click();
    await expect(mentor.page.getByRole('heading',{name:'Điểm tổng: 76.00 / 100',exact:true})).toBeVisible();
    for(const width of [1440,768,375]) {
      await mentor.page.setViewportSize({width,height:960});
      expect(await mentor.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await mentor.page.evaluate(async()=>{document.documentElement.style.scrollBehavior='auto';window.scrollTo(0,0);await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));});
      // Sticky layout may round to a fractional CSS pixel; it must remain at the viewport top.
      if(width===1440)await expect.poll(async()=>Math.abs((await mentor.page.locator('#main-navigation').boundingBox())?.y ?? Infinity)).toBeLessThan(1);
      if(width===1440)await mentor.page.getByRole('region',{name:'Nội dung đánh giá',exact:true}).scrollIntoViewIfNeeded();
      await mentor.page.screenshot({path:`../target/t3-uiux-rubric-${width}.png`,fullPage:width!==1440,animations:'disabled'});
    }
    await mentor.page.setViewportSize({width:1440,height:960});
    await policy(hr.page,'Quyền xem điểm doanh nghiệp/kỳ',true);await policy(school.page,'Chính sách nhà trường',true);await result(student.page);
    const hrPanel = hr.page.getByRole('region',{name:'Quyền xem điểm doanh nghiệp/kỳ'});
    await hrPanel.screenshot({path:'../target/dev06-hr-visibility-desktop.png'});
    await hr.page.setViewportSize({width:375,height:812});
    await expect(hrPanel.getByRole('checkbox')).toBeVisible();
    expect(await hrPanel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await hr.page.evaluate(() => window.scrollTo(0, 0));
    await hr.page.screenshot({path:'../target/dev06-hr-visibility-mobile.png',fullPage:true,animations:'disabled'});
    await hr.page.setViewportSize({width:1280,height:720});
    await mentor.page.getByRole('button',{name:'Nộp đánh giá',exact:true}).click();await expect(mentor.page.getByText(/Trạng thái: SUBMITTED/)).toBeVisible();await result(student.page);
    await publish(school.page);await result(student.page,'76.00');
    await student.page.reload();await openWorkspacePage(student.page, 'Đánh giá thực tập');await selectCase(student.page);await result(student.page,'76.00');
    await student.page.screenshot({path:'../target/t3-12-student-visible.png',fullPage:true});
    await revision(school.page);await mentor.page.getByRole('button',{name:'Tải lại đánh giá',exact:true}).click();
    await mentor.page.getByLabel('Điểm Quality (0–5)',{exact:true}).fill('1');await mentor.page.getByLabel('Điểm Process (0–5)',{exact:true}).fill('1');
    await mentor.page.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();await expect(mentor.page.getByRole('heading',{name:'Điểm tổng: 20.00 / 100',exact:true})).toBeVisible();await result(student.page,'76.00');
    await mentor.page.getByRole('button',{name:'Nộp đánh giá',exact:true}).click();await expect(mentor.page.getByText(/Trạng thái: SUBMITTED/)).toBeVisible();await result(student.page,'76.00');
    await publish(school.page);await result(student.page,'20.00');
    await hr.page.getByLabel('Phạm vi chính sách').selectOption('CASE');await selectCase(hr.page);
    // Missing CASE policy reads false/version0; explicitly create false to override ORGANIZATION_TERM=true.
    await policy(hr.page,'Quyền xem điểm theo hồ sơ',false);await result(student.page);
    await student.page.screenshot({path:'../target/t3-12-student-hidden.png',fullPage:true});
    await policy(hr.page,'Quyền xem điểm theo hồ sơ',true);await result(student.page,'20.00');
    await policy(school.page,'Chính sách nhà trường',false);await result(student.page);await policy(school.page,'Chính sách nhà trường',true);await result(student.page,'20.00');
    await mentor.page.getByLabel('Lịch sử đánh giá').selectOption('1');await expect(mentor.page.getByRole('heading',{name:'Điểm tổng: 76.00 / 100',exact:true})).toBeVisible();
    await expect(mentor.page.getByRole('button',{name:'Lưu đánh giá',exact:true})).toHaveCount(0);
    if(verifyHistory) {
      await student.page.screenshot({path:'../target/qa03-week5-published.png',fullPage:true,animations:'disabled'});
      await policy(school.page,'Chính sách nhà trường',false);
      await result(student.page);
      await student.page.screenshot({path:'../target/qa03-week5-hidden.png',fullPage:true,animations:'disabled'});
      await policy(school.page,'Chính sách nhà trường',true);
      await result(student.page,'20.00');
      await student.page.reload();
      await verifyHistory(true);
    }
    expect(studentPaths.some(p=>p.includes('/evaluations') || p.includes('/rubric-templates') || p.includes('visibility'))).toBe(false);
  } finally {for(const a of [mentor,school,hr,student])await a.context.close();}
});
test('T3-12 real evidence PENDING draft cannot submit or leak into published student result',async({browser})=>{
  test.setTimeout(90000);const school=await actor(browser,'school');await revision(school.page);const mentor=await actor(browser,'mentor'),student=await actor(browser,'student');
  try {
    await mentor.page.getByLabel('Tệp minh chứng đánh giá').setInputFiles({name:'evidence.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nT312 synthetic evidence\n%%EOF')});
    await mentor.page.getByRole('button',{name:'Tải tệp đánh giá',exact:true}).click();await expect(mentor.page.getByText(/Đang chờ quét/)).toBeVisible();
    await mentor.page.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();await expect(mentor.page.getByRole('button',{name:'Lưu đánh giá',exact:true})).toBeDisabled();
    const rejected=mentor.page.waitForResponse(r=>r.request().method()==='POST' && /\/t3\/evaluations\/[^/]+\/submit$/.test(new URL(r.url()).pathname));
    await mentor.page.getByRole('button',{name:'Nộp đánh giá',exact:true}).click();
    const response=await rejected;expect(response.status()).toBe(409);expect(await response.json()).toMatchObject({errorCode:'FILE_NOT_CLEAN'});
    await expect(mentor.page.getByRole('region',{name:'Mentor chấm rubric',exact:true}).getByRole('alert')).toContainText('FILE_NOT_CLEAN');
    await result(student.page,'20.00');await expect(student.page.getByText('evidence.pdf',{exact:false})).toHaveCount(0);
    await mentor.page.screenshot({path:'../target/t3-12-mentor-evidence.png',fullPage:true});
  } finally {for(const a of [school,mentor,student])await a.context.close();}
});
test('T3-12 real outsider denied and logout clears private result',async({browser})=>{
  const outsider=await actor(browser,'outsider'),student=await actor(browser,'student');
  try {
    await expect(outsider.page.getByText('Quyền truy cập đã thay đổi. Dữ liệu đánh giá đã được đóng.')).toBeVisible();
    const r=await outsider.page.request.get('/api/v1/t3/me/results?caseId='+cfg!.caseId);expect(r.status()).toBe(404);expect(await r.text()).not.toContain('total100');
    await result(student.page,'20.00');await signOutFromAccountMenu(student.page);await expect(student.page.getByRole('heading',{name:'Đăng nhập',exact:true})).toBeVisible();
    await expect(student.page.getByRole('region',{name:'Nội dung đánh giá'})).toHaveCount(0);
  } finally {await outsider.context.close();await student.context.close();}
});

test('week 5 S08 opens an owner case without tasks and clears a withdrawn result on focus',async({browser})=>{
  const student=await actor(browser,'student'),school=await actor(browser,'school'),outsider=await actor(browser,'outsider');
  try {
    const tasks=await student.page.request.get('/api/v1/t3/tasks?page=0&size=100');
    expect(tasks.ok()).toBe(true);expect((await tasks.json()).content).toEqual([]);
    for(const a of [student,outsider]) {
      await openWorkspacePage(a.page, "Báo cáo & đánh giá");
      await a.page.getByRole('tab',{name:'Kết quả đánh giá',exact:true}).click();
      await a.page.getByText('Mở hồ sơ bằng mã được cấp',{exact:true}).click();
      await a.page.getByLabel('Mã hồ sơ để xem kết quả',{exact:true}).fill(cfg!.caseId);
      await a.page.getByRole('button',{name:'Xác nhận hồ sơ kết quả',exact:true}).click();
    }
    await expect(outsider.page.getByText('Không thể mở hồ sơ này. Kiểm tra mã hồ sơ và quyền truy cập.',{exact:true})).toBeVisible();
    await expect(outsider.page.getByRole('table')).toHaveCount(0);
    await expect(student.page.getByRole('table',{name:'Điểm theo tiêu chí'})).toBeVisible();
    await expect(student.page.getByText('20,00',{exact:true})).toBeVisible();
    await policy(school.page,'Chính sách nhà trường',false);
    const checked=student.page.waitForResponse(r=>r.url().includes('/t3/me/results?'));
    await student.page.evaluate(()=>window.dispatchEvent(new Event('focus')));expect((await checked).ok()).toBe(true);
    await expect(student.page.getByRole('heading',{name:'Chưa có kết quả được công bố',exact:true})).toBeVisible();
    await expect(student.page.getByRole('table')).toHaveCount(0);
    await policy(school.page,'Chính sách nhà trường',true);
    await student.page.getByRole('button',{name:'Tải lại kết quả',exact:true}).click();
    await expect(student.page.getByText('20,00',{exact:true})).toBeVisible();
  } finally {for(const a of [student,school,outsider])await a.context.close();}
});
