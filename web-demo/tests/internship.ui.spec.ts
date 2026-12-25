import { openWorkspacePage, signOutFromAccountMenu } from './helpers/workspace';
import { test, expect, type Page } from '@playwright/test';
import { cohort, emptyGroup, grants, group, groupWithRepeatedMentors, hr, ids, me, mentor, mockContextLabels, mockWorkspaceFeatureStatus } from './fixtures/internship';

test.beforeEach(async ({ page }) => { await mockWorkspaceFeatureStatus(page); });

// UI fixture tests only: these do not establish backend assignment authorization.
const fixtureUrl = '/tests/fixtures/internship.html';
// Every UI-only session owns its API responses. In the full CI inventory an
// unmocked navigation read must not reach CorePlatformIT's unrelated session.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', route => route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
});
async function defaults(page: Page) {
  await page.clock.install({ time: new Date('2026-11-05T10:00:00Z') });
  await page.route('**/api/v1/test-only/t3/assignments', route => route.fulfill({ json: [hr, mentor] }));
  await page.route('**/api/v1/test-only/t3/cohorts/*', route => route.fulfill({ json: [cohort] }));
  await page.route('**/api/v1/test-only/t3/groups/**', route => route.fulfill({ json: [group] }));
}
async function choose(page: Page, assignment = ids.hr) {
  await page.getByLabel('Phân công đang làm việc').selectOption(assignment);
  await page.getByLabel('Đợt thực tập', { exact: true }).selectOption(ids.cohort);
}

test('T3 UI fixture: HR selects assignment, cohort and group; navigation returns to list', async ({ page }) => {
  await defaults(page); await page.goto(fixtureUrl);
  await expect(page.getByLabel('Phân công đang làm việc')).toHaveValue('');
  await expect(page.getByLabel('Đợt thực tập', { exact: true })).toHaveCount(0);
  await choose(page); await page.getByRole('button', { name: 'Xem nhóm N-01' }).click();
  await expect(page.getByRole('heading', { name: 'Nhóm N-01' })).toBeVisible();
  await expect(page.locator('.internship-facts dd').first()).toHaveText('1');
  await page.getByRole('button', { name: 'Về danh sách nhóm' }).click();
  await expect(page.getByRole('button', { name: 'Xem nhóm N-01' })).toBeVisible();
});

test('T3 UI fixture: Mentor only opens the assigned group', async ({ page }) => {
  await defaults(page); await page.goto(fixtureUrl); await choose(page, ids.mentor);
  await expect(page.getByText('KHÔNG GIAN MENTOR', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Xem nhóm / })).toHaveCount(1);
  await page.getByRole('button', { name: 'Xem nhóm N-01' }).click();
  await expect(page.getByRole('heading', { name: 'Nhóm N-01' })).toBeVisible();
});

test('T3 UI contract fixture: repeated mentor IDs count people once in cards and details', async ({ page }) => {
  await defaults(page);
  await page.route('**/api/v1/test-only/t3/groups/**', route => route.fulfill({ json: [groupWithRepeatedMentors] }));
  await page.goto(fixtureUrl); await choose(page, ids.mentor);
  await expect(page.locator('.t3-group-counts').getByText('2 người hướng dẫn', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem nhóm N-01' }).click();
  await page.getByRole('tab', { name: 'Tổng quan', exact: true }).click();
  await expect(page.getByRole('button', { name: /Mentor hướng dẫn/ }).locator('.gd-kpi-value')).toHaveText('2');
  await page.getByRole('button', { name: 'Về danh sách nhóm' }).click();
  await expect(page.locator('.t3-group-counts').getByText('2 người hướng dẫn', { exact: true })).toBeVisible();
});

test('T3 UI contract fixture: HR can view an existing group with empty member lists', async ({ page }) => {
  await defaults(page);
  await page.route('**/api/v1/test-only/t3/groups/**', route => route.fulfill({ json: [emptyGroup] }));
  await page.goto(fixtureUrl); await choose(page);
  await expect(page.locator('.t3-group-counts').getByText('Chưa có người hướng dẫn', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem nhóm N-01' }).click();
  await page.getByRole('tab', { name: 'Tổng quan', exact: true }).click();
  await expect(page.locator('.gd-kpi-value').filter({ hasText: /^0$/ })).toHaveCount(2);
});

test('T3 UI fixture: foreign group response fails closed without rendering names or counts', async ({ page }) => {
  await defaults(page);
  await page.route('**/api/v1/test-only/t3/groups/**', route => route.fulfill({ json: [group,
    { ...group, groupId: ids.other, code: 'PRIVATE-FOREIGN-GROUP' }] }));
  await page.goto(fixtureUrl); await choose(page, ids.mentor);
  await expect(page.getByText('Không thể xác nhận phạm vi dữ liệu.', { exact: false })).toBeVisible();
  await expect(page.getByText('PRIVATE-FOREIGN-GROUP')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Xem nhóm/ })).toHaveCount(0);
});

test('T3 UI fixture: foreign school cohort is never rendered', async ({ page }) => {
  await defaults(page);
  await page.route('**/api/v1/test-only/t3/cohorts/*', route => route.fulfill({ json: [{ ...cohort, schoolOrgId: ids.other, name: 'PRIVATE-SCHOOL' }] }));
  await page.goto(fixtureUrl); await page.getByLabel('Phân công đang làm việc').selectOption(ids.hr);
  await expect(page.getByText('Không thể xác nhận phạm vi dữ liệu.', { exact: false })).toBeVisible();
  await expect(page.getByText('PRIVATE-SCHOOL')).toHaveCount(0);
});

test('T3 UI fixture: no valid assignment does not request cohorts or groups', async ({ page }) => {
  await defaults(page); let reads = 0;
  await page.route('**/api/v1/test-only/t3/assignments', route => route.fulfill({ json: [{ ...hr, active: false }] }));
  page.on('request', request => { if (/test-only\/t3\/(cohorts|groups)/.test(request.url())) reads++; });
  await page.goto(fixtureUrl);
  await expect(page.getByRole('heading', { name: 'Chưa có phân công phù hợp' })).toBeVisible();
  expect(reads).toBe(0);
});

test('T3 UI fixture: empty cohorts and groups are distinguished', async ({ page }) => {
  await defaults(page); let emptyCohorts = true;
  await page.route('**/api/v1/test-only/t3/cohorts/*', route => route.fulfill({ json: emptyCohorts ? [] : [cohort] }));
  await page.route('**/api/v1/test-only/t3/groups/**', route => route.fulfill({ json: [] }));
  await page.goto(fixtureUrl); await page.getByLabel('Phân công đang làm việc').selectOption(ids.hr);
  await expect(page.getByRole('heading', { name: 'Chưa có đợt thực tập' })).toBeVisible();
  emptyCohorts = false; await page.reload(); await choose(page);
  await expect(page.getByRole('heading', { name: 'Chưa có nhóm được phân công' })).toBeVisible();
});

test('T3 UI fixture: loading, safe error and retry', async ({ page }) => {
  await defaults(page); let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; }); let first = true;
  await page.route('**/api/v1/test-only/t3/assignments', async route => {
    if (first) { first = false; await gate; await route.fulfill({ status: 500, json: { message: 'PRIVATE SQL ERROR' } }); }
    else await route.fulfill({ json: [hr] });
  });
  await page.goto(fixtureUrl);
  await expect(page.getByText('Đang xác nhận phân công…')).toBeVisible(); release();
  await expect(page.getByRole('heading', { name: 'Chưa tải được dữ liệu' })).toBeVisible();
  await expect(page.getByText('PRIVATE SQL ERROR')).toHaveCount(0);
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByLabel('Phân công đang làm việc')).toBeVisible();
});

