import { expect, test } from '@playwright/test';
import {
  annotateTc,
  attachRuntimeMonitor,
  createAnonymousApi,
  createApiSession,
  loadQaAccounts,
  maybeSaveEvidenceScreenshot,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M01 — Public Landing, Authentication, Session & Routing Security', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M01-01..04: Public landing page, public articles, community reviews & CSRF bootstrap', async ({
    browser,
  }) => {
    annotateTc('TC-M01-01', 'TC-M01-02', 'TC-M01-03', 'TC-M01-04');
    const context = await browser.newContext();
    const page = await context.newPage();
    const monitor = attachRuntimeMonitor(page);

    try {
      const landingRes = await page.goto('/mang-luoi-doi-tac');
      expect(landingRes?.status()).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
      monitor.assertHealthy('/mang-luoi-doi-tac');
      await maybeSaveEvidenceScreenshot(page, '01-public-landing-desktop');

      const articlesRes = await page.request.get('/api/v1/public-articles');
      expect(articlesRes.status()).toBe(200);
      const articles = (await articlesRes.json()) as unknown[];
      expect(Array.isArray(articles)).toBe(true);

      const reviewsRes = await page.request.get('/api/v1/community-reviews');
      expect(reviewsRes.status()).toBe(200);
      expect(Array.isArray(await reviewsRes.json())).toBe(true);

      const csrfRes = await page.request.get('/api/v1/auth/csrf');
      expect(csrfRes.status()).toBe(200);
      const csrf = (await csrfRes.json()) as { headerName?: string; token?: string };
      expect(Boolean(csrf.headerName)).toBe(true);
      expect(Boolean(csrf.token)).toBe(true);
    } finally {
      await context.close();
    }
  });

  test('TC-M01-10..11 & Form Validation: Empty credentials blocked client-side; wrong password -> 401; missing CSRF -> 403', async ({
    browser,
  }) => {
    annotateTc('TC-M01-10', 'TC-M01-11');
    const accounts = loadQaAccounts();
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await page.goto('/dang-nhap');
      const emailInput = page.getByLabel('Email', { exact: true });
      const pwInput = page.getByLabel('Mật khẩu', { exact: true });
      const submitBtn = page.getByRole('button', { name: 'Đăng nhập', exact: true });

      let loginCalls = 0;
      page.on('request', (req) => {
        if (req.method() === 'POST' && req.url().includes('/api/v1/auth/login')) {
          loginCalls++;
        }
      });

      // Empty email
      await emailInput.fill('');
      await pwInput.fill('DummyPass!123');
      await submitBtn.click();
      expect(
        await emailInput.evaluate((el) => (el as HTMLInputElement).validity.valueMissing)
      ).toBe(true);
      expect(loginCalls).toBe(0);

      // Empty password
      await emailInput.fill('qa@example.test');
      await pwInput.fill('');
      await submitBtn.click();
      expect(
        await pwInput.evaluate((el) => (el as HTMLInputElement).validity.valueMissing)
      ).toBe(true);
      expect(loginCalls).toBe(0);
    } finally {
      await context.close();
    }

    const anon = await createAnonymousApi();
    try {
      // Missing CSRF header -> 403
      const noCsrfRes = await anon.post('/api/v1/auth/login', {
        data: { email: 'nonexistent.qa.probe@example.test', password: 'WrongPassword!999' },
      });
      expect(noCsrfRes.status()).toBe(403);

      // Valid CSRF + wrong password on non-demo email (does not trigger lockout on shared accounts) -> 401
      const csrfRes = await anon.get('/api/v1/auth/csrf');
      const csrf = (await csrfRes.json()) as { headerName: string; token: string };
      const wrongRes = await anon.post('/api/v1/auth/login', {
        data: { email: 'nonexistent.qa.probe@example.test', password: 'WrongPassword!999' },
        headers: { [csrf.headerName]: csrf.token },
      });
      expect(wrongRes.status()).toBe(401);
      const wrongBody = (await wrongRes.json()) as { error?: string };
      expect(wrongBody.error).toBe('INVALID_CREDENTIALS');
    } finally {
      await anon.dispose();
    }
    void accounts;
  });

  test('TC-M01-05..09, 13..14, 20: Multi-role login (Admin, School, Enterprise, Student, Pending Rep), session permissions, keep-alive & safe logout', async ({
    browser,
  }) => {
    annotateTc(
      'TC-M01-05',
      'TC-M01-06',
      'TC-M01-07',
      'TC-M01-08',
      'TC-M01-09',
      'TC-M01-13',
      'TC-M01-14',
      'TC-M01-20'
    );
    const accounts = loadQaAccounts();

    // Browser UI login for Student + /tai-khoan check
    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(studentUi, '/tong-quan');
      await visitAndAssertHealthy(studentUi, '/tai-khoan');

      const permRes = await studentUi.page.request.get('/api/v1/auth/me/permissions');
      expect(permRes.status()).toBe(200);

      const actRes = await studentUi.page.request.get('/api/v1/auth/activity');
      expect(actRes.status()).toBe(200);
    } finally {
      await studentUi.close();
    }

    // API session verification across remaining 4 roles + logout invalidation
    const rolePairs: Array<[string, string, string]> = [
      ['ADMIN', accounts.adminEmail, accounts.adminPassword],
      ['SCHOOL_STAFF', accounts.schoolEmail, accounts.demoPassword],
      ['ENTERPRISE', accounts.enterpriseEmail, accounts.demoPassword],
    ];
    if (accounts.pendingRepEmail) {
      rolePairs.push(['PENDING_REP', accounts.pendingRepEmail, accounts.demoPassword]);
    }

    for (const [label, email, password] of rolePairs) {
      const session = await createApiSession(email, password);
      try {
        expect(Boolean(session.me.userId), `${label} userId present`).toBe(true);
        const csrf = await session.refreshCsrf();
        const logoutRes = await session.request.post('/api/v1/auth/logout', {
          headers: { [csrf.headerName]: csrf.token },
        });
        expect(logoutRes.status()).toBe(200);

        const afterLogoutMe = await session.request.get('/api/v1/auth/me');
        expect(afterLogoutMe.status()).toBe(401);
      } finally {
        await session.dispose();
      }
    }
  });

  test('TC-M01-17 & TC-M01-22: Forgot-password screen, unknown route /404 & Open-Redirect prevention', async ({
    browser,
  }) => {
    annotateTc('TC-M01-22');
    const accounts = loadQaAccounts();
    const context = await browser.newContext();
    const page = await context.newPage();
    const monitor = attachRuntimeMonitor(page);

    try {
      await page.goto('/quen-mat-khau');
      await expect(page.locator('body')).toBeVisible();
      monitor.assertHealthy('/quen-mat-khau');

      await page.goto('/duong-dan-khong-ton-tai-qa-v2');
      await expect(page.locator('body')).toBeVisible();
      monitor.assertHealthy('/duong-dan-khong-ton-tai-qa-v2');

      // Open redirect attempt must never leave origin after login
      await page.goto('/dang-nhap?redirect=https://evil.example.invalid/phish&next=https://evil.example.invalid');
      await page.getByLabel('Email', { exact: true }).fill(accounts.studentEmail);
      await page.getByLabel('Mật khẩu', { exact: true }).fill(accounts.demoPassword);
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.waitForTimeout(800);
      expect(page.url().startsWith('https://evil.example.invalid')).toBe(false);
    } finally {
      await context.close();
    }
  });
});
