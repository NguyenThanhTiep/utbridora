import { expect, test, type Page } from '@playwright/test';
import { fixture, signIn } from './session';

const title = 'QA notice Alice one';
const bell = (page: Page) => page.getByRole('button', { name: 'Mở trung tâm thông báo', exact: true });
const hub = (page: Page) => page.getByRole('dialog', { name: 'Trung tâm thông báo' });
const readAll = (page: Page) => hub(page).getByRole('button', { name: 'Đánh dấu tất cả đã đọc' });

async function open(page: Page, user?: string) {
  if (user) {
    await signIn(page, user);
    await page.goto('/tai-khoan');
  } else {
    await page.reload();
  }
  await bell(page).click();
}

async function checkCount(page: Page, count: number) {
  await expect(hub(page).getByText(`${count} thông báo chưa đọc`, { exact: true })).toBeVisible();
  const response = await page.request.get('/api/v1/notification-center/count');
  expect(response.status()).toBe(200);
  expect((await response.json()).unreadCount).toBe(count);
  // The modal makes the underlying button inert. Check the badge value directly.
  const badge = page.locator('.navigation-notifications .notification-hub-count');
  if (count) await expect(badge).toHaveAttribute('aria-label', `${count} thông báo chưa đọc`);
  else await expect(badge).toHaveCount(0);
}

test('N01 read-all in a second browser session clears the first session after reload', async ({ page, browser }, info) => {
  const other = await browser.newContext();
  try {
    await open(page, fixture().alice1);
    await checkCount(page, 2);
    await hub(page).getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('unread');
    const second = await other.newPage();
    await open(second, fixture().alice1);
    await readAll(second).click();
    await checkCount(second, 0);
    await open(page);
    await hub(page).getByRole('combobox', { name: 'Trạng thái', exact: true }).selectOption('unread');
    await expect(hub(page).getByText('Chưa có thông báo phù hợp với bộ lọc.')).toBeVisible();
    await checkCount(page, 0);
    await page.screenshot({ path: info.outputPath('N01-two-sessions.png') });
  } finally {
    await other.close();
  }
});

test('N02 reading one notice moves only that notice between filters', async ({ page, browser }) => {
  const other = await browser.newContext();
  try {
    await open(page, fixture().alice2);
    const second = await other.newPage();
    await open(second, fixture().alice2);
    const item = hub(page).locator('li').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    await item.getByRole('button', { name: 'Đánh dấu đã đọc', exact: true }).click();
    await checkCount(page, 1);
    await open(second);
    const filter = hub(second).getByRole('combobox', { name: 'Trạng thái', exact: true });
    await filter.selectOption('read');
    await expect(hub(second).getByRole('heading', { name: title, exact: true })).toBeVisible();
    await filter.selectOption('unread');
    await expect(hub(second).getByRole('heading', { name: 'QA notice Alice two', exact: true })).toBeVisible();
    await expect(hub(second).getByRole('heading', { name: title, exact: true })).toHaveCount(0);
    await checkCount(second, 1);
  } finally {
    await other.close();
  }
});

test('N03 read-all does not affect the other account UI', async ({ page, browser }) => {
  const other = await browser.newContext();
  try {
    await open(page, fixture().alice3);
    await readAll(page).click();
    await checkCount(page, 0);
    const bob = await other.newPage();
    await open(bob, fixture().bob);
    await expect(hub(bob).getByRole('heading', { name: 'QA notice Bob one', exact: true })).toBeVisible();
    await expect(hub(bob).getByRole('heading', { name: title, exact: true })).toHaveCount(0);
    await checkCount(bob, 1);
  } finally {
    await other.close();
  }
});

test('N04 a repeated read-all leaves a stable empty unread inbox', async ({ page }) => {
  await open(page, fixture().alice4);
  await readAll(page).click();
  await checkCount(page, 0);
  const csrf = await (await page.request.get('/api/v1/auth/csrf')).json();
  const response = await page.request.post('/api/v1/notification-center/read-all', { headers: { [csrf.headerName]: csrf.token } });
  expect(response.status()).toBe(200);
  await open(page);
  await checkCount(page, 0);
  await expect(readAll(page)).toBeDisabled();
  await expect(hub(page).locator('li')).toHaveCount(2);
});

test('N05 marking one category read keeps the other category while updating the total', async ({ page }) => {
  await open(page, fixture().alice5);
  await checkCount(page, 3);
  const category = hub(page).getByRole('combobox', { name: 'Loại thông báo' });
  await category.selectOption('network');
  const row = hub(page).getByRole('listitem').filter({ hasText: 'QA category target' });
  await row.getByRole('button', { name: 'Đánh dấu đã đọc' }).click();
  await checkCount(page, 2);
  await category.selectOption('tasks');
  await expect(hub(page).getByRole('heading', { name: 'QA task untouched' })).toBeVisible();
  await expect(hub(page).getByRole('button', { name: 'Đánh dấu đã đọc' })).toHaveCount(1);
  await expect(row).toHaveCount(0);
});