import { expect, test, type Page } from '@playwright/test';
import { cohort, grants, group, hr, ids, me, mentor, mockContextLabels } from './fixtures/internship';
import { openWorkspacePage } from './helpers/workspace';
import {isSessionActivity} from './helpers/session-activity';

test.use({ locale: 'en-US' });
const rows = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });

async function workspace(page: Page, schoolRole: 'HR' | 'MENTOR' | 'SCHOOL_STAFF', withContent = false, hrCanInvite = true) {
  const assignment = schoolRole === 'HR' ? hr : mentor;
  const school = schoolRole === 'SCHOOL_STAFF';
  const schoolPermissions = ['t3:workspace:read', 't3:grades:publish', 't3:result_policy:manage', 't3:coordination:manage', 't3:cases:close', 't3:enterprise_quality:school:write'];
  const requests: { path: string; method: string; context: string | undefined; body: unknown }[] = [];
  await page.clock.install({ time: new Date('2026-11-19T10:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/v1/**', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1', '');
    if(isSessionActivity(request))return route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});
    requests.push({ path: path + url.search, method: request.method(), context: request.headers()['x-context-assignment-id'], body: request.method() === 'GET' ? null : request.postDataJSON() });
    if (path === '/auth/me') return route.fulfill({ json: school ? { ...me, memberships: [{ role: 'SCHOOL_STAFF', organizationId: ids.school }] } : me });
    if (path.endsWith('/permissions')) return route.fulfill({ json: [school ? { role: 'SCHOOL_STAFF', organizationId: ids.school, permissions: schoolPermissions }
      : { ...grants[0], permissions: [...grants[0].permissions, ...(schoolRole === 'HR' ? hrCanInvite ? ['t3:mentor:invite'] : [] : ['t3:task:create']), ...(withContent ? ['internship:enterprise:evaluate', 't3:grade_visibility:manage', 't3:coordination:manage', 't3:hiring_interest:manage'] : [])] }] });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'test-csrf' } });
    if (path === '/auth/me/navigation-school-scopes') return route.fulfill({ json: school ? schoolPermissions.map(permissionCode => ({
      schoolOrgId: ids.school, termId: ids.term, permissionCode, validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
    })) : [] });
    if (path === '/t3/context-assignments/me') return route.fulfill({ json: [assignment] });
    if (path === '/t3/case-directory') return route.fulfill({json:rows([{caseId:ids.case,schoolOrgId:ids.school,termId:ids.term,enterpriseOrgId:ids.enterprise,displayName:'Sinh viên thử nghiệm',studentCode:'SV001',enterpriseName:'Doanh nghiệp thử',state:'IN_PROGRESS',version:2,startDate:'2026-08-20',endDate:'2027-04-07'}])});
    if (path === '/t3/case-directory/'+ids.case+'/coordination-owners') return route.fulfill({json:[{userId:ids.user,displayName:'Cán bộ thử nghiệm'}]});
    if (path === '/t3/cases/'+ids.case) return route.fulfill({json:{caseId:ids.case,placementId:ids.other,studentUserId:ids.user,schoolOrgId:ids.school,enterpriseOrgId:ids.enterprise,termId:ids.term,state:'IN_PROGRESS',version:2}});
    if (path === '/t3/cases/'+ids.case+'/close/readiness') return route.fulfill({json:{caseId:ids.case,version:2,active:true,endDateReached:false,allTasksCompleted:false,allReportsReviewed:false,evaluationPublished:false,ready:false,endDate:'2027-04-07',requiredReportWeeks:33,reviewedReportWeeks:0}});
    if (path === '/t3/cohorts') return route.fulfill({ json: rows([cohort]) });
    if (path === '/terms') return route.fulfill({ json: rows([{ termId: ids.term, schoolOrgId: ids.school,
      termCode: 'utb-synth-20261128-v1-2026-2027', startDate: '2026-08-20', endDate: '2027-04-07' }]) });
    if (path.endsWith('/groups')) return route.fulfill({ json: rows([group]) });
    if (withContent && path === '/t3/tasks') return route.fulfill({ json: rows([{
      taskId: ids.other, groupId: ids.group, title: 'Kiểm thử giao diện với tên nhiệm vụ dài và nhiều nội dung cần theo dõi',
      description: 'Đối chiếu bố cục, trường nhập và thao tác trong phạm vi thực tập. '.repeat(8), dueAt: '2026-11-25T10:00:00Z',
      priority: 'HIGH', lateAllowed: true, version: 1,
      assignments: [{ assignmentId: ids.other, caseId: ids.case, studentUserId: ids.user, state: 'IN_PROGRESS', version: 1, currentSubmissionId: null }]
    }]) });
    if (withContent && path.endsWith('/dashboard')) return route.fulfill({ json: {
      cohortCount: 1, caseCount: 10, groupCount: 2, mentorCount: 2,
      assignmentCounts: ['NEW', 'IN_PROGRESS', 'SUBMITTED', 'REVISION_REQUIRED', 'COMPLETED'].map(state => ({ state, count: state === 'IN_PROGRESS' ? 10 : 0 })),
      lateAssignmentCount: 2, pendingReviewCount: 3
    } });
    if (withContent && path === '/t3/evaluations') return route.fulfill({ status: 204 });
    if (withContent && path === '/t3/mentor-evaluation-templates') return route.fulfill({ json: rows([{
      name: 'Quality',groupId:null,caseId:null,managed:false,template:{templateId: ids.other, templateVersion: 1, criteria: [{ criterionCode: 'QUALITY', label: 'Chất lượng sản phẩm và khả năng phối hợp trong nhóm thực tập', weight: 100 }]}
    }]) });
    if (path.endsWith('/groups:auto')) return route.fulfill({ status: 422, json: { errorCode: 'NO_GROUPABLE_CASES', requestId: 'test-grouping-request', fieldErrors: [] } });
    return route.fulfill({ json: rows([]) });
  });
  await mockContextLabels(page);
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, school ? 'Quản lý thực tập' : 'Không gian thực tập');
  if (!school) {
    await page.getByLabel('Phân công đang làm việc', { exact: true }).selectOption(assignment.id);
    await page.getByLabel('Đợt thực tập', { exact: true }).selectOption(ids.cohort);
  }
  return requests;
}

