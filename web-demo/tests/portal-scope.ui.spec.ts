import { expect, test, type Page } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';

const org = '11111111-1111-4111-8111-111111111111';
const schoolA = '22222222-2222-4222-8222-222222222222', schoolB = '33333333-3333-4333-8333-333333333333';
const unrelatedSchool = '77777777-7777-4777-8777-777777777777';
const termA = '44444444-4444-4444-8444-444444444441', termA2 = '44444444-4444-4444-8444-444444444442', termB = '44444444-4444-4444-8444-444444444443';
const records = [[schoolA, termA, 'Nhu cầu trường A kỳ 1'], [schoolA, termA2, 'Nhu cầu trường A kỳ 2'], [schoolB, termB, 'Nhu cầu trường B kỳ 1']].map(([schoolOrgId, termId, title], index) => {
  const id = `55555555-5555-4555-8555-55555555555${index}`;
  const demand = { demandId: `demand-${index}`, enterpriseOrgId: org, cooperationId: id, state: 'READY', version: 2, criteriaVersion: 1, validationState: 'VALID', softDeletedAt: null,
    data: { schoolOrgId, termId, title, quantity: 3, description: title, location: null, benefits: null, deadline: '2027-01-01T00:00:00Z',
      required: { majorCodes: [], skills: [], dateRange: { startDate: '2027-02-01', endDate: '2027-05-01' } }, preferred: [], academicCatalogVersion: 'v1', taxonomyVersion: 'v1' } };
  return { demand, cooperation: { cooperationId: id, demandId: demand.demandId, schoolOrgId, enterpriseOrgId: org, termId, state: 'APPROVED', submissionNo: 1, version: 3 }, feedback: null };
});
const rows = (content: unknown[]) => ({ content, page: 0, size: 25, totalElements: content.length, totalPages: content.length ? 1 : 0 });
const counters = { target: 3, placed: 0, pending: 0, remaining: 3 };
async function captureOverview(page: Page, name: string) {
  if (process.env.OVERVIEW_SCREENSHOT_DIR) await page.screenshot({ path: process.env.OVERVIEW_SCREENSHOT_DIR + '/' + name + '.png', fullPage: false });
}

test('enterprise overview with no records offers a start action and creation retains all eligible schools', async ({ page }) => {
  await setup(page, { recordIndexes: [] });
  await expect(page.getByText('Chưa có hồ sơ làm việc với nhà trường', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Trường theo dõi', exact: true })).toHaveCount(0);
  await captureOverview(page, 'overview-no-related-schools');
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh với trường', exact: true }).click();
  const schools = page.getByRole('combobox', { name: 'Trường theo dõi', exact: true });
  await expect(schools.locator('option', { hasText: 'Trường chưa có hồ sơ' })).toHaveCount(1);
});

test('enterprise overview with one related school shows its name and enables that school terms', async ({ page }) => {
  const requests = await setup(page, { recordIndexes: [0] });
  await expect(page.locator('.notification-scope output')).toHaveText('Trường A');
  await expect(page.getByRole('combobox', { name: 'Trường theo dõi', exact: true })).toHaveCount(0);
  const terms = page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true });
  await expect(terms).toBeEnabled();
  await captureOverview(page, 'overview-one-related-school');
  await terms.selectOption(termA);
  await expect.poll(() => requests.some(row => row.path === '/enterprise/demands' && row.school === schoolA && row.term === termA)).toBe(true);
});

test('enterprise overview includes a draft verification without requiring approved cooperation', async ({ page }) => {
  await setup(page, { recordIndexes: [], verificationSchools: [schoolB] });
  await expect(page.locator('.notification-scope output')).toHaveText('Trường B');
  await expect(page.getByText('Chưa có hồ sơ làm việc với nhà trường', { exact: true })).toHaveCount(0);
});

test('enterprise overview keeps both related schools when filtering and excludes the unrelated catalog entry', async ({ page }) => {
  await setup(page, { recordIndexes: [0, 2] });
  const schools = page.getByRole('combobox', { name: 'Trường theo dõi', exact: true });
  await expect(schools.locator('option')).toHaveText(['Tất cả trường', 'Trường A', 'Trường B']);
  await captureOverview(page, 'overview-related-schools');
  await schools.selectOption(schoolA);
  await expect(schools).toHaveValue(schoolA);
  await expect(schools.locator('option')).toHaveText(['Tất cả trường', 'Trường A', 'Trường B']);
  await schools.selectOption(schoolB);
  await expect(schools).toHaveValue(schoolB);
  await openWorkspacePage(page, 'Nhu cầu thực tập');
  await expect(schools.locator('option', { hasText: 'Trường chưa có hồ sơ' })).toHaveCount(1);
});

