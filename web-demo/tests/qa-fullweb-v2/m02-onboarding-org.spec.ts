import { expect, test } from '@playwright/test';
import {
  annotateTc,
  attachRuntimeMonitor,
  createApiSession,
  loadQaAccounts,
  maybeSaveEvidenceScreenshot,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M02 — Organization Onboarding, Digital Signature & 2-Admin Governance', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M02-01..02: Public organization registration page (/dang-ky-to-chuc) renders cleanly without JS/5xx errors', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const monitor = attachRuntimeMonitor(page);

    try {
      const res = await page.goto('/dang-ky-to-chuc');
      expect(res?.status()).toBe(200);
      await expect(page.locator('body')).toBeVisible();
      monitor.assertHealthy('/dang-ky-to-chuc');
      await maybeSaveEvidenceScreenshot(page, '02-org-registration-wizard');
    } finally {
      await context.close();
    }
  });

  test('TC-M02-05..07: Pending representative accesses /onboarding & organization-applications within own scope', async ({
    browser,
  }) => {
    annotateTc('TC-M02-03');
    const accounts = loadQaAccounts();
    test.skip(!accounts.pendingRepEmail, 'No pending representative configured in QA login file');

    const pendingUi = await uiLogin(browser, accounts.pendingRepEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(pendingUi, '/onboarding');

      const statusRes = await pendingUi.page.request.get('/api/v1/onboarding/status');
      expect(statusRes.status()).toBe(200);

      const appsRes = await pendingUi.page.request.get('/api/v1/organization-applications');
      expect(appsRes.status()).toBe(200);
    } finally {
      await pendingUi.close();
    }
  });

  test('TC-M02-09..14: Admin accesses organization applications & sensitive 2-Admin governance screens', async ({
    browser,
  }) => {
    annotateTc('TC-M02-09');
    const accounts = loadQaAccounts();
    const adminUi = await uiLogin(browser, accounts.adminEmail, accounts.adminPassword);

    try {
      await visitAndAssertHealthy(adminUi, '/admin/organization-applications');
      await visitAndAssertHealthy(adminUi, '/admin/sensitive-decisions');

      const appsRes = await adminUi.page.request.get('/api/v1/organization-applications');
      expect(appsRes.status()).toBe(200);
    } finally {
      await adminUi.close();
    }
  });

  test('TC-M02-18..22: School setup screen & RBAC denial for non-admin attempting admin governance', async ({
    browser,
  }) => {
    annotateTc('TC-M02-21');
    const accounts = loadQaAccounts();
    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(schoolUi, '/school/setup');
    } finally {
      await schoolUi.close();
    }

    const studentApi = await createApiSession(accounts.studentEmail, accounts.demoPassword);
    try {
      const csrf = await studentApi.refreshCsrf();
      const forbiddenCreateOrg = await studentApi.request.post('/api/v1/admin/organizations', {
        data: { name: 'Unauthorized QA Org', type: 'ENTERPRISE' },
        headers: { [csrf.headerName]: csrf.token },
      });
      expect(forbiddenCreateOrg.status()).toBe(403);
    } finally {
      await studentApi.dispose();
    }
  });
});
