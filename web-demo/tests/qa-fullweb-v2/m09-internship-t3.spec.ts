import { expect, test } from '@playwright/test';
import {
  createApiSession,
  loadQaAccounts,
  maybeSaveEvidenceScreenshot,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M09 — Internship Execution: Cohorts, Groups, Mentors, Tasks, Reports & Grades (T3)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M09-09..18: Student internship screens (/thuc-tap/cua-toi, /nhiem-vu, /bao-cao-danh-gia) & /api/v1/t3/me/cases', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);

    try {
      await visitAndAssertHealthy(studentUi, '/thuc-tap/cua-toi');
      await visitAndAssertHealthy(studentUi, '/thuc-tap/nhiem-vu');
      await visitAndAssertHealthy(studentUi, '/thuc-tap/bao-cao-danh-gia');

      const casesRes = await studentUi.page.request.get('/api/v1/t3/me/cases');
      expect(casesRes.status()).toBe(200);
    } finally {
      await studentUi.close();
    }
  });

  test('TC-M09-01..07 & 19..21: Enterprise & School internship workspace screens render without runtime errors', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();

    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);
    try {
      const entRoutes = [
        '/workspace/internship/overview',
        '/workspace/internship/cohorts',
        '/workspace/internship/groups',
        '/workspace/internship/mentors',
        '/workspace/internship/cases',
        '/enterprise/mentor-invitations',
        '/workspace/mentor-invitations',
        '/workspace/assignments',
        '/workspace/operations',
        '/workspace/evaluations',
      ];
      for (const route of entRoutes) {
        await visitAndAssertHealthy(entUi, route);
        if (route === '/workspace/internship/overview') {
          await maybeSaveEvidenceScreenshot(entUi.page, '08-internship-t3-workspace');
        }
      }
    } finally {
      await entUi.close();
    }

    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(schoolUi, '/school/internship-cases');
      await visitAndAssertHealthy(schoolUi, '/workspace/evaluations');
      await visitAndAssertHealthy(schoolUi, '/workspace/operations');
    } finally {
      await schoolUi.close();
    }
  });

  test('TC-M09-23..28: Cross-role & IDOR boundary checks on T3 assignment-management, cohorts & case closure', async () => {
    const accounts = loadQaAccounts();
    const student = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    const enterprise = await createApiSession(accounts.enterpriseEmail, accounts.demoPassword);
    const fakeId = '00000000-0000-4000-8000-000000000099';

    try {
      // Student cannot read enterprise assignment management
      const stuAssignMgmt = await student.request.get('/api/v1/t3/assignment-management');
      expect([403, 404]).toContain(stuAssignMgmt.status());

      // Enterprise rep without explicit assignment-management grant gets 200 (if granted) or 403/404 (never 500)
      const entAssignMgmt = await enterprise.request.get('/api/v1/t3/assignment-management');
      expect([200, 403, 404]).toContain(entAssignMgmt.status());

      // Student cannot close an internship case (valid CloseCase DTO reaches RBAC/case lookup -> 403/404)
      const csrf = await student.refreshCsrf();
      const closeDenied = await student.request.post(`/api/v1/t3/cases/${fakeId}/close`, {
        data: {
          expectedVersion: 1,
          decision: 'NORMAL_COMPLETION',
          decisionRef: 'QA-V2-CLOSE-DENY',
          reasonCode: 'COMPLETED',
        },
        headers: {
          [csrf.headerName]: csrf.token,
          'Idempotency-Key': 'qa-v2-stu-close-deny-01',
        },
      });
      expect([403, 404]).toContain(closeDenied.status());

      // Foreign cohort IDOR probe must return 403/404
      const foreignCohortRes = await enterprise.request.get(`/api/v1/t3/cohorts/${fakeId}`);
      expect([403, 404]).toContain(foreignCohortRes.status());
    } finally {
      await student.dispose();
      await enterprise.dispose();
    }
  });
});
