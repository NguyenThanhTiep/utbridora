import { ui, expect, field, orgSubmit, email, endpoints as e } from './support/ui.js';

Feature('Đăng ký tổ chức @basic @frontend');
const path = '/dang-ky-to-chuc';
const success = { status: 202, json: { message: 'Nếu có thể tiếp tục, hướng dẫn sẽ được gửi qua email.' } };
Scenario('ORG_REGISTER-02 hiển thị form đăng ký và điều hướng', async ({ I }) => ui(I, { path }, async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng ký tổ chức', exact: true })).toBeVisible();
  await expect(field(page, 'Email')).toBeVisible(); await expect(orgSubmit(page)).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toHaveAttribute('href', '/dang-nhap');
}));
for (const [id, value] of [['03', ''], ['04', 'sai-email']]) {
  Scenario(`ORG_REGISTER-${id} kiểm tra email bằng trình duyệt`, async ({ I }) => ui(I, { path }, async ({ page, api }) => {
    await field(page, 'Email').fill(value); await orgSubmit(page).click();
    expect(await field(page, 'Email').evaluate(input => input.validity.valid)).toBe(false);
    expect(api.calls(e.register)).toHaveLength(0); await expect(page.locator('.org-form')).toBeVisible();
  }));
}
Scenario('ORG_REGISTER-05 gửi email hợp lệ và ẩn form sau phản hồi', async ({ I }) => ui(I, {
  path, setup(api) { api.respond(e.register, success); },
}, async ({ page, api }) => {
  await field(page, 'Email').fill(email); await orgSubmit(page).click();
  await expect(page.locator('.org-registration-card [role="status"]')).toContainText('hướng dẫn');
  await expect(page.locator('.org-form')).toHaveCount(0); api.expectBody(e.register, { email });
}));
Scenario('ORG_REGISTER-06 giới hạn tần suất giữ email và cho thử lại', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  api.respond(e.register, { status: 429, headers: { 'Retry-After': '10' }, json: { errorCode: 'RATE_LIMITED' } });
  await field(page, 'Email').fill(email); await orgSubmit(page).click();
  await expect(page.locator('.org-registration-card [role=alert]')).toContainText('10 giây'); await expect(field(page, 'Email')).toHaveValue(email);
  api.respond(e.register, success); await orgSubmit(page).click();
  await expect(page.locator('.org-registration-card [role="status"]')).toBeVisible(); expect(api.calls(e.register)).toHaveLength(2);
}));
Scenario('ORG_REGISTER-07 lỗi máy chủ không làm mất email', async ({ I }) => ui(I, {
  path, setup(api) { api.respond(e.register, { status: 500, json: { error: 'INTERNAL_ERROR' } }); },
}, async ({ page }) => {
  await field(page, 'Email').fill(email); await orgSubmit(page).click(); await expect(page.locator('.org-registration-card [role=alert]')).toBeVisible();
  await expect(field(page, 'Email')).toHaveValue(email); await expect(orgSubmit(page)).toBeEnabled();
  await expect(page.locator('.org-registration-card [role="status"]')).toHaveCount(0);
}));
Scenario('ORG_REGISTER-08 khóa fieldset trong lúc chờ đăng ký', async ({ I }) => ui(I, { path }, async ({ page, api }) => {
  const release = api.hold(e.register, success); await field(page, 'Email').fill(email); await orgSubmit(page).click();
  await expect.poll(() => api.calls(e.register).length).toBe(1);
  await expect(field(page, 'Email')).toBeDisabled(); await expect(orgSubmit(page)).toBeDisabled();
  // Disabled controls cannot submit from a real user interaction.
  await page.keyboard.press('Enter'); expect(api.calls(e.register)).toHaveLength(1);
  release(); await expect(page.locator('.org-registration-card [role="status"]')).toBeVisible();
  expect(api.calls(e.register)).toHaveLength(1);
}));
