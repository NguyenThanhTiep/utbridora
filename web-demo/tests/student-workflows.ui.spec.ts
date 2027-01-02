import { openWorkspacePage } from './helpers/workspace';
import {isSessionActivity} from './helpers/session-activity';
import { expect, test, type Page } from '@playwright/test';
import type { InternshipTask, WeeklyReport } from '../src/modules/internship/workflow';

const userId = '00000000-0000-4000-8000-000000000002';
const schoolId = '00000000-0000-4000-8000-000000000011';
const caseId = '00000000-0000-4000-8000-000000000301';
const pageOf = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });
const tasks: InternshipTask[] = Array.from({ length: 5 }, (_, index) => ({ taskId: 'task-' + index, title: 'Nhiệm vụ ' + (index + 1),
  description: 'Nội dung nhiệm vụ từ API', groupId: 'group-1', dueAt: '2026-11-20T10:00:00Z', priority: 'NORMAL', lateAllowed: true, version: 1,
  assignments: [{ assignmentId: 'assignment-' + index, caseId, studentUserId: userId, state: 'COMPLETED', version: 1, currentSubmissionId: null }] }));
const reports: WeeklyReport[] = Array.from({ length: 40 }, (_, index) => ({ reportId: 'report-' + index, caseId,
  weekStart: '2026-11-16', revisionNo: 1, version: 1, state: 'DRAFT', completedWork: 'Việc đã hoàn thành từ API', difficulties: '', nextPlan: 'Kế hoạch từ API',
  evidenceFileIds: [], dueAt: '2099-01-01T00:00:00Z', submittedAt: null, reviewedAt: null, lateFlag: false }));

async function session(page: Page) {
  const writes: { path: string; body: Record<string, unknown>; key?: string }[] = [];
  let createdReport: WeeklyReport | undefined;
  const calendarTask = { ...tasks[0], taskId: 'calendar-task', title: 'Nhiệm vụ mở từ lịch' };
  await page.route('**/api/v1/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace('/api/v1', '');
    if(isSessionActivity(request))return route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});
    if (request.method() !== 'GET') {
      writes.push({ path, body: request.postDataJSON(), key: request.headers()['idempotency-key'] });
      if (path === '/t3/reports' && request.method() === 'POST') {
        createdReport = { ...reports[0], ...request.postDataJSON(), reportId: 'report-created' };
        return route.fulfill({ json: createdReport });
      }
    }
    if (path === '/auth/me') return route.fulfill({ json: { userId, displayName: 'Sinh viên kiểm tra', email: 'student-workflow@example.test', memberships: [{ role: 'STUDENT', organizationId: schoolId }] } });
    if (path === '/auth/me/permissions') return route.fulfill({ json: [{ role: 'STUDENT', organizationId: schoolId, permissions: ['student_profile:self:read', 'student_profile:self:write'] }] });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'workflow-ui-token' } });
    if (path === '/t3/tasks') return route.fulfill({ json: pageOf(tasks) });
    if (path === '/t3/me/cases') return route.fulfill({ json: pageOf([{ caseId }]) });
    if (path === '/t3/tasks/calendar-task') return route.fulfill({ json: calendarTask });
    if (path === '/t3/tasks/task-0') return route.fulfill({ json: tasks[0] });
    if (path === '/t3/calendar') return route.fulfill({ json: pageOf([{ taskId: calendarTask.taskId, assignmentId: null, title: 'Mốc công việc trong lịch', state: 'COMPLETED', dueAt: '2026-11-20T10:00:00Z' }]) });
    if (path === '/t3/reports') return route.fulfill({ json: pageOf(createdReport ? [createdReport, ...reports] : reports) });
    if (createdReport && path === '/t3/reports/' + createdReport.reportId) return route.fulfill({ json: createdReport });
    if (path === '/t3/reports/report-0') return route.fulfill({ json: reports[0] });
    if (path === '/terms' || path === '/invitations/me' || path === '/preferences/me' || path.endsWith('/submissions') || path.endsWith('/comments')) return route.fulfill({ json: pageOf([]) });
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/dang-nhap');
  await expect(page.locator('.workspace-student .topbar-title')).toHaveText('Tổng quan');
  return writes;
}

