import { ui, expect, field, authSubmit, fillToken, password, token, endpoints as e } from './support/ui.js';

Feature('Kích hoạt tài khoản @basic @frontend');
const path = '/accept-invitation#token=' + token;
Scenario('AUTH_ACTIVATE-01 thiếu mã lời mời khóa kích hoạt', async ({ I }) => ui(I, { path: '/accept-invitation' }, async ({ page, api }) => {
  await expect(page.locator('.notice-error')).toContainText('Liên kết thiếu mã xác nhận'); await expect(authSubmit(page)).toBeDisabled();
  expect(api.calls(e.activate)).toHaveLength(0);
}));
Scenario('AUTH_ACTIVATE-02 hiển thị form và thời hạn lời mời', async ({ I }) => ui(I, { path }, async ({ page }) => {
  for (const label of ['Họ và tên', 'Mật khẩu mới', 'Xác nhận mật khẩu']) await expect(field(page, label)).toBeVisible();
  await expect(page.locator('.auth-guidance')).toContainText('48 giờ'); await expect(authSubmit(page)).toHaveText('Kích hoạt tài khoản');
}));
for (const [id, name] of [['03', ''], ['04', '   ']]) {
  Scenario(`AUTH_ACTIVATE-${id} tên trống không kích hoạt`, async ({ I }) => ui(I, { path }, async ({ page, api }) => {
    await fillToken(page, password, true); await field(page, 'Họ và tên').fill(name); await authSubmit(page).click();
    await expect(page.locator('.notice-error')).toContainText('Vui lòng nhập họ và tên của bạn.'); expect(api.calls(e.activate)).toHaveLength(0);
  }));
}
Scenario('AUTH_ACTIVATE-05 xác nhận mật khẩu phải khớp', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  await fillToken(page, password, true); await field(page, 'Xác nhận mật khẩu').fill('Different-Password'); await authSubmit(page).click();
  await expect(page.locator('.notice-error')).toContainText('Mật khẩu xác nhận chưa khớp.'); expect(api.calls(e.activate)).toHaveLength(0);
}));
Scenario('AUTH_ACTIVATE-06 mật khẩu ngắn bị chặn', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  await fillToken(page, 'a'.repeat(11), true); await authSubmit(page).click();
  await expect(page.locator('.notice-error')).toContainText('ít nhất 12 ký tự'); expect(api.calls(e.activate)).toHaveLength(0);
}));
Scenario('AUTH_ACTIVATE-07 kích hoạt đúng payload và quay về đăng nhập', async ({ I }) => ui(I, {
  path, setup(api) { api.respond(e.activate); },
}, async ({ page, api }) => {
  await fillToken(page, password, true); await authSubmit(page).click();
  await expect(page.locator('.auth-form-login')).toBeVisible(); await expect(page.getByRole('status')).toContainText('Thành công.');
  api.expectBody(e.activate, { token, displayName: 'Người kiểm thử', password }); expect(api.calls(e.login)).toHaveLength(0);
}));
Scenario('AUTH_ACTIVATE-08 lời mời hết hạn hiển thị lỗi liên kết', async ({ I }) => ui(I, {
  path, setup(api) { api.respond(e.activate, { status: 400, json: { error: 'INVALID_REQUEST' } }); },
}, async ({ page }) => {
  await fillToken(page, password, true); await authSubmit(page).click();
  await expect(page.locator('.notice-error')).toContainText('Liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng.');
  await expect(authSubmit(page)).toBeEnabled();
}));
