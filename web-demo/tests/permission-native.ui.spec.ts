import { test, expect, type Page } from '@playwright/test';

const member = { id: 'member-1', userId: 'member-1', label: 'Nguyễn Minh Người Nhận', displayName: 'Nguyễn Minh Người Nhận', email: 'nguoinhan@permission-ui.example.test' };
async function fixture(page: Page, kind: 'screening' | 'freelance', fail = false, large = false) {
  const commands: Record<string, unknown>[] = [];
  await page.clock.install({ time: new Date('2026-12-11T03:00:00Z') });
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname.replace('/api/v1', '');
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture' } });
    if (route.request().method() !== 'GET') { commands.push(route.request().postDataJSON()); return route.fulfill({ json: { id: 'new-grant', version: 1 } }); }
    if (fail) return route.fulfill({ status: 503, json: { code: 'SOURCE_UNAVAILABLE' } });
    if (path.endsWith('/delegation-context')) return route.fulfill({ json: { members: [member], assignments: [{ id: 'existing-1', userId: member.userId, displayName: member.displayName, email: member.email, capabilities: ['INTERVIEW'], version: 3, effectiveUntil: '2026-12-20T00:00:00Z', active: true }],
      enterpriseName: 'Doanh nghiệp kiểm thử', schoolName: 'Trường kiểm thử', termCode: '2026–2027', allowedCapabilities: ['MANAGE', 'INTERVIEW', 'ASSESS'], delegationFrom: '2026-12-01T00:00:00Z', delegationUntil: '2026-12-20T00:00:00Z' } });
    const searched = !!url.searchParams.get('memberSearch'), pageNumber = Number(url.searchParams.get('memberPage') || 0);
    return route.fulfill({ json: { validFrom: '2026-12-01T00:00:00Z', validUntil: '2026-12-20T00:00:00Z', enterpriseName: 'Doanh nghiệp kiểm thử', schoolName: 'Trường kiểm thử', termCode: '2026–2027',
      members: large && !searched && pageNumber === 0 ? [] : [member], memberPage: pageNumber, memberSize: 100, memberTotal: large && !searched ? 105 : 1, memberTotalPages: large && !searched ? 2 : 1, content: [] } });
  });
  await page.goto('/tests/fixtures/permission-native.html?kind=' + kind);
  if (kind === 'freelance') await page.getByText('Phân công quản lý dự án', { exact: true }).click();
  return commands;
}

