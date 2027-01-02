import { ui, expect, field, authSubmit } from './support/ui.js';

Feature('Trợ giúp và điều hướng @basic @frontend');
Scenario('AUTH_SUPPORT-02 đóng trợ giúp bằng nút Đóng', async ({ I }) => ui(I, {}, async ({ page }) => {
  await page.getByRole('button', { name: 'Cần hỗ trợ?', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Hỗ trợ truy cập' }); await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click(); await expect(dialog).not.toBeVisible();
}));
Scenario('AUTH_SUPPORT-03 đóng trợ giúp trả focus về nút mở', async ({ I }) => ui(I, {}, async ({ page }) => {
  const help = page.getByRole('button', { name: 'Cần hỗ trợ?', exact: true }); await help.focus();
  await page.keyboard.press('Enter'); await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(help).toBeFocused();
}));
Scenario('AUTH_SUPPORT-04 màn hình 320px không tràn ngang', async ({ I }) => ui(I, {}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const locator of [field(page, 'Email'), field(page, 'Mật khẩu'), authSubmit(page)]) {
    await expect(locator).toBeVisible(); await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(321);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}));
Scenario('AUTH_SUPPORT-05 đường dẫn không tồn tại cho về đăng nhập', async ({ I }) => ui(I, {
  path: '/codecept-unknown-test-route',
}, async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeVisible();
  await page.getByRole('button', { name: 'Đến trang đăng nhập' }).click(); await expect(page.locator('.auth-form-login')).toBeVisible();
}));
Scenario('AUTH_SUPPORT-06 từ đăng ký trở về đăng nhập', async ({ I }) => ui(I, { path: '/dang-ky-to-chuc' }, async ({ page }) => {
  await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.locator('.auth-form-login')).toBeVisible(); await expect(page).toHaveURL(/\/dang-nhap$/);
}));
