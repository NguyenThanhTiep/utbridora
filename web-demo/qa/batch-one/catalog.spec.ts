import { expect, test } from '@playwright/test';
import { fixture, signIn } from './session';

test('C01 catalog saved in the school editor survives a reload', async ({ page }, info) => {
  const data = fixture();
  await signIn(page, data.owner);
  await page.goto('/school/setup/terms/' + data.draftTerm);
  await page.getByRole('button', { name: 'Thêm mục', exact: true }).click();
  await page.getByLabel('Mã danh mục 1', { exact: true }).fill('QA-BROWSER');
  await page.getByLabel('Tên danh mục 1', { exact: true }).fill('QA browser catalog');
  const [saved] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/academic-catalog') && response.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Lưu danh mục', exact: true }).click(),
  ]);
  expect(saved.status()).toBe(200);
  await expect(page.getByText('Đã lưu phiên bản danh mục.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Mã danh mục 1', { exact: true })).toHaveValue('QA-BROWSER');
  await expect(page.getByLabel('Tên danh mục 1', { exact: true })).toHaveValue('QA browser catalog');
  await page.screenshot({ path: info.outputPath('C01-catalog-reload.png') });
});

test('C02 the student major picker reflects the selected academic term', async ({ page }, info) => {
  const data = fixture();
  await signIn(page, data.student);
  await page.goto('/ho-so');
  const term = page.getByRole('combobox', { name: 'Học kỳ', exact: true });
  const major = page.getByRole('combobox', { name: 'Ngành đào tạo', exact: true });
  const create = page.getByRole('button', { name: 'Tạo hồ sơ', exact: true });
  for (const [id, own, other] of [[data.firstTerm, 'FIRST', 'SECOND'], [data.secondTerm, 'SECOND', 'FIRST']]) {
    const [profile] = await Promise.all([
      page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname === '/api/v1/students/me/profile' && url.searchParams.get('termId') === id;
      }),
      term.selectOption(id),
    ]);
    expect([200, 404]).toContain(profile.status());
    if (profile.status() === 404) await create.click();
    await expect(major.locator(`option[value="${own}"]`)).toHaveText(`QA ${own} (${own})`);
    await expect(major.locator(`option[value="${other}"]`)).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`C02-picker-${own}.png`) });
  }
});

test('C05 an untouched term reloads with an empty catalog editor', async ({ page }) => {
  const data = fixture();
  await signIn(page, data.owner);
  const path = '/school/setup/terms/' + data.emptyTerm;
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().includes(data.emptyTerm + '/academic-catalog') && r.request().method() === 'GET'),
    page.goto(path),
  ]);
  expect(response.status()).toBe(200);
  expect((await response.json()).entries).toEqual([]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Danh mục học vụ' })).toBeVisible();
  await expect(page.getByLabel('Mã danh mục 1')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lưu danh mục', exact: true })).toBeDisabled();
});