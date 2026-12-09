import { openWorkspacePage, signOutFromAccountMenu } from './helpers/workspace';
import { test, expect } from '@playwright/test';

// Real server/assignment/owner data from InternshipRuntimeIT. No intercepted API responses.
test('HR and Mentor navigate their actual assigned cohort and group', async ({ page }) => {
  test.skip(!process.env.E2E_T3_HR_EMAIL, 'Requires isolated InternshipRuntimeIT server');
  for (const [email, assignment] of [[process.env.E2E_T3_HR_EMAIL!, process.env.E2E_T3_HR_ASSIGNMENT!],
    [process.env.E2E_T3_MENTOR_EMAIL!, process.env.E2E_T3_MENTOR_ASSIGNMENT!]]) {
    await page.goto('/dang-nhap');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    // ENTERPRISE accounts may land on their portal overview; enter T3 through its menu.
    await openWorkspacePage(page, 'Không gian thực tập');
    await page.getByLabel('Phân công đang làm việc').selectOption(assignment);
    await page.getByRole('button', { name: email === process.env.E2E_T3_HR_EMAIL ? 'Nhóm thực tập' : 'Nhóm được giao', exact: true }).click();
    await page.getByLabel('Đợt thực tập', { exact: true }).selectOption(process.env.E2E_T3_COHORT!);
    const groupCode = 'G-' + process.env.E2E_T3_GROUP!;
    const groupCard = page.locator('.internship-group-card').filter({ has: page.getByRole('heading').and(page.getByTitle(groupCode, { exact: true })) });
    await expect(groupCard).toBeVisible();
    await groupCard.getByRole('button', { name: /^Xem nhóm / }).click();
    const detail=page.locator('.internship-group-detail');
    await expect(detail.getByRole('heading',{name:'Nhóm G-'+process.env.E2E_T3_GROUP!.slice(0,6).toUpperCase(),exact:true})).toBeVisible();
    await expect(detail.getByRole('tab',{name:'Tổng quan',exact:true})).toBeVisible();
    await signOutFromAccountMenu(page);
    await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  }
});
