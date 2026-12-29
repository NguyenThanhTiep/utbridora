import { expect, test } from '@playwright/test';
import { expectSignedIn, openWorkspacePage, signOutFromAccountMenu } from './helpers/workspace';

for (const width of [1440, 390]) for (const role of ['SCHOOL_STAFF', 'STUDENT', 'ENTERPRISE', 'ADMIN'])
  test(`CI follows visible navigation and account logout for ${role} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ reducedMotion: 'reduce' });
    let authenticated = true;
    const organizationId = role === 'ADMIN' ? null : '00000000-0000-4000-8000-000000000011';
    const termId = '00000000-0000-4000-8000-000000000012';
    const permissions = ['student_profile:self:read', 'student_profile:self:write', 'cooperation:enterprise:create', 'cooperation:school:review',
      'school:delegation:manage', 't3:workspace:read', 't5:proposal:manage', 't3:grades:publish', ...(role === 'ADMIN' ? ['membership:admin:write'] : [])];
    await page.route('**/api/v1/**', route => {
      const request = route.request(), path = new URL(request.url()).pathname.replace('/api/v1', '');
      if (path === '/auth/me') return route.fulfill({ status: authenticated ? 200 : 401, json: authenticated ? {
        userId: 'test-user', displayName: 'Navigation tester', email: 'navigation@example.test', memberships: [{ role, organizationId }],
      } : {} });
      if (path === '/auth/me/permissions') return route.fulfill({ json: [{ role, organizationId,
        permissions }] });
      if (path === '/auth/me/navigation-school-scopes') return route.fulfill({ json: role === 'SCHOOL_STAFF' ? permissions.map(permissionCode => ({
        schoolOrgId: organizationId, termId, permissionCode, validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
      })) : [] });
      const scope = { schoolOrgId: organizationId, schoolName: 'School fixture', termId, termCode: 'UI-TERM', termStatus: 'ACTIVE' };
      if (path === '/school/school-delegations/scopes') return route.fulfill({ json: { content: [scope], page: 0, size: 100, totalPages: 1, totalElements: 1 } });
      if (path === '/school/school-delegations/options') return route.fulfill({ json: { scope, permissionCodes: permissions, profileReadFields: [], authorities: [{
        id: '00000000-0000-4000-8000-000000000015', userId: 'test-user', schoolOrgId: organizationId, termId, permissionCodes: permissions,
        profileReadFields: [], validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z', active: true, version: 1, grantedBy: 'fixture-admin', decisionRef: 'SYNTHETIC-UI',
      }] } });
      if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'navigation-ui-token' } });
      if (path === '/t3/context-assignments/me') return route.fulfill({ json: role === 'ENTERPRISE' ? [{
        id: '00000000-0000-4000-8000-000000000013', userId: 'test-user', kind: 'HR', active: true, version: 1,
        scope: { enterpriseOrgId: organizationId, schoolOrgId: '00000000-0000-4000-8000-000000000014', termId, groupId: null, caseId: null },
        validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
      }] : [] });
      if (path === '/auth/logout' && request.method() === 'POST') { authenticated = false; return route.fulfill({ status: 204 }); }
      if (request.method() === 'GET') return route.fulfill({ json: { content: [], page: 0, number: 0, size: 100, totalElements: 0, totalPages: 0 } });
      return route.fulfill({ status: 400, json: { errorCode: 'SCHEMA_VALIDATION' } });
    });
    await page.goto('/dang-nhap'); await expectSignedIn(page);
    if (role === 'SCHOOL_STAFF') {
      for (const title of ['Phân công quyền cán bộ', 'Duyệt hợp tác', 'Đề xuất sinh viên', 'Quản lý thực tập', 'Đánh giá thực tập']) {
        await openWorkspacePage(page, title);
        await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
      }
    } else if (role === 'ENTERPRISE') {
      await openWorkspacePage(page, 'Đánh giá thực tập');
      await expect(page.getByRole('heading', { name: 'Quyền hiển thị kết quả', exact: true, level: 1 })).toBeVisible();
      await openWorkspacePage(page, 'Tài khoản của tôi');
    } else await openWorkspacePage(page, 'Tài khoản của tôi');
    await signOutFromAccountMenu(page);
    await expect(page.locator('.workspace')).toHaveCount(0);
  });

test('navigation follows the remaining group when a scope refresh removes an earlier group during a click', async ({ page }) => {
  await page.setContent(`<div class="workspace"><nav aria-label="Điều hướng chính">
    <div data-testid="workspace-navigation">
      <div class="workspace-nav-group" id="vanishing-group">
        <button class="workspace-nav-toggle" aria-controls="workspace-group-students" aria-expanded="false"><span>Sinh viên</span></button>
      </div>
      <div class="workspace-nav-group" id="remaining-group">
        <button class="workspace-nav-toggle" aria-controls="workspace-group-internship" aria-expanded="false"><span>Đợt thực tập</span></button>
      </div>
    </div>
  </nav><h1 id="opened">Tổng quan</h1></div>`);
  await page.evaluate(() => {
    const disappearing = document.querySelector<HTMLButtonElement>('#vanishing-group button')!;
    const read = disappearing.getAttribute.bind(disappearing);
    let controlsRead = false;
    // Deterministically refresh after the helper reads the current expanded
    // state, before its click. No timer or backend authorization is replaced.
    disappearing.getAttribute = name => {
      const value = read(name);
      if (name === 'aria-controls') controlsRead = true;
      if (name === 'aria-expanded' && controlsRead) {
        document.querySelector('nav')!.setAttribute('data-race-observed', 'true');
        queueMicrotask(() => disappearing.parentElement?.remove());
      }
      return value;
    };
    const remaining = document.querySelector<HTMLButtonElement>('#remaining-group button')!;
    remaining.onclick = () => {
      remaining.setAttribute('aria-expanded', 'true');
      const entry = document.createElement('button');
      entry.className = 'workspace-nav-item';
      entry.innerHTML = '<span>Đánh giá thực tập</span>';
      entry.onclick = () => { document.querySelector('#opened')!.textContent = 'Đánh giá thực tập'; };
      remaining.parentElement!.append(entry);
    };
  });
  await openWorkspacePage(page, 'Đánh giá thực tập');
  await expect(page.getByRole('navigation')).toHaveAttribute('data-race-observed', 'true');
  await expect(page.locator('#vanishing-group')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Đánh giá thực tập', exact: true })).toBeVisible();
});
