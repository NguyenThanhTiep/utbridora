import { expect, test, type Page } from '@playwright/test';

const roles = ['student', 'school', 'enterprise'] as const;
const displayName = 'Nguyễn Minh An — Tài khoản kiểm tra thanh đầu trang';

// Isolated presentation fixtures; no business data or authentication is written.
async function session(page: Page, portal: typeof roles[number], extraPermissions: string[] = [], multipleOrganizations = false) {
  const organizationId = '00000000-0000-4000-8000-000000000011';
  const otherOrganizationId = '00000000-0000-4000-8000-000000000012';
  const organizationIds = multipleOrganizations ? [organizationId, otherOrganizationId] : [organizationId];
  const role = { student: 'STUDENT', school: 'SCHOOL_STAFF', enterprise: 'ENTERPRISE' }[portal];
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/auth/me') return route.fulfill({ json: { userId: '00000000-0000-4000-8000-000000000002', displayName,
      email: 'topbar@example.test', memberships: [{ role, organizationId }] } });
    if (path === '/auth/me/permissions') return route.fulfill({ json: organizationIds.map(organizationId => ({ role, organizationId,
      permissions: ['student_profile:self:read', 'student_profile:self:write', 'cooperation:enterprise:create', 'cooperation:school:review', ...extraPermissions] })) });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'topbar-ui-token' } });
    if (path === '/cooperation/organizations') return route.fulfill({ json: organizationIds.map((id, index) => ({
      id, name: index === 0 ? 'Tổ chức kiểm tra' : 'Tổ chức thứ hai', type: portal === 'enterprise' ? 'ENTERPRISE' : 'UNIVERSITY',
    })) });
    if (multipleOrganizations && path.startsWith('/partner-discovery/')) {
      const id = path.split('/').at(-1);
      return route.fulfill({ json: { organizationId: id, media: [{ slot: 'LOGO', url: `/api/v1/partner-media/discovery/${id}/1/LOGO` }] } });
    }
    if (multipleOrganizations && path.startsWith('/partner-media/discovery/'))
      return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWVQAAAAASUVORK5CYII=', 'base64') });
    if (path === '/t3/context-assignments/me') return route.fulfill({ json: [] });
    if (path === '/terms' || /\/(demands|cooperations|verifications|me)$/.test(path))
      return route.fulfill({ json: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } });
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/dang-nhap');
  await expect(page.locator('.workspace-topbar .topbar-title')).toHaveText('Tổng quan');
}

const schoolUtilityPages = [
  ['/school/preferences', 'Rà soát nguyện vọng'],
  ['/workspace/assignments', 'Phân công thực tập'],
  ['/workspace/evaluations', 'Đánh giá thực tập'],
  ['/workspace/operations', 'Quản lý thực tập'],
  ['/school/internship-cases', 'Theo dõi hồ sơ thực tập'],
  ['/workspace/mentor-invitations', 'Lời mời hướng dẫn'],
] as const;

test('school portal and utility headers use a white desktop background', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await session(page, 'school', [
    'enterprise_verification:school:review', 'student:preference:school:review',
    't3:coordinator:confirm', 't3:result_policy:manage', 't3:workspace:read',
  ]);
  for (const [path, title] of [
    ['/school/overview', 'Tổng quan'],
    ['/school/verifications', 'Xác minh doanh nghiệp'],
    ['/school/cooperations', 'Duyệt hợp tác'],
    ...schoolUtilityPages,
  ]) {
    await page.goto(path);
    await expect(page.locator('.workspace-navigation.is-school')).toBeVisible();
    const header = page.locator('.workspace-main > .topbar');
    await expect(header.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(header).toHaveCSS('background-image', 'none');
  }
});

