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

for (const width of [1440, 390]) test(`school utility headers align with connection requests and stay together while scrolling at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, 'school', ['student:preference:school:review', 't3:coordinator:confirm', 't3:result_policy:manage', 't3:workspace:read'], true);
  const header = page.locator('.workspace-topbar');
  const context = page.getByRole('region', { name: 'Phạm vi tổ chức' });
  let reference: { x: number; width: number; height: number } | undefined;

  for (const [path, title] of [['/partners/connections', 'Đề nghị kết nối'], ...schoolUtilityPages]) {
    await page.goto(path);
    await expect(header.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(context.getByText('Tổ chức kiểm tra', { exact: true })).toBeVisible();
    await expect(context.locator('img.portal-organization-logo')).toBeVisible();
    const frame = async () => {
      const top = (await header.boundingBox())!;
      const scope = (await context.boundingBox())!;
      expect(Math.abs(top.x - scope.x), title).toBeLessThan(2);
      expect(Math.abs(top.width - scope.width), title).toBeLessThan(2);
      expect(Math.abs(top.y + top.height - scope.y), title).toBeLessThan(2);
      return { x: Math.round(top.x), width: Math.round(top.width), height: Math.round(top.height) };
    };
    await expect.poll(frame).toEqual(reference ?? await frame());
    reference ??= await frame();
    await page.locator('#main-content').evaluate(main => {
      const filler = document.createElement('div');
      filler.style.height = '1800px';
      filler.setAttribute('aria-hidden', 'true');
      main.append(filler);
      window.scrollTo(0, 520);
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
    await expect.poll(frame).toEqual(reference);
    await expect.poll(async () => (await header.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  }
});

test('enterprise utilities share one organization header with multiple organizations', async ({ page }) => {
  await session(page, 'enterprise', ['t3:hr:manage', 't3:workspace:read', 't3:mentor:invite', 'taxonomy:skills:read'], true);
  const context = page.locator('.portal-aux-context');
  for (const path of ['/partners/directory', '/partners/connections', '/partners/review-cases', '/school/setup',
    '/workspace/assignments', '/workspace/evaluations', '/workspace/operations', '/enterprise/mentor-invitations',
    '/danh-muc/ky-nang', '/tai-khoan']) {
    await page.goto(path);
    await expect(context, path).toHaveCount(1);
    await expect(context.getByText('Tổ chức kiểm tra', { exact: true }), path).toBeVisible();
    await expect(context.locator('img.portal-organization-logo'), path).toBeVisible();
  }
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
      date: pick(child('.topbar-date'), ['display', 'font-size', 'line-height', 'color', 'gap']),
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
      await expect(account.locator('span').first()).toHaveCSS('background-color', 'rgb(11, 146, 124)');
      const normal = await appearance(page);
      await page.locator('.workspace-topbar').screenshot({ path: `../target/shared-topbar-${role}-${width}.png`, animations: 'disabled' });
      await account.click();
      const popup = page.locator(role === 'student' ? '#account-menu' : '.role-menu-popover');
      await expect(popup).toBeVisible();
      await expect(popup).toContainText('topbar@example.test');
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
  expect(studentFrame['border-radius']).toBe(width <= 900 ? '0px' : '14px');
  expect(schoolFrame['border-radius']).toBe('14px 14px 0px 0px');
  expect(studentOpenFrame).toEqual(studentFrame);
  expect(schoolOpenFrame).toEqual(schoolFrame);
  expect(schoolControls).toEqual(studentControls);
  expect(schoolOpenControls).toEqual(studentOpenControls);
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
      if (path === '/auth/password/change') {
        payload = route.request().postDataJSON();
        authenticated = false;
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
    const popup = page.locator(portal === 'student' ? '#account-menu' : '.role-menu-popover');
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

    // Open Đổi mật khẩu modal from topbar menu, validate mismatch + eye toggle, then submit cleanly.
    await trigger.click();
    await popup.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
    const dialog = page.locator('dialog.account-password-dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Old-Password-2026');
    const nextInput = dialog.getByLabel('Mật khẩu mới', { exact: true });
    await nextInput.fill('New-Password-2026!');
    await dialog.getByRole('button', { name: 'Hiện mật khẩu mới', exact: true }).click();
    await expect(nextInput).toHaveAttribute('type', 'text');
    await dialog.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('Different-Pass-2026!');
    await dialog.getByRole('button', { name: 'Cập nhật mật khẩu', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('Mật khẩu xác nhận chưa khớp.');
    expect(payload).toBeUndefined();

    // Closing with Escape returns focus to the topbar account trigger.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // Reopen and submit valid new password.
    await trigger.click();
    await popup.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('Old-Password-2026');
    await dialog.getByLabel('Mật khẩu mới', { exact: true }).fill('New-Password-2026!');
    await dialog.getByLabel('Xác nhận mật khẩu', { exact: true }).fill('New-Password-2026!');
    await dialog.getByRole('button', { name: 'Cập nhật mật khẩu', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
    expect(payload).toEqual({ currentPassword: 'Old-Password-2026', newPassword: 'New-Password-2026!' });
  });
}
