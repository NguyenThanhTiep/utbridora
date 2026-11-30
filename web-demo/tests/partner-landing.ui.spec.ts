import { expect, test, type Page } from '@playwright/test';

async function mockAnonymous(page: Page) {
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'landing-ui-csrf' } });
    return route.fulfill({ status: 401, json: { error: 'SESSION_EXPIRED' } });
  });
}

test('public landing exposes the real routes, four benefits and four truthful cooperation steps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const apiRequests: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/')) apiRequests.push(request.url()); });
  await page.goto('/mang-luoi-doi-tac');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mạng lưới đối tácNhà trường – Doanh nghiệp');
  const nav = page.getByRole('navigation', { name: 'Điều hướng mạng lưới' });
  await expect(nav.getByRole('link')).toHaveCount(5);
  await expect(nav.getByRole('link', { name: 'Mạng lưới đối tác' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Khám phá đối tác' })).toHaveAttribute('href', '/partners/discovery');
  for (const link of await page.getByRole('link', { name: /Đăng nhập/ }).all()) await expect(link).toHaveAttribute('href', '/dang-nhap');
  for (const link of await page.getByRole('link', { name: /Đăng ký/ }).all()) await expect(link).toHaveAttribute('href', '/dang-ky-to-chuc');
  await expect(page.locator('.public-benefit')).toHaveCount(4);
  await expect(page.locator('.public-steps li')).toHaveCount(4);
  await expect(page.getByText('Quyền đại diện, xác minh theo trường và duyệt hợp tác được xét riêng.')).toBeVisible();
  const artwork = page.locator('.public-hero-artwork');
  await expect(artwork).toBeVisible();
  await expect.poll(() => artwork.evaluate(image => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0)).toBe(true);
  await artwork.evaluate(image => (image as HTMLImageElement).decode());
  await expect(page.locator('.partner-public img')).toHaveCount(1);
  await expect(page.locator('.public-cta')).toHaveCSS('background-image', /partner-campus/);
  expect(apiRequests).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'test-results/partner-landing-1440.png', fullPage: true, animations: 'disabled' });
  await nav.getByRole('link', { name: 'Quy trình hợp tác' }).click();
  await expect(page).toHaveURL(/#quy-trinh$/);
  await expect(page.getByRole('heading', { name: 'Quy trình hợp tác trên UT.Bridora' })).toBeInViewport();
});

test('the clicked navigation item receives the only active highlight', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/mang-luoi-doi-tac');
  const nav = page.getByRole('navigation', { name: 'Điều hướng mạng lưới' });
  for (const label of ['Tổng quan', 'Vì sao tham gia', 'Quy trình hợp tác']) {
    const link = nav.getByRole('link', { name: label, exact: true });
    await link.click();
    await page.mouse.move(0, 0);
    await expect(link).toHaveAttribute('aria-current', 'location');
    await expect(link).toHaveCSS('background-color', 'rgb(11, 146, 124)');
    await expect(nav.locator('a[aria-current]')).toHaveCount(1);
    await expect(nav.getByRole('link', { name: 'Mạng lưới đối tác', exact: true })).not.toHaveAttribute('aria-current');
  }
});

test('clicked desktop navigation stays highlighted across smooth scroll at laptop and desktop heights', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const viewport of [{ width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/mang-luoi-doi-tac');
    const nav = page.getByRole('navigation', { name: 'Điều hướng mạng lưới' });
    for (const [label, expectedCurrent] of [['Tổng quan', 'location'], ['Vì sao tham gia', 'location'], ['Mạng lưới đối tác', 'page'], ['Quy trình hợp tác', 'location']] as const) {
      const link = nav.getByRole('link', { name: label, exact: true });
      await link.click();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(700);
      await expect(link).toHaveAttribute('aria-current', expectedCurrent);
      await expect(link).toHaveCSS('background-color', 'rgb(11, 146, 124)');
      await expect(nav.locator('a[aria-current]')).toHaveCount(1);
    }
  }
});