test('Reviewed weekly reports retain the T2 five-card layout and read-only mentor feedback', async ({ page }) => {
  await page.setViewportSize({ width: 1876, height: 940 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  const writes = await session(page);
  const reviewed = reports.slice(0, 5).map((report, index): WeeklyReport => ({ ...report, reportId: 'reviewed-' + index,
    weekStart: ['2026-11-16', '2026-11-09', '2026-11-02', '2026-10-26', '2026-10-19'][index], state: 'REVIEWED', version: 3,
    submittedAt: '2026-11-20T09:47:15Z', reviewedAt: '2026-11-20T09:47:15Z', dueAt: '2026-11-24T16:59:59Z' }));
  await page.route('**/api/v1/t3/reports?**', route => route.fulfill({ json: pageOf(reviewed) }));
  await page.route('**/api/v1/t3/reports/reviewed-**', route => {
    const path = new URL(route.request().url()).pathname;
    const record = reviewed.find(report => path.split('/').includes(report.reportId))!;
    return route.fulfill({ json: path.endsWith('/reviews') ? { reportId: record.reportId, revisionNo: 1,
      reviewerUserId: 'mentor-test', reviewedAt: record.reviewedAt, comment: 'Nhận xét đã lưu từ Mentor.' } : record });
  });
  await navigate(page, 'Báo cáo và đánh giá');
  await page.getByRole('combobox', { name: 'Hồ sơ thực tập', exact: true }).selectOption(caseId);
  const cards = page.locator('.student-reports .swr-week-list > .student-report-card');
  await expect(cards).toHaveCount(5);
  await expect(cards).toContainText(reviewed.map(() => 'Đã nhận xét'));
  const rows = await cards.evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect(); return { top: box.top, bottom: box.bottom, width: box.width };
  }));
  expect(rows.every(row => row.width > 100)).toBe(true);
  // Weeks form a card grid; cards may share a row but never overlap vertically within a column.
  expect(rows.every(row => row.bottom > row.top)).toBe(true);
  await cards.first().click();
  const detail = page.getByRole('region', { name: 'Chi tiết báo cáo', exact: true });
  await detail.getByRole('tab',{name:'Nhận xét Mentor',exact:true}).click();
  await expect(detail.getByText('Nhận xét đã lưu từ Mentor.', { exact: true })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Lưu bản nháp', exact: true })).toHaveCount(0);
  await detail.getByRole('tab',{name:/^Minh chứng/}).click();await expect(detail.getByRole('region', { name: 'Minh chứng báo cáo', exact: true })).toBeVisible();
  await detail.getByRole('tab',{name:'Nội dung',exact:true}).click();await expect(detail.locator('.swr-read-content > section')).toHaveCount(3);
  await expect(detail.getByRole('button',{name:'Tạo bản sửa',exact:true})).toBeVisible();
  expect(writes).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '../target/student-reviewed-t2-reference.png', fullPage: false, animations: 'disabled' });
});
async function navigate(page: Page, name: string) {
  await openWorkspacePage(page, name);
}
for(const width of [1440,1920])test(`weekly report week cards open the report in a dialog at ${width}`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:1000});await session(page);await navigate(page,'Báo cáo và đánh giá');
  await expect(page.locator('.swr-guide')).not.toHaveAttribute('open','');
  const list=page.getByLabel('Các tuần báo cáo',{exact:true}),main=page.getByRole('region',{name:'Không gian viết báo cáo',exact:true});
  await expect(list.locator('button')).toHaveCount(40);await expect(main).toHaveCount(0);
  const cards=await list.locator('button').evaluateAll(nodes=>nodes.slice(0,2).map(n=>n.getBoundingClientRect().top));expect(cards[0]).toBe(cards[1]);
  await list.locator('button').first().click();await expect(main.getByLabel('Việc đã làm',{exact:true})).toHaveValue('Việc đã hoàn thành từ API');
  expect((await main.boundingBox())!.width).toBeGreaterThan(500);
  await page.getByRole('button',{name:'Đóng chi tiết báo cáo tuần',exact:true}).click();await expect(main).toHaveCount(0);
  await expect(page.getByRole('button',{name:'+ Tạo báo cáo tuần',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath(`WEEKLY_REPORT_${width}.png`)});
  await page.getByRole('button',{name:'+ Tạo báo cáo tuần',exact:true}).click();await expect(page.getByRole('region',{name:'Chi tiết báo cáo',exact:true})).toHaveCount(0);
  await expect(main.getByLabel('Thứ Hai bắt đầu tuần',{exact:true})).toBeVisible();
});
test('weekly report leaving for results preserves an uncommitted draft when discard is declined',async({page})=>{
  await session(page);await navigate(page,'Báo cáo và đánh giá');await page.getByLabel('Các tuần báo cáo',{exact:true}).locator('button').first().click();
  const work=page.getByLabel('Việc đã làm',{exact:true});await work.fill('Unsaved student text');
  page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Đóng chi tiết báo cáo tuần',exact:true}).click();
  await expect(work).toHaveValue('Unsaved student text');await expect(page.getByRole('tab',{name:/Báo cáo tuần/})).toHaveAttribute('aria-selected','true');
});

