import { expect, test } from '@playwright/test';

const org = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const user = { userId: 'assistant-polish-user', email: 'polish@example.test', displayName: 'Demo HR', memberships: [{ role: 'ENTERPRISE', organizationId: org }] };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', route => route.fulfill({ json: { content: [], totalPages: 0 } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: user }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{ role: 'ENTERPRISE', organizationId: org, permissions: ['cooperation:enterprise:create'] }] }));
  await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({ json: [{ id: org, name: 'Demo', type: 'ENTERPRISE' }] }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } }));
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 600 }]) {
  test(`polish account menu remains reachable while Assistant open at ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let logoutCalls = 0;
    await page.route('**/api/v1/auth/logout', route => { logoutCalls++; return route.fulfill({ status: 204 }); });
    await page.goto('/enterprise/overview?orgId=' + org);
    const launch = page.getByRole('button', { name: 'Mở trợ lý UTBridora' });
    const panel = page.locator('.portal-assistant-panel');
    const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
    const account = page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ });
    await launch.click();
    await expect(input).toBeFocused();
    await input.fill('Câu hỏi chưa gửi');
    const box = await panel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
    await page.screenshot({ path: testInfo.outputPath('assistant-open.png') });
    await account.click({ timeout: 5000 });
    const logout = page.locator('.role-menu-popover').getByRole('button', { name: 'Đăng xuất', exact: true });
    await expect(logout).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('account-menu-open.png') });
    await logout.click({ trial: true, timeout: 5000 });
    await account.focus();
    await page.keyboard.press('Escape');
    await expect(logout).toHaveCount(0);
    await expect(account).toBeFocused();
    await expect(input).toHaveValue('Câu hỏi chưa gửi');
    await input.focus();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(launch).toBeFocused();
    await launch.click();
    await expect(input).toHaveValue('Câu hỏi chưa gửi');
    await account.click();
    await logout.click();
    await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
    expect(logoutCalls).toBe(1);
    await expect(panel).toHaveCount(0);
  });
}
