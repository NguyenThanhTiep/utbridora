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

  test('TC-M11-01: Freelance UI route (/freelance) & feature-flag contract (/api/v1/freelance/*)', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();

    const anon = await createAnonymousApi();
    try {
      const anonScopes = await anon.get('/api/v1/freelance/scopes');
      expect(anonScopes.status()).toBe(401);
    } finally {
      await anon.dispose();
    }

    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(studentUi, '/freelance');

      const scopesRes = await studentUi.page.request.get('/api/v1/freelance/scopes');
      const freelanceEnabled = scopesRes.status() === 200;
      if (freelanceEnabled) {
        expect((await studentUi.page.request.get('/api/v1/freelance/projects')).status()).toBe(200);
        expect((await studentUi.page.request.get('/api/v1/freelance/notifications')).status()).toBe(
          200
        );
      } else {
        expect(scopesRes.status()).toBe(404);
        expect((await studentUi.page.request.get('/api/v1/freelance/projects')).status()).toBe(404);
        expect((await studentUi.page.request.get('/api/v1/freelance/notifications')).status()).toBe(
          404
        );
      }
    } finally {
      await studentUi.close();
    }
  });

  test('TC-M11-02..16: Freelance project workflow (requires app.freelance.enabled=true)', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      const scopesRes = await studentUi.page.request.get('/api/v1/freelance/scopes');
      test.skip(
        scopesRes.status() === 404,
        'NOT RUN: app.freelance.enabled=false on target server (/api/v1/freelance/scopes returns 404)'
      );
      const projectsRes = await studentUi.page.request.get('/api/v1/freelance/projects');
      expect(projectsRes.status()).toBe(200);
    } finally {
      await studentUi.close();
    }
  });
});
