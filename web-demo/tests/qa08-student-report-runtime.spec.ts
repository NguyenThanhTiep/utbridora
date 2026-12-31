import { expect, test } from '@playwright/test';
import { expectSignedIn, openWorkspacePage } from './helpers/workspace';

type StudentReportConfig = {
  email: string;
  password: string;
  caseId: string;
  reportId: string;
};

const cfg: StudentReportConfig | null = process.env.QA08_SR_CONFIG
  ? (JSON.parse(process.env.QA08_SR_CONFIG) as StudentReportConfig)
  : null;

test.beforeEach(() => test.skip(!cfg, 'Run Qa08StudentReportIT to start isolated backend fixture'));

test('QA08 SR07 - Student edits draft report and submits through real browser and MySQL', async ({ page }) => {
  test.setTimeout(90000);

  await page.setViewportSize({ width: 1440, height: 960 });

  // 1. Sign in as the student and open Weekly Reports.
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(cfg!.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(cfg!.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);

  await openWorkspacePage(page, 'Báo cáo và đánh giá');
  await page.getByRole('combobox', { name: 'Hồ sơ thực tập', exact: true }).selectOption(cfg!.caseId);

  const editor = page.getByRole('region', { name: 'Chi tiết báo cáo', exact: true });
  await expect(editor).toBeVisible();

  // 2. Verify initial seeded draft (version 1) and save edited draft (version 2).
  const workField = editor.getByRole('textbox', { name: 'Việc đã làm', exact: true });
  await expect(workField).toHaveValue('QA08 browser initial draft');
  await workField.fill('QA08 browser report saved');

  const saveResponsePromise = page.waitForResponse(
    response =>
      response.url().endsWith(`/api/v1/t3/reports/${cfg!.reportId}`) &&
      response.request().method() === 'PATCH'
  );
  const refreshAfterSavePromise = page.waitForResponse(async response => {
    if (
      !response.url().endsWith(`/api/v1/t3/reports/${cfg!.reportId}`) ||
      response.request().method() !== 'GET' ||
      !response.ok()
    ) {
      return false;
    }
    const payload = (await response.json()) as { version?: number };
    return payload.version === 2;
  });
  await editor.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  const saveResponse = await saveResponsePromise;
  expect(saveResponse.ok()).toBeTruthy();
  await refreshAfterSavePromise;

  const submitButton = editor.getByRole('button', { name: 'Nộp báo cáo tuần', exact: true });
  await expect(submitButton).toBeEnabled();

  // 3. Submit the saved draft (version 3, immutable revision 1, audit log).
  const submitResponsePromise = page.waitForResponse(
    response =>
      response.url().endsWith(`/api/v1/t3/reports/${cfg!.reportId}/submit`) &&
      response.request().method() === 'POST'
  );
  await submitButton.click();
  const submitResponse = await submitResponsePromise;
  expect(submitResponse.ok()).toBeTruthy();

  await expect(editor).toContainText('Đã nộp');
  await expect(editor.getByText('QA08 browser report saved', { exact: true })).toBeVisible();

  // 4. Reload to verify the submitted report persisted in MySQL.
  await page.reload();
  await expectSignedIn(page);
  await openWorkspacePage(page, 'Báo cáo và đánh giá');
  await page.getByRole('combobox', { name: 'Hồ sơ thực tập', exact: true }).selectOption(cfg!.caseId);
  await expect(editor).toContainText('Đã nộp');
  await expect(editor.getByText('QA08 browser report saved', { exact: true })).toBeVisible();
});