test('T3 UI fixture: forbidden group read clears data and offers assignment refresh', async ({ page }) => {
  await defaults(page);
  await page.route('**/api/v1/test-only/t3/groups/**', route => route.fulfill({ status: 403, json: { error: 'ACCESS_DENIED' } }));
  await page.goto(fixtureUrl); await choose(page);
  await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Xem nhóm/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByLabel('Phân công đang làm việc')).toHaveValue('');
});

test('T3 UI fixture: changing assignment discards delayed responses from the previous scope', async ({ page }) => {
  await defaults(page); let release!: () => void; let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const requested = new Promise<void>(resolve => { started = resolve; });
  await page.route('**/api/v1/test-only/t3/cohorts/' + ids.hr, async route => {
    started(); await gate; await route.fulfill({ json: [{ ...cohort, name: 'OLD-SCOPE-RESPONSE' }] });
  });
  await page.goto(fixtureUrl); await page.getByLabel('Phân công đang làm việc').selectOption(ids.hr); await requested;
  await page.getByLabel('Phân công đang làm việc').selectOption(ids.mentor);
  await page.getByLabel('Đợt thực tập', { exact: true }).selectOption(ids.cohort);
  await expect(page.getByRole('button', { name: 'Xem nhóm N-01' })).toBeVisible();
  release(); await expect(page.getByText('OLD-SCOPE-RESPONSE')).toHaveCount(0);
});

