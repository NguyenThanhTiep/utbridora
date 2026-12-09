import { test, expect, type Page } from '@playwright/test';

const school = '10000000-0000-4000-8000-000000000001';
const user = '10000000-0000-4000-8000-000000000002';
const termId = '10000000-0000-4000-8000-000000000003';
const otherSchool = '10000000-0000-4000-8000-000000000004';
type Term = { id: string; schoolOrgId: string; termCode: string; startDate: string; endDate: string; status: string; version: number };

async function setup(page: Page, initial: Term[] = [], multipleOrganizations = false) {
  let terms = initial.map(term => ({ ...term }));
  const writes: { method: string; body: Record<string, unknown>; key: string | undefined }[] = [];
  const paged = (content: unknown[]) => ({ content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0 });
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.slice('/api/v1'.length);
    const json = (value: unknown, status = 200) => route.fulfill({ json: value, status });
    if (path === '/auth/me') return json({ userId: user, email: 'school@example.test', displayName: 'Đại diện trường', memberships: [school, ...(multipleOrganizations ? [otherSchool] : [])].map(organizationId => ({ role: 'SCHOOL_STAFF', organizationId })) });
    if (path === '/auth/me/permissions') return json([school, ...(multipleOrganizations ? [otherSchool] : [])].map(organizationId => ({ role: 'SCHOOL_STAFF', organizationId, permissions: [] })));
    if (path === '/auth/csrf') return json({ headerName: 'X-CSRF-TOKEN', token: 'term-ui-csrf' });
    if (path === '/onboarding/organizations') return json([
      { id: school, name: 'Trường kiểm thử', type: 'UNIVERSITY', status: 'VERIFIED' },
      ...multipleOrganizations ? [{ id: otherSchool, name: 'Trường thứ hai', type: 'UNIVERSITY', status: 'VERIFIED' }] : [],
    ]);
    if (path === '/organization-mandates') {
      const primaryMandate = { id: user, organizationId: school, subjectUserId: user,
        kind: 'SCHOOL_PRIMARY', state: 'ACTIVE', effective: true, version: 7, validFrom: '2020-01-01T00:00:00Z',
        validUntil: '2099-12-31T00:00:00Z', permissionCeiling: ['school:term:manage'], profileFieldCeiling: [] };
      return json(paged([primaryMandate, ...(multipleOrganizations ? [{
        ...primaryMandate, id: otherSchool, organizationId: otherSchool,
      }] : [])]));
    }
    if (path.endsWith('/readiness')) return json({ missing: ['TERM_MISSING'] });
    if (path.endsWith('/members') || path.endsWith('/member-invitations')) return json(paged([]));
    if (path.endsWith('/academic-catalog')) return json({ catalogVersion: null, entries: [] });
    if (path === '/school/terms' && request.method() === 'GET') return json(paged(terms));
    if (path.startsWith('/terms/')) return json(terms.find(term => term.id === path.split('/').at(-1)));
    if (path === '/school/terms' || path.startsWith('/school/terms/')) {
      const body = request.postDataJSON();
      writes.push({ method: request.method(), body, key: request.headers()['idempotency-key'] });
      const before = terms.find(term => term.id === path.split('/').at(-1));
      const term: Term = { id: before?.id || termId, schoolOrgId: school, termCode: body.termCode,
        startDate: body.startDate, endDate: body.endDate, status: 'DRAFT', version: (before?.version || 0) + 1 };
      terms = [...terms.filter(item => item.id !== term.id), term];
      return json(term, request.method() === 'POST' ? 201 : 200);
    }
    return json({ errorCode: 'RESOURCE_NOT_FOUND' }, 404);
  });
  await page.goto('/school/setup');
  const picker = page.getByLabel('Tổ chức vận hành', { exact: true });
  if (multipleOrganizations) {
    await expect(picker).toHaveValue('');
    await expect(page.getByRole('heading', { name: 'Thiết lập kỳ thực tập', exact: true })).toHaveCount(0);
    await picker.selectOption(school);
  } else {
    await expect(page.locator('.org-operations-identity')).toContainText('Trường kiểm thử');
    await expect(picker).toHaveCount(0);
  }
  await expect(page.getByRole('heading', { name: 'Thiết lập kỳ thực tập', exact: true })).toBeVisible();
  return writes;
}

test('multiple organizations still require choosing the workspace', async ({ page }) => {
  await setup(page, [], true);
  await expect(page.getByLabel('Tổ chức vận hành', { exact: true })).toHaveValue(school);
});

