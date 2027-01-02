// Regression coverage for retiring the school AI panel while retaining manual matching.
import { test, expect } from '@playwright/test';
import path from 'node:path';
const evidence = process.env.ADVISORY_EVIDENCE_DIRECTORY || 'test-results/advisory';
const id = 'a17e2026-1121-4000-8000-000000000001';
const second = 'a17e2026-1121-4000-8000-000000000002';
const run = { matchRunId: id, demandId: id, demandVersion: 2, criteriaVersion: 1,
  criteriaHash: 'a'.repeat(64), datasetSnapshotId: id, profileSnapshotVersion: 'b'.repeat(64),
  ruleVersion: 'strict-v1', taxonomyVersion: 'tax-v1', scoringVersion: 'preferred-v1', state: 'COMPLETED' };
const matches = [id, second].map((studentUserId, i) => ({ studentUserId, profileSnapshotId: studentUserId,
  profileVersion: 1, relevantHash: 'c'.repeat(64), overallStatus: 'MATCH', fitScore: 80 - i * 10, details: [] }));
const cooperate = { cooperationId: id, demandId: id, termId: id, state: 'APPROVED', version: 4 };
const capacity = { quantity: 2, placedCount: 0, activeReservations: 0, openForNomination: 2, batchVersion: null };

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T03:00:00Z'));
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url()), endpoint = url.pathname;
    if (endpoint === '/api/v1/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } });
    if (endpoint === '/api/v1/terms') return route.fulfill({ json: { content: [{ termId: id, schoolOrgId: id, termCode: 'DEMO', name: 'Kỳ demo' }], totalPages: 1 } });
    if (endpoint === '/api/v1/taxonomy/skills') return route.fulfill({ json: { skills: { content: [], totalPages: 1 } } });
    if (endpoint.endsWith('/majors')) return route.fulfill({ json: [{ code: '7480201', name: 'Công nghệ thông tin' }] });
    if (endpoint === '/api/v1/school/cooperations') return route.fulfill({ json: { content: [cooperate], totalPages: 1 } });
    if (endpoint === `/api/v1/school/cooperations/${id}`) return route.fulfill({ json: { cooperation: cooperate, demand: {
      demandId: id, state: 'READY', version: 2, criteriaVersion: 1, validationState: 'VALID', softDeletedAt: null,
      data: { title: 'Thực tập phát triển phần mềm', quantity: 2, termId: id, schoolOrgId: id, deadline: '2026-11-30T10:00:00Z',
        required: { majorCodes: ['7480201'], skills: [], dateRange: { startDate: '2026-12-01', endDate: '2026-12-31' } } },
    } } });
    if (endpoint === '/api/v1/matching/evaluate') return route.fulfill({ json: { audience: 'SCHOOL', summary: { run, matched: 2, missingData: 0, notMatched: 0 } } });
    if (endpoint.endsWith('/candidates')) return route.fulfill({ json: { run,
      results: { content: matches, page: 0, size: 25, totalElements: 2, totalPages: 1 }, annotations: {}, reviewedMatchingCount: 0,
      capabilities: { canSearchNames: true, canReviewPreferences: true, canManageAcademics: false },
    } });
    if (endpoint.endsWith('/capacity')) return route.fulfill({ json: capacity });
    if (endpoint.endsWith('/nomination-candidates')) return route.fulfill({ json: {
      candidates: { content: matches.map(match => ({ match, selectable: true, reasonCode: null })), totalPages: 1 },
    } });
    if (endpoint.endsWith('/profile')) return route.fulfill({ json: {
      studentUserId: endpoint.includes(second) ? second : id, allowedFields: ['studentCode', 'displayName', 'majorCode', 'skills'],
      data: { displayName: endpoint.includes(second) ? 'Sinh viên B' : 'Sinh viên A', studentCode: endpoint.includes(second) ? 'SYN002' : 'SYN001', majorCode: '7480201', skills: [] },
    } });
    if (endpoint.endsWith('/nominate')) return route.fulfill({ status: 201, json: { items: [{ studentUserId: id }], batchVersion: 1 } });
    return route.fulfill({ status: 404, json: { errorCode: 'UNEXPECTED_TEST_REQUEST' } });
  });
});

async function evaluate(page: import('@playwright/test').Page, query = '') {
  await page.goto('/tests/fixtures/advisory.html' + query);
  await page.getByRole('button', { name: 'Chạy Matching', exact: true }).click();
  await expect(page.getByText('Sinh viên A', { exact: true })).toBeVisible();
}

for (const width of [1440, 390]) {
  test(`manual results have no AI panel or advisory requests at ${width}px, even with legacy grants`, async ({ page }) => {
    const advisoryRequests: string[] = [];
    page.on('request', request => { if (request.url().includes('/advisories')) advisoryRequests.push(request.url()); });
    await page.setViewportSize({ width, height: 1000 });
    await evaluate(page);
    await expect(page.getByText('Sinh viên B', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Tạo.*gợi ý/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Gợi ý AI', exact: true })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'Chọn sinh viên SYN001' })).not.toBeChecked();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByRole('button', { name: 'Chạy lại Matching', exact: true }).click();
    await expect(page.getByText('Sinh viên A', { exact: true })).toBeVisible();
    expect(advisoryRequests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: path.join(evidence, `manual-matching-${width}.png`), fullPage: true });
  });
}

test('manual nomination retains explicit selection, canonical versions and handoff', async ({ page }) => {
  await evaluate(page);
  await expect(page.getByRole('button', { name: 'Đề cử sinh viên đã chọn', exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Chọn sinh viên SYN001' }).check();
  const sent = page.waitForRequest(request => request.url().endsWith('/nominate') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Đề cử (1)', exact: true }).click();
  expect((await sent).postDataJSON()).toEqual({ studentUserIds: [id], expectedDemandVersion: 2,
    expectedCriteriaVersion: 1, expectedCooperationVersion: 4, expectedBatchVersion: null });
  await page.getByRole('button', { name: 'Mở Đề xuất sinh viên →' }).click();
  await expect(page).toHaveTitle('manual-nomination-sent');
});

test('lost nomination acknowledgement retains the same idempotency key', async ({ page }) => {
  const sent: { body: string | null; key: string | undefined }[] = [];
  await page.route('**/nominate', route => {
    sent.push({ body: route.request().postData(), key: route.request().headers()['idempotency-key'] });
    return route.fulfill(sent.length === 1 ? { status: 503, json: { errorCode: 'TRANSIENT_FAILURE' } }
      : { status: 201, json: { items: [{ studentUserId: id }], batchVersion: 1 } });
  });
  await evaluate(page);
  await page.getByRole('checkbox', { name: 'Chọn sinh viên SYN001' }).check();
  await page.getByRole('button', { name: 'Đề cử (1)', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Không thể xử lý yêu cầu. Vui lòng thử lại sau.');
  await page.getByRole('button', { name: 'Đề cử (1)', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mở Đề xuất sinh viên →' })).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(sent[0].key).toBeTruthy();
});

test('full capacity still prevents manual selection', async ({ page }) => {
  await page.route('**/capacity', route => route.fulfill({ json: { ...capacity, placedCount: 2, openForNomination: 0 } }));
  await evaluate(page);
  await expect(page.getByRole('checkbox', { name: 'Chọn sinh viên SYN001' })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: 'Chọn sinh viên SYN002' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Đề cử sinh viên đã chọn', exact: true })).toBeDisabled();
});

test('legacy AI permissions alone do not enable nomination or show AI controls', async ({ page }) => {
  await evaluate(page, '?readonly=1');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Đề cử|gợi ý AI/ })).toHaveCount(0);
});