test('T3 UI fixture: exact assignment expiry removes already open group', async ({ page }) => {
  await defaults(page);
  await page.route('**/api/v1/test-only/t3/assignments', route => route.fulfill({ json: [{ ...hr, validUntil: '2026-11-05T10:00:10Z' }] }));
  await page.goto(fixtureUrl); await choose(page);
  await expect(page.getByRole('button', { name: 'Xem nhóm N-01' })).toBeVisible();
  await page.clock.fastForward(10_001);
  await expect(page.getByRole('heading', { name: 'Chưa có phân công phù hợp' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xem nhóm N-01' })).toHaveCount(0);
});

test('T3 UI fixture: assignment refresh clears an open group after revocation', async ({ page }) => {
  await defaults(page); let revoked = false;
  await page.route('**/api/v1/test-only/t3/assignments', route => route.fulfill({ json: revoked ? [] : [hr] }));
  await page.goto(fixtureUrl); await choose(page);
  await page.getByRole('button', { name: 'Xem nhóm N-01' }).click();
  revoked = true; await page.reload();
  await expect(page.getByRole('heading', { name: 'Chưa có phân công phù hợp' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nhóm N-01' })).toHaveCount(0);
});

test('T3 UI fixture: changing cohort discards old groups including delayed responses', async ({ page }) => {
  await defaults(page);
  await page.route('**/api/v1/test-only/t3/cohorts/*', route => route.fulfill({ json: [cohort, { ...cohort, cohortId: ids.other, code: 'TT-OTHER' }] }));
  let release!: () => void; let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const requested = new Promise<void>(resolve => { started = resolve; });
  await page.route('**/api/v1/test-only/t3/groups/**', async route => {
    if (route.request().url().endsWith(ids.cohort)) {
      started(); await gate; await route.fulfill({ json: [{ ...group, code: 'OLD-GROUP' }] });
    } else await route.fulfill({ json: [{ ...group, cohortId: ids.other, code: 'CURRENT-GROUP' }] });
  });
  await page.goto(fixtureUrl); await choose(page); await requested;
  await page.getByLabel('Đợt thực tập', { exact: true }).selectOption(ids.other);
  await expect(page.getByRole('button', { name: 'Xem nhóm CURRENT-GROUP' })).toBeVisible();
  release(); await expect(page.getByText('OLD-GROUP', { exact: false })).toHaveCount(0);
});

test('T3 UI fixture: responsive group view and keyboard navigation', async ({ page }) => {
  await defaults(page); await page.goto(fixtureUrl); await choose(page);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `test-results/t3-03-groups-${width}.png`, fullPage: true });
  }
  const card = page.getByRole('button', { name: 'Xem nhóm N-01' });
  await expect(card).toHaveClass(/internship-group-card/);
  await expect(card.getByText('Xem nhóm', { exact: true })).toHaveCount(0);
  await card.locator('.t3-group-card-copy').click();
  await page.getByRole('button', { name: 'Về danh sách nhóm' }).click();
  await expect(card).toBeFocused();
  await card.press('Enter');
  await expect(page.getByRole('button', { name: 'Về danh sách nhóm' })).toBeVisible();
});

test('T3 shell UI mock: enterprise loads current assignments; logout removes it', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: me }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: grants }));
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [] }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'test-only' } }));
  await page.route('**/api/v1/auth/logout', route => route.fulfill({ status: 204 }));
  const businessRequests: string[] = [];
  page.on('request', request => { const path = new URL(request.url()).pathname; if (path.startsWith('/api/v1/t3/')) businessRequests.push(path); });
  await page.goto('/workspace/internship/groups');
  await expect(page.getByRole('heading', { name: 'Chưa có phân công phù hợp' })).toBeVisible();
  expect([...new Set(businessRequests)]).toEqual(['/api/v1/t3/context-assignments/me']);
  await signOutFromAccountMenu(page);
  await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Không gian thực tập', exact: true })).toHaveCount(0);
});

