import { expect, test } from '@playwright/test';
import { expectSignedIn, openWorkspacePage } from './helpers/workspace';

test('MT06 browser creates one matching run and displays each database classification', async ({ page }, testInfo) => {
  test.skip(process.env.QA08_MT_LIVE !== 'true', 'Requires the real Qa08MatchingIT MySQL fixture');
  const demandId = process.env.QA08_MT_DEMAND!;
  const cooperationId = process.env.QA08_MT_COOPERATION!;
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(process.env.QA08_MT_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.QA08_MT_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expectSignedIn(page);
  await openWorkspacePage(page, 'Đối chiếu hồ sơ');
  await page.getByLabel('Nhu cầu đã duyệt').selectOption(cooperationId);

  const evaluation = page.waitForResponse(response =>
    response.url().endsWith('/api/v1/matching/evaluate') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Chạy Matching', exact: true }).click();
  const response = await evaluation;
  expect(response.ok()).toBeTruthy();
  expect(response.request().postDataJSON().demandId).toBe(demandId);
  const body = await response.json();
  expect(body.audience).toBe('SCHOOL');
  expect(body.summary).toMatchObject({ matched: 2, missingData: 1, notMatched: 1 });
  const runId: string = body.summary.run.matchRunId;
  expect(runId).toMatch(/^[a-f0-9-]{36}$/);
  await expect(page.locator('.matching-results-table tbody tr')).toHaveCount(2);

  for (const [state, label] of [
    ['MISSING_DATA', 'Thiếu dữ liệu (1)'],
    ['NOT_MATCH', 'Không đáp ứng (1)'],
  ]) {
    const results = page.waitForResponse(res => {
      const url = new URL(res.url());
      return url.pathname === '/api/v1/school/matching/runs/' + runId + '/candidates' &&
        url.searchParams.get('overallStatus') === state;
    });
    await page.getByRole('tab', { name: label, exact: true }).click();
    const detailResponse = await results;
    expect(detailResponse.ok()).toBeTruthy();
    const detail = await detailResponse.json();
    expect(detail.results.content).toHaveLength(1);
    expect(detail.results.content[0].overallStatus).toBe(state);
    expect(detail.results.content[0].fitScore).toBeNull();
    await expect(page.locator('.matching-results-table tbody tr')).toHaveCount(1);
  }
  await testInfo.attach('matching-run-proof', {
    body: JSON.stringify({ demandId, cooperationId, runId, counts: body.summary }),
    contentType: 'application/json',
  });
});