for (const [kind, name] of [['HK1', 'Học kỳ 1'], ['HK2', 'Học kỳ 2'], ['HE', 'Học kỳ hè']]) {
  test(`${name} generates an API-compatible code without guessing the school's dates`, async ({ page }) => {
    const writes = await setup(page);
    await page.getByLabel('Loại kỳ', { exact: true }).selectOption(kind);
    await page.getByLabel('Năm bắt đầu năm học', { exact: true }).fill('2026');
    await expect(page.getByLabel('Mã kỳ', { exact: true })).toHaveValue(`2026-2027-${kind}`);
    await expect(page.getByLabel('Mã kỳ', { exact: true })).toHaveAttribute('readonly', '');
    await expect(page.getByLabel('Từ ngày', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Đến ngày', { exact: true })).toHaveValue('');
    await page.getByLabel('Từ ngày', { exact: true }).fill('2026-09-01');
    await page.getByLabel('Đến ngày', { exact: true }).fill('2027-01-31');
    await page.getByRole('button', { name: 'Tạo kỳ nháp', exact: true }).click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ method: 'POST', body: {
      termCode: `2026-2027-${kind}`, schoolOrgId: school, startDate: '2026-09-01', endDate: '2027-01-31', expectedMandateVersion: 7,
    } });
    expect(Object.keys(writes[0].body).sort()).toEqual(['endDate', 'expectedMandateVersion', 'schoolOrgId', 'startDate', 'termCode']);
    expect(writes[0].key).toBeTruthy();
    await expect(page.getByRole('button', { name: `${name} · Năm học 2026–2027 · Bản nháp · 01/09/2026 – 31/01/2027`, exact: true })).toBeVisible();
    await expect(page.getByLabel('Loại kỳ', { exact: true })).toHaveValue(kind);
  });
}

test('existing custom draft codes remain editable with version checks and active semesters remain locked', async ({ page }) => {
  const writes = await setup(page, [
    { id: termId, schoolOrgId: school, termCode: 'KY-RIENG', startDate: '2026-09-01', endDate: '2027-01-31', status: 'DRAFT', version: 3 },
    { id: user, schoolOrgId: school, termCode: '2026-2027-HK2', startDate: '2027-02-01', endDate: '2027-06-30', status: 'ACTIVE', version: 4 },
  ]);
  const customDraft = page.getByRole('button', { name: 'Kỳ thực tập · Bản nháp · 01/09/2026 – 31/01/2027', exact: true });
  await customDraft.click();
  await expect(page.getByLabel('Loại kỳ', { exact: true })).toHaveValue('CUSTOM');
  await expect(page.getByLabel('Mã kỳ', { exact: true })).toHaveValue('KY-RIENG');
  await page.getByLabel('Mã kỳ', { exact: true }).fill('KY-RIENG-2027');
  await page.getByRole('button', { name: 'Lưu kỳ nháp', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({ method: 'PATCH', body: { termCode: 'KY-RIENG-2027', expectedVersion: 3, expectedMandateVersion: 7 } });
  await expect(customDraft).toHaveAttribute('title', 'Mã kỳ KY-RIENG-2027');
  await page.getByRole('button', { name: 'Học kỳ 2 · Năm học 2026–2027 · Đang hoạt động · 01/02/2027 – 30/06/2027', exact: true }).click();
  const summary = page.locator('.org-term-summary');
  await expect(summary.getByRole('heading', { name: 'Học kỳ 2 · Năm học 2026–2027', exact: true })).toBeVisible();
  await expect(summary.getByText('01/02/2027', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Loại kỳ', { exact: true })).toHaveCount(0);
  await expect(summary.getByText('2026-2027-HK2', { exact: true })).toBeHidden();
  await summary.getByText('Mã kỳ', { exact: true }).click();
  await expect(summary.getByText('2026-2027-HK2', { exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
});

test('a legacy term shows its real year and dates with the technical code collapsed', async ({ page }) => {
  const legacyCode = 'utb-synth-20261128-v1-2026-2027';
  await setup(page, [
    { id: termId, schoolOrgId: school, termCode: legacyCode, startDate: '2026-08-20', endDate: '2027-04-07', status: 'ACTIVE', version: 1 },
  ]);
  await page.getByRole('button', { name: 'Kỳ thực tập 2026–2027 · Đang hoạt động · 20/08/2026 – 07/04/2027', exact: true }).click();
  const summary = page.locator('.org-term-summary');
  await expect(summary.getByRole('heading', { name: 'Kỳ thực tập 2026–2027', exact: true })).toBeVisible();
  await expect(summary.getByText(legacyCode, { exact: true })).toBeHidden();
});

test('invalid school years and invalid custom codes never submit and the new form fits small viewports', async ({ page }) => {
  const writes = await setup(page);
  await page.getByLabel('Loại kỳ', { exact: true }).selectOption('HK1');
  await page.getByLabel('Từ ngày', { exact: true }).fill('2026-09-01');
  await page.getByLabel('Đến ngày', { exact: true }).fill('2027-01-31');
  await page.getByLabel('Năm bắt đầu năm học', { exact: true }).fill('9999');
  await expect(page.getByLabel('Mã kỳ', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Tạo kỳ nháp', exact: true }).click();
  expect(writes).toHaveLength(0);
  await page.getByLabel('Loại kỳ', { exact: true }).selectOption('CUSTOM');
  await page.getByLabel('Mã kỳ', { exact: true }).fill('Học kỳ 1');
  expect(await page.getByLabel('Mã kỳ', { exact: true }).evaluate((node: HTMLInputElement) => node.validity.patternMismatch)).toBe(true);
  await page.getByRole('button', { name: 'Tạo kỳ nháp', exact: true }).click();
  expect(writes).toHaveLength(0);
  await page.getByLabel('Loại kỳ', { exact: true }).selectOption('HK1');
  await page.getByLabel('Năm bắt đầu năm học', { exact: true }).fill('2026');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.locator('.org-term-fields').screenshot({ path: `test-results/school-term-fields-${width}.png`, animations: 'disabled' });
  }
});
