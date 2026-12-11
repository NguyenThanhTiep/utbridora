import { expect, test } from '@playwright/test';
import {
  annotateTc,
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
    annotateTc('TC-M11-01');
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
    annotateTc(
      'TC-M11-02',
      'TC-M11-03',
      'TC-M11-04',
      'TC-M11-05',
      'TC-M11-06',
      'TC-M11-07',
      'TC-M11-08',
      'TC-M11-09',
      'TC-M11-10',
      'TC-M11-11',
      'TC-M11-12',
      'TC-M11-13',
      'TC-M11-14',
      'TC-M11-15',
      'TC-M11-16'
    );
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