test('enterprise overview reads every demand page before presenting related school choices', async ({ page }) => {
  await setup(page, { recordIndexes: [0, 2], demandPages: true });
  await expect(page.getByRole('combobox', { name: 'Trường theo dõi', exact: true }).locator('option')).toHaveText(['Tất cả trường', 'Trường A', 'Trường B']);
});

test('enterprise overview source failure does not become an empty relationship or successful zero', async ({ page }) => {
  await setup(page, { recordIndexes: [], failDemands: true });
  await expect(page.locator('.portal-context-error')).toBeVisible();
  await expect(page.getByText('Chưa có hồ sơ làm việc với nhà trường', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tạo hồ sơ xác minh với trường', exact: true })).toHaveCount(0);
});

test('enterprise overview clears an old school filter when the enterprise has no related records', async ({ page }) => {
  await setup(page, { recordIndexes: [] });
  await page.goto(`/enterprise/overview?orgId=${org}&schoolId=${schoolA}`);
  await expect(page.getByText('Chưa có hồ sơ làm việc với nhà trường', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Trường theo dõi', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bỏ lọc trường', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bỏ lọc trường', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tạo hồ sơ xác minh với trường', exact: true })).toBeVisible();
});

test('enterprise draft shortcut counts effective statuses and opens only drafts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await setup(page, { startUrl: '/enterprise/demands' });
  const draft = { ...records[0].demand, state: 'DRAFT', cooperationId: null };
  const needsChanges = { ...records[1].demand, state: 'DRAFT' };
  const deleted = { ...records[2].demand, state: 'DRAFT', cooperationId: null, softDeletedAt: '2026-12-01T00:00:00Z' };
  await page.route('**/api/v1/enterprise/demands?**', route => route.fulfill({ json: rows([draft, needsChanges, deleted]) }));
  await page.route('**/api/v1/enterprise/cooperations?**', route => route.fulfill({ json: rows([{ ...records[1].cooperation, state: 'NEEDS_CHANGES' }]) }));
  await page.goto('/enterprise/overview');
  const card = page.getByRole('button', { name: /Bản nháp nhu cầu/ });
  await expect(card.locator('strong')).toHaveText('1');
  await card.click();
  await expect(page.getByLabel('Trạng thái nhu cầu', { exact: true })).toHaveValue('DRAFT');
  await expect(page.locator('.demand-clickable-row')).toHaveCount(1);
  await expect(page.locator('.demand-clickable-row')).toContainText(draft.data.title);
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page.getByLabel('Trạng thái nhu cầu', { exact: true })).toHaveValue('');
});

