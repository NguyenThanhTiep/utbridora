import { expect, test, type Page } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';
import {isSessionActivity} from './helpers/session-activity';

const enterprise = '11111111-1111-4111-8111-111111111111', school = '22222222-2222-4222-8222-222222222222';
const other = '33333333-3333-4333-8333-333333333333', term = '44444444-4444-4444-8444-444444444444';
const coopId = '55555555-5555-4555-8555-555555555555';
const pageOf = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });
function fixtures() {
  const data = { schoolOrgId: school, previousVerificationId: null, registrationCode: 'API-REG', registeredName: 'Doanh nghiệp từ API',
    address: 'Địa chỉ API', contactName: 'Liên hệ API', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] };
  const verification = { verificationId: 'ver-1', enterpriseOrgId: enterprise, schoolOrgId: school, state: 'NEEDS_CHANGES', version: 3, data,
    missingFields: ['address', 'evidenceFileIds'], decisionRef: 'REF-API', submittedAt: '2026-11-09T01:00:00Z', decidedAt: '2026-11-10T02:00:00Z' };
  const cooperation = { cooperationId: coopId, demandId: 'demand-1', schoolOrgId: school, enterpriseOrgId: enterprise, termId: term,
    state: 'APPROVED', submissionNo: 1, version: 3, submittedAt: '2026-11-09T03:00:00Z', decidedAt: null as string | null };
  const demand = { demandId: 'demand-1', enterpriseOrgId: enterprise, cooperationId: coopId, state: 'READY', version: 2, criteriaVersion: 1, validationState: 'VALID', softDeletedAt: null,
    data: { schoolOrgId: school, termId: term, title: 'Vị trí từ API', quantity: 3, description: 'Nội dung API', location: null, benefits: null, deadline: '2027-01-01T00:00:00Z',
      required: { majorCodes: [], skills: [], dateRange: { startDate: '2027-02-01', endDate: '2027-05-01' } }, preferred: [], taxonomyVersion: 'v1', academicCatalogVersion: 'v1' } };
  const candidate = { proposalItemId: 'proposal-1', cooperationId: coopId, state: 'SHARED', version: 4, shareId: 'share-1', reservationUntil: '2030-01-01T00:00:00Z',
    placementId: null, shareIsActive: true, eligibilityVersion: 2, studentUserId: 'student-1' };
  return { verification, cooperation, demand, candidate, userId: 'notification-user', empty: false, profiles: [] as string[] };
}
async function session(page: Page, schoolSide = false, f = fixtures()) {
  // Observe the workflow counter independently of the meeting inbox.
  await page.addInitScript(() => window.addEventListener('bridora:portal-unread', event => {
    (window as Window & {mergePortalUnread?: number}).mergePortalUnread = (event as CustomEvent<number>).detail;
  }));
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname.replace('/api/v1', '');
    const org = schoolSide ? school : enterprise, role = schoolSide ? 'SCHOOL_STAFF' : 'ENTERPRISE';
    if (path === '/cooperation/organizations') return route.fulfill({ json: schoolSide
      ? [{ id: school, name: 'Trường từ API', type: 'UNIVERSITY' }]
      : [{ id: enterprise, name: 'Doanh nghiệp từ API', type: 'ENTERPRISE' }, { id: other, name: 'Đối tác khác từ API', type: 'ENTERPRISE' }] });
    if (path === '/auth/me') return route.fulfill({ json: { userId: f.userId, email: 'notification@example.test', displayName: 'Notification tester', memberships: [{ role, organizationId: org }] } });
    if (path === '/auth/me/permissions') return route.fulfill({ json: [{ role, organizationId: org, permissions: ['cooperation:enterprise:create', 'cooperation:school:review'] },
      ...(!schoolSide ? [{ role, organizationId: other, permissions: ['cooperation:enterprise:create'] }] : [])] });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'test-token' } });
    if (path === '/t3/context-assignments/me') return route.fulfill({ json: [] });
    if (path === '/organization-mandates') return route.fulfill({ json: pageOf([]) });
    if (path === '/auth/me/navigation-school-scopes') return route.fulfill({ json: schoolSide ? [{
      schoolOrgId: school, termId: term, permissionCode: 'cooperation:school:review',
      validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
    }] : [] });
    if (path === '/enterprise/demand-references/schools') return route.fulfill({ json: pageOf([{ schoolOrgId: school, name: 'Trường từ API' }]) });
    if (path === '/enterprise/demand-references/terms' || path === '/terms') return route.fulfill({ json: pageOf([{ termId: term, termCode: 'TERM-API' }]) });
    const visible = !f.empty && route.request().headers()['x-organization-id'] === org;
    if (path.endsWith('/verifications')) return route.fulfill({ json: pageOf(visible ? [f.verification,
      ...(!schoolSide ? [{ ...f.verification, verificationId: 'ver-2', state: 'APPROVED', version: 4 }] : [])] : []) });
    if (path.endsWith('/verifications/ver-1')) return route.fulfill({ json: f.verification });
    if (path === '/enterprise/demands') return route.fulfill({ json: pageOf(visible ? [f.demand] : []) });
    if (path.endsWith('/cooperations')) return route.fulfill({ json: pageOf(visible ? [
      { ...f.cooperation, decidedAt: url.searchParams.get('includeDecisionTime') === 'true' ? f.cooperation.decidedAt : null },
      { ...f.cooperation, cooperationId: 'coop-other', state: schoolSide ? 'SUBMITTED' : 'REJECTED', decidedAt: null }] : []) });
    if (path.endsWith('/cooperations/' + coopId)) return route.fulfill({ json: { demand: f.demand, cooperation: f.cooperation, feedback: null } });
    if (path.endsWith('/cooperations/coop-other')) return route.fulfill({ json: { demand: f.demand, cooperation: { ...f.cooperation, cooperationId: 'coop-other', state: 'REJECTED' }, feedback: null } });
    if (path.endsWith('/proposals')) return route.fulfill({ json: pageOf(visible ? [f.candidate] : []) });
    if (path.endsWith('/profile')) {
      f.profiles.push(path);
      return route.fulfill({ json: { profileVersion: 1, validUntil: '2030-01-01T00:00:00Z', allowedFields: ['majorCode'], data: { majorCode: 'IT-API', email: 'HIDDEN-EMAIL@example.test' } } });
    }
    if (path === '/school/placements') return route.fulfill({ json: pageOf([]) });
    if (path.endsWith('/placements/summary')) return route.fulfill({ json: { demandId: f.demand.demandId, cooperationId: coopId, target: 3, placed: 0, pending: 0, remaining: 3 } });
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/dang-nhap');
  await expect(page.getByRole('button', { name: 'Mở thông báo', exact: true })).toBeVisible();
  return f;
}
const expectUnread = (page: Page, value: number) => expect.poll(() => page.evaluate(() =>
  (window as Window & {mergePortalUnread?: number}).mergePortalUnread)).toBe(value);
