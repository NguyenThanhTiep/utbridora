import { expect, test, type Page } from '@playwright/test';

async function mockAnonymous(page: Page) {
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'landing-ui-csrf' } });
    return route.fulfill({ status: 401, json: { error: 'SESSION_EXPIRED' } });
  });
}

for (const width of [390, 1440]) {
  test(`keeps the featured news below the navigation when scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockAnonymous(page);
    await page.goto('/mang-luoi-doi-tac');

    const ticker = page.locator('.ut-wave-ticker');
    for (const target of ['#quy-trinh', '#faq']) {
      await page.locator(target).evaluate(section => section.scrollIntoView());
      await expect.poll(() => ticker.evaluate(element => {
        const navigation = document.querySelector('.public-nav')!.getBoundingClientRect();
        return Math.abs(element.getBoundingClientRect().top - navigation.bottom);
      })).toBeLessThan(2);
      const tickerBox = (await ticker.boundingBox())!;
      expect((await page.locator(target).boundingBox())!.y).toBeGreaterThanOrEqual(tickerBox.y + tickerBox.height);
    }

    await page.mouse.move(width / 2, 650);
    await page.mouse.wheel(0, 20_000);
    await expect.poll(() => ticker.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const atBottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const topmost = document.elementFromPoint(innerWidth / 2, rect.top + rect.height / 2);
      return atBottom && element.contains(topmost);
    })).toBe(true);
  });
}

test('serves the V2 HTML directly and links to the real UTBridora screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reviewRequests: string[] = [];
  await page.route('**/api/v1/community-reviews', route => route.fulfill({ json: [] }));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/v1/community-reviews')) reviewRequests.push(path);
  });

  await page.goto('/?from=home#loi-ich');
  await expect(page).toHaveURL('/mang-luoi-doi-tac?from=home#loi-ich');
  await expect(page).toHaveTitle('Mạng lưới đối tác | UTBridora');
  await expect(page.locator('#public-title')).toHaveText(/Nền tảng kết nối.*và quản lý thực tập/);
  await expect(page.locator('.public-benefit')).toHaveCount(4);
  await expect(page.locator('.ut-flip-slot')).toHaveCount(4);
  await expect(page.locator('#public-navigation a[href="#loi-ich"]')).toHaveAttribute('aria-current', 'location');
  await expect(page.locator('#ut-clean-scenes img').first()).toHaveJSProperty('complete', true);
  expect(await page.locator('#ut-clean-scenes img').first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.public-nav-actions a[href="/dang-nhap"]')).toBeVisible();
  const registration = page.locator('#tong-quan a[href="/dang-ky-to-chuc"]');
  await expect(registration).toBeVisible();
  await expect(page.locator('#co-hoi a[href="/partners/discovery"]:visible')).toHaveCount(3);
  await expect(page.locator('#danh-gia .ur-note')).toHaveText('Chưa có đánh giá được công bố.');
  expect(reviewRequests).toEqual(['/api/v1/community-reviews']);

  await mockAnonymous(page);
  await registration.click();
  await expect(page).toHaveURL(/\/dang-ky-to-chuc$/);
  await expect(page.locator('.org-registration')).toBeVisible();
  await page.getByRole('link', { name: 'Về mạng lưới đối tác', exact: true }).click();
  await page.locator('.public-nav-actions a[href="/dang-nhap"]').click();
  await expect(page).toHaveURL(/\/dang-nhap$/);
});

test('replays the opening animation on reload and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const splash = page.locator('#ut-imperial-splash');
  await expect(splash).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(splash).toHaveCount(0);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(splash).toBeVisible();
  await expect(splash).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/ut-intro-running/);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(splash).toHaveCount(0);
});

test('opens and closes navigation on mobile and fits narrow viewports', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mang-luoi-doi-tac');
  const toggle = page.locator('.public-menu-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#public-navigation a[href="#faq"]').click();
  await expect(page).toHaveURL(/#faq$/);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

test('preserves the V2 article reader fallback, FAQ and assistant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/v1/public-articles', route => route.fulfill({ status: 503 }));
  await page.route('**/api/v1/public-assistant/chat', route => route.fulfill({ status: 503 }));
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/mang-luoi-doi-tac');
  await page.locator('[data-filter="hop-tac"]').click();
  await expect(page.locator('.portal-article:visible')).toHaveCount(1);
  await page.locator('.portal-article:visible .portal-read').click();
  const reader = page.locator('#portal-reader');
  await expect(reader).toBeVisible();
  await expect(reader.getByRole('heading')).toContainText('Đối thoại và kết nối');
  await reader.locator('#portal-next').click();
  await expect(reader.getByRole('heading')).toContainText('Gắn kiến thức');
  await page.keyboard.press('Escape');
  await expect(reader).toBeHidden();

  const questions = page.locator('#faq .faq-signature-item button');
  await questions.nth(1).click();
  await expect(questions.nth(1)).toHaveAttribute('aria-expanded', 'true');
  await expect(questions.first()).toHaveAttribute('aria-expanded', 'false');

  await page.locator('#ut-chat-launch').click();
  await page.locator('#ut-chat-topics').getByRole('button', { name: /Quy trình hợp tác/ }).click();
  await expect(page.locator('#ut-chat-log')).toContainText('Quy trình gồm 4 bước');
  expect(errors).toEqual([]);
});

test('paginates published reviews without repeating entries and adapts to screen width', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/v1/community-reviews', route => route.fulfill({ json: Array.from({ length: 7 }, (_, index) => ({
    audience: 'ENTERPRISE', publicName: 'Doanh nghiệp ' + (index + 1), rating: 5, message: 'Đánh giá ' + (index + 1),
  })) }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/mang-luoi-doi-tac#danh-gia');
  const section = page.locator('#danh-gia');
  const cards = section.locator('.ur-name');
  const next = section.getByRole('button', { name: 'Trang đánh giá tiếp theo' });
  const previous = section.getByRole('button', { name: 'Trang đánh giá trước' });
  await expect(cards).toHaveText(['Doanh nghiệp 1', 'Doanh nghiệp 2', 'Doanh nghiệp 3']);
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(cards).toHaveText(['Doanh nghiệp 4', 'Doanh nghiệp 5', 'Doanh nghiệp 6']);
  await next.click();
  await expect(cards).toHaveText(['Doanh nghiệp 7']);
  await expect(next).toBeDisabled();
  await expect(section.locator('.ur-range')).toHaveText('7 / 7 đánh giá');
  await page.setViewportSize({ width: 820, height: 850 });
  await previous.click();
  await expect(cards).toHaveText(['Doanh nghiệp 5', 'Doanh nghiệp 6']);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cards).toHaveText(['Doanh nghiệp 5']);
  await next.click();
  await expect(cards).toHaveText(['Doanh nghiệp 6']);
  expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test('returns from login and publishes a student review on the landing page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let signedIn = false;
  let published = false;
  const studentReview = { audience: 'STUDENT', publicName: 'Nguyễn Minh An', rating: 5, message: 'Góp ý từ sinh viên.' };
  const me = { userId: 'reviewer', email: 'reviewer@example.test', displayName: 'Sinh viên', memberships: [{ role: 'STUDENT' }] };
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'review-csrf' } });
    if (path.endsWith('/auth/login')) {
      signedIn = true;
      return route.fulfill({ json: me });
    }
    if (path.endsWith('/auth/me') && signedIn) return route.fulfill({ json: me });
    if (path.endsWith('/community-reviews')) return route.fulfill({ json: [
      { audience: 'ENTERPRISE', publicName: 'Công ty Minh Họa', rating: 4, message: 'Nội dung đã duyệt.' },
      ...(published ? [studentReview] : []),
    ] });
    if (path.endsWith('/community-reviews/mine') && signedIn) {
      if (route.request().method() === 'POST') {
        expect(route.request().headers()['x-csrf-token']).toBe('review-csrf');
        expect(route.request().postDataJSON()).toEqual({ audience: 'STUDENT', organizationId: null, rating: 5, message: 'Góp ý từ sinh viên.' });
        published = true;
        return route.fulfill({ status: 201, json: { status: 'PUBLISHED' } });
      }
      return route.fulfill({ json: {
        attributions: [{ audience: 'STUDENT', organizationId: null, publicName: 'Nguyễn Minh An' }],
        review: published ? { ...studentReview, status: 'PUBLISHED' } : null,
      } });
    }
    return route.fulfill({ status: 401, json: { error: 'SESSION_EXPIRED' } });
  });
  await page.goto('/mang-luoi-doi-tac#danh-gia');
  await expect(page.locator('.ur-track')).toContainText('Nội dung đã duyệt.');
  await expect(page.locator('.ur-track')).toContainText('Công ty Minh Họa');
  await page.locator('#ur-open').click();
  await page.getByRole('link', { name: 'Đăng nhập để đánh giá' }).click();
  await expect(page).toHaveURL('/dang-nhap?tiep-tuc=danh-gia');
  await page.getByLabel('Email', { exact: true }).fill(me.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Test-password-123!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL('/mang-luoi-doi-tac#danh-gia');
  const review = page.locator('#ur-dialog');
  await expect(review.locator('#ur-attribution-preview')).toContainText('Nguyễn Minh An');
  await expect(review.getByLabel('Gửi đánh giá với tư cách')).toBeHidden();
  await review.getByRole('button', { name: '5 sao' }).click();
  await review.getByLabel('Cảm nhận').fill('Góp ý từ sinh viên.');
  await review.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(review.locator('#ur-status')).toContainText('Đánh giá đã được công bố ngay');
  await page.reload();
  await expect(page.locator('.ur-track')).toContainText(studentReview.message);
  await page.locator('#ur-open').click();
  await expect(review.locator('#ur-status')).toContainText('Đánh giá của bạn đã được công bố');
});

test('a reviewer with two organizations sees the selected public name before sending', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const choices = [
    { audience: 'ENTERPRISE', organizationId: '11111111-1111-4111-8111-111111111111', publicName: 'Công ty Thứ Nhất' },
    { audience: 'ENTERPRISE', organizationId: '22222222-2222-4222-8222-222222222222', publicName: 'Công ty Thứ Hai' },
  ];
  await page.route('**/api/v1/community-reviews', route => route.fulfill({ json: [] }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'review-csrf' } }));
  await page.route('**/api/v1/community-reviews/mine', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { attributions: choices, review: null } });
    expect(route.request().postDataJSON()).toEqual({
      audience: 'ENTERPRISE', organizationId: choices[1].organizationId, rating: 5, message: 'Góp ý từ doanh nghiệp.',
    });
    return route.fulfill({ status: 201, json: { status: 'PUBLISHED' } });
  });
  await page.goto('/mang-luoi-doi-tac#danh-gia');
  await page.locator('#ur-open').click();
  const dialog = page.getByRole('dialog', { name: 'Chia sẻ trải nghiệm' });
  const choice = dialog.getByLabel('Gửi đánh giá với tư cách');
  await expect(choice).toHaveValue('');
  await choice.selectOption({ label: 'Doanh nghiệp · Công ty Thứ Hai' });
  await expect(dialog.locator('#ur-attribution-preview')).toContainText('Công ty Thứ Hai');
  await dialog.getByRole('button', { name: '5 sao' }).click();
  await dialog.getByLabel('Cảm nhận').fill('Góp ý từ doanh nghiệp.');
  await dialog.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(dialog.locator('#ur-status')).toContainText('Đánh giá đã được công bố ngay');
});

test('the admin queue submits the decision with the version shown to the reviewer', async ({ page }) => {
  const endpoint = '/api/v1/admin/community-reviews';
  const item = { id: '11111111-1111-4111-8111-111111111111', audience: 'STUDENT', publicName: 'Nguyễn Minh An', rating: 5, message: 'Nội dung đã công bố.', version: 1 };
  let hidden = false;
  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/auth/me/permissions')) {
      return route.fulfill({ json: [{ role: 'ADMIN', organizationId: null, permissions: ['organization:admin:review'] }] });
    }
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: {
      userId: 'moderator', email: 'moderator@example.test', displayName: 'Quản trị viên',
      memberships: [{ role: 'ADMIN', organizationId: null }],
    } });
    if (url.pathname.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'review-csrf' } });
    if (url.pathname === endpoint) {
      const visible = url.searchParams.get('status') === (hidden ? 'REJECTED' : 'PUBLISHED');
      return route.fulfill({ json: { items: visible ? [item] : [], hasNext: false } });
    }
    if (url.pathname === endpoint + '/' + item.id + '/decision') {
      expect(route.request().postDataJSON()).toEqual({ decision: 'HIDE', version: 1 });
      hidden = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto('/admin/community-reviews');
  const queue = page.getByRole('region', { name: 'Quản lý đánh giá cộng đồng' });
  await expect(queue).toContainText(item.message);
  await expect(queue).toContainText(item.publicName);
  await queue.getByRole('button', { name: 'Ẩn đánh giá' }).click();
  await expect(queue.getByText('Đã ẩn đánh giá khỏi trang công khai.')).toBeVisible();
  await expect(queue.getByText('Chưa có đánh giá nào khớp bộ lọc hiện tại.')).toBeVisible();
  await queue.getByLabel('Trạng thái').selectOption('REJECTED');
  await expect(queue.getByRole('button', { name: 'Hiện lại đánh giá' })).toBeVisible();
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