async function setup(page: Page, options: { recordIndexes?: number[]; verificationSchools?: string[]; failDemands?: boolean; demandPages?: boolean; startUrl?: string } = {}) {
  const sourceRecords = options.recordIndexes ? options.recordIndexes.map(index => records[index]) : records;
  const queries: { path: string; school: string | null; term: string | null }[] = [];
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname.replace('/api/v1', ''), q = url.searchParams;
    const selected = sourceRecords.filter(record => (!q.get('schoolOrgId') || record.cooperation.schoolOrgId === q.get('schoolOrgId')) && (!q.get('termId') || record.cooperation.termId === q.get('termId')));
    if (path === '/auth/me') return route.fulfill({ json: { userId: 'scope-viewer', email: 'scope@example.test', displayName: 'Người kiểm tra', memberships: [{ role: 'ENTERPRISE', organizationId: org }] } });
    if (path === '/auth/me/permissions') return route.fulfill({ json: [{ role: 'ENTERPRISE', organizationId: org, permissions: ['cooperation:enterprise:create'] }] });
    if (path === '/t3/context-assignments/me') return route.fulfill({ json: [] });
    if (path === '/organization-mandates') return route.fulfill({ json: rows([]) });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'scope-fixture' } });
    if (path === '/cooperation/organizations') return route.fulfill({ json: [{ id: org, name: 'Doanh nghiệp kiểm thử', type: 'ENTERPRISE' }] });
    if (path.endsWith('/demand-references/schools')) return route.fulfill({ json: rows([{ schoolOrgId: schoolA, name: 'Trường A' }, { schoolOrgId: schoolB, name: 'Trường B' }, { schoolOrgId: unrelatedSchool, name: 'Trường chưa có hồ sơ' }]) });
    if (path.endsWith('/demand-references/terms')) return route.fulfill({ json: rows(records.filter(row => row.cooperation.schoolOrgId === q.get('schoolOrgId')).map((row, index) => ({ termId: row.cooperation.termId, termCode: `Kỳ ${index + 1}`, status: 'ACTIVE' }))) });
    if (path.endsWith('/demands') || path.endsWith('/cooperations') || path.endsWith('/placements/progress')) {
      queries.push({ path, school: q.get('schoolOrgId'), term: q.get('termId') });
      if (path.endsWith('/demands')) {
        if (options.failDemands) return route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } });
        if (options.demandPages) { const currentPage = Number(q.get('page') || 0); return route.fulfill({ json: { content: selected.slice(currentPage, currentPage + 1).map(row => row.demand), page: currentPage, size: 1, totalElements: selected.length, totalPages: selected.length } }); }
        return route.fulfill({ json: rows(selected.map(row => row.demand)) });
      }
      if (path.endsWith('/cooperations')) return route.fulfill({ json: rows(options.demandPages ? [] : selected.map(row => row.cooperation)) });
      return route.fulfill({ json: { ...rows(selected.map(row => ({ title: row.demand.data.title,
        ...row.cooperation, schoolName: row.cooperation.schoolOrgId === schoolA ? 'Trường A' : 'Trường B', enterpriseName: 'Doanh nghiệp kiểm thử', termCode: 'Kỳ kiểm thử', cooperationState: 'APPROVED', status: 'SHORT', counters }))),
        totals: { ...counters, target: selected.length * 3, remaining: selected.length * 3 }, schools: [{ id: schoolA, name: 'Trường A' }, { id: schoolB, name: 'Trường B' }], terms: records.map((row, index) => ({ id: row.cooperation.termId, name: `Kỳ tham chiếu ${index + 1}` })) } });
    }
    if (path.endsWith('/verifications')) return route.fulfill({ json: rows((options.verificationSchools || []).map((schoolOrgId, index) => ({ verificationId: 'verification-' + index, enterpriseOrgId: org, state: 'DRAFT', version: 1, data: { schoolOrgId, registeredName: 'Doanh nghiệp kiểm thử' } }))) });
    const detail = records.find(row => path === '/enterprise/cooperations/' + row.cooperation.cooperationId);
    if (detail) return route.fulfill({ json: detail });
    if (path.endsWith('/proposals') || path.endsWith('/proposal-batches') || path.endsWith('/placements')) return route.fulfill({ json: rows([]) });
    if (path.endsWith('/placements/summary')) return route.fulfill({ json: { demandId: q.get('demandId'), cooperationId: selected[0]?.cooperation.cooperationId || null, ...counters } });
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto(options.startUrl || '/dang-nhap');
  if (!options.startUrl) await expect(page.getByRole('heading', { name: 'Tổng quan', exact: true })).toBeVisible();
  return queries;
}

for (const [name, mode] of [['Tổng quan', 'overview'], ['Nhu cầu thực tập', 'demands'], ['Thống kê bảo mật', 'statistics'], ['Hợp tác', 'cooperations'], ['Ứng viên đề xuất', 'proposals'], ['Tiếp nhận thực tập', 'placements'], ['Thông báo', 'notifications']] as const) {
  test(`enterprise ${mode} follows the shared school and term scope and clears old selections`, async ({ page }) => {
    const requests = await setup(page);
    if (mode === 'statistics') {
      await page.goto('/enterprise/statistics');
      await expect(page.getByRole('heading', { name: 'Thống kê ứng viên', level: 2, exact: true })).toBeVisible();
    } else if (mode !== 'overview') await openWorkspacePage(page, name);
    for (const [school, term, expected] of [[schoolA, termA, records[0]], [schoolA, termA2, records[1]], [schoolB, termB, records[2]]] as const) {
      // Duy's scope bar follows scrolling. Return to the header before changing scope.
      await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.workspace-main')?.scrollTo(0, 0); });
      await page.getByRole('combobox', { name: 'Trường theo dõi', exact: true }).selectOption(school);
      await page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true }).selectOption(term);
      await expect.poll(() => requests.some(row => row.path === '/enterprise/demands' && row.school === school && row.term === term)).toBe(true);
      const stage = page.locator('.portal-page-stage');
      if (mode === 'statistics') await expect(stage.getByRole('combobox', { name: 'Nhu cầu xem thống kê', exact: true }).locator('option')).toHaveText([expected.demand.data.title]);
      else if (mode === 'proposals') await expect(stage.getByRole('combobox', { name: 'Hợp tác đang xem', exact: true }).locator('option')).toHaveText([expected.demand.data.title]);
      else if (mode === 'overview') await expect(stage.locator('.portal-stat').filter({ hasText: 'Hợp tác đã duyệt' }).locator('strong')).toHaveText('1');
      else await expect(stage.getByText(expected.demand.data.title, { exact: true }).first()).toBeVisible();
      if (mode !== 'overview') for (const record of records.filter(row => row !== expected)) await expect(stage.getByText(record.demand.data.title, { exact: true })).toHaveCount(0);
      if (mode === 'placements') await expect.poll(() => requests.some(row => row.path.endsWith('/placements/progress') && row.school === school && row.term === term)).toBe(true);
    }
    await page.getByRole('combobox', { name: 'Trường theo dõi', exact: true }).selectOption('');
    await expect(page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true })).toHaveValue('');
    await expect.poll(() => requests.at(-1)?.term).toBeNull();
  });
}

