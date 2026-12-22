import { expect, test, type BrowserContext } from '@playwright/test';

const manager = 'coordinator@example.test';
const decimalFee = '9999999999999999.99';
const titleWithUnicode = '🛠'.repeat(90);

function fixture(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing isolated fixture parameter ${key}`);
  return value;
}

async function signIn(context: BrowserContext) {
  const csrfResponse = await context.request.get('/api/v1/auth/csrf');
  expect(csrfResponse.ok()).toBe(true);
  const csrf = await csrfResponse.json();
  const response = await context.request.post('/api/v1/auth/login', {
    headers: { [csrf.headerName]: csrf.token },
    data: { email: manager, password: fixture('FREELANCE_PASSWORD') },
  });
  expect(response.status()).toBe(200);
}

function draftLink(id: string) {
  const query = new URLSearchParams({ resourceType: 'PROJECT', recordId: id });
  return `/freelance?${query}`;
}

test.beforeEach(async ({ context }) => signIn(context));

test('FREELANCE-01 browser preserves an API-valid Unicode project title', async ({ page }, info) => {
  await page.goto('/freelance');
  await page.getByRole('button', { name: /Dự án phụ trách/ }).click();
  await page.getByRole('button', { name: 'Tạo dự án', exact: true }).click();
  const field = page.getByLabel('Tên dự án', { exact: true });
  await field.focus();
  await page.keyboard.insertText(titleWithUnicode);
  const points = [...await field.inputValue()].length;
  await page.screenshot({ path: info.outputPath('unicode-project-title.png') });
  expect(points, 'A title accepted and stored by the API fits in the project title field').toBe(90);
});

test('FREELANCE-02 detail displays the exact decimal reference fee stored by the API', async ({ page, context }, info) => {
  const id = fixture('QA_FEE_ID');
  const reference = await context.request.get(`/api/v1/freelance/projects/${id}/draft`);
  expect(reference.status()).toBe(200);
  expect((await reference.json()).terms.referenceFee).toBe(decimalFee);
  await page.goto('/freelance');
  await page.getByRole('button', { name: /Dự án phụ trách/ }).click();
  const project = page.getByRole('button', { name: /QA exact reference fee/ });
  if (await project.count() === 0) {
    await page.getByRole('button', { name: 'Xem thêm dự án', exact: true }).click();
  }
  await project.click();
  const detail = page.locator('.fl-detail');
  await expect(detail.getByRole('heading', { name: 'QA exact reference fee', exact: true })).toBeVisible();
  const amount = detail.locator('.fl-facts').getByText('Thù lao tham khảo', { exact: true })
    .locator('..').locator('strong');
  await page.screenshot({ path: info.outputPath('reference-fee.png') });
  expect((await amount.innerText()).replace(/[^\d,]/g, '')).toBe('9999999999999999,99');
});

test('FREELANCE-03 refresh preserves the open page-two draft while it remains accessible', async ({ page, context }, info) => {
  const id = fixture('QA_SECOND_PAGE_ID');
  const title = fixture('QA_SECOND_PAGE_TITLE');
  const firstPage = await context.request.get('/api/v1/freelance/me/projects');
  expect(firstPage.status()).toBe(200);
  const first = await firstPage.json();
  expect(first.nextCursor).toBeTruthy();
  expect(first.content.some((project: { id: string }) => project.id === id)).toBe(false);
  await page.goto(draftLink(id));
  const heading = page.locator('.fl-detail').getByRole('heading', { name: title, exact: true });
  await expect(heading).toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse(result => result.request().method() === 'GET'
      && new URL(result.url()).pathname === '/api/v1/freelance/me/projects'),
    page.getByRole('button', { name: 'Tải lại', exact: true }).click(),
  ]);
  expect(response.status()).toBe(200);
  await expect(page.getByRole('button', { name: 'Tải lại', exact: true })).toBeEnabled();
  expect((await context.request.get(`/api/v1/freelance/projects/${id}/draft`)).status()).toBe(200);
  await page.screenshot({ path: info.outputPath('page-two-refresh.png') });
  await expect(heading, 'Refreshing an open draft must retain its detail while the draft remains accessible').toBeVisible({ timeout: 3500 });
});

test('FREELANCE-04 draft creation requires a project title', async ({ page }) => {
  await page.goto('/freelance');
  await page.getByRole('button', { name: /Dự án phụ trách/ }).click();
  await page.getByRole('button', { name: 'Tạo dự án', exact: true }).click();
  const field = page.getByLabel('Tên dự án', { exact: true });
  await expect(field).toHaveValue('');
  expect(await field.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
});