test('school operations hides empty quality evaluation and keeps student grades in their own page', async ({ page }) => {
  const requests = await workspace(page, 'SCHOOL_STAFF', true);
  const term = page.getByRole('combobox', { name: 'Kỳ quản lý thực tập' });
  await expect(term.locator('option', { hasText: 'Kỳ thực tập 2026–2027 · 20/08/2026 – 07/04/2027' })).toHaveCount(1);
  await term.selectOption(ids.term);
  await expect.poll(()=>requests.some(r=>r.path.startsWith('/t3/enterprise-quality/templates?'))).toBe(true);
  await expect(page.getByLabel('Phân bố tiến độ nhiệm vụ')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Đánh giá chất lượng doanh nghiệp' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Đánh giá sinh viên trong kỳ' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('button', { name: 'Đánh giá thực tập' })).toBeVisible();
  expect(requests.some(request => request.path.startsWith('/t3/school/evaluations'))).toBe(false);
});

for (const role of ['HR', 'MENTOR'] as const) test(`${role} uses the shared group tabs with role-specific actions`, async ({page}) => {
  await workspace(page,role,true);
  if(role==='HR')await openWorkspacePage(page,'Nhóm thực tập');
  const name='Sinh viên thử nghiệm';
  await page.route('**/api/v1/t3/groups/*/members', route => route.fulfill({json:{
    groupId:group.groupId,groupVersion:group.version,members:[{caseId:ids.case,studentName:name,studentCode:null,state:'IN_PROGRESS'}],unassigned:[],
  }}));
  await page.getByRole('button',{name:'Xem nhóm '+group.code,exact:true}).click();
  const tabs=page.getByRole('tablist',{name:'Điều hướng nhóm thực tập',exact:true});
  await expect(tabs.getByRole('tab')).toHaveText(['Tổng quan','Thành viên','Nhiệm vụ','Báo cáo','Trao đổi','Lịch họp']);
  await tabs.getByRole('tab',{name:'Thành viên',exact:true}).click();
  const roster=page.getByRole('region',{name:'Danh sách sinh viên trong nhóm',exact:true});
  await expect(roster.getByRole('rowheader',{name,exact:true})).toBeVisible();
  await expect(page.getByText('Thêm sinh viên vào nhóm',{exact:true})).toHaveCount(role==='HR'?1:0);
  await tabs.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();
  await expect(page.getByRole('button',{name:'Bảng tiến độ',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:'Giao nhiệm vụ mới',exact:true})).toHaveCount(role==='MENTOR'?1:0);
  await tabs.getByRole('tab',{name:'Báo cáo',exact:true}).click();
  await expect(page.getByRole('region',{name:'Chọn sinh viên',exact:true}).getByRole('button',{name,exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Nhận xét báo cáo của nhiều sinh viên',exact:true})).toHaveCount(role==='MENTOR'?1:0);
});

for (const viewer of ['HR', 'HR_WITHOUT_INVITE', 'MENTOR'] as const) test(`${viewer} uses only the permitted Mentor chatbot actions`, async ({ page }) => {
  const role = viewer === 'MENTOR' ? 'MENTOR' : 'HR';
  const requests = await workspace(page, role, true, viewer === 'HR');
  const invitations: { key?: string; context?: string; body: unknown }[] = [];
  await page.route('**/api/v1/collaboration/status', route => route.fulfill({ json: { enabled: true } }));
  await page.route('**/api/v1/collaboration/conversations?*', route => route.fulfill({ json: {
    id: ids.other, state: 'OPEN', version: 1, latestSequence: 0, lastReadSequence: 0, readCursorVersion: 0, unreadCount: 0, capabilities: ['READ', 'SEND_TEXT'],
  } }));
  await page.route('**/api/v1/t3/mentor-invitations', route => {
    const request = route.request();
    invitations.push({ key: request.headers()['idempotency-key'], context: request.headers()['x-context-assignment-id'], body: request.postDataJSON() });
    if (invitations.length === 1) return route.fulfill({ status: 503, json: { errorCode: 'UNAVAILABLE' } });
    return route.fulfill({ status: 202, json: { invitationId: ids.other, state: 'NEW_IDENTITY_PENDING',
      enterpriseOrgId: ids.enterprise, termId: ids.term, groupIds: [ids.group] } });
  });
  if (role === 'HR') await openWorkspacePage(page, 'Nhóm thực tập');
  await page.getByRole('button', { name: 'Xem nhóm ' + group.code, exact: true }).click();
  await page.getByRole('tab', { name: 'Trao đổi', exact: true }).click();
  await page.getByRole('button', { name: '@chatbot', exact: true }).click();
  const quick = page.getByRole('button', { name: 'Mời và tạo tài khoản Mentor', exact: true });
  await expect(quick).toHaveCount(viewer === 'HR' ? 1 : 0);
  const panel = page.getByRole('region', { name: 'Luồng hoạt động của Mentor' });
  const composer = page.getByRole('textbox', { name: 'Nội dung tin nhắn' });
  const command = async (text: string) => {
    await composer.fill(text);
    await page.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
    await expect(panel).toBeVisible();
  };
  if (viewer === 'HR') {
    await quick.click();
    await expect(panel.getByLabel('Email Mentor')).toHaveValue('');
    await panel.getByRole('button', { name: 'Đóng', exact: true }).click();
    await command('@chatbot tạo mentor');
    await expect(panel.getByLabel('Email Mentor')).toHaveValue('');
  }
  const email = 'mentor.moi@example.test';
  await command('@chatbot mời mentor ' + email);
  await expect(panel.getByRole('listitem')).toHaveCount(4);
  expect(invitations).toHaveLength(0);
  if (viewer === 'HR') {
    await expect(panel).toContainText('Nhóm hướng dẫn');
    await expect(panel.getByLabel('Email Mentor')).toHaveValue(email);
    await panel.getByLabel('Căn cứ phân công').fill('Phân công hướng dẫn nhóm');
    await panel.getByRole('button', { name: 'Gửi lời mời kích hoạt Mentor' }).click();
    await panel.getByRole('button', { name: 'Thử lại thao tác vừa gửi' }).click();
    await expect(panel.getByRole('status')).toContainText('Chờ tạo tài khoản');
    await expect(panel.getByRole('link')).toHaveAttribute('href', '/enterprise/mentor-invitations');
    expect(invitations).toHaveLength(2);
    expect(invitations[0]).toEqual({ key: expect.any(String), context: ids.hr, body: {
      email, enterpriseOrgId: ids.enterprise, termId: ids.term, groupIds: [ids.group], decisionRef: 'Phân công hướng dẫn nhóm',
    } });
    expect(invitations[1]).toEqual(invitations[0]);
    await panel.getByRole('button', { name: 'Đưa thông báo vào ô chat' }).click();
    await expect(composer).toHaveValue(/^Nhóm đã gửi lời mời người hướng dẫn/);
    await expect(composer).not.toHaveValue(/example\.test/);
  } else {
    await command('@chatbot luồng mentor');
    await expect(panel.getByRole('listitem')).toHaveCount(4);
    await expect(panel.getByLabel('Email Mentor')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Gửi lời mời kích hoạt Mentor' })).toHaveCount(0);
    expect(invitations).toHaveLength(0);
  }
  expect(requests.filter(request => request.method === 'POST' && /\/messages|\/assistant\/chat|\/ai-/.test(request.path))).toEqual([]);
});

for (const width of [1440, 390, 320]) test(`Mentor presentation keeps selected tabs and a Vietnamese calendar month at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  const requests = await workspace(page, 'MENTOR');
  await page.getByRole('button', { name: 'Xem nhóm ' + group.code, exact: true }).click();await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();
  const calendar = page.getByRole('button', { name: 'Lịch công việc', exact: true });
  await calendar.click();
  await calendar.hover();
  await expect(calendar).toHaveCSS('background-color', 'rgb(231, 246, 240)');
  const month = page.getByLabel('Tháng', { exact: true });
  await month.fill('2026-11');
  const display = month.locator('..').locator('.vn-date-display');
  await expect(display).toHaveText('Tháng 11/2026');
  await expect(display).toBeVisible();
  await expect(month).toHaveValue('2026-11');
  await month.fill('2026-02');
  await expect(display).toHaveText('Tháng 2/2026');
  const grid = page.getByRole('grid', { name: 'Lịch hạn công việc' });
  await expect(grid.getByRole('gridcell')).toHaveCount(28);
  const expectedFrom = await page.evaluate(() => new Date('2026-02-01T00:00:00').toISOString());
  await expect.poll(() => requests.some(request => {
    const url = new URL(request.path, 'http://fixture.test');
    return url.pathname === '/t3/calendar' && url.searchParams.get('from') === expectedFrom && request.context === ids.mentor;
  })).toBe(true);
  expect(requests.filter(request => request.method !== 'GET')).toEqual([]);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.screenshot({ path: `../target/t3-consistent-calendar-${width}.png`, fullPage: true, animations: 'disabled' });
});

test('HR grouping explains an empty candidate list while retaining the T3 DTO and context', async ({ page }) => {
  const requests = await workspace(page, 'HR');
  const menu = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true });
  if (await menu.isVisible()) await menu.click();
  await openWorkspacePage(page, "Nhóm thực tập");
  await page.getByRole('button', { name: 'Xem trước nhóm', exact: true }).click();
  await expect(page.getByText(/Không còn hồ sơ chưa được phân nhóm trong đợt này/)).toBeVisible();
  const writes = requests.filter(request => request.method !== 'GET');
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ path: '/t3/cohorts/' + ids.cohort + '/groups:auto', context: ids.hr,
    body: { mode: 'PREVIEW', groupSize: 10, expectedCohortVersion: cohort.version } });
});

async function layoutIssues(page: Page) {
  return page.evaluate(() => {
    const issues: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('Page overflows horizontally');
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect(), style = getComputedStyle(element);
      return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.position !== 'absolute' && style.position !== 'fixed';
    };
    const name = (element: Element) => (element.className || element.tagName) + ': ' + element.textContent?.trim().slice(0, 65);
    if (innerWidth > 900) for (const toolbar of document.querySelectorAll('.workspace-native-t3 .t3-grade-toolbar')) {
      const bottoms = [...toolbar.querySelectorAll('input, select, button')].filter(visible).map(control => control.getBoundingClientRect().bottom);
      if (bottoms.length && Math.max(...bottoms) - Math.min(...bottoms) > 1) issues.push('Grade filter fields and actions are misaligned');
    }
    const header = document.querySelector('.workspace-native-t3 .workspace-main > .topbar');
    if (header) {
      const frame = header.getBoundingClientRect();
      for (const element of header.querySelectorAll('.portal-topbar-identity, .portal-topbar-identity > *, .topbar-right, .t3-context-bar')) {
        if (!visible(element)) continue;
        const box = element.getBoundingClientRect();
        if (box.top < frame.top - 1 || box.bottom > frame.bottom + 1) issues.push(`Header content escapes frame: ${name(element)}`);
      }
    }
    for (const parent of document.querySelectorAll('.workspace-main .stack, .workspace-main .button-row, .t3-view-nav, .t3-context-bar, .t3-context-scope, .notification-scope-fields, .t3-inline-form, .workspace-main .section-heading, .workspace-main form, .workspace-main fieldset')) {
      const children = [...parent.children].filter(visible);
      for (let i = 0; i < children.length; i++) for (let j = i + 1; j < children.length; j++) {
        const a = children[i].getBoundingClientRect(), b = children[j].getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3)
          issues.push(`Sibling overlap in ${parent.className}: ${name(children[i])} / ${name(children[j])}`);
      }
    }
    for (const element of document.querySelectorAll('.workspace-native-t3 .content input:not([type="checkbox"]):not([type="radio"]), .workspace-native-t3 .content select, .workspace-native-t3 .content textarea')) {
      if (!visible(element)) continue;
      const frame = element.closest('fieldset, .panel');
      if (!frame || element.closest('.t3-kanban, .t3-table-scroll')) continue;
      const box = element.getBoundingClientRect(), outer = frame.getBoundingClientRect();
      if (box.right > outer.right + 1 || box.left < outer.left - 1) issues.push(`Control escapes card: ${element.getAttribute('aria-label') || element.closest('label')?.textContent?.trim()}`);
      if (element.tagName === 'TEXTAREA' && getComputedStyle(element).display !== 'block') issues.push('Textarea remains inline: ' + element.closest('label')?.textContent?.trim());
    }
    for (const button of document.querySelectorAll('.workspace-native-t3 .content form:not(.t3-inline-form) > :is(label, fieldset, p, small) + button, .workspace-native-t3 .content fieldset > :is(label, p, small) + button')) {
      const label = button.previousElementSibling;
      if (!label || !visible(button) || !visible(label)) continue;
      const field = label.getBoundingClientRect(), action = button.getBoundingClientRect();
      if (Math.min(field.right, action.right) > Math.max(field.left, action.left) && action.top - field.bottom < 12)
        issues.push(`Form action touches preceding field: ${button.textContent?.trim()}`);
    }
    return issues;
  });
}

test('Mentor can review the task suggestions before assigning work', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await workspace(page,'MENTOR',true);
  await page.route('**/api/v1/t3/groups/*/ai-task-plan/validate',route=>route.fulfill({json:{groupId:ids.group}}));
  await page.route('**/api/v1/t3/groups/*/ai-task-plan', route => route.fulfill({json:{
    groupId:ids.group,mode:'fallback',modelUsed:'rule-based-local',canCommit:true,
    privacySummary:'Zero-PII',notice:'API key',termEndDate:null,
    members:[{caseId:ids.case,displayLabel:'Sinh viên thử nghiệm',activeTasks:1,revisionTasks:0,overdueTasks:0}],
    tasks:[{draftId:'draft-1',title:'Tổng hợp kết quả khảo sát',description:'Nộp một bảng kết quả.',priority:'NORMAL',
      dueAt:'2026-12-22T10:00:00Z',assignees:[{caseId:ids.case,displayLabel:'Sinh viên thử nghiệm'}],reason:'',warnings:[]}],
  }}));
  await page.getByRole('button',{name:'Xem nhóm '+group.code,exact:true}).click();
  await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();
  await page.getByRole('button',{name:'AI chia việc',exact:true}).click();
  const planner=page.getByRole('region',{name:'Chia việc cho nhóm',exact:true});
  await planner.getByRole('button',{name:'Điền ví dụ',exact:true}).click();
  await expect(planner.getByRole('textbox',{name:'Những việc cần làm'})).not.toHaveValue('');
  await planner.getByRole('button',{name:'Gợi ý chia việc',exact:true}).click();
  await planner.getByRole('button',{name:'Thêm gợi ý 1',exact:true}).click();
  await expect(planner.getByRole('heading',{name:'Xem lại trước khi giao'})).toBeVisible();
  await expect(planner.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true})).toBeEnabled();
  await expect(planner).not.toContainText(/Zero-PII|API key|rule-based-local/);
  // Desktop-only review: keep the current desktop viewport for the remaining assertions.
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(1);
});

for (const width of [1280, 1440, 1920, 1024, 768, 390, 320]) test(`T3 cards and controls do not overlap across workbench views at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  const requests = await workspace(page, 'MENTOR', true);
  await page.getByRole('button', { name: 'Xem nhóm ' + group.code, exact: true }).click();await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();
  const issues: string[] = [];
  const check = async (stage: string) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    issues.push(...(await layoutIssues(page)).map(issue => stage + ': ' + issue));
    await page.screenshot({ path: testInfo.outputPath(stage + '.png'), fullPage: true, animations: 'disabled' });
  };
  for (const [stage, label] of [['board', 'Bảng tiến độ'], ['list', 'Danh sách nhiệm vụ'], ['create', 'Giao nhiệm vụ mới'], ['calendar', 'Lịch công việc']] as const) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await check(stage);
  }
  await page.getByRole('tab', { name: 'Báo cáo', exact: true }).click();
  await page.getByRole('region', { name: 'Chọn sinh viên', exact: true }).getByRole('button').click();
  await check('reports');
  const navigate = (label: string) => openWorkspacePage(page, label);
  await navigate('Quản lý thực tập');
  await page.getByRole('combobox', { name: 'Phân công quản lý thực tập', exact: true }).selectOption(ids.mentor);
  await expect(page.getByLabel('Phân bố tiến độ nhiệm vụ', { exact: true })).toBeVisible();
  await check('operations');
  const caseForm = page.getByRole('region',{name:'Danh sách hồ sơ thực tập',exact:true});
  const openCase = caseForm.getByRole('button', { name: 'Mở hồ sơ', exact: true });
  const search=caseForm.getByRole('textbox',{name:'Tìm sinh viên, MSSV hoặc doanh nghiệp',exact:true});
  await search.fill('không có hồ sơ này');await expect(openCase).toHaveCount(0);
  await search.fill(ids.case);
  await expect(openCase).toBeEnabled();
  await caseForm.screenshot({ path: testInfo.outputPath('case-form-spacing.png'), animations: 'disabled' });
  await navigate('Đánh giá thực tập');
  await page.getByRole('combobox', { name: 'Phân công đánh giá', exact: true }).selectOption(ids.mentor);
  await page.getByRole('group', { name: 'Danh sách sinh viên trong nhóm', exact: true }).getByRole('button', { name: new RegExp(ids.case.slice(-6), 'i') }).click();
  await page.getByRole('combobox', { name: 'Mẫu đánh giá áp dụng', exact: true }).selectOption(ids.other + ':1');
  await check('evaluation');
  expect(requests.filter(request => request.method !== 'GET')).toEqual([]);
  expect(issues).toEqual([]);
});

for (const width of [1280, 1440, 1920, 768, 320]) test(`HR expanded cohort and mentor forms stay within their cards at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  const requests = await workspace(page, 'HR', true);
  const issues: string[] = [];
  const navigate = (label: string) => openWorkspacePage(page, label);
  const check = async (stage: string) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    issues.push(...(await layoutIssues(page)).map(issue => stage + ': ' + issue));
    await page.screenshot({ path: testInfo.outputPath(stage + '.png'), fullPage: true, animations: 'disabled' });
  };
  await navigate('Đợt thực tập');
  await page.getByRole('button', { name: '+ Tạo đợt thực tập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tạo đợt thực tập', exact: true })).toBeVisible();
  await check('cohort-create-and-intake');
  await navigate('Nhóm thực tập');
  await page.getByRole('button', { name: 'Xem nhóm ' + group.code, exact: true }).click();await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();
  await check('group-management');
  await navigate('Người hướng dẫn');
  const openGroup = page.getByRole('button', { name: 'Xem nhóm ' + group.code, exact: true });
  // The mentor page loads its own group list; click waits for that response.
  await openGroup.click();
  await expect(page.getByRole('heading', { name: 'Mời Mentor cho Nhóm ' + group.code, exact: true })).toBeVisible();
  await check('mentor-invitation');
  expect(requests.filter(request => request.method !== 'GET')).toEqual([]);
  expect(issues).toEqual([]);
});

async function expandedRecords(page: Page) {
  const reportId = '00000000-0000-4000-8000-000000000030';
  const fileId = '00000000-0000-4000-8000-000000000042';
  const evaluationFile = '00000000-0000-4000-8000-000000000043';
  const title = 'Nhiệm vụ có bài nộp đang chờ nhận xét';
  const task = { taskId: ids.other, title, description: 'Mô tả nhiệm vụ và các yêu cầu cần kiểm tra. '.repeat(6), groupId: ids.group,
    dueAt: '2026-11-25T10:00:00Z', priority: 'HIGH', lateAllowed: true, version: 1,
    assignments: [{ assignmentId: ids.other, caseId: ids.case, studentUserId: ids.user, state: 'SUBMITTED', version: 2, currentSubmissionId: 'submission' }] };
  const report = { reportId, caseId: ids.case, weekStart: '2026-11-16', revisionNo: 1, version: 2, state: 'SUBMITTED',
    completedWork: 'Công việc đã hoàn thành cần được Mentor nhận xét. '.repeat(8), difficulties: 'Khó khăn khi phối hợp và xử lý dữ liệu.', nextPlan: 'Hoàn thiện phần còn lại.',
    evidenceFileIds: [fileId], dueAt: '2026-11-24T10:00:00Z', submittedAt: '2026-11-19T09:00:00Z', reviewedAt: null, lateFlag: false };
  const rubric = { templateId: ids.other, templateVersion: 1, criteria: [{ criterionCode: 'QUALITY', label: 'Chất lượng sản phẩm và phối hợp công việc', weight: 100 }] };
  const evaluation = { evaluationId: ids.other, caseId: ids.case, template: rubric, scores: [{ criterionCode: 'QUALITY', score: 4, comment: 'Nội dung nhận xét đã lưu.', evidenceFileIds: [evaluationFile] }],
    total100: 80, state: 'DRAFT', revisionNo: 1, version: 2, publishedAt: null, decisionRef: null };
  const openedCase = { caseId: ids.case, placementId: ids.other, studentUserId: ids.user, schoolOrgId: ids.school, enterpriseOrgId: ids.enterprise, termId: ids.term, state: 'IN_PROGRESS', version: 2 };
  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url()), path = url.pathname.replace('/api/v1', '');
    if (path === '/t3/tasks') return route.fulfill({ json: rows([task]) });
    if (path === '/t3/tasks/' + ids.other) return route.fulfill({ json: task });
    if (path === '/t3/calendar') return route.fulfill({ json: rows([{ taskId: task.taskId, assignmentId: ids.other, title, dueAt: task.dueAt, state: 'SUBMITTED' }]) });
    if (path.endsWith('/submissions')) return route.fulfill({ json: rows([{ submissionId: 'submission', assignmentId: ids.other, versionNo: 1, fileIds: [fileId],
      url: 'https://example.test/deliverable', note: 'Nội dung bài nộp cần kiểm tra.', submittedAt: '2026-11-18T10:00:00Z', lateFlag: false }]) });
    if (path.startsWith('/t3/submissions/') && path.endsWith('/reviews')) return route.fulfill({ status: 204 });
    if (path.endsWith('/comments')) return route.fulfill({ json: rows([{ commentId: ids.other, assignmentId: ids.other, authorUserId: ids.user,
      text: 'Trao đổi dài về nhiệm vụ để kiểm tra nội dung xuống dòng. '.repeat(8), createdAt: '2026-11-18T10:00:00Z' }]) });
    if (path === '/t3/reports') return route.fulfill({ json: rows([report]) });
    if (path === '/t3/reports/' + reportId) return route.fulfill({ json: report });
    if (path === '/t3/evaluations') return route.fulfill({ json: evaluation });
    if (path === '/t3/evaluations/' + ids.other + '/history') return route.fulfill({ json: rows([evaluation]) });
    if (path === '/t3/school/evaluations') return route.fulfill({ json: rows([{ ...evaluation, state: 'SUBMITTED' }]) });
    if (path === '/t3/cases/' + ids.case) return route.fulfill({ json: openedCase });
    if (path.endsWith('/hiring-interest')) return route.fulfill({ json: { caseId: ids.case, interested: true, note: 'Tiếp tục trao đổi sau thực tập.', version: 1, updatedAt: null } });
    if (path === '/t3/school/issues') return route.fulfill({ json: rows([{ issueId: ids.other, caseId: ids.case, category: 'COMMUNICATION',
      description: 'Phối hợp với người hướng dẫn để làm rõ công việc. '.repeat(8), state: 'OPEN', ownerUserId: ids.user, version: 1, createdAt: '2026-11-18T10:00:00Z', updatedAt: '2026-11-18T10:00:00Z' }]) });
    if (path.includes('visibility')) return route.fulfill({ json: { enabled: true, version: 1, schoolOrgId: ids.school, enterpriseOrgId: ids.enterprise,
      termId: ids.term, caseId: url.searchParams.get('caseId'), scope: url.searchParams.has('caseId') ? 'CASE' : 'ORGANIZATION_TERM' } });
    if (path === '/t3/enterprise-quality/templates') return route.fulfill({ json: rows([{ templateId: ids.other, version: 1,
      criteria: [{ code: 'COOPERATION', label: 'Mức độ phối hợp của doanh nghiệp trong quá trình thực tập' }] }]) });
    if (path.startsWith('/files/') && path.endsWith('/metadata')) {
      const evaluation = path.includes(evaluationFile);
      return route.fulfill({ json: { fileId: evaluation ? evaluationFile : fileId, resource: { resourceType: evaluation ? 'EVALUATION' : 'WEEKLY_REPORT', resourceId: evaluation ? ids.other : reportId },
        purpose: evaluation ? 'EVIDENCE' : 'WEEKLY_REPORT', originalName: 'Minh chứng công việc và kết quả thực tập.pdf', contentType: 'application/pdf', sizeBytes: 100,
        sha256: '0'.repeat(64), scanStatus: 'CLEAN', createdAt: '2026-11-18T10:00:00Z', deletedAt: null } });
    }
    return route.fallback();
  });
  return { title };
}

for (const role of ['MENTOR', 'HR', 'SCHOOL_STAFF'] as const) for (const width of [1280, 1440, 1920, 390, 320]) {
  test(`${role} expanded workflows have comfortable form spacing at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const writes: string[] = [];
    page.on('request', request => { if (request.url().includes('/api/') && request.method() !== 'GET' && !isSessionActivity(request)) writes.push(request.url()); });
    await workspace(page, role, true);
    const { title } = await expandedRecords(page);
    const issues: string[] = [];
    const check = async (stage: string) => {
      await page.evaluate(() => window.scrollTo(0, 0));
      issues.push(...(await layoutIssues(page)).map(issue => stage + ': ' + issue));
      await page.screenshot({ path: testInfo.outputPath(stage + '.png'), fullPage: true, animations: 'disabled' });
    };
    if (role === 'MENTOR') {
      await page.getByRole('button', { name: 'Xem nhóm ' + group.code, exact: true }).click();await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();
      await page.getByRole('button', { name: 'Bảng tiến độ', exact: true }).click();
      await page.locator('.t3-kanban').getByRole('button', { name: title, exact: true }).click();
      await expect(page.getByRole('textbox', { name: 'Nhận xét bài nộp', exact: true })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Bài nộp và trao đổi' })).not.toContainText('SUBMITTED');
      await check('submission-review-and-comments');
      const detail = page.getByRole('region', { name: 'Chi tiết nhiệm vụ', exact: true });
      const history = detail.locator('.t3-submission-record');
      const feedback = history.getByRole('region', { name: 'Nhận xét bài nộp đã lưu' });
      await expect(feedback).toHaveText('Bản nộp này chưa có nhận xét.');
      await expect(history.getByRole('button', { name: 'Xem nhận xét bản v1' })).toHaveCount(0);
      await expect.poll(() => history.evaluate(record => {
        const files = record.querySelector('.t3-submission-files')!.getBoundingClientRect();
        const feedback = record.querySelector(':scope > section')!.getBoundingClientRect();
        return feedback.top - files.bottom;
      })).toBeGreaterThanOrEqual(12);
      await page.getByRole('button', { name: 'Lịch công việc', exact: true }).click();
      await expect(detail).toHaveCount(0);
      await page.getByLabel('Tháng', { exact: true }).fill('2026-11');
      await page.getByRole('grid', { name: 'Lịch hạn công việc' }).getByRole('button', { name: new RegExp(title) }).click();
      await expect(detail).toBeVisible();
      await page.getByRole('button', { name: 'Danh sách nhiệm vụ', exact: true }).click();
      const search = page.getByRole('searchbox', { name: 'Tìm nhiệm vụ trên trang' });
      await search.fill('đang chờ nhận xét');
      const list = page.getByRole('region', { name: 'Danh sách nhiệm vụ' });
      const taskButton = list.getByRole('button', { name: title, exact: true });
      await taskButton.click();
      await expect(detail).toBeVisible();
      await expect(list).toBeHidden();
      await expect(search).toBeHidden();
      await detail.getByRole('button', { name: 'Về danh sách', exact: true }).click();
      await expect(search).toHaveValue('đang chờ nhận xét');
      await expect(taskButton).toBeFocused();
      await page.getByRole('tab', { name: 'Báo cáo', exact: true }).click();
      await expect(detail).toBeHidden();
      await page.getByRole('region', { name: 'Chọn sinh viên', exact: true }).getByRole('button').click();
      await page.getByRole('button', { name: /Tuần 16\/11\/2026/ }).click();
      await expect(page.getByRole('textbox', { name: 'Nhận xét báo cáo', exact: true })).toBeVisible();
      await check('report-review-and-evidence');
    }
    await openWorkspacePage(page, 'Quản lý thực tập');
    if (role === 'SCHOOL_STAFF') {
      await page.getByRole('combobox', { name: 'Kỳ quản lý thực tập', exact: true }).selectOption(ids.term);
    } else await page.getByRole('combobox', { name: 'Phân công quản lý thực tập', exact: true }).selectOption(role === 'HR' ? ids.hr : ids.mentor);
    await page.getByRole('region',{name:'Danh sách hồ sơ thực tập',exact:true}).getByRole('button',{name:'Mở hồ sơ',exact:true}).click();
    if(role==='SCHOOL_STAFF')await page.getByRole('combobox', { name: 'Mẫu đánh giá', exact: true }).selectOption(ids.other + ':1');
    await expect(page.getByRole('heading', { name: 'Yêu cầu phối hợp', exact: true })).toBeVisible();
    if (role === 'SCHOOL_STAFF') {await page.getByRole('button',{name:'Tổng kết và kết thúc',exact:true}).click();await expect(page.getByRole('textbox', { name: 'Mã lý do đóng Case', exact: true })).toBeVisible();}
    if (role === 'HR') {await page.getByRole('button',{name:'Quan tâm tuyển dụng',exact:true}).click();await expect(page.getByRole('textbox', { name: 'Ghi chú quan tâm tuyển dụng', exact: true })).toBeVisible();}
    await check('case-coordination-and-decisions');
    await page.getByRole('dialog', { name: 'Quản lý hồ sơ thực tập', exact: true }).getByRole('button', { name: /^Đóng/ }).click();
    if(role==='SCHOOL_STAFF')page.once('dialog',d=>d.accept());
    await openWorkspacePage(page, 'Đánh giá thực tập');
    if (role === 'SCHOOL_STAFF') {
      await page.getByRole('combobox', { name: 'Kỳ đánh giá', exact: true }).selectOption(ids.term);
      await page.getByText('Nhập mã kỳ được phân công', { exact: true }).click();
      await page.getByRole('button', { name: /Hồ sơ .*Chờ công bố/ }).click();
      await expect(page.getByRole('textbox', { name: 'Căn cứ quyết định', exact: true })).toBeVisible();
    } else {
      await page.getByRole('combobox', { name: 'Phân công đánh giá', exact: true }).selectOption(role === 'HR' ? ids.hr : ids.mentor);
      if (role === 'MENTOR') {
        await page.getByRole('group', { name: 'Danh sách sinh viên trong nhóm', exact: true }).getByRole('button', { name: new RegExp(ids.case.slice(-6), 'i') }).click();
        await page.getByRole('tab', { name: /^Minh chứng/ }).click();
        await expect(page.getByLabel('Tệp minh chứng đánh giá')).toBeVisible();
      } else await expect(page.getByRole('checkbox', { name: 'Cho phép sinh viên xem điểm', exact: true })).toBeVisible();
    }
    await check('grade-policy-and-evidence');
    expect(writes).toEqual([]);
    expect(issues).toEqual([]);
  });
}
