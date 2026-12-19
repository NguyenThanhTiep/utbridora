import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Real Spring/MySQL fixture only: no API mocks, shared demo account, public provider or SMTP.
test('desktop permission hub amends then revokes through the real authority boundary', async ({ page }) => {
  test.skip(!process.env.E2E_PERMISSION_MANAGEMENT, 'Enable through PermissionManagementIT and its isolated MySQL fixture');
  test.setTimeout(150_000);
  const cfg = JSON.parse(process.env.E2E_PERMISSION_MANAGEMENT!) as Record<string, string>;
  const phase = process.env.E2E_PERMISSION_PHASE;
  expect(['amend', 'revoke']).toContain(phase);
  const folder = process.env.PERMISSION_LIVE_ARTIFACTS!;
  await mkdir(folder, { recursive: true });
  const checks: string[] = [];
  const capture = async (name: string, width: number) => {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const dialogOpen = await page.getByRole('dialog', { name: 'Chi tiết phân quyền', exact: true }).isVisible();
    await page.screenshot({ path: path.join(folder, name), fullPage: !dialogOpen });
    checks.push('desktop-' + width + '-no-horizontal-overflow');
  };
  const tab = (name: string) => page.getByRole('navigation', { name: 'Các phần quản lý quyền' }).getByRole('button', { name, exact: true });
  const openDetail = async () => {
    const card = page.locator('.permission-card').filter({ hasText: cfg.targetEmail });
    await expect(card).toHaveCount(1);
    await card.getByRole('button', { name: 'Chi tiết và điều chỉnh', exact: true }).click();
    return page.getByRole('dialog', { name: 'Chi tiết phân quyền', exact: true });
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(cfg.actorEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(cfg.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.locator('.workspace')).toBeVisible();
  await page.goto('/workspace/permissions');
  await expect(page.getByRole('heading', { name: 'Một nơi để biết ai được làm gì', exact: true })).toBeVisible();
  await tab('Phân công tôi quản lý').click();
  await page.getByLabel('Tìm người, email, tổ chức hoặc quyền', { exact: true }).fill(cfg.targetEmail);
  await page.getByLabel('Nhóm phân công', { exact: true }).selectOption('SCHOOL_DELEGATION');
  await expect(page.locator('.permission-card')).toHaveCount(1);
  await expect(page.locator('.permission-card')).toContainText(cfg.targetName);
  await expect(page.locator('.permission-card')).toContainText(cfg.organizationName);
  await expect(page.locator('.permission-card')).toContainText(cfg.grantorName);
  checks.push('real-login', 'issued-search-by-email', 'scoped-full-identity-and-grantor');
  await capture(phase + '-issued-1440.png', 1440);
  let dialog = await openDetail();
  await expect(dialog).toContainText(cfg.targetEmail);
  await expect(dialog).toContainText(cfg.organizationName);
  await expect(dialog.getByRole('heading', { name: 'Lịch sử cấp và điều chỉnh', exact: true })).toBeVisible();
  if (phase === 'amend') {
    await dialog.getByRole('button', { name: 'Bổ sung / giảm quyền / thời hạn', exact: true }).click();
    await dialog.getByRole('checkbox', { name: 'Chọn / bỏ cả nhóm Hợp tác và tiếp nhận', exact: true }).check();
    await dialog.getByLabel('Căn cứ quyết định', { exact: true }).fill('BROWSER-HUB-REVIEWED-AMEND');
    await dialog.getByLabel('Lý do điều chỉnh', { exact: true }).selectOption('DUTIES_CHANGED');
    await dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
    await expect(dialog.getByRole('region', { name: 'Kiểm tra trước khi xác nhận', exact: true })).toBeFocused();
    await expect(dialog.getByText('Bổ sung: Quản lý tiếp nhận thực tập', { exact: true })).toBeVisible();
    const confirm = dialog.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true });
    await expect(confirm).toBeDisabled();
    await capture('amend-review-1440.png', 1440);
    await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
    await confirm.click();
    await expect(page.getByText('Đã điều chỉnh phân công. Người nhận và các phân công phụ thuộc cần đăng nhập lại để cập nhật quyền.', { exact: true })).toBeVisible();
    dialog = await openDetail();
    await expect(dialog.getByText('Quản lý tiếp nhận thực tập', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Điều chỉnh quyền / thời hạn', { exact: true })).toBeVisible();
    await capture('amend-applied-1280.png', 1280);
    checks.push('group-picker-exact-addition', 'diff-before-confirm', 'explicit-confirmation', 'real-put-success', 'amended-history');
  } else {
    await expect(dialog.getByText('Điều chỉnh quyền / thời hạn', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Thu hồi phân công', exact: true }).click();
    await dialog.getByLabel('Lý do điều chỉnh', { exact: true }).selectOption('ASSIGNMENT_ENDED');
    await dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
    const confirm = dialog.getByRole('button', { name: 'Xác nhận thu hồi', exact: true });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
    await confirm.click();
    await expect(page.getByText('Đã thu hồi phân công. Các quyền phụ thuộc được kiểm lại; người nhận cần đăng nhập lại.', { exact: true })).toBeVisible();
    await page.getByLabel('Trạng thái', { exact: true }).selectOption('inactive');
    await expect(page.locator('.permission-card').filter({ hasText: cfg.targetEmail })).toContainText('Đã thu hồi');
    dialog = await openDetail();
    await expect(dialog.getByRole('button', { name: 'Bổ sung / giảm quyền / thời hạn', exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Thu hồi phân công', exact: true })).toHaveCount(0);
    await expect(dialog.getByText('Thu hồi phân công', { exact: true })).toBeVisible();
    await capture('revoke-history-1280.png', 1280);
    checks.push('real-delete-success', 'inactive-filter', 'revoked-history', 'inactive-actions-absent');
  }
  await writeFile(path.join(folder, phase + '-browser.json'), JSON.stringify({ status: 'REAL_BACKEND_BROWSER_STEPS_COMPLETED', phase, apiMocks: false, sharedDemoDatabaseUsed: false, mobileExecuted: false, screenshots: true, checks }, null, 2));
});
