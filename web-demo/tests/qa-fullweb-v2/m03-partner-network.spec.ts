import { expect, test } from '@playwright/test';
import {
  annotateTc,
  createAnonymousApi,
  loadQaAccounts,
  maybeSaveEvidenceScreenshot,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M03 — Partner Directory, Connections, Review Cases & Public Communications', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M03-01..03: Guest denied discovery API (401); Student sees limited discovery without contact leakage & is blocked from full directory', async ({
    browser,
  }) => {
    annotateTc('TC-M03-01');
    const accounts = loadQaAccounts();
    const anon = await createAnonymousApi();
    try {
      const guestRes = await anon.get('/api/v1/partner-discovery');
      expect(guestRes.status()).toBe(401);
    } finally {
      await anon.dispose();
    }

    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(studentUi, '/partners/discovery');

      const discRes = await studentUi.page.request.get('/api/v1/partner-discovery?size=25');
      expect(discRes.status()).toBe(200);
      const discData = (await discRes.json()) as {
        items?: Array<Record<string, unknown>>;
      };
      expect(Array.isArray(discData.items)).toBe(true);
      for (const item of discData.items || []) {
        expect('contacts' in item, 'Discovery payload must omit private contacts').toBe(false);
      }

      const fullDirDenied = await studentUi.page.request.get('/api/v1/partner-directory', {
        headers: { 'X-Organization-Id': '5e59fc67-0b23-5196-9623-3ec180c67c4e' },
      });
      expect(fullDirDenied.status()).toBe(404);
    } finally {
      await studentUi.close();
    }
  });

  test('TC-M03-04: Pending representative cannot access verified full partner directory', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    test.skip(!accounts.pendingRepEmail, 'No pending representative configured');

    const pendingUi = await uiLogin(browser, accounts.pendingRepEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(pendingUi, '/partners/directory');
      const fullRes = await pendingUi.page.request.get('/api/v1/partner-directory', {
        headers: { 'X-Organization-Id': pendingUi.primaryOrgId },
      });
      expect(fullRes.status()).toBe(404);
    } finally {
      await pendingUi.close();
    }
  });

  test('TC-M03-05..14: Verified enterprise accesses full partner directory, profile management, connections, review cases & notifications', async ({
    browser,
  }) => {
    annotateTc('TC-M03-02', 'TC-M03-11');
    const accounts = loadQaAccounts();
    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);

    try {
      const wsQuery = entUi.primaryOrgId ? `?workspace=${entUi.primaryOrgId}` : '';
      await visitAndAssertHealthy(entUi, `/partners/directory${wsQuery}`);
      await maybeSaveEvidenceScreenshot(entUi.page, '03-enterprise-partner-directory');
      await visitAndAssertHealthy(entUi, `/partners/manage${wsQuery}`);
      await visitAndAssertHealthy(entUi, `/partners/connections${wsQuery}`);
      await visitAndAssertHealthy(entUi, `/partners/review-cases${wsQuery}`);
      await visitAndAssertHealthy(entUi, `/partners/notifications${wsQuery}`);

      if (entUi.primaryOrgId) {
        const dirRes = await entUi.page.request.get('/api/v1/partner-directory?size=10', {
          headers: { 'X-Organization-Id': entUi.primaryOrgId },
        });
        expect(dirRes.status()).toBe(200);
        const dirBody = (await dirRes.json()) as { items?: Array<Record<string, unknown>> };
        expect(Array.isArray(dirBody.items)).toBe(true);
      }
    } finally {
      await entUi.close();
    }
  });

  test('TC-M03-15..20: Admin manages publication campaigns, review cases, community reviews & public articles', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    const adminUi = await uiLogin(browser, accounts.adminEmail, accounts.adminPassword);

    try {
      await visitAndAssertHealthy(adminUi, '/admin/partner-publication-campaigns');
      await visitAndAssertHealthy(adminUi, '/admin/review-cases');
      await visitAndAssertHealthy(adminUi, '/admin/community-reviews');
      await visitAndAssertHealthy(adminUi, '/admin/articles');

      const revRes = await adminUi.page.request.get('/api/v1/admin/community-reviews');
      expect(revRes.status()).toBe(200);

      const artRes = await adminUi.page.request.get('/api/v1/admin/public-articles');
      expect(artRes.status()).toBe(200);
    } finally {
      await adminUi.close();
    }
  });
});