test('DEV05 HR creates cohort, intakes Placement and confirms a versioned grouping plan', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-19T10:00:00Z') });
  await mockContextLabels(page);
  await page.route('**/api/v1/auth/activity', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { idleTimeoutSeconds: 1800 } }) : route.fallback());
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: me }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: grants }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } }));
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [hr] }));
  let created = false, grouped = false, intaken = false;
  let namedGroup = group;
  const requests: { path: string; body: Record<string, unknown>; context: string | undefined; key: string | undefined }[] = [];
  await page.route('**/api/v1/t3/cohorts**', route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() === 'GET' && path.endsWith('/placement-candidates')) return route.fulfill({ json: {
      cohortVersion: cohort.version, content: [], page: 0, size: 25, totalElements: 0, totalPages: 0
    } });
    if (request.method() === 'GET' && path === '/api/v1/t3/cohorts') {
      return route.fulfill({ json: { content: created ? [{ ...cohort, version: intaken ? 2 : cohort.version }] : [], page: 0, size: 100, totalElements: created ? 1 : 0, totalPages: created ? 1 : 0 } });
    }
    if (request.method() === 'GET' && path.endsWith('/groups')) {
      return route.fulfill({ json: { content: grouped ? [namedGroup] : [], page: 0, size: 100, totalElements: grouped ? 1 : 0, totalPages: grouped ? 1 : 0 } });
    }
    if (request.method() === 'GET' && path.endsWith('/placements/candidates')) {
      expect(request.headers()['x-context-assignment-id']).toBe(ids.hr);
      return route.fulfill({ json: { cohortId: ids.cohort, cohortVersion: cohort.version, page: 0, size: 25, totalElements: 1, totalPages: 1,
        content: [{ placementId: ids.other, studentUserId: ids.user, studentName: 'Sinh viên được duyệt', state: 'APPROVED', startDate: '2026-01-01', endDate: '2027-01-01', alreadyPresent: false, canIntake: true }] } });
    }
    const body = request.postDataJSON() as Record<string, unknown>;
    requests.push({ path, body, context: request.headers()['x-context-assignment-id'], key: request.headers()['idempotency-key'] });
    if (path === '/api/v1/t3/cohorts') { created = true; return route.fulfill({ status: 201, json: cohort }); }
    if (path.endsWith('/members:batch')) { intaken = true; return route.fulfill({ json: { cohortId: ids.cohort, version: 2,
      items: [{ placementId: ids.other, caseId: ids.case, outcome: 'ADDED', reasonCode: 'NONE' }] } }); }
    if (body.mode === 'PREVIEW') return route.fulfill({ json: { planId: ids.other, cohortVersion: 2,
      expiresAt: '2026-11-19T10:15:00Z', groups: [{ ordinal: 1, caseIds: [ids.case] }] } });
    const [customName] = body.groupNames as { ordinal: number; name: string }[];
    namedGroup = { ...group, name: customName.name };
    grouped = true; return route.fulfill({ json: [namedGroup] });
  });
  await page.route('**/api/v1/t3/tasks?*', route => route.fulfill({ json: { content: [], page: 0, totalPages: 0 } }));
  await page.route('**/api/v1/t3/calendar?*', route => route.fulfill({ json: { content: [], page: 0, totalPages: 0 } }));
  await page.route('**/api/v1/t3/groups/*/name', route => {
    const request = route.request();
    expect(request.headers()['x-context-assignment-id']).toBe(ids.hr);
    expect(request.headers()['idempotency-key']).toBeTruthy();
    expect(request.postDataJSON()).toEqual({ name: 'Phân tích mẫu', expectedVersion: group.version });
    namedGroup = { ...namedGroup, name: 'Phân tích mẫu', version: group.version + 1 };
    return route.fulfill({ json: { groupId: namedGroup.groupId, name: namedGroup.name, version: namedGroup.version } });
  });
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, "Không gian thực tập");
  await openWorkspacePage(page, "Đợt thực tập");
  await expect(page.locator('.topbar .t3-context-bar')).toBeVisible();
  await expect(page.locator('.content .t3-context-bar')).toHaveCount(0);
  await page.getByLabel('Phân công đang làm việc').selectOption(ids.hr);
  await page.getByLabel('Mã đợt').fill('TEST-T3');
  await page.getByLabel('Tên đợt').fill('Đợt thử DEV05');
  await page.getByRole('button', { name: 'Tạo đợt', exact: true }).click();
  await page.getByRole('button', { name: 'Chọn sinh viên đã được duyệt', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tiếp nhận sinh viên vào đợt', exact: true })).toBeVisible();
  await expect(page.locator('.t3-placement-intake input[type="file"]')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Chọn sinh viên Sinh viên được duyệt', exact: true }).check();
  await page.getByRole('button', { name: 'Tiếp nhận 1 sinh viên', exact: true }).click();
  await expect(page.getByText('Đã thêm 1; đã có 0; không hợp lệ 0.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tải phiên bản đợt mới', exact: true }).click();
  await openWorkspacePage(page, 'Nhóm thực tập');
  await page.getByRole('button', { name: 'Xem trước nhóm' }).click();
  await expect(page.getByText('1 nhóm dự kiến', { exact: false })).toBeVisible();
  await page.getByLabel('Tên riêng của Nhóm 1', { exact: true }).fill('Quan trắc nước');
  await page.getByRole('button', { name: 'Xác nhận chia nhóm' }).click();
  await expect.poll(() => requests.length).toBe(4);
  expect(requests.map(item => item.path)).toEqual([
    '/api/v1/t3/cohorts', '/api/v1/t3/cohorts/' + ids.cohort + '/members:batch',
    '/api/v1/t3/cohorts/' + ids.cohort + '/groups:auto', '/api/v1/t3/cohorts/' + ids.cohort + '/groups:auto'
  ]);
  expect(requests.map(item => item.body.expectedCohortVersion)).toEqual([undefined, undefined, 2, 2]);
  expect(requests[1].body).toMatchObject({ expectedVersion: cohort.version, placementIds: [ids.other], previewId: null, fileHash: null });
  expect(requests[3].body.groupNames).toEqual([{ ordinal: 1, name: 'Quan trắc nước' }]);
  expect(requests.every(item => item.context === ids.hr && !!item.key)).toBe(true);
  await page.getByRole('button', { name: 'Xem nhóm Quan trắc nước', exact: true }).click();
  await page.getByRole('button', { name: 'Đổi tên nhóm', exact: true }).click();
  await page.getByLabel('Tên nhóm', { exact: true }).fill('Phân tích mẫu');
  await page.getByRole('button', { name: 'Lưu tên', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Phân tích mẫu', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Về danh sách nhóm', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Xem nhóm Phân tích mẫu', exact: true })).toBeVisible();
  // A short group list must still have actual scroll room before asserting the sticky threshold.
  await page.setViewportSize({ width: 1440, height: 320 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(120);
  const scope = page.locator('.t3-chrome-body');
  await expect(scope).toHaveAttribute('inert', '');
  await expect(scope).toHaveCSS('height', '0px');
  await expect.poll(() => page.locator('.t3-topbar').evaluate(node =>
    Math.round(node.getBoundingClientRect().top - parseFloat(getComputedStyle(node).top)))).toBe(0);
  await page.setViewportSize({ width: 390, height: 500 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(scope).toHaveCSS('height', '0px');
  await expect.poll(() => page.locator('.t3-topbar').evaluate(node => node.getBoundingClientRect().height)).toBeLessThan(100);
  await expect.poll(() => page.locator('.t3-topbar').evaluate(node => Math.round(node.getBoundingClientRect().top))).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(scope).not.toHaveAttribute('inert', '');
  await expect(scope.getByLabel('Phân công đang làm việc', { exact: true })).toBeInViewport();
});

test('DEV05 HR adds and moves a Case using current Case and group versions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-11-19T10:00:00Z') });
  await mockContextLabels(page);
  await page.route('**/api/v1/auth/activity', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { idleTimeoutSeconds: 1800 } }) : route.fallback());
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: me }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: grants }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } }));
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [hr] }));
  await page.route('**/api/v1/t3/cohorts?*', route => route.fulfill({ json: { content: [cohort], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  const second = { ...group, groupId: ids.other, code: 'utb-synth-20261128-v1-ENV-2',
    name: 'Kiểm thử chất lượng', caseIds: [], version: 3 };
  await page.route('**/api/v1/t3/cohorts/*/groups?*', route => route.fulfill({ json: {
    content: [group, second], page: 0, size: 100, totalElements: 2, totalPages: 1
  } }));
  // Opening a group also mounts its read-only task board; these unrelated reads
  // must not expire this mocked UI session before the group command is checked.
  const emptyBoardPage = { content: [], page: 0, totalPages: 1, totalElements: 0 };
  await page.route('**/api/v1/t3/tasks?*', route => route.fulfill({ json: emptyBoardPage }));
  await page.route('**/api/v1/t3/calendar?*', route => route.fulfill({ json: emptyBoardPage }));
  await page.route('**/api/v1/t3/cases/*', route => route.fulfill({ json: {
    caseId: route.request().url().split('/').pop(), placementId: ids.cohort,
    schoolOrgId: ids.school, enterpriseOrgId: ids.enterprise, termId: ids.term, state: 'IN_PROGRESS', version: 7
  } }));
  const writes: Record<string, unknown>[] = [];
  await page.route('**/api/v1/t3/groups/*/members*', route => {
    if (route.request().method() === 'GET') {
      expect(route.request().headers()['x-context-assignment-id']).toBe(ids.hr);
      return route.fulfill({ json: {
        groupId: group.groupId, groupVersion: group.version,
        members: [{ caseId: ids.case, studentName: 'Nguyễn Minh An', state: 'IN_PROGRESS' }],
        unassigned: [{ caseId: ids.other, studentName: 'Trần Ngọc Lan', state: 'WAITING_START' }],
      } });
    }
    writes.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: 201, json: { toGroupId: ids.group, toGroupVersion: 4 } });
  });
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, "Không gian thực tập");
  await openWorkspacePage(page, "Nhóm thực tập");
  await page.getByLabel('Phân công đang làm việc').selectOption(ids.hr);
  await page.getByLabel('Đợt thực tập', { exact: true }).selectOption(ids.cohort);
  const journey = page.getByRole('list', { name: 'Trình tự tổ chức đợt và chia nhóm' });
  await journey.getByRole('button', { name: /Tạo đợt thực tập/ }).click();
  await expect(page).toHaveURL('/workspace/internship/cohorts');
  await expect(page.getByLabel('Mã đợt', { exact: true })).toBeFocused();
  await journey.getByRole('button', { name: /Nhận sinh viên vào đợt/ }).click();
  await expect(page.getByRole('button', { name: 'Chọn sinh viên đã được duyệt' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#hr-cohort-detail').getByLabel('Tìm sinh viên', { exact: true })).toBeFocused();
  await journey.getByRole('button', { name: /Chia nhóm thực tập/ }).click();
  await expect(page).toHaveURL('/workspace/internship/groups');
  await expect(page.getByLabel('Số sinh viên mỗi nhóm')).toBeFocused();
  const search = page.getByRole('searchbox', { name: 'Tìm nhóm thực tập' });
  await search.fill(second.name);
  const namedGroup = page.getByRole('button', { name: 'Xem nhóm ' + second.name, exact: true });
  await expect(namedGroup).toHaveText(new RegExp(second.name));
  await expect(page.locator('.t3-group-row')).toHaveCount(1);
  await namedGroup.click();
  await expect(page.getByRole('heading', { name: second.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Về danh sách nhóm' }).click();
  await search.clear();
  await expect(page.locator('.t3-group-row')).toHaveCount(2)
  const opener = page.getByRole('button', { name: 'Xem nhóm ' + group.code });
  await opener.focus();
  await opener.press('Enter');
  await expect(page.getByRole('heading', { name: 'Nhóm ' + group.code, exact: true })).toBeFocused();
  await page.getByRole('tab', { name: 'Thành viên', exact: true }).click();
  const roster = page.getByRole('region', { name: 'Danh sách sinh viên trong nhóm' });
  await expect(roster.getByRole('rowheader', { name: 'Nguyễn Minh An' })).toBeVisible();
  await expect(roster.getByText('Đang thực tập')).toBeVisible();
  await expect(roster.getByRole('button', { name: 'Xem hồ sơ' })).toHaveCount(0);
  await page.getByLabel('Tìm sinh viên').fill('Nguyen Minh');
  await expect(roster.getByRole('rowheader')).toHaveCount(1);
  await page.getByText('Thêm sinh viên vào nhóm', { exact: true }).click();
  await page.getByLabel('Sinh viên chưa xếp nhóm',{exact:true}).selectOption({ label: 'Trần Ngọc Lan' });
  await page.getByRole('button', { name: 'Thêm vào nhóm' }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({ caseId: ids.other, expectedCaseVersion: 7, expectedGroupVersion: group.version });
  await page.getByText('Chuyển sinh viên sang nhóm khác', { exact: true }).click();
  await page.getByLabel('Sinh viên cần chuyển').selectOption({ label: 'Nguyễn Minh An' });
  await page.getByLabel('Nhóm đến').selectOption({ label: second.name + ' · 0 sinh viên' });
  await page.getByLabel('Lý do chuyển nhóm').selectOption({ label: 'Cân đối số lượng sinh viên' });
  await page.getByRole('button', { name: 'Chuyển sinh viên' }).click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1]).toMatchObject({ caseId: ids.case, toGroupId: ids.other, expectedCaseVersion: 7,
    expectedFromGroupVersion: group.version, expectedToGroupVersion: second.version, reasonCode: 'GROUP_REBALANCE' });
});

test('T3 shell UI mock: global ADMIN has no implicit internship menu', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { ...me, memberships: [{ role: 'ADMIN', organizationId: null }] } }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{ role: 'ADMIN', organizationId: null, permissions: ['t3:workspace:read'] }] }));
  await page.goto('/dang-nhap'); await expect(page.getByRole('heading', { name: 'Tài khoản của tôi', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Không gian thực tập', exact: true })).toHaveCount(0);
});

test('DEV06 School can open internship Case lookup and denied lookup clears prior details', async ({ page }) => {
  const memberships = [{ role: 'SCHOOL_STAFF', organizationId: ids.school }];
  const emptyPage = { content: [], page: 0, totalPages: 1, totalElements: 0 };
  // Isolate every background read, including notification reads against CI's real server.
  await page.route('**/api/v1/**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: emptyPage }) : route.fulfill({ status: 405 }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { ...me, memberships } }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [
    { ...memberships[0], permissions: ['t3:workspace:read', 't3:grades:publish'] }
  ] }));
  await page.route('**/api/v1/auth/me/navigation-school-scopes', route => route.fulfill({ json: ['t3:workspace:read', 't3:grades:publish'].map(permissionCode => ({
    schoolOrgId: ids.school, termId: ids.term, permissionCode, validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
  })) }));
  // The school portal starts background reads before navigation reaches T3.
  // Keep this UI fixture authenticated without masking the Case lookup response.
  await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({ json: [] }));
  await page.route('**/api/v1/school/cooperations?*', route => route.fulfill({ json: emptyPage }));
  await page.route('**/api/v1/school/verifications?*', route => route.fulfill({ json: emptyPage }));
  await page.route('**/api/v1/terms?*', route => route.fulfill({ json: emptyPage }));
  await page.route('**/api/v1/t3/cases/*', route => route.request().url().endsWith(ids.case)
    ? route.fulfill({ json: { caseId: ids.case, schoolOrgId: ids.school, termId: ids.term,
      placementId: ids.cohort, enterpriseOrgId: ids.enterprise, state: 'IN_PROGRESS', version: 2 } })
    : route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));

  await page.goto('/dang-nhap');
  await openWorkspacePage(page, 'Theo dõi hồ sơ thực tập');
  await expect(page.getByRole('navigation', {name: 'Điều hướng chính'}).getByRole('button', {name: 'Đánh giá thực tập', exact: true})).toBeVisible();
  await page.getByText('Tra cứu nâng cao bằng mã hồ sơ',{exact:true}).click();
  const field = page.getByLabel('Mã hồ sơ thực tập');
  await field.fill(ids.case);
  await page.getByRole('button', { name: 'Tra cứu hồ sơ', exact: true }).click();
  await expect(page.getByText('Trạng thái: Đang thực tập')).toBeVisible();
  let revoked = false;
  await page.route('**/api/v1/t3/school/dashboard?*', route => {
    expect(new URL(route.request().url()).searchParams.get('termId')).toBe(ids.term);
    if(new URL(route.request().url()).searchParams.has('cohortId'))
      return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
    return revoked ? route.fulfill({ status:403,json:{errorCode:'FORBIDDEN'} }) : route.fulfill({json:{
      cohortCount:1,caseCount:1,groupCount:1,mentorCount:1,lateAssignmentCount:0,pendingReviewCount:0,
      assignmentCounts:['NEW','IN_PROGRESS','SUBMITTED','REVISION_REQUIRED','COMPLETED'].map(state=>({state,count:0}))
    }});
  });
  await page.route('**/api/v1/t3/**', route => {
    if (route.request().url().endsWith('/hiring-interest')) return route.fulfill({json:{caseId:ids.case,interested:false,note:null,version:0}});
    if (/\/cases\/[^/?]+$|\/dashboard\?/.test(route.request().url())) return route.fallback();
    return route.fulfill({json:emptyPage});
  });
  await page.getByRole('button',{name:'Mở quản lý hồ sơ và kỳ thực tập'}).click();
  await expect(page.getByRole('heading',{name:'Hồ sơ …'+ids.case.slice(-6)})).toBeVisible();
  await page.getByText('Tổng quan toàn kỳ / phân công',{exact:true}).click();
  await page.setViewportSize({width:375,height:812});
  await expect(page.getByRole('button',{name:'Tải lại tiến độ'})).toBeVisible();
  const cohortFilter = page.getByLabel('Mã đợt cần lọc (không bắt buộc)');
  await cohortFilter.fill(ids.other);
  await page.getByRole('button',{name:'Lọc tiến độ'}).click();
  await expect(page.getByText(/Không tìm thấy đợt trong phạm vi hiện tại/)).toBeVisible();
  await expect(page.getByRole('region',{name:'Thông tin hồ sơ'})).toBeVisible();
  await cohortFilter.fill('');
  await page.getByRole('button',{name:'Lọc tiến độ'}).click();
  await expect(page.getByLabel('Phân bố tiến độ nhiệm vụ')).toBeVisible();
  revoked=true;
  await cohortFilter.fill(ids.other);
  await page.getByRole('button',{name:'Lọc tiến độ'}).click();
  await expect(page.getByText('Quyền truy cập hồ sơ đã thay đổi.')).toBeVisible();
  await expect(page.getByRole('region',{name:'Thông tin hồ sơ'})).toHaveCount(0);
  await field.fill(ids.other);
  await expect(page.getByText('Mã hồ sơ: ' + ids.case)).toHaveCount(0);
  await page.getByRole('button', { name: 'Tra cứu hồ sơ', exact: true }).click();
  await expect(page.getByText('Không tìm thấy hồ sơ trong phạm vi trường và kỳ bạn được ủy quyền.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Thông tin hồ sơ' })).toHaveCount(0);
});