test('navigation restores the selected section from direct links and browser history', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/mang-luoi-doi-tac#loi-ich');
  const nav = page.getByRole('navigation', { name: 'Điều hướng mạng lưới' });
  const benefits = nav.getByRole('link', { name: 'Vì sao tham gia', exact: true });
  const process = nav.getByRole('link', { name: 'Quy trình hợp tác', exact: true });
  await expect(benefits).toHaveAttribute('aria-current', 'location');
  await process.click();
  await expect(process).toHaveAttribute('aria-current', 'location');
  await page.goBack();
  await expect(benefits).toHaveAttribute('aria-current', 'location');
  await page.goForward();
  await expect(process).toHaveAttribute('aria-current', 'location');
  await page.reload();
  await expect(process).toHaveAttribute('aria-current', 'location');
  await expect(nav.locator('a[aria-current]')).toHaveCount(1);
});

test('manual scrolling updates the active section without changing its link targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/mang-luoi-doi-tac');
  const nav = page.locator('#public-navigation');
  await page.evaluate(() => window.scrollTo(0, document.getElementById('loi-ich')!.getBoundingClientRect().top + window.scrollY));
  await expect(nav.getByRole('link', { name: 'Vì sao tham gia', exact: true, includeHidden: true })).toHaveAttribute('aria-current', 'location');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(nav.getByRole('link', { name: 'Quy trình hợp tác', exact: true, includeHidden: true })).toHaveAttribute('aria-current', 'location');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(nav.getByRole('link', { name: 'Tổng quan', exact: true, includeHidden: true })).toHaveAttribute('aria-current', 'location');
  await expect(nav.getByRole('link', { name: 'Khám phá đối tác', exact: true, includeHidden: true })).toHaveAttribute('href', '/partners/discovery');
  await expect(nav.locator('a[aria-current]')).toHaveCount(1);
});

test('mobile navigation is keyboard accessible and the entire landing fits 320px and 390px widths', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/mang-luoi-doi-tac');
    const toggle = page.getByRole('button', { name: 'Điều hướng mạng lưới' });
    const nav = page.getByRole('navigation', { name: 'Điều hướng mạng lưới' });
    await expect(nav).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.getByRole('link')).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(nav).toBeHidden();
    await toggle.click();
    await nav.getByRole('link', { name: 'Vì sao tham gia' }).click();
    await expect(page).toHaveURL(/#loi-ich$/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#public-navigation a[href="#loi-ich"]')).toHaveAttribute('aria-current', 'location');
    await expect(page.getByRole('heading', { name: 'Vì sao nên tham gia mạng lưới đối tác?' })).toBeInViewport();
    await page.screenshot({ path: `test-results/partner-landing-${width}.png`, fullPage: true, animations: 'disabled' });
  }
});

test('illustration animates gently and stops all decorative motion when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/mang-luoi-doi-tac');
  await expect(page.locator('.public-network-node').first()).toHaveCSS('animation-name', 'public-partner-float');
  await expect(page.locator('.public-bubble').first()).toHaveCSS('animation-name', 'public-partner-bubble');
  await expect(page.locator('.public-network-ring')).toHaveCSS('animation-name', 'public-partner-orbit-reverse');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.public-network-node').first()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.public-network-orbit')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.public-bubbles')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Đăng ký tham gia miễn phí' })).toBeVisible();
});

