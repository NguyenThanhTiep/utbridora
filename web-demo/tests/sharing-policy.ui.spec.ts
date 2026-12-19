import { expect, test, type Page } from '@playwright/test';
const fixture = '/tests/fixtures/proposals.html?sharing-policy';
const path = '**/api/v1/school/terms/term-1/profile-sharing-policy';
const baseline = { schoolOrgId: 'school-1', termId: 'term-1', version: 0, allowedFields: ['majorCode', 'skills', 'projects'] };
async function csrf(page: Page) { await page.route('**/api/v1/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } })); }
async function open(page: Page) { await page.goto(fixture); await page.getByRole('button', { name: 'Thiết lập chính sách chia sẻ', exact: true }).click(); }
for (const width of [1440, 1920]) test(`school policy explicitly reviews identity ceiling at desktop ${width}`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 1000 }); await csrf(page);
  const writes: { body: unknown; org: string | undefined }[] = [];
  await page.route(path, r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: baseline });
    writes.push({ body: r.request().postDataJSON(), org: r.request().headers()['x-organization-id'] });
    return r.fulfill({ json: { ...baseline, version: 1, allowedFields: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'] } });
  });
  await open(page);
  await expect(page.getByText('Mặc định · chưa thiết lập riêng', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Họ tên', exact: true })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Ngành', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Gợi ý: nhận diện và năng lực cơ bản', exact: true }).click();
  expect(writes).toEqual([]);
  await page.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
  const review = page.getByRole('region', { name: 'Xem lại thay đổi chính sách' });
  await expect(review).toContainText('Họ tên, Mã sinh viên');
  await expect(page.getByRole('button', { name: 'Xác nhận lưu chính sách', exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng trường/kỳ và tác động lên quyền đọc hiện có.' }).check();
  await page.getByRole('button', { name: 'Xác nhận lưu chính sách', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã lưu chính sách của kỳ');
  expect(writes).toEqual([{ org: 'school-1', body: { expectedVersion: 0, allowedFields: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'] } }]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('sharing-policy-' + width + '.png'), fullPage: true });
});
test('group selection supports mixed state and revocation requires explicit review', async ({ page }) => {
  await csrf(page); const bodies: unknown[] = [];
  await page.route(path, r => r.request().method() === 'GET' ? r.fulfill({ json: baseline }) : (bodies.push(r.request().postDataJSON()), r.fulfill({ json: { ...baseline, version: 1, allowedFields: [] } })));
  await open(page);
  const group = page.getByRole('checkbox', { name: 'Chọn cả nhóm Nhận diện sinh viên', exact: true });
  await expect(group).toHaveJSProperty('indeterminate', true); await group.check();
  await expect(page.getByRole('checkbox', { name: 'Mã sinh viên', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Bỏ chọn tất cả', exact: true }).click();
  await page.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Không mục nào được phép'); expect(bodies).toEqual([]);
});
test('policy denial gives exact permission path without sending an update', async ({ page }) => {
  let writes = 0; await page.route(path, r => { if (r.request().method() !== 'GET') writes++; return r.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND', message: 'Unavailable' } }); });
  await open(page); await expect(page.getByRole('alert')).toContainText('Quản lý chia sẻ hồ sơ sinh viên');
  await expect(page.getByRole('link', { name: 'Mở Quản lý quyền và phân công' })).toHaveAttribute('href', '/workspace/permissions');
  await expect(page.getByRole('checkbox')).toHaveCount(0); expect(writes).toBe(0);
});
test('wrong-scope policy is never offered for editing', async ({ page }) => {
  await page.route(path, r => r.fulfill({ json: { ...baseline, schoolOrgId: 'other-school' } })); await open(page);
  await expect(page.getByRole('alert')).toBeVisible(); await expect(page.getByRole('checkbox')).toHaveCount(0);
});
test('concurrent policy change keeps draft and requires loading current version', async ({ page }) => {
  await csrf(page); let current = baseline;
  await page.route(path, r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: current });
    current = { ...baseline, version: 2, allowedFields: ['majorCode', 'skills'] };
    return r.fulfill({ status: 409, json: { errorCode: 'VERSION_CONFLICT', message: 'Conflict' } });
  });
  await open(page); await page.getByRole('checkbox', { name: 'Họ tên', exact: true }).check();
  await page.getByRole('button', { name: 'Xem lại thay đổi' }).click(); await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng trường/kỳ và tác động lên quyền đọc hiện có.' }).check();
  await page.getByRole('button', { name: 'Xác nhận lưu chính sách' }).click(); await expect(page.getByRole('alert')).toContainText('Dữ liệu vừa thay đổi');
  await expect(page.getByRole('checkbox', { name: 'Họ tên', exact: true })).toBeChecked();
  page.once('dialog', d => d.accept()); await page.getByRole('button', { name: 'Tải lại chính sách', exact: true }).click();
  await expect(page.getByText('Phiên bản 2', { exact: true })).toBeVisible(); await expect(page.getByRole('checkbox', { name: 'Họ tên', exact: true })).not.toBeChecked();
});
test('uncertain save retries the same command instead of creating another change', async ({ page }) => {
  await csrf(page); const requests: { body: unknown; key: string }[] = [];
  await page.route(path, r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: baseline });
    requests.push({ body: r.request().postDataJSON(), key: r.request().headers()['idempotency-key'] });
    return requests.length === 1 ? r.abort('failed') : r.fulfill({ json: { ...baseline, version: 1, allowedFields: [...baseline.allowedFields, 'displayName'] } });
  });
  await open(page); await page.getByRole('checkbox', { name: 'Họ tên', exact: true }).check();
  await page.getByRole('button', { name: 'Xem lại thay đổi' }).click(); await page.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng trường/kỳ và tác động lên quyền đọc hiện có.' }).check();
  await page.getByRole('button', { name: 'Xác nhận lưu chính sách' }).click();
  await page.getByRole('button', { name: 'Kiểm tra lại lần lưu đã gửi', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Đã lưu chính sách');
  expect(requests.length).toBe(2); expect(requests[0]).toEqual(requests[1]); expect(requests[0].key).toBeTruthy();
});
for (const active of [false, true]) test(`student sees identity options from policy and confirms active replacement=${active}`, async ({ page }) => {
  await csrf(page); const until = new Date(Date.now() + 7 * 86400000).toISOString();
  const pageOf = (content: unknown[]) => ({ content, page: 0, size: 10, totalPages: 1, totalElements: content.length });
  const invitation = { invitationId: 'invite-1', title: 'Thực hành C14', enterpriseName: 'Doanh nghiệp C14', enterpriseOrgId: 'enterprise-1', schoolOrgId: 'school-1', termId: 'term-1', state: 'ACCEPTED', version: 2, expiresAt: until };
  const consent = { consentId: 'consent-1', invitationId: 'invite-1', recipientOrgId: 'enterprise-1', schoolOrgId: 'school-1', termId: 'term-1', fieldWhitelist: ['skills'], lineageVersion: 3, expiresAt: until, revokedAt: null, replacedByConsentId: null };
  await page.route('**/api/v1/invitations/me?*', r => r.fulfill({ json: pageOf([invitation]) }));
  await page.route('**/api/v1/students/me/consents?*', r => r.fulfill({ json: pageOf(active ? [consent] : []) }));
  await page.route(path, r => r.fulfill({ json: { ...baseline, version: 1, allowedFields: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects'] } }));
  const writes: unknown[] = [];
  await page.route('**/api/v1/students/me/consents', r => { writes.push(r.request().postDataJSON()); return r.fulfill({ json: consent }); });
  await page.goto('/tests/fixtures/proposals.html?student');
  await expect(page.getByRole('checkbox', { name: 'Họ tên', exact: true })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Họ tên', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Mã sinh viên', exact: true }).check();
  const save = page.getByRole('button', { name: 'Đồng ý chia sẻ các mục đã chọn', exact: true });
  if (active) {
    await expect(save).toBeDisabled(); await expect(page.getByText('Bạn đang thay quyền chia sẻ còn hiệu lực', { exact: true })).toBeVisible();
    expect(writes).toEqual([]); await page.getByRole('checkbox', { name: 'Tôi hiểu tác động và chủ động thay quyền chia sẻ hiện tại.', exact: true }).check();
  }
  await save.click(); await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({ expectedSchoolPolicyVersion: 1, fieldWhitelist: ['displayName', 'studentCode'], expectedLineageVersion: active ? 3 : 0 });
});