for (const width of [1440, 390]) test(`school utility headers align with connection requests and stay together while scrolling at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, 'school', ['student:preference:school:review', 't3:coordinator:confirm', 't3:result_policy:manage', 't3:workspace:read'], true);
  const header = page.locator('.topbar');
  for (const [path, title] of [['/partners/connections', 'Đề nghị kết nối'], ...schoolUtilityPages]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toHaveCount(1);
    await expect(header.getByRole('button', { name: 'Mở thông báo', exact: true })).toBeVisible();
    await expect(header.locator('.workspace-account-trigger')).toBeVisible();
    const scope = page.getByRole('region', { name: 'Phạm vi tổ chức', exact: true });
    await expect(scope).toHaveCount(1);
    await expect(scope.getByRole('combobox')).toHaveCount(0);
    const frame = (await header.boundingBox())!;
    const content = (await page.locator('#main-content').boundingBox())!;
    expect(content.y).toBeGreaterThanOrEqual(frame.y + frame.height - 1);
    expect(frame.x).toBeGreaterThanOrEqual(0);
    expect(frame.x + frame.width).toBeLessThanOrEqual(width);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Empty API fixtures still need enough page height to exercise the sticky header.
    await page.locator('#main-content').evaluate(content => { content.style.minHeight = '1200px'; });
    await page.evaluate(() => window.scrollTo(0, 180));
    const scopeBar = page.locator('.portal-aux-context');
    await expect(scopeBar).toHaveCSS('height', '0px');
    await expect(header).toHaveCSS('border-radius', '14px');
    await expect(header.getByRole('heading', { level: 1, name: title, exact: true })).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(scopeBar).not.toHaveClass(/is-collapsed/);
    await expect(scope).toBeInViewport();
  }
});

test('enterprise utilities keep role context and module-owned organization scope', async ({ page }) => {
  await session(page, 'enterprise', ['t3:hr:manage', 't3:workspace:read', 't3:mentor:invite', 'taxonomy:skills:read'], true);
  for (const path of ['/partners/directory', '/partners/connections', '/partners/review-cases', '/school/setup',
    '/workspace/assignments', '/workspace/evaluations', '/workspace/operations', '/enterprise/mentor-invitations',
    '/danh-muc/ky-nang', '/tai-khoan']) {
    await page.goto(path);
    await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toHaveCount(1);
    await expect(page.locator('.topbar .workspace-account-trigger'), path).toContainText('Doanh nghiệp');
    await expect(page.locator('.portal-aux-context select'), path).toHaveCount(0);
    await expect(page.locator('#main-content'), path).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('evaluation scope does not overlap the form while collapsing or expanding', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await session(page, 'enterprise', ['t3:hr:manage', 't3:workspace:read']);
  await page.goto('/workspace/evaluations');
  const scope = page.locator('.portal-aux-context');
  const form = page.locator('.t3-evaluations');
  const title = page.getByRole('heading', { level: 1, name: 'Đánh giá thực tập' });
  await expect(scope).toBeVisible();
  await expect(form).toBeVisible();
  await expect(scope).toHaveCSS('border-radius', '14px');
  await expect(page.locator('.workspace-topbar')).toHaveCSS('border-radius', '14px');
  await page.locator('#main-content').evaluate(content => { content.style.minHeight = '1500px'; });
  for (const offset of [40, 180, 0]) {
    const largestOverlap = await scope.evaluate(async (bar, y) => {
      const form = document.querySelector('.t3-evaluations')!;
      window.scrollTo({ top: y, behavior: 'instant' });
      let overlap = 0;
      const until = performance.now() + 340;
      do {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        overlap = Math.max(overlap, bar.getBoundingClientRect().bottom - form.getBoundingClientRect().top);
      } while (performance.now() < until);
      return overlap;
    }, offset);
    expect(largestOverlap).toBeLessThanOrEqual(1);
    await expect(title).toBeInViewport();
    if (offset === 180) await expect(scope).toHaveCSS('height', '0px');
    else await expect(scope).not.toHaveClass(/is-collapsed/);
  }

  const shortScroll = await scope.evaluate(bar => {
    const root = document.scrollingElement!;
    const content = bar.closest<HTMLElement>('#main-content')!;
    const fields = bar.querySelector<HTMLElement>('.portal-context-fields')!;
    fields.style.minHeight = '130px';
    content.style.cssText = 'height:100vh;min-height:0;overflow:hidden;flex:none;';
    const target = 108;
    content.style.height = (content.getBoundingClientRect().height + target - (root.scrollHeight - root.clientHeight)) + 'px';
    window.scrollTo({ top: target, behavior: 'instant' });
    return root.scrollTop;
  });
  expect(shortScroll).toBeGreaterThan(96);
  const collapsedDuringScroll = await scope.evaluate(async bar => {
    const until = performance.now() + 340;
    do {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (bar.classList.contains('is-collapsed')) return true;
    } while (performance.now() < until);
    return false;
  });
  expect(collapsedDuringScroll).toBe(false);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(scope).toBeInViewport();
});

async function appearance(page: Page) {
  return page.locator('.workspace-topbar').evaluate(bar => {
    const pick = (node: Element, names: string[]) => {
      const style = getComputedStyle(node);
      return Object.fromEntries(names.map(name => [name, style.getPropertyValue(name)]));
    };
    const child = (selector: string) => bar.querySelector(selector)!;
    return {
      frame: pick(bar, ['height', 'padding', 'margin', 'border', 'border-radius', 'background-color', 'box-shadow', 'gap']),
      kicker: pick(child('.topbar-kicker'), ['font-size', 'font-weight', 'line-height', 'letter-spacing', 'color']),
      title: pick(child('.topbar-title'), ['font-size', 'font-weight', 'line-height', 'color']),
      notifications: pick(child('.navigation-notifications'), ['display', 'font-size', 'line-height', 'color', 'gap']),
      account: pick(child('.workspace-account-trigger'), ['height', 'padding', 'gap', 'border', 'border-radius', 'background-color', 'color', 'box-shadow']),
      avatar: pick(child('.workspace-account-trigger > span:first-child'), ['width', 'height', 'border', 'border-radius', 'font-size', 'font-weight', 'background-color', 'color', 'box-shadow']),
      name: pick(child('.workspace-account-label'), ['display', 'max-width', 'font-size', 'font-weight', 'line-height', 'color']),
      caret: pick(child('.workspace-account-caret'), ['display', 'width', 'height', 'color', 'transform']),
    };
  });
}

for (const width of [1440, 1024, 768, 390, 320]) test(`portal topbars share account presentation and use the appropriate frame at ${width}px`, async ({ browser, baseURL }) => {
  const snapshots: { normal: Awaited<ReturnType<typeof appearance>>; open: Awaited<ReturnType<typeof appearance>> }[] = [];
  for (const role of roles) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 900 } });
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await session(page, role);
      const account = page.locator('.workspace-topbar .workspace-account-trigger');
      await expect(page.locator('.workspace-account-label')).toHaveAttribute('title', displayName);
      await expect(account.locator('span').first()).toHaveText({ student: 'SV', school: 'NT', enterprise: 'DN' }[role]);
      await expect(page.locator('.workspace-account-label')).toHaveText({ student: 'Sinh viên', school: 'Nhà trường', enterprise: 'Doanh nghiệp' }[role]);
      await expect(account).toHaveCSS('border-radius', '10px');
      await expect(account.locator('span').first()).toHaveCSS('background-image', /linear-gradient/);
      const normal = await appearance(page);
      await page.locator('.workspace-topbar').screenshot({ path: `../target/shared-topbar-${role}-${width}.png`, animations: 'disabled' });
      await account.click();
      const popup = page.locator('.role-menu-popover');
      await expect(popup).toBeVisible();
      await expect(popup).toContainText('topbar@example.test');
      await account.evaluate(async element => {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        await Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => {})));
      });
      const open = await appearance(page);
      const bounds = (await popup.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      await expect(popup.getByRole('button', { name: 'Tài khoản của tôi', exact: true })).toBeVisible();
      await expect(popup.getByRole('button', { name: 'Đổi mật khẩu', exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(account).toBeFocused();
      await expect(popup).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      snapshots.push({ normal, open });
    } finally { await page.close(); }
  }
  const [student, school, enterprise] = snapshots;
  const { frame: studentFrame, ...studentControls } = student.normal;
  const { frame: schoolFrame, ...schoolControls } = school.normal;
  const { frame: studentOpenFrame, ...studentOpenControls } = student.open;
  const { frame: schoolOpenFrame, ...schoolOpenControls } = school.open;
  expect(studentFrame['border-radius']).toBe('14px');
  expect(schoolFrame['border-radius']).toBe('14px');
  expect(studentOpenFrame).toEqual(studentFrame);
  expect(schoolOpenFrame).toEqual(schoolFrame);
  expect(schoolControls).toEqual(studentControls);
  expect(schoolOpenControls).toEqual({ ...studentOpenControls, name: { ...studentOpenControls.name, color: schoolOpenControls.name.color } });
  expect(enterprise).toEqual(school);
});

for (const portal of ['student', 'school', 'enterprise', 'hr', 'admin'] as const) {
  test(`topbar change-password modal and unified account page work for ${portal}`, async ({ page }) => {
    const organizationId = '00000000-0000-4000-8000-000000000011';
    const role = { student: 'STUDENT', school: 'SCHOOL_STAFF', enterprise: 'ENTERPRISE', hr: 'ENTERPRISE', admin: 'ADMIN' }[portal];
    const orgScope = portal === 'admin' ? null : organizationId;
    const perms = {
      student: ['student_profile:self:read', 'student_profile:self:write'],
      school: ['cooperation:school:review'],
      enterprise: ['cooperation:enterprise:create'],
      hr: ['t3:workspace:read', 't3:mentor:invite'],
      admin: ['account:admin:status'],
    }[portal];
    let authenticated = true;
    let payload: unknown;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/v1/**', route => {
      const url = new URL(route.request().url());
      const path = url.pathname.replace('/api/v1', '');
      if (path === '/auth/me') {
        return authenticated
          ? route.fulfill({
              json: {
                userId: '00000000-0000-4000-8000-000000000002',
                displayName: 'Nguyễn Minh An',
                email: 'account@example.test',
                memberships: [{ role, organizationId: orgScope }],
              },
            })
          : route.fulfill({ status: 401, json: { errorCode: 'SESSION_EXPIRED' } });
      }
      if (path === '/auth/me/permissions') {
        return route.fulfill({ json: authenticated ? [{ role, organizationId: orgScope, permissions: perms }] : [] });
      }
      if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'account-ui-token' } });
      if (path === '/cooperation/organizations') {
        return route.fulfill({
          json: orgScope ? [{ id: orgScope, name: portal === 'school' ? 'Đại học Cần Thơ' : 'Công ty Hóa chất Đức Giang', type: portal === 'school' ? 'UNIVERSITY' : 'ENTERPRISE' }] : [],
        });
      }
      if (path === '/auth/password/change/request') {
        payload = route.request().postDataJSON();
        return route.fulfill({ json: { message: 'OK' } });
      }
      if (path === '/t3/context-assignments/me' || path === '/organization-mandates') {
        return route.fulfill({ json: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } });
      }
      return route.fulfill({ json: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } });
    });

    await page.goto('/dang-nhap');
    const trigger = page.locator('.topbar').getByRole('button', { name: /Mở menu tài khoản$/ });
    await expect(trigger).toBeVisible();

    // Open Tài khoản của tôi from topbar dropdown and check unified styling & mobile fit.
    await trigger.click();
    const popup = page.locator('.role-menu-popover');
    await expect(popup.getByRole('button', { name: 'Đổi mật khẩu', exact: true })).toBeVisible();
    await popup.getByRole('button', { name: 'Tài khoản của tôi', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tài khoản của tôi', exact: true })).toBeVisible();
    await expect(page.locator('.account-overview .account-hero')).toBeVisible();
    await expect(page.locator('.account-overview .account-portal-pill')).toBeVisible();
    await expect(page.locator('.account-overview .identity-panel')).toBeVisible();
    await expect(page.locator('.account-overview .roles-panel')).toBeVisible();
    await expect(page.locator('.account-overview .access-panel')).toBeVisible();
    await expect(page.locator('.account-overview .password-panel')).toHaveCount(0);

    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // Email confirmation is required before choosing a new password.
    await trigger.click();
    await popup.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
    const dialog = page.locator('dialog.account-password-dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Old-Password-2026');
    await expect(dialog.getByLabel('Mật khẩu mới', { exact: true })).toHaveCount(0);
    expect(payload).toBeUndefined();

    // Closing with Escape returns focus to the topbar account trigger.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // Requesting a link must keep the current account signed in and avoid sending a new password.
    await trigger.click();
    await popup.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Old-Password-2026');
    await dialog.getByRole('button', { name: 'Gửi liên kết xác nhận', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('Đã gửi liên kết xác nhận');
    await expect(page.locator('.workspace')).toBeVisible();
    expect(payload).toEqual({ currentPassword: 'Old-Password-2026' });
  });
}
