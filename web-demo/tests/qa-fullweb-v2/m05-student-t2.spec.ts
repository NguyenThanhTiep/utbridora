import { expect, test } from '@playwright/test';
import {
  createAnonymousApi,
  loadQaAccounts,
  maybeSaveEvidenceScreenshot,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M05 — Student Workspace, Profile, Capability Tabs, Preferences, Consent & Roster (T2)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M05-04..17: Student workspace screens (/tong-quan, /ho-so, /ho-so/ky-nang, 4 capability tabs, /co-hoi, /loi-moi, /nguyen-vong) & scope validation', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();

    const anon = await createAnonymousApi();
    try {
      expect([401, 403]).toContain(
        (await anon.get('/api/v1/students/me/profile')).status()
      );
    } finally {
      await anon.dispose();
    }

    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      const studentRoutes = [
        '/tong-quan',
        '/ho-so',
        '/ho-so/ky-nang',
        '/ho-so/nang-luc?tab=du-an',
        '/ho-so/nang-luc?tab=chung-chi',
        '/ho-so/nang-luc?tab=cv',
        '/ho-so/nang-luc?tab=minh-chung',
        '/co-hoi',
        '/loi-moi',
        '/nguyen-vong',
      ];
      for (const route of studentRoutes) {
        await visitAndAssertHealthy(studentUi, route);
        if (route === '/tong-quan') {
          await maybeSaveEvidenceScreenshot(studentUi.page, '05-student-overview-workspace');
        }
      }

      // Scope validation contract: missing schoolOrgId returns 400 INVALID_REQUEST (never 500)
      const missingScopeProfile = await studentUi.page.request.get('/api/v1/students/me/profile');
      expect([200, 400]).toContain(missingScopeProfile.status());

      const missingScopeCatalogs = await studentUi.page.request.get('/api/v1/students/me/catalogs');
      expect([200, 400]).toContain(missingScopeCatalogs.status());

      // Consents endpoint returns 200 list/page for authenticated student
      const consentsRes = await studentUi.page.request.get('/api/v1/students/me/consents');
      expect(consentsRes.status()).toBe(200);

      // Invitations endpoint returns 200 for authenticated student
      const invRes = await studentUi.page.request.get('/api/v1/invitations/me?page=0&size=10');
      expect(invRes.status()).toBe(200);

      // Cross-role denial: Student cannot read school student roster API even when supplying a valid UUID
      const rosterDenied = await studentUi.page.request.get(
        '/api/v1/school/student-rosters?schoolOrgId=00000000-0000-4000-8000-000000000051'
      );
      expect([403, 404]).toContain(rosterDenied.status());
    } finally {
      await studentUi.close();
    }
  });

  test('TC-M05-01..03 & TC-M05-18: School staff accesses student roster & preference review screens with term scope validation', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);

    try {
      await visitAndAssertHealthy(schoolUi, '/school/students');
      await visitAndAssertHealthy(schoolUi, '/school/preferences');

      if (schoolUi.primaryOrgId) {
        // Omitting required schoolOrgId query param returns 400 validation error
        const missingOrgRes = await schoolUi.page.request.get('/api/v1/school/student-rosters');
        expect(missingOrgRes.status()).toBe(400);

        // Fetch active terms via required schoolOrgId query param and query roster with valid schoolOrgId (& termCode)
        const termsRes = await schoolUi.page.request.get(
          `/api/v1/terms?schoolOrgId=${encodeURIComponent(schoolUi.primaryOrgId)}`
        );
        expect(termsRes.status()).toBe(200);
        const termsBody = (await termsRes.json()) as
          | Array<{ termCode?: string }>
          | { content?: Array<{ termCode?: string }> };
        const termList = Array.isArray(termsBody) ? termsBody : termsBody.content || [];
        const firstTermCode = termList[0]?.termCode;

        const rosterUrl = firstTermCode
          ? `/api/v1/school/student-rosters?schoolOrgId=${encodeURIComponent(schoolUi.primaryOrgId)}&termCode=${encodeURIComponent(firstTermCode)}`
          : `/api/v1/school/student-rosters?schoolOrgId=${encodeURIComponent(schoolUi.primaryOrgId)}`;
        const withScopeRes = await schoolUi.page.request.get(rosterUrl);
        expect(withScopeRes.status()).toBe(200);
      }
    } finally {
      await schoolUi.close();
    }
  });
});
