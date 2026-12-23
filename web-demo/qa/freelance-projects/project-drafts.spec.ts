import { expect, test, type Page } from '@playwright/test';

function fixture(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing disposable Freelance fixture ${name}`);
  return value;
}

async function openDraft(page: Page, id: string) {
  const query = new URLSearchParams({ resourceType: 'PROJECT', recordId: id });
  await page.goto(`/freelance?${query}`);
  await page.getByRole('button', { name: 'Sửa bản nháp', exact: true }).click();
}

async function projectTitle(page: Page, id: string): Promise<string> {
  const response = await page.request.get(`/api/v1/freelance/projects/${id}/draft`);
  expect(response.status()).toBe(200);
  return (await response.json()).terms.title;
}

test.beforeEach(async ({ context }) => {
  const csrfResponse = await context.request.get('/api/v1/auth/csrf');
  expect(csrfResponse.ok()).toBe(true);
  const csrf = await csrfResponse.json();
  const response = await context.request.post('/api/v1/auth/login', {
    headers: { [csrf.headerName]: csrf.token },
    data: { email: 'coordinator@example.test', password: fixture('FREELANCE_PASSWORD') },
  });
  expect(response.status()).toBe(200);
});

test('saving an edited draft updates the API and survives opening the same project again', async ({ page }, info) => {
  const id = fixture('QA_SAVED_DRAFT_ID');
  const title = 'Browser draft saved and restored';
  await openDraft(page, id);
  await page.getByLabel('Tên dự án', { exact: true }).fill(title);
  const update = page.waitForResponse(response =>
    response.request().method() === 'PUT'
    && new URL(response.url()).pathname === `/api/v1/freelance/projects/${id}/draft`);
  await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  expect((await update).status()).toBe(200);
  expect(await projectTitle(page, id)).toBe(title);
  await openDraft(page, id);
  await expect(page.getByLabel('Tên dự án', { exact: true })).toHaveValue(title);
  await page.screenshot({ path: info.outputPath('persisted-draft.png') });
});

test('discarding a form through the confirmation leaves the stored title intact', async ({ page }, info) => {
  const id = fixture('QA_DISCARD_DRAFT_ID');
  await openDraft(page, id);
  const original = await projectTitle(page, id);
  await page.getByLabel('Tên dự án', { exact: true }).fill('Local unsaved draft');
  await page.getByRole('button', { name: 'Đóng biểu mẫu', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Bỏ nội dung đang nhập?', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sửa bản nháp', exact: true })).toBeVisible();
  expect(await projectTitle(page, id)).toBe(original);
  await openDraft(page, id);
  await expect(page.getByLabel('Tên dự án', { exact: true })).toHaveValue(original);
  await page.screenshot({ path: info.outputPath('discarded-edit.png') });
});