test('DEV06 HR tracks grouped Case with assignment context and clears details after revocation', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-19T10:00:00Z') });
  await mockContextLabels(page);
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: me }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: grants }));
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [hr] }));
  const pageOf = (content: (typeof cohort | typeof group)[]) => ({ content, page: 0, totalPages: 1, totalElements: content.length });
  const code = 'utb-synth-20261128-v1-BIO';
  await page.route('**/api/v1/t3/cohorts?*', route => route.fulfill({ json: pageOf([
    { ...cohort, code, name: 'Đợt thực hành tổng hợp ' + code },
  ]) }));
  await page.route('**/api/v1/t3/cohorts/*/groups?*', route => route.fulfill({ json: pageOf([
    { ...group, caseIds: [ids.case, ids.other] },
  ]) }));
  await page.route('**/api/v1/t3/groups/*/members', route => {
    expect(route.request().headers()['x-context-assignment-id']).toBe(ids.hr);
    return route.fulfill({ json: { members: [
      { caseId: ids.case, studentName: 'Trần Hải Linh', studentCode: 'SYN12001', state: 'WAITING_START' },
      { caseId: ids.other, studentName: null, studentCode: null, state: 'IN_PROGRESS' },
    ] } });
  });
  let permitted = true;
  const contexts: (string | undefined)[] = [];
  await page.route('**/api/v1/t3/cases/' + ids.case, route => {
    contexts.push(route.request().headers()['x-context-assignment-id']);
    return permitted ? route.fulfill({ json: { caseId: ids.case, schoolOrgId: ids.school, termId: ids.term,
      placementId: ids.cohort, enterpriseOrgId: ids.enterprise, state: 'WAITING_START', version: 2 } })
      : route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, "Không gian thực tập");
  await openWorkspacePage(page, "Theo dõi Case");
  await page.getByLabel('Đợt thực tập', { exact: true }).selectOption({ label: 'Đợt thực hành tổng hợp' });
  await expect(page.getByRole('rowheader', { name: 'Trần Hải Linh' })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Hồ sơ #000010' })).toBeVisible();
  await expect(page.getByText(/Sinh viên có thể cấp quyền xem họ tên tại Lời mời/)).toBeVisible();
  await page.getByRole('searchbox', { name: 'Tìm theo tên sinh viên' }).fill('SYN12001');
  await expect(page.getByRole('rowheader', { name: 'Trần Hải Linh' })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Hồ sơ #000010' })).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Tìm theo tên sinh viên' }).fill('Hải Linh');
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).click();
  const detail = page.getByRole('region', { name: 'Chi tiết hồ sơ thực tập', exact: true });
  await expect(detail.getByRole('heading', { name: 'Trần Hải Linh' })).toBeVisible();
  await expect(detail.locator('.ct-state-pill')).toHaveText('Chờ bắt đầu');
  permitted = false;
  await detail.getByRole('button', { name: 'Tải lại', exact: true }).click();
  await expect(page.getByText('Bạn không còn quyền xem hồ sơ này. Hãy kiểm tra lại phân công.')).toBeVisible();
  await expect(detail.locator('.ct-state-pill')).toHaveCount(0);
  expect(contexts.length).toBeGreaterThanOrEqual(2);
  expect([...new Set(contexts)]).toEqual([ids.hr]);
});

