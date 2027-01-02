import { ui, expect, field, orgSubmit, fillVerification, expectPrivateToken, password, token, endpoints as e } from './support/ui.js';

Feature('Xác thực email tổ chức @basic @frontend');
const path = '/xac-thuc-email-to-chuc#token=' + token;
const success = { json: { message: 'Email đã được xác thực.' } };
Scenario('ORG_VERIFY-01 thiếu mã xác thực khóa gửi', async ({ I }) => ui(I, { path: '/xac-thuc-email-to-chuc' }, async ({ page, api }) => {
  await expect(page.locator('.org-registration-card [role=alert]')).toContainText('Không có mã xác thực'); await expect(orgSubmit(page)).toBeDisabled();
  expect(api.calls(e.verify)).toHaveLength(0);
}));
Scenario('ORG_VERIFY-02 tài khoản mới gửi đúng dữ liệu và xóa mật khẩu', async ({ I }) => ui(I, {
  path, setup(api) { api.respond(e.verify, success); },
}, async ({ page, api }) => {
  await expectPrivateToken(page); await fillVerification(page); await orgSubmit(page).click();
  await expect(page.locator('.org-registration-card [role="status"]')).toHaveText('Email đã được xác thực.');
  api.expectBody(e.verify, { token, displayName: 'Người kiểm thử', newPassword: password });
  await expect(page.locator('.org-form')).toHaveCount(0); await expect(page.locator('.workspace')).toHaveCount(0);
  await expectPrivateToken(page);
}));
Scenario('ORG_VERIFY-03 xác nhận không khớp không gọi API', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  await fillVerification(page); await field(page, 'Xác nhận mật khẩu').fill('Different-Password'); await orgSubmit(page).click();
  await expect(page.locator('.org-registration-card [role=alert]')).toHaveText('Mật khẩu xác nhận chưa khớp.'); expect(api.calls(e.verify)).toHaveLength(0);
}));
Scenario('ORG_VERIFY-04 mật khẩu ngắn bị chặn trước API', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  await fillVerification(page, 'a'.repeat(11)); await orgSubmit(page).click();
  expect(await field(page, 'Mật khẩu').evaluate(input => input.validity.tooShort)).toBe(true);
  expect(api.calls(e.verify)).toHaveLength(0);
}));
Scenario('ORG_VERIFY-05 tài khoản đang đăng nhập không gửi mật khẩu mới', async ({ I }) => ui(I, {
  path, signedIn: true, setup(api) { api.respond(e.verify, success); },
}, async ({ page, api }) => {
  await expect(page.getByRole('checkbox', { name: 'Tôi đã có tài khoản UTBridora' })).toBeChecked();
  await expect(field(page, 'Mật khẩu')).toHaveCount(0); await orgSubmit(page).click();
  await expect(page.locator('.org-registration-card [role="status"]')).toBeVisible();
  api.expectBody(e.verify, { token, displayName: null, newPassword: null });
}));
Scenario('ORG_VERIFY-06 chọn có tài khoản khi chưa đăng nhập khóa xác thực', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  await page.getByRole('checkbox', { name: 'Tôi đã có tài khoản UTBridora' }).check();
  await expect(page.getByText('Hãy đăng nhập và yêu cầu liên kết mới cho tài khoản này.')).toBeVisible();
  await expect(orgSubmit(page)).toBeDisabled(); expect(api.calls(e.verify)).toHaveLength(0);
}));
Scenario('ORG_VERIFY-07 mã hết hạn không báo xác thực thành công', async ({ I }) => ui(I, {
  path, setup(api) { api.respond(e.verify, { status: 422, json: { errorCode: 'TOKEN_INVALID' } }); },
}, async ({ page }) => {
  await fillVerification(page); await orgSubmit(page).click(); await expect(page.locator('.org-registration-card [role=alert]')).toContainText('TOKEN_INVALID');
  await expect(orgSubmit(page)).toBeEnabled(); await expect(page.locator('.org-registration-card [role="status"]')).toHaveCount(0);
}));
Scenario('ORG_VERIFY-08 hiện ẩn độc lập hai ô mật khẩu', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  await fillVerification(page);
  for (const [label, show, hide] of [
    ['Mật khẩu', 'Hiện mật khẩu', 'Ẩn mật khẩu'],
    ['Xác nhận mật khẩu', 'Hiện mật khẩu xác nhận', 'Ẩn mật khẩu xác nhận'],
  ]) {
    await expect(field(page, label)).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: show, exact: true }).click();
    await expect(field(page, label)).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: hide, exact: true }).click();
    await expect(field(page, label)).toHaveAttribute('type', 'password'); await expect(field(page, label)).toHaveValue(password);
  }
  expect(api.calls(e.verify)).toHaveLength(0);
}));