test('scroll reveals content once and CTA motion responds to keyboard focus and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/mang-luoi-doi-tac');
  const cta = page.locator('.public-cta');
  await expect(cta).not.toBeInViewport();
  await expect(cta).not.toHaveClass(/is-revealed/);
  await cta.scrollIntoViewIfNeeded();
  await expect(cta).toHaveClass(/is-revealed/);
  await expect(cta).toHaveCSS('animation-name', 'public-partner-reveal');
  const registration = page.getByRole('link', { name: 'Đăng ký tham gia miễn phí', exact: true });
  await page.keyboard.press('Tab');
  await registration.focus();
  await expect(registration).toBeFocused();
  await expect.poll(() => registration.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('public-partner-sweep');
  await expect.poll(() => page.locator('.public-network-node').evaluate(element => getComputedStyle(element, '::before').animationName)).toBe('public-partner-ripple');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(cta).not.toHaveClass(/is-revealed/);
  await expect(cta).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.public-hero-artwork')).toHaveCSS('animation-name', 'none');
  await expect.poll(() => registration.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('none');
  await expect.poll(() => page.locator('.public-network-node').evaluate(element => getComputedStyle(element, '::before').animationName)).toBe('none');
  await expect(registration).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('all content and registration links stay usable when the reveal observer is unavailable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'IntersectionObserver', { value: undefined, configurable: true }));
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/mang-luoi-doi-tac');
  await expect(page.locator('.public-benefit').first()).toHaveCSS('opacity', '1');
  const cta = page.locator('.public-cta');
  await cta.scrollIntoViewIfNeeded();
  await expect(cta).toBeVisible();
  await expect(cta).toHaveCSS('opacity', '1');
  await expect(cta.getByRole('link', { name: 'Đăng ký miễn phí', exact: true })).toHaveAttribute('href', '/dang-ky-to-chuc');
  expect(errors).toEqual([]);
});

test('login partner links animate on hover and keyboard focus, preserve their size, and stop for reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mockAnonymous(page);
  await page.goto('/dang-nhap');
  const links = [page.getByRole('link', { name: 'Tìm hiểu mạng lưới đối tác' }), page.getByRole('link', { name: 'Đăng ký trường / doanh nghiệp' })];
  await expect(page.locator('.auth-form')).toHaveCSS('transform', 'none');
  for (const link of links) {
    await expect.poll(() => link.evaluate(element => getComputedStyle(element, '::before').animationName)).toBe('auth-nav-sheen');
    const before = (await link.boundingBox())!;
    await link.hover();
    await expect.poll(() => link.evaluate(element => getComputedStyle(element, '::before').animationName)).toBe('auth-button-sheen');
    const after = (await link.boundingBox())!;
    expect(after.width).toBeCloseTo(before.width, 1);
    expect(after.height).toBeCloseTo(before.height, 1);
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    await link.focus();
    await expect(link).toBeFocused();
    await expect.poll(() => link.evaluate(element => getComputedStyle(element, '::before').animationName)).toBe('auth-button-sheen');
    await page.keyboard.press('Escape');
    await link.evaluate(element => (element as HTMLElement).blur());
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const link of links) {
    await link.hover();
    await expect(link).toHaveCSS('animation-name', 'none');
    await expect(link).toHaveCSS('transform', 'none');
    await expect.poll(() => link.evaluate(element => getComputedStyle(element, '::before').animationName)).toBe('none');
  }
  await expect(links[0]).toHaveAttribute('href', '/mang-luoi-doi-tac');
  await expect(links[1]).toHaveAttribute('href', '/dang-ky-to-chuc');
});

test('login navigation stays inside the card without overlap or laptop scrolling and is absent from password recovery', async ({ page }) => {
  await mockAnonymous(page);
  await page.goto('/dang-nhap');
  const network = page.getByRole('link', { name: 'Tìm hiểu mạng lưới đối tác' });
  const registration = page.getByRole('link', { name: 'Đăng ký trường / doanh nghiệp' });
  await expect(network).toHaveAttribute('href', '/mang-luoi-doi-tac');
  await expect(registration).toHaveAttribute('href', '/dang-ky-to-chuc');
  for (const [width, height] of [[1440, 900], [1280, 600], [1024, 600], [390, 844], [320, 740]]) {
    await page.setViewportSize({ width, height });
    await expect(network).toBeVisible();
    await expect(registration).toBeVisible();
    const pill = (await network.boundingBox())!;
    const icon = (await page.locator('.auth-form-icon').boundingBox())!;
    expect(pill.x + pill.width <= icon.x || pill.y >= icon.y + icon.height).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (width > 700) {
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1);
      const bounds = (await registration.boundingBox())!;
      expect(bounds.y + bounds.height).toBeLessThan(height);
    }
    await page.screenshot({ path: `test-results/partner-login-${width}x${height}.png`, fullPage: true, animations: 'disabled' });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  await expect(page.getByRole('heading', { name: 'Quên mật khẩu', exact: true })).toBeVisible();
  await expect(network).toHaveCount(0);
  await expect(registration).toHaveCount(0);
});
