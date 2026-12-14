import { expect, test } from '@playwright/test';
import {
  annotateTc,
  createAnonymousApi,
  createApiSession,
  loadQaAccounts,
  maybeSaveEvidenceScreenshot,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M04 — Admin Core, Delegations, Skill Taxonomy & Private Files (ClamAV)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M04-01..07: Admin overview, user management, organizations, audit logs & pagination', async ({
    browser,
  }) => {
    annotateTc('TC-M04-01', 'TC-M04-02', 'TC-M04-06');
    const accounts = loadQaAccounts();
    const adminUi = await uiLogin(browser, accounts.adminEmail, accounts.adminPassword);

    try {
      await visitAndAssertHealthy(adminUi, '/admin/overview');
      await maybeSaveEvidenceScreenshot(adminUi.page, '04-admin-overview-audit');
      await visitAndAssertHealthy(adminUi, '/admin/users');
      await visitAndAssertHealthy(adminUi, '/admin/organizations');
      await visitAndAssertHealthy(adminUi, '/admin/audit');
      await visitAndAssertHealthy(adminUi, '/danh-muc/ky-nang');

      const usersRes = await adminUi.page.request.get('/api/v1/admin/users?page=0&size=10');
      expect(usersRes.status()).toBe(200);
      const usersBody = (await usersRes.json()) as { totalElements?: number; content?: unknown[] };
      expect((usersBody.totalElements ?? 0) > 0).toBe(true);

      const orgsRes = await adminUi.page.request.get('/api/v1/admin/organizations?page=0&size=10');
      expect(orgsRes.status()).toBe(200);

      const auditRes = await adminUi.page.request.get('/api/v1/admin/audit-logs?page=0&size=10');
      expect(auditRes.status()).toBe(200);

      // Invalid audit filter must be rejected cleanly (400), never 500
      const badAuditRes = await adminUi.page.request.get(
        '/api/v1/admin/audit-logs?result=INVALID_ENUM_VALUE'
      );
      expect(badAuditRes.status()).toBe(400);
    } finally {
      await adminUi.close();
    }
  });

  test('TC-M04-08..12: Skill Taxonomy read across roles & RBAC write protection + School delegation screen', async ({
    browser,
  }) => {
    annotateTc('TC-M04-08', 'TC-M04-11');
    const accounts = loadQaAccounts();

    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(schoolUi, '/workspace/delegations');
      const catRes = await schoolUi.page.request.get('/api/v1/taxonomy/categories');
      expect(catRes.status()).toBe(200);
      const skillRes = await schoolUi.page.request.get('/api/v1/taxonomy/skills');
      expect(skillRes.status()).toBe(200);
    } finally {
      await schoolUi.close();
    }

    const studentApi = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    try {
      const readSkills = await studentApi.request.get('/api/v1/taxonomy/skills');
      expect(readSkills.status()).toBe(200);

      // Student must NOT have taxonomy editor access or be allowed to mutate skill taxonomy
      const editorAccessRes = await studentApi.request.get('/api/v1/taxonomy/editor-access');
      expect(editorAccessRes.status()).toBe(200);
      expect(await editorAccessRes.json()).toEqual({ allowed: false });

      const csrf = await studentApi.refreshCsrf();
      const createCategoryDenied = await studentApi.request.post('/api/v1/taxonomy/categories', {
        data: {
          categoryCode: 'UNAUTHORIZED_QA',
          name: 'Unauthorized Category',
          parentCategoryCode: null,
        },
        headers: {
          [csrf.headerName]: csrf.token,
          'Idempotency-Key': 'qa-v2-stu-tax-deny-01',
        },
      });
      expect(createCategoryDenied.status()).toBe(403);
    } finally {
      await studentApi.dispose();
    }
  });

  test('TC-M04-13..21: Private file download/upload boundary & cross-role Admin API RBAC denials', async () => {
    annotateTc('TC-M04-18', 'TC-M04-19', 'TC-M04-20', 'TC-M04-21');
    const accounts = loadQaAccounts();
    const randomFileId = '00000000-0000-4000-8000-000000000001';

    const anon = await createAnonymousApi();
    try {
      expect((await anon.get('/api/v1/admin/users')).status()).toBe(401);
      expect((await anon.get(`/api/v1/files/${randomFileId}/metadata`)).status()).toBe(401);
    } finally {
      await anon.dispose();
    }

    const student = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    const enterprise = await createApiSession(accounts.enterpriseEmail, accounts.demoPassword);
    const school = await createApiSession(accounts.schoolEmail, accounts.demoPassword);

    try {
      expect((await student.request.get('/api/v1/admin/users')).status()).toBe(403);
      expect((await enterprise.request.get('/api/v1/admin/audit-logs')).status()).toBe(403);
      expect((await school.request.get('/api/v1/admin/matching-statistics')).status()).toBe(403);

      // Non-existent private file metadata must return 404
      const fileProbe = await student.request.get(`/api/v1/files/${randomFileId}/metadata`);
      expect(fileProbe.status()).toBe(404);
    } finally {
      await student.dispose();
      await enterprise.dispose();
      await school.dispose();
    }
  });
});