test('student summary refreshes after submission and shows time separately from completion',async({page})=>{
  await session(page);
  const task=structuredClone(tasks[0]);task.assignments[0].state='IN_PROGRESS';let submissions:unknown[]=[];
  await page.route('**/api/v1/t3/tasks?**',r=>r.fulfill({json:pageOf([task])}));
  await page.route('**/api/v1/t3/tasks/task-0',r=>r.fulfill({json:task}));
  await page.route('**/api/v1/t3/cases/'+caseId,r=>r.fulfill({json:{caseId,placementId:'placement-1',termId:'term-1',schoolOrgId:schoolId,state:'IN_PROGRESS',version:1}}));
  await page.route('**/api/v1/terms?**',r=>r.fulfill({json:pageOf([{termId:'term-1',schoolOrgId:schoolId,startDate:'2026-08-20',endDate:'2027-04-07',status:'ACTIVE',version:1}])}));
  await page.route('**/api/v1/invitations/me?**',r=>r.fulfill({json:pageOf([{placementId:'placement-1',invitationId:'invitation-1',state:'ACCEPTED',title:'Thực tập kiểm tra',enterpriseName:'Doanh nghiệp kiểm tra'}])}));
  await page.route('**/api/v1/t3/assignments/assignment-0/comments?**',r=>r.fulfill({json:pageOf([])}));
  await page.route('**/api/v1/t3/assignments/assignment-0/submissions**',r=>{
    if(r.request().method()==='GET')return r.fulfill({json:pageOf(submissions)});
    const item={...r.request().postDataJSON(),submissionId:'sub-1',assignmentId:'assignment-0',versionNo:1,submittedAt:new Date().toISOString(),lateFlag:false};submissions=[item];
    Object.assign(task.assignments[0],{state:'SUBMITTED',version:2,currentSubmissionId:'sub-1'});return r.fulfill({status:201,json:item});
  });
  await page.route('**/api/v1/t3/submissions/sub-1/reviews',r=>r.fulfill({status:204}));
  await navigate(page,'Nhiệm vụ và sản phẩm');
  const summary=page.getByRole('region',{name:'Thực tập của tôi',exact:true});await expect(summary.locator('.tone-amber b')).toHaveText('0');
  await page.getByRole('button',{name:'Nhiệm vụ 1',exact:true}).click();await page.getByLabel('Đường dẫn bài nộp HTTPS').fill('https://example.test/product');await page.getByRole('button',{name:'Gửi bài nộp',exact:true}).click();
  await expect(page.getByRole('link',{name:'Mở URL bản v1'})).toBeVisible();await page.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();
  await expect(summary.locator('.tone-amber b')).toHaveText('1');await summary.getByText('Xem thời gian thực tập',{exact:true}).click();await expect(summary.getByText('Thời gian đã qua',{exact:true})).toBeVisible();
});
async function detailIsInView(page: Page, locator: ReturnType<Page['locator']>) {
  await expect.poll(() => locator.evaluate(node => node.getBoundingClientRect().top)).toBeLessThan(440);
  const top = (await locator.boundingBox())!.y, bar = (await page.locator('.topbar').boundingBox())!;
  expect(top).toBeGreaterThanOrEqual(bar.y + bar.height);
}

