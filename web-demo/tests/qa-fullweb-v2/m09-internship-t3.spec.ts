import { expect, test } from '@playwright/test';
import {
  annotateTc,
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
    annotateTc('TC-M09-09');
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
    annotateTc('TC-M09-01', 'TC-M09-19', 'TC-M09-20', 'TC-M09-21');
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
    annotateTc('TC-M09-26', 'TC-M09-28');
    const accounts = loadQaAccounts();
    const student = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    const enterprise = await createApiSession(accounts.enterpriseEmail, accounts.demoPassword);
    const fakeId = '00000000-0000-4000-8000-000000000099';

    try {
      // Student cannot read enterprise assignment management
      const stuAssignMgmt = await student.request.get('/api/v1/t3/assignment-management');
      expect(stuAssignMgmt.status()).toBe(404);

      // Enterprise rep without explicit assignment-management grant gets 404
      const entAssignMgmt = await enterprise.request.get('/api/v1/t3/assignment-management');
      expect(entAssignMgmt.status()).toBe(404);

      // Student cannot close an internship case (valid CloseCase DTO reaches RBAC/case lookup -> 404)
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
      expect(closeDenied.status()).toBe(404);

      // Non-existent cohort probe returns 404
      const foreignCohortRes = await enterprise.request.get(`/api/v1/t3/cohorts/${fakeId}`);
      expect(foreignCohortRes.status()).toBe(404);
    } finally {
      await student.dispose();
      await enterprise.dispose();
    }
  });
});
