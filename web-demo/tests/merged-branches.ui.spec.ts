import {expect, test, type Page} from '@playwright/test';
import {openWorkspacePage} from './helpers/workspace';

// Combined shell coverage: fixtures exercise navigation, never grant server authority.
async function session(page: Page, role: 'ADMIN'|'STUDENT', review = true) {
  const reads: string[] = [];
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    reads.push(path);
    const organizationId = role === 'ADMIN' ? null : '11111111-1111-4111-8111-111111111111';
    if (path === '/auth/me') return route.fulfill({json: {userId: 'merge-viewer', displayName: 'Merge tester', email: 'merge@example.test', memberships: [{role, organizationId}]}});
    if (path === '/auth/me/permissions') return route.fulfill({json: [{role, organizationId, permissions: role === 'ADMIN' ? (review ? ['organization:admin:review'] : []) : ['student_profile:self:read']}]});
    if (path === '/auth/csrf') return route.fulfill({json: {headerName: 'X-CSRF-TOKEN', token: 'merge-fixture'}});
    if (path === '/admin/community-reviews') return route.fulfill({json: {items: [], hasNext: false}});
    if (path === '/admin/public-articles') return route.fulfill({json: []});
    if (path === '/screening/status' || path === '/freelance/status') return route.fulfill({json: {enabled: false}});
    if (path === '/partner-discovery/eligibility') return route.fulfill({json: {eligible: false}});
    if (path === '/organization-mandates') return route.fulfill({json: {content: [], totalElements: 0, totalPages: 0, page: 0, size: 100}});
    return route.fulfill({status: 404, json: {errorCode: 'NOT_FOUND'}});
  });
  await page.goto('/tai-khoan');
  await expect(page.locator('.workspace')).toBeVisible();
  return reads;
}

for (const [width, height] of [[1280,800],[1440,900],[1920,1080]]) {
  test(`admin moderation and direct workspace links retain the role shell at ${width}`, async ({page}) => {
    await page.setViewportSize({width, height});
    const reads = await session(page, 'ADMIN');
    for (const [title, path] of [['Đánh giá cộng đồng','/admin/community-reviews'],['Tin tức và hoạt động','/admin/articles']]) {
      await openWorkspacePage(page, title);
      await expect(page).toHaveURL(new RegExp(path+'$'));
      await expect(page.locator('#main-content')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    // Admin keeps moderation in its menu; existing direct module links still
    // resolve inside the same shell and read their normal feature status.
    const sidebar = page.getByRole('navigation', {name: 'Điều hướng chính'});
    for (const [title, path] of [['Tuyển chọn','/tuyen-chon'],['Freelance','/freelance']]) {
      await expect(sidebar.getByRole('button', {name: title, exact: true})).toHaveCount(0);
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(path+'$'));
      await expect(page.locator('#main-content')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    expect(reads).toContain('/admin/community-reviews');
    expect(reads).toContain('/admin/public-articles');
    expect(reads).toContain('/screening/status');
    expect(reads).toContain('/freelance/status');
    await expect(page.getByRole('navigation', {name: 'Điều hướng chính'})).toHaveCount(1);
  });
}

for (const role of ['ADMIN','STUDENT'] as const) test(`moderation entry requires explicit global review permission for ${role}`, async ({page}) => {
  const reads = await session(page, role, false);
  await page.goto('/admin/community-reviews');
  await expect(page.locator('.workspace')).toBeVisible();
  await expect(page.locator('#main-content')).not.toContainText('Lọc đánh giá');
  expect(reads).not.toContain('/admin/community-reviews');
  expect(reads).not.toContain('/admin/public-articles');
});
