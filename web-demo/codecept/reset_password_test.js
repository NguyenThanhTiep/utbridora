import { ui, expect, field, authSubmit, fillToken, expectPrivateToken, password, token, endpoints as e } from './support/ui.js';

Feature('Đặt lại mật khẩu @basic @frontend');
const path = '/reset-password#token=' + token;
Scenario('AUTH_RESET-01 thiếu token khóa lưu mật khẩu', async ({ I }) => ui(I, { path: '/reset-password' }, async ({ page, api }) => {
  await expect(page.locator('.notice-error')).toContainText('Liên kết thiếu mã xác nhận');
  await expect(authSubmit(page)).toBeDisabled(); expect(api.calls(e.reset)).toHaveLength(0);
}));
Scenario('AUTH_RESET-02 xóa token khỏi URL và không lưu vào storage', async ({ I }) => ui(I, { path }, async ({ page }) => {
  await expect(field(page, 'Mật khẩu mới')).toBeVisible(); await expectPrivateToken(page);
}));
for (const [id, value] of [['03', 'a'.repeat(11)], ['06', '界'.repeat(25)]]) {
  Scenario(`AUTH_RESET-${id} chặn mật khẩu ngoài giới hạn`, async ({ I }) => ui(I, { path }, async ({ page, api }) => {
    await fillToken(page, value); await authSubmit(page).click();
    await expect(page.locator('.notice-error')).toContainText('ít nhất 12 ký tự, tối đa 72 byte UTF-8'); expect(api.calls(e.reset)).toHaveLength(0);
  }));
}
for (const [id, value] of [['04', 'Abcdef12345!'], ['05', '界'.repeat(24)], ['08', password]]) {
  Scenario(`AUTH_RESET-${id} lưu mật khẩu hợp lệ và trở lại đăng nhập`, async ({ I }) => ui(I, {
    path, setup(api) { api.respond(e.reset); },
  }, async ({ page, api }) => {
    await fillToken(page, value); await authSubmit(page).click(); await expect(page.locator('.auth-form-login')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Thành công. Vui lòng đăng nhập bằng mật khẩu mới.');
    await expect(field(page, 'Mật khẩu')).toHaveValue(''); api.expectBody(e.reset, { token, newPassword: value });
    expect(api.calls(e.login)).toHaveLength(0); await expectPrivateToken(page);
  }));
}
Scenario('AUTH_RESET-07 xác nhận không khớp không gọi API', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  await fillToken(page); await field(page, 'Xác nhận mật khẩu').fill('Different-Password'); await authSubmit(page).click();
  await expect(page.locator('.notice-error')).toContainText('Mật khẩu xác nhận chưa khớp.'); expect(api.calls(e.reset)).toHaveLength(0);
}));
Scenario('AUTH_RESET-09 token hết hạn không báo thành công', async ({ I }) => ui(I, {
  path, setup(api) { api.respond(e.reset, { status: 400, json: { error: 'INVALID_REQUEST' } }); },
}, async ({ page }) => {
  await fillToken(page); await authSubmit(page).click();
  await expect(page.locator('.notice-error')).toContainText('Liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng.');
  await expect(authSubmit(page)).toBeEnabled(); await expect(page.locator('.auth-form-login')).toHaveCount(0);
}));
Scenario('AUTH_RESET-10 khóa nhập và gửi lặp khi đang lưu', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  const release = api.hold(e.reset); await fillToken(page); await authSubmit(page).click();
  await expect.poll(() => api.calls(e.reset).length).toBe(1); await expect(authSubmit(page)).toBeDisabled();
  await expect(field(page, 'Mật khẩu mới')).toBeDisabled(); await expect(field(page, 'Xác nhận mật khẩu')).toBeDisabled();
  await page.locator('.auth-form').evaluate(form => form.requestSubmit()); release();
  await expect(page.locator('.auth-form-login')).toBeVisible(); expect(api.calls(e.reset)).toHaveLength(1);
}));
