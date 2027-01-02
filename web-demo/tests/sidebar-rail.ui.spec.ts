import { expect, test, type Page } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';

const enterprise = '11111111-1111-4111-8111-111111111111';
const school = '22222222-2222-4222-8222-222222222222';
const term = '44444444-4444-4444-8444-444444444444';
const coopId = '55555555-5555-4555-8555-555555555555';
const pageOf = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });

for (const role of ['ENTERPRISE', 'SCHOOL_STAFF'] as const) {
  test(`${role} direct onboarding entry has readable sidebar before the cooperation module loads`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockSession(page, role);
    const portalRequests: string[] = [];
    page.on('request', request => {
      if (/PortalWorkspace|\/portal\.css/.test(request.url())) portalRequests.push(request.url());
    });
    await page.goto('/onboarding/applications/new');
    const sidebar = page.locator('#main-navigation');
    await expect(page.locator('.workspace')).toHaveClass(/\bworkspace-t5\b/);
    await expect(sidebar).toHaveCSS('background-image', /linear-gradient/);
    await expect(sidebar.locator('.sidebar-user b')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(sidebar.locator('.brand-lockup')).toHaveClass(/\binverse\b/);
    expect(portalRequests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.reload();
    await expect(sidebar).toHaveCSS('background-image', /linear-gradient/);
    expect(portalRequests).toEqual([]);
    await page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true }).click();
    await expect.poll(async () => Math.round((await sidebar.boundingBox())!.width)).toBe(76);
    await expect(sidebar).toHaveCSS('background-image', /linear-gradient/);
  });
}