const openCenter = (page: Page) => openWorkspacePage(page, 'Thông báo');

test('a school decision updates the demand, the notification bell and the linked dossier', async ({ page }) => {
  const f = fixtures();
  f.cooperation.state = 'SUBMITTED';
  await session(page, false, f);
  await openWorkspacePage(page, 'Nhu cầu thực tập');
  const demandRow = page.getByRole('row').filter({ hasText: f.demand.data.title });
  await expect(demandRow).toContainText('Đã gửi hợp tác');

  f.cooperation.state = 'APPROVED';
  f.cooperation.version++;
  f.cooperation.decidedAt = '2026-12-12T07:30:00Z';
  await page.getByRole('button', { name: 'Mở thông báo', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Thông báo nghiệp vụ', exact: true });
  const approval = panel.getByRole('button', { name: 'Mở thông báo: Đề nghị hợp tác BM-02 đã được duyệt', exact: true });
  await expect(approval.locator('time')).toContainText('14:30');
  await approval.hover();
  await expect(approval).toHaveCSS('background-color', 'rgb(242, 248, 246)');
  await expect(demandRow).toContainText('Đã duyệt hợp tác');
  await approval.click();
  await expect(page).toHaveURL(/\/enterprise\/cooperations\?/);
  await expect(page.getByRole('dialog')).toContainText(f.demand.data.title);
});

test('cooperation notifications show recorded decision time and explain missing timestamps', async ({ page }) => {
  const f = fixtures();
  f.cooperation.decidedAt = '2026-11-11T02:35:00Z';
  f.verification.decidedAt = '';
  await session(page, false, f);
  const overview = page.getByRole('region', { name: 'Thông báo gần đây' });
  const approved = overview.getByRole('button', { name: 'Mở thông báo: Đề nghị hợp tác BM-02 đã được duyệt' });
  await expect(approved.locator('time')).toHaveAttribute('datetime', f.cooperation.decidedAt);
  await expect(approved.locator('time')).toContainText('09:35');
  await expect(overview.getByText('Chưa ghi nhận thời gian', { exact: true }).first()).toBeVisible();
  await openCenter(page);
  const center = page.locator('.notification-center');
  await expect(center.getByRole('row').filter({ hasText: 'Đề nghị hợp tác BM-02 đã được duyệt' }).locator('time'))
    .toHaveAttribute('datetime', f.cooperation.decidedAt);
  await expect(center.getByRole('row').filter({ hasText: 'Đề nghị hợp tác BM-02 bị từ chối' }).getByText('Chưa ghi nhận', { exact: true })).toBeVisible();
});

for (const schoolSide of [true, false]) test(`the ${schoolSide ? 'school' : 'enterprise'} notification center opens network notices and marks them read through the network API`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await session(page, schoolSide);
  const organization = schoolSide ? school : enterprise;
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let readAt: string | null = null;
  await page.route('**/api/v1/onboarding/organizations', route => route.fulfill({ json: [{ id: organization, name: 'Trường từ API' }] }));
  await page.route('**/api/v1/organization-mandates?*', route => route.fulfill({ json: pageOf([
    { organizationId: organization, state: 'ACTIVE', permissionCeiling: ['partner:connection:manage'] },
  ]) }));
  await page.route('**/api/v1/network-notifications?*', route => {
    expect(route.request().headers()['x-organization-id']).toBeUndefined();
    return route.fulfill({ json: pageOf([{ id, targetType: 'CONNECTION', targetId: coopId,
      createdAt: '2026-11-30T00:00:00Z', readAt, message: 'Đề nghị kết nối đã được cập nhật.', deliveryState: 'SENT' }]) });
  });
  await page.route('**/api/v1/network-notifications/' + id + '/read', route => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers()['idempotency-key']).toBeTruthy();
    readAt = '2026-12-01T00:00:00Z';
    return route.fulfill({ json: { readAt } });
  });
  await openCenter(page);
  const panel = page.locator('.notification-center');
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })
    .getByRole('button', { name: 'Thông báo mạng lưới', exact: true, includeHidden: true })).toHaveCount(0);
  await panel.getByRole('tab', { name: 'Mạng lưới', exact: true }).click();
  const item = panel.locator('.partner-notification');
  await expect(item.getByRole('link', { name: 'Mở đề nghị theo tổ chức đã chọn' }))
    .toHaveAttribute('href', '/partners/connections/' + coopId + '?workspace=' + organization);
  await item.getByRole('button', { name: 'Đánh dấu đã xem' }).click();
  await expect(item).toHaveClass(/is-read/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await panel.getByRole('tab', { name: 'Nghiệp vụ', exact: true }).click();
  await expect(panel.getByRole('tab', { name: 'Tất cả', exact: true })).toBeVisible();
  await page.goto('/partners/notifications');
  await expect(page).toHaveURL(/\/partners\/notifications$/);
  await expect(page.getByRole('region', { name: 'Thông báo mạng lưới', exact: true }).locator('.partner-notification')).toHaveClass(/is-read/);
});

