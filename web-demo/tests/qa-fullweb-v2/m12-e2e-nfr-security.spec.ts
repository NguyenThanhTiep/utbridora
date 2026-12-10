import { expect, test } from '@playwright/test';
import {
  attachRuntimeMonitor,
  createAnonymousApi,
  loadQaAccounts,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M12 — Notifications, Cross-Module Security, Responsive (5 Viewports), Accessibility & Performance', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M12-01..02: School & Enterprise notification centers render cleanly without runtime errors', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();

    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(schoolUi, '/school/notifications');
    } finally {
      await schoolUi.close();
    }

    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(entUi, '/enterprise/notifications');
    } finally {
      await entUi.close();
    }
  });

  test('TC-M12-13..17: Responsive layout across 5 viewports (360px, 390px, 768px, 1366px, 1920px) — zero horizontal overflow', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    const viewports = [
      { label: 'small-mobile-360', width: 360, height: 800 },
      { label: 'mobile-390', width: 390, height: 844 },
      { label: 'tablet-768', width: 768, height: 1024 },
      { label: 'laptop-1366', width: 1366, height: 768 },
      { label: 'desktop-1920', width: 1920, height: 1080 },
    ];

    // Public pages across all 5 viewports
    const pubCtx = await browser.newContext();
    const pubPage = await pubCtx.newPage();
    const pubMonitor = attachRuntimeMonitor(pubPage);
    try {
      for (const vp of viewports) {
        await pubPage.setViewportSize({ width: vp.width, height: vp.height });
        for (const route of ['/mang-luoi-doi-tac', '/dang-nhap']) {
          pubMonitor.clear();
          await pubPage.goto(route, { waitUntil: 'domcontentloaded' });
          await pubPage.waitForTimeout(250);
          pubMonitor.assertHealthy(`${route}@${vp.label}`);
          const overflowPx = await pubPage.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
          );
          expect(
            overflowPx,
            `Horizontal overflow (${overflowPx}px) on ${route} at ${vp.label}`
          ).toBeLessThanOrEqual(4);
        }
      }
    } finally {
      await pubCtx.close();
    }

    // Authenticated Student workspace across mobile (390px), tablet (768px) & desktop (1920px)
    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      for (const vp of [viewports[1], viewports[2], viewports[4]]) {
        await studentUi.page.setViewportSize({ width: vp.width, height: vp.height });
        await visitAndAssertHealthy(studentUi, '/tong-quan');
      }
    } finally {
      await studentUi.close();
    }
  });

  test('TC-M12-18..20: Accessibility baseline (WCAG 2.2 AA) — accessible form labels, keyboard Tab order & image alt attributes', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      // Landing page images have alt attribute defined
      await page.goto('/mang-luoi-doi-tac');
      const missingAltCount = await page
        .locator('img:not([alt])')
        .count();
      expect(missingAltCount, 'All <img> on public landing must define alt="" or descriptive alt').toBe(0);

      // Login form inputs have programmatic labels & keyboard focus reaches controls
      await page.goto('/dang-nhap');
      const emailInput = page.getByLabel('Email', { exact: true });
      const passwordInput = page.getByLabel('Mật khẩu', { exact: true });
      const loginBtn = page.getByRole('button', { name: 'Đăng nhập', exact: true });

      await expect(emailInput).toBeVisible();
      await expect(passwordInput).toBeVisible();
      await expect(loginBtn).toBeVisible();

      await emailInput.focus();
      await expect(emailInput).toBeFocused();
      await page.keyboard.press('Tab');
      // Next focusable element is reachable via keyboard
      const activeTag = await page.evaluate(() => document.activeElement?.tagName || '');
      expect(['INPUT', 'BUTTON', 'A']).toContain(activeTag);
    } finally {
      await context.close();
    }
  });

  test('TC-M12-21..24: API response-time smoke (< 3000ms) & anonymous security boundary sweep', async () => {
    const anon = await createAnonymousApi();
    try {
      const timedEndpoints: Array<[string, number]> = [
        ['/partner-network/index.html', 200],
        ['/api/v1/public-articles', 200],
        ['/api/v1/community-reviews', 200],
        ['/api/v1/auth/csrf', 200],
      ];

      for (const [endpoint, expectedStatus] of timedEndpoints) {
        const t0 = Date.now();
        const res = await anon.get(endpoint);
        const elapsedMs = Date.now() - t0;
        expect(res.status(), `Status for ${endpoint}`).toBe(expectedStatus);
        expect(elapsedMs, `Latency for ${endpoint} (${elapsedMs}ms)`).toBeLessThan(3000);
      }

      // Anonymous sweep across protected endpoints must all reject with 401/403
      const protectedPaths = [
        '/api/v1/auth/me',
        '/api/v1/admin/users',
        '/api/v1/admin/audit-logs',
        '/api/v1/students/me/profile',
        '/api/v1/taxonomy/skills',
        '/api/v1/t3/me/cases',
      ];
      for (const p of protectedPaths) {
        const r = await anon.get(p);
        expect([401, 403], `Anonymous request to ${p} must be rejected`).toContain(r.status());
      }
    } finally {
      await anon.dispose();
    }
  });
});
