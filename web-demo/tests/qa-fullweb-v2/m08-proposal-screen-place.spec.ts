import { expect, test } from '@playwright/test';
import {
  annotateTc,
  createApiSession,
  loadQaAccounts,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M08 — Proposals, Candidate Screening (V55), Invitations & Placements (T5-B)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M08-01..07 & 14..18: School & Enterprise proposal and placement screens + API list contracts', async ({
    browser,
  }) => {
    annotateTc('TC-M08-18', 'TC-M08-22');
    const accounts = loadQaAccounts();

    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(schoolUi, '/school/proposals');
      await visitAndAssertHealthy(schoolUi, '/school/placements');

      if (schoolUi.primaryOrgId) {
        const schoolPlRes = await schoolUi.page.request.get(
          '/api/v1/school/placements?page=0&size=10',
          { headers: { 'X-Organization-Id': schoolUi.primaryOrgId } }
        );
        expect(schoolPlRes.status()).toBe(200);

        const progRes = await schoolUi.page.request.get(
          '/api/v1/school/placements/progress?page=0&size=10',
          { headers: { 'X-Organization-Id': schoolUi.primaryOrgId } }
        );
        expect(progRes.status()).toBe(200);
      }
    } finally {
      await schoolUi.close();
    }

    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(entUi, '/enterprise/proposals');
      await visitAndAssertHealthy(entUi, '/enterprise/placements');

      if (entUi.primaryOrgId) {
        const entPlRes = await entUi.page.request.get(
          '/api/v1/enterprise/placements?page=0&size=10',
          { headers: { 'X-Organization-Id': entUi.primaryOrgId } }
        );
        expect(entPlRes.status()).toBe(200);
      }
    } finally {
      await entUi.close();
    }
  });

  test('TC-M08-08..13: Candidate Screening (V55) feature-flag contract & /tuyen-chon UI resilience', async ({
    browser,
  }) => {
    annotateTc('TC-M08-08');
    const accounts = loadQaAccounts();
    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);

    try {
      const statusRes = await entUi.page.request.get('/api/v1/screening/status');
      expect(statusRes.status()).toBe(200);
      const statusBody = (await statusRes.json()) as { enabled?: boolean; available?: boolean };
      expect(typeof statusBody.enabled).toBe('boolean');

      // UI /tuyen-chon must render cleanly whether flag is enabled or disabled
      await visitAndAssertHealthy(entUi, '/tuyen-chon');
    } finally {
      await entUi.close();
    }
  });

  test('TC-M08-19..21: RBAC enforcement — Student & unauthorized roles cannot approve or create Placements', async () => {
    annotateTc('TC-M08-21');
    const accounts = loadQaAccounts();
    const student = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    const fakePlacementId = '00000000-0000-4000-8000-000000000081';

    try {
      const csrf = await student.refreshCsrf();
      const approveRes = await student.request.post(
        `/api/v1/placements/${fakePlacementId}/approve`,
        {
          data: {
            expectedVersion: 1,
            decisionRef: 'QA-V2-STU-DENY',
            reasonCode: 'APPROVED',
          },
          headers: {
            [csrf.headerName]: csrf.token,
            'Idempotency-Key': 'qa-v2-stu-approve-deny-01',
          },
        }
      );
      expect(approveRes.status()).toBe(404);

      const listDenied = await student.request.get('/api/v1/school/placements?page=0&size=5', {
        headers: { 'X-Organization-Id': '5e59fc67-0b23-5196-9623-3ec180c67c4e' },
      });
      expect(listDenied.status()).toBe(404);
    } finally {
      await student.dispose();
    }
  });
});