for (const schoolSide of [true, false]) test(`auxiliary pages share the ${schoolSide ? 'school' : 'enterprise'} header without inventing scope`, async ({ page }) => {
  await session(page, schoolSide);
  const header = page.locator('.workspace-topbar');
  await header.getByRole('button', { name: /Mở menu tài khoản/ }).click();
  await header.getByRole('button', { name: 'Tài khoản của tôi', exact: true }).click();
  await expect(header.getByRole('heading', { name: 'Tài khoản của tôi' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Tải lại trang', exact: true })).toHaveCount(0);
  const notificationButton = header.getByRole('button', { name: 'Mở thông báo', exact: true });
  await notificationButton.hover();
  await expect(notificationButton).toHaveCSS('background-color', 'rgb(240, 248, 246)');
  await notificationButton.click();
  await header.getByRole('heading', { name: 'Tài khoản của tôi' }).hover();
  await expect(notificationButton).toHaveCSS('background-color', 'rgb(240, 248, 246)');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.scrollTo(0, 0));
  const scope = page.getByRole('region', { name: 'Phạm vi tổ chức' });
  await expect(scope).toContainText(schoolSide ? 'Trường từ API' : 'Doanh nghiệp từ API');
  await expect(scope.getByRole('combobox')).toHaveCount(0);
  const bar = page.locator('.portal-context-bar');
  await expect(header.locator('.context-collapse-orb')).toHaveCount(0);
  await openCenter(page);
  await expect(page.locator('.notification-center')).toBeVisible();
  await expect(bar).toHaveCount(1);
  await page.evaluate(() => {
    document.body.style.paddingBottom = '600px';
    window.scrollTo(0, 200);
  });
  await expect(bar).toHaveCSS('height', '0px');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole('combobox', { name: 'Kỳ theo dõi' })).toBeVisible();
});

test('notification record rows open dossiers and marking a message read does not navigate', async ({ page }) => {
  await session(page);
  await openWorkspacePage(page, 'Thông báo');
  const title = 'Nhà trường yêu cầu bổ sung hồ sơ BM-03';
  const row = page.getByRole('row').filter({ has: page.getByText(title, { exact: true }) });
  await row.getByRole('button', { name: 'Đánh dấu đã đọc ' + title, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);await expect(row).toHaveClass(/notification-read/);
  await row.getByText(title, { exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Doanh nghiệp từ API');
});

test('enterprise receives the five API-driven cases, real timestamps, and translated missing fields', async ({ page }) => {
  await session(page);
  await expectUnread(page, 5);
  await openCenter(page);
  await expect(page.locator('.notification-filter-summary > span')).toHaveText(['5 đang hiển thị', '5 chưa đọc']);
  await expect(page.locator('.notification-center tbody tr')).toHaveCount(5);
  await expect(page.getByText('Cần bổ sung: Địa chỉ, Minh chứng', { exact: true })).toBeVisible();
  await expect(page.locator('time').first()).toHaveAttribute('datetime', '2026-11-10T02:00:00Z');
  await expect(page.getByText(/Lâm Gia Hân|Ánh Dương|Hôm qua/)).toHaveCount(0);
  await page.screenshot({ path: '../target/t5-notifications-enterprise.png', fullPage: true });
});

test('quick unread filters retain browser read state after refresh without writing notification records', async ({ page }) => {
  await session(page);await openCenter(page);
  const panel = page.locator('.notification-center'), writes: string[] = [];
  page.on('request', request => {if (request.url().includes('/api/v1/') && request.method() !== 'GET' && !isSessionActivity(request)) writes.push(request.method() + ' ' + request.url());});
  await panel.getByRole('tab', { name: 'Chưa đọc', exact: true }).click();
  await expect(panel.locator('tbody tr')).toHaveCount(5);
  await panel.locator('tbody tr').first().getByRole('button', { name: /^Đánh dấu đã đọc / }).click();
  await expect(panel.locator('tbody tr')).toHaveCount(4);
  await panel.getByRole('tab', { name: 'Đã đọc', exact: true }).click();await expect(panel.locator('tbody tr')).toHaveCount(1);
  await panel.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Làm mới', exact: true })).toBeEnabled();
  await expect(panel.locator('tbody tr')).toHaveCount(1);
  await expect(panel.locator('.notification-filter-summary > span')).toHaveText(['1 đang hiển thị', '4 chưa đọc']);
  await panel.getByRole('tab', { name: 'Chưa đọc', exact: true }).click();await expect(panel.locator('tbody tr')).toHaveCount(4);
  await panel.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click();
  await expect(panel.locator('.notification-filter-summary > span')).toHaveText(['0 đang hiển thị', '0 chưa đọc']);
  await expect(panel.getByText('Không có thông báo phù hợp', { exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

test('read IDs persist by organization and viewer; a new source version becomes unread', async ({ page }) => {
  const f = await session(page);
  await expectUnread(page, 5); await openCenter(page);
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click();
  await expectUnread(page, 0);
  const saved = await page.evaluate(org => JSON.parse(localStorage.getItem(`utbridora_read_notifs_${org}`) || '[]'), enterprise);
  expect(saved).toHaveLength(5); expect(JSON.stringify(saved)).not.toContain(f.verification.data.contactEmail);
  await page.reload(); await openCenter(page); await expectUnread(page, 0);
  f.verification.version++;
  await page.locator('.notification-center').getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expectUnread(page, 1);
  await page.getByLabel('Doanh nghiệp đang làm việc', { exact: true }).selectOption(other);
  await expect(page.getByRole('heading', { name: 'Chưa có thông báo nào.', exact: true })).toBeVisible();
  await page.getByLabel('Doanh nghiệp đang làm việc', { exact: true }).selectOption(enterprise);
  await expectUnread(page, 1);
  f.userId = 'second-user'; await page.reload(); await expectUnread(page, 5);
});

test('a verification notification reads its exact authorized record and marks only that message', async ({ page }) => {
  await session(page); await openCenter(page);
  await page.getByRole('button', { name: 'Mở hồ sơ Nhà trường yêu cầu bổ sung hồ sơ BM-03', exact: true }).click();
  await expect(page.locator('.workflow-card-list').getByRole('heading', { name: 'Doanh nghiệp từ API · Cần bổ sung', exact: true })).toBeVisible();
  await expectUnread(page, 4);
});

test('a candidate notification opens the exact revalidated shared profile without fetching private profiles for the bell', async ({ page }) => {
  const f = await session(page); await expectUnread(page, 5); expect(f.profiles).toEqual([]);
  await openCenter(page);
  await page.getByRole('button', { name: 'Mở hồ sơ Nhà trường đã chia sẻ hồ sơ ứng viên đủ điều kiện', exact: true }).click();
  await expect(page.locator('.proposal-profile').getByText('IT-API', { exact: true })).toBeVisible();
  expect(new Set(f.profiles)).toEqual(new Set(['/enterprise/proposals/proposal-1/profile']));
  await expect(page.getByText('HIDDEN-EMAIL@example.test', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xem tất cả ứng viên', exact: true })).toBeVisible();
});

test('cooperation notifications open the exact reviewed record', async ({ page }) => {
  await session(page); await openCenter(page);
  await page.getByRole('button', { name: 'Mở hồ sơ Đề nghị hợp tác BM-02 bị từ chối', exact: true }).click();
  await expect(page.locator('.workflow-detail-drawer').getByRole('heading', { name: 'Vị trí từ API', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mở lại bản nháp để bổ sung', exact: true })).toBeVisible();
});

test('school receives new verification, cooperation and enterprise acceptance; placement stays a separate guarded action', async ({ page }) => {
  const f = fixtures(); f.verification.state = 'SUBMITTED'; f.candidate.state = 'ENTERPRISE_ACCEPTED';
  await session(page, true, f); await expectUnread(page, 3); await openCenter(page);
  await expect(page.locator('.notification-kind').filter({ hasText: 'Doanh nghiệp từ API vừa gửi hồ sơ xác minh mới cần duyệt' })).toBeVisible();
  await page.screenshot({ path: '../target/t5-notifications-school.png', fullPage: true });
  await page.getByRole('button', { name: 'Mở hồ sơ Doanh nghiệp đã chấp thuận tiếp nhận sinh viên', exact: true }).click();
  await expect(page.getByRole('combobox', { name: /^Ứng viên đã được doanh nghiệp đồng ý/ })).toHaveValue('proposal-1');
  await expect(page.getByRole('button', { name: 'Tạo hồ sơ chờ phê duyệt', exact: true })).toBeVisible();
});

test('empty database has no fabricated badge or notifications and handles unavailable browser storage', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('Storage disabled'); };
    Storage.prototype.setItem = () => { throw new Error('Storage disabled'); }; });
  const f = fixtures(); f.empty = true; await session(page, false, f); await openCenter(page);
  await expect(page.getByRole('heading', { name: 'Chưa có thông báo nào.', exact: true })).toBeVisible();
  await expectUnread(page, 0);
  await expect(page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true })).toBeDisabled();
  expect(await page.locator('.notification-table').evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  f.empty = false; await page.locator('.notification-center').getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expectUnread(page, 5);
  await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click();
  await expectUnread(page, 0);
  await page.getByRole('tab', { name: 'Chưa đọc', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Không có thông báo phù hợp', exact: true })).toBeVisible();
  expect(await page.locator('.notification-table').evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
});

test('topbar scope labels come from owner APIs and scope filters do not invent records', async ({ page }) => {
  await session(page);
  // One related school is a named scope, rather than an artificial school picker.
  await expect(page.locator('.notification-scope output')).toHaveText('Trường từ API');
  await page.getByLabel('Kỳ theo dõi', { exact: true }).selectOption(term);
  await expect(page.getByLabel('Kỳ theo dõi').locator('option:checked')).toHaveText('TERM-API');
  await expectUnread(page, 5); await openCenter(page);
  await page.getByLabel('Loại thông báo', { exact: true }).selectOption('verification');
  await expect(page.locator('.notification-center tbody tr')).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: '../target/t5-notifications-mobile.png', fullPage: true });
});

test('polling receives owner state changes and removes a revoked shared-candidate notification', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-12T00:00:00Z') });
  const f = await session(page); await expectUnread(page, 5); await openCenter(page);
  f.candidate.state = 'REVOKED'; f.verification.state = 'APPROVED'; f.verification.version++;
  await page.clock.fastForward(31000);
  await expect(page.getByText('Nhà trường đã chia sẻ hồ sơ ứng viên đủ điều kiện', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Nhà trường yêu cầu bổ sung hồ sơ BM-03', { exact: true })).toHaveCount(0);
  await expect(page.locator('.notification-center tbody tr')).toHaveCount(4);
});

test('read state synchronizes across browser tabs and a replacement share is a new unread notification', async ({ page, context }) => {
  const f = await session(page), second = await context.newPage(); await session(second, false, f);
  await expectUnread(page, 5); await expectUnread(second, 5);
  await openCenter(page); await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click();
  await expectUnread(second, 0);
  f.candidate.shareId = 'replacement-share';
  await page.locator('.notification-center').getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expectUnread(page, 1); await second.close();
});

test('an unavailable proposal source never shows a complete unread count or enables mark-all', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/cooperations/' + coopId + '/proposals?*', route => route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } }));
  await page.reload();
  await openCenter(page);
  await expect(page.locator('.notification-filter-summary')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true })).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'Chưa có thông báo nào.', exact: true })).toHaveCount(0);
});

test('notification search and category reset together without losing the selected read tab', async ({ page }) => {
  await session(page); await openCenter(page);
  const panel = page.locator('.notification-center');
  await panel.getByRole('tab', { name: 'Chưa đọc', exact: true }).click();
  await panel.getByLabel('Tìm thông báo', { exact: true }).fill('bị từ chối');
  await expect(panel.locator('tbody tr.notification-unread')).toHaveCount(1);
  await expect(panel.locator('.notification-kind')).toHaveText('Đề nghị hợp tác BM-02 bị từ chối');
  await panel.getByLabel('Loại thông báo', { exact: true }).selectOption('verification');
  await expect(panel.getByRole('heading', { name: 'Không có thông báo phù hợp', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(panel.getByLabel('Tìm thông báo', { exact: true })).toHaveValue('');
  await expect(panel.getByLabel('Loại thông báo', { exact: true })).toHaveValue('');
  await expect(panel.getByRole('tab', { name: 'Chưa đọc', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(panel.locator('tbody tr.notification-unread')).toHaveCount(5);
});

for (const schoolSide of [false, true]) for (const width of [1440, 390, 320]) test(`notification inbox stays readable for ${schoolSide ? 'school' : 'enterprise'} at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const f = fixtures();
  f.verification.data.registeredName = 'Công ty Công nghệ và Giải pháp chuyển đổi số Quốc tế';
  f.demand.data.title = 'Thực tập phát triển nền tảng quản lý dữ liệu và kết nối doanh nghiệp';
  if (schoolSide) { f.verification.state = 'SUBMITTED'; f.candidate.state = 'ENTERPRISE_ACCEPTED'; }
  await session(page, schoolSide, f); await openCenter(page);
  const panel = page.locator('.notification-center');
  await expect(panel.locator('tbody tr')).toHaveCount(schoolSide ? 3 : 5);
  await expect(panel.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true })).toBeEnabled();
  await expect(panel.locator('time').first()).toHaveAttribute('datetime', schoolSide ? f.cooperation.submittedAt : f.verification.decidedAt);
  await expect(panel.locator('.notification-time-unknown').first()).toHaveText('Chưa ghi nhận');
  await expect(panel.getByText(/Hôm nay|Hôm qua|HIDDEN-EMAIL/)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect(await panel.locator('.notification-table').evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
  if (width < 700) {
    const row = panel.locator('tbody tr').first();
    await expect(row).toHaveCSS('display', 'grid');
    const card = (await row.boundingBox())!, title = (await row.locator('.notification-kind').boundingBox())!;
    expect(title.width).toBeGreaterThan(card.width - 95);
    for (const action of ['Mở hồ sơ ', 'Đánh dấu đã đọc ']) {
      const button = (await row.getByRole('button', { name: new RegExp('^' + action) }).boundingBox())!;
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.x).toBeGreaterThanOrEqual(card.x);
      expect(button.x + button.width).toBeLessThanOrEqual(card.x + card.width);
      expect(button.width).toBeGreaterThan(70);
    }
  }
  await page.screenshot({ path: `../target/notifications-redesign-${schoolSide ? 'school' : 'enterprise'}-${width}.png`, fullPage: true, animations: 'disabled' });
  const read = panel.locator('tbody tr').first().getByRole('button', { name: /^Đánh dấu đã đọc / });
  await read.click();
  await expect(panel.locator('tbody tr.notification-read')).toHaveCount(1);
});
