import { expect, test } from '@playwright/test';
import { expectSignedIn, openWorkspacePage, signOutFromAccountMenu } from './helpers/workspace';

test('QA08 EV06 - Enterprise submits verification and school approves in real browser', async ({ page }) => {
  test.skip(
    process.env.QA08_EV_LIVE !== 'true',
    'Run through Qa08EnterpriseVerificationIT with -Dfrontend.e2e=true'
  );

  test.setTimeout(180000);

  const id = process.env.QA08_EV_ID!;
  const companyName = process.env.QA08_EV_NAME!;
  const ownerEmail = process.env.QA08_EV_OWNER_EMAIL!;
  const reviewerEmail = process.env.QA08_EV_REVIEWER_EMAIL!;
  const password = process.env.QA08_EV_PASSWORD!;

  await page.setViewportSize({ width: 1440, height: 1000 });

  // 1. Sign in as enterprise owner and open enterprise verification list.
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(ownerEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);

  await openWorkspacePage(page, 'Xác minh theo trường');
  const enterpriseRow = page.getByRole('row').filter({ hasText: companyName });
  await expect(enterpriseRow).toHaveCount(1);
  await expect(enterpriseRow).toContainText('Bản nháp');

  // 2. Submit the draft verification record.
  const submitResponsePromise = page.waitForResponse(
    response =>
      response.url().endsWith(`/api/v1/enterprise/verifications/${id}/submit`) &&
      response.request().method() === 'PATCH'
  );
  await enterpriseRow.getByRole('button', { name: 'Gửi xác minh', exact: true }).click();
  const submitResponse = await submitResponsePromise;
  expect(submitResponse.ok()).toBeTruthy();

  await expect(enterpriseRow).toContainText('Đang chờ trường xét duyệt');

  // 3. Sign out and sign in as school reviewer.
  await signOutFromAccountMenu(page);
  await page.getByLabel('Email', { exact: true }).fill(reviewerEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);

  await openWorkspacePage(page, 'Xác minh doanh nghiệp');
  const schoolRow = page.getByRole('row').filter({ hasText: companyName });
  await expect(schoolRow).toHaveCount(1);
  await expect(schoolRow).toContainText('Chờ duyệt');

  // 4. Open dossier detail dialog and approve.
  await schoolRow.click();
  const detailDialog = page.getByRole('dialog', { name: 'Chi tiết hồ sơ xác minh BM-03', exact: true });
  await expect(detailDialog).toBeVisible();
  await expect(detailDialog).toContainText(companyName);

  const decideResponsePromise = page.waitForResponse(
    response =>
      response.url().endsWith(`/api/v1/school/verifications/${id}/decision`) &&
      response.request().method() === 'PATCH'
  );
  await detailDialog.getByRole('button', { name: 'Phê duyệt', exact: true }).click();
  const decideResponse = await decideResponsePromise;
  expect(decideResponse.ok()).toBeTruthy();

  await expect(schoolRow).toContainText('Đã duyệt');
});