test('T3 shell UI mock: session expiry closes the workspace and opens the standard login', async ({ page }) => {
  await mockContextLabels(page);
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: me }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: grants }));
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [hr] }));
  await page.goto('/workspace/internship/overview');
  await expect(page.locator('.workspace-native-t3')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('session-expired')));
  await expect(page).toHaveURL('/dang-nhap');
  await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect(page.locator('.workspace-native-t3')).toHaveCount(0);
});

test('HR assignment 401 goes to login and signing in returns to the cohort page',async({page})=>{
  await page.clock.install({time:new Date('2026-11-19T10:00:00Z')});
  await mockContextLabels(page);
  let expired=false,reads=0;
  await page.route('**/api/v1/auth/me',r=>r.fulfill({json:me}));
  await page.route('**/api/v1/auth/me/permissions',r=>r.fulfill({json:grants}));
  await page.route('**/api/v1/auth/csrf',r=>r.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture-csrf'}}));
  await page.route('**/api/v1/auth/activity',r=>r.fulfill({json:{idleTimeoutSeconds:1800}}));
  await page.route('**/api/v1/auth/login',r=>{expired=false;return r.fulfill({json:me});});
  await page.route('**/api/v1/t3/context-assignments/me',r=>{
    reads++;return expired?r.fulfill({status:401,json:{errorCode:'AUTH_REQUIRED'}}):r.fulfill({json:[hr]});
  });
  await page.route('**/api/v1/t3/cohorts?*',r=>r.fulfill({json:{content:[],page:0,totalPages:0,totalElements:0}}));
  await page.goto('/dang-nhap');await openWorkspacePage(page,'Không gian thực tập');await openWorkspacePage(page,'Đợt thực tập');
  await page.getByLabel('Phân công đang làm việc').selectOption(ids.hr);
  await page.getByLabel('Mã đợt').fill('KEEP-DRAFT');await page.getByLabel('Tên đợt').fill('Giữ bản nháp HR');
  const destination=page.url(),before=reads;expired=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>reads).toBeGreaterThan(before);
  await expect(page).toHaveURL('/dang-nhap');
  await page.getByLabel('Email',{exact:true}).fill(me.email);
  await page.getByLabel('Mật khẩu',{exact:true}).fill('Synthetic-Password-123');
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(destination);
  await expect(page.getByLabel('Mã đợt')).toHaveValue('');
  await expect(page.getByLabel('Tên đợt')).toHaveValue('');
});

