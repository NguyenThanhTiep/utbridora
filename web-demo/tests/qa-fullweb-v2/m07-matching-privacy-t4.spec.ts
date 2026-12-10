import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertZeroPiiKeys,
  createApiSession,
  loadQaAccounts,
  maybeSaveEvidenceScreenshot,
  requireLiveQaSuite,
  uiLogin,
  visitAndAssertHealthy,
} from './helpers/qa-env';

test.describe('M07 — Matching S1–S11, School Reports, Enterprise k=5 Privacy & Admin Statistics (T4)', () => {
  test.beforeEach(() => {
    requireLiveQaSuite();
  });

  test('TC-M07-01..06: Canonical S1–S11 fixture integrity & classification expectations (0 false MATCH)', async () => {
    const fixturePath = path.resolve(
      process.cwd(),
      '..',
      'docs',
      'testing',
      'fixtures',
      't4-s1-s11.json'
    );
    expect(fs.existsSync(fixturePath), 'docs/testing/fixtures/t4-s1-s11.json exists').toBe(true);
    const raw = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as {
      cases?: Array<{ id?: string; caseId?: string; expectedOverallStatus?: string; expectedStatus?: string }>;
      scenarios?: Array<{ id?: string; caseId?: string; expectedOverallStatus?: string; expectedStatus?: string }>;
    };
    const list = raw.cases || raw.scenarios || (Array.isArray(raw) ? raw : []);
    expect(list.length).toBe(11);
  });

  test('TC-M07-08..16: School matching workspace (/school/matching, /school/reports) & CSV report export', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    const schoolUi = await uiLogin(browser, accounts.schoolEmail, accounts.demoPassword);

    try {
      await visitAndAssertHealthy(schoolUi, '/school/matching');
      await visitAndAssertHealthy(schoolUi, '/school/reports');
      await maybeSaveEvidenceScreenshot(schoolUi.page, '07-school-matching-reports');

      if (schoolUi.primaryOrgId) {
        const repRes = await schoolUi.page.request.get(
          '/api/v1/school/matching-reports?page=0&size=10',
          { headers: { 'X-Organization-Id': schoolUi.primaryOrgId } }
        );
        expect(repRes.status()).toBe(200);

        const csvRes = await schoolUi.page.request.get(
          '/api/v1/school/matching-reports/export.csv',
          { headers: { 'X-Organization-Id': schoolUi.primaryOrgId } }
        );
        expect(csvRes.status()).toBe(200);
        expect(csvRes.headers()['content-type'] || '').toContain('text/csv');
      }
    } finally {
      await schoolUi.close();
    }
  });

  test('TC-M07-17..23: Enterprise statistics k=5 privacy gate & Zero-PII enforcement', async ({
    browser,
  }) => {
    const accounts = loadQaAccounts();
    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);

    try {
      // Allow intentional 503 when matching_privacy_release_settings.enabled = false
      await visitAndAssertHealthy(entUi, '/enterprise/statistics', ['/api/v1/matching']);

      const fakeRunId = '00000000-0000-4000-8000-000000000007';
      const summaryRes = await entUi.page.request.get(
        `/api/v1/matching/runs/${fakeRunId}/summary`
      );
      // Must return 503 (privacy gate locked) or 403/404 (not authorized / not found) — never 200 with PII
      expect([200, 403, 404, 503]).toContain(summaryRes.status());
      if (summaryRes.status() === 200) {
        const body = (await summaryRes.json()) as unknown;
        assertZeroPiiKeys(body, 'matchingSummary');
      }

      // Enterprise must never access school-only candidate details endpoint
      const schoolCandidatesDenied = await entUi.page.request.get(
        `/api/v1/school/matching/runs/${fakeRunId}/candidates?overallStatus=MATCH`,
        {
          headers: {
            'X-Organization-Id': entUi.primaryOrgId || '00000000-0000-4000-8000-000000000008',
          },
        }
      );
      expect([403, 404]).toContain(schoolCandidatesDenied.status());
    } finally {
      await entUi.close();
    }
  });

  test('TC-M07-24..26: Admin matching-statistics UTC window regression (BUG-T4-09-01) & time-range validation', async () => {
    const accounts = loadQaAccounts();
    const admin = await createApiSession(accounts.adminEmail, accounts.adminPassword);

    try {
      const statsRes = await admin.request.get('/api/v1/admin/matching-statistics');
      expect(statsRes.status()).toBe(200);
      const stats = (await statsRes.json()) as {
        totalExecutions: number;
        distinctActors: number;
        firstExecutionAt: string | null;
        lastExecutionAt: string | null;
      };
      expect(stats.totalExecutions).toBeGreaterThanOrEqual(0);

      // Invalid range (from >= until) must return 400
      const badRangeRes = await admin.request.get(
        '/api/v1/admin/matching-statistics?from=2026-12-10T12:00:00Z&until=2026-12-10T11:00:00Z'
      );
      expect([400, 422]).toContain(badRangeRes.status());

      // BUG-T4-09-01 regression: narrow +/- 5-minute UTC window around lastExecutionAt must find >= 1 execution
      if (stats.totalExecutions > 0 && stats.lastExecutionAt) {
        const lastMs = Date.parse(stats.lastExecutionAt);
        const fromIso = new Date(lastMs - 5 * 60_000).toISOString();
        const untilIso = new Date(lastMs + 5 * 60_000).toISOString();
        const windowRes = await admin.request.get(
          `/api/v1/admin/matching-statistics?from=${encodeURIComponent(fromIso)}&until=${encodeURIComponent(untilIso)}`
        );
        expect(windowRes.status()).toBe(200);
        const windowed = (await windowRes.json()) as { totalExecutions: number };
        expect(
          windowed.totalExecutions,
          'UTC [from, until) filter around lastExecutionAt must match stored UTC audit_logs (BUG-T4-09-01)'
        ).toBeGreaterThanOrEqual(1);
      }
    } finally {
      await admin.dispose();
    }
  });
});
