import { expect, test, type Page } from '@playwright/test';

async function mockSession(page: Page, signedIn = false) {
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/csrf')) return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'registration-ui-csrf' } });
    if (path.endsWith('/auth/me/permissions')) return route.fulfill({ json: [] });
    if (path.endsWith('/auth/me')) return signedIn
      ? route.fulfill({ json: { userId: '00000000-0000-4000-8000-000000000123', email: 'existing@example.test', displayName: 'Existing Applicant', memberships: [] } })
      : route.fulfill({ status: 401, json: { error: 'SESSION_EXPIRED' } });
    return route.fulfill({ status: 404, json: { error: 'RESOURCE_NOT_FOUND' } });
  });
}

test('registration uses the partner artwork and readable form without horizontal overflow on desktop and phones', async ({ page }) => {
  await mockSession(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dang-ky-to-chuc');
  await expect(page.getByRole('heading', { level: 1, name: 'Đăng ký tổ chức', exact: true })).toBeVisible();
  const heroPhoto = page.locator('.reg-photo-cinema .rpc-photo');
  await expect(heroPhoto).toBeVisible();
  await expect.poll(() => heroPhoto.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Về mạng lưới đối tác', exact: true })).toHaveAttribute('href', '/mang-luoi-doi-tac');
  for (const [width, height] of [[1440, 900], [1024, 600], [768, 1024], [390, 844], [320, 740]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gửi hướng dẫn qua email', exact: true })).toBeEnabled();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `test-results/organization-registration-${width}.png`, fullPage: true });
  }
});

test('registration preserves the email API payload, native validation and pending/success states', async ({ page }) => {
  await mockSession(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const bodies: unknown[] = [];
  await page.route('**/api/v1/onboarding/registrations', async route => {
    bodies.push(route.request().postDataJSON());
    await pending;
    await route.fulfill({ json: { message: 'Nếu email phù hợp, hướng dẫn đã được gửi đến hộp thư của bạn.' } });
  });
  await page.goto('/dang-ky-to-chuc');
  const email = page.getByLabel('Email', { exact: true });
  const submit = page.getByRole('button', { name: 'Gửi hướng dẫn qua email', exact: true });
  await email.fill('khong-phai-email');
  await submit.click();
  expect(bodies).toEqual([]);
  await email.fill('applicant@example.test');
  await submit.click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies).toEqual([{ email: 'applicant@example.test' }]);
  await expect(page.getByRole('button', { name: 'Đang xử lý…', exact: true })).toBeDisabled();
  await expect(email).toBeDisabled();
  release();
  await expect(page.locator('.org-registration-card [role="status"]')).toContainText('hướng dẫn');
  await expect(page.getByRole('form', { name: 'Biểu mẫu đăng ký tổ chức' })).toHaveCount(0);
  await expect(page).toHaveURL(/\/dang-ky-to-chuc$/);
  await expect(page.getByRole('link', { name: 'Đăng nhập', exact: true })).toHaveAttribute('href', '/dang-nhap');
});

test('registration retains the entered email and allows retry after a server failure', async ({ page }) => {
  await mockSession(page);
  let attempts = 0;
  await page.route('**/api/v1/onboarding/registrations', route => ++attempts === 1
    ? route.fulfill({ status: 429, headers: { 'Retry-After': '10' }, json: { errorCode: 'RATE_LIMITED' } })
    : route.fulfill({ json: { message: 'Hướng dẫn đã được gửi.' } }));
  await page.goto('/dang-ky-to-chuc');
  const email = page.getByLabel('Email', { exact: true });
  await email.fill('retry@example.test');
  await page.getByRole('button', { name: 'Gửi hướng dẫn qua email', exact: true }).click();
  await expect(page.locator('.org-registration-card [role="alert"]')).toContainText('10 giây');
  await expect(email).toHaveValue('retry@example.test');
  await expect(email).toBeEnabled();
  await page.getByRole('button', { name: 'Gửi hướng dẫn qua email', exact: true }).click();
  await expect(page.locator('.org-registration-card [role="status"]')).toContainText('Hướng dẫn');
  expect(attempts).toBe(2);
});

test('email verification keeps its token private and sends the original name/password payload', async ({ page }) => {
  await mockSession(page);
  const token = 'v'.repeat(43);
  let body: unknown;
  await page.route('**/api/v1/onboarding/email-verifications/accept', async route => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { message: 'Email đã được xác thực.' } });
  });
  await page.goto('/xac-thuc-email-to-chuc#token=' + token);
  await expect(page.getByRole('heading', { name: 'Xác thực email tổ chức', exact: true })).toBeVisible();
  expect(page.url()).not.toContain(token);
  for (const [width, height] of [[1440, 900], [390, 844], [320, 740]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Họ tên', { exact: true }).fill('Người đăng ký');
  const pwInput = page.getByLabel('Mật khẩu', { exact: true });
  const confirmInput = page.getByLabel('Xác nhận mật khẩu', { exact: true });
  await pwInput.fill('Organization-Password-2026');
  await expect(pwInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Hiện mật khẩu', exact: true }).click();
  await expect(pwInput).toHaveAttribute('type', 'text');
  await expect(page.getByRole('button', { name: 'Ẩn mật khẩu', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Ẩn mật khẩu', exact: true }).click();
  await expect(pwInput).toHaveAttribute('type', 'password');

  await confirmInput.fill('Wrong-Confirm-Password-2026');
  await page.getByRole('button', { name: 'Hiện mật khẩu xác nhận', exact: true }).click();
  await expect(confirmInput).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ẩn mật khẩu xác nhận', exact: true }).click();
  await expect(confirmInput).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: 'Xác thực email', exact: true }).click();
  await expect(page.locator('.org-registration-card [role="alert"]')).toHaveText('Mật khẩu xác nhận chưa khớp.');
  expect(body).toBeUndefined();

  await confirmInput.fill('Organization-Password-2026');
  await page.getByRole('button', { name: 'Xác thực email', exact: true }).click();
  await expect(page.locator('.org-registration-card [role="status"]')).toContainText('đã được xác thực');
  expect(body).toEqual({ token, displayName: 'Người đăng ký', newPassword: 'Organization-Password-2026' });
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Xác nhận mật khẩu', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('missing verification tokens stay blocked and existing accounts do not send new credentials', async ({ page }) => {
  await mockSession(page, true);
  await page.goto('/xac-thuc-email-to-chuc');
  await expect(page.getByRole('button', { name: 'Xác thực email', exact: true })).toBeDisabled();
  await expect(page.locator('.org-registration-card [role="alert"]')).toContainText('Không có mã xác thực');
  const token = 'e'.repeat(43);
  let body: unknown;
  await page.route('**/api/v1/onboarding/email-verifications/accept', async route => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { message: 'Email đã được xác thực.' } });
  });
  await page.goto('/dang-ky-to-chuc');
  await page.goto('/xac-thuc-email-to-chuc#token=' + token);
  await expect(page.getByRole('checkbox', { name: 'Tôi đã có tài khoản UTBridora' })).toBeChecked();
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Xác nhận mật khẩu', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xác thực email', exact: true }).click();
  await expect(page.locator('.org-registration-card [role="status"]')).toContainText('đã được xác thực');
  expect(body).toEqual({ token, displayName: null, newPassword: null });
});

test('registration buttons animate smoothly on hover/focus and stop cleanly for reduced motion', async ({ page }) => {
  await mockSession(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/dang-ky-to-chuc');
  const controls = [
    page.getByRole('button', { name: 'Gửi hướng dẫn qua email', exact: true }),
    page.getByRole('link', { name: 'Đăng nhập', exact: true }),
    page.getByRole('link', { name: 'Về mạng lưới đối tác', exact: true }),
  ];
  for (const control of controls) {
    const before = (await control.boundingBox())!;
    await control.hover();
    await expect.poll(() => control.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('org-registration-sheen');
    const after = (await control.boundingBox())!;
    expect(after.width).toBeCloseTo(before.width, 1);
    expect(after.height).toBeCloseTo(before.height, 1);
    await page.mouse.move(0, 0);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const control of controls) {
    await control.hover();
    await expect(control).toHaveCSS('animation-name', 'none');
    await expect.poll(() => control.evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none');
  }
});
