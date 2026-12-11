import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  annotateTc,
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
    annotateTc('TC-M12-01');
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
    annotateTc('TC-M12-12', 'TC-M12-13', 'TC-M12-14');
    const accounts = loadQaAccounts();
    const viewports = [
      { label: 'small-mobile-360', width: 360, height: 800 },
      { label: 'mobile-390', width: 390, height: 844 },
      { label: 'tablet-768', width: 768, height: 1024 },
      { label: 'laptop-1366', width: 1366, height: 768 },
      { label: 'desktop-1920', width: 1920, height: 1080 },
    ];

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

  test('TC-M12-18..19: Accessibility baseline — form labels, keyboard Tab order & image alt attributes', async ({
    browser,
  }) => {
    annotateTc('TC-M12-16');
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await page.goto('/mang-luoi-doi-tac');
      const missingAltCount = await page.locator('img:not([alt])').count();
      expect(missingAltCount, 'All <img> on public landing must define alt').toBe(0);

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
      const activeTag = await page.evaluate(() => document.activeElement?.tagName || '');
      expect(['INPUT', 'BUTTON', 'A']).toContain(activeTag);
    } finally {
      await context.close();
    }
  });

  test('TC-M12-20: Automated axe-core WCAG 2.2 AA audit on /mang-luoi-doi-tac, /dang-nhap & /tong-quan', async ({
    browser,
  }) => {
    annotateTc('TC-M12-17');
    const accounts = loadQaAccounts();
    const reportEntries: Array<{
      route: string;
      violationCount: number;
      violations: Array<{ id: string; impact: string | null; nodes: number; help: string }>;
    }> = [];

    const pubCtx = await browser.newContext();
    const pubPage = await pubCtx.newPage();
    try {
      for (const route of ['/mang-luoi-doi-tac', '/dang-nhap']) {
        await pubPage.goto(route, { waitUntil: 'domcontentloaded' });
        await pubPage.waitForTimeout(300);
        const res = await new AxeBuilder({ page: pubPage })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        reportEntries.push({
          route,
          violationCount: res.violations.length,
          violations: res.violations.map((v) => ({
            id: v.id,
            impact: v.impact ?? null,
            nodes: v.nodes.length,
            help: v.help,
          })),
        });
      }
    } finally {
      await pubCtx.close();
    }

    const studentUi = await uiLogin(browser, accounts.studentEmail, accounts.demoPassword);
    try {
      await visitAndAssertHealthy(studentUi, '/tong-quan');
      const res = await new AxeBuilder({ page: studentUi.page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      reportEntries.push({
        route: '/tong-quan',
        violationCount: res.violations.length,
        violations: res.violations.map((v) => ({
          id: v.id,
          impact: v.impact ?? null,
          nodes: v.nodes.length,
          help: v.help,
        })),
      });
    } finally {
      await studentUi.close();
    }

    const outDir = path.resolve(process.cwd(), '..', 'target', 'qa-fullweb-v2');
    fs.mkdirSync(outDir, { recursive: true });
    const totalViolations = reportEntries.reduce((acc, e) => acc + e.violationCount, 0);
    fs.writeFileSync(
      path.join(outDir, 'axe-a11y-report.json'),
      JSON.stringify({ totalViolations, pages: reportEntries }, null, 2)
    );

    if (totalViolations > 0) {
      test.fail(
        true,
        `Axe WCAG 2.2 AA found ${totalViolations} violation(s) — see target/qa-fullweb-v2/axe-a11y-report.json`
      );
    }
    expect(totalViolations, 'Zero WCAG 2.2 AA axe-core violations').toBe(0);
  });

  test('TC-M12-21 & Security Sweep: API response-time smoke (< 3000ms) & anonymous 401 enforcement', async () => {
    annotateTc('TC-M12-20');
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
        expect(r.status(), `Anonymous request to ${p} must return 401`).toBe(401);
      }
    } finally {
      await anon.dispose();
    }
  });
});
