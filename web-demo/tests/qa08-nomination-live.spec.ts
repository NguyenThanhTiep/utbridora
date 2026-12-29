import { expect, test } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';

test('NM06 school nominates a student through the matching workspace', async ({ page }) => {
  test.skip(process.env.QA08_NM_LIVE !== 'true', 'Run via Qa08NominationIT');
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(process.env.QA08_NM_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.QA08_NM_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await openWorkspacePage(page, 'Đối chiếu hồ sơ');
  await page.getByLabel('Nhu cầu đã duyệt').selectOption(process.env.QA08_NM_COOPERATION!);
  await page.getByRole('button', { name: 'Chạy Matching', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Chọn sinh viên 00123', exact: true }).check();
  const result = page.waitForResponse(response => response.url().endsWith('/nominate') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Đề cử (1)', exact: true }).click();
  const response = await result;
  expect(response.request().postDataJSON().studentUserIds).toEqual([process.env.QA08_NM_STUDENT]);
  expect(response.ok()).toBeTruthy();
  await expect(page.getByText(/Đã đề cử 1 sinh viên/)).toBeVisible();
});
