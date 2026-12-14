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

test.describe('M06 — Enterprise Tax Verification, Demands & School Cooperation Workflow (T5-A)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M06-01..10: Enterprise portal screens (/enterprise/overview, /verifications, /demands, /cooperations) & Demand API read', async ({
    browser,
  }) => {
    annotateTc('TC-M06-01', 'TC-M06-06');
    const accounts = loadQaAccounts();
    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);

    try {
      await visitAndAssertHealthy(entUi, '/enterprise/overview');
      await visitAndAssertHealthy(entUi, '/enterprise/verifications');
      await visitAndAssertHealthy(entUi, '/enterprise/demands');
      await visitAndAssertHealthy(entUi, '/enterprise/cooperations');

      if (entUi.primaryOrgId) {
        const demandsRes = await entUi.page.request.get(
          '/api/v1/enterprise/demands?page=0&size=10',
          { headers: { 'X-Organization-Id': entUi.primaryOrgId } }
        );
        expect(demandsRes.status()).toBe(200);
      }
    } finally {
      await entUi.close();
    }
  });

  test('TC-M06-11..18: School portal screens (/school/overview, /verifications, /cooperations) & approved cooperations read', async ({
    browser,
  }) => {
    annotateTc('TC-M06-12', 'TC-M06-19');
    const accounts = loadQaAccounts();
    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);

    try {
      await visitAndAssertHealthy(schoolUi, '/school/overview');
      await visitAndAssertHealthy(schoolUi, '/school/verifications');
      await visitAndAssertHealthy(schoolUi, '/school/cooperations');
      await maybeSaveEvidenceScreenshot(schoolUi.page, '06-school-cooperations-portal');

      if (schoolUi.primaryOrgId) {
        const coopRes = await schoolUi.page.request.get(
          '/api/v1/school/cooperations?state=APPROVED&page=0&size=10',
          { headers: { 'X-Organization-Id': schoolUi.primaryOrgId } }
        );
        expect(coopRes.status()).toBe(200);

        const termsRes = await schoolUi.page.request.get(
          `/api/v1/terms?schoolOrgId=${encodeURIComponent(schoolUi.primaryOrgId)}`
        );
        expect(termsRes.status()).toBe(200);
      }
    } finally {
      await schoolUi.close();
    }
  });

  test('TC-M06-19..22: Cross-tenant & cross-role isolation on Enterprise Demands & School Cooperations', async () => {
    const accounts = loadQaAccounts();
    const student = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    const enterprise = await createApiSession(accounts.enterpriseEmail, accounts.demoPassword);
    const school = await createApiSession(accounts.schoolEmail, accounts.demoPassword);

    try {
      // Student cannot read enterprise demands or school cooperations
      const stuDemandRes = await student.request.get('/api/v1/enterprise/demands?page=0&size=5', {
        headers: { 'X-Organization-Id': enterprise.primaryOrgId || '00000000-0000-4000-8000-000000000002' },
      });
      expect(stuDemandRes.status()).toBe(403);

      // Enterprise cannot spoof School's X-Organization-Id to read school cooperations
      if (school.primaryOrgId) {
        const spoofSchoolRes = await enterprise.request.get(
          '/api/v1/school/cooperations?page=0&size=5',
          { headers: { 'X-Organization-Id': school.primaryOrgId } }
        );
        expect(spoofSchoolRes.status()).toBe(404);
      }

      // School cannot spoof Enterprise's X-Organization-Id to read enterprise private demands
      if (enterprise.primaryOrgId) {
        const spoofEntRes = await school.request.get(
          '/api/v1/enterprise/demands?page=0&size=5',
          { headers: { 'X-Organization-Id': enterprise.primaryOrgId } }
        );
        expect(spoofEntRes.status()).toBe(403);
      }
    } finally {
      await student.dispose();
      await enterprise.dispose();
      await school.dispose();
    }
  });
});