for (const width of [1440, 1920]) {
  for (const scenario of ['enterprise-artwork', 'school-logo', 'enterprise-no-media'] as const) {
    test(`cold organization setup contains ${scenario} at desktop ${width}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      const schoolRole = scenario === 'school-logo', role = schoolRole ? 'SCHOOL_STAFF' : 'ENTERPRISE';
      const organizationId = schoolRole ? school : enterprise;
      const name = 'DEMO-C14 — ' + (schoolRole ? 'Trường' : 'Doanh nghiệp') + ' mô phỏng Kỹ thuật xây dựng';
      const artwork = scenario !== 'enterprise-no-media';
      const images = await page.evaluate(() => [500, 1600].map(width => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = 500;
        const context = canvas.getContext('2d')!; context.fillStyle = '#087f76'; context.fillRect(0, 0, width, 500);
        context.fillStyle = '#fff'; context.font = 'bold 60px sans-serif'; context.fillText('DEMO', 24, 100);
        return canvas.toDataURL('image/png').split(',')[1];
      }));
      await mockSession(page, role);
      await page.route('**/api/v1/**', route => {
        const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
        if (path === '/organization-mandates') return route.fulfill({ json: pageOf([{
          id: coopId, organizationId, subjectUserId: `${role.toLowerCase()}-user`,
          kind: schoolRole ? 'SCHOOL_PRIMARY' : 'ENTERPRISE_PRIMARY', state: 'ACTIVE', effective: true,
          version: 1, validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
          permissionCeiling: ['partner:directory:read'], profileFieldCeiling: [],
        }]) });
        if (path === '/onboarding/organizations') return route.fulfill({ json: [{ id: organizationId, name, type: schoolRole ? 'UNIVERSITY' : 'ENTERPRISE', status: 'VERIFIED', version: 1 }] });
        if (path.endsWith('/readiness')) return route.fulfill({ json: { missing: [] } });
        if (path.endsWith('/members')) return route.fulfill({ json: pageOf([{ userId: `${role.toLowerCase()}-user`, membershipId: coopId, displayName: 'Đại diện C14', active: true, canRevoke: false }]) });
        if (path === '/partner-discovery/' + organizationId || path === '/partner-directory/' + organizationId) return route.fulfill({ json: {
          organizationId, legalName: name, media: artwork ? [
            { slot: 'LOGO', url: `/api/v1/partner-media/${path.startsWith('/partner-directory/') ? 'verified' : 'discovery'}/${organizationId}/1/LOGO` },
            { slot: 'COVER', url: `/api/v1/partner-media/${path.startsWith('/partner-directory/') ? 'verified' : 'discovery'}/${organizationId}/1/COVER` },
          ] : [],
        } });
        if (path.startsWith('/partner-media/')) return artwork
          ? route.fulfill({ contentType: 'image/png', body: Buffer.from(images[path.endsWith('/COVER') ? 1 : 0], 'base64') })
          : route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
        return route.fallback();
      });
      const portalLoads: string[] = [], mutations: string[] = [];
      page.on('request', request => {
        if (/PortalWorkspace|\/portal\.css/.test(request.url())) portalLoads.push(request.url());
        const path = new URL(request.url()).pathname;
        if (path.startsWith('/api/v1/') && !path.startsWith('/api/v1/auth/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) mutations.push(request.method() + ' ' + path);
      });
      await page.goto('/school/setup');
      const members = page.getByRole('heading', { name: 'Thành viên tổ chức', exact: true });
      await expect(members).toBeVisible();
      const logo = page.locator('.portal-aux-context .portal-organization-logo');
      if (artwork) {
        await expect(logo).toBeVisible();
        await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(500);
      } else await expect(logo).toHaveCount(0);
      const cover = page.locator('.workspace-topbar > .portal-header-artwork');
      if (scenario === 'enterprise-artwork') {
        await expect(cover).toHaveCSS('display', 'none');
      } else {
        await expect(cover).toHaveCount(0);
      }
      await page.screenshot({ path: testInfo.outputPath('organization-setup.png') });
      const checkLayout = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect((await page.locator('.workspace-topbar').boundingBox())!.height).toBeLessThan(160);
        expect((await page.locator('.portal-aux-context').boundingBox())!.height).toBeLessThan(180);
        if (artwork) {
          const box = (await logo.boundingBox())!;
          expect(box.width).toBeLessThanOrEqual(68); expect(box.height).toBeLessThanOrEqual(68);
          await expect(logo).toHaveCSS('object-fit', 'contain');
        }
      };
      await checkLayout();
      await page.getByLabel('Email người được mời', { exact: true }).fill('candidate@example.test');
      await expect(page.getByRole('button', { name: 'Gửi lời mời thành viên', exact: true })).toBeEnabled();
      expect(portalLoads).toEqual([]); expect(mutations).toEqual([]);
      await page.reload();
      await expect(members).toBeVisible();
      if (artwork) await expect(logo).toBeVisible();
      await checkLayout();
      expect(portalLoads).toEqual([]);
      if (scenario === 'enterprise-artwork') {
        await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [] }));
        await page.goto('/enterprise/overview');
        await expect(page.locator('.portal-workspace.is-enterprise .portal-page-stage.is-overview')).toBeVisible();
        await expect(cover).toHaveCSS('display', 'none');
        await page.route('**/api/v1/partner-discovery/eligibility', route => route.fulfill({ json: {
          eligible: true, emailVerified: true, verifiedRepresentative: true,
        } }));
        await page.route('**/api/v1/partner-discovery?*', route => route.fulfill({ json: {
          items: [], facets: [], page: 0, size: 25, totalElements: 0, emptyReason: null,
        } }));
        await page.goto('/partners/discovery');
        await expect(page.locator('.workspace-topbar').getByRole('heading', { name: 'Khám phá đối tác' })).toBeVisible();
        await expect(cover).toHaveCSS('display', 'none');
      }
    });
  }
}

async function mockSession(page: Page, role: 'ADMIN' | 'ENTERPRISE' | 'SCHOOL_STAFF' | 'STUDENT', withUnread = false, customPermissions?: string[]) {
  const organizationId = role === 'ADMIN' ? null : role === 'ENTERPRISE' ? enterprise : school;
  const permissions = customPermissions || (role === 'ADMIN'
    ? ['account:admin:status', 'membership:admin:write', 'audit:global:read', 'taxonomy:skills:read']
    : role === 'STUDENT'
      ? ['student_profile:self:read', 'student_profile:self:write']
      : ['cooperation:enterprise:create', 'cooperation:school:review', 't3:workspace:read', 'matching:run:execute']);

  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace('/api/v1', '');
    if (path === '/auth/me') {
      return route.fulfill({
        json: {
          userId: `${role.toLowerCase()}-user`,
          displayName: `${role} Tester`,
          email: `${role.toLowerCase()}@example.test`,
          memberships: [{ role, organizationId }],
        },
      });
    }
    if (path === '/auth/me/permissions') return route.fulfill({ json: [{ role, organizationId, permissions }] });
    if (path === '/auth/me/navigation-school-scopes') return route.fulfill({ json: role === 'SCHOOL_STAFF' ? permissions.map(permissionCode => ({
      schoolOrgId: school, termId: term, permissionCode, validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
    })) : [] });
    if (path === '/organization-mandates') return route.fulfill({ json: pageOf([]) });
    if (path === '/partner-discovery/eligibility') return route.fulfill({ json: { eligible: false } });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'rail-ui-csrf' } });
    if (path === '/cooperation/organizations') {
      return route.fulfill({
        json: role === 'SCHOOL_STAFF'
          ? [{ id: school, name: 'Đại học Giao thông', type: 'UNIVERSITY' }]
          : [{ id: enterprise, name: 'Công ty Công nghệ', type: 'ENTERPRISE' }],
      });
    }
    if (path === '/enterprise/demand-references/schools') return route.fulfill({ json: pageOf([{ schoolOrgId: school, name: 'Đại học Giao thông' }]) });
    if (path === '/enterprise/demand-references/terms' || path === '/terms') return route.fulfill({ json: pageOf([{ termId: term, termCode: 'HK1-2026', schoolOrgId: school, status: 'ACTIVE', startDate: '2026-09-01', endDate: '2027-01-31' }]) });

    if (withUnread) {
      const ver = {
        verificationId: 'ver-1',
        enterpriseOrgId: enterprise,
        schoolOrgId: school,
        state: 'NEEDS_CHANGES',
        version: 2,
        data: {
          schoolOrgId: school,
          previousVerificationId: null,
          registrationCode: '0312345678',
          registeredName: 'Công ty Công nghệ',
          address: 'TP.HCM',
          contactName: 'An',
          contactEmail: 'an@example.test',
          contactPhone: '0901234567',
          evidenceFileIds: [],
        },
        missingFields: ['evidenceFileIds'],
        decisionRef: 'REF-1',
        submittedAt: '2026-11-09T01:00:00Z',
        decidedAt: '2026-11-10T02:00:00Z',
      };
      const demand = {
        demandId: 'demand-1',
        enterpriseOrgId: enterprise,
        cooperationId: coopId,
        state: 'READY',
        version: 1,
        criteriaVersion: 1,
        validationState: 'VALID',
        softDeletedAt: null,
        data: {
          schoolOrgId: school,
          termId: term,
          title: 'Thực tập Frontend',
          quantity: 2,
          description: 'Mô tả',
          location: null,
          benefits: null,
          deadline: '2027-01-01T00:00:00Z',
          required: { majorCodes: [], skills: [], dateRange: { startDate: '2027-02-01', endDate: '2027-05-01' } },
          preferred: [],
          taxonomyVersion: 'v1',
          academicCatalogVersion: 'v1',
        },
      };
      const coop = {
        cooperationId: coopId,
        demandId: 'demand-1',
        schoolOrgId: school,
        enterpriseOrgId: enterprise,
        termId: term,
        state: 'APPROVED',
        submissionNo: 1,
        version: 2,
        submittedAt: '2026-11-09T03:00:00Z',
      };
      if (path.endsWith('/verifications')) return route.fulfill({ json: pageOf([ver]) });
      if (path === '/enterprise/demands') return route.fulfill({ json: pageOf([demand]) });
      if (path.endsWith('/cooperations')) return route.fulfill({ json: pageOf([coop]) });
      if (path.endsWith('/proposals')) {
        return route.fulfill({
          json: pageOf([{
            proposalItemId: 'prop-1',
            cooperationId: coopId,
            state: 'SHARED',
            version: 1,
            shareId: 'share-1',
            reservationUntil: '2030-01-01T00:00:00Z',
            placementId: null,
            shareIsActive: true,
            eligibilityVersion: 1,
            studentUserId: 'stu-1',
          }]),
        });
      }
    }

    if (path === '/students/me/profile') return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
    if (route.request().method() === 'GET') return route.fulfill({ json: pageOf([]) });
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/dang-nhap');
  await expect(page.locator('.workspace')).toBeVisible();
}

test('admin grouped sidebar preserves current entry and toggles desktop icon-rail mode', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSession(page, 'ADMIN');

  const workspace = page.locator('.workspace');
  const sidebar = page.locator('#main-navigation');
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const track = page.locator('.u417-nav-track');
  const toggle = page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true });

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect((await sidebar.boundingBox())!.width).toBeCloseTo(276, 0);

  await expect(track).toHaveAttribute('data-u417-ready', 'true');
  await nav.getByRole('button', { name: 'Tổng quan quản trị', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Tổng quan quản trị', exact: true })).toHaveAttribute('aria-current', 'page');

  await openWorkspacePage(page, 'Nhật ký hệ thống');
  await expect(nav.getByRole('button', { name: 'Nhật ký hệ thống', exact: true })).toHaveAttribute('aria-current', 'page');

  await toggle.click();
  await expect(workspace).toHaveClass(/is-rail/);
  const expandBtn = page.getByRole('button', { name: 'Mở rộng thanh điều hướng', exact: true });
  await expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(async () => Math.round((await sidebar.boundingBox())!.width)).toBe(76);
  await expect(nav.getByRole('button', { name: 'Tổ chức và phân quyền', exact: true }).locator('span')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await expect(nav.getByRole('button', { name: 'Danh mục kỹ năng', exact: true })).toHaveCount(0);
  await nav.getByRole('button', { name: 'Tổng quan quản trị', exact: true }).click();
  await expect(page.locator('.admin-location strong')).toHaveText('Tổng quan quản trị');

  await expandBtn.click();
  await expect(workspace).not.toHaveClass(/is-rail/);
  await expect.poll(async () => Math.round((await sidebar.boundingBox())!.width)).toBe(276);
});

test('enterprise portal keeps notification channels and its own unread count in expanded and rail modes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSession(page, 'ENTERPRISE', true);

  const notifBtn = page.getByRole('button', { name: 'Mở thông báo', exact: true });
  await expect(notifBtn).toBeVisible();

  await openWorkspacePage(page, 'Thông báo');
  const expand = page.getByRole('button', { name: 'Mở rộng thanh điều hướng', exact: true });
  if (await expand.isVisible()) await expand.click();
  const badge = page.locator('.notification-filter-summary > span').last().locator('strong');
  await expect(badge).toHaveText('3');

  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true }).click();
  await expect(page.locator('.workspace')).toHaveClass(/is-rail/);
  await expect.poll(async () => Math.round((await page.locator('#main-navigation').boundingBox())!.width)).toBe(76);
  await expect(badge).toBeVisible();
  await expect(notifBtn).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('school sidebar keeps its active group when closed and expands cleanly from rail mode', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSession(page, 'SCHOOL_STAFF');

  const workspace = page.locator('.workspace');
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });

  await nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await nav.getByRole('button', { name: 'Duyệt hợp tác', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Duyệt hợp tác', exact: true })).toHaveAttribute('aria-current', 'page');

  // Closing the group retains the current group marker and removes its children.
  await nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true })).toHaveClass(/active/);
  await expect(nav.getByRole('button', { name: 'Duyệt hợp tác', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true }).click();
  await expect(workspace).toHaveClass(/is-rail/);

  // Clicking a School accordion icon while collapsed expands the rail and reveals sub-items.
  await nav.getByRole('button', { name: 'Đợt thực tập', exact: true }).click();
  await expect(workspace).not.toHaveClass(/is-rail/);
  await expect(nav.getByRole('button', { name: 'Đối chiếu hồ sơ', exact: true })).toBeVisible();
});

test('sidebar reveals the active item after reload and when opening the mobile menu', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 580 });
  await mockSession(page, 'SCHOOL_STAFF', false, ['cooperation:school:review', 'taxonomy:skills:read']);
  await page.goto('/school/cooperations');
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const active = nav.getByRole('button', { name: 'Duyệt hợp tác', exact: true });
  const isInside = () => active.evaluate(button => {
    const menu = button.closest('nav')!;
    const viewport = menu.getBoundingClientRect();
    const item = button.getBoundingClientRect();
    // Delegated menus may fit without scrolling; the active item must remain in view in either case.
    return item.top >= viewport.top - 1 && item.bottom <= viewport.bottom + 1;
  });
  await expect.poll(isInside).toBe(true);
  await nav.evaluate(menu => { menu.scrollTop = 0; });
  await page.reload();
  await expect(active).toHaveAttribute('aria-current', 'page');
  await expect.poll(isInside).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(0);

  await page.setViewportSize({ width: 390, height: 600 });
  await page.reload();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await expect(active).toHaveAttribute('aria-current', 'page');
  await expect.poll(isInside).toBe(true);
});

test('student sidebar supports ArrowDown, ArrowUp, Home and End keyboard navigation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => { errors.push(error.message); console.log('Student navigation page error:', error.message); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSession(page, 'STUDENT');

  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const firstBtn = nav.getByRole('button', { name: 'Tổng quan', exact: true });
  const secondBtn = nav.locator('button.nav').nth(1);
  const lastBtn = nav.locator('button.nav').last();

  await firstBtn.focus();
  await page.keyboard.press('ArrowDown');
  await expect(secondBtn).toBeFocused();
  await page.keyboard.press('End');
  await expect(lastBtn).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(firstBtn).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(lastBtn).toBeFocused();
  await page.keyboard.press('Home');
  await expect(firstBtn).toBeFocused();
  expect(errors).toEqual([]);
});

test('mobile hides the rail toggle and reduced motion preserves the current grouped navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockSession(page, 'ADMIN');

  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await openWorkspacePage(page, 'Tổ chức và lời mời');
  await expect(nav.getByRole('button', { name: 'Tổ chức và lời mời', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('button', { name: 'Tổ chức và lời mời', exact: true })).toHaveCSS('transition-duration', '0s');

  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true }).click();
  await expect(page.locator('.workspace')).toHaveClass(/is-rail/);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.u417-rail-toggle')).toBeHidden();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đóng menu điều hướng', exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Tài khoản hệ thống', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Tài khoản và phân quyền', exact: true }).locator('span')).toHaveCSS('opacity', '1');
});

test('clicking into the page keeps sidebar expanded across school, enterprise and student, while manual toggle controls rail tooltip and glow', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSession(page, 'SCHOOL_STAFF');

  const workspace = page.locator('.workspace');
  const sidebar = page.locator('#main-navigation');
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });

  // Clicking sidebar function shows page cleanly with sidebar open.
  await nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await nav.getByRole('button', { name: 'Duyệt hợp tác', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Duyệt hợp tác', level: 2, exact: true })).toBeVisible();
  await expect(workspace).not.toHaveClass(/is-rail/);

  // Pointer glow activates inside dark-teal sidebar.
  const sbBox = (await sidebar.boundingBox())!;
  await page.mouse.move(sbBox.x + 40, sbBox.y + 120);
  await expect(sidebar).toHaveAttribute('data-u417-glow', 'true');

  // Clicking into the main page area keeps sidebar expanded (no auto-collapse).
  await page.locator('#main-content').click({ position: { x: 24, y: 24 } });
  await expect(workspace).not.toHaveClass(/is-rail/);
  await expect.poll(async () => Math.round((await sidebar.boundingBox())!.width)).toBe(276);

  // Manual toggle collapses sidebar into 76px icon rail with floating glass tooltip.
  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true }).click();
  await expect(workspace).toHaveClass(/is-rail/);
  await expect.poll(async () => Math.round((await sidebar.boundingBox())!.width)).toBe(76);

  const overviewBtn = nav.getByRole('button', { name: 'Tổng quan', exact: true });
  await overviewBtn.hover();
  const tip = page.locator('.u417-rail-tip');
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText('Tổng quan');
  expect((await tip.boundingBox())!.x).toBeGreaterThanOrEqual(76);

  // Clicking a School accordion group in rail mode expands again and stays expanded on page click.
  await nav.getByRole('button', { name: 'Đợt thực tập', exact: true }).click();
  await expect(workspace).not.toHaveClass(/is-rail/);
  await nav.getByRole('button', { name: 'Đối chiếu hồ sơ', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đối chiếu hồ sơ', level: 2, exact: true })).toBeVisible();
  await page.locator('#main-content').click({ position: { x: 24, y: 24 } });
  await expect(workspace).not.toHaveClass(/is-rail/);
});

test('enterprise, HR/Mentor and student sidebars stay expanded when clicking into page content', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const cases: { role: 'ENTERPRISE' | 'STUDENT'; permissions?: string[]; clickNav?: string }[] = [
    { role: 'ENTERPRISE', clickNav: 'Nhu cầu thực tập' },
    { role: 'ENTERPRISE', permissions: ['t3:workspace:read', 't3:mentor:invite'] },
    { role: 'STUDENT', clickNav: 'Thông tin chung' },
  ];
  for (const item of cases) {
    await mockSession(page, item.role, false, item.permissions);
    const workspace = page.locator('.workspace');
    const sidebar = page.locator('#main-navigation');
    if (item.clickNav) {
      await openWorkspacePage(page, item.clickNav);
    }
    await expect(workspace).not.toHaveClass(/\bis-rail\b/);
    await expect(sidebar).toBeVisible();
    const expandedWidth = (await sidebar.boundingBox())!.width;
    expect(expandedWidth).toBeGreaterThan(76);
    await page.locator('#main-content').click({ position: { x: 24, y: 24 } });
    await expect(workspace).not.toHaveClass(/\bis-rail\b/);
    await expect.poll(async () => (await sidebar.boundingBox())!.width).toBe(expandedWidth);
  }
});

test('pending/discovery representative accounts share the unified dark-teal sidebar and collapsible rail', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/auth/me') {
      return route.fulfill({
        json: {
          userId: 'pending-rep-user',
          displayName: 'Nguyễn Thu Hà',
          email: 'utb20261128.tdt.canbo@demo.utbridora.test',
          memberships: [],
        },
      });
    }
    if (path === '/auth/me/permissions') return route.fulfill({ json: [] });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'pending-csrf' } });
    if (path === '/organization-mandates') return route.fulfill({ json: pageOf([]) });
    if (path === '/partner-discovery/eligibility') {
      return route.fulfill({ json: { eligible: true, emailVerified: true, verifiedRepresentative: false, eligibilityState: 'EMAIL_VERIFIED_ONLY' } });
    }
    if (path === '/partner-discovery/references') return route.fulfill({ json: pageOf([]) });
    if (path === '/partner-discovery') return route.fulfill({ json: { items: [], facets: [], page: 0, size: 25, totalElements: 0, emptyReason: null } });
    return route.fulfill({ status: 404, json: { error: 'RESOURCE_NOT_FOUND' } });
  });

  await page.goto('/partners/discovery');
  const workspace = page.locator('.workspace');
  const sidebar = page.locator('#main-navigation');

  await expect(workspace).toHaveClass(/\bworkspace-partner\b/);
  await expect(page.locator('.workspace-t5')).toHaveCount(0);
  await expect(sidebar.locator('.brand-lockup')).toHaveClass(/\binverse\b/);

  await expect(sidebar).toHaveCSS('background-image', /linear-gradient/);
  const sidebarBg = await sidebar.evaluate(el => getComputedStyle(el).backgroundImage);
  expect(sidebarBg).toContain('rgb(16, 47, 61)');
  expect(sidebarBg).toContain('rgb(12, 76, 79)');

  await expect(sidebar.getByRole('button', { name: 'Khám phá đối tác', exact: true })).toHaveCSS('background-color', 'rgb(11, 146, 124)');
  await expect(sidebar.locator('.sidebar-caption')).toHaveCSS('color', 'rgb(198, 216, 220)');

  await page.locator('.content > .page-header h1').filter({ hasText: 'Khám phá đối tác' }).click();
  await expect(workspace).not.toHaveClass(/\bis-rail\b/);
  await page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true }).click();
  await expect(workspace).toHaveClass(/\bis-rail\b/);
  await expect.poll(async () => Math.round((await sidebar.boundingBox())!.width)).toBe(76);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đóng menu điều hướng', exact: true })).toHaveCSS('color', 'rgb(255, 255, 255)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
