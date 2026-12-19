import { ui, expect, field, authSubmit, email, endpoints as e } from './support/ui.js';

Feature('Quên mật khẩu @basic @frontend');
const forgot = (I, setup, check) => ui(I, { setup }, async args => {
  await args.page.getByRole('button', { name: 'Quên mật khẩu?', exact: true }).click(); await check(args);
});
for (const [id, value] of [['02', ''], ['03', 'khong-phai-email']]) {
  Scenario(`AUTH_FORGOT-${id} chặn email khôi phục không hợp lệ`, async ({ I }) => forgot(I, undefined, async ({ page, api }) => {
    await field(page, 'Email').fill(value); await authSubmit(page).click();
    await expect(page.locator('.notice-error')).toContainText('địa chỉ email hợp lệ'); expect(api.calls(e.forgot)).toHaveLength(0);
  }));
}
for (const [id, value] of [['04', email], ['05', 'never-exists@example.test']]) {
  Scenario(`AUTH_FORGOT-${id} phản hồi khôi phục không tiết lộ tài khoản`, async ({ I }) => forgot(I,
    api => api.respond(e.forgot, { json: { message: 'If the address exists, a reset email will be sent' } }), async ({ page, api }) => {
      await field(page, 'Email').fill(value); await authSubmit(page).click();
      await expect(page.getByRole('status')).toContainText('Nếu địa chỉ hợp lệ, hướng dẫn đặt lại mật khẩu sẽ được gửi qua email.');
      api.expectBody(e.forgot, { email: value });
    }));
}
for (const [id, status, message] of [['06', 500, 'Không thể xử lý yêu cầu'], ['07', 429, 'Có quá nhiều yêu cầu']]) {
  Scenario(`AUTH_FORGOT-${id} lỗi API ${status} không báo thành công`, async ({ I }) => forgot(I,
    api => api.respond(e.forgot, { status, json: { error: 'FIXTURE_FAILURE' } }), async ({ page, api }) => {
      await field(page, 'Email').fill(email); await authSubmit(page).click();
      await expect(page.locator('.notice-error')).toContainText(message); await expect(field(page, 'Email')).toHaveValue(email);
      await expect(authSubmit(page)).toBeEnabled(); await expect(page.locator('.notice-success')).toHaveCount(0);
      expect(api.calls(e.forgot)).toHaveLength(1);
    }));
}
Scenario('AUTH_FORGOT-08 một yêu cầu trong lúc chờ khôi phục', async ({ I }) => forgot(I, undefined, async ({ page, api }) => {
  const release = api.hold(e.forgot); await field(page, 'Email').fill(email); await authSubmit(page).click();
  await expect.poll(() => api.calls(e.forgot).length).toBe(1); await expect(field(page, 'Email')).toBeDisabled();
  await expect(authSubmit(page)).toBeDisabled(); await page.locator('.auth-form').evaluate(form => form.requestSubmit());
  release(); await expect(page.getByRole('status')).toBeVisible(); expect(api.calls(e.forgot)).toHaveLength(1);
}));
