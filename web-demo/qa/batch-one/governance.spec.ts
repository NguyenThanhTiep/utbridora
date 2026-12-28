import { expect, test } from '@playwright/test';
import { fixture, signIn } from './session';

test('G07 a stale decision cannot be submitted again from the reloaded reviewer view', async ({ page }, info) => {
  const data = fixture();
  await signIn(page, data.checker);
  await page.goto('/admin/sensitive-decisions/' + data.proposal);
  const reason = page.getByLabel('Lý do xác nhận / không chấp thuận', { exact: true });
  const confirm = page.getByRole('button', { name: 'Xác nhận và áp dụng quyết định', exact: true });
  await reason.fill('Synthetic reviewer confirmation');
  const [response] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/confirmation') && response.request().method() === 'POST'),
    confirm.click(),
  ]);
  expect(response.status()).toBe(409);
  expect((await response.json()).errorCode).toBe('REVIEW_SNAPSHOT_STALE');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Căn cứ đã thay đổi — lập đề nghị mới', exact: true })).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('G07-stale-after-reload.png') });
});

const staleHeading = 'Căn cứ đã thay đổi — lập đề nghị mới';
const proposedHeading = 'Chờ Admin thứ hai';
const confirmationButton = 'Xác nhận và áp dụng quyết định';

test('GOV02 opening a stale decision from the list hides confirmation', async ({ page }) => {
  await signIn(page, fixture().checker);
  await page.goto('/admin/sensitive-decisions');
  const card = page.locator('article').filter({ hasText: staleHeading }).first();
  await card.getByRole('button', { name: 'Mở đề nghị và căn cứ' }).click();
  await expect(page.getByRole('heading', { name: staleHeading })).toBeVisible();
  await expect(page.getByRole('button', { name: confirmationButton })).toHaveCount(0);
});

test('GOV03 a fresh decision offers confirmation controls and a stale decision does not', async ({ page }) => {
  const ids = fixture();
  await signIn(page, ids.checker);
  await page.goto('/admin/sensitive-decisions/' + ids.fresh);
  await expect(page.getByRole('heading', { name: proposedHeading })).toBeVisible();
  await expect(page.getByRole('button', { name: confirmationButton })).toBeDisabled();
  await page.getByLabel('Lý do xác nhận / không chấp thuận').fill('Synthetic independent decision');
  await expect(page.getByRole('button', { name: confirmationButton })).toBeEnabled();
  await page.goto('/admin/sensitive-decisions/' + ids.stale);
  await expect(page.getByRole('heading', { name: staleHeading })).toBeVisible();
  await expect(page.getByRole('button', { name: confirmationButton })).toHaveCount(0);
});

test('GOV04 navigation history restores the selected decision state', async ({ page }) => {
  const ids = fixture();
  await signIn(page, ids.checker);
  await page.goto('/admin/sensitive-decisions/' + ids.stale);
  await expect(page.getByRole('heading', { name: staleHeading })).toBeVisible();
  await page.goto('/admin/sensitive-decisions/' + ids.fresh);
  await expect(page.getByRole('heading', { name: proposedHeading })).toBeVisible();
  await expect(page.getByText(staleHeading, { exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: staleHeading })).toBeVisible();
  await expect(page.getByRole('button', { name: confirmationButton })).toHaveCount(0);
});

test('GOV05 list and detail agree on stale state after refresh', async ({ page }) => {
  const ids = fixture();
  await signIn(page, ids.checker);
  await page.goto('/admin/sensitive-decisions');
  await page.reload();
  const result = await page.request.get('/api/v1/admin/sensitive-decisions?size=100');
  expect(result.status()).toBe(200);
  const { content } = await result.json();
  expect(content.find((item: { id: string }) => item.id === ids.stale)?.state).toBe('STALE');
  await page.goto('/admin/sensitive-decisions/' + ids.stale);
  await expect(page.getByRole('heading', { name: staleHeading })).toBeVisible();
});