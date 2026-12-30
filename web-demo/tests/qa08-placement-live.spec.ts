import { expect, test } from '@playwright/test';
import { expectSignedIn, openWorkspacePage } from './helpers/workspace';

test('QA08 PL06 - School creates and approves placement in real browser', async ({ page }) => {
  test.skip(
    process.env.QA08_PL_LIVE !== 'true',
    'Run through Qa08PlacementIT with -Dfrontend.e2e=true'
  );

  test.setTimeout(180000);

  const email = process.env.QA08_PL_EMAIL!;
  const password = process.env.QA08_PL_PASSWORD!;
  const cooperationId = process.env.QA08_PL_COOPERATION!;
  const proposalId = process.env.QA08_PL_PROPOSAL!;

  await page.setViewportSize({ width: 1440, height: 1000 });

  // 1. Sign in as school staff.
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);

  // 2. Open school placement overview and capture the target cooperation row.
  const progressResponsePromise = page.waitForResponse(
    response =>
      response.url().includes('/api/v1/school/placements/progress') &&
      response.request().method() === 'GET' &&
      response.ok()
  );
  await openWorkspacePage(page, 'Tiếp nhận thực tập');
  const progressPayload = (await (await progressResponsePromise).json()) as {
    content?: Array<{ cooperationId?: string; title?: string }>;
  };

  const progressTable = page.getByRole('region', { name: 'Danh sách tiến độ tiếp nhận', exact: true });
  await expect(progressTable).toBeVisible();

  const targetEntry = progressPayload.content?.find(row => row.cooperationId === cooperationId);
  const targetRow = targetEntry?.title
    ? progressTable.getByRole('row').filter({ hasText: targetEntry.title }).first()
    : progressTable.locator('tbody tr').first();
  await expect(targetRow).toBeVisible();
  await targetRow.getByRole('button', { name: 'Xem tiếp nhận', exact: true }).click();

  // 3. Create PENDING_APPROVAL placement for the accepted proposal item.
  const placementSection = page.locator('section.proposal-placement');
  await expect(placementSection).toBeVisible();
  const candidateSelect = placementSection.getByRole('combobox', {
    name: 'Ứng viên đã được doanh nghiệp đồng ý',
    exact: true,
  });
  await expect(candidateSelect).toBeVisible();
  await expect
    .poll(async () =>
      candidateSelect.locator('option').evaluateAll(options => options.map(opt => (opt as HTMLOptionElement).value))
    )
    .toContain(proposalId);
  await candidateSelect.selectOption(proposalId);

  await placementSection.getByRole('button', { name: 'Lấy thời điểm hiện tại', exact: true }).click();

  const createResponsePromise = page.waitForResponse(
    response =>
      response.url().endsWith('/api/v1/school/placements') &&
      response.request().method() === 'POST'
  );
  await placementSection.getByRole('button', { name: 'Tạo hồ sơ chờ phê duyệt', exact: true }).click();
  const createResponse = await createResponsePromise;
  expect(createResponse.ok()).toBeTruthy();

  // 4. Open the created placement dossier and approve it.
  const viewPlacementButton = placementSection.getByRole('button', { name: 'Xem hồ sơ tiếp nhận 1', exact: true });
  await expect(viewPlacementButton).toBeVisible();
  await viewPlacementButton.click();

  const approveTrigger = page.getByRole('button', { name: 'Phê duyệt tiếp nhận', exact: true });
  await expect(approveTrigger).toBeVisible();
  await approveTrigger.click();

  const decisionDialog = page.getByRole('dialog', { name: 'Thao tác tiếp nhận thực tập', exact: true });
  await expect(decisionDialog).toBeVisible();
  await decisionDialog.getByLabel('Căn cứ thao tác tiếp nhận', { exact: true }).fill('QD-QA08-PL06');

  const approveResponsePromise = page.waitForResponse(
    response =>
      /\/api\/v1\/placements\/[^/]+\/approve$/.test(new URL(response.url()).pathname) &&
      response.request().method() === 'POST'
  );
  await decisionDialog.getByRole('button', { name: 'Xác nhận phê duyệt', exact: true }).click();
  const approveResponse = await approveResponsePromise;
  expect(approveResponse.ok()).toBeTruthy();

  await expect(placementSection.locator('.school-placement-table')).toContainText('Đã duyệt, chờ bắt đầu');
});