for (const width of [1440, 390, 320]) test('HR selects approved students across pages and safely retries intake at ' + width + 'px', async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-11-19T10:00:00Z') });
  await mockContextLabels(page);
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: me }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: grants }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } }));
  const uuid = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const candidates = Array.from({ length: 26 }, (_, i) => ({ placementId: uuid(100 + i), studentUserId: uuid(200 + i),
    studentName: i === 0 ? 'Trần Hải Linh' : i === 25 ? 'Huỳnh Ngọc Mai' : 'Sinh viên ' + i,
    state: i === 2 ? 'CANCELLED' : 'APPROVED', startDate: '2026-11-20', endDate: '2027-02-20',
    alreadyPresent: i === 1, canIntake: i === 0 || i === 25 }));
  const commands: { body: string | null; key: string | undefined }[] = [];
  let view: 'normal' | 'wrong-cohort' | 'denied' = 'normal';
  await page.route('**/api/v1/t3/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    if (path.endsWith('/context-assignments/me')) return route.fulfill({ json: [hr] });
    expect(request.headers()['x-context-assignment-id']).toBe(ids.hr);
    if (path === '/api/v1/t3/cohorts') return route.fulfill({ json: { content: [cohort], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
    if (path.endsWith('/placements/candidates')) {
      if (view === 'denied') return route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } });
      const p = Number(url.searchParams.get('page') || '0'), search = url.searchParams.get('search') || '';
      expect(url.searchParams.get('expectedCohortVersion')).toBe(String(cohort.version));
      const filtered = candidates.filter(item => item.studentName.includes(search));
      return route.fulfill({ json: { cohortId: view === 'wrong-cohort' ? ids.other : cohort.cohortId, cohortVersion: cohort.version,
        content: filtered.slice(p * 25, p * 25 + 25), page: p, size: 25, totalElements: filtered.length, totalPages: Math.ceil(filtered.length / 25) } });
    }
    if (path.endsWith('/members:batch')) {
      commands.push({ body: request.postData(), key: request.headers()['idempotency-key'] });
      if (commands.length === 1) return route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } });
      return route.fulfill({ json: { cohortId: cohort.cohortId, version: cohort.version + 1,
        items: [candidates[0], candidates[25]].map(item => ({ placementId: item.placementId, caseId: ids.case, outcome: 'ADDED', reasonCode: 'NONE' })) } });
    }
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, 'Đợt thực tập');
  await page.getByLabel('Phân công đang làm việc', { exact: true }).selectOption(ids.hr);
  await expect(page.locator('.hr-cohort-directory').getByRole('button', { name: 'Đang xem', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Chọn sinh viên đã được duyệt', exact: true }).click();
  const intake = page.getByRole('region', { name: 'Tiếp nhận sinh viên vào đợt', exact: true });
  await expect(intake.getByRole('heading', { name: 'Tiếp nhận sinh viên vào đợt', exact: true })).toBeVisible();
  await expect(intake.locator('input[type=file],textarea')).toHaveCount(0);
  await expect(intake.getByRole('checkbox', { name: 'Chọn sinh viên Sinh viên 1', exact: true })).toBeDisabled();
  await expect(intake.getByRole('checkbox', { name: 'Chọn sinh viên Sinh viên 2', exact: true })).toBeDisabled();
  await intake.getByRole('checkbox', { name: 'Chọn sinh viên Trần Hải Linh', exact: true }).check();
  await expect(intake.getByText('Đã chọn 1 sinh viên', { exact: true })).toBeVisible();
  if (width < 700) expect((await intake.locator('tbody tr').first().boundingBox())!.height).toBeLessThan(135);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await intake.screenshot({ path: testInfo.outputPath('placement-selection-' + width + '.png'), animations: 'disabled' });
  await intake.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await intake.getByRole('checkbox', { name: 'Chọn sinh viên Huỳnh Ngọc Mai', exact: true }).check();
  await intake.getByRole('button', { name: 'Tiếp nhận 2 sinh viên', exact: true }).click();
  await expect(intake.getByRole('button', { name: 'Thử lại thao tác vừa gửi', exact: true })).toBeVisible();
  await expect(intake.getByRole('checkbox', { name: 'Chọn sinh viên Huỳnh Ngọc Mai', exact: true })).toBeDisabled();
  await intake.getByRole('button', { name: 'Thử lại thao tác vừa gửi', exact: true }).click();
  await expect(intake.getByText('Đã thêm 2; đã có 0; không hợp lệ 0.', { exact: true })).toBeVisible();
  expect(commands).toHaveLength(2); expect(commands[1]).toEqual(commands[0]);
  expect(JSON.parse(commands[0].body!)).toEqual({ expectedVersion: cohort.version, placementIds: [candidates[0].placementId, candidates[25].placementId].sort(), previewId: null, fileHash: null });
  view = 'wrong-cohort'; await intake.getByRole('button', { name: 'Tải phiên bản đợt mới', exact: true }).click();
  await expect(intake.getByText('Không thể xác nhận danh sách thuộc đợt đang xem. Hãy tải lại đợt thực tập.', { exact: true })).toBeVisible();
  await expect(intake.getByRole('checkbox')).toHaveCount(0);
  await expect(intake.getByRole('button', { name: 'Tiếp nhận sinh viên', exact: true })).toBeDisabled();
  view = 'denied'; await intake.getByRole('button', { name: 'Tải lại danh sách', exact: true }).click();
  await expect(intake.getByRole('checkbox')).toHaveCount(0);
  await expect(intake.getByText('Huỳnh Ngọc Mai', { exact: true })).toHaveCount(0);
});
