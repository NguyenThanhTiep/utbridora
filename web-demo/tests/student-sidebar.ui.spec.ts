import { expect, test, type Page } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';

// Isolated UI sessions; student page implementations remain those supplied by T2.
async function studentSession(page: Page, allowed = true, invitations: unknown[] = []) {
  const organizationId = '00000000-0000-4000-8000-000000000011';
  const userId = '00000000-0000-4000-8000-000000000002';
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/auth/me') return route.fulfill({ json: { userId, displayName: 'Nguyễn Minh An', email: 'student@example.test',
      memberships: [{ role: 'STUDENT', organizationId }] } });
    if (path === '/auth/me/permissions') return route.fulfill({ json: allowed ? [{ role: 'STUDENT', organizationId, permissions: ['student_profile:self:read', 'student_profile:self:write'] }] : [] });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'sidebar-ui-csrf' } });
    if (path === '/invitations/me') return route.fulfill({ json: { content: invitations, page: 0, size: 100, totalElements: invitations.length, totalPages: invitations.length ? 1 : 0 } });
    if (path === '/terms' || path === '/preferences/me') return route.fulfill({ json: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } });
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/dang-nhap');
}

test('workspace shows the UTBridora loading screen while opening a new page', async ({page}) => {
  let release!: () => void;
  const waitForRelease = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/src/modules/student/pages/CapabilityPage.tsx', async route => {
    await waitForRelease;
    await route.continue();
  });

  try {
    await studentSession(page);
    await expect(page.locator('.topbar-title')).toHaveText('Tổng quan');
    await openWorkspacePage(page, 'Năng lực');
    const startup = page.locator('.startup');
    await expect(startup.locator('.brand-symbol')).toBeVisible();
    await expect(startup.getByRole('status')).toContainText('Đang chuẩn bị không gian');
  } finally {
    release();
  }

  await expect(page.locator('.topbar-title')).toHaveText('Năng lực');
  await expect(page.locator('.startup')).toHaveCount(0);
});

for (const width of [1440, 390, 320]) test(`student keeps T2 pages and uses the shared sidebar at ${width}px`, async ({ page }) => {
  const crashes: string[] = [];
  page.on('pageerror', error => crashes.push(error.message));
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await studentSession(page);
  await expect(page.locator('.workspace-student .topbar-title')).toHaveText('Tổng quan');
  const sidebar = page.locator('.sidebar'), navigation = page.getByRole('navigation', { name: 'Điều hướng chính', includeHidden: true });
  expect(await sidebar.evaluate(node => getComputedStyle(node).backgroundImage)).toContain('linear-gradient');
  const titles = ['Tổng quan', 'Thông tin và kỹ năng', 'Năng lực', 'Cơ hội thực tập', 'Lời mời và nguyện vọng', 'Nhiệm vụ và sản phẩm', 'Báo cáo và đánh giá'];
  for (const title of titles) {
    await openWorkspacePage(page, title);
    await expect(page.locator('.topbar-title')).toHaveText(title);
    await expect(page.locator('.content .page-header')).toHaveCount(0);
    await expect(navigation.locator('[aria-current="page"]')).toHaveText(title);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  const account = page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ });
  await account.click();
  await expect(page.locator('.role-menu-header')).toContainText('student@example.test');
  await page.keyboard.press('Escape');
  await expect(page.locator('.role-menu-popover')).toHaveCount(0);
  await expect(account).toBeFocused();
  if (width < 900) {
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await expect.poll(() => sidebar.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })).toBeFocused();
  }
  expect(crashes).toEqual([]);
  await page.screenshot({ path: `../target/t2-student-sidebar-${width}.png`, fullPage: true, animations: 'disabled' });
});

test('student menu remains unavailable without a scoped student grant', async ({ page }) => {
  await studentSession(page, false);
  await expect(page.locator('.workspace')).toBeVisible();
  await expect(page.locator('.student-navigation')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('button', { name: 'Tổng quan', exact: true })).toHaveCount(0);
});

