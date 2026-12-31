import { expect, test } from '@playwright/test';
import { expectSignedIn, openWorkspacePage, selectWorkspaceOrganization } from './helpers/workspace';

function futureLocalDateTime(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const local = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

test.beforeEach(() => test.skip(
  process.env.QA08_DM_LIVE !== 'true',
  'Run Qa08DemandManagementIT to start isolated backend fixture'
));

test('QA08 DM06 - Enterprise demand CRUD lifecycle matches real MySQL state', async ({ page }) => {
  test.setTimeout(120000);

  const email = process.env.QA08_DM_EMAIL!;
  const password = process.env.QA08_DM_PASSWORD!;
  const organization = process.env.QA08_DM_ORG!;
  const school = process.env.QA08_DM_SCHOOL!;
  const term = process.env.QA08_DM_TERM!;
  const startDate = process.env.QA08_DM_START!;
  const endDate = process.env.QA08_DM_END!;
  const academicVersion = process.env.QA08_DM_ACADEMIC!;
  const taxonomyVersion = process.env.QA08_DM_TAXONOMY!;

  await page.setViewportSize({ width: 1440, height: 1000 });

  // 1. Sign in as the enterprise user and open Demand Management.
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);

  await openWorkspacePage(page, 'Nhu cầu thực tập');
  const orgField = page.getByLabel('Doanh nghiệp đang làm việc', { exact: true });
  if (await orgField.count()) {
    await selectWorkspaceOrganization(page, 'Doanh nghiệp đang làm việc', organization);
  }

  // 2. Create draft demand (version 1, criteria_version 1).
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  await page.getByLabel('Trường nhận nhu cầu', { exact: true }).selectOption(school);
  await page.getByLabel('Kỳ thực tập', { exact: true }).selectOption(term);
  await page.getByLabel('Danh mục ngành của trường', { exact: true }).selectOption(academicVersion);
  await page.getByLabel('Tên nhu cầu', { exact: true }).fill('QA08 DM06 initial demand');
  await page.getByLabel('Số lượng vị trí', { exact: true }).fill('2');
  await page.getByLabel('Hạn tuyển', { exact: true }).fill(futureLocalDateTime());
  await page.getByLabel('Địa điểm (không bắt buộc)', { exact: true }).fill('Ho Chi Minh City');
  await page.getByLabel('Mô tả công việc', { exact: true }).fill('QA08 DM06 browser demand description');
  await page.getByLabel('Ngày bắt đầu thực tập', { exact: true }).fill(startDate);
  await page.getByLabel('Ngày kết thúc thực tập', { exact: true }).fill(endDate);

  const majorGroup = page.getByRole('group', { name: 'Ngành học áp dụng', exact: true });
  if (await majorGroup.isVisible()) {
    const itMajor = majorGroup.getByRole('button', { name: 'Information Technology', exact: true });
    if (await itMajor.count()) {
      await itMajor.click();
    }
  }

  await page.getByLabel('Tìm kỹ năng theo tên hoặc mã', { exact: true }).fill('QA08_DM_SKILL');
  await page.getByRole('button', { name: 'Chọn QA08_DM_SKILL bắt buộc', exact: true }).click();
  await expect(page.getByLabel('Danh mục kỹ năng', { exact: true })).toHaveValue(taxonomyVersion);

  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'QA08 DM06 initial demand', exact: true })).toBeVisible();

  // 3. Edit draft demand (version 2, criteria_version 2 via quantity change 2 -> 4).
  await page.getByRole('button', { name: 'Sửa bản nháp QA08 DM06 initial demand', exact: true }).click();
  await page.getByLabel('Tên nhu cầu', { exact: true }).fill('QA08 DM06 updated demand');
  await page.getByLabel('Số lượng vị trí', { exact: true }).fill('4');
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'QA08 DM06 updated demand', exact: true })).toBeVisible();

  // 4. Soft-delete demand (version 3, soft_deleted_at set).
  await page.getByRole('button', { name: 'Xóa nhu cầu QA08 DM06 updated demand', exact: true }).click();
  await page.getByRole('dialog', { name: 'Xóa nhu cầu?', exact: true })
    .getByRole('button', { name: 'Xóa nhu cầu', exact: true }).click();
  await expect(page.getByText('Đã xóa nhu cầu.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'QA08 DM06 updated demand', exact: true })).toHaveCount(0);

  // 5. Show deleted demands and restore (version 4, state DRAFT, soft_deleted_at cleared).
  await page.getByRole('checkbox', { name: 'Xem cả nhu cầu đã xóa' }).check();
  await expect(page.getByRole('heading', { name: 'QA08 DM06 updated demand', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Khôi phục nhu cầu QA08 DM06 updated demand', exact: true }).click();
  await page.getByRole('dialog', { name: 'Khôi phục nhu cầu?', exact: true })
    .getByRole('button', { name: 'Khôi phục nhu cầu', exact: true }).click();
  await expect(page.getByText('Đã khôi phục nhu cầu.', { exact: true })).toBeVisible();

  // 6. Reload and confirm restored demand is visible in the active list.
  await page.reload();
  await openWorkspacePage(page, 'Nhu cầu thực tập');
  const restoredRow = page.getByRole('row').filter({
    has: page.getByRole('heading', { name: 'QA08 DM06 updated demand', exact: true }),
  });
  await expect(restoredRow).toHaveCount(1);
  await expect(restoredRow.locator('.demand-status')).toHaveText('Bản nháp');
  await expect(restoredRow).toContainText('4 vị trí');
});