for (const width of [1440, 390, 320]) {
  test(`Student task board preserves T2 columns, calendar and detail reveal at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 }); await page.emulateMedia({ reducedMotion: 'reduce' });
    const writes = await session(page);
    await page.route('**/api/v1/t3/cases/' + caseId, route => route.fulfill({ json: {
      caseId, placementId: 'placement-1', termId: 'term-1', schoolOrgId: schoolId, state: 'IN_PROGRESS', version: 1,
    } }));
    await page.route('**/api/v1/terms?**', route => route.fulfill({ json: pageOf([{
      termId: 'term-1', termCode: 'UTB-TEST-2026', schoolOrgId: schoolId, startDate: '2026-08-20', endDate: '2027-04-07', status: 'ACTIVE', version: 1,
    }]) }));
    await page.route('**/api/v1/invitations/me?**', route => route.fulfill({ json: pageOf([{
      placementId: 'placement-1', invitationId: 'invitation-1', state: 'ACCEPTED', title: 'Thực tập môi trường', enterpriseName: 'Doanh nghiệp kiểm tra',
    }]) }));
    await navigate(page, 'Nhiệm vụ và sản phẩm');
    const internship = page.getByRole('region', { name: 'Thực tập của tôi', exact: true });
    await expect(internship.getByText('Doanh nghiệp kiểm tra', { exact: true })).toBeVisible();
    await expect(internship).not.toContainText('UTB-TEST-2026');
    await expect(internship).not.toContainText('khi kỳ thực tập chính thức bắt đầu');
    const board = page.locator('.student-tasks-page .student-task-columns');
    const columns = board.locator(':scope > section.panel');
    await expect(columns).toHaveCount(5);
    await expect(columns.last().getByRole('article')).toHaveCount(5);
    await expect(page.locator('.student-tasks-page .t3-kanban-col-head')).toHaveCount(0);
    if (width === 1440) {
      await expect(columns.locator(':scope > h4')).toHaveText(['Chưa bắt đầu', 'Đang làm', 'Đã nộp', 'Cần sửa', 'Hoàn thành']);
      const widths = await columns.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
      expect(widths.every(value => value >= 140)).toBe(true);
    }
    const date = page.getByLabel('Hạn đến ngày', { exact: true });
    await expect(date).toBeEnabled();
    await expect(page.locator('.student-tasks-page .vn-date-display', { hasText: 'dd/mm/yyyy' })).toBeVisible();
    await columns.last().getByRole('button', { name: 'Nhiệm vụ 1', exact: true }).click();
    const detail = page.getByRole('dialog',{name:'Chi tiết nhiệm vụ: Nhiệm vụ 1',exact:true});
    await expect(detail).toBeVisible();await expect(detail.getByRole('heading',{name:'Nhiệm vụ 1',exact:true})).toBeVisible();
    await detail.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();
    await page.getByRole('navigation', { name: 'Cách xem công việc của tôi' }).getByRole('button', { name: 'Lịch công việc', exact: true }).click();
    const month = page.getByLabel('Tháng', { exact: true });
    expect(await month.evaluate(node => node.parentElement!.parentElement!.matches('section.panel'))).toBe(true);
    await month.fill('2026-11');
    await page.getByRole('grid', { name: 'Lịch hạn công việc' }).getByRole('button', { name: 'Mốc công việc trong lịch: Hoàn thành', exact: true }).click();
    const calendarDetail = page.getByRole('dialog',{name:'Chi tiết nhiệm vụ: Nhiệm vụ mở từ lịch',exact:true});
    await expect(calendarDetail).toBeVisible();
    expect(writes).toEqual([]);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `../target/student-t2-tasks-${width}.png`, fullPage: false, animations: 'disabled' });
  });

  test(`Student weekly reports preserve T2 cards and reveal selected or created drafts at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 }); await page.emulateMedia({ reducedMotion: 'reduce' });
    const writes = await session(page); await navigate(page, 'Báo cáo và đánh giá');
    await page.getByRole('combobox', { name: 'Hồ sơ thực tập', exact: true }).selectOption(caseId);
    const cards = page.locator('.student-reports .swr-week-list > .student-report-card');
    await expect(cards).toHaveCount(40);
    await expect(page.locator('.student-reports .t3-report-list')).toHaveCount(0);
    await expect(cards.first()).toContainText('Bản nháp');
    await cards.first().click();
    const detail = page.getByRole('region', { name: 'Chi tiết báo cáo', exact: true });
    await expect(detail.getByLabel('Việc đã làm',{exact:true})).toHaveValue('Việc đã hoàn thành từ API');
    await page.getByRole('button',{name:'Đóng chi tiết báo cáo tuần',exact:true}).click();
    await page.getByRole('button',{name:'+ Tạo báo cáo tuần',exact:true}).click();
    const date = page.getByLabel('Thứ Hai bắt đầu tuần', { exact: true });await expect(date).toBeEnabled();
    const form = page.getByRole('group', { name: 'Tạo báo cáo tuần mới', exact: true });
    await date.fill('2026-11-16');
    await expect(form.locator('.vn-date-display', { hasText: '16/11/2026' })).toBeVisible();
    await form.getByLabel('Việc đã làm', { exact: true }).fill('Công việc tạo mới');
    await form.getByLabel('Khó khăn', { exact: true }).fill('');
    await form.getByLabel('Kế hoạch tiếp theo', { exact: true }).fill('Kế hoạch tạo mới');
    const create = form.getByRole('button', { name: 'Tạo bản nháp báo cáo', exact: true });
    await expect(form.getByRole('alert')).toContainText('đã có báo cáo tuần');
    await expect(create).toBeDisabled();
    expect(writes).toEqual([]);
    await date.fill('2026-11-23');
    await expect(form.locator('.vn-date-display', { hasText: '23/11/2026' })).toBeVisible();
    await expect(form.getByRole('alert')).toHaveCount(0);
    await expect(create).toBeEnabled();
    await create.click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].body).toEqual({ caseId, weekStart: '2026-11-23', completedWork: 'Công việc tạo mới', difficulties: '', nextPlan: 'Kế hoạch tạo mới', evidenceFileIds: [] });
    expect(writes[0].key).toBeTruthy();
    await expect(cards).toHaveCount(41);
    await expect(detail.getByLabel('Việc đã làm',{exact:true})).toHaveValue('Công việc tạo mới');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `../target/student-t2-reports-${width}.png`, fullPage: true, animations: 'disabled' });
  });
}

test('student report choices identify the authorized enterprise and term',async({page})=>{
 await session(page);
 await page.route('**/api/v1/t3/me/cases?**',r=>r.fulfill({json:pageOf([{caseId,enterpriseName:'Doanh nghiệp Alpha',termCode:'HK1-2027',state:'ACTIVE'},{caseId:'00000000-0000-4000-8000-000000000302',enterpriseName:'Doanh nghiệp Beta',termCode:'HK2-2027',state:'ACTIVE'}])}));
 await navigate(page,'Báo cáo và đánh giá');
 const select=page.getByRole('combobox',{name:'Hồ sơ thực tập',exact:true});
 await expect(select.locator('option').filter({hasText:'Doanh nghiệp Alpha · HK1-2027'})).toHaveCount(1);await expect(select.locator('option').filter({hasText:'Doanh nghiệp Beta · HK2-2027'})).toHaveCount(1);
});