test('student receives shared action and pointer feedback without changing its page palette', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await studentSession(page);
  const hero = page.locator('.student-dash-hero');
  const palette = await hero.evaluate(node => getComputedStyle(node).backgroundImage);
  const action = page.locator('.student-dash-cta');
  await action.hover();
  expect(await action.evaluate(node => getComputedStyle(node, '::before').animationName)).toContain('action-light-sweep');
  const panel = page.locator('.student-page .panel').first();
  const frame = (await panel.boundingBox())!;
  await page.mouse.move(frame.x + 8, frame.y + 8);
  await expect(panel).toHaveAttribute('data-portal-glow', '');
  const account = page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ });
  await account.hover();
  expect(await account.evaluate(node => getComputedStyle(node, '::after').animationName)).toContain('action-light-sweep');
  expect(await hero.evaluate(node => getComputedStyle(node).backgroundImage)).toBe(palette);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(panel).not.toHaveAttribute('data-portal-glow');
  expect(await action.evaluate(node => getComputedStyle(node, '::before').animationName)).toBe('none');
});

for (const width of [1440, 390, 320]) test(`student sharing choices keep compact checkboxes and explicit consent at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await studentSession(page);
  await expect(page.locator('.workspace-student .topbar-title')).toHaveText('Tổng quan');
  const fields = ['majorCode', 'skills', 'projects', 'certificates', 'email', 'phone', 'gpa'];
  const record = { invitationId: '00000000-0000-4000-8000-000000000101',
    proposalItemId: '00000000-0000-4000-8000-000000000201', placementCandidateId: '00000000-0000-4000-8000-000000000201',
    studentUserId: '00000000-0000-4000-8000-000000000002', schoolOrgId: '00000000-0000-4000-8000-000000000011',
    enterpriseOrgId: '00000000-0000-4000-8000-000000000012', termId: '00000000-0000-4000-8000-000000000021',
    opportunityId: '00000000-0000-4000-8000-000000000081', title: 'Thực tập phát triển phần mềm', enterpriseName: 'Doanh nghiệp thử nghiệm',
    state: 'ACCEPTED', expiresAt: '2099-01-01T00:00:00Z', decidedAt: null, decisionReasonCode: null, version: 2, placementId: null };
  let consentWrites = 0;
  page.on('request', request => { if (request.method() === 'POST' && request.url().includes('/students/me/consents')) consentWrites++; });
  const rows = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });
  await page.route('**/api/v1/invitations/me?**', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/students/me/consents?**', route => route.fulfill({ json: rows([]) }));
  await page.route('**/api/v1/school/terms/*/profile-sharing-policy', route => route.fulfill({ json: {
    schoolOrgId: record.schoolOrgId, termId: record.termId, version: 3, allowedFields: fields, updatedAt: null, updatedByUserId: null,
  } }));
  await openWorkspacePage(page, 'Lời mời và nguyện vọng');
  const form = page.locator('.student-consent-form'), choices = form.getByRole('checkbox');
  await expect(choices).toHaveCount(fields.length);
  const submit = form.getByRole('button', { name: 'Đồng ý chia sẻ các mục đã chọn', exact: true });
  const duration = form.getByLabel('Số ngày hiệu lực');
  await expect(duration).toHaveValue('7');
  await expect(duration.getByRole('option')).toHaveCount(30);
  await expect(duration.getByRole('option', { name: '0 ngày', exact: true })).toHaveCount(0);
  await expect(submit).toBeDisabled();
  for (const box of await choices.all()) {
    await expect(box).not.toBeChecked();
    const bounds = (await box.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(16);
    expect(bounds.width).toBeLessThanOrEqual(20);
    expect(bounds.height).toBeGreaterThanOrEqual(16);
    expect(bounds.height).toBeLessThanOrEqual(20);
  }
  await form.getByText('Kỹ năng', { exact: true }).click();
  await expect(form.getByRole('checkbox', { name: 'Kỹ năng', exact: true })).toBeChecked();
  await expect(submit).toBeEnabled();
  await form.getByRole('checkbox', { name: 'Kỹ năng', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(submit).toBeDisabled();
  expect(consentWrites).toBe(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await form.screenshot({ path: `../target/student-sharing-choices-${width}.png`, animations: 'disabled' });
});

test('student overview todos and KPI cards navigate directly to their target pages', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const pendingInvite = {
    invitationId: '00000000-0000-4000-8000-000000000091',
    title: 'Thực tập Java thử nghiệm',
    enterpriseName: 'Doanh nghiệp mẫu',
    enterpriseOrgId: '00000000-0000-4000-8000-000000000012',
    schoolOrgId: '00000000-0000-4000-8000-000000000011',
    termId: '00000000-0000-4000-8000-000000000021',
    state: 'PENDING',
    version: 1,
    expiresAt: '2099-12-31T23:59:59Z',
  };
  await studentSession(page, true, [pendingInvite]);

  await page.getByRole('button', { name: /Kiểm tra lời mời đang chờ phản hồi/ }).click();
  await expect(page.locator('.topbar-title')).toHaveText('Lời mời và nguyện vọng');
  await expect(page).toHaveURL(/\/loi-moi$/);

  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  await page.getByRole('button', { name: 'Mở cơ hội thực tập', exact: true }).click();
  await expect(page.locator('.topbar-title')).toHaveText('Cơ hội thực tập');

  await nav.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  await page.getByRole('button', { name: 'Mở lời mời và nguyện vọng', exact: true }).click();
  await expect(page.locator('.topbar-title')).toHaveText('Lời mời và nguyện vọng');
  await expect(page).toHaveURL(/\/loi-moi$/);

  await nav.getByRole('button', { name: 'Tổng quan', exact: true }).click();
  await page.getByRole('button', { name: 'Mở nhiệm vụ và sản phẩm', exact: true }).click();
  await expect(page.locator('.topbar-title')).toHaveText('Nhiệm vụ và sản phẩm');
});

test('student overview displays school, term and opportunity major names', async ({ page }) => {
  await studentSession(page);
  const termId = '00000000-0000-4000-8000-000000000021';
  const schoolOrgId = '00000000-0000-4000-8000-000000000011';
  const rows = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: 1 });
  await page.route('**/api/v1/onboarding/organizations', route => route.fulfill({ json: [
    { id: schoolOrgId, name: 'Đại học Cần Thơ', type: 'UNIVERSITY' },
    { id: '00000000-0000-4000-8000-000000000012', name: 'Trường khác', type: 'UNIVERSITY' },
  ] }));
  await page.route('**/api/v1/terms?*', route => route.fulfill({ json: rows([{
    termId, schoolOrgId, termCode: 'utb-synth-20261128-v1-2026-2027', status: 'ACTIVE', startDate: '2026-08-20', endDate: '2027-04-07',
  }]) }));
  await page.route('**/api/v1/students/me/catalogs?*', route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('termId')).toBe(termId);
    expect(params.get('kind')).toBe('MAJOR');
    return route.fulfill({ json: { catalogVersion: 'test', entries: rows([{ code: '7520103', name: 'Kỹ thuật cơ khí', status: 'ACTIVE' }]) } });
  });
  await page.route('**/api/v1/opportunities?*', route => route.fulfill({ json: rows([{
    opportunityId: 'test-opportunity', schoolOrgId, termId, title: 'Thực tập băng tải đóng thùng', enterpriseName: 'Doanh nghiệp thử nghiệm',
    majorCodes: ['7520103', 'UNKNOWN_MAJOR'], dateRange: { startDate: '2026-09-07', endDate: '2026-10-02' }, closedAt: '2026-12-31T00:00:00Z',
  }]) }));
  await page.reload();
  const termName = 'Kỳ thực tập 2026–2027';
  const termLabel = `${termName} · 20/08/2026 – 07/04/2027`;
  const hero = page.locator('.student-dash-hero');
  await expect(hero.getByText('Đại học Cần Thơ', { exact: true })).toBeVisible();
  await expect(hero).not.toContainText(/00000000|Trường khác/);
  await expect(hero.getByText(termLabel, { exact: true })).toBeVisible();
  await expect(hero.getByText(termName, { exact: true })).toBeVisible();
  await expect(hero.getByRole('progressbar', { name: `Tiến độ · ${termName}` })).toBeVisible();
  await expect(page.locator(`option[value="${termId}"]`)).toHaveText(termLabel);
  await expect(hero).not.toContainText('utb-synth-20261128');
  const card = page.locator('.student-opp-card').filter({ hasText: 'Thực tập băng tải đóng thùng' });
  await expect(card.getByText('Ngành: Kỹ thuật cơ khí', { exact: true })).toBeVisible();
  await expect(card.getByText('Chưa có tên ngành trong danh mục', { exact: true })).toBeVisible();
  await expect(card).not.toContainText(/7520103|UNKNOWN_MAJOR/);
});
