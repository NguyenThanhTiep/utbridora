import { expect, test, type Page } from '@playwright/test';
import { fixture, signIn } from './session';

type Listing = { page: number; totalElements: number; items: { organizationId: string; legalName: string; organizationType: string }[] };

const nameField = (page: Page) => page.getByPlaceholder('Tên trường hoặc doanh nghiệp');
const queryButton = (page: Page) => page.getByRole('button', { name: 'Tìm đối tác', exact: true });
const resetButton = (page: Page) => page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).first();

async function listingAfter(page: Page, action: () => Promise<unknown>) {
  const [response] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/partner-discovery'),
    action(),
  ]);
  expect(response.status()).toBe(200);
  const listing: Listing = await response.json();
  await expect(page.getByRole('region', { name: 'Kết quả tìm đối tác' })).toHaveAttribute('aria-busy', 'false');
  return { listing, query: new URL(response.url()).searchParams };
}

async function matchCards(page: Page, listing: Listing) {
  await expect(page.locator('.partner-directory-card h2')).toHaveText(listing.items.map(item => item.legalName));
  await expect(page.locator('.partner-count')).toContainText(`trên ${listing.totalElements} đối tác`);
}

async function search(page: Page, text: string) {
  await nameField(page).fill(text);
  return listingAfter(page, () => queryButton(page).click());
}

test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, fixture()["viewer" + info.title.split(" ")[0]]);
  await listingAfter(page, () => page.goto('/partners/discovery'));
});

test('D01 combined filter resets the current page and matches the actual API', async ({ page }, info) => {
  await search(page, fixture().prefix);
  const next = await listingAfter(page, () => page.getByRole('button', { name: 'Trang 2', exact: true }).click());
  expect(next.listing.page).toBe(1);
  await page.getByRole('checkbox', { name: /^Doanh nghiệp/ }).check();
  const filtered = await listingAfter(page, () => queryButton(page).click());
  expect(filtered.query.get('page')).toBe('0');
  expect(filtered.query.get('name')).toBe(fixture().prefix);
  expect(filtered.query.get('organizationType')).toBe('ENTERPRISE');
  expect(filtered.listing.totalElements).toBe(14);
  await matchCards(page, filtered.listing);
  await page.screenshot({ path: info.outputPath('D01-filters-reset-page.png') });
});

test('D02 two pages of the same filter contain distinct organization IDs', async ({ page }) => {
  const first = await search(page, fixture().prefix);
  await matchCards(page, first.listing);
  const second = await listingAfter(page, () => page.getByRole('button', { name: 'Trang 2', exact: true }).click());
  await matchCards(page, second.listing);
  expect(second.query.get('name')).toBe(fixture().prefix);
  const ids = [...first.listing.items, ...second.listing.items].map(item => item.organizationId);
  expect(ids).toHaveLength(28);
  expect(new Set(ids).size).toBe(ids.length);
});

test('D03 clearing a no-result filter restores the default page', async ({ page }) => {
  const none = await search(page, 'No match QA ' + fixture().prefix);
  expect(none.listing.totalElements).toBe(0);
  await expect(page.getByRole('heading', { name: 'Chưa tìm thấy đối tác phù hợp bộ lọc' })).toBeVisible();
  const reset = await listingAfter(page, () => resetButton(page).click());
  expect(reset.query.get('name')).toBeNull();
  expect(reset.listing.page).toBe(0);
  expect(reset.listing.totalElements).toBeGreaterThanOrEqual(28);
  await matchCards(page, reset.listing);
});

test('D04 a late discovery response cannot replace criteria applied after reset', async ({ page }) => {
  await search(page, fixture().prefix);
  const oldQuery = fixture().prefix + ' 00';
  const currentQuery = fixture().prefix + ' 01';
  let release!: () => void;
  let backendReady!: () => void;
  let oldCompleted!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { backendReady = resolve; });
  const delivered = new Promise<void>(resolve => { oldCompleted = resolve; });
  await page.route(url => url.pathname === '/api/v1/partner-discovery' && url.searchParams.get('name') === oldQuery, async route => {
    const response = await route.fetch();
    backendReady();
    await hold;
    try {
      await route.fulfill({ response });
    } finally {
      oldCompleted();
    }
  });
  try {
    await nameField(page).fill(oldQuery);
    await queryButton(page).click();
    await started;
    await listingAfter(page, () => resetButton(page).click());
    const current = await search(page, currentQuery);
    expect(current.listing.items.map(item => item.legalName)).toEqual([currentQuery]);
    release();
    await delivered;
    await matchCards(page, current.listing);
  } finally {
    release();
  }
});

test('D05 replacing the organization type preserves the search term', async ({ page }) => {
  await search(page, fixture().prefix);
  const enterprise = page.getByRole('checkbox', { name: /^Doanh nghiệp/ });
  await enterprise.check();
  const before = await listingAfter(page, () => queryButton(page).click());
  expect(before.listing.items.every(item => item.organizationType === 'ENTERPRISE')).toBe(true);
  await enterprise.uncheck();
  await page.getByRole('checkbox', { name: /^Nhà trường/ }).check();
  const after = await listingAfter(page, () => queryButton(page).click());
  expect(after.query.get('name')).toBe(fixture().prefix);
  expect(after.query.get('organizationType')).toBe('UNIVERSITY');
  expect(after.listing.totalElements).toBe(14);
  expect(after.listing.items.every(item => item.organizationType === 'UNIVERSITY')).toBe(true);
  await matchCards(page, after.listing);
});