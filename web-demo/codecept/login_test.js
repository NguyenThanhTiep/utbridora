import { ui, expect, field, authSubmit, fillLogin, email, password, viewer, endpoints as e } from './support/ui.js';

Feature('Đăng nhập @basic @frontend');

for (const [id, input, message] of [
  ['02', { email: '', password }, 'địa chỉ email hợp lệ'],
  ['03', { email: 'sai-email', password }, 'địa chỉ email hợp lệ'],
  ['04', { email, password: '' }, 'Vui lòng nhập mật khẩu.'],
]) {
  Scenario(`AUTH_LOGIN-${id} dữ liệu đăng nhập không hợp lệ`, async ({ I }) => ui(I, {}, async ({ page, api }) => {
    await field(page, 'Email').fill(input.email); await field(page, 'Mật khẩu').fill(input.password);
    await authSubmit(page).click(); await expect(page.locator('.notice-error')).toContainText(message);
    expect(api.calls(e.login)).toHaveLength(0); await expect(page.locator('.workspace')).toHaveCount(0);
  }));
}
Scenario('AUTH_LOGIN-05 đăng nhập hợp lệ mở màn hình theo quyền', async ({ I }) => ui(I, {
  setup(api) { api.respond(e.login, () => { api.signedIn = true; return { json: viewer }; }); },
}, async ({ page, api }) => {
  await fillLogin(page); await authSubmit(page).click(); await expect(page.locator('.workspace')).toBeVisible();
  api.expectBody(e.login, { email, password }); await expect(page).toHaveURL(/\/partners\/discovery$/);
}));
for (const [id, description] of [['06', 'sai thông tin'], ['07', 'tài khoản chưa sẵn sàng']]) {
  Scenario(`AUTH_LOGIN-${id} ${description} có thông báo chung`, async ({ I }) => ui(I, {
    setup(api) { api.respond(e.login, { status: 401, json: { error: 'INVALID_CREDENTIALS' } }); },
  }, async ({ page, api }) => {
    await fillLogin(page); await authSubmit(page).click();
    await expect(page.locator('.notice-error')).toContainText('Email, mật khẩu không đúng hoặc tài khoản chưa sẵn sàng.');
    await expect(page.locator('input[aria-invalid="true"]')).toHaveCount(2);
    expect(api.calls(e.login)).toHaveLength(1); await expect(page.locator('.workspace')).toHaveCount(0);
  }));
}
Scenario('AUTH_LOGIN-09 khóa gửi lặp khi đăng nhập đang chờ', async ({ I }) => ui(I, {}, async ({ page, api }) => {
  const release = api.hold(e.login, { status: 401, json: { error: 'INVALID_CREDENTIALS' } });
  await fillLogin(page); await authSubmit(page).click();
  await expect.poll(() => api.calls(e.login).length).toBe(1);
  await expect(authSubmit(page)).toBeDisabled(); await expect(field(page, 'Email')).toBeDisabled();
  await expect(field(page, 'Mật khẩu')).toBeDisabled();
  await page.locator('.auth-form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
  release(); await expect(page.locator('.notice-error')).toBeVisible(); expect(api.calls(e.login)).toHaveLength(1);
}));
Scenario('AUTH_LOGIN-10 lỗi máy chủ giữ form và cho nhập lại', async ({ I }) => ui(I, {
  setup(api) { api.respond(e.login, { status: 500, json: { error: 'INTERNAL_ERROR' } }); },
}, async ({ page }) => {
  await fillLogin(page); await authSubmit(page).click(); await expect(page.locator('.notice-error')).toBeVisible();
  await expect(field(page, 'Email')).toHaveValue(email); await expect(authSubmit(page)).toBeEnabled();
  await expect(page.locator('.workspace')).toHaveCount(0);
}));
