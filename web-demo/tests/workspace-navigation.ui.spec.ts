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
    await page.goto('/'); await expectSignedIn(page);
    if (role === 'SCHOOL_STAFF') {
      for (const title of ['Phân công quyền cán bộ', 'Duyệt hợp tác', 'Đề xuất sinh viên', 'Quản lý thực tập', 'Đánh giá thực tập']) {
        await openWorkspacePage(page, title);
        await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
      }
    } else if (role === 'ENTERPRISE') {
      await openWorkspacePage(page, 'Đánh giá thực tập');
      await expect(page.getByRole('heading', { name: 'Đánh giá thực tập', exact: true, level: 1 })).toBeVisible();
      await openWorkspacePage(page, 'Tài khoản của tôi');
    } else await openWorkspacePage(page, 'Tài khoản của tôi');
    await signOutFromAccountMenu(page);
    await expect(page.locator('.workspace')).toHaveCount(0);
  });
