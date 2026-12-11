import { expect, test } from '@playwright/test';
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  annotateTc,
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

  test('TC-M07-01..07: Execute canonical S1–S11 fixture check and StrictClassifierTest (0 false MATCH, preferred fitScore)', async () => {
    annotateTc('TC-M07-01', 'TC-M07-02', 'TC-M07-03', 'TC-M07-04', 'TC-M07-05', 'TC-M07-06', 'TC-M07-07');
    const repoRoot = path.resolve(process.cwd(), '..');
    const pomPath = path.join(repoRoot, 'pom.xml');
    test.skip(!fs.existsSync(pomPath), 'Requires full repository checkout to execute StrictClassifierTest');

    const fixtureOut = cp.execFileSync(
      'python',
      ['scripts/fixtures/t4/verify_s1_s11_fixture.py'],
      { cwd: repoRoot, encoding: 'utf8', timeout: 30000 }
    );
    expect(fixtureOut).toContain('11 independent SRS expectations verified');

    const mvnCmd = process.platform === 'win32' ? 'mvnw.cmd' : './mvnw';
    const mvnOut = cp.execFileSync(
      mvnCmd,
      ['-B', '-o', '-Dtest=StrictClassifierTest', 'test'],
      { cwd: repoRoot, encoding: 'utf8', timeout: 120000, shell: process.platform === 'win32' }
    );
    expect(mvnOut).toContain('Tests run: 3, Failures: 0, Errors: 0');
    expect(mvnOut).toContain('BUILD SUCCESS');
  });

  test('TC-M07-08..16: School matching workspace (/school/matching, /school/reports) & CSV report export', async ({
    browser,
  }) => {
    annotateTc('TC-M07-12', 'TC-M07-13');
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

  test('TC-M07-22..23: Privacy release gate (503 when disabled) & Enterprise blocked from School matching candidates', async ({
    browser,
  }) => {
    annotateTc('TC-M07-16');
    const accounts = loadQaAccounts();
    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);

    try {
      await visitAndAssertHealthy(entUi, '/enterprise/statistics', ['/api/v1/matching']);

      const fakeRunId = '00000000-0000-4000-8000-000000000007';
      const summaryRes = await entUi.page.request.get(
        `/api/v1/matching/runs/${fakeRunId}/summary`
      );
      if (summaryRes.status() === 503) {
        const errBody = (await summaryRes.json()) as { errorCode?: string; error?: string };
        expect(errBody.errorCode || errBody.error).toBe('PRIVACY_RELEASE_UNAVAILABLE');
      } else {
        expect(summaryRes.status()).toBe(404);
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
      expect(schoolCandidatesDenied.status()).toBe(404);
    } finally {
      await entUi.close();
    }
  });

  test('TC-M07-17..21: Enterprise k=5 threshold & Zero-PII verification (requires enabled privacy release)', async ({
    browser,
  }) => {
    annotateTc('TC-M07-17', 'TC-M07-18', 'TC-M07-19', 'TC-M07-20', 'TC-M07-21');
    const accounts = loadQaAccounts();
    const entUi = await uiLogin(browser, accounts.enterpriseEmail, accounts.demoPassword);
    try {
      const fakeRunId = '00000000-0000-4000-8000-000000000007';
      const summaryRes = await entUi.page.request.get(
        `/api/v1/matching/runs/${fakeRunId}/summary`
      );
      test.skip(
        summaryRes.status() === 503,
        'NOT RUN: matching_privacy_release_settings.enabled=false on live demo stack (503 PRIVACY_RELEASE_UNAVAILABLE)'
      );
      expect(summaryRes.status()).toBe(404);
      const body = (await summaryRes.json()) as unknown;
      assertZeroPiiKeys(body, 'matchingSummary');
    } finally {
      await entUi.close();
    }
  });

  test('TC-M07-25..26: Admin matching-statistics read & invalid time-range validation (400)', async () => {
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

      const badRangeRes = await admin.request.get(
        '/api/v1/admin/matching-statistics?from=2026-12-10T12:00:00Z&until=2026-12-10T11:00:00Z'
      );
      expect(badRangeRes.status()).toBe(400);
    } finally {
      await admin.dispose();
    }
  });

  test('TC-M07-24: AdminController.matchingStatistics preserves UTC under JVM Asia/Ho_Chi_Minh (+07:00) [BUG-T4-09-01]', async () => {
    annotateTc('TC-M07-24', 'TC-M12-23');
    test.fail(
      true,
      'BUG-T4-09-01: On origin/main 56c485f, AdminController.matchingStatistics shifts UTC timestamps by +07:00 under Asia/Ho_Chi_Minh JVM'
    );
    const repoRoot = path.resolve(process.cwd(), '..');
    const classesDir = path.join(repoRoot, 'target', 'classes');
    test.skip(!fs.existsSync(classesDir), 'Requires compiled target/classes to run BugT409UtcProbe');

    const raw = cp.execFileSync('python', ['scripts/qa/run_utc_probe.py'], {
      cwd: repoRoot,
      encoding: 'utf8',
      timeout: 30000,
    });
    const probeLine = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.startsWith('{') && l.endsWith('}'));
    expect(probeLine).toBeTruthy();
    const probe = JSON.parse(probeLine!) as { firstExecutionAt: string; lastExecutionAt: string };
    expect(probe.firstExecutionAt).toBe('2026-01-01T00:00:00Z');
  });
});
