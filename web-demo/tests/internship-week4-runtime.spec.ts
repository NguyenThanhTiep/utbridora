import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type Page } from '@playwright/test';
// No route.fulfill: Spring sessions/CSRF, T3 services and MySQL are provided by T312EvaluationBrowserIT.
const cfg:Record<string,string>|null=process.env.E2E_T312_CONFIG?JSON.parse(process.env.E2E_T312_CONFIG):null;
test.use({actionTimeout:15000});
test.describe.configure({mode:'serial'}); // A single persisted evaluation is followed through revisions.
test.beforeEach(()=>test.skip(!cfg,'Requires private T312EvaluationBrowserIT server'));
async function actor(browser:Browser,role:string) {
  const context=await browser.newContext(),page=await context.newPage();await page.goto('/');
  await page.getByLabel('Email',{exact:true}).fill(cfg![role+'Email']);await page.getByLabel('Mật khẩu',{exact:true}).fill(cfg!.password);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByRole('button',{name:'Đánh giá thực tập',exact:true}).click();
  if(role==='mentor'||role==='hr')await page.getByRole('combobox',{name:'Phân công đánh giá',exact:true}).selectOption(cfg![role+'Context']);
  if(role==='mentor')await page.getByRole('combobox',{name:'Hồ sơ trong nhóm',exact:true}).selectOption(cfg!.caseId);
  if(role==='student'||role==='outsider')await selectCase(page);
  if(role==='school')await page.getByRole('combobox',{name:'Kỳ đánh giá',exact:true}).selectOption(cfg!.termId);
  return {context,page};
}
async function selectCase(page:Page) {await page.getByLabel('Mã hồ sơ thực tập',{exact:true}).fill(cfg!.caseId);await page.getByRole('button',{name:'Mở đánh giá hồ sơ',exact:true}).click();}
async function policy(page:Page,title:string,enabled:boolean) {
  const panel=page.getByRole('region',{name:title,exact:true});await expect(panel).toBeVisible();
  const checkbox = panel.getByRole('checkbox');
  const conflict = panel.getByRole('alert').filter({ hasText: 'VERSION_CONFLICT' });
  await expect(checkbox.or(conflict)).toBeVisible();
  if (await conflict.isVisible()) {
    const reloaded = page.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('visibility'));
    await panel.getByRole('button', { name: 'Tải lại chính sách', exact: true }).click();
    const response = await reloaded;
    expect(response.ok(), await response.text()).toBe(true);
  }
  await expect(checkbox).toBeVisible();
  await checkbox.setChecked(enabled);
  const saved=page.waitForResponse(r=>r.request().method()==='PUT' && r.url().includes('visibility'));
  await panel.getByRole('button',{name:'Lưu quyền xem điểm'}).click();expect((await saved).ok()).toBe(true);
  await expect(panel.getByRole('button',{name:'Lưu quyền xem điểm'})).toBeDisabled();
  await expect(panel.getByText('Trạng thái đã lưu: '+(enabled?'Bật':'Tắt'),{exact:false})).toBeVisible();
}
async function schoolRow(page:Page,state:string) {
  await page.getByRole('button',{name:'Tải danh sách đánh giá',exact:true}).click();
  await page.getByRole('button',{name:new RegExp('Hồ sơ .*'+state+' · Version')}).click();
}
async function publish(page:Page) {await schoolRow(page,'SUBMITTED');await page.getByLabel('Căn cứ quyết định').fill('T312-SCHOOL-DECISION');await page.getByRole('button',{name:'Công bố điểm',exact:true}).click();await expect(page.getByRole('button',{name:/Hồ sơ .*PUBLISHED · Version/})).toBeVisible();}
async function revision(page:Page) {await schoolRow(page,'PUBLISHED');await page.getByLabel('Căn cứ quyết định').fill('T312-REVISION');await page.getByLabel('Mã lý do tạo revision').fill('CORRECTION');await page.getByRole('button',{name:'Tạo revision đánh giá',exact:true}).click();await expect(page.getByRole('button',{name:/Hồ sơ .*DRAFT · Version/})).toBeVisible();}
async function result(page:Page,total?:string) {
  const response=page.waitForResponse(r=>r.url().includes('/t3/me/results?'));await page.getByRole('button',{name:'Tải lại kết quả',exact:true}).click();const r=await response,body=await r.json();
  if(total){expect(body.visibility).toBe('VISIBLE');expect(body.evaluation.state).toBe('PUBLISHED');await expect(page.getByRole('heading',{name:'Điểm tổng: '+total+' / 100',exact:true})).toBeVisible();}
  else {expect(body).toEqual({caseId:cfg!.caseId,visibility:'HIDDEN',evaluation:null,reasonCode:'NOT_AVAILABLE'});expect(await r.text()).not.toContain('total100');await expect(page.getByText('Kết quả chưa được phép hiển thị.',{exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Nội dung đánh giá'})).toHaveCount(0);}
}
type Submission = { submissionId: string; versionNo: number; url: string };

async function prepareQa03Submissions(student: Page, mentor: Page, assignmentId: string) {
  const assignment = '/api/v1/t3/assignments/' + assignmentId;
  const history = assignment + '/submissions';

  async function write(page: Page, path: string, method: 'POST' | 'PATCH', data: object, status: number, context?: string) {
    const csrf = await page.request.get('/api/v1/auth/csrf');
    expect(csrf.ok()).toBe(true);
    const { headerName, token } = await csrf.json();
    const headers: Record<string, string> = { [headerName]: token, 'Idempotency-Key': randomUUID() };
    if (context) headers['X-Context-Assignment-Id'] = context;
    const response = await page.request.fetch(path, { method, headers, data });
    expect(response.status(), await response.text()).toBe(status);
    return response.json();
  }

  const input = (version: number, url: string) => ({ expectedAssignmentVersion: version, url, fileIds: [], note: null });
  const v1: Submission = await write(student, history, 'POST', input(2, 'https://example.test/qa03/v1'), 201);
  const reviews = (id: string) => '/api/v1/t3/submissions/' + id + '/reviews';
  await write(mentor, reviews(v1.submissionId), 'POST', {
    expectedAssignmentVersion: 3, verdict: 'REQUEST_REVISION', comment: 'QA03 yêu cầu sửa v1',
  }, 201, cfg!.mentorContext);
  await write(student, assignment + '/status', 'PATCH', { expectedVersion: 4, state: 'IN_PROGRESS' }, 200);

  const v2: Submission = await write(student, history, 'POST', input(5, 'https://example.test/qa03/v2'), 201);
  const stale = await write(mentor, reviews(v1.submissionId), 'POST', {
    expectedAssignmentVersion: 6, verdict: 'ACCEPT', comment: 'QA03 thử duyệt bản cũ',
  }, 409, cfg!.mentorContext);
  expect(stale.errorCode).toBe('STALE_SUBMISSION');
  await write(mentor, reviews(v2.submissionId), 'POST', {
    expectedAssignmentVersion: 6, verdict: 'ACCEPT', comment: 'QA03 chấp nhận v2',
  }, 201, cfg!.mentorContext);

  return async () => {
    const response = await student.request.get(history);
    expect(response.ok()).toBe(true);
    const { content } = await response.json();
    expect(content).toEqual([v2, v1]);
    expect(content.map((row: Submission) => [row.versionNo, row.url]))
      .toEqual([[2, 'https://example.test/qa03/v2'], [1, 'https://example.test/qa03/v1']]);
    for (const [submission, verdict] of [[v1, 'REQUEST_REVISION'], [v2, 'ACCEPT']] as const) {
      const review = await student.request.get(reviews(submission.submissionId));
      expect(review.status()).toBe(200);
      expect((await review.json()).verdict).toBe(verdict);
    }
  };
}

test('T3-12 real four-role rubric submit, triple gate, revision, publication and CASE override',async({browser})=>{
  test.setTimeout(210000);const mentor=await actor(browser,'mentor'),school=await actor(browser,'school'),hr=await actor(browser,'hr'),student=await actor(browser,'student');
  const studentPaths:string[]=[];student.page.on('request',r=>{if(r.url().includes('/api/v1/t3/'))studentPaths.push(new URL(r.url()).pathname);});
  try {
    const verifySubmissions = await prepareQa03Submissions(student.page, mentor.page, cfg!.qa03AssignmentId);
    await verifySubmissions();
    await mentor.page.getByLabel('Rubric áp dụng').selectOption(cfg!.templateId+':1');
    await mentor.page.getByLabel('Điểm Quality (0–5)',{exact:true}).fill('5');await mentor.page.getByLabel('Điểm Process (0–5)',{exact:true}).fill('3');
    await mentor.page.getByLabel('Nhận xét Quality',{exact:true}).fill('Private mentor feedback');
    await expect(mentor.page.getByText('Điểm dự kiến: 76.00',{exact:true})).toBeVisible();await mentor.page.getByRole('button',{name:'Tạo bản nháp đánh giá',exact:true}).click();
    await expect(mentor.page.getByRole('heading',{name:'Điểm tổng: 76.00 / 100',exact:true})).toBeVisible();
    await mentor.page.screenshot({ path: '../target/qa03-week4-rubric.png', fullPage: true });
    await policy(hr.page,'Quyền xem điểm doanh nghiệp/kỳ',true);await policy(school.page,'Chính sách nhà trường',true);await result(student.page);
    await mentor.page.getByRole('button',{name:'Nộp đánh giá',exact:true}).click();await expect(mentor.page.getByText(/Trạng thái: SUBMITTED/)).toBeVisible();await result(student.page);
    await publish(school.page);await result(student.page,'76.00');
    await student.page.reload();await student.page.getByRole('button',{name:'Đánh giá thực tập',exact:true}).click();await selectCase(student.page);await result(student.page,'76.00');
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
    await verifySubmissions();
    expect(studentPaths.some(p=>p.includes('/evaluations') || p.includes('/rubric-templates') || p.includes('visibility'))).toBe(false);
  } finally {for(const a of [mentor,school,hr,student])await a.context.close();}
});
test('T3-12 real evidence PENDING draft cannot submit or leak into published student result',async({browser})=>{
  test.setTimeout(90000);const school=await actor(browser,'school');await revision(school.page);const mentor=await actor(browser,'mentor'),student=await actor(browser,'student');
  try {
    await mentor.page.getByLabel('Tệp minh chứng đánh giá').setInputFiles({name:'evidence.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nT312 synthetic evidence\n%%EOF')});
    await mentor.page.getByRole('button',{name:'Tải tệp đánh giá',exact:true}).click();await expect(mentor.page.getByText(/Đang chờ quét/)).toBeVisible();
    await mentor.page.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();await expect(mentor.page.getByRole('button',{name:'Lưu đánh giá',exact:true})).toBeDisabled();
    await mentor.page.getByRole('button',{name:'Nộp đánh giá',exact:true}).click();await expect(mentor.page.getByRole('alert')).toContainText('FILE_NOT_CLEAN');
    await result(student.page,'20.00');await expect(student.page.getByText('evidence.pdf',{exact:false})).toHaveCount(0);
    await mentor.page.screenshot({path:'../target/t3-12-mentor-evidence.png',fullPage:true});
  } finally {for(const a of [school,mentor,student])await a.context.close();}
});
test('T3-12 real outsider denied and logout clears private result',async({browser})=>{
  const outsider=await actor(browser,'outsider'),student=await actor(browser,'student');
  try {
    await expect(outsider.page.getByText('Quyền truy cập đã thay đổi. Dữ liệu đánh giá đã được đóng.')).toBeVisible();
    const r=await outsider.page.request.get('/api/v1/t3/me/results?caseId='+cfg!.caseId);expect(r.status()).toBe(404);expect(await r.text()).not.toContain('total100');
    await result(student.page,'20.00');await student.page.getByRole('button',{name:'Đăng xuất',exact:true}).click();await expect(student.page.getByRole('heading',{name:'Đăng nhập',exact:true})).toBeVisible();
    await expect(student.page.getByRole('region',{name:'Nội dung đánh giá'})).toHaveCount(0);
  } finally {await outsider.context.close();await student.context.close();}
});
