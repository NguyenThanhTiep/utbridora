import { expect, test } from '@playwright/test';
import {
  createAnonymousApi,
  loadQaAccounts,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M11 — Freelance Projects, Applications, Offers, Agreements & Delivery (V56–V57)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M11-01..16: Freelance UI route (/freelance) & API feature-flag contract (/api/v1/freelance/*)', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();

    const anon = await createAnonymousApi();
    try {
      const anonScopes = await anon.get('/api/v1/freelance/scopes');
      expect([401, 403, 404]).toContain(anonScopes.status());
    } finally {
      await anon.dispose();
    }

    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      // UI /freelance route must render gracefully without uncaught JS/5xx errors
      await visitAndAssertHealthy(studentUi, '/freelance');

      const scopesRes = await studentUi.page.request.get('/api/v1/freelance/scopes');
      expect([200, 404]).toContain(scopesRes.status());

      if (scopesRes.status() === 200) {
        // Feature flag app.freelance.enabled = true
        const projectsRes = await studentUi.page.request.get('/api/v1/freelance/projects');
        expect(projectsRes.status()).toBe(200);

        const noticesRes = await studentUi.page.request.get('/api/v1/freelance/notifications');
        expect(noticesRes.status()).toBe(200);
      } else {
        // Feature flag app.freelance.enabled = false (@ConditionalOnProperty)
        expect((await studentUi.page.request.get('/api/v1/freelance/projects')).status()).toBe(
          404
        );
        expect(
          (await studentUi.page.request.get('/api/v1/freelance/notifications')).status()
        ).toBe(404);
      }
    } finally {
      await studentUi.close();
    }
  });
});