test('screening grant shows name/email/organization and selected duty descriptions; grants only the individually selected duty', async ({ page }) => {
  const commands = await fixture(page, 'screening');
  await page.getByLabel('Tìm thành viên theo tên hoặc email', { exact: true }).fill('nguoinhan');
  await page.getByLabel('Thành viên nhận phân công', { exact: true }).selectOption(member.userId);
  await expect(page.locator('.permission-recipient-card')).toContainText(member.displayName);
  await expect(page.locator('.permission-recipient-card')).toContainText(member.email);
  await expect(page.locator('.permission-recipient-card')).toContainText('Doanh nghiệp kiểm thử');
  await page.getByRole('checkbox', { name: /^Chấm và công bố kết quả/ }).uncheck();
  await page.getByLabel('Căn cứ phân công/thu hồi', { exact: true }).fill('QĐ phỏng vấn 12/2026');
  await expect(page.getByLabel('Trạng thái bản nháp')).toContainText('Nội dung chưa lưu được giữ');
  await page.getByRole('button', { name: 'Cấp phân công', exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({ userId: member.userId, capabilities: ['INTERVIEW'], decisionRef: 'QĐ phỏng vấn 12/2026' });
});

test('screening existing assignments identify the recipient instead of an opaque ID and revoke asks confirmation', async ({ page }) => {
  const commands = await fixture(page, 'screening');
  const row = page.locator('[data-screening-assignment-user="member-1"]');
  await expect(row).toContainText(member.displayName); await expect(row).toContainText(member.email);
  await page.getByLabel('Căn cứ phân công/thu hồi', { exact: true }).fill('QĐ kết thúc nhiệm vụ');
  await row.getByRole('button', { name: 'Thu hồi phân công ' + member.displayName, exact: true }).click();
  expect(commands).toHaveLength(0);
  const dialog = page.getByRole('dialog', { name: 'Thu hồi phân công tuyển chọn?', exact: true });
  await expect(dialog).toContainText(member.email);
  await dialog.getByRole('button', { name: 'Xác nhận thu hồi phân công', exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({ expectedVersion: 3, reasonCode: 'REVOKED', decisionRef: 'QĐ kết thúc nhiệm vụ' });
});

test('freelance grant displays recipient and narrow business package before confirmation', async ({ page }) => {
  const commands = await fixture(page, 'freelance');
  const searchRequest = page.waitForRequest(request => new URL(request.url()).searchParams.has('memberSearch'));
  await page.getByLabel('Tìm thành viên theo tên hoặc email', { exact: true }).fill(member.email);
  await searchRequest;
  await page.getByLabel('Thành viên nhận phân công', { exact: true }).selectOption(member.id);
  await expect(page.locator('.permission-recipient-card')).toContainText(member.email);
  await expect(page.getByText(/Phân công không tự cấp quyền phân công tiếp/)).toBeVisible();
  await page.getByLabel('Căn cứ phân công / thu hồi', { exact: true }).fill('QĐ dự án 05/2026');
  await page.getByRole('button', { name: 'Cấp phân công', exact: true }).click();
  expect(commands).toHaveLength(0);
  const dialog = page.getByRole('dialog', { name: 'Phân công quản lý dự án?', exact: true });
  await expect(dialog).toContainText(member.email);
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({ userId: member.id, decisionRef: 'QĐ dự án 05/2026' });
});

test('Freelance member search reaches beyond the first hundred candidates and paging clears the previous target', async ({ page }) => {
  const commands = await fixture(page, 'freelance', false, true);
  await expect(page.getByText('Tìm thấy 105 thành viên phù hợp trong doanh nghiệp.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Thành viên nhận phân công', { exact: true }).locator('option[value="member-1"]')).toHaveCount(0);
  const pageRequest = page.waitForRequest(request => new URL(request.url()).searchParams.get('memberPage') === '1');
  await page.getByRole('navigation', { name: 'Phân trang thành viên dự án', exact: true }).getByRole('button', { name: 'Sau', exact: true }).click();
  await pageRequest;
  await page.getByLabel('Thành viên nhận phân công', { exact: true }).selectOption(member.id);
  await expect(page.locator('.permission-recipient-card')).toContainText(member.email);
  const searchRequest = page.waitForRequest(request => new URL(request.url()).searchParams.get('memberSearch') === member.email);
  await page.getByLabel('Tìm thành viên theo tên hoặc email', { exact: true }).fill(member.email);
  await expect(page.getByLabel('Thành viên nhận phân công', { exact: true })).toHaveValue('');
  await searchRequest;
  await expect(page.getByText('Tìm thấy 1 thành viên phù hợp trong doanh nghiệp.', { exact: true })).toBeVisible();
  await page.getByLabel('Thành viên nhận phân công', { exact: true }).selectOption(member.id);
  await expect(page.locator('.permission-recipient-card')).toContainText(member.email);
  expect(commands).toHaveLength(0);
});

test('source failure prevents native grant without declaring an empty successful scope', async ({ page }) => {
  await fixture(page, 'screening', true);
  await expect(page.getByText('Chưa tải được người nhận và quyền nguồn. Chưa thể cấp phân công.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cấp phân công', exact: true })).toBeDisabled();
  await expect(page.getByText('Chưa có phân công trong kế hoạch.', { exact: true })).toHaveCount(0);
});