test('draft creation uses the shared school and term instead of another schools defaults', async ({ page }) => {
  await setup(page);
  await page.getByRole('combobox', { name: 'Trường theo dõi', exact: true }).selectOption(schoolB);
  await page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true }).selectOption(termB);
  await openWorkspacePage(page, 'Nhu cầu thực tập');
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Trường nhận nhu cầu', exact: true })).toHaveValue(schoolB);
  await expect(page.getByRole('combobox', { name: 'Kỳ thực tập', exact: true })).toHaveValue(termB);
  await expect(page.getByRole('combobox', { name: 'Trường nhận nhu cầu', exact: true })).toBeDisabled();
  await expect(page.getByRole('combobox', { name: 'Kỳ thực tập', exact: true })).toBeDisabled();
});

for (const section of ['cooperations', 'proposals', 'placements']) test(`${section} rejects a deep-linked record outside the selected school and term`, async ({ page }) => {
  const foreign = records[2].cooperation.cooperationId, reads: string[] = [];
  // Start on the target document. Overview legitimately loads notifications for
  // every authorized school; its late requests must not enter this scope check.
  page.on('request', request => reads.push(new URL(request.url()).pathname));
  await setup(page, { startUrl: `/enterprise/${section}?orgId=${org}&schoolId=${schoolA}&termId=${termA}&recordId=${foreign}&cooperationId=${foreign}` });
  await expect(page.getByText(section === 'cooperations'
    ? 'Đề nghị đã thay đổi hoặc không còn trong phạm vi truy cập.'
    : 'Hợp tác trong thông báo đã thay đổi hoặc không còn trong phạm vi truy cập. Hãy tải lại danh sách.', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.portal-detail')).toHaveCount(0);
  expect(reads.some(path => path.includes(foreign + '/proposals'))).toBe(false);
});

test('a late cooperation detail from the previous scope cannot reopen after switching schools', async ({ page }) => {
  await setup(page);
  let release: (() => void) | undefined;
  await page.route('**/api/v1/enterprise/cooperations/' + records[0].cooperation.cooperationId, async route => {
    await new Promise<void>(resolve => { release = resolve; });
    await route.fulfill({ json: records[0] }).catch(() => {});
  });
  await page.getByRole('combobox', { name: 'Trường theo dõi', exact: true }).selectOption(schoolA);
  await page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true }).selectOption(termA);
  await openWorkspacePage(page, 'Hợp tác');
  await page.locator('.enterprise-cooperations-table').getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  await expect.poll(() => !!release).toBe(true);
  // Opening the row may scroll the page and collapse Duy's shared scope bar.
  // Bring the school picker back into view before changing scope while the old read is pending.
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.workspace-main')?.scrollTo(0, 0); });
  await expect(page.getByRole('combobox', { name: 'Trường theo dõi', exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Trường theo dõi', exact: true }).selectOption(schoolB);
  await page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true }).selectOption(termB);
  release!();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.portal-page-stage').getByText(records[2].demand.data.title, { exact: true })).toBeVisible();
  await expect(page.locator('.portal-page-stage').getByText(records[0].demand.data.title, { exact: true })).toHaveCount(0);
});
