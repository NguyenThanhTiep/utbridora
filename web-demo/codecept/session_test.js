import { ui, expect, field, fillLogin, authSubmit, clickLogout, viewer, token, endpoints as e } from './support/ui.js';

Feature('Phiên đăng nhập và đăng xuất @basic @frontend');
Scenario('AUTH_SESSION-01 khôi phục phiên còn hiệu lực', async ({ I }) => ui(I, {
  path: '/tai-khoan', signedIn: true,
}, async ({ page, api }) => {
  await expect(page.locator('.workspace')).toBeVisible(); await expect(page.locator('main')).toContainText(viewer.email);
  expect(api.calls(e.login)).toHaveLength(0);
}));
Scenario('AUTH_SESSION-02 đăng xuất thành công trở về đăng nhập', async ({ I }) => ui(I, {
  path: '/tai-khoan', signedIn: true, setup(api) { api.respond('/auth/logout', () => { api.signedIn = false; return { status: 204 }; }); },
}, async ({ page, api }) => {
  await clickLogout(page); await expect(page.locator('.auth-form-login')).toBeVisible();
  await expect(page.locator('.workspace')).toHaveCount(0); await expect(page).toHaveURL(/\/dang-nhap$/);
  expect(api.calls('/auth/logout')).toHaveLength(1);
}));
// Drive an actual API 401 through the application's API client, rather than dispatching a fake expiry event.
async function expire(page, api) {
  api.respond('/auth/activity', { status: 401, json: { error: 'SESSION_EXPIRED' } });
  api.signedIn = false;
  await page.evaluate(async () => {
    const { api } = await import('/src/api.ts');
    await api('/auth/activity').catch(() => {});
  });
  await expect(page.locator('.auth-form-login')).toBeVisible();
}
Scenario('AUTH_SESSION-03 API hết phiên xóa không gian làm việc', async ({ I }) => ui(I, {
  path: '/tai-khoan', signedIn: true,
}, async ({ page, api }) => {
  await expect(page.locator('.workspace')).toBeVisible(); await expire(page, api);
  await expect(page.locator('.workspace')).toHaveCount(0);
  await expect(page.getByText('Phiên đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.', { exact: true })).toBeVisible();
}));
Scenario('AUTH_SESSION-04 đăng nhập lại về màn hình trước khi hết phiên', async ({ I }) => ui(I, {
  path: '/tai-khoan', signedIn: true,
}, async ({ page, api }) => {
  await expect(page.locator('.workspace')).toBeVisible(); await expire(page, api);
  api.respond(e.login, () => { api.signedIn = true; return { json: viewer }; });
  api.respond('/auth/activity', { json: { idleTimeoutSeconds: 1800, lastActivityAt: new Date().toISOString() } });
  await fillLogin(page); await authSubmit(page).click(); await expect(page.locator('.workspace')).toBeVisible();
  await expect(page).toHaveURL(/\/tai-khoan$/);
}));
Scenario('AUTH_SESSION-05 màn hình cần phiên hiển thị đăng nhập', async ({ I }) => ui(I, {
  path: '/tai-khoan',
}, async ({ page, api }) => {
  await expect(page.locator('.auth-form-login')).toBeVisible(); await expect(page.locator('.workspace')).toHaveCount(0);
  expect(api.calls(e.login)).toHaveLength(0);
}));
Scenario('AUTH_SESSION-06 đăng xuất lỗi vẫn giữ phiên giao diện', async ({ I }) => ui(I, {
  path: '/tai-khoan', signedIn: true, setup(api) { api.respond('/auth/logout', { status: 500, json: { error: 'INTERNAL_ERROR' } }); },
}, async ({ page, api }) => {
  await clickLogout(page); await expect(page.locator('.notice-error').first()).toBeVisible();
  await expect(page.locator('.workspace')).toBeVisible(); await expect(page.locator('.auth-form-login')).toHaveCount(0);
  expect(api.calls('/auth/logout')).toHaveLength(1);
}));
Scenario('AUTH_SESSION-07 tải lại trang khôi phục phiên từ API', async ({ I }) => ui(I, {
  path: '/tai-khoan', signedIn: true,
}, async ({ page, api }) => {
  await expect(page.locator('.workspace')).toBeVisible(); await page.reload();
  await expect(page.locator('.workspace')).toBeVisible(); await expect(page).toHaveURL(/\/tai-khoan$/);
  expect(api.calls(e.login)).toHaveLength(0);
}));
Scenario('AUTH_SESSION-08 liên kết email yêu cầu đổi phiên rõ ràng', async ({ I }) => ui(I, {
  path: '/reset-password#token=' + token, signedIn: true,
}, async ({ page, api }) => {
  await expect(page.getByRole('heading', { name: 'Tiếp tục với liên kết email' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đăng xuất và mở liên kết' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Về tài khoản của tôi' })).toBeVisible();
  expect(api.calls('/auth/logout')).toHaveLength(0); expect(api.calls(e.reset)).toHaveLength(0);
  await expect(field(page, 'Mật khẩu mới')).toHaveCount(0);
}));
