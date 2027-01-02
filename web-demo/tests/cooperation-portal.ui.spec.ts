import { expect, test, type Page } from '@playwright/test';
import type { TaxAssessment } from '../src/modules/cooperation/workflow/taxApi';
import { openWorkspacePage } from './helpers/workspace';
import {isSessionActivity} from './helpers/session-activity';

const taxFixture = (overrides: Partial<TaxAssessment> = {}): TaxAssessment => ({
  rawRegistrationCode: '0101248141', normalizedTaxCode: '0101248141', codeKind: 'ENTERPRISE_10', checksumValid: true,
  lookupStatus: 'FOUND', taxpayerStatus: 'ACTIVE', taxpayerStatusLabel: 'Đang hoạt động (dữ liệu minh họa)',
  officialName: 'CÔNG TY CỔ PHẦN FPT', officialAddress: '123 Đường Minh Họa, TP.HCM', taxDepartment: 'Cơ quan thuế minh họa',
  provider: 'mock', checkedAt: '2026-11-27T02:00:00Z', verdict: 'MATCHED_ACTIVE',
  nameMatch: { kind: 'NORMALIZED_MATCH', score: 100 }, addressMatch: { kind: 'NORMALIZED_MATCH', score: 100 },
  mismatchedFields: [], reasons: ['Dữ liệu minh họa ngoại tuyến; cần kiểm tra minh chứng.'], ...overrides,
});

for (const width of [1440, 390, 320]) test(`enterprise MST lookup autofills empty fields and requires explicit apply before replacing user edits at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  await page.route('**/api/v1/enterprise/verifications/tax-lookup?*', route => {
    expect(route.request().headers()['x-organization-id']).toBe(enterprise);
    return route.fulfill({ json: taxFixture() });
  });
  await openWorkspacePage(page, 'Xác minh theo trường');
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  const code = page.getByLabel('Mã đăng ký doanh nghiệp', { exact: true });
  await code.fill('0101 248141');
  await page.getByRole('button', { name: 'Tra cứu MST', exact: true }).click();
  await expect(page.getByLabel('Tên đăng ký', { exact: true })).toHaveValue(taxFixture().officialName!);
  await expect(page.getByLabel('Địa chỉ', { exact: true })).toHaveValue(taxFixture().officialAddress!);
  await expect(code).toHaveValue('0101 248141');
  const preview = page.locator('.tax-lookup-preview'), fields = page.locator('.enterprise-verification-editor .cooperation-form-grid');
  const fieldBox = await fields.boundingBox(), previewBox = await preview.boundingBox();
  expect(previewBox!.y).toBeGreaterThanOrEqual(fieldBox!.y + fieldBox!.height);
  await expect(preview.locator('.tax-source-meta')).toContainText('Dữ liệu minh họa ngoại tuyến');
  await expect(page.locator('.tax-validation').first()).toContainText('Định dạng MST hợp lệ');
  await expect(page.locator('.tax-validation').first()).not.toContainText('checksum');
  await page.getByLabel('Tên đăng ký', { exact: true }).fill('Thông tin người dùng đã sửa');
  await page.getByRole('button', { name: 'Tra cứu MST', exact: true }).click();
  await expect(page.getByLabel('Tên đăng ký', { exact: true })).toHaveValue('Thông tin người dùng đã sửa');
  await page.getByRole('button', { name: 'Áp dụng thông tin thuế', exact: true }).click();
  await expect(page.getByLabel('Tên đăng ký', { exact: true })).toHaveValue(taxFixture().officialName!);
  await expect(preview).toContainText('Đã áp dụng thông tin tra cứu.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await preview.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await preview.screenshot({ path: testInfo.outputPath(`enterprise-tax-result-${width}.png`) });
  await code.fill('CT-TEST');
  await expect(page.getByRole('button', { name: 'Tra cứu MST', exact: true })).toBeDisabled();
  await expect(page.locator('.tax-lookup-preview')).toHaveCount(0);
});

test('enterprise unavailable lookup leaves saving possible and a changed tax code cannot inherit a late result', async ({ page }) => {
  await session(page);
  let release: (() => void) | undefined;
  await page.route('**/api/v1/enterprise/verifications/tax-lookup?*', async route => {
    await new Promise<void>(resolve => { release = resolve; });
    await route.fulfill({ json: taxFixture() }).catch(() => {});
  });
  await openWorkspacePage(page, 'Xác minh theo trường');
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  const code = page.getByLabel('Mã đăng ký doanh nghiệp', { exact: true });
  await code.fill('0101248141');
  await page.getByRole('button', { name: 'Tra cứu MST', exact: true }).click();
  await expect.poll(() => !!release).toBe(true);
  await code.fill('0300588569'); release!();
  await expect(page.getByLabel('Tên đăng ký', { exact: true })).toHaveValue('');
  await expect(page.locator('.tax-lookup-preview')).toHaveCount(0);
  await page.route('**/api/v1/enterprise/verifications/tax-lookup?*', route => route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } }));
  await page.getByRole('button', { name: 'Tra cứu MST', exact: true }).click();
  await expect(page.locator('.tax-lookup-field')).toContainText('Chưa tra cứu được MST');
  await expect(page.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true })).toBeEnabled();
});

for (const [verdict, tone] of [['MATCHED_ACTIVE', 'success'], ['INFO_MISMATCH', 'warning'], ['INACTIVE_OR_INVALID', 'danger'], ['UNVERIFIED_OFFLINE', 'neutral']] as const) {
  test(`school tax assistant renders ${verdict}, comparison and suggested REQUEST_INFO fields at 390px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await session(page, true);
    const record = { verificationId: '66666666-6666-4666-8666-666666666666', schoolOrgId: school, enterpriseOrgId: enterprise,
      state: 'SUBMITTED', version: 3, submissionNo: 1, missingFields: [], decisionRef: null, submittedAt: '2026-11-27T01:00:00Z',
      data: { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Doanh nghiệp khai báo',
        address: 'Địa chỉ khai báo', contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
    await page.route('**/api/v1/school/verifications?*', route => route.fulfill({ json: rows([record]) }));
    await page.route('**/api/v1/school/verifications/*/tax-check', route => {
      expect(route.request().headers()['x-organization-id']).toBe(school);
      return route.fulfill({ json: { verificationId: record.verificationId, submissionNo: 1, state: verdict === 'UNVERIFIED_OFFLINE' ? 'FAILED' : 'COMPLETED',
        attemptCount: 1, nextAttemptAt: null, completedAt: '2026-11-27T01:00:00Z',
        assessment: taxFixture({ verdict, mismatchedFields: verdict === 'INFO_MISMATCH' ? ['registeredName', 'address'] : [],
        lookupStatus: verdict === 'UNVERIFIED_OFFLINE' ? 'UNAVAILABLE' : 'FOUND', taxpayerStatus: verdict === 'INACTIVE_OR_INVALID' ? 'SUSPENDED' : 'ACTIVE' }) } });
    });
    await openWorkspacePage(page, 'Xác minh doanh nghiệp');
    await page.locator('.school-verification-table tbody tr').filter({ hasText: record.data.registeredName }).click();
    const assistant = page.getByRole('region', { name: 'Trợ lý đối chiếu Mã số thuế', exact: true });
    await expect(assistant.locator('.tax-verdict')).toHaveClass(new RegExp('tax-tone-' + tone));
    await expect(assistant).toContainText('Dữ liệu minh họa ngoại tuyến');
    await expect(assistant.locator('.tax-source-meta')).toBeVisible();
    await expect(assistant.locator('.tax-result-details')).not.toHaveAttribute('open');
    await expect(assistant.getByText('Kết quả tra cứu hỗ trợ đối chiếu. Quyết định xác minh hồ sơ do nhà trường thực hiện.', { exact: true })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(assistant.locator('.tax-verdict')).toHaveClass(new RegExp('tax-tone-' + tone));
    if (verdict !== 'UNVERIFIED_OFFLINE') await expect(assistant.getByRole('table', { name: 'So sánh thông tin thuế' })).toBeVisible();
    if (verdict === 'INFO_MISMATCH' || verdict === 'INACTIVE_OR_INVALID') {
      await assistant.getByRole('button', { name: 'Chọn mục sai lệch để yêu cầu bổ sung', exact: true }).click();
      const selected = page.locator('.bm03-missing-chip[aria-pressed="true"]');
      await expect(selected).toHaveCount(verdict === 'INFO_MISMATCH' ? 2 : 1);
      await expect(selected.first()).toHaveText(verdict === 'INFO_MISMATCH' ? 'Tên đăng ký' : 'Mã đăng ký');
      await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận yêu cầu bổ sung', exact: true }).click();
      await expect(page.getByRole('dialog').getByText('Vui lòng nhập lý do / căn cứ yêu cầu bổ sung.', { exact: true })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await assistant.screenshot({ path: testInfo.outputPath(`school-tax-${verdict}-390.png`) });
  });
}

test('school automatic tax check polls pending work and requests a recheck only on explicit click', async ({ page }) => {
  await session(page, true);
  const record = { verificationId: '66666666-6666-4666-8666-666666666666', schoolOrgId: school, enterpriseOrgId: enterprise,
    state: 'SUBMITTED', version: 3, submissionNo: 1, missingFields: [], decisionRef: null, submittedAt: '2026-11-27T01:00:00Z',
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Công ty đang xét duyệt',
      address: 'Địa chỉ khai báo', contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
  await page.route('**/api/v1/school/verifications?*', route => route.fulfill({ json: rows([record]) }));
  let completed = false, writes = 0;
  await page.route('**/api/v1/school/verifications/*/tax-check', route => {
    const mutation = route.request().method() === 'POST';
    if (mutation) { writes++; completed = false; }
    return route.fulfill({ status: mutation ? 202 : 200, json: { verificationId: record.verificationId, submissionNo: 1,
      state: completed ? 'COMPLETED' : 'PENDING', attemptCount: completed ? 1 : 0, nextAttemptAt: null,
      completedAt: completed ? '2026-11-27T01:00:00Z' : null, assessment: completed ? taxFixture() : null } });
  });
  await openWorkspacePage(page, 'Xác minh doanh nghiệp');
  await page.locator('.school-verification-table tbody tr').filter({ hasText: record.data.registeredName }).click();
  const assistant = page.getByRole('region', { name: 'Trợ lý đối chiếu Mã số thuế', exact: true });
  await expect(assistant).toContainText('Hệ thống đang tự động kiểm tra');
  const recheck = assistant.getByRole('button', { name: 'Kiểm tra lại MST', exact: true });
  await expect(recheck).toBeDisabled();
  completed = true;
  await expect(assistant).toContainText('Thông tin phù hợp');
  await expect(assistant).toContainText('Kết quả lưu cho lần gửi 1');
  expect(writes).toBe(0);
  await recheck.click();
  await expect(assistant).toContainText('Hệ thống đang tự động kiểm tra');
  completed = true;
  await expect(assistant).toContainText('Thông tin phù hợp');
  expect(writes).toBe(1);
});

test('school tax check removes previous comparison when a recheck loses delegation', async ({ page }) => {
  await session(page, true);
  const record = { verificationId: '66666666-6666-4666-8666-666666666666', state: 'SUBMITTED', version: 3, submissionNo: 1,
    missingFields: [], decisionRef: null, data: { schoolOrgId: school, previousVerificationId: null,
      registrationCode: '0101248141', registeredName: 'Doanh nghiệp kiểm tra quyền', address: 'Địa chỉ',
      contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
  await page.route('**/api/v1/school/verifications?*', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/school/verifications/*/tax-check', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } })
    : route.fulfill({ json: { verificationId: record.verificationId, submissionNo: 1, state: 'COMPLETED', attemptCount: 1,
      nextAttemptAt: null, completedAt: '2026-11-27T01:00:00Z', assessment: taxFixture() } }));
  await openWorkspacePage(page, 'Xác minh doanh nghiệp');
  await page.locator('.school-verification-table tbody tr').filter({ hasText: record.data.registeredName }).click();
  const assistant = page.getByRole('region', { name: 'Trợ lý đối chiếu Mã số thuế', exact: true });
  await expect(assistant.getByRole('table')).toBeVisible();
  await assistant.getByRole('button', { name: 'Kiểm tra lại MST', exact: true }).click();
  await expect(assistant).toContainText('Không còn quyền đọc kết quả');
  await expect(assistant.getByRole('table')).toHaveCount(0);
});

test('enterprise verification marks existing approved schools across pages and opens the current dossier', async ({ page }) => {
  await session(page);
  const input = { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Doanh nghiệp đã được xác minh',
    address: 'Địa chỉ đăng ký', contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] };
  const approved = { verificationId: '66666666-6666-4666-8666-666666666666', state: 'APPROVED', version: 4, submissionNo: 1,
    missingFields: [], decisionRef: 'QD-01', data: input };
  const submitted = { ...approved, verificationId: '77777777-7777-4777-8777-777777777777', state: 'SUBMITTED', data: { ...input, schoolOrgId: other } };
  const available = '88888888-8888-4888-8888-888888888888';
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([
    { schoolOrgId: school, name: 'Trường đã xác minh' }, { schoolOrgId: other, name: 'Trường đang xét duyệt' }, { schoolOrgId: available, name: 'Trường chưa có hồ sơ' },
  ]) }));
  await page.route('**/api/v1/enterprise/verifications?*', route => {
    const second = new URL(route.request().url()).searchParams.get('page') === '1';
    return route.fulfill({ json: rows([second ? submitted : approved], second ? 1 : 0, 2) });
  });
  await openWorkspacePage(page, 'Xác minh theo trường');
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  const editor = page.locator('.enterprise-verification-editor');
  await editor.getByLabel('Trường nhận hồ sơ', { exact: true }).selectOption(other);
  await expect(editor).toContainText('Doanh nghiệp đã có hồ sơ tại trường này.');
  await expect(editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true })).toBeDisabled();
  await editor.getByLabel('Trường nhận hồ sơ', { exact: true }).selectOption(available);
  await expect(editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true })).toBeEnabled();
  await editor.getByLabel('Trường nhận hồ sơ', { exact: true }).selectOption(school);
  await expect(editor).toContainText('Doanh nghiệp đã được xác minh tại trường này.');
  page.once('dialog', dialog => dialog.accept());
  await editor.getByRole('button', { name: 'Mở hồ sơ hiện có', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.locator('.workflow-item-card')).toContainText(input.registeredName);
});

test('enterprise verification keeps entered data and shows a specific inline error when another session creates a duplicate', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/verifications', route => route.fulfill({ status: 409,
    json: { errorCode: 'VERIFICATION_ALREADY_OPEN', requestId: 'verification-conflict' } }));
  await openWorkspacePage(page, 'Xác minh theo trường');
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  const editor = page.locator('.enterprise-verification-editor');
  await editor.getByLabel('Trường nhận hồ sơ', { exact: true }).selectOption(school);
  for (const [label, value] of [['Mã đăng ký doanh nghiệp', '0101248141'], ['Tên đăng ký', 'Công ty vừa nhập'], ['Địa chỉ', 'Địa chỉ đăng ký'],
    ['Người liên hệ', 'Contact'], ['Email liên hệ', 'contact@example.test'], ['Điện thoại liên hệ', '0901234567']]) {
    await editor.getByLabel(label, { exact: true }).fill(value);
  }
  await editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true }).click();
  await expect(editor).toContainText('Doanh nghiệp đã có hồ sơ đang xử lý hoặc đã được xác minh tại trường này.');
  await expect(editor.getByLabel('Tên đăng ký', { exact: true })).toHaveValue('Công ty vừa nhập');
});

for (const width of [1440, 390, 320]) test(`enterprise verification follows the selected school, resets pagination and keeps scope on reload at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  const third = '33333333-3333-4333-8333-333333333333';
  const makeRecord = (schoolOrgId: string, verificationId: string, name: string) => ({ verificationId, enterpriseOrgId: enterprise, state: 'DRAFT', version: 1,
    submissionNo: 0, missingFields: [], decisionRef: null, data: { schoolOrgId, previousVerificationId: null, registrationCode: '0101248141', registeredName: name,
      address: 'Địa chỉ kiểm thử', contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } });
  const records = [makeRecord(school, '11111111-1111-4111-8111-111111111111', 'Hồ sơ trường Một'),
    makeRecord(third, '33333333-3333-4333-8333-333333333334', 'Hồ sơ trường Ba')];
  const requests: { school: string | null; page: string | null }[] = [];
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([
    { schoolOrgId: school, name: 'Trường Một' }, { schoolOrgId: third, name: 'Trường Ba' },
  ]) }));
  await page.route('**/api/v1/enterprise/verifications?*', route => {
    const query = new URL(route.request().url()).searchParams, filter = query.get('schoolOrgId'), index = Number(query.get('page'));
    if (query.get('size') === '100') return route.fulfill({ json: rows(records) });
    requests.push({ school: filter, page: query.get('page') });
    return route.fulfill({ json: filter ? rows(records.filter(record => record.data.schoolOrgId === filter)) : rows([records[index ? 0 : 1]], index, 2) });
  });
  await openWorkspacePage(page, 'Xác minh theo trường');
  const workspace = page.locator('.enterprise-verifications-workspace'), selector = page.getByLabel('Trường theo dõi', { exact: true });
  const schoolOneCell = workspace.getByRole('cell', { name: 'Hồ sơ trường Một' });
  const schoolThreeCell = workspace.getByRole('cell', { name: 'Hồ sơ trường Ba' });
  await expect(schoolThreeCell).toBeVisible();
  await workspace.getByRole('navigation', { name: 'Phân trang xác minh' }).getByRole('button', { name: 'Sau', exact: true }).click();
  await expect(schoolOneCell).toBeVisible();
  await selector.selectOption(school);
  await expect(schoolOneCell).toBeVisible();
  await expect(schoolThreeCell).toHaveCount(0);
  expect(requests.at(-1)).toEqual({ school, page: '0' });
  await workspace.screenshot({ path: testInfo.outputPath(`school-one-only-${width}.png`) });
  await page.reload();
  await expect(selector).toHaveValue(school);
  await expect(schoolOneCell).toBeVisible();
  await selector.selectOption(third);
  await expect(schoolThreeCell).toBeVisible();
  await workspace.getByRole('button', { name: 'Bổ sung hồ sơ', exact: true }).click();
  await expect(workspace.getByLabel('Trường nhận hồ sơ', { exact: true })).toHaveValue(third);
  await selector.selectOption(school);
  await expect(workspace.locator('.enterprise-verification-editor')).toHaveCount(0);
  await selector.selectOption('');
  await expect(schoolThreeCell).toBeVisible();
  expect(requests.at(-1)).toEqual({ school: null, page: '0' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('enterprise verification excludes a foreign-school response, preselects an empty school and rejects an inconsistent deep link', async ({ page }) => {
  await session(page);
  const third = '33333333-3333-4333-8333-333333333333', id = '33333333-3333-4333-8333-333333333334';
  const record = { verificationId: id, enterpriseOrgId: enterprise, state: 'DRAFT', version: 1, submissionNo: 0, missingFields: [], decisionRef: null,
    data: { schoolOrgId: third, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Hồ sơ riêng trường Ba',
      address: 'Địa chỉ kiểm thử', contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
  let release: (() => void) | undefined;
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([
    { schoolOrgId: school, name: 'Trường Một' }, { schoolOrgId: third, name: 'Trường Ba' },
  ]) }));
  await page.route('**/api/v1/enterprise/verifications?*', async route => {
    const query = new URL(route.request().url()).searchParams;
    if (query.get('size') === '25' && query.get('schoolOrgId') === third) await new Promise<void>(resolve => { release = resolve; });
    // Deliberately overbroad response: the client must not display a record outside the selected school.
    await route.fulfill({ json: rows([record]) }).catch(() => {});
  });
  await page.route('**/api/v1/enterprise/verifications/' + id, route => route.fulfill({ json: record }));
  await page.reload();
  await openWorkspacePage(page, 'Xác minh theo trường');
  const workspace = page.locator('.enterprise-verifications-workspace'), selector = page.getByLabel('Trường theo dõi', { exact: true });
  await selector.selectOption(third);
  await expect.poll(() => !!release).toBe(true);
  await selector.selectOption(school); release!();
  await expect(workspace.getByRole('heading', { name: 'Chưa có hồ sơ xác minh trong phạm vi này.', exact: true })).toBeVisible();
  await expect(workspace).not.toContainText(record.data.registeredName);
  await workspace.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  await expect(workspace.getByLabel('Trường nhận hồ sơ', { exact: true })).toHaveValue(school);
  await expect(workspace.getByLabel('Trường nhận hồ sơ', { exact: true })).toBeDisabled();
  await expect(workspace.getByLabel('Tên đăng ký', { exact: true })).toHaveValue('');
  await page.goto('/enterprise/verifications?' + new URLSearchParams({ orgId: enterprise, schoolId: school, recordId: id }));
  await expect(workspace).toContainText('Hồ sơ xác minh đã thay đổi hoặc không còn trong phạm vi truy cập.');
  await expect(workspace).not.toContainText(record.data.registeredName);
});

test('verification evidence is attached only after CLEAN and then enables the normal submit command', async ({ page }, testInfo) => {
  await session(page);
  const id = '66666666-6666-4666-8666-666666666666', fileId = '99999999-9999-4999-8999-999999999999';
  let clean = false, uploads = 0, submits = 0;
  let record = { verificationId: id, state: 'DRAFT', version: 1, submissionNo: 0, missingFields: [], decisionRef: null,
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Doanh nghiệp tải minh chứng',
      address: 'Địa chỉ đăng ký', contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] as string[] } };
  const file = () => ({ fileId, resource: { resourceType: 'ENTERPRISE_VERIFICATION', resourceId: id }, purpose: 'VERIFICATION',
    originalName: 'evidence.pdf', contentType: 'application/pdf', sizeBytes: 32, scanStatus: clean ? 'CLEAN' : 'PENDING', deletedAt: null });
  await page.route('**/api/v1/enterprise/verifications?*', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/files', route => {
    uploads++; expect(route.request().headers()['content-type']).toContain('multipart/form-data');
    expect(route.request().headers()['idempotency-key']).toBeTruthy();
    expect(route.request().postData()).toContain('ENTERPRISE_VERIFICATION'); expect(route.request().postData()).toContain(id);
    return route.fulfill({ status: 202, json: file() });
  });
  await page.route('**/api/v1/files/*/metadata', route => route.fulfill({ json: file() }));
  await page.route('**/api/v1/enterprise/verifications/' + id, route => {
    const body = route.request().postDataJSON(); expect(body.expectedVersion).toBe(1); expect(body.data.evidenceFileIds).toEqual([fileId]);
    record = { ...record, version: 2, data: body.data }; return route.fulfill({ json: record });
  });
  await page.route('**/api/v1/enterprise/verifications/' + id + '/submit', route => {
    submits++; expect(route.request().postDataJSON()).toEqual({ expectedVersion: 2 });
    record = { ...record, version: 3, submissionNo: 1, state: 'SUBMITTED' }; return route.fulfill({ json: record });
  });
  await openWorkspacePage(page, 'Xác minh theo trường');
  await expect(page.getByRole('button', { name: 'Gửi xác minh', exact: true })).toBeDisabled();
  await expect(page.getByText('Chọn Bổ sung hồ sơ để thêm tài liệu minh chứng trước khi gửi.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bổ sung hồ sơ', exact: true }).click();
  const editor = page.locator('.enterprise-verification-editor');
  const transfer = await page.evaluateHandle(() => {
    const value = new DataTransfer();
    value.items.add(new File(['%PDF-1.4\nSynthetic evidence\n%%EOF'], 'evidence.pdf', { type: 'application/pdf' }));
    return value;
  });
  await editor.locator('.u032-zone').dispatchEvent('drop', { dataTransfer: transfer });
  await transfer.dispose();
  await expect(editor).toContainText('Đang chờ kiểm tra an toàn tài liệu');
  await expect(editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true })).toBeDisabled();
  clean = true;
  await expect(editor).toContainText('Tài liệu đã được xác nhận an toàn');
  await editor.screenshot({ path: testInfo.outputPath('verification-drag-drop-clean.png') });
  await editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.getByRole('button', { name: 'Gửi xác minh', exact: true }).click();
  await expect(page.locator('.enterprise-verifications-workspace tbody')).toContainText('Đã gửi');
  expect(uploads).toBe(1); expect(submits).toBe(1);
});

test('verification evidence retry reuses its upload key and never attaches a rejected file', async ({ page }) => {
  await session(page);
  const id = '66666666-6666-4666-8666-666666666666', fileId = '99999999-9999-4999-8999-999999999999';
  const record = { verificationId: id, state: 'DRAFT', version: 1, submissionNo: 0, missingFields: [], decisionRef: null,
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Doanh nghiệp kiểm tra tài liệu',
      address: 'Địa chỉ', contactName: 'Contact', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
  const keys: string[] = [];
  await page.route('**/api/v1/enterprise/verifications?*', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/files', route => {
    keys.push(route.request().headers()['idempotency-key']);
    return keys.length === 1 ? route.abort('failed') : route.fulfill({ status: 202, json: { fileId,
      resource: { resourceType: 'ENTERPRISE_VERIFICATION', resourceId: id }, purpose: 'VERIFICATION',
      originalName: 'evidence.pdf', contentType: 'application/pdf', sizeBytes: 20, scanStatus: 'REJECTED', deletedAt: null } });
  });
  await page.route('**/api/v1/enterprise/verifications/' + id, route => {
    expect(route.request().postDataJSON().data.evidenceFileIds).toEqual([]);
    return route.fulfill({ json: { ...record, version: 2 } });
  });
  await openWorkspacePage(page, 'Xác minh theo trường');
  await page.getByRole('button', { name: 'Bổ sung hồ sơ', exact: true }).click();
  const editor = page.locator('.enterprise-verification-editor');
  await editor.getByLabel('Chọn tài liệu minh chứng', { exact: true }).setInputFiles({ name: 'wrong.zip', mimeType: 'application/zip', buffer: Buffer.from('PK') });
  await expect(editor).toContainText('Chỉ nhận tài liệu PDF, PNG hoặc JPEG.'); expect(keys).toHaveLength(0);
  await editor.getByLabel('Chọn tài liệu minh chứng', { exact: true }).setInputFiles({ name: 'evidence.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nSynthetic\n%%EOF') });
  await editor.getByRole('button', { name: 'Thử lại tải tài liệu', exact: true }).click();
  await expect(editor).toContainText('Tài liệu chưa đạt kiểm tra an toàn, chưa được gắn vào hồ sơ.');
  expect(keys).toHaveLength(2); expect(keys[0]).toBe(keys[1]);
  await editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Gửi xác minh', exact: true })).toBeDisabled();
});

for (const schoolSide of [false, true]) for (const width of [1440, 390]) test(`${schoolSide ? 'school' : 'enterprise'} record rows open the selected cooperation by cell, button or keyboard at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });await page.emulateMedia({ reducedMotion: 'reduce' });await session(page, schoolSide, false, false);
  const details = [0, 1].map(n => {
    const id = `77777777-7777-4777-8777-77777777777${n}`;
    return { cooperation: { ...cooperation, cooperationId: id, demandId: `row-demand-${n}` }, feedback: null,
      demand: { ...demand, demandId: `row-demand-${n}`, cooperationId: id, data: { ...demand.data, title: `Vị trí được chọn ${n + 1}` } } };
  });
  const side = schoolSide ? 'school' : 'enterprise', mutations: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET' && request.url().includes('/api/v1/') && !isSessionActivity(request)) mutations.push(request.method()); });
  await page.route(`**/api/v1/${side}/cooperations?*`, route => route.fulfill({ json: rows(details.map(detail => detail.cooperation)) }));
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows(details.map(detail => detail.demand)) }));
  for (const detail of details) await page.route(`**/api/v1/${side}/cooperations/${detail.cooperation.cooperationId}`, route => route.fulfill({ json: detail }));
  await page.goto('/dang-nhap');
  if (schoolSide) await openWorkspacePage(page, 'Duyệt hợp tác');
  else await openEnterpriseCooperations(page);
  const selected = page.locator(schoolSide ? '.school-cooperation-table tbody tr' : '.enterprise-cooperations-table tbody tr').nth(1);
  await expect(selected).toContainText(details[1].demand.data.title);
  await selected.dispatchEvent('click', { ctrlKey: true });await expect(page.getByRole('dialog')).toHaveCount(0);
  await selected.locator(schoolSide ? 'h3' : 'b').evaluate(node => { const range = document.createRange();range.selectNodeContents(node);window.getSelection()?.removeAllRanges();window.getSelection()?.addRange(range); });
  await selected.dispatchEvent('click');await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await selected.locator('td').first().click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: details[1].demand.data.title, exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await selected.focus();await page.keyboard.press('Space');
  await expect(page.getByRole('dialog').getByRole('heading', { name: details[1].demand.data.title, exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await selected.getByRole('button', { name: 'Xem nội dung đề nghị 2', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: details[1].demand.data.title, exact: true })).toBeVisible();
  expect(mutations).toEqual([]);
});

for (const schoolSide of [false, true]) test(`${schoolSide ? 'school' : 'enterprise'} verification record rows support keyboard opening and keep editing separate`, async ({ page }) => {
  await session(page, schoolSide);
  const record = { verificationId: '66666666-6666-4666-8666-666666666666', enterpriseOrgId: enterprise, state: schoolSide ? 'SUBMITTED' : 'DRAFT', version: 1, missingFields: [], decisionRef: null,
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Hồ sơ chọn bằng dòng', address: 'Địa chỉ',
      contactName: 'Người liên hệ', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
  await page.route(`**/api/v1/${schoolSide ? 'school' : 'enterprise'}/verifications?*`, route => route.fulfill({ json: rows([record]) }));
  await openWorkspacePage(page, schoolSide ? 'Xác minh doanh nghiệp' : 'Xác minh theo trường');
  const row = page.getByRole('row').filter({ hasText: record.data.registeredName });
  await row.getByText(record.data.registeredName, { exact: true }).click();await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');await row.focus();await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  if (!schoolSide) {
    await row.getByRole('button', { name: 'Bổ sung hồ sơ', exact: true }).click();
    await expect(page.locator('.enterprise-verification-editor')).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

for (const height of [870, 650, 480]) test(`long school tax dossier retains equal viewport margins and its close header while scrolling at ${height}px high`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1536, height });await page.emulateMedia({ reducedMotion: 'reduce' });await session(page, true);
  const record = { verificationId: '66666666-6666-4666-8666-666666666666', enterpriseOrgId: enterprise, state: 'SUBMITTED', version: 3, submissionNo: 1, missingFields: [], decisionRef: null,
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Doanh nghiệp kiểm tra hồ sơ dài',
      address: 'Địa chỉ đăng ký dài để kiểm tra nội dung cửa sổ. '.repeat(8), contactName: 'Người liên hệ', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
  await page.route('**/api/v1/school/verifications?*', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/school/verifications/*/tax-check', route => route.fulfill({ json: { verificationId: record.verificationId, submissionNo: 1, state: 'COMPLETED',
    attemptCount: 1, completedAt: '2026-11-28T04:58:15Z', nextAttemptAt: null, assessment: taxFixture({ officialName: record.data.registeredName, officialAddress: record.data.address }) } }));
  await openWorkspacePage(page, 'Xác minh doanh nghiệp');
  await page.locator('.school-verification-table tbody tr').filter({ hasText: record.data.registeredName }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.tax-verdict')).toContainText('Thông tin phù hợp');
  const centered = async () => {
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(19);
    expect(height - box.y - box.height).toBeGreaterThanOrEqual(19);
    expect(Math.abs(box.y - (height - box.y - box.height))).toBeLessThan(2);
  };
  await centered();
  await dialog.evaluate(node => { node.scrollTop = 450; });
  await centered();
  const close = dialog.getByRole('button', { name: 'Đóng chi tiết hồ sơ', exact: true });
  await expect(close).toBeInViewport();
  const closeBox = (await close.boundingBox())!, box = (await dialog.boundingBox())!;
  expect(closeBox.y).toBeGreaterThanOrEqual(box.y);
  expect((await dialog.locator('.bm03-detail-header').boundingBox())!.y).toBeLessThanOrEqual(box.y + 2);
  await page.screenshot({ path: testInfo.outputPath(`tax-dossier-scrolled-${height}.png`) });
  await close.click();await expect(dialog).toHaveCount(0);
});

for (const schoolSide of [false, true]) for (const width of [1440, 390, 320]) test(`${schoolSide ? 'school' : 'enterprise'} record dialogs share the Teal palette and a single outer frame at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });await page.emulateMedia({ reducedMotion: 'reduce' });await session(page, schoolSide);
  const record = { verificationId: '66666666-6666-4666-8666-666666666666', enterpriseOrgId: enterprise, state: 'APPROVED', version: 3, missingFields: [], decisionRef: 'QD-2026',
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: '0101248141', registeredName: 'Doanh nghiệp kiểm tra giao diện', address: 'Địa chỉ đăng ký',
      contactName: 'Người liên hệ', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] } };
  await page.route(`**/api/v1/${schoolSide ? 'school' : 'enterprise'}/verifications?*`, route => route.fulfill({ json: rows([record]) }));
  await openWorkspacePage(page, schoolSide ? 'Xác minh doanh nghiệp' : 'Xác minh theo trường');
  if (schoolSide) await page.locator('.school-verification-table tbody tr').filter({ hasText: record.data.registeredName }).click();
  else await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  let dialog = page.getByRole('dialog');await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(dialog.locator(':scope > article')).toHaveCSS('border-top-width', '0px');
  if (schoolSide) {
    await expect(dialog.getByRole('heading', {name: 'Hồ sơ · ' + record.data.registeredName, exact: true})).toBeVisible();
    await expect(dialog.locator('.bm03-meta-line .bm03-tax-code')).toHaveText('MST: ' + record.data.registrationCode);
    await expect(dialog.locator('.bm03-meta-line .bm03-tax-code strong')).toHaveCSS('font-weight', '700');
    await expect(dialog).not.toContainText('Phiên bản');
  }
  const contact = dialog.locator(schoolSide ? '.bm03-dl-row' : '.placement-meta-item').first();
  await expect(contact).toHaveCSS('background-color', 'rgb(248, 250, 252)');
  if (!schoolSide) {
    await expect(dialog.locator('.placement-meta-grid')).toHaveCSS('border-top-width', '0px');
    await expect(dialog.locator('.t5-process-steps > li[aria-current="step"]')).toHaveCSS('background-color', 'rgb(231, 246, 240)');
  }
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await dialog.screenshot({ path: testInfo.outputPath('verification-dialog.png') });
  await page.keyboard.press('Escape');
  if (schoolSide) await openWorkspacePage(page, 'Duyệt hợp tác');
  else await openEnterpriseCooperations(page);
  await page.locator(schoolSide ? '.school-cooperation-table' : '.enterprise-cooperations-table').getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  dialog = page.getByRole('dialog');await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(dialog.locator(schoolSide ? '.school-coop-fact' : '.enterprise-coop-meta > div').first()).toHaveCSS('background-color', 'rgb(248, 250, 252)');
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await dialog.screenshot({ path: testInfo.outputPath('cooperation-dialog.png') });
});

test('school student roster and shared term selector stay synchronized without importing into another term', async ({ page }) => {
  await session(page, true);
  const nextTerm = '44444444-4444-4444-8444-444444444449';
  await page.route('**/api/v1/terms?*', route => route.fulfill({ json: rows([
    { termId: term, termCode: 'Kỳ đang mở 1', schoolOrgId: school, status: 'ACTIVE' },
    { termId: nextTerm, termCode: 'Kỳ đang mở 2', schoolOrgId: school, status: 'ACTIVE' },
  ]) }));
  await page.reload();
  await page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true }).selectOption(term);
  const reads: string[] = [];
  await page.route('**/api/v1/school/student-imports**', route => {
    const url = new URL(route.request().url());reads.push(url.searchParams.get('termId') || '');
    return route.fulfill({ json: url.pathname.endsWith('/majors') ? [] : rows([]) });
  });
  await openWorkspacePage(page, 'Danh sách và kích hoạt');
  await expect(page.getByRole('combobox', { name: 'Kỳ nhập danh sách', exact: true })).toHaveValue(term);
  await page.getByRole('combobox', { name: 'Kỳ nhập danh sách', exact: true }).selectOption(nextTerm);
  await expect(page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true })).toHaveValue(nextTerm);
  await expect.poll(() => reads.includes(nextTerm)).toBe(true);
  await page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true }).selectOption(term);
  await expect(page.getByRole('combobox', { name: 'Kỳ nhập danh sách', exact: true })).toHaveValue(term);
});

// Browser contract fixtures, not evidence of a live backend or business database.
const enterprise = '11111111-1111-4111-8111-111111111111';
const school = '22222222-2222-4222-8222-222222222222';
const other = '33333333-3333-4333-8333-333333333333';
const term = '44444444-4444-4444-8444-444444444444';
const cooperationId = '55555555-5555-4555-8555-555555555555';
const rows = (content: unknown[], page = 0, totalPages = 1) => ({ content, page, size: 100, totalElements: content.length, totalPages });
const demand = { demandId: 'demand-1', enterpriseOrgId: enterprise, state: 'READY', version: 2, criteriaVersion: 1, validationState: 'VALID', cooperationId, softDeletedAt: null,
  data: { schoolOrgId: school, termId: term, title: 'API Java Intern', quantity: 3, description: 'Vị trí từ API', location: null, benefits: null,
    deadline: '2027-01-01T00:00:00Z', required: { majorCodes: [], skills: [], dateRange: { startDate: '2027-02-01', endDate: '2027-05-01' } }, preferred: [], academicCatalogVersion: 'v1', taxonomyVersion: 'v1' } };
const cooperation = { cooperationId, demandId: demand.demandId, schoolOrgId: school, enterpriseOrgId: enterprise, termId: term, state: 'APPROVED', submissionNo: 1, version: 3 };
function progressRows(schoolSide: boolean, counters = { target: 3, placed: 0, pending: 0, remaining: 3 }) {
  const totals = schoolSide ? { ...counters, reservations: counters.pending, declined: 0, enterpriseAccepted: 0, pendingCreation: 0, pendingApproval: counters.pending, openForNomination: Math.max(0, counters.remaining - counters.pending) } : counters;
  return { content: [{ demandId: demand.demandId, title: demand.data.title, schoolOrgId: school, schoolName: 'Trường A', enterpriseOrgId: enterprise,
    enterpriseName: 'Công ty FPT Software', termId: term, termCode: 'HK1', cooperationId, cooperationState: 'APPROVED',
    status: counters.placed >= counters.target ? 'FULL' : counters.pending ? 'WAITING' : 'SHORT', counters: totals }],
    page: 0, size: 10, totalElements: 1, totalPages: 1, totals, schools: [{ id: school, name: 'Trường A' }], terms: [{ id: term, name: 'HK1' }] };
}

async function session(page: Page, schoolSide = false, signedOut = false, autoLoad = true) {
  let authenticated = !signedOut;
  const schoolPermissions = ['cooperation:school:review', 'enterprise_verification:school:review',
    'matching:run:execute', 'matching:school:detail_read', 't5:proposal:manage', 'placement:school:write', 'schoolRosterImport:manage'];
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname.replace('/api/v1', '');
    const role = schoolSide ? 'SCHOOL_STAFF' : 'ENTERPRISE', org = schoolSide ? school : enterprise;
    if (path === '/cooperation/organizations') return route.fulfill({ json: schoolSide
      ? [{ id: school, name: 'Trường Đại học Giao thông vận tải TP.HCM', type: 'UNIVERSITY' }]
      : [{ id: enterprise, name: 'Công ty FPT Software', type: 'ENTERPRISE' }, { id: other, name: 'Công ty đối tác từ API', type: 'ENTERPRISE' }] });
    if (path.endsWith('/permissions')) return route.fulfill({ json: [org, ...(schoolSide ? [] : [other])].map(organizationId => ({
      role, organizationId, permissions: schoolSide ? schoolPermissions : ['cooperation:enterprise:create'],
    })) });
    if (path === '/auth/me/navigation-school-scopes') return route.fulfill({ json: schoolSide ? schoolPermissions.map(permissionCode => ({
      schoolOrgId: school, termId: term, permissionCode, validFrom: '2026-01-01T00:00:00Z', validUntil: '2030-01-01T00:00:00Z',
    })) : [] });
    if (path === '/organization-mandates') return route.fulfill({ json: rows([]) });
    if (path === '/t3/context-assignments/me') return route.fulfill({ json: [] });
    if (path === '/partner-discovery/eligibility') return route.fulfill({ json: { eligible: false } });
    const user = { userId: 'test-user', email: 'test@example.test', displayName: 'Portal tester', memberships: [{ role, organizationId: org }] };
    if (path === '/auth/login') { authenticated = true; return route.fulfill({ json: user }); }
    if (path === '/auth/me') return authenticated ? route.fulfill({ json: user }) : route.fulfill({ status: 401, json: { error: 'SESSION_EXPIRED' } });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'test-token' } });
    if (path === '/enterprise/demand-references/schools') return route.fulfill({ json: rows([{ schoolOrgId: school, name: 'Trường Đại học Giao thông vận tải TP.HCM' }]) });
    if (path === '/enterprise/demand-references/terms' || path === '/terms') return route.fulfill({ json: rows([{ termId: term, termCode: 'Học kỳ 1 · 2026–2027' }]) });
    if (path.endsWith('/verifications')) return route.fulfill({ json: rows([]) });
    if (path === '/enterprise/demands') return route.fulfill({ json: rows(route.request().headers()['x-organization-id'] === other ? [] : [demand]) });
    if (path.endsWith('/cooperations')) return route.fulfill({ json: rows(route.request().headers()['x-organization-id'] === other ? [] : [cooperation]) });
    if (path.endsWith('/cooperations/' + cooperationId)) return route.fulfill({ json: { demand, cooperation, feedback: null } });
    if (path.endsWith('/proposals')) return route.fulfill({ json: rows([]) });
    if (path.endsWith('/proposal-batches')) return route.fulfill({ json: rows([]) });
    if (path.endsWith('/capacity')) return route.fulfill({ json: { quantity: 3, activeReservations: 0, placedCount: 0, openForNomination: 3 } });
    if (path.endsWith('/publication')) return route.fulfill({ json: { cooperationId, version: 3, publishedAt: null, closedAt: null } });
    if (path === `/${schoolSide ? 'school' : 'enterprise'}/placements/progress`) return route.fulfill({ json: progressRows(schoolSide) });
    if (path === `/${schoolSide ? 'school' : 'enterprise'}/placements/summary`) return route.fulfill({ json: { demandId: demand.demandId, cooperationId, target: 3, placed: 0, pending: 0, remaining: 3 } });
    if (path === `/${schoolSide ? 'school' : 'enterprise'}/placements`) return route.fulfill({ json: rows([]) });
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  if (autoLoad) {
    await page.goto('/dang-nhap');
    if (!signedOut) await expect(page.getByRole('heading', { name: schoolSide ? 'Tổng quan Nhà trường' : 'Tổng quan doanh nghiệp', exact: true })).toBeVisible();
  }
}

for (const schoolSide of [true, false]) for (const width of [320, 390]) test(`phone controls and drawer remain usable for ${schoolSide ? 'school' : 'enterprise'} at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, schoolSide);
  const menu = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true });
  const trigger = (await menu.boundingBox())!;
  expect(trigger.width).toBeGreaterThanOrEqual(44); expect(trigger.height).toBeGreaterThanOrEqual(44);
  const term = page.getByRole('combobox', { name: 'Kỳ theo dõi', exact: true });
  await expect(term).toHaveCSS('font-size', '16px');
  expect((await term.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const account = page.locator('.topbar .role-menu-trigger');
  await account.click();
  const popup = page.locator('.role-menu-popover');
  await expect(popup).toBeVisible();
  const bounds = (await popup.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
  await page.keyboard.press('Escape');
  await menu.click();
  await expect(page.locator('#main-navigation')).toHaveClass(/is-open/);
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
  const close = page.getByRole('button', { name: 'Đóng menu điều hướng', exact: true });
  expect((await close.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  await page.getByRole('link', { name: 'UT.Bridora trang chủ', exact: true }).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#main-navigation').locator('button:not(:disabled):not([tabindex="-1"]):visible, a[href]:visible').last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(page.locator('#main-navigation')).not.toHaveClass(/is-open/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('phone demand editor stacks its columns and keeps all input values readable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await session(page);
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await openWorkspacePage(page, "Nhu cầu thực tập");
  await page.getByRole('button', { name: 'Tạo nhu cầu', exact: true }).click();
  const editor = page.locator('.cooperation-editor');
  await expect(editor).toBeVisible();
  const columns = await editor.locator('.bm01-two-col-grid > div').evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y }; }));
  expect(columns).toHaveLength(2); expect(columns[0].x).toBeCloseTo(columns[1].x, 0); expect(columns[1].y).toBeGreaterThan(columns[0].y);
  for (const input of await editor.locator('input:not([type="checkbox"]):not([type="hidden"]), select, textarea').all()) await expect(input).toHaveCSS('font-size', '16px');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

for (const schoolSide of [false, true]) {
  const title = schoolSide ? 'Tổng quan Nhà trường' : 'Tổng quan doanh nghiệp';
  test(`${schoolSide ? 'school' : 'enterprise'} opens its overview on session restore and keeps the portal navigation on the account page`, async ({ page }) => {
    await session(page, schoolSide);
    await expect(page).toHaveTitle('Tổng quan | UT.Bridora');
    const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
    await openWorkspacePage(page, 'Tài khoản của tôi');
    await expect(page.getByRole('heading', { name: 'Tài khoản của tôi', exact: true })).toBeVisible();
    await expect(page.locator('.workspace-t5')).toBeVisible();
    await expect(navigation.getByRole('button', { name: 'Tổng quan', exact: true })).not.toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'Mở cổng doanh nghiệp', exact: true })).toHaveCount(0);
    await openWorkspacePage(page, "Tổng quan");
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  });

  test(`${schoolSide ? 'school' : 'enterprise'} goes directly from login to its overview`, async ({ page }) => {
    await session(page, schoolSide, true);
    await page.getByLabel('Email', { exact: true }).fill('test@example.test');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('Test-only-password-123!');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(page.locator('.workspace-t5')).toBeVisible();
  });
}

test('a direct internship case link keeps its destination for an enterprise user', async ({ page }) => {
  await session(page);
  const path = '/workspace/cases/77777777-7777-4777-8777-777777777777';
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Hồ sơ thực tập', level: 1, exact: true })).toBeVisible();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading', { name: 'Tổng quan doanh nghiệp', exact: true })).toHaveCount(0);
});

for (const role of ['ADMIN', 'STUDENT']) {
  test(`portal landing preserves the existing account entry for ${role}`, async ({ page }) => {
    await session(page);
    await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [
      { role: 'ENTERPRISE', organizationId: enterprise, permissions: ['cooperation:enterprise:create'] },
      { role, organizationId: role === 'ADMIN' ? null : school, permissions: role === 'STUDENT' ? ['student_profile:self:read'] : [] },
    ] }));
    await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
      userId: 'test-user', email: 'test@example.test', displayName: 'Portal tester', memberships: [
        { role: 'ENTERPRISE', organizationId: enterprise }, { role, organizationId: role === 'ADMIN' ? null : school },
      ],
    } }));
    // A role-default landing is tested at the root; explicit permitted URLs now survive Reload.
    await page.goto('/dang-nhap');
    await expect(page.getByRole('heading', { name: 'Tài khoản của tôi', exact: true })).toBeVisible();
    await expect(page.locator('.workspace-t5')).toHaveCount(0);
  });
}

test('enterprise overview counts all API pages and contains no fabricated panels', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/cooperations?*', route => {
    const current = Number(new URL(route.request().url()).searchParams.get('page'));
    return route.fulfill({ json: rows([{ ...cooperation, cooperationId: cooperationId + current }], current, 2) });
  });
  await openWorkspacePage(page, "Tổng quan");
  await page.reload();
  await expect(page.locator('.portal-stat').filter({ hasText: 'Hợp tác đã duyệt' }).locator('strong')).toHaveText('2');
  await expect(page.locator('.topbar').getByRole('button', { name: 'Mở thông báo', exact: true })).toBeVisible();
  await expect(page.getByText(/Lâm Gia Hân|Huỳnh Thị Minh Thơ|Hôm qua|FIGMA/)).toHaveCount(0);
  await page.screenshot({ path: '../target/t5-enterprise-portal.png', fullPage: true });
});

test('school overview keeps four scoped KPIs and student import is available only in the students menu', async ({ page }) => {
  await session(page, true);const imports: string[] = [];
  page.on('request', request => {if (/\/api\/v1\/.*(imports|roster|resend)/.test(request.url())) imports.push(request.url());});
  await expect(page.locator('.portal-stat')).toHaveCount(4);
  const panel = page.getByRole('region', { name: 'Nhập danh sách và Kích hoạt sinh viên', exact: true });
  await expect(panel).toHaveCount(0);
  await page.screenshot({ path: '../target/t5-ui-school-overview.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('button', { name: 'Sinh viên', exact: true }).click();
  await openWorkspacePage(page, "Danh sách và kích hoạt");
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Hướng dẫn cấu trúc cột và lưu ý nhập file', { exact: true })).toBeVisible();
  await expect(panel.getByLabel('Kỳ nhập danh sách', { exact: true })).toHaveValue('');
  await expect(panel.getByLabel('Tệp danh sách sinh viên', { exact: true })).toHaveCount(0);
  await expect(panel.locator('.roster-format-help')).toBeVisible();
  expect(imports).toEqual([]);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

for (const width of [1440, 390]) test(`school dashboard tasks resolve actual names and open the selected cooperation outside the visible list at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, true);
  const titles = ['Thực tập sinh Backend Java', 'Thực tập sinh Phân tích dữ liệu'];
  const pending = titles.map((title, index) => ({ ...cooperation, cooperationId: `44444444-4444-4444-8444-44444444444${index}`,
    demandId: `55555555-5555-4555-8555-55555555555${index}`, state: 'SUBMITTED' }));
  const details = pending.map((record, index) => ({ cooperation: record, feedback: null,
    demand: { ...demand, demandId: record.demandId, cooperationId: record.cooperationId, data: { ...demand.data, title: titles[index] } } }));
  const commands: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/v1/school/')) commands.push(request.method()); });
  await page.route('**/api/v1/school/cooperations?*', route => route.fulfill({ json: new URL(route.request().url()).searchParams.get('size') === '25'
    ? { ...rows([pending[0]]), size: 25, totalElements: 26, totalPages: 2 } : rows(pending) }));
  for (const detail of details) await page.route('**/api/v1/school/cooperations/' + detail.cooperation.cooperationId, route => route.fulfill({ json: detail }));
  await page.reload();
  const tasks = page.locator('.portal-dashboard-tasks');
  await expect(tasks.getByText(titles[0], { exact: true })).toBeVisible();
  const selected = tasks.getByRole('row').filter({ hasText: titles[1] });
  await expect(selected).toContainText('Lần gửi 1');
  await selected.locator('.portal-task-title').click();
  const detail = page.locator('#school-cooperation-detail-' + pending[1].cooperationId);
  await expect(detail.getByRole('heading', { name: titles[1], exact: true })).toBeVisible();
  await expect(detail.getByRole('heading', { name: titles[0], exact: true })).toHaveCount(0);
  await expect(detail).toBeFocused();
  const heading = (await detail.getByRole('heading', { name: titles[1], exact: true }).boundingBox())!;
  const dialog = page.getByRole('dialog', { name: 'Chi tiết đề nghị hợp tác', exact: true });
  await expect(dialog).toBeVisible();
  expect(heading.y).toBeGreaterThanOrEqual((await dialog.boundingBox())!.y);
  expect(heading.y).toBeLessThan(860);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect(commands).toEqual([]);
  await page.screenshot({ path: `../target/dashboard-task-cooperation-${width}.png`, fullPage: true, animations: 'disabled' });
});

test('school dashboard verification task opens and expands the exact dossier outside the visible list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });await page.emulateMedia({ reducedMotion: 'reduce' });await session(page, true);
  const dossiers = ['Doanh nghiệp Công nghệ Ánh Dương', 'Doanh nghiệp Giải pháp Sông Xanh'].map((registeredName, index) => ({
    verificationId: `66666666-6666-4666-8666-66666666666${index}`, enterpriseOrgId: enterprise, state: 'SUBMITTED', version: 1,
    missingFields: [], decisionRef: null, data: { schoolOrgId: school, previousVerificationId: null, registrationCode: 'REG-' + index, registeredName,
      address: 'Địa chỉ kiểm thử ' + index, contactName: 'Liên hệ ' + index, contactEmail: `contact-${index}@example.test`, contactPhone: '0901234567', evidenceFileIds: [] },
  }));
  await page.route('**/api/v1/school/verifications?*', route => route.fulfill({ json: new URL(route.request().url()).searchParams.get('size') === '25'
    ? { ...rows([dossiers[0]]), size: 25, totalElements: 26, totalPages: 2 } : rows(dossiers) }));
  for (const dossier of dossiers) await page.route('**/api/v1/school/verifications/' + dossier.verificationId, route => route.fulfill({ json: dossier }));
  const termEnd = '2099-06-30';
  await page.route('**/api/v1/terms?*', route => route.fulfill({ json: rows([
    { termId: term, schoolOrgId: school, termCode: 'HK2', status: 'ACTIVE', endDate: termEnd },
  ]) }));
  await page.reload();
  const tasks = page.locator('.portal-dashboard-tasks');
  await tasks.getByRole('row').filter({ hasText: dossiers[1].data.registeredName }).getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  const detail = page.getByRole('article', { name: 'Chi tiết hồ sơ xác minh BM-03', exact: true });
  await expect(detail.getByRole('heading', { name: 'Hồ sơ · ' + dossiers[1].data.registeredName, exact: true })).toBeVisible();
  await expect(detail.locator('.bm03-expanded-section')).toBeVisible();
  await expect(detail).toContainText(dossiers[1].data.address);await expect(detail).not.toContainText(dossiers[0].data.registeredName);
  await expect(detail).toBeFocused();
  const validity = detail.getByRole('region', { name: 'Thiết lập thời hạn xác thực theo kỳ' });
  const termSelect = validity.getByRole('combobox', { name: 'Kỳ thực tập áp dụng' });
  await termSelect.selectOption(term);
  await expect(validity.getByLabel('Có hiệu lực đến ngày', { exact: true })).toHaveValue(termEnd);
  await detail.getByRole('button', { name: 'Đóng chi tiết hồ sơ', exact: true }).click();
  await page.getByRole('row').filter({ hasText: dossiers[0].data.registeredName }).click();
  await expect(detail.getByRole('heading', { name: 'Hồ sơ · ' + dossiers[0].data.registeredName, exact: true })).toBeVisible();
  await expect(detail).not.toContainText(dossiers[1].data.registeredName);
  await page.route('**/api/v1/school/verifications/' + dossiers[1].verificationId, route => route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
  await detail.getByRole('button', { name: 'Đóng chi tiết hồ sơ', exact: true }).click();
  await openWorkspacePage(page, "Tổng quan");
  await page.locator('.portal-dashboard-tasks').getByRole('row').filter({ hasText: dossiers[1].data.registeredName }).getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.getByText('Hồ sơ xác minh đã thay đổi hoặc không còn trong phạm vi truy cập.', { exact: true })).toBeVisible();
  await expect(detail).toHaveCount(0);
});

test('dashboard task hides internal ids when title lookup fails and never opens another cooperation on denied access', async ({ page }) => {
  await session(page, true);
  const record = { ...cooperation, cooperationId: '77777777-7777-4777-8777-777777775599', state: 'SUBMITTED' };
  await page.route('**/api/v1/school/cooperations?*', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/school/cooperations/' + record.cooperationId, route => route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } }));
  await page.reload();
  const tasks = page.locator('.portal-dashboard-tasks');
  await expect(tasks.locator('.portal-task-title')).toHaveText('Đề nghị hợp tác');
  await tasks.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.getByText('Đề nghị đã thay đổi hoặc không còn trong phạm vi truy cập.', { exact: true })).toBeVisible();
  await expect(page.locator('.school-cooperation-detail')).toHaveCount(0);
});

for (const schoolSide of [true, false]) test(`${schoolSide ? 'school' : 'enterprise'} dashboard shortcut opens the existing placement workspace`, async ({ page }) => {
  await session(page, schoolSide);
  await page.getByRole('region', { name: 'Truy cập nhanh', exact: true }).getByRole('button', {
    name: schoolSide ? 'Theo dõi tiếp nhận thực tập' : 'Thực tập và bàn giao', exact: true,
  }).click();
  await expect(page.getByRole('region', { name: 'Tổng hợp tiếp nhận theo phạm vi', exact: true })).toBeVisible();
  if (!schoolSide) {
    await expect(page.getByRole('heading', { name: demand.data.title, exact: true })).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Xem tiếp nhận', exact: true }).click();
  if (false) {
    await page.getByRole('button', { name: 'Xem tiếp nhận', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: demand.data.title, exact: true })).toBeVisible();
});

test('demand cards expose actual required and preferred skill counts without changing the draft', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([{ ...demand,
    data: { ...demand.data, required: { ...demand.data.required, skills: [{ skillCode: 'JAVA', minLevel: 2, minYearsPractice: null }, { skillCode: 'SQL', minLevel: null, minYearsPractice: 1 }] },
      preferred: [{ skillCode: 'REACT', minLevel: 2, minYearsPractice: null }] },
  }]) }));
  await openWorkspacePage(page, "Nhu cầu thực tập");
  await expect(page.getByLabel('Tóm tắt kỹ năng tuyển dụng').locator('dd')).toHaveText(['2', '1']);
  await expect(page.getByRole('heading', { name: demand.data.title, exact: true })).toBeVisible();
});

test('enterprise candidates use the approved cooperation API and switching organization clears the old scope', async ({ page }) => {
  await session(page, false, false, false);
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [] }));
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await page.getByLabel('Hợp tác đang xem', { exact: true }).selectOption(cooperationId);
  await expect(page.getByLabel('Hợp tác đang xem', { exact: true }).locator('option:checked')).toHaveText(demand.data.title);
  await expect(page.getByText('Chưa có hồ sơ được chia sẻ hợp lệ.', { exact: true })).toBeVisible();
  await page.getByLabel('Doanh nghiệp đang làm việc', { exact: true }).selectOption(other);
  await expect(page.getByRole('heading', { name: 'Chưa có hợp tác được duyệt', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: demand.data.title, exact: true })).toHaveCount(0);
});

for (const width of [1440, 390, 320]) test(`school cooperation renders synthetic term as a readable period at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await session(page, true, false, false);
  await page.route('**/api/v1/terms?**', route => route.fulfill({ json: rows([{ termId: term, schoolOrgId: school,
    termCode: 'utb-synth-20261128-v1-2026-2027', startDate: '2026-08-20', endDate: '2027-04-07' }]) }));
  await page.goto('/dang-nhap');
  await openWorkspacePage(page, 'Duyệt hợp tác');
  const cell = page.locator('.school-coop-term').first();
  await expect(cell).toContainText('Kỳ thực tập 2026–2027');
  await expect(cell).toContainText('20/08/2026 – 07/04/2027');
  await expect(cell).not.toContainText('utb-synth-');
  const options = page.getByLabel('Kỳ theo dõi', { exact: true });
  await expect(options.locator(`option[value="${term}"]`)).toContainText('Kỳ thực tập 2026–2027');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('school cooperation presents the submitted details, real term label and readable mobile cards', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, true);
  await page.route('**/api/v1/terms?**', route => route.fulfill({ json: rows([{ termId: term, schoolOrgId: school, termCode: 'HK1 2026–2027' }]) }));
  const input = { ...demand, data: { ...demand.data, required: { ...demand.data.required, skills: [{ skillCode: 'JAVA', minLevel: 3, minYearsPractice: 1 }] } } };
  await page.route('**/api/v1/school/cooperations/' + cooperationId, route => route.fulfill({ json: { demand: input, cooperation,
    feedback: { reasonCode: null, missingFields: [], decisionRef: 'QD-API-APPROVED' } } }));
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await openWorkspacePage(page, "Duyệt hợp tác");
  const table = page.getByRole('table', { name: 'Danh sách đề nghị hợp tác', exact: true });
  await expect(table.getByText('HK1 2026–2027', { exact: true })).toBeVisible();
  await expect(table.getByRole('heading', { name: demand.data.title, exact: true })).toBeVisible();
  await expect(table.getByRole('heading', { name: 'Đề nghị 1', exact: true })).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Tìm kiếm đề nghị hợp tác', exact: true }).fill(demand.data.title);
  await expect(table.getByRole('heading', { name: demand.data.title, exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Tìm kiếm đề nghị hợp tác', exact: true }).fill('');
  const open = page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true });
  await open.click();
  const summary = page.locator('.school-coop-summary');
  await expect(summary.getByRole('heading', { name: demand.data.title, exact: true })).toBeVisible();
  await expect(summary.locator('.school-coop-skill-tags')).toContainText('JAVA');
  await expect(summary.locator('.school-coop-skill-tags')).toContainText('Mức 3');
  await expect(summary.getByRole('region', { name: 'Kết quả xét duyệt', exact: true })).toContainText('QD-API-APPROVED');
  await expect(summary.locator('.school-coop-feedback')).toHaveCSS('background-color', 'rgb(241, 250, 246)');
  await expect(summary.locator('.school-coop-description > h4')).toHaveCSS('font-size', '13.5px');
  await expect(summary.locator('.school-coop-description > p')).toHaveCSS('font-size', '14.5px');
  await expect(summary.locator('.school-coop-quantity')).toHaveCSS('font-size', '15.5px');
  await expect(summary.locator('.school-coop-quantity')).toHaveText('3 vị trí');
  await expect(summary.getByRole('button', { name: 'Xem thêm nội dung', exact: true })).toHaveCount(0);
  await expect(summary.getByRole('button', { name: /Xem tất cả .* kỹ năng/ })).toHaveCount(0);
  await expect(open).toHaveAttribute('aria-expanded', 'true');
  await page.screenshot({ path: '../target/school-cooperation-redesign-desktop.png', fullPage: true });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator('#main-navigation')).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await expect(open).toBeVisible();
    await page.screenshot({ path: `../target/school-cooperation-redesign-${width}.png`, fullPage: true });
  }
  await summary.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
  await expect(summary).toHaveCount(0); await expect(open).toHaveAttribute('aria-expanded', 'false'); await expect(open).toBeFocused();
});

for (const width of [1440, 390, 320]) test(`school cooperation supports long content and many skills at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, true);
  const description = ('Nhiệm vụ thực tập: phát triển, kiểm tra và bàn giao sản phẩm.\n' + 'X'.repeat(128) + '\n').repeat(60).slice(0, 10000);
  const skills = Array.from({ length: 50 }, (_, index) => ({ skillCode: index === 0 ? 'S'.repeat(64) : 'SKILL_' + index, minLevel: 3, minYearsPractice: 1 }));
  const preferred = Array.from({ length: 8 }, (_, index) => ({ skillCode: 'PREFERRED_' + index, minLevel: 2, minYearsPractice: null }));
  const longDemand = { ...demand, data: { ...demand.data, description, preferred,
    required: { ...demand.data.required, skills, majorCodes: Array.from({ length: 12 }, (_, index) => 'MAJOR_' + index) } } };
  const writes: string[] = []; page.on('request', request => { if (request.url().includes('/api/v1/') && request.method() !== 'GET' && !isSessionActivity(request)) writes.push(request.method() + request.url()); });
  await page.route('**/api/v1/school/cooperations/' + cooperationId, route => route.fulfill({ json: { demand: longDemand, cooperation,
    feedback: { reasonCode: null, missingFields: [], decisionRef: 'QD-' + 'R'.repeat(117) } } }));
  const menu = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true });
  if (await menu.isVisible()) await menu.click();
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await openWorkspacePage(page, "Duyệt hợp tác");
  await page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  const summary = page.locator('.school-coop-summary'), paragraph = summary.locator('.school-coop-description > p');
  const expandContent = summary.getByRole('button', { name: 'Xem thêm nội dung', exact: true });
  await expect(expandContent).toBeVisible();
  const compactHeight = (await paragraph.boundingBox())!.height;
  expect(compactHeight).toBeLessThanOrEqual(186);
  await expandContent.click();
  await expect(paragraph).not.toHaveClass(/is-clamped/);
  expect(await paragraph.textContent()).toBe(description);
  expect((await paragraph.boundingBox())!.height).toBeGreaterThan(compactHeight + 100);
  await summary.getByRole('button', { name: 'Thu gọn nội dung', exact: true }).click();
  await expect(paragraph).toHaveClass(/is-clamped/);
  const required = summary.getByRole('list', { name: 'Tiêu chí bắt buộc', exact: true });
  await expect(required.getByRole('listitem')).toHaveCount(6);
  const expandSkills = summary.getByRole('button', { name: 'Xem tất cả 50 kỹ năng', exact: true });
  await expect(expandSkills).toHaveAttribute('aria-expanded', 'false');
  await expandSkills.click();
  await expect(required.getByRole('listitem')).toHaveCount(50);
  await expect(required.getByRole('listitem').last()).toContainText('SKILL_49');
  await expect(summary.getByRole('list', { name: 'Tiêu chí ưu tiên', exact: true }).getByRole('listitem')).toHaveCount(6);
  await summary.getByRole('button', { name: 'Xem tất cả 8 kỹ năng', exact: true }).click();
  await expect(summary.getByRole('list', { name: 'Tiêu chí ưu tiên', exact: true }).getByRole('listitem')).toHaveCount(8);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `../target/school-cooperation-long-${width}.png`, fullPage: true });
  await summary.getByRole('button', { name: 'Thu gọn kỹ năng', exact: true }).first().click();
  await expect(required.getByRole('listitem')).toHaveCount(6);
  await summary.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
  await page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  await expect(summary.getByRole('list', { name: 'Tiêu chí bắt buộc', exact: true }).getByRole('listitem')).toHaveCount(6);
  await expect(summary.getByRole('button', { name: 'Xem thêm nội dung', exact: true })).toHaveAttribute('aria-expanded', 'false');
  expect(writes).toEqual([]);
});

test('school cooperation title lookups are bounded, reusable and reject foreign data', async ({ page }) => {
  await session(page, true, false, false);
  const entries = Array.from({ length: 5 }, (_, index) => ({ ...cooperation,
    cooperationId: '99999999-9999-4999-8999-' + String(index + 1).padStart(12, '0') }));
  let release!: () => void, started!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const firstWave = new Promise<void>(resolve => { started = resolve; });
  let active = 0, maximum = 0; const requested: string[] = [];
  // Isolate the paged list from the separate overview/notification title readers.
  await page.route('**/api/v1/school/cooperations?**', route => route.fulfill({ json: rows(new URL(route.request().url()).searchParams.get('size') === '25' ? entries : []) }));
  await page.route('**/api/v1/school/cooperations/*', async route => {
    const id = new URL(route.request().url()).pathname.split('/').pop()!;
    const index = entries.findIndex(item => item.cooperationId === id);
    expect(route.request().headers()['x-organization-id']).toBe(school);
    active++; maximum = Math.max(maximum, active); requested.push(id); if (requested.length === 3) started();
    await gate;
    active--;
    return route.fulfill({ json: { cooperation: entries[index], demand: { ...demand, data: { ...demand.data,
      schoolOrgId: index === 4 ? other : school, title: index === 4 ? 'PRIVATE-FOREIGN-TITLE' : 'Lập trình API ' + (index + 1) } }, feedback: null } });
  });
  await page.goto('/dang-nhap');
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await openWorkspacePage(page, "Duyệt hợp tác");
  try { await firstWave; expect(requested).toHaveLength(3); } finally { release(); }
  const table = page.getByRole('table', { name: 'Danh sách đề nghị hợp tác', exact: true });
  await expect(table.getByRole('heading', { name: 'Lập trình API 4', exact: true })).toBeVisible();
  await expect(table.getByRole('heading', { name: 'Chưa tải được tên nhu cầu', exact: true })).toBeVisible();
  await expect(page.getByText('PRIVATE-FOREIGN-TITLE', { exact: true })).toHaveCount(0);
  expect(maximum).toBeLessThanOrEqual(3); expect(requested).toHaveLength(5);
  await page.getByRole('searchbox', { name: 'Tìm kiếm đề nghị hợp tác', exact: true }).fill('Lập trình API 2');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table.getByRole('heading', { name: 'Lập trình API 2', exact: true })).toBeVisible();
  expect(requested).toHaveLength(5);
});

test('school cooperation redesign preserves the decision DTO and tolerates unavailable term names', async ({ page }) => {
  await session(page, true);
  let current = { ...cooperation, state: 'SUBMITTED' }; const commands: unknown[] = [];
  await page.route('**/api/v1/terms?**', route => route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } }));
  await page.route('**/api/v1/school/cooperations?**', route => route.fulfill({ json: rows([current]) }));
  await page.route('**/api/v1/school/cooperations/' + cooperationId, route => route.fulfill({ json: { demand, cooperation: current, feedback: null } }));
  await page.route('**/api/v1/school/cooperations/' + cooperationId + '/decision', route => {
    expect(route.request().method()).toBe('PATCH'); expect(route.request().headers()['x-organization-id']).toBe(school);
    expect(route.request().headers()['idempotency-key']).toBeTruthy(); commands.push(route.request().postDataJSON());
    current = { ...current, state: 'APPROVED', version: current.version + 1 }; return route.fulfill({ json: current });
  });
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await openWorkspacePage(page, "Duyệt hợp tác");
  await expect(page.locator('.school-coop-term')).toContainText('—');
  await page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  await page.getByRole('textbox', { name: 'Căn cứ quyết định', exact: true }).fill('QD-UI-REVIEW');
  await page.getByRole('button', { name: 'Lưu kết quả xét duyệt', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Danh sách đề nghị hợp tác', exact: true }).getByRole('heading', { name: demand.data.title, exact: true })).toBeVisible();
  await expect(page.locator('.school-coop-state')).toHaveText('Đã duyệt');
  expect(commands).toEqual([{ expectedVersion: cooperation.version, decision: 'APPROVE', reasonCode: null, decisionRef: 'QD-UI-REVIEW', missingFields: [] }]);
});

test('school portal opens real verification and nomination screens and fits a mobile viewport', async ({ page }) => {
  await session(page, true);
  const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await navigation.getByRole('button', { name: 'Doanh nghiệp đối tác', exact: true }).click();
  await openWorkspacePage(page, "Xác minh doanh nghiệp");
  await expect(page.getByText('Chưa có hồ sơ xác minh trong phạm vi này.')).toBeVisible();
  await openWorkspacePage(page, "Tiếp nhận thực tập");
  await openWorkspacePage(page, "Đề xuất sinh viên");
  await expect(page.getByRole('region', { name: 'Tiến trình đề xuất', exact: true })).toBeVisible();
  await openWorkspacePage(page, "Đối chiếu hồ sơ");
  await expect(page).toHaveURL(/\/school\/matching(?:\?|$)/);
  await openWorkspacePage(page, "Tổng quan");
  await page.screenshot({ path: '../target/t5-school-portal.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#main-navigation')).toBeHidden();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await expect(page.locator('#main-navigation')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#main-navigation')).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: '../target/t5-school-portal-mobile.png', fullPage: true });
});

for (const schoolSide of [true, false]) test(`${schoolSide ? 'school hides' : 'enterprise retains'} cooperation drafts and their filter`, async ({ page }) => {
  await session(page, schoolSide);
  const side = schoolSide ? 'school' : 'enterprise';
  await page.route(`**/api/v1/${side}/cooperations?**`, route => route.fulfill({ json: rows([{ ...cooperation, state: 'DRAFT', submissionNo: 0 }]) }));
  if (schoolSide) await openWorkspacePage(page, 'Duyệt hợp tác');
  else await openEnterpriseCooperations(page);
  if (schoolSide) {
    const filter = page.getByRole('combobox', { name: 'Lọc trạng thái đề nghị', exact: true });
    await expect(filter).toBeVisible();
    await expect(filter.locator('option[value="DRAFT"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true })).toHaveCount(0);
    await expect(page.getByText('Đề nghị 1 · Bản nháp', { exact: true })).toHaveCount(0);
  } else {
    const draftFilter = page.getByRole('button', { name: /Bản nháp/ });
    await expect(draftFilter).toBeVisible();
    await draftFilter.click();
    await expect(page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true })).toBeVisible();
  }
});

for (const schoolSide of [true, false]) test(`${schoolSide ? 'school hides' : 'enterprise retains'} verification drafts and their filter`, async ({ page }) => {
  await session(page, schoolSide);
  const record = { verificationId: 'verification-private', enterpriseOrgId: enterprise, schoolOrgId: school, state: 'DRAFT', submissionNo: 0, version: 1,
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: 'PRIVATE-DRAFT', registeredName: 'Private draft company',
      address: 'Private draft address', contactName: 'Private contact', contactEmail: 'private@example.test', contactPhone: '0901234567', evidenceFileIds: [] },
    missingFields: [], decisionRef: null };
  await page.route(`**/api/v1/${schoolSide ? 'school' : 'enterprise'}/verifications?*`, route => route.fulfill({ json: rows([record]) }));
  await openWorkspacePage(page, schoolSide ? 'Xác minh doanh nghiệp' : 'Xác minh theo trường');
  const filter = page.getByRole('combobox', { name: 'Lọc trạng thái xác minh', exact: true });
  await expect(filter).toBeVisible();
  await expect(filter.locator('option[value="DRAFT"]')).toHaveCount(schoolSide ? 0 : 1);
  if (schoolSide) {
    await expect(page.getByText(record.data.registeredName, { exact: true })).toHaveCount(0);
    await expect(page.getByText(record.data.registrationCode, { exact: true })).toHaveCount(0);
    await expect(page.getByText('Chưa có hồ sơ xác minh trong phạm vi này.', { exact: true })).toBeVisible();
  } else {
    await filter.selectOption('DRAFT');
    await expect(page.getByText(record.data.registeredName, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bổ sung hồ sơ', exact: true })).toBeVisible();
  }
});

test('verification selects a school from the API and saves entered data without synthetic evidence', async ({ page }) => {
  await session(page);
  let record: object | null = null;
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([{ schoolOrgId: school, name: 'Trường từ API' }]) }));
  await page.route('**/api/v1/enterprise/verifications?*', route => route.fulfill({ json: rows(record ? [record] : []) }));
  await page.route('**/api/v1/enterprise/verifications', async route => {
    const data = route.request().postDataJSON();
    expect(data).toEqual({ schoolOrgId: school, previousVerificationId: null, registrationCode: 'CT-TEST', registeredName: 'Doanh nghiệp kiểm thử',
      address: 'Địa chỉ kiểm thử', contactName: 'Người liên hệ kiểm thử', contactEmail: 'contact@example.test', contactPhone: '0901234567', evidenceFileIds: [] });
    expect(route.request().headers()['x-organization-id']).toBe(enterprise);
    expect(route.request().headers()['idempotency-key']).toBeTruthy();
    record = { verificationId: 'verification-test', state: 'DRAFT', version: 1, data, missingFields: [], decisionRef: null };
    await route.fulfill({ status: 201, json: record });
  });
  await openWorkspacePage(page, "Xác minh theo trường");
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Chọn tài liệu', exact: true })).toHaveCount(0);
  await expect(page.locator('.verification-evidence-note')).toContainText('Lưu hồ sơ trước, sau đó chọn Bổ sung hồ sơ');
  await page.getByLabel('Trường nhận hồ sơ').selectOption(school);
  for (const [label, value] of [['Mã đăng ký doanh nghiệp', 'CT-TEST'], ['Tên đăng ký', 'Doanh nghiệp kiểm thử'], ['Địa chỉ', 'Địa chỉ kiểm thử'],
    ['Người liên hệ', 'Người liên hệ kiểm thử'], ['Email liên hệ', 'contact@example.test'], ['Điện thoại liên hệ', '0901234567']]) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  await page.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Gửi xác minh', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Dùng thông tin hồ sơ', exact: true })).toHaveCount(0);
});

test('creating a verification dossier allows queuing evidence before saving and auto-attaches CLEAN uploads', async ({ page }) => {
  await session(page);
  const id = '66666666-6666-4666-8666-666666666667';
  const fileId = '99999999-9999-4999-8999-999999999998';
  let record: { verificationId: string; state: string; version: number; data: Record<string, unknown>; missingFields: string[]; decisionRef: null } | null = null;
  let uploads = 0;
  let patches = 0;
  const cleanFile = {
    fileId,
    resource: { resourceType: 'ENTERPRISE_VERIFICATION', resourceId: id },
    purpose: 'VERIFICATION',
    originalName: 'giay-phep.pdf',
    contentType: 'application/pdf',
    sizeBytes: 32,
    scanStatus: 'CLEAN',
    deletedAt: null,
  };
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([{ schoolOrgId: school, name: 'Trường từ API' }]) }));
  await page.route('**/api/v1/enterprise/verifications?*', route => route.fulfill({ json: rows(record ? [record] : []) }));
  await page.route('**/api/v1/enterprise/verifications', async route => {
    const data = route.request().postDataJSON();
    expect(data.evidenceFileIds).toEqual([]);
    record = { verificationId: id, state: 'DRAFT', version: 1, data, missingFields: [], decisionRef: null };
    await route.fulfill({ status: 201, json: record });
  });
  await page.route('**/api/v1/files', async route => {
    uploads++;
    expect(route.request().postData()).toContain(id);
    await route.fulfill({ status: 202, json: cleanFile });
  });
  await page.route('**/api/v1/files/*/metadata', route => route.fulfill({ json: cleanFile }));
  await page.route('**/api/v1/enterprise/verifications/' + id, async route => {
    patches++;
    const body = route.request().postDataJSON();
    expect(body.expectedVersion).toBe(1);
    expect(body.data.evidenceFileIds).toEqual([fileId]);
    record = { ...record!, version: 2, data: body.data };
    await route.fulfill({ json: record });
  });

  await openWorkspacePage(page, 'Xác minh theo trường');
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  const editor = page.locator('.enterprise-verification-editor');
  await expect(editor.getByLabel('Chọn tài liệu minh chứng', { exact: true })).toBeEnabled();

  await editor.getByLabel('Chọn tài liệu minh chứng', { exact: true }).setInputFiles({
    name: 'wrong.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('PK'),
  });
  await expect(editor).toContainText('Chỉ nhận tài liệu PDF, PNG hoặc JPEG.');

  await editor.getByLabel('Chọn tài liệu minh chứng', { exact: true }).setInputFiles({
    name: 'giay-phep.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nSynthetic\n%%EOF'),
  });
  await expect(editor).toContainText('Tài liệu chờ tải 1 · giay-phep.pdf');

  await editor.getByLabel('Trường nhận hồ sơ', { exact: true }).selectOption(school);
  for (const [label, value] of [
    ['Mã đăng ký doanh nghiệp', '0101248141'],
    ['Tên đăng ký', 'Doanh nghiệp tạo kèm tệp'],
    ['Địa chỉ', 'Địa chỉ kiểm thử'],
    ['Người liên hệ', 'Người liên hệ'],
    ['Email liên hệ', 'contact@example.test'],
    ['Điện thoại liên hệ', '0901234567'],
  ]) {
    await editor.getByLabel(label, { exact: true }).fill(value);
  }
  await editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gửi xác minh', exact: true })).toBeEnabled();
  expect(uploads).toBe(1);
  expect(patches).toBe(1);
});

test('creating a verification dossier transitions to async scan polling if queued file starts PENDING', async ({ page }) => {
  await session(page);
  const id = '66666666-6666-4666-8666-666666666668';
  const fileId = '99999999-9999-4999-8999-999999999997';
  let clean = false;
  let record: { verificationId: string; state: string; version: number; data: Record<string, unknown>; missingFields: string[]; decisionRef: null } | null = null;
  const file = () => ({
    fileId,
    resource: { resourceType: 'ENTERPRISE_VERIFICATION', resourceId: id },
    purpose: 'VERIFICATION',
    originalName: 'scan-pending.pdf',
    contentType: 'application/pdf',
    sizeBytes: 32,
    scanStatus: clean ? 'CLEAN' : 'PENDING',
    deletedAt: null,
  });
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([{ schoolOrgId: school, name: 'Trường từ API' }]) }));
  await page.route('**/api/v1/enterprise/verifications?*', route => route.fulfill({ json: rows(record ? [record] : []) }));
  await page.route('**/api/v1/enterprise/verifications', async route => {
    const data = route.request().postDataJSON();
    record = { verificationId: id, state: 'DRAFT', version: 1, data, missingFields: [], decisionRef: null };
    await route.fulfill({ status: 201, json: record });
  });
  await page.route('**/api/v1/files', route => route.fulfill({ status: 202, json: file() }));
  await page.route('**/api/v1/files/*/metadata', route => route.fulfill({ json: file() }));
  await page.route('**/api/v1/enterprise/verifications/' + id, async route => {
    const body = route.request().postDataJSON();
    expect(body.data.evidenceFileIds).toEqual([fileId]);
    record = { ...record!, version: 2, data: body.data };
    await route.fulfill({ json: record });
  });

  await openWorkspacePage(page, 'Xác minh theo trường');
  await page.getByRole('button', { name: 'Tạo hồ sơ xác minh', exact: true }).click();
  const editor = page.locator('.enterprise-verification-editor');
  await editor.getByLabel('Chọn tài liệu minh chứng', { exact: true }).setInputFiles({
    name: 'scan-pending.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nPending\n%%EOF'),
  });
  await editor.getByLabel('Trường nhận hồ sơ', { exact: true }).selectOption(school);
  for (const [label, value] of [
    ['Mã đăng ký doanh nghiệp', '0101248141'],
    ['Tên đăng ký', 'Doanh nghiệp chờ quét'],
    ['Địa chỉ', 'Địa chỉ kiểm thử'],
    ['Người liên hệ', 'Người liên hệ'],
    ['Email liên hệ', 'contact@example.test'],
    ['Điện thoại liên hệ', '0901234567'],
  ]) {
    await editor.getByLabel(label, { exact: true }).fill(value);
  }
  await editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true }).click();

  await expect(editor.getByRole('heading', { name: 'Bổ sung thông tin xác minh', exact: true })).toBeVisible();
  await expect(editor).toContainText('Đang chờ kiểm tra an toàn tài liệu');
  await expect(editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true })).toBeDisabled();
  clean = true;
  await expect(editor).toContainText('Tài liệu đã được xác nhận an toàn', { timeout: 6000 });
  await editor.getByRole('button', { name: 'Lưu hồ sơ xác minh', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gửi xác minh', exact: true })).toBeEnabled();
});

test('selected cooperation stays selected when switching between candidates and placements', async ({ page }) => {
  await session(page);
  const secondId = '66666666-6666-4666-8666-666666666666';
  const secondDemand = { ...demand, demandId: 'demand-2', cooperationId: secondId, data: { ...demand.data, title: 'Nhu cầu thứ hai từ API' } };
  await page.route('**/api/v1/enterprise/cooperations?*', route => route.fulfill({ json: rows([cooperation, { ...cooperation, cooperationId: secondId, demandId: secondDemand.demandId }]) }));
  await page.route('**/api/v1/enterprise/cooperations/' + secondId, route => route.fulfill({ json: { demand: secondDemand, cooperation: { ...cooperation, cooperationId: secondId }, feedback: null } }));
  await page.route('**/api/v1/enterprise/placements/progress?*', route => {
    const base = progressRows(false);
    return route.fulfill({ json: { ...base, totalElements: 2, content: [...base.content, { ...base.content[0], demandId: secondDemand.demandId, title: secondDemand.data.title, cooperationId: secondId }] } });
  });
  const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await page.reload();
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await page.getByLabel('Hợp tác đang xem', { exact: true }).selectOption(secondId);
  await expect(page.getByLabel('Hợp tác đang xem', { exact: true })).toHaveValue(secondId);
  await expect(page.locator('.enterprise-candidate-scope option:checked')).toHaveText(secondDemand.data.title);
  await expect(page.locator('.enterprise-candidate-detail .candidate-cooperation-meta')).toBeVisible();
  await expect(page.getByRole('heading', { name: secondDemand.data.title, exact: true })).toHaveCount(0);
  await openWorkspacePage(page, "Tiếp nhận thực tập");
  await expect(page.getByLabel('Hợp tác đang xem', { exact: true })).toHaveCount(0);
  await page.getByRole('row').filter({ hasText: secondDemand.data.title }).getByRole('button', { name: 'Xem tiếp nhận', exact: true }).click();
  await expect(page.getByLabel('Hợp tác đang xem', { exact: true })).toHaveValue(secondId);
  await expect(page.getByRole('heading', { name: secondDemand.data.title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
  await expect(page.getByRole('heading', { name: secondDemand.data.title, exact: true })).toHaveCount(0);
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await expect(page.getByLabel('Hợp tác đang xem', { exact: true })).toHaveValue(secondId);
});

test('school portal keeps the placement conflict visible while refreshing its approved detail and candidates', async ({ page }) => {
  const crashes: string[] = [];page.on('pageerror', error => crashes.push(error.message));
  await session(page, true);let conflicted = false, candidateReads = 0, detailReads = 0;
  await page.route('**/api/v1/school/cooperations/' + cooperationId, route => {
    detailReads++;return route.fulfill({ json: { demand, cooperation, feedback: null } });
  });
  await page.route('**/api/v1/school/cooperations/' + cooperationId + '/proposals?*', route => {
    candidateReads++;return route.fulfill({ json: rows([]) });
  });
  await page.route('**/api/v1/school/placements**', route => {
    const path = new URL(route.request().url()).pathname;
    const counters = { target: 3, placed: conflicted ? 1 : 0, pending: conflicted ? 0 : 1, remaining: conflicted ? 2 : 3 };
    if (path.endsWith('/progress')) return route.fulfill({ json: progressRows(true, counters) });
    if (path.endsWith('/summary')) return route.fulfill({ json: { demandId: demand.demandId, cooperationId, ...counters } });
    return route.fulfill({ json: rows([{ placementId: 'placement-week4', schoolOrgId: school, enterpriseOrgId: enterprise, cooperationId, proposalItemId: 'proposal-week4', state: conflicted ? 'APPROVED' : 'PENDING_APPROVAL',
      version: conflicted ? 2 : 1, effectiveAt: '2027-02-01T00:00:00Z', startDate: '2027-02-01', endDate: '2027-05-01' }]) });
  });
  await page.route('**/api/v1/placements/placement-week4/approve', route => {
    conflicted = true;return route.fulfill({ status: 409, json: { errorCode: 'VERSION_CONFLICT' } });
  });
  await openWorkspacePage(page, "Tiếp nhận thực tập");
  await page.getByRole('row').filter({ hasText: demand.data.title }).getByRole('button', { name: 'Xem tiếp nhận', exact: true }).click();
  await page.getByRole('button', { name: 'Xem hồ sơ tiếp nhận 1', exact: true }).click();
  await page.getByRole('button', { name: 'Phê duyệt tiếp nhận', exact: true }).click();
  await page.getByLabel('Căn cứ thao tác tiếp nhận').fill('QD-WEEK4');const beforeCandidates = candidateReads, beforeDetail = detailReads;
  await page.getByRole('button', { name: 'Xác nhận phê duyệt', exact: true }).click();
  await expect(page.getByText('Tiếp nhận 1 · Đã duyệt, chờ bắt đầu')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tiếp nhận thực tập', exact: true })).toContainText('Dữ liệu vừa thay đổi.');
  await expect.poll(() => candidateReads).toBeGreaterThan(beforeCandidates);expect(detailReads).toBeGreaterThan(beforeDetail);
  await expect(page.getByLabel('Căn cứ thao tác tiếp nhận')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Tổng hợp tiếp nhận theo phạm vi' }).getByRole('rowheader', { name: /API Java Intern/ })).toBeVisible();
  expect(crashes).toEqual([]);
});

test('placement overview can select rejected and no-cooperation demands without opening approval actions', async ({ page }) => {
  await session(page, true);
  const counters = { target: 0, placed: 0, pending: 0, reservations: 0, declined: 0, enterpriseAccepted: 0, pendingCreation: 0, pendingApproval: 0, remaining: 0, openForNomination: 0 };
  await page.route('**/api/v1/school/placements/progress?*', route => route.fulfill({ json: {
    content: [{ demandId: 'draft-only', title: 'Nhu cầu chưa có phiếu', schoolOrgId: school, schoolName: 'Trường A', enterpriseOrgId: enterprise, enterpriseName: 'Công ty A', termId: term, termCode: 'HK1', cooperationId: null, cooperationState: null, status: 'NO_COOP', counters },
      { demandId: 'rejected-only', title: 'Nhu cầu đã từ chối', schoolOrgId: school, schoolName: 'Trường A', enterpriseOrgId: enterprise, enterpriseName: 'Công ty A', termId: term, termCode: 'HK1', cooperationId: 'rejected-coop', cooperationState: 'REJECTED', status: 'REJECTED', counters }],
    page: 0, size: 10, totalElements: 2, totalPages: 1, totals: counters, schools: [], terms: [],
  } }));
  await openWorkspacePage(page, "Tiếp nhận thực tập");
  await openWorkspacePage(page, "Tiếp nhận thực tập");
  await page.getByRole('row').filter({ hasText: 'Nhu cầu chưa có phiếu' }).getByRole('button', { name: 'Xem tiếp nhận' }).click();
  await expect(page.getByRole('heading', { name: 'Nhu cầu chưa có phiếu', exact: true })).toBeVisible();
  await expect(page.getByText('Nhu cầu chưa có hợp tác được duyệt.', { exact: false })).toBeVisible();
  await page.getByRole('row').filter({ hasText: 'Nhu cầu đã từ chối' }).getByRole('button', { name: 'Xem tiếp nhận' }).click();
  await expect(page.getByText('Yêu cầu hợp tác đã bị từ chối.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Phê duyệt tiếp nhận', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tạo hồ sơ chờ phê duyệt', exact: true })).toHaveCount(0);
});

test('enterprise statistics consumes protected release and rejects raw-count payloads without querying school results', async ({ page }) => {
  await session(page);
  const matchingRequests: string[] = [];let unsafe = false;
  page.on('request', request => { if (/\/api\/v1\/matching\//.test(request.url())) matchingRequests.push(request.url()); });
  await page.route('**/api/v1/matching/evaluate', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ audience: 'ENTERPRISE', release: {
    releaseId: '00000000-0000-4000-8000-000000000077', matchRunId: '00000000-0000-4000-8000-000000000078', eligibleBand: '5-9', ...(unsafe ? { rawCount: 6 } : {}),
  } }) }));
  await page.goto('/enterprise/statistics');
  await expect(page.getByLabel('Nhu cầu xem thống kê')).toHaveValue(demand.demandId);
  await expect(page.getByRole('heading', { name: 'Nhu cầu đang áp dụng', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Xem nhu cầu', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem thống kê đối chiếu', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '5–9 ứng viên' })).toBeVisible();
  expect(matchingRequests.every(url => url.endsWith('/matching/evaluate'))).toBeTruthy();
  unsafe = true;
  await page.getByRole('button', { name: 'Xem thống kê đối chiếu', exact: true }).click();
  await expect(page.getByText('Chưa nhận được bản thống kê được bảo vệ hợp lệ.', { exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '5–9 ứng viên' })).toHaveCount(0);
  await page.screenshot({ path: '../target/t5-enterprise-statistics.png', fullPage: true });
});

test('week 5 protected statistics forgets the previous release when the demand version changes', async ({ page }) => {
  // UI regression fixture only. Real privacy/Matching/MySQL remain covered by EnterpriseProposalIT.
  await session(page);
  let current = demand;
  const bodies: { expectedDemandVersion: number; expectedCriteriaVersion: number }[] = [];
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([current]) }));
  await page.route('**/api/v1/matching/evaluate', route => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: { audience: 'ENTERPRISE', release: {
      releaseId: '00000000-0000-4000-8000-000000000077', matchRunId: '00000000-0000-4000-8000-000000000078', eligibleBand: '5-9',
    } } });
  });
  await page.goto('/enterprise/statistics');
  await page.getByRole('button', { name: 'Xem thống kê đối chiếu', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '5–9 ứng viên' })).toBeVisible();
  current = { ...demand, version: 3, criteriaVersion: 2, data: { ...demand.data, title: 'Updated criteria' } };
  const refreshed = page.waitForResponse(r => r.url().includes('/enterprise/demands?'));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('cooperation-data-updated')));await refreshed;
  await expect(page.getByRole('status').filter({ hasText: '5–9 ứng viên' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem thống kê đối chiếu', exact: true }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies.map(body => [body.expectedDemandVersion, body.expectedCriteriaVersion])).toEqual([[2, 1], [3, 2]]);
});

test('school overview reads every page and deduplicates active students, partners and terms', async ({ page }) => {
  await session(page, true);
  let refreshed = false;
  await page.route('**/api/v1/school/placements?*', route => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('state')).toBe('ACTIVE');expect(route.request().headers()['x-organization-id']).toBe(school);
    const pageNumber = Number(query.get('page'));
    const ids = pageNumber === 0 ? ['student-a', 'student-b'] : refreshed ? ['student-a', 'student-c'] : ['student-a'];
    return route.fulfill({ json: rows(ids.map(studentUserId => ({ studentUserId, schoolOrgId: school, state: 'ACTIVE' })), pageNumber, 2) });
  });
  await page.route('**/api/v1/school/cooperations?*', route => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get('page'));
    return route.fulfill({ json: rows([{ ...cooperation, enterpriseOrgId: pageNumber ? other : enterprise }, ...(pageNumber ? [] : [cooperation])], pageNumber, 2) });
  });
  await page.route('**/api/v1/terms?*', route => {
    const query = new URL(route.request().url()).searchParams;expect(query.get('schoolOrgId')).toBe(school);
    const pageNumber = Number(query.get('page'));
    return route.fulfill({ json: rows([{ termId: pageNumber ? 'term-next' : term, schoolOrgId: school, termCode: pageNumber ? 'HK2' : 'HK1', startDate: '2027-01-01', endDate: '2027-06-30' }], pageNumber, 2) });
  });
  await page.route('**/api/v1/school/verifications?*', route => route.fulfill({ json: rows([
    { verificationId: 'verification-1', state: 'SUBMITTED', data: { schoolOrgId: school, registeredName: 'API Partner 1' } },
    { verificationId: 'verification-2', state: 'SUBMITTED', data: { schoolOrgId: school, registeredName: 'API Partner 2' } },
  ]) }));
  await page.reload();
  const cards = page.locator('.school-overview-stat');
  await expect(cards.locator('.portal-stat-title > span:first-child')).toHaveText(['Sinh viên thực tập', 'Doanh nghiệp đối tác', 'Đợt thực tập', 'Hồ sơ chờ duyệt']);
  await expect(cards.locator('.school-stat-metric strong')).toHaveText(['2', '2', '2', '2']);
  await expect(cards.locator('.school-stat-order')).toHaveText(['01', '02', '03', '04']);
  await expect(cards.locator('.school-stat-badge')).toHaveText(['SV', 'DN', 'ĐT', 'HS']);
  await page.getByRole('button', { name: 'Đợt thực tập: 2', exact: true }).click();
  const terms = page.getByRole('region', { name: 'Danh sách đợt thực tập', exact: true });
  await expect(terms.getByRole('rowheader')).toHaveText(['HK1', 'HK2']);
  await page.getByRole('button', { name: 'Đóng danh sách đợt', exact: true }).click();await expect(terms).toHaveCount(0);
  refreshed = true;await page.reload();
  await expect(cards.locator('.school-stat-metric strong')).toHaveText(['3', '2', '2', '2']);
});

test('school overview uses unavailable marks for denied metrics without blocking the other cards', async ({ page }) => {
  await session(page, true);
  await page.route('**/api/v1/school/placements?*', route => route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } }));
  await page.route('**/api/v1/terms?*', route => route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } }));
  await page.reload();
  await expect(page.locator('.school-overview-stat .school-stat-metric strong')).toHaveText(['—', '1', '—', '0']);
  await expect(page.getByRole('button', { name: 'Đợt thực tập: Chưa có số liệu', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Doanh nghiệp đối tác: 1', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Duyệt hợp tác', level: 2, exact: true })).toBeVisible();
});

test('notification filters and keyboard tabs use current records without marking them read', async ({ page }) => {
  await session(page);
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && /\/api\/v1\/.*notifications/.test(request.url())) writes.push(request.url());
  });
  await openWorkspacePage(page, 'Thông báo');
  await expect(page.getByRole('heading', { name: 'Trung tâm thông báo', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Tất cả', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Chưa đọc', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Tìm thông báo', { exact: true }).fill('hồ sơ');
  await page.getByLabel('Loại thông báo', { exact: true }).selectOption('proposal');
  await expect(page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true })).toBeEnabled();
  await expect(page.getByText('Không có thông báo phù hợp', { exact: true })).toBeVisible();
  expect(writes).toEqual([]);
  await page.screenshot({ path: '../target/t5-enterprise-notifications.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: '../target/t5-enterprise-notifications-mobile.png', fullPage: true });
});

test('batch UI reads the API and displays empty when no shared batch is visible', async ({ page }) => {
  await session(page);
  const requests: string[] = [];
  page.on('request', request => {if (request.url().includes('/proposal-batches')) {requests.push(request.url());expect(request.headers()['x-organization-id']).toBe(enterprise);}});
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await expect(page.getByText('Chưa có hồ sơ được chia sẻ hợp lệ.', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Lô đề xuất', exact: true }).click();
  await expect(page.getByText('Chưa có dữ liệu lô đề xuất', { exact: true })).toBeVisible();
  // Focus revalidation may read again; every request must retain the selected cooperation.
  expect([...new Set(requests.map(url => new URL(url).pathname))]).toEqual([`/api/v1/enterprise/cooperations/${cooperationId}/proposal-batches`]);
  await expect(page.getByText(/DEMO-PROP|Hôm qua|07\/11\/2026/)).toHaveCount(0);
  await page.screenshot({ path: '../target/t5-enterprise-batches.png', fullPage: true });
  await page.getByRole('button', { name: 'Xem ứng viên được chia sẻ', exact: true }).click();
  await expect(page.getByText('Chưa có hồ sơ được chia sẻ hợp lệ.', { exact: true })).toBeVisible();
});

test('enterprise batch uses live-shaped API data and opens the same cooperation candidates', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T00:00:00Z'));
  await session(page);let candidateReads = 0;
  const batchId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  await page.route(`**/api/v1/enterprise/cooperations/${cooperationId}/proposal-batches?*`, route => {
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('page')).toBe('0');expect(query.get('size')).toBe('10');expect(route.request().headers()['x-organization-id']).toBe(enterprise);
    return route.fulfill({ json: rows([{ batchId, cooperationId, visibleProposalCount: 1 }]) });
  });
  const candidate = { proposalItemId: 'candidate-batch', cooperationId, state: 'SHARED', version: 4, shareId: 'share-batch', reservationUntil: '2027-01-01T00:00:00Z' };
  await page.route(`**/api/v1/enterprise/cooperations/${cooperationId}/proposals?*`, route => {
    candidateReads++;expect(route.request().headers()['x-organization-id']).toBe(enterprise);return route.fulfill({ json: rows([candidate]) });
  });
  await page.route('**/api/v1/enterprise/proposals/candidate-batch/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: candidate.reservationUntil, allowedFields: ['majorCode'], data: { majorCode: 'IT' },
  } }));
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.locator('.proposal-profile')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Thu gọn hồ sơ', exact: true }).click();
  await page.getByRole('tab', { name: 'Lô đề xuất', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Lô đề xuất', exact: true })).toHaveCSS('border-radius', '0px');
  await page.getByRole('tab', { name: 'Lô đề xuất', exact: true }).hover();
  await expect(page.getByRole('tab', { name: 'Lô đề xuất', exact: true })).toHaveCSS('background-color', 'rgb(244, 251, 248)');
  const batch = page.getByRole('region', { name: 'Lô đề xuất được chia sẻ', exact: true });
  await expect(batch.getByText(batchId, { exact: true })).toBeVisible();
  await expect(batch.getByRole('cell', { name: '1 ứng viên sẵn sàng xem hồ sơ', exact: true })).toBeVisible();
  await expect(batch.getByText(/chưa sẵn sàng|chưa.*kết nối|Cập nhật/)).toHaveCount(0);
  await page.screenshot({ path: '../target/t5-enterprise-batches-populated.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  const reads = candidateReads;
  await batch.getByRole('row').filter({ hasText: batchId }).locator('.candidate-batch-count').click();
  await expect(page.getByRole('tab', { name: 'Ứng viên được chia sẻ', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.locator('.proposal-profile')).toBeVisible();await expect.poll(() => candidateReads).toBeGreaterThan(reads);
});

test('enterprise batch refresh removes revoked data and organization switching clears the old batch', async ({ page }) => {
  await session(page);let visible = true, reads = 0;
  const batchId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await page.route(`**/api/v1/enterprise/cooperations/${cooperationId}/proposal-batches?*`, route => {
    reads++;return route.fulfill({ json: rows(visible ? [{ batchId, cooperationId, visibleProposalCount: 1 }] : []) });
  });
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await page.getByRole('tab', { name: 'Lô đề xuất', exact: true }).click();await expect(page.getByText(batchId, { exact: true })).toBeVisible();
  const before = reads;visible = false;await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('Chưa có dữ liệu lô đề xuất', { exact: true })).toBeVisible();expect(reads).toBeGreaterThan(before);
  await expect(page.getByText(batchId, { exact: true })).toHaveCount(0);await expect(page.getByRole('button', { name: 'Xem ứng viên trong lô', exact: true })).toHaveCount(0);
  visible = true;await page.getByRole('button', { name: 'Tải lại lô đề xuất', exact: true }).click();await expect(page.getByText(batchId, { exact: true })).toBeVisible();
  await page.getByLabel('Doanh nghiệp đang làm việc', { exact: true }).selectOption(other);
  await expect(page.getByRole('heading', { name: 'Chưa có hợp tác được duyệt', exact: true })).toBeVisible();
  await expect(page.getByText(batchId, { exact: true })).toHaveCount(0);
});

for (const failure of ['denied', 'foreign-cooperation']) test(`enterprise batches handle ${failure} without exposing rows and can retry`, async ({ page }) => {
  await session(page);let retry = false;
  const batchId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  await page.route(`**/api/v1/enterprise/cooperations/${cooperationId}/proposal-batches?*`, route => !retry && failure === 'denied'
    ? route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } })
    : route.fulfill({ json: rows([{ batchId, cooperationId: !retry && failure === 'foreign-cooperation' ? other : cooperationId, visibleProposalCount: 1 }]) }));
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await page.getByRole('tab', { name: 'Lô đề xuất', exact: true }).click();
  await expect(page.getByText(failure === 'denied' ? /Bạn không còn quyền truy cập/ : /Chưa nhận được danh sách lô hợp lệ/)).toBeVisible();
  await expect(page.getByText(batchId, { exact: true })).toHaveCount(0);await expect(page.getByText('Chưa có dữ liệu lô đề xuất', { exact: true })).toHaveCount(0);
  retry = true;await page.getByRole('button', { name: 'Tải lại lô đề xuất', exact: true }).click();
  await expect(page.getByText(batchId, { exact: true })).toBeVisible();
});

test('switching to batch UI cannot discard an uncertain enterprise decision', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-10T10:00:00Z') });
  await session(page);
  const candidate = { proposalItemId: 'candidate-test', cooperationId, screening:{status:'NOT_REQUIRED',required:false,satisfied:true,requiredRounds:0,passedRounds:0,rounds:[]}, state: 'SHARED', version: 4, shareId: 'share-test', reservationUntil: '2026-11-11T00:00:00Z' };
  await page.route('**/api/v1/enterprise/cooperations/' + cooperationId + '/proposals?*', route => route.fulfill({ json: rows([candidate]) }));
  await page.route('**/api/v1/enterprise/proposals/candidate-test/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: candidate.reservationUntil, allowedFields: ['majorCode'], data: { majorCode: 'IT' },
  } }));
  await page.route('**/api/v1/enterprise/proposals/candidate-test/decision', route => route.fulfill({ status: 503, json: { errorCode: 'TEMPORARILY_UNAVAILABLE' } }));
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await page.locator('.proposal-workspace').getByRole('button', { name: 'Tiếp nhận thực tập', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thử lại quyết định đã gửi', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Thu gọn hồ sơ', exact: true })).toBeDisabled();
  await expect(page.getByRole('tab', { name: 'Ứng viên được chia sẻ', exact: true, includeHidden: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Thử lại quyết định đã gửi', exact: true })).toBeVisible();
});

test('cooperation composer preserves selection on rejection and sends only the supported DTO', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([{ ...demand, state: 'DRAFT', cooperationId: null }]) }));
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([{ schoolOrgId: school, name: 'Trường từ API' }]) }));
  let attempts = 0;
  await page.route('**/api/v1/enterprise/cooperations', async route => {
    expect(route.request().postDataJSON()).toEqual({ demandId: demand.demandId, expectedDemandVersion: demand.version });
    expect(route.request().headers()['x-organization-id']).toBe(enterprise);
    expect(route.request().headers()['idempotency-key']).toBeTruthy();
    attempts++;
    await route.fulfill({ status: attempts === 1 ? 400 : 201, json: attempts === 1 ? { errorCode: 'INVALID_REQUEST' } : cooperation });
  });
  await page.reload();
  await expect(page.locator('.portal-stat').filter({ hasText: 'Bản nháp nhu cầu' }).locator('strong')).toHaveText('1');
  await openEnterpriseCooperations(page);
  await page.getByRole('button', { name: 'Soạn từ nhu cầu', exact: true }).click();
  await expect(page.getByLabel('Nhu cầu gửi hợp tác')).toHaveValue(demand.demandId);
  await expect(page.getByLabel('Trường tiếp nhận', { exact: true })).toHaveValue('Trường từ API');
  await expect(page.getByLabel('Nội dung hợp tác', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Đầu mối phụ trách', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
  await expect.poll(() => attempts).toBe(1);
  await expect(page.getByLabel('Nhu cầu gửi hợp tác')).toHaveValue(demand.demandId);
  await page.screenshot({ path: '../target/t5-enterprise-cooperation-compose.png', fullPage: true });
  await page.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByLabel('Nhu cầu gửi hợp tác')).toHaveCount(0);
  await expect(page.getByText(/READY thủ công|SNAPSHOT|T4 Skill Taxonomy/)).toHaveCount(0);
});

test('batch layout is accessible without inventing an approved cooperation', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/cooperations?*', route => route.fulfill({ json: rows([]) }));
  await page.reload();
  await expect(page.locator('.portal-stat').filter({ hasText: 'Hợp tác đã duyệt' }).locator('strong')).toHaveText('0');
  const reads: string[] = [];
  page.on('request', request => { if (/\/cooperations\/[^/?]+\/(proposals|proposal-batches)/.test(request.url())) reads.push(request.url()); });
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await expect(page.getByRole('heading', { name: 'Chưa có hợp tác được duyệt', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Lô đề xuất', exact: true }).click();
  await expect(page.getByText('Chưa có dữ liệu lô đề xuất', { exact: true })).toBeVisible();
  expect(reads).toEqual([]);
});

test('enterprise handoff detail uses the actual placement link and keeps placement actions read-only', async ({ page }) => {
  await session(page);
  const placementId = '88888888-8888-4888-8888-888888888888';
  const casePath = '/workspace/cases/99999999-9999-4999-8999-999999999999';
  const progress = progressRows(false);
  progress.content[0].termCode = 'utb-synth-20261128-v1-2026-2027';
  await page.route('**/api/v1/enterprise/placements/progress?*', route => route.fulfill({ json: progress }));
  await page.route('**/api/v1/enterprise/placements?*', route => route.fulfill({ json: rows([{
    placementId, schoolOrgId: school, enterpriseOrgId: enterprise, cooperationId, proposalItemId: 'proposal-test', state: 'ACTIVE', version: 3,
    effectiveAt: '2026-11-01T00:00:00Z', startDate: demand.data.required.dateRange.startDate, endDate: demand.data.required.dateRange.endDate,
  }]) }));
  await page.route('**/api/v1/enterprise/placements/summary?*', route => route.fulfill({ json: {
    demandId: demand.demandId, cooperationId, target: 3, placed: 1, pending: 0, remaining: 2,
  } }));
  await page.route('**/api/v1/enterprise/proposals/proposal-test/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: '2099-01-01T00:00:00Z', allowedFields: ['displayName'],
    data: { displayName: 'Sinh viên được chia sẻ', studentCode: 'MSSV-KHONG-DUOC-CHIA-SE' },
  } }));
  await page.route('**/api/v1/enterprise/placements/' + placementId + '/internship-link', route => {
    expect(route.request().headers()['x-organization-id']).toBe(enterprise);
    return route.fulfill({ json: { state: 'AVAILABLE', route: casePath } });
  });
  await openWorkspacePage(page, "Tiếp nhận thực tập");
  await expect(page.getByRole('button', { name: 'Kiểm tra bàn giao sang không gian thực tập', exact: true })).toHaveCount(0);
  const openPlacement = page.getByRole('button', { name: 'Xem tiếp nhận', exact: true });
  const overview = page.locator('.enterprise-placement-overview');
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(openPlacement).toHaveText('');
    await expect(openPlacement.locator('svg')).toBeVisible();
    await expect(overview.locator('thead th').nth(4)).toHaveCSS('text-align', 'center');
    await expect(overview.locator('tbody tr').first().locator('td').nth(3)).toHaveCSS('text-align', 'center');
    const termLines = await overview.locator('.placement-term-name').evaluate(label => {
      const text = document.createRange();
      text.selectNodeContents(label);
      return text.getClientRects().length;
    });
    expect(termLines).toBe(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPlacement.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('heading', { name: 'Sinh viên được chia sẻ · Hồ sơ tiếp nhận #1', exact: true })).toBeVisible();
  await expect(modal.getByText('Sinh viên được chia sẻ', { exact: true })).toBeVisible();
  await expect(modal.getByText('MSSV-KHONG-DUOC-CHIA-SE')).toHaveCount(0);
  await expect(modal.getByText('Đang thực tập', { exact: true })).toBeVisible();
  await expect(page.locator('.proposal-placement > article.placement-item-card')).toHaveCount(0);
  await modal.getByRole('button', { name: 'Đóng chi tiết tiếp nhận', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Kiểm tra bàn giao sang không gian thực tập', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).click();
  // The current detail loads its scoped handoff link automatically.
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở hồ sơ thực tập', exact: true })).toHaveAttribute('href', casePath);
  await page.getByRole('button', { name: 'Chi tiết bàn giao', exact: true }).click();
  const detail = page.getByRole('region', { name: 'Chi tiết bàn giao không gian thực tập', exact: true });
  await expect(detail.getByText('Hồ sơ tiếp nhận thực tập', { exact: true })).toBeVisible();
  await expect(detail.getByText('Đã bàn giao', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Phê duyệt tiếp nhận', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Kích hoạt thực tập', exact: true })).toHaveCount(0);
  await page.screenshot({ path: '../target/t5-enterprise-handoff.png', fullPage: true });
});

for (const schoolSide of [false, true]) {
  test(`${schoolSide ? 'school' : 'enterprise'} context header displays its actual organization name and aligns controls`, async ({ page }) => {
    await page.setViewportSize({ width: 1536, height: 960 });
    await session(page, schoolSide);
    const picker = page.getByLabel(schoolSide ? 'Nhà trường đang làm việc' : 'Doanh nghiệp đang làm việc', { exact: true });
    const name = schoolSide ? 'Trường Đại học Giao thông vận tải TP.HCM' : 'Công ty FPT Software';
    if (schoolSide) {
      await expect(picker).toHaveText(name);
      await expect(picker).toHaveJSProperty('tagName', 'OUTPUT');
      await expect(page.locator('.portal-organization-field :is(select, .select-trigger)')).toHaveCount(0);
    } else await expect(picker.locator('option:checked')).toHaveText(name);
    await expect(picker).toHaveAttribute('title', name);
    await expect.poll(async()=>page.locator('.portal-context-bar select, .portal-context-bar .portal-organization-name')
      .evaluateAll(nodes => {const boxes=nodes.map(node=>node.getBoundingClientRect());return Math.max(...boxes.map(box=>box.y))-Math.min(...boxes.map(box=>box.y));})).toBeLessThan(1);
    await expect.poll(async()=>page.locator('.portal-context-bar select, .portal-context-bar .portal-organization-name')
      .evaluateAll(nodes => {const boxes=nodes.map(node=>node.getBoundingClientRect());return boxes.every(box=>Math.abs(box.height-boxes[0].height)<1);})).toBeTruthy();
    await page.screenshot({ path: `../target/t5-context-${schoolSide ? 'school' : 'enterprise'}.png`, fullPage: true, animations: 'disabled' });
    if (!schoolSide) {
      await picker.selectOption(other); await expect(picker.locator('option:checked')).toHaveText('Công ty đối tác từ API');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('#main-navigation')).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await expect(picker).toBeVisible();
    await page.screenshot({ path: `../target/t5-context-${schoolSide ? 'school' : 'enterprise'}-mobile.png`, fullPage: true, animations: 'disabled' });
  });
}

async function expectCompactPortalActions(page: Page) {
  const actions = page.locator('.portal-context-actions');
  const refresh = page.locator('.workspace-main > .workspace-topbar').getByRole('button', { name: 'Tải lại dữ liệu', exact: true });
  const topbar = page.locator('.workspace-main > .workspace-topbar');
  const bell = topbar.getByRole('button', { name: 'Mở thông báo', exact: true });
  await expect(refresh).toHaveCount(0);
  await expect(bell).toBeVisible();
  await expect(bell).toContainText('Thông báo');
  await expect(bell).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.portal-page-toolbar, .portal-breadcrumb')).toHaveCount(0);
  await expect(actions.locator('.portal-notification-shortcut')).toHaveCount(0);
  const account = (await topbar.locator('.role-menu-trigger').boundingBox())!, second = (await bell.boundingBox())!;
  expect(Math.abs(account.y + account.height / 2 - second.y - second.height / 2)).toBeLessThanOrEqual(1);
  expect(second.x + second.width).toBeLessThanOrEqual(account.x);
  expect(second.width).toBeGreaterThanOrEqual(44);
  expect(second.height).toBeGreaterThanOrEqual(44);
  expect(second.x).toBeGreaterThanOrEqual((await topbar.boundingBox())!.x);
  const spacing = await page.locator('.workspace-main > .content').evaluate(node => {
    const style = getComputedStyle(node);
    return [Number.parseFloat(style.paddingLeft), Number.parseFloat(style.paddingRight), Number.parseFloat(style.paddingTop)];
  });
  expect(spacing[0]).toBeLessThanOrEqual(20);
  expect(spacing[1]).toBe(spacing[0]);
  expect(spacing[2]).toBeLessThanOrEqual(12);
  await expect(page.locator('.portal-workspace')).toHaveCSS('row-gap', '12px');
  const context = (await page.locator('.portal-context-bar').boundingBox())!;
  if (page.viewportSize()!.width > 900) {
    const header = (await topbar.boundingBox())!;
    expect(Math.abs(context.x - header.x)).toBeLessThan(1);
    expect(Math.abs(context.width - header.width)).toBeLessThan(1);
  }
  const cards = page.locator('.portal-page-stage:not(.is-overview) :is(.kpi-card,.matching-counts > button,.proposal-capacity > div,.placement-progress-counters > li,.roster-kpi)');
  const compactCards = await cards.evaluateAll(nodes => nodes.filter(node => node.getBoundingClientRect().width > 0).map(node => {
    const rect = node.getBoundingClientRect();
    return {height:rect.height,left:rect.left,right:rect.right,overflow:node.scrollWidth > node.clientWidth + 1};
  }));
  for (const card of compactCards) {
    expect(card.height).toBeLessThanOrEqual(144);
    expect(card.left).toBeGreaterThanOrEqual(0);
    expect(card.right).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(card.overflow).toBe(false);
  }
}

for (const width of [1440, 390, 320]) test(`school function frames keep scope and content without duplicate title banners at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, true);
  const portal = page.locator('.portal-workspace.is-school');
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const screens = [
    ['Sinh viên', 'Danh sách và kích hoạt', 'Danh sách và kích hoạt'],
    ['Doanh nghiệp đối tác', 'Xác minh doanh nghiệp', 'Xác minh doanh nghiệp'],
    ['Doanh nghiệp đối tác', 'Duyệt hợp tác', 'Duyệt hợp tác'],
    ['Đợt thực tập', 'Đối chiếu hồ sơ', 'Đối chiếu hồ sơ'],
    ['Đợt thực tập', 'Đề xuất sinh viên', 'Đề xuất sinh viên'],
    ['Đợt thực tập', 'Tiếp nhận thực tập', 'Tiếp nhận thực tập'],
    ['', 'Thông báo', 'Trung tâm thông báo'],
  ];
  for (const [, menu, heading] of screens) {
    await openWorkspacePage(page, menu);
    await expect(portal.getByRole('heading', { name: heading, level: 2, exact: true })).toHaveCount(1);
    await expect(portal.locator('.portal-page-heading, .portal-welcome')).toHaveCount(0);
    await expect(portal.locator('.portal-page-title')).toHaveCSS('clip-path', 'inset(50%)');
    if (menu === 'Xác minh doanh nghiệp') {
      const pendingCard = portal.locator('.workflow-kpi-grid > .kpi-card').first();
      await pendingCard.click();
      await expect(pendingCard).toHaveAttribute('aria-pressed', 'true');
      await expect(portal.getByLabel('Lọc trạng thái xác minh', {exact:true})).toHaveValue('SUBMITTED');
      await pendingCard.click();
      await expect(portal.getByLabel('Lọc trạng thái xác minh', {exact:true})).toHaveValue('');
      if(width===1440) await portal.locator('.workflow-kpi-grid').screenshot({path:testInfo.outputPath('compact-school-verification-cards.png')});
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const scopeBox = (await portal.locator('.portal-context-bar').boundingBox())!;
    const contentBox = (await portal.locator('.portal-subpage-sheet').boundingBox())!;
    expect(contentBox.y).toBeGreaterThanOrEqual(scopeBox.y + scopeBox.height);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
});

for (const width of [1440, 390, 320]) test(`enterprise page frames keep one heading and readable scoped lists at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  const portal = page.locator('.portal-workspace.is-enterprise');
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const screens = [
    ['Tổng quan', 'Tổng quan doanh nghiệp', 'overview'],
    ['Xác minh theo trường', 'Xác minh theo trường', 'verifications'],
    ['Nhu cầu thực tập', 'Nhu cầu thực tập', 'demands'],
    ['Thống kê ứng viên', 'Thống kê ứng viên', 'statistics'],
    ['Hợp tác', 'Hợp tác', 'cooperations'],
    ['Ứng viên đề xuất', 'Ứng viên đề xuất', 'proposals'],
    ['Tiếp nhận thực tập', 'Tiếp nhận thực tập', 'placements'],
    ['Thông báo', 'Trung tâm thông báo', 'notifications'],
  ];
  for (const [menu, heading, name] of screens) {
    if (name === 'cooperations' || name === 'statistics') await page.goto('/enterprise/' + name);
    else await openWorkspacePage(page, menu);
    await expect(portal.getByRole('heading', { name: heading, exact: true })).toHaveCount(1);
    await expect(portal.locator('.portal-page-heading, .portal-welcome')).toHaveCount(0);
    await expect(portal.locator('.portal-page-title')).toHaveCSS('clip-path', 'inset(50%)');
    if (name !== 'overview') await expect(portal.locator('.portal-subpage-sheet .portal-page-header')).toHaveCount(0);
    if (name === 'demands' || name === 'cooperations') {
      const table = portal.locator(name === 'demands' ? '.portal-demands-table' : '.enterprise-cooperations-table');
      await expect(table.getByRole('rowheader').first()).toContainText(demand.data.title);
      if (name === 'cooperations') await expect(table.locator('td[data-label="Trường tiếp nhận"]')).toContainText('Trường Đại học Giao thông vận tải TP.HCM');
      if (width < 700) {
        await expect(table.locator('tbody > tr').first()).toHaveCSS('display', 'grid');
        expect(await table.evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
      }
    }
    if (name === 'proposals') await expect(portal.getByLabel('Hợp tác đang xem', { exact: true }).locator('option:checked')).toHaveText(demand.data.title);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    if (width === 1440 || (width === 390 && ['demands', 'cooperations'].includes(name)))
      await page.screenshot({ path: `../target/enterprise-refined-${name}-${width}.png`, fullPage: true, animations: 'disabled' });
  }
});

test('enterprise demand cards keep long saved content readable on phones', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  const title = 'Thực tập sinh phát triển nền tảng quản lý dữ liệu và tích hợp hệ thống cho doanh nghiệp tại nhiều chi nhánh';
  const description = 'Nội dung công việc thực tập và yêu cầu phối hợp với nhóm phát triển.\n'.repeat(140);
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([{ ...demand,
    data: { ...demand.data, title, description, required: { ...demand.data.required,
      skills: Array.from({ length: 18 }, (_, index) => ({ skillCode: 'CANONICAL_SKILL_WITH_A_LONG_NAME_' + index, minLevel: 3, minYearsPractice: 1 })) },
      preferred: Array.from({ length: 8 }, (_, index) => ({ skillCode: 'PREFERRED_SKILL_' + index, minLevel: 2, minYearsPractice: null })) },
  }]) }));
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await openWorkspacePage(page, "Nhu cầu thực tập");
  const card = page.locator('.portal-demands-table tbody > tr');
  await expect(card.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(card.getByLabel('Tóm tắt kỹ năng tuyển dụng').locator('dd')).toHaveText(['18', '8']);
  await card.getByRole('button', { name: 'Xem chi tiết ' + title, exact: true }).click();
  const detail = page.getByRole('region', { name: title, exact: true });
  await detail.getByRole('button', { name: 'Xem tất cả 18 kỹ năng', exact: true }).click();
  await expect(detail.getByText('CANONICAL_SKILL_WITH_A_LONG_NAME_17', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Xem thêm nội dung', exact: true }).click();
  await expect(detail.locator('.school-coop-description > p')).toHaveText(description);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    expect(await card.evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
    expect(await detail.evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
  }
});

test('demand redesign filters only the current page, opens saved details and preserves draft editing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  await page.route('**/api/v1/enterprise/demand-references/terms?*', route => route.fulfill({ json: rows([
    { termId: term, termCode: 'HK1 2027', startDate: '2027-01-01', endDate: '2027-06-30' },
  ]) }));
  await page.route('**/api/v1/enterprise/demand-references/academic-catalog?*', route => route.fulfill({ json: {
    schoolOrgId: school, termId: term, academicCatalogVersion: 'v1',
  } }));
  await page.route('**/api/v1/taxonomy/skills?*', route => route.fulfill({ json: {
    taxonomyVersion: 'skills-v2',
    skills: rows([
      { skillCode: 'CHEM_3', name: 'Excel' },
      { skillCode: 'CHEM_4', name: 'An toàn hóa chất' },
      { skillCode: 'REACT', name: 'React' },
      { skillCode: 'JAVASCRIPT', name: 'JavaScript' },
      { skillCode: 'JAVA', name: 'Java' },
    ]),
  } }));
  const draft = { ...demand, demandId: 'draft-redesign', state: 'DRAFT', cooperationId: null,
    data: { ...demand.data, title: 'Thực tập sinh Frontend React', location: 'Thành phố Hồ Chí Minh', benefits: 'Được hướng dẫn bởi kỹ sư trong nhóm.',
      required: { ...demand.data.required, skills: [{ skillCode: 'REACT', minLevel: 2, minYearsPractice: null }, { skillCode: 'JAVASCRIPT', minLevel: 2, minYearsPractice: null }] } } };
  const ready = { ...demand, demandId: 'ready-redesign', cooperationId: null, data: { ...demand.data, title: 'Thực tập sinh phân tích dữ liệu' } };
  const commands: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET' && /\/enterprise\/demands/.test(request.url())) commands.push(request.url()); });
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([draft, ready, demand]) }));
  await openWorkspacePage(page, "Nhu cầu thực tập");
  const table = page.locator('.portal-demands-table');
  await expect(table.getByRole('rowheader')).toHaveCount(3);
  await page.screenshot({ path: '../target/demand-list-redesign-1440.png', fullPage: true, animations: 'disabled' });
  const statusCards = page.getByRole('group', { name: 'Thống kê trạng thái nhu cầu', exact: true });
  await expect(statusCards.getByRole('button')).toHaveCount(5);
  await expect(statusCards.locator('.kpi-card-value')).toHaveText(['1', '0', '0', '1', '0']);
  await statusCards.getByRole('button', { name: /Đã duyệt/ }).click();
  await expect(table.getByRole('rowheader')).toHaveCount(1);
  await expect(table.getByRole('button', { name: /Sửa bản nháp/ })).toHaveCount(0);
  await table.getByRole('button', { name: 'Xem chi tiết ' + demand.data.title, exact: true }).click();
  const detail = page.getByRole('region', { name: demand.data.title, exact: true });
  await expect(detail.getByRole('heading', { name: demand.data.title, exact: true })).toBeFocused();
  await expect(detail.getByText('Vị trí từ API', { exact: true })).toBeVisible();
  await expect(detail.getByText('Trường Đại học Giao thông vận tải TP.HCM', { exact: true })).toBeVisible();
  await page.screenshot({ path: '../target/demand-detail-redesign-1440.png', fullPage: true, animations: 'disabled' });
  await detail.getByRole('button', { name: 'Đóng chi tiết nhu cầu', exact: true }).click();
  await expect(table.getByRole('button', { name: 'Xem chi tiết ' + demand.data.title, exact: true })).toBeFocused();
  await page.getByLabel('Tìm trong trang', { exact: true }).fill('không có trong trang');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy nhu cầu phù hợp', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '0/3' })).toBeVisible();
  await page.locator('.demand-list-panel').getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await page.getByLabel('Tìm trong trang', { exact: true }).fill('Hồ Chí Minh');
  await expect(table.getByRole('rowheader')).toHaveCount(1);
  await table.getByRole('button', { name: 'Sửa bản nháp ' + draft.data.title, exact: true }).click();
  const editor = page.getByRole('region', { name: 'Sửa bản nháp nhu cầu', exact: true });
  await expect(editor.getByLabel('Tên nhu cầu', { exact: true })).toHaveValue(draft.data.title);
  await expect(editor.getByLabel('Trường nhận nhu cầu', { exact: true })).toBeDisabled();
  await expect(editor.getByLabel('Mô tả công việc', { exact: true })).toHaveValue(draft.data.description);
  const headingBox = (await editor.getByRole('heading', { name: 'Sửa bản nháp nhu cầu', exact: true }).boundingBox())!;
  const contextBox = (await page.locator('.portal-context-bar').boundingBox())!;
  expect(headingBox.y).toBeGreaterThanOrEqual(contextBox.y + contextBox.height + 8);
  await expect(table).toHaveCount(0);
  const skillSearch = editor.getByRole('combobox', { name: 'Tìm và thêm kỹ năng bắt buộc', exact: true });
  await skillSearch.fill('Excel');
  const catalogList = page.getByRole('listbox', { name: 'Danh sách kỹ năng bắt buộc', exact: true });
  await expect(catalogList).toBeVisible();
  await expect(catalogList.getByRole('option', { name: /Excel/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor.locator('.demand-skill-name-tag', { hasText: 'React' })).toBeVisible();
  await page.screenshot({ path: '../target/demand-editor-redesign-1440.png', fullPage: true, animations: 'disabled' });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await expect(editor.getByLabel('Tên nhu cầu', { exact: true })).toHaveCSS('font-size', '16px');
    if (width === 390) await page.screenshot({ path: '../target/demand-editor-redesign-390.png', fullPage: true, animations: 'disabled' });
  }
  await editor.getByRole('button', { name: 'Đóng bản nhập', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(table.getByRole('button', { name: 'Sửa bản nháp ' + draft.data.title, exact: true })).toBeFocused();
  expect(commands).toEqual([]);
});

test('enterprise candidate redesign uses authorized names, folds long lists and fits phone screens', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-10T10:00:00Z') });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  const shared = { proposalItemId: 'candidate-design', cooperationId, screening:{status:'NOT_REQUIRED',required:false,satisfied:true,requiredRounds:0,passedRounds:0,rounds:[]}, state: 'SHARED', version: 4, shareId: 'share-design', reservationUntil: '2026-11-11T00:00:00Z' };
  const accepted = { ...shared, proposalItemId: 'candidate-private', state: 'ENTERPRISE_ACCEPTED' };
  await page.route(`**/api/v1/enterprise/cooperations/${cooperationId}/proposals?*`, route => route.fulfill({ json: rows([shared, accepted]) }));
  await page.route('**/api/v1/enterprise/proposals/candidate-design/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: shared.reservationUntil, allowedFields: ['displayName', 'studentCode', 'majorCode', 'skills', 'projects', 'cv'],
    data: { displayName: 'Nguyễn Minh An', studentCode: 'SV2026001', majorCode: 'SE', email: 'PRIVATE-EMAIL@example.test',
      skills: Array.from({ length: 10 }, (_, index) => ({ kind: 'CANONICAL', skill: { skillCode: index === 0 ? 'JAVA' : 'CANONICAL_SKILL_WITH_A_LONG_NAME_' + index, level: 3, yearsPractice: 1 } })),
      projects: Array.from({ length: 5 }, (_, index) => ({ projectId: 'project-' + index, title: 'Dự án kiểm thử ' + (index + 1), description: 'Phát triển ứng dụng và phối hợp với nhóm dự án.', role: 'Thành viên phát triển', skillCodes: ['JAVA', 'SQL'] })),
      cv: { fileId: '00000000-0000-4000-8000-000000000081', contentType: 'application/pdf', sizeBytes: 128000, scanStatus: 'CLEAN' },
    },
  } }));
  await page.route('**/api/v1/enterprise/proposals/candidate-private/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: shared.reservationUntil, allowedFields: ['majorCode'],
    data: { majorCode: 'IT', displayName: 'PRIVATE-NAME', email: 'PRIVATE-SECOND@example.test' },
  } }));
  const batchId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  await page.route(`**/api/v1/enterprise/cooperations/${cooperationId}/proposal-batches?*`, route => route.fulfill({ json: rows([{ batchId, cooperationId, visibleProposalCount: 2 }]) }));
  await openWorkspacePage(page, "Ứng viên đề xuất");
  await expect(page.getByRole('heading', { name: 'Nguyễn Minh An', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ứng viên 2', exact: true })).toBeVisible();
  await expect(page.getByText(/PRIVATE-/)).toHaveCount(0);
  const profile = page.locator('.enterprise-candidate-card').first();
  await page.screenshot({ path: '../target/enterprise-candidates-compact-1440.png', fullPage: true, animations: 'disabled' });
  await profile.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(profile.locator('.proposal-skills > li')).toHaveCount(6);
  await expect(profile.getByText('Dự án kiểm thử 5', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: '../target/enterprise-candidates-redesign-1440.png', fullPage: true, animations: 'disabled' });
  await profile.getByRole('button', { name: 'Xem tất cả 10 kỹ năng', exact: true }).click();
  await profile.getByRole('button', { name: 'Xem tất cả 5 dự án', exact: true }).click();
  await expect(profile.locator('.proposal-skills > li')).toHaveCount(10);
  await expect(profile.getByText('Dự án kiểm thử 5', { exact: true })).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    expect(await profile.evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
    await expect(profile.getByRole('button', { name: 'Tiếp nhận thực tập', exact: true })).toBeEnabled();
    if (width === 390) await page.screenshot({ path: '../target/enterprise-candidates-redesign-390.png', fullPage: true, animations: 'disabled' });
  }
  await page.getByRole('dialog').getByRole('button', { name: 'Thu gọn hồ sơ', exact: true }).click();
  await page.getByRole('tab', { name: 'Lô đề xuất', exact: true }).click();
  const batches = page.getByRole('region', { name: 'Lô đề xuất được chia sẻ', exact: true });
  await expect(batches.getByText(batchId, { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect(await batches.locator('.candidate-batches-table').evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
  await page.screenshot({ path: '../target/enterprise-batches-redesign-320.png', fullPage: true, animations: 'disabled' });
  await batches.getByRole('button', { name: 'Xem ứng viên trong lô', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nguyễn Minh An', exact: true })).toHaveCount(0);
  await page.getByRole('button',{name:'Xem hồ sơ',exact:true}).first().click();
  await expect(page.getByRole('dialog',{name:'Hồ sơ ứng viên Nguyễn Minh An',exact:true}).getByRole('heading', { name: 'Nguyễn Minh An', exact: true })).toBeVisible();
});

async function openEnterpriseCooperations(page: Page) {
  await page.goto('/enterprise/cooperations');
  await expect(page.locator('.enterprise-cooperation-workspace')).toBeVisible();
}

test('enterprise cooperation shows the readable term in the list and detail', async ({ page }) => {
  await session(page);
  await page.route('**/api/v1/enterprise/demand-references/terms?*', route => route.fulfill({ json: rows([{
    termId: term, termCode: 'utb-synth-20261128-v1-2026-2027', startDate: '2026-08-20', endDate: '2027-04-07',
  }]) }));
  await openEnterpriseCooperations(page);
  const table = page.getByRole('table', { name: 'Đề nghị hợp tác của doanh nghiệp' });
  await expect(table.locator('.enterprise-coop-term').first()).toHaveText('Kỳ thực tập 2026–2027');
  await expect(table).not.toContainText('utb-synth-');
  await table.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  const context = page.getByRole('dialog').locator('.enterprise-coop-detail-context');
  await expect(context.getByText('Kỳ thực tập 2026–2027', { exact: true })).toBeVisible();
});

test('enterprise cooperation searches real demand and school names and labels page-only counts', async ({ page }) => {
  await session(page);
  const nextSchool = '66666666-6666-4666-8666-666666666666';
  const nextDemand = { ...demand, demandId: 'design-demand', data: { ...demand.data, schoolOrgId: nextSchool, title: 'Thiết kế sản phẩm số' } };
  const nextCooperation = { ...cooperation, cooperationId: 'design-cooperation', demandId: nextDemand.demandId, schoolOrgId: nextSchool, state: 'NEEDS_CHANGES' };
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([demand, nextDemand]) }));
  await page.route('**/api/v1/enterprise/demand-references/schools?*', route => route.fulfill({ json: rows([
    { schoolOrgId: school, name: 'Trường Công nghệ' }, { schoolOrgId: nextSchool, name: 'Trường Mỹ thuật' },
  ]) }));
  await page.route('**/api/v1/enterprise/cooperations?*', route => route.fulfill({ json: rows([cooperation, nextCooperation], 0, 2) }));
  await page.reload();
  await openEnterpriseCooperations(page);
  const table = page.locator('.enterprise-cooperations-table');
  await expect(table.getByRole('rowheader')).toHaveCount(2);
  await expect(page.locator('.enterprise-cooperation-workspace .kpi-card-hint').first()).toHaveText('Trong trang hiện tại');
  const search = page.getByLabel('Tìm kiếm đề nghị hợp tác', { exact: true });
  await search.fill('Thiết kế sản phẩm');
  await expect(table.getByRole('rowheader')).toHaveCount(1);
  await expect(table.getByRole('rowheader')).toContainText(nextDemand.data.title);
  await search.fill('Trường Công nghệ');
  await expect(table.getByRole('rowheader')).toHaveCount(1);
  await expect(table.getByRole('rowheader')).toContainText(demand.data.title);
  await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await page.getByTitle('Lọc: Cần bổ sung', { exact: true }).click();
  await expect(table.getByRole('rowheader')).toHaveCount(1);
  await expect(table.getByRole('rowheader')).toContainText(nextDemand.data.title);
  await search.fill('không tồn tại');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy đề nghị hợp tác phù hợp bộ lọc hiện tại.', exact: true })).toBeVisible();
});

for (const state of ['DRAFT', 'SUBMITTED', 'NEEDS_CHANGES', 'APPROVED', 'REJECTED']) test(`enterprise cooperation ${state} keeps feedback and workflow actions consistent`, async ({ page }) => {
  await session(page, false, false, false);
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [] }));
  const record = { ...cooperation, state };
  const feedback = ['NEEDS_CHANGES', 'REJECTED', 'APPROVED'].includes(state)
    ? { reasonCode: state === 'NEEDS_CHANGES' ? 'ADDITIONAL_INFO_REQUIRED' : state === 'REJECTED' ? 'REVIEW_REJECTED' : null,
      missingFields: state === 'NEEDS_CHANGES' ? ['description', 'required'] : [], decisionRef: 'QĐ-ĐỐI-TÁC-2027' } : null;
  await page.route('**/api/v1/enterprise/cooperations?*', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/enterprise/cooperations/' + cooperationId, route => route.fulfill({ json: { demand, cooperation: record, feedback } }));
  let command: { path: string; body: unknown; method: string } | undefined;
  await page.route('**/api/v1/enterprise/cooperations/' + cooperationId + '/*', route => {
    command = { path: new URL(route.request().url()).pathname, body: route.request().postDataJSON(), method: route.request().method() };
    return route.fulfill({ status: 400, json: { errorCode: 'INVALID_REQUEST' } });
  });
  await openEnterpriseCooperations(page);
  const open = page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true });
  await open.click();
  const detail = page.locator('.enterprise-cooperation-detail');
  await expect(detail.getByRole('heading', { name: demand.data.title, exact: true })).toBeFocused();
  await expect(detail.getByRole('heading', { name: 'Nội dung nhu cầu', exact: true })).toBeVisible();
  if (feedback) {
    const response = detail.getByRole('region', { name: 'Phản hồi nhà trường', exact: true });
    await expect(response.getByText(feedback.decisionRef, { exact: true })).toBeVisible();
    if (state === 'NEEDS_CHANGES') {
      await expect(response.getByText('Mô tả', { exact: true })).toBeVisible();
      await expect(response.getByText('Tiêu chí bắt buộc', { exact: true })).toBeVisible();
      await expect(response).not.toContainText('ADDITIONAL_INFO_REQUIRED');
    }
  }
  if (['DRAFT', 'NEEDS_CHANGES'].includes(state)) {
    await detail.getByRole('button', { name: 'Gửi lại đề nghị hợp tác', exact: true }).click();
    await expect.poll(() => command).toEqual({ path: '/api/v1/enterprise/cooperations/' + cooperationId + '/submit', method: 'PATCH',
      body: { expectedVersion: cooperation.version, expectedDemandVersion: demand.version } });
  } else if (state === 'REJECTED') {
    await detail.getByRole('button', { name: 'Mở lại bản nháp để bổ sung', exact: true }).click();
    await expect.poll(() => command).toEqual({ path: '/api/v1/enterprise/cooperations/' + cooperationId + '/reopen', method: 'PATCH',
      body: { expectedVersion: cooperation.version, reasonCode: 'ENTERPRISE_REOPENED' } });
  } else {
    await expect(detail.getByRole('button', { name: 'Gửi lại đề nghị hợp tác', exact: true })).toHaveCount(0);
    await expect(detail.getByRole('button', { name: 'Mở lại bản nháp để bổ sung', exact: true })).toHaveCount(0);
  }
  await detail.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
  await expect(detail).toHaveCount(0);
  await expect(open).toBeFocused();
});

for (const width of [1440, 390, 320]) test(`enterprise cooperation handles long content and many criteria at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  const longDemand = { ...demand, data: { ...demand.data,
    title: 'Phát triển nền tảng quản lý và kết nối dữ liệu doanh nghiệp',
    description: Array.from({ length: 20 }, (_, index) => `Yêu cầu ${index + 1}: Phân tích và triển khai giải pháp tích hợp dữ liệu.`).join('\n'),
    location: 'Khu công nghệ cao, Thành phố Hồ Chí Minh', benefits: 'Hỗ trợ hướng dẫn và đào tạo chuyên môn.',
    required: { ...demand.data.required, majorCodes: ['CNTT', 'KTPM'], skills: Array.from({ length: 18 }, (_, index) => ({ skillCode: 'REQUIRED-' + index, minLevel: 2, minYearsPractice: null })) },
    preferred: Array.from({ length: 9 }, (_, index) => ({ skillCode: 'PREFERRED-' + index, minLevel: null, minYearsPractice: 1 })),
  } };
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([longDemand]) }));
  await page.route('**/api/v1/enterprise/cooperations/' + cooperationId, route => route.fulfill({ json: { demand: longDemand, cooperation,
    feedback: { reasonCode: null, missingFields: [], decisionRef: 'QĐ-PHÊ-DUYỆT-2027' } } }));
  await page.reload();
  await openEnterpriseCooperations(page);
  await expect(page.getByRole('rowheader', { name: new RegExp(longDemand.data.title) })).toBeVisible();
  if (width < 700) {
    const card = (await page.locator('.enterprise-cooperations-table tbody tr').boundingBox())!;
    const title = (await page.locator('.enterprise-coop-name b').boundingBox())!;
    expect(title.width).toBeGreaterThan(card.width - 100);
  }
  if (width === 1440) await page.screenshot({ path: '../target/enterprise-cooperations-list-1440.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  const detail = page.locator('.enterprise-cooperation-detail');
  const required = detail.getByRole('list', { name: 'Tiêu chí bắt buộc', exact: true });
  await expect(required.getByRole('listitem')).toHaveCount(6);
  await detail.getByRole('button', { name: 'Xem tất cả 18 kỹ năng', exact: true }).click();
  await expect(required.getByRole('listitem')).toHaveCount(18);
  await detail.getByRole('button', { name: 'Xem thêm nội dung', exact: true }).click();
  await expect(detail.getByRole('button', { name: 'Thu gọn nội dung', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(detail.getByText(longDemand.data.benefits, { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect(await detail.evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
  await detail.getByRole('button', { name: 'Thu gọn nội dung', exact: true }).click();
  await detail.getByRole('button', { name: 'Thu gọn kỹ năng', exact: true }).click();
  await detail.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `../target/enterprise-cooperations-detail-${width}.png`, fullPage: true, animations: 'disabled' });
});

test('enterprise cooperation ignores stale detail responses after changing selection', async ({ page }) => {
  await session(page);
  const second = { ...cooperation, cooperationId: 'second-cooperation', demandId: 'second-demand' };
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let started = false;
  await page.route('**/api/v1/enterprise/cooperations?*', route => route.fulfill({ json: rows([cooperation, second]) }));
  await page.route('**/api/v1/enterprise/cooperations/' + cooperationId, async route => {
    started = true; await gate;
    await route.fulfill({ json: { demand, cooperation, feedback: null } });
  });
  await page.route('**/api/v1/enterprise/cooperations/second-cooperation', route => route.fulfill({ json: {
    demand: { ...demand, demandId: second.demandId, data: { ...demand.data, title: 'Đề nghị được chọn sau' } }, cooperation: second, feedback: null,
  } }));
  await openEnterpriseCooperations(page);
  await page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  await expect.poll(() => started).toBe(true);
  await page.getByRole('button', { name: 'Xem nội dung đề nghị 2', exact: true }).click();
  await expect(page.locator('.enterprise-cooperation-detail h3')).toHaveText('Đề nghị được chọn sau');
  release();
  await expect(page.locator('.enterprise-cooperation-detail h3')).toHaveText('Đề nghị được chọn sau');
  await expect(page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true })).toHaveAttribute('aria-expanded', 'false');
});

test('enterprise cooperation composer retries an unknown result with the same DTO and key', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  await page.route('**/api/v1/enterprise/demands?*', route => route.fulfill({ json: rows([{ ...demand, state: 'DRAFT', cooperationId: null }]) }));
  const attempts: { body: unknown; key: string }[] = [];
  await page.route('**/api/v1/enterprise/demands/submit-with-cooperation', route => {
    attempts.push({ body: route.request().postDataJSON(), key: route.request().headers()['idempotency-key'] });
    expect(route.request().headers()['x-organization-id']).toBe(enterprise);
    return route.fulfill({ status: attempts.length === 1 ? 503 : 201, json: attempts.length === 1 ? { errorCode: 'DEPENDENCY_UNAVAILABLE' } : cooperation });
  });
  await page.reload();
  await openEnterpriseCooperations(page);
  await page.getByRole('button', { name: 'Soạn từ nhu cầu', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Nhu cầu đã chọn', exact: true })).toContainText(demand.data.title);
  await page.getByRole('button', { name: 'Kiểm tra và gửi', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thử lại yêu cầu đã gửi', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Đóng soạn hợp tác', exact: true })).toBeDisabled();
  await expect(page.getByRole('combobox', { name: 'Nhu cầu gửi hợp tác', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Thử lại yêu cầu đã gửi', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Soạn yêu cầu hợp tác', exact: true })).toHaveCount(0);
  expect(attempts).toHaveLength(2);
  expect(attempts[0].key).toBeTruthy();
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[0].body).toEqual({ demandId: demand.demandId, expectedDemandVersion: demand.version });
});

for (const width of [1440, 390, 320]) test(`enterprise final review keeps verification details and long dashboard tasks usable at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page);
  const verification = { verificationId: 'verification-review', enterpriseOrgId: enterprise, state: 'NEEDS_CHANGES', version: 3,
    data: { schoolOrgId: school, previousVerificationId: null, registrationCode: 'DN-2027-01',
      registeredName: 'Công ty Công nghệ và Giải pháp chuyển đổi số Quốc tế', address: 'Khu công nghệ cao, Thành phố Hồ Chí Minh',
      contactName: 'Nguyễn Minh Anh', contactEmail: 'contact@enterprise.example.test', contactPhone: '0901234567', evidenceFileIds: [] },
    missingFields: ['evidenceFileIds'], decisionRef: 'YÊU-CẦU-BỔ-SUNG-2027' };
  await page.route('**/api/v1/enterprise/verifications?*', route => route.fulfill({ json: rows([verification]) }));
  await page.route('**/api/v1/enterprise/verifications/' + verification.verificationId, route => route.fulfill({ json: verification }));
  await page.reload();
  await expect(page.locator('.portal-stat').filter({ hasText: 'Xác minh cần bổ sung' }).locator('strong')).toHaveText('1');
  const task = page.locator('.enterprise-task');
  await expect(task.getByRole('heading', { name: verification.data.registeredName, exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  if (width === 1440) await page.screenshot({ path: '../target/enterprise-overview-final-1440.png', fullPage: true, animations: 'disabled' });
  await task.getByRole('button', { name: 'Xem hồ sơ', exact: false }).click();
  const workspace = page.locator('.enterprise-verifications-workspace');
  await expect(workspace.locator('.verification-contact').getByRole('link', { name: verification.data.contactEmail, exact: true })).toHaveAttribute('href', 'mailto:' + verification.data.contactEmail);
  const detailHeader = page.getByRole('dialog').locator('.verification-detail-header');
  const closeDetail = detailHeader.getByRole('button', { name: 'Đóng chi tiết', exact: true });
  const headerBox = (await detailHeader.boundingBox())!;
  const closeBox = (await closeDetail.boundingBox())!;
  const titleBox = (await detailHeader.getByRole('heading').boundingBox())!;
  expect(closeBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
  expect(Math.abs(headerBox.x + headerBox.width - closeBox.x - closeBox.width)).toBeLessThan(2);
  expect(Math.abs(titleBox.y - closeBox.y)).toBeLessThan(4);
  await closeDetail.click();
  await expect(workspace.getByRole('rowheader').first()).toContainText('Trường Đại học Giao thông vận tải TP.HCM');
  const hint = workspace.locator('.verification-submit-hint');
  await expect(hint).toHaveText('Chọn Bổ sung hồ sơ để thêm tài liệu minh chứng trước khi gửi.');
  expect(await hint.locator('.verification-submit-tail').evaluate(node => node.getClientRects().length)).toBe(1);
  expect(await hint.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await workspace.getByLabel('Tìm kiếm hồ sơ xác minh', { exact: true }).fill('Giao thông vận tải');
  await expect(workspace.getByRole('rowheader')).toHaveCount(1);
  await workspace.getByRole('button', { name: 'Bổ sung hồ sơ', exact: true }).click();
  const editor = page.locator('.enterprise-verification-editor');
  await expect(workspace.locator('.workflow-card-list > article')).toHaveCount(0);
  await expect(editor.getByLabel('Tên đăng ký', { exact: true })).toHaveValue(verification.data.registeredName);
  await expect(editor.getByLabel('Email liên hệ', { exact: true })).toHaveValue(verification.data.contactEmail);
  await expect(editor.getByLabel('Chọn tài liệu minh chứng', { exact: true })).toBeEnabled();
  await expect(editor.locator('.verification-evidence-note')).toContainText('được xác nhận an toàn trước khi gửi');
  await expect(workspace.getByRole('button', { name: 'Gửi xác minh', exact: true })).toBeDisabled();
  if (width < 700) await expect(editor.locator('.cooperation-form-grid')).toHaveCSS('grid-template-columns', /^(?!.*px .*px).*px$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect(await editor.evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy();
  await page.screenshot({ path: `../target/enterprise-verification-final-${width}.png`, fullPage: true, animations: 'disabled' });
  await editor.getByLabel('Người liên hệ', { exact: true }).fill('Nội dung chưa lưu');
  page.once('dialog', dialog => dialog.dismiss());
  await workspace.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(editor.getByLabel('Người liên hệ', { exact: true })).toHaveValue('Nội dung chưa lưu');
  page.once('dialog', dialog => dialog.accept());
  await workspace.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(workspace.locator('.verification-contact')).toContainText(verification.data.contactName);
});

for (const [band, value] of [['SUPPRESSED', 'Được bảo vệ'], ['5-9', '5–9'], ['10-19', '10–19'], ['20+', '20+']] as const)
  test(`enterprise final review presents ${band} in plain language without running statistics on entry`, async ({ page }) => {
    await session(page, false, false, false);
    let requests = 0;
    await page.route('**/api/v1/matching/evaluate', route => {
      requests++;
      expect(route.request().postDataJSON()).toEqual({ demandId: demand.demandId, expectedDemandVersion: demand.version, expectedCriteriaVersion: demand.criteriaVersion });
      return route.fulfill({ json: { audience: 'ENTERPRISE', release: { releaseId: 'protected-release', matchRunId: 'protected-run', eligibleBand: band } } });
    });
    await page.goto('/enterprise/statistics');
    const summary = page.locator('.p30-agg-section');
    await expect(summary.getByText('Chưa có kết quả. Bấm “Xem thống kê đối chiếu” để kiểm tra nhu cầu đang chọn.', { exact: true })).toBeVisible();
    expect(requests).toBe(0);
    await expect(summary.getByText(/Protected aggregate|PII|breakdown|REQUIRED|PREFERRED|batch dữ liệu|kết quả đã phát hành/)).toHaveCount(0);
    await summary.getByRole('button', { name: 'Xem thống kê đối chiếu', exact: true }).click();
    await expect(summary.locator('.p30-agg-band-value')).toHaveText(value);
    await expect(summary.locator('.p30-band-step.is-active')).toHaveCount(1);
    await expect(summary.getByRole('link', { name: 'Tải CSV tóm tắt', exact: true })).toHaveAttribute('href', '/api/v1/matching/runs/protected-run/summary.csv');
    if (band === 'SUPPRESSED') await expect(summary.getByText('SUPPRESSED', { exact: true })).toHaveCount(0);
  });

for (const [status, code] of [[503, 'PRIVACY_RELEASE_UNAVAILABLE'], [409, 'PRIVACY_RELEASE_LOCKED']] as const)
  test(`enterprise final review shows an unavailable statistic honestly for ${code}`, async ({ page }) => {
    await session(page, false, false, false);
    await page.route('**/api/v1/matching/evaluate', route => route.fulfill({ status, json: { errorCode: code } }));
    await page.goto('/enterprise/statistics');
    const summary = page.locator('.p30-agg-section');
    await summary.getByRole('button', { name: 'Xem thống kê đối chiếu', exact: true }).click();
    await expect(summary.locator('.p30-agg-band-value')).toHaveText('—');
    await expect(summary.locator('.notice')).toBeVisible();
    await expect(summary.getByRole('link', { name: 'Tải CSV tóm tắt', exact: true })).toHaveCount(0);
    await expect(summary.locator('.p30-band-step.is-active')).toHaveCount(0);
  });

for (const schoolSide of [true, false]) for (const width of [1920, 1440, 390, 320])
  test(`portal scope collapses on scroll while the title stays pinned for ${schoolSide ? 'school' : 'enterprise'} at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 700 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await session(page, schoolSide);
    const topbar = page.locator('.workspace-main > .workspace-topbar'), scope = page.locator('.portal-context-bar');
    const initialHeader = (await topbar.boundingBox())!, initialScope = (await scope.boundingBox())!;
    expect(initialScope.y).toBeGreaterThanOrEqual(initialHeader.y + initialHeader.height);
    const assignmentNotice = page.getByRole('region', { name: 'Phân công thực tập', exact: true });
    const preceding = await assignmentNotice.isVisible() ? (await assignmentNotice.boundingBox())! : initialHeader;
    expect(initialScope.y - preceding.y - preceding.height).toBeLessThanOrEqual(13);
    await expect(page.locator('.portal-header-artwork')).toHaveCount(0);
    const period = scope.getByLabel('Kỳ theo dõi', { exact: true });
    await expect(topbar.locator('.context-collapse-orb')).toHaveCount(0);
    for (const [offset, collapsed] of [[40, false], [200, true], [80, true], [0, false]] as const) {
      await page.evaluate(y => window.scrollTo(0, y), offset);
      if (collapsed) {
        await expect(scope).toHaveCSS('height', '0px');
        await expect(scope.locator('.portal-context-fields')).toHaveAttribute('inert', '');
      } else {
        await expect(scope).not.toHaveClass(/is-collapsed/);
        await expect(period).toBeInViewport();
        const header = (await topbar.boundingBox())!, context = (await scope.boundingBox())!;
        expect(context.y).toBeGreaterThanOrEqual(header.y + header.height);
      }
      const header = (await topbar.boundingBox())!;
      expect(Math.abs(header.y - initialHeader.y)).toBeLessThan(1);
    }
    await expect(scope.getByLabel(schoolSide ? 'Nhà trường đang làm việc' : 'Doanh nghiệp đang làm việc', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if(width===1920) {
      await page.getByRole('button', {name:'Thu gọn thanh điều hướng',exact:true}).click();
      await expect(page.locator('.workspace')).toHaveClass(/is-rail/);
      await expectCompactPortalActions(page);
      const main = (await page.locator('.workspace-main').boundingBox())!, context = (await scope.boundingBox())!;
      expect(Math.abs(context.x - main.x - 20)).toBeLessThan(1);
      expect(Math.abs(main.x + main.width - context.x - context.width - 20)).toBeLessThan(1);
      await page.screenshot({path:testInfo.outputPath('portal-compact-spacing-wide.png')});
    }
    if(width===1440) await page.screenshot({path:testInfo.outputPath('portal-pinned-no-cover.png')});
  });

for (const schoolSide of [true, false]) for (const fullDirectory of [false,true]) test(`portal header ${schoolSide ? 'stays white for school' : 'uses only the authorized enterprise cover'} via ${fullDirectory ? 'directory' : 'discovery'}`, async ({ page }, testInfo) => {
  await page.setViewportSize({width:1440,height:900});
  await session(page,schoolSide);
  const org=schoolSide?school:enterprise;
  if(fullDirectory){
    await page.route('**/api/v1/auth/me/permissions',route=>route.fulfill({json:[{role:schoolSide?'SCHOOL_STAFF':'ENTERPRISE',organizationId:org,permissions:['cooperation:enterprise:create','cooperation:school:review','partner:directory:read']}]}));
    await page.reload();
  }
  let state:'cover'|'empty'|'denied'|'wrong-org'='cover';
  const mediaPath=`/api/v1/partner-media/${fullDirectory?'verified':'discovery'}/${org}/1/COVER`;
  const profilePath='/api/v1/'+(fullDirectory?'partner-directory/':'partner-discovery/')+org;
  await page.route('**/api/v1/partner-media/workspace/'+org+'/logo', route=>{
    expect(route.request().headers()['x-organization-id']).toBe(org);
    return route.fulfill({contentType:'image/png',path:testInfo.project.testDir+'/../src/assets/partners/partner-campus.png'});
  });
  await page.route('**'+profilePath,route=>{
    expect(route.request().headers()['x-organization-id']).toBe(fullDirectory?org:undefined);
    expect(route.request().headers()['x-workspace-organization-id']).toBeUndefined();
    return state==='denied'?route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}}):route.fulfill({json:{organizationId:state==='wrong-org'?other:org,media:state==='empty'?[]:[{slot:'COVER',url:mediaPath}]}});
  });
  await page.route('**'+mediaPath,route=>{
    expect(schoolSide).toBe(false);
    expect(route.request().headers()['x-organization-id']).toBe(fullDirectory?org:undefined);
    expect(route.request().headers()['x-workspace-organization-id']).toBeUndefined();
    return route.fulfill({contentType:'image/png',path:testInfo.project.testDir+'/../src/assets/partners/partner-campus.png'});
  });
  await page.reload();
  const image=page.locator('.workspace-topbar .portal-header-artwork img');
  await expect(page.locator('.portal-organization-logo')).toBeVisible();
  if (schoolSide) {
    await expect(image).toHaveCount(0);
    await expect(page.locator('.workspace-topbar')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  } else {
    await expect(image).toHaveCount(1);
    await expect(page.locator('.workspace-topbar > .portal-header-artwork')).toHaveCSS('display', 'none');
    await expect(page.locator('.workspace-topbar')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  }
  await page.screenshot({path:testInfo.outputPath(schoolSide ? 'school-header-white.png' : 'portal-pinned-with-cover.png')});
  if(!schoolSide&&!fullDirectory){
    await page.getByLabel('Doanh nghiệp đang làm việc',{exact:true}).selectOption(other);
    await expect(image).toHaveCount(0);
    await page.getByLabel('Doanh nghiệp đang làm việc',{exact:true}).selectOption(enterprise);
    await expect(image).toHaveCount(1);
  }
  for(const next of ['empty','denied','wrong-org'] as const){
    state=next;
    const response=page.waitForResponse(result=>new URL(result.url()).pathname===profilePath);
    await page.reload();
    await response;
    await expect(image).toHaveCount(0);
    await expect(page.locator('.portal-context-bar')).toBeVisible();
    await expect(page.locator('.workspace-topbar .role-menu-trigger')).toBeEnabled();
  }
});

for (const schoolSide of [true, false]) for (const width of [1440, 1024, 768, 390, 320])
  test(`shared portal shell keeps identity, scope and motion usable for ${schoolSide ? 'school' : 'enterprise'} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await session(page, schoolSide);
    const topbar = page.locator('.workspace-main > .topbar');
    await expect(topbar).toBeVisible();
    await expect(topbar.locator('.topbar-kicker')).toHaveText(schoolSide ? 'KHÔNG GIAN NHÀ TRƯỜNG' : 'KHÔNG GIAN DOANH NGHIỆP');
    await expect(topbar.getByRole('heading', { level: 1 })).toHaveText('Tổng quan');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('.portal-context-bar .role-menu-trigger')).toHaveCount(0);
    const account = topbar.getByRole('button', { name: `${schoolSide ? 'Nhà trường' : 'Doanh nghiệp'} — Mở menu tài khoản`, exact: true });
    await expect(account.locator('.role-menu-label')).toHaveText(schoolSide ? 'Nhà trường' : 'Doanh nghiệp');
    await expect(account.locator('span').first()).toHaveText(schoolSide ? 'NT' : 'DN');
    if (width >= 901) {
      await expect(topbar.getByRole('button', { name: 'Mở thông báo', exact: true })).toBeVisible();
      await expect(topbar).toHaveCSS('height', '64px');
      const frame = (await topbar.boundingBox())!, scope = (await page.locator('.portal-context-bar').boundingBox())!;
      expect(scope.y).toBeGreaterThanOrEqual(frame.y + frame.height);
    }
    await account.click();
    await expect(page.locator('.role-menu-header-meta')).toContainText('test@example.test');
    await page.locator('.role-menu-popover').getByRole('button', { name: 'Tài khoản của tôi', exact: true }).focus();
    await page.keyboard.press('Escape');
    await expect(account).toBeFocused();
    await expect(page.locator('.role-menu-popover')).toHaveCount(0);
    const reload = page.getByRole('button', { name: 'Tải lại dữ liệu', exact: true });
    await expect(reload).toHaveCount(0);
    await expect(account).toHaveCSS('border-top-width', '1px');
    await expect(topbar.locator('.topbar-right')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: `../target/portal-theme-${schoolSide ? 'school' : 'enterprise'}-${width}.png`, fullPage: true, animations: 'disabled' });
  });

test('school matching displays canonical major and skill names instead of raw codes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await session(page, true);
  const matchingDemand = {
    ...demand,
    state: 'READY',
    data: {
      ...demand.data,
      title: 'Thực tập sinh Công nghệ sinh học',
      required: {
        majorCodes: ['7420201'],
        skills: [
          { skillCode: 'BIO_4', minLevel: 2, minYearsPractice: null },
          { skillCode: 'CHEM_3', minLevel: 2, minYearsPractice: null },
        ],
        dateRange: demand.data.required.dateRange,
      },
    },
  };
  await page.route('**/api/v1/taxonomy/skills?*', route => route.fulfill({ json: {
    taxonomyVersion: 'skills-v2',
    skills: rows([
      { skillCode: 'BIO_1', name: 'An toàn sinh học' },
      { skillCode: 'BIO_2', name: 'Sinh học phân tử' },
      { skillCode: 'CHEM_3', name: 'Excel' },
      { skillCode: 'BIO_4', name: 'Công nghệ vi sinh' },
    ]),
  } }));
  await page.route(`**/api/v1/school/terms/${term}/majors`, route => route.fulfill({ json: [
    { code: '7420201', name: 'Công nghệ sinh học', status: 'ACTIVE' },
  ] }));
  await page.route('**/api/v1/school/cooperations?*', route => route.fulfill({ json: rows([cooperation]) }));
  await page.route('**/api/v1/school/cooperations/' + cooperationId, route => route.fulfill({ json: { demand: matchingDemand, cooperation, feedback: null } }));
  await page.route('**/api/v1/matching/evaluate', route => route.fulfill({ json: {
    audience: 'SCHOOL',
    summary: {
      run: {
        matchRunId: 'run-canonical-1', demandId: demand.demandId, demandVersion: 1, criteriaVersion: 1,
        criteriaHash: 'h', datasetSnapshotId: 'ds-1', profileSnapshotVersion: 'v1', ruleVersion: 'r1',
        taxonomyVersion: 'skills-v2', scoringVersion: 's1', state: 'COMPLETED',
      },
      matched: 1, missingData: 0, notMatched: 0,
    },
  } }));
  await page.route('**/api/v1/school/matching/runs/run-canonical-1/candidates?*', route => route.fulfill({ json: {
    annotations: {}, capabilities: { canSearchNames: true, canReviewPreferences: true, canManageAcademics: false }, reviewedMatchingCount: 0,
    run: {
      matchRunId: 'run-canonical-1', demandId: demand.demandId, demandVersion: 1, criteriaVersion: 1,
      criteriaHash: 'h', datasetSnapshotId: 'ds-1', profileSnapshotVersion: 'v1', ruleVersion: 'r1',
      taxonomyVersion: 'skills-v2', scoringVersion: 's1', state: 'COMPLETED',
    },
    results: rows([{
      studentUserId: 'student-bio-1',
      profileSnapshotId: 'snap-1',
      profileVersion: 1,
      relevantHash: 'rh-1',
      overallStatus: 'MATCH',
      fitScore: 95,
      details: [
        { criterionCode: 'MAJOR', type: 'REQUIRED', kind: 'MAJOR', status: 'PASS', reasonCode: 'SATISFIED' },
        { criterionCode: 'BIO_4', type: 'REQUIRED', kind: 'SKILL', status: 'PASS', reasonCode: 'SATISFIED' },
        { criterionCode: 'AVAILABILITY', type: 'REQUIRED', kind: 'AVAILABILITY', status: 'PASS', reasonCode: 'SATISFIED' },
        { criterionCode: 'CHEM_3', type: 'REQUIRED', kind: 'SKILL', status: 'PASS', reasonCode: 'SATISFIED' },
      ],
    }]),
  } }));
  await page.route('**/api/v1/students/student-bio-1/profile?*', route => route.fulfill({ json: {
    studentUserId: 'student-bio-1',
    allowedFields: ['studentCode', 'displayName', 'majorCode', 'skills'],
    data: {
      displayName: 'Nguyễn Thảo Vy',
      studentCode: 'SV2026101',
      majorCode: '7420201',
      skills: [
        { kind: 'CANONICAL', skill: { skillCode: 'BIO_1' } },
        { kind: 'CANONICAL', skill: { skillCode: 'BIO_2' } },
        { kind: 'CANONICAL', skill: { skillCode: 'CHEM_3' } },
        { kind: 'CANONICAL', skill: { skillCode: 'BIO_4' } },
      ],
    },
  } }));

  await openWorkspacePage(page, 'Đối chiếu hồ sơ');
  await page.getByRole('button', { name: 'Chạy Matching', exact: true }).click();

  const row = page.locator('tbody tr.matching-candidate').first();
  await expect(row).toBeVisible();
  const criteria = row.locator('.matching-criteria-disclosure');
  await expect(criteria.locator('summary')).toContainText('Đạt 4/4 tiêu chí');
  await expect(criteria).not.toHaveAttribute('open', '');
  await criteria.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(criteria).toHaveAttribute('open', '');
  await expect(criteria.locator('li').first()).toContainText('Ngành Công nghệ sinh học');
  await expect(row).toContainText('Công nghệ sinh học');
  await expect(row).toContainText('An toàn sinh học, Sinh học phân tử, Excel, Công nghệ vi sinh');
  await expect(row).toContainText('Ngành Công nghệ sinh học');
  await expect(row).toContainText('Công nghệ vi sinh');
  await expect(row).toContainText('Lịch thực tập');
  await expect(row).toContainText('Excel');
  await expect(row).not.toContainText(/BIO_1|BIO_2|CHEM_3|BIO_4|BIO 4|CHEM 3|7420201/);
  await page.screenshot({ path: '../target/matching-standard-names-1440.png', fullPage: true, animations: 'disabled' });
});

for (const width of [1440, 390, 320]) test(`compact school matching keeps full skills, criterion outcomes and manual nomination at ${width}px`, async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-01T00:00:00Z'));
  await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, true);
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{ role: 'SCHOOL_STAFF', organizationId: school,
    permissions: ['cooperation:school:review', 'matching:run:execute', 'matching:school:detail_read', 'matching:school:nominate', 't5:proposal:manage'] }] }));
  const run = { matchRunId: 'compact-run', demandId: demand.demandId, demandVersion: 2, criteriaVersion: 1, criteriaHash: 'h', datasetSnapshotId: 'ds',
    profileSnapshotVersion: 'v', ruleVersion: 'strict-v1', taxonomyVersion: 'v1', scoringVersion: 'preferred-v1', state: 'COMPLETED' };
  const criterion = (code: string, state = 'PASS', type = 'REQUIRED') => ({ criterionCode: code, kind: 'SKILL', type, status: state, reasonCode: state === 'PASS' ? 'SATISFIED' : state === 'FAIL' ? 'REQUIRED_NOT_SATISFIED' : 'DATA_NOT_DECLARED' });
  const candidate = (id: string, state = 'MATCH') => ({ studentUserId: id, profileSnapshotId: 'snap-' + id, profileVersion: 1, relevantHash: 'h', overallStatus: state,
    fitScore: state === 'MATCH' ? 100 : null, details: state === 'MATCH' ? [criterion('SKILL_1'), criterion('SKILL_2')]
      : [criterion('SKILL_1', state === 'NOT_MATCH' ? 'FAIL' : 'UNKNOWN'), criterion('SKILL_2', 'PASS'), criterion('SKILL_3', 'FAIL', 'PREFERRED')] });
  const labels = Array.from({ length: 12 }, (_, index) => `Kỹ năng phân tích và xử lý dữ liệu chuyên ngành ${index + 1}`);
  await page.route('**/api/v1/taxonomy/skills?*', route => route.fulfill({ json: { taxonomyVersion: 'v1', skills: rows(labels.map((name, index) => ({ skillCode: 'SKILL_' + (index + 1), name }))) } }));
  await page.route('**/api/v1/matching/evaluate', route => route.fulfill({ json: { audience: 'SCHOOL', summary: { run, matched: 2, missingData: 1, notMatched: 1 } } }));
  await page.route('**/api/v1/school/matching/runs/compact-run/candidates?*', route => {
    const status = new URL(route.request().url()).searchParams.get('overallStatus') || 'MATCH';
    return route.fulfill({ json: { run, results: rows(status === 'MATCH' ? [candidate('existing'), candidate('available')] : [candidate(status.toLowerCase(), status)]),
      annotations: { existing: { reviewedPreference: true } }, capabilities: { canSearchNames: true, canReviewPreferences: true, canManageAcademics: true }, reviewedMatchingCount: 1 } });
  });
  let nominated = false, filled = false, eligibilityApproved = false;
  await page.route('**/api/v1/school/cooperations/*/capacity', route => route.fulfill({ json: { quantity: 3, activeReservations: nominated && !filled ? 1 : 0, placedCount: filled ? 3 : 2, openForNomination: nominated ? 0 : 1, batchVersion: null } }));
  await page.route('**/api/v1/school/cooperations/*/nomination-candidates?*', route => route.fulfill({ json: { candidates: rows([
    { match: { studentUserId: 'existing' }, selectable: false, reasonCode: 'PROPOSAL_ALREADY_EXISTS' },
    { match: { studentUserId: 'available' }, selectable: eligibilityApproved && !nominated, reasonCode: nominated ? 'PROPOSAL_ALREADY_EXISTS' : eligibilityApproved ? null : 'SCHOOL_APPROVAL_REQUIRED' },
  ]) } }));
  await page.route('**/api/v1/school/student-eligibilities/available?*',route=>{
    expect(new URL(route.request().url()).searchParams.get('termId')).toBe(term);
    expect(route.request().headers()['x-organization-id']).toBe(school);
    return route.fulfill({json:{eligibility:{studentUserId:'available',termId:term,version:9,schoolApproved:false}}});
  });
  await page.route('**/api/v1/school/student-eligibilities/decisions',route=>{
    expect(route.request().headers()['x-organization-id']).toBe(school);
    expect(route.request().headers()['idempotency-key']).toBeTruthy();
    expect(route.request().postDataJSON()).toEqual({studentUserId:'available',termId:term,expectedVersion:9,schoolApproved:true,reasonCode:'SCHOOL_ELIGIBLE',decisionRef:'QD-ELIGIBLE-01'});
    eligibilityApproved=true;return route.fulfill({json:{studentUserId:'available',schoolApproved:true}});
  });
  await page.route('**/api/v1/students/*/profile?*', route => {
    const student = new URL(route.request().url()).pathname.split('/').at(-2);
    return route.fulfill({ json: { studentUserId: student, allowedFields: ['displayName', 'studentCode', 'majorCode', 'skills'], data: {
      displayName: student === 'existing' ? 'Huỳnh Ngọc Mai' : student === 'available' ? 'Trần Hải Linh' : 'Vũ Gia Nhi', studentCode: student === 'existing' ? 'SV001' : 'SV002', majorCode: 'SE',
      skills: labels.map((_, index) => ({ kind: 'CANONICAL', skill: { skillCode: 'SKILL_' + (index + 1) } })),
    } } });
  });
  await page.route('**/api/v1/matching/runs/compact-run/nominate', route => {
    expect(route.request().postDataJSON()).toEqual({ studentUserIds: ['available'], expectedDemandVersion: demand.version, expectedCriteriaVersion: demand.criteriaVersion,
      expectedCooperationVersion: cooperation.version, expectedBatchVersion: null });
    nominated = true; return route.fulfill({ json: { batchVersion: 2, items: [{ studentUserId: 'available' }] } });
  });
  await page.reload(); // Apply the nomination grant before opening the school workspace.
  await openWorkspacePage(page, 'Đối chiếu hồ sơ');
  const matchingFrame=page.locator('.school-page-matching'),matchingCard=matchingFrame.locator('.matching-workspace > .school-section-card');
  await expect(matchingCard).toHaveCSS('border-top-width','0px');
  const outerBox=(await matchingFrame.boundingBox())!,innerBox=(await matchingCard.boundingBox())!;
  expect(innerBox.x-outerBox.x).toBeGreaterThanOrEqual(14);
  expect(outerBox.x+outerBox.width-innerBox.x-innerBox.width).toBeGreaterThanOrEqual(14);
  const matchingSections=await matchingCard.locator(':scope > .school-section-head, :scope > .matching-controls, :scope > .matching-demand-summary, :scope > .matching-counts, :scope > .matching-tabs').all();
  let previousBottom=0;
  for(const section of matchingSections) {
    const box=(await section.boundingBox())!;
    expect(Math.abs(box.x-innerBox.x)).toBeLessThan(1);
    if(previousBottom)expect(box.y-previousBottom).toBeGreaterThanOrEqual(13);
    previousBottom=box.y+box.height;
  }
  await matchingFrame.screenshot({path:testInfo.outputPath('matching-frame-spacing-'+width+'.png'),animations:'disabled'});
  await page.getByRole('button', { name: 'Chạy Matching', exact: true }).click();
  const table = page.locator('.matching-results-table'), first = table.locator('tbody tr').filter({ hasText: 'Huỳnh Ngọc Mai' });
  await expect(first.getByRole('checkbox')).toBeDisabled(); await expect(first).toContainText('Đã có trong đề xuất');
  const eligibleStudent=table.locator('tbody tr').filter({hasText:'Trần Hải Linh'});
  await expect(eligibleStudent.getByRole('checkbox')).toBeDisabled();
  await eligibleStudent.getByRole('button',{name:'Xác nhận điều kiện thực tập',exact:true}).click();
  const eligibilityDialog=page.getByRole('dialog',{name:'Xác nhận điều kiện thực tập',exact:true});
  await expect(eligibilityDialog.getByRole('button',{name:'Xác nhận sinh viên đủ điều kiện',exact:true})).toBeDisabled();
  expect(eligibilityApproved).toBe(false);expect(nominated).toBe(false);
  await eligibilityDialog.getByLabel('Căn cứ xác nhận điều kiện',{exact:true}).fill('QD-ELIGIBLE-01');
  await eligibilityDialog.getByRole('button',{name:'Xác nhận sinh viên đủ điều kiện',exact:true}).click();
  await expect(eligibilityDialog).toHaveCount(0);
  await expect(eligibleStudent.getByRole('checkbox')).toBeEnabled();
  expect(nominated).toBe(false);
  await expect(first.locator('summary')).toContainText('Đạt 2/2 tiêu chí');
  await expect(first.locator('.matching-skills-text')).toContainText(labels.at(-1)!);
  await first.getByRole('button', { name: 'Xem thêm', exact: true }).click();
  await expect(first.getByRole('button', { name: 'Thu gọn', exact: true })).toHaveAttribute('aria-expanded', 'true');
  expect(await first.locator('.matching-skills-text').evaluate(node => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
  await first.getByRole('button', { name: 'Thu gọn', exact: true }).click();
  const scoreStyle = await first.locator('.matching-score').evaluate(node => ({ background: getComputedStyle(node).backgroundColor, border: getComputedStyle(node).borderTopWidth }));
  expect(scoreStyle).toEqual({ background: 'rgba(0, 0, 0, 0)', border: '0px' });
  await expect(first.locator('.matching-score-cell')).toHaveCSS('text-align', 'right');
  if (width === 1440) {
    expect((await first.boundingBox())!.height).toBeLessThan(160);
    const alignment = await table.evaluate(node => {
      const heading = node.querySelector('thead th:last-child')!;
      const score = node.querySelector('.matching-score')!;
      return { headingRight: heading.getBoundingClientRect().right - parseFloat(getComputedStyle(heading).paddingRight), scoreRight: score.getBoundingClientRect().right };
    });
    expect(Math.abs(alignment.headingRight - alignment.scoreRight)).toBeLessThan(2);
    await table.screenshot({ path: testInfo.outputPath('matching-score-alignment.png'), animations: 'disabled' });
  }
  else expect((await first.getByRole('button', { name: 'Thông tin học vụ', exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await first.screenshot({ path: testInfo.outputPath(`matching-compact-${width}.png`), animations: 'disabled' });
  await page.getByRole('tab', { name: 'Thiếu dữ liệu (1)', exact: true }).click();
  await expect(table.locator('summary')).toHaveCount(1);
  await expect(table.locator('summary')).toContainText('1 chưa rõ');
  await expect(table.locator('.matching-criteria-issues')).toContainText(labels[0]);
  await expect(table.getByRole('checkbox')).toHaveCount(0);
  await table.locator('summary').click(); await expect(table.locator('.matching-criteria-group')).toHaveText(['Bắt buộc', 'Ưu tiên']);
  await expect(table.locator('.matching-criterion-state.unknown')).toBeVisible();
  await page.getByRole('tab', { name: 'Không đáp ứng (1)', exact: true }).click(); await expect(table.locator('summary')).toHaveCount(1);await expect(table.locator('summary')).toContainText('1 chưa đạt');
  await page.getByRole('tab', { name: 'Đáp ứng (2)', exact: true }).click();
  await table.locator('tbody tr').filter({ hasText: 'Trần Hải Linh' }).getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Đề cử (1)', exact: true }).click();
  await expect.poll(() => nominated).toBe(true);
  await expect(page.locator('.matching-quota-hint')).toHaveText('Còn 0 / 3 vị trí · Đã xếp 2 · Đang giữ chỗ 1.');
  filled = true;
  await page.getByRole('button', { name: 'Chạy lại Matching', exact: true }).click();
  await expect(page.locator('.matching-quota-hint')).toHaveText('Đã đủ chỉ tiêu · Đã xếp 3/3 sinh viên');
  await expect(page.getByRole('button', { name: 'Đề cử sinh viên đã chọn', exact: true })).toBeDisabled();
});

for (const width of [1440, 390, 320]) test(`school matching automatic academic priority and global search controls at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, true);
  const run = { matchRunId: 'matching-academic', demandId: demand.demandId, demandVersion: 2, criteriaVersion: 1,
    criteriaHash: 'h', datasetSnapshotId: 'ds', profileSnapshotVersion: 'v', ruleVersion: 'strict-v1', taxonomyVersion: 'v1', scoringVersion: 'preferred-v1', state: 'COMPLETED' };
  let evaluated: Record<string, unknown> | undefined, saved: Record<string, unknown> | undefined, lastQuery = new URLSearchParams();
  await page.route('**/api/v1/matching/evaluate', async route => {
    evaluated = route.request().postDataJSON();
    expect(route.request().headers()['x-organization-id']).toBe(school);
    return route.fulfill({ json: { audience: 'SCHOOL', summary: { run, matched: 26, missingData: 4, notMatched: 3 } } });
  });
  await page.route('**/api/v1/school/matching/runs/matching-academic/candidates?*', route => {
    lastQuery = new URL(route.request().url()).searchParams;
    const first = lastQuery.get('page') !== '1';
    return route.fulfill({ json: { run, results: { content: [{ studentUserId: first ? 'student-reviewed' : 'student-second-page', profileSnapshotId: 'snap', profileVersion: 1, relevantHash: 'h', overallStatus: 'MATCH', fitScore: 85,
      details: [{ criterionCode: 'JAVA', type: 'REQUIRED', kind: 'SKILL', status: 'PASS', reasonCode: 'SATISFIED' }] }], page: Number(lastQuery.get('page')), size: 25, totalElements: lastQuery.get('reviewed') === 'REVIEWED' ? 1 : 26, totalPages: lastQuery.get('reviewed') === 'REVIEWED' ? 1 : 2 },
      annotations: { 'student-reviewed': { reviewedPreference: true, academicProgress: { studyYear: 3, accumulatedCredits: 100 } } },
      capabilities: { canSearchNames: true, canReviewPreferences: true, canManageAcademics: true }, reviewedMatchingCount: 1,
    } });
  });
  await page.route('**/api/v1/students/*/profile?*', route => route.fulfill({ json: { studentUserId: 'student-reviewed', allowedFields: ['displayName', 'studentCode'], data: { displayName: 'Nguyễn Thảo Vy', studentCode: 'SV001' } } }));
  await page.route('**/api/v1/school/student-eligibilities/student-reviewed?*', route => route.fulfill({ json: {
    eligibility: { studentUserId: 'student-reviewed', termId: term, version: 7, schoolApproved: false }, academicProgress: { studyYear: 3, accumulatedCredits: 100 },
  } }));
  await page.route('**/api/v1/school/student-eligibilities/decisions', route => { saved = route.request().postDataJSON();return route.fulfill({ json: {} }); });
  await openWorkspacePage(page, 'Đối chiếu hồ sơ');
  await expect(page.getByRole('group', { name: 'Điều kiện học vụ bổ sung', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Chạy Matching', exact: true }).click();
  await expect(page.locator('.matching-reviewed-tag')).toHaveText('Nguyện vọng đã rà soát');
  expect(evaluated).toEqual({ demandId: demand.demandId, expectedDemandVersion: demand.version, expectedCriteriaVersion: demand.criteriaVersion });
  await expect(page.locator('.matching-browse-toolbar')).not.toContainText('khi điểm và nguyện vọng bằng nhau');
  await expect(page.locator('.matching-counts')).toContainText('Nguyện vọng đã rà soát');
  await page.getByLabel('Sắp xếp', { exact: true }).selectOption('SCORE_FIRST');
  await expect.poll(() => lastQuery.get('sort')).toBe('SCORE_FIRST');
  await page.getByLabel('Sắp xếp', { exact: true }).selectOption('NAME_ASC');
  await expect.poll(() => lastQuery.get('sort')).toBe('NAME_ASC');
  await page.getByLabel('Tìm sinh viên', { exact: true }).fill('Thảo Vy');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect.poll(() => lastQuery.get('q')).toBe('Thảo Vy');
  await page.getByLabel('Nguyện vọng', { exact: true }).selectOption('REVIEWED');
  await expect.poll(() => lastQuery.get('reviewed')).toBe('REVIEWED');
  expect(lastQuery.get('page')).toBe('0');
  await expect(page.locator('.matching-candidate')).toContainText('Nguyễn Thảo Vy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`matching-enhanced-${width}.png`), fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Thông tin học vụ', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Thông tin học vụ', exact: true });
  await expect(editor.getByLabel('Tín chỉ đã tích lũy', { exact: true })).toHaveValue('100');
  await editor.getByLabel('Tín chỉ đã tích lũy', { exact: true }).fill('110.5');
  await editor.getByLabel('Căn cứ xác nhận', { exact: true }).fill('Bảng điểm đã kiểm tra');
  await editor.getByRole('button', { name: 'Lưu thông tin học vụ', exact: true }).click();
  await expect(editor).toHaveCount(0);
  expect(saved).toMatchObject({ expectedVersion: 7, schoolApproved: false, academicProgress: { studyYear: 3, accumulatedCredits: 110.5 } });
  await expect(page.getByText('Đã lưu thông tin học vụ. Chạy lại Matching để cập nhật kết quả.', { exact: true })).toBeVisible();
  await expect(page.locator('.matching-candidate')).toHaveCount(0);
});

test('school notifications resolve cooperation titles through scoped submitted details, without draft access or ID labels', async ({ page }, testInfo) => {
  await session(page, true);
  let version = 4, denied = false, wrongScope = false;
  const label = 'Thực tập Công nghệ sinh học';
  const submitted = () => ({ ...cooperation, state: 'SUBMITTED', version, submittedAt: '2026-12-02T12:00:00Z' });
  const draftReads: string[] = [];
  page.on('request', request => { if (request.url().includes('/enterprise/demands')) draftReads.push(request.url()); });
  await page.route('**/api/v1/school/cooperations?*', route => route.fulfill({ json: rows([submitted()]) }));
  await page.route('**/api/v1/school/cooperations/' + cooperationId, route => {
    expect(route.request().headers()['x-organization-id']).toBe(school);
    if (denied) return route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } });
    return route.fulfill({ json: { cooperation: { ...submitted(), schoolOrgId: wrongScope ? other : school },
      demand: { ...demand, data: { ...demand.data, schoolOrgId: wrongScope ? other : school, title: wrongScope ? 'Private foreign-school title' : label } }, feedback: null } });
  });
  await page.reload();
  await openWorkspacePage(page, 'Thông báo');
  const table = page.locator('.notification-table');
  await expect(table.locator('.notification-related')).toHaveText(label);
  await expect(table).not.toContainText(cooperationId.slice(0, 8));
  await page.getByLabel('Tìm thông báo', { exact: true }).fill('Công nghệ sinh học');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await page.getByLabel('Tìm thông báo', { exact: true }).fill('');
  await table.getByRole('button', { name: /Đánh dấu đã đọc/ }).click();
  await expect(table.locator('.notification-state')).toHaveText('Đã đọc');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await table.screenshot({ path: testInfo.outputPath('notification-title-390.png'), animations: 'disabled' });
  // A newer record cannot reuse a cached title from a different school or from a now-denied detail.
  wrongScope = true; version++;
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expect(table.locator('.notification-related')).toHaveText('Đề nghị hợp tác');
  await expect(table).not.toContainText('Private foreign-school title');
  wrongScope = false; denied = true; version++;
  await page.getByRole('button', { name: 'Làm mới', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true })).toBeEnabled();
  await expect(table.locator('.notification-related')).toHaveText('Đề nghị hợp tác');
  await expect(table).not.toContainText(cooperationId.slice(0, 8));
  expect(draftReads).toEqual([]);
});

test('school notification opens the submitted cooperation identified by its readable title', async ({ page }) => {
  await session(page, true);
  const submitted = { ...cooperation, state: 'SUBMITTED', version: 4, submittedAt: '2026-12-02T12:00:00Z' };
  await page.route('**/api/v1/school/cooperations?*', route => route.fulfill({ json: rows([submitted]) }));
  await page.route('**/api/v1/school/cooperations/' + cooperationId, route => route.fulfill({ json: { cooperation: submitted, demand, feedback: null } }));
  await page.reload();
  await openWorkspacePage(page, 'Thông báo');
  const table = page.locator('.notification-table');
  await expect(table.locator('.notification-related')).toHaveText(demand.data.title);
  await table.getByRole('button', { name: /^Mở hồ sơ/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText(demand.data.title);
});

for (const schoolSide of [true, false]) for (const width of [1440,390,320]) test('overview task queue scrolls internally and balances summary for ' + (schoolSide ? 'school' : 'enterprise') + ' at ' + width + 'px', async ({page},testInfo) => {
  await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});await session(page,schoolSide);
  const side=schoolSide?'school':'enterprise';
  const dossiers=Array.from({length:10},(_,i)=>({verificationId:'queue-'+i,enterpriseOrgId:enterprise,state:schoolSide?'SUBMITTED':'NEEDS_CHANGES',version:1,
    missingFields:[],decisionRef:null,data:{schoolOrgId:school,registeredName:i%2?'Doanh nghiệp kiểm thử có tên dài để đối chiếu đầy đủ nội dung số '+(i+1):'Doanh nghiệp kiểm thử '+(i+1)}}));
  await page.route('**/api/v1/'+side+'/verifications?*',route=>route.fulfill({json:rows(dossiers)}));
  await page.reload();
  const tasks=page.locator('.portal-dashboard-tasks'),scroll=tasks.getByRole('region',{name:'Danh sách công việc cần xử lý',exact:true}),shortcuts=page.getByRole('region',{name:'Truy cập nhanh',exact:true});
  await expect(scroll.locator('tbody tr')).toHaveCount(10);
  await expect(tasks.locator('.school-task-counter')).toHaveText('10 mục chờ');
  const dimensions=await scroll.evaluate(node=>({height:node.clientHeight,scroll:node.scrollHeight}));
  expect(dimensions.scroll).toBeGreaterThan(dimensions.height);expect(dimensions.height).toBeLessThanOrEqual(width===1440?396:480);
  if(width===1440){
    const bounds=(await tasks.boundingBox())!,otherBounds=(await page.locator('.overview-status').boundingBox())!;
    expect(Math.abs(bounds.y-otherBounds.y)).toBeLessThan(2);expect(Math.abs(bounds.height-otherBounds.height)).toBeLessThan(2);
    const firstFour=await scroll.locator('tbody tr').evaluateAll(nodes=>nodes.slice(0,4).map(node=>node.getBoundingClientRect().height));
    expect(firstFour.reduce((sum,h)=>sum+h,0)).toBeLessThanOrEqual(dimensions.height);
  }
  await scroll.evaluate(node=>{node.scrollTop=0;});
  await scroll.locator('tbody tr').nth(1).hover();
  const before=await page.evaluate(()=>scrollY),titleTop=(await tasks.locator('.school-section-head').boundingBox())!.y;
  await page.mouse.wheel(0,300);
  await expect.poll(async () => {
    const position = await scroll.evaluate(node=>({list:node.scrollTop,page:window.scrollY}));
    expect(position.page).toBe(before);
    // Send another wheel input only while the list is still at the top.
    if (position.list === 0) await page.mouse.wheel(0,300);
    return position.list;
  }, {intervals:[350]}).toBeGreaterThan(100);
  expect(await page.evaluate(()=>scrollY)).toBe(before);
  expect(Math.abs((await tasks.locator('.school-section-head').boundingBox())!.y-titleTop)).toBeLessThan(1);
  if(width===1440){const heading=await scroll.locator('thead').boundingBox(),frame=await scroll.boundingBox();
    expect(heading!.y).toBeGreaterThanOrEqual(frame!.y);expect(heading!.y).toBeLessThanOrEqual(frame!.y+1.5);
    const headerCoversRows=await scroll.locator('thead').evaluate(node=>{
      const box=node.getBoundingClientRect();
      return [.05,.5,.95].every(fraction=>{
        const hit=document.elementFromPoint(box.x+box.width*fraction,box.y+1);
        return hit!==null && node.contains(hit);
      });
    });
    expect(headerCoversRows).toBe(true);
    await scroll.screenshot({path:testInfo.outputPath('queue-fixed-header-'+side+'.png'),animations:'disabled'});
  }
  // Reaching either boundary must release scrolling to the surrounding page.
  await page.evaluate(()=>{document.body.style.paddingBottom='900px';});
  await scroll.evaluate(node=>{node.scrollTop=node.scrollHeight;});
  await scroll.hover();
  const pageAtEnd=await page.evaluate(()=>scrollY);
  // Chromium latches wheel events to one scroller until the gesture ends.
  await page.waitForTimeout(350);
  await page.mouse.wheel(0,200);
  await page.waitForTimeout(350);await page.mouse.wheel(0,200);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(pageAtEnd+40);
  await scroll.scrollIntoViewIfNeeded();await scroll.evaluate(node=>{node.scrollTop=0;});
  await page.evaluate(()=>window.scrollBy({top:100,behavior:'instant'}));
  const startBox=(await scroll.boundingBox())!;
  await page.mouse.move(startBox.x+startBox.width/2,Math.min(startBox.y+startBox.height/2,900));
  const pageAtStart=await page.evaluate(()=>scrollY);
  expect(pageAtStart).toBeGreaterThan(0);
  await page.waitForTimeout(350);
  await page.mouse.wheel(0,-200);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(pageAtStart);
  await scroll.locator('tbody tr').last().getByRole('button',{name:'Xem hồ sơ',exact:true}).focus();
  await expect(scroll.locator('tbody tr').last().getByRole('button',{name:'Xem hồ sơ',exact:true})).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(width===1440)await page.locator('.'+side+'-dashboard-grid').screenshot({path:testInfo.outputPath('overview-queue-'+side+'.png'),animations:'disabled'});
});

for(const schoolSide of [true,false]) test(`compact overview shows real record distribution and recent notifications for ${schoolSide?'school':'enterprise'}`,async({page},testInfo)=>{
  await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'reduce'});await session(page,schoolSide);
  const side=schoolSide?'school':'enterprise';
  const states=['SUBMITTED','SUBMITTED','APPROVED','NEEDS_CHANGES','REJECTED'];
  await page.route('**/api/v1/'+side+'/verifications?*',route=>route.fulfill({json:rows(states.map((state,index)=>({verificationId:'overview-'+index,enterpriseOrgId:enterprise,state,version:1,missingFields:[],decisionRef:null,
    submittedAt:'2026-12-04T01:00:00Z',data:{schoolOrgId:school,registeredName:'Doanh nghiệp kiểm thử '+(index+1)}})))}));
  await page.reload();
  const summary=page.getByRole('region',{name:'Tình hình hợp tác và xác minh',exact:true});
  await expect(summary.locator('.overview-total b')).toHaveText('6');
  await expect(summary.locator('.overview-donut')).toHaveAccessibleName('Đã duyệt: 2, Chờ xét duyệt: 2, Cần bổ sung: 1, Từ chối: 1, Bản nháp: 0');
  await expect(summary.locator('.overview-legend dd b')).toHaveText(['2','2','1','1']);
  const gradient = await summary.locator('.overview-donut').evaluate(node => (node as HTMLElement).style.backgroundImage);
  expect(gradient).toContain('rgb(255, 255, 255) 0%');
  expect(gradient).toContain('rgb(255, 255, 255) 100%');
  const notices=page.getByRole('region',{name:'Thông báo gần đây',exact:true});
  await expect(notices.locator('.overview-notification-list button').first()).toBeVisible();
  expect(await notices.locator('.overview-notification-list button').count()).toBeLessThanOrEqual(3);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({path:testInfo.outputPath('compact-overview.png'),fullPage:true,animations:'disabled'});
  await notices.getByRole('button',{name:'Xem tất cả',exact:true}).click();
  await expect(page.locator('.topbar-title')).toHaveText('Thông báo');
  await expect(page.locator('.portal-overview')).toHaveCount(0);
});

for (const width of [1440,390,320]) test(`school cooperation keeps six desktop records and scrolls remaining dossiers inside the list at ${width}px`, async ({page},testInfo) => {
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});await session(page,true);
  const records = Array.from({length:15},(_,index)=>({...cooperation,cooperationId:`77777777-7777-4777-8777-${String(index+1).padStart(12,'0')}`,demandId:`88888888-8888-4888-8888-${String(index+1).padStart(12,'0')}`,state:'SUBMITTED'}));
  await page.route('**/api/v1/school/cooperations?*',route=>route.fulfill({json:rows(records)}));
  for (const [index,record] of records.entries()) await page.route('**/api/v1/school/cooperations/'+record.cooperationId,route=>route.fulfill({json:{cooperation:record,demand:{...demand,demandId:record.demandId,data:{...demand.data,title:'Hồ sơ hợp tác kiểm thử '+(index+1)}},feedback:null}}));
  await openWorkspacePage(page,'Duyệt hợp tác');
  const queue=page.getByRole('region',{name:'Danh sách hợp tác có thể cuộn',exact:true});
  await expect(queue.locator('tbody tr')).toHaveCount(15);
  await expect(queue.locator('tbody tr').last()).toContainText('Hồ sơ hợp tác kiểm thử 15');
  const listCard=page.locator('.school-page-cooperations .school-section-card');
  const frame=(await listCard.boundingBox())!,toolbar=(await listCard.locator('.workflow-section-header').boundingBox())!;
  const filters=(await listCard.locator('.placement-filter-bar').boundingBox())!,list=(await queue.boundingBox())!;
  const summary=(await page.locator('.school-page-cooperations .workflow-kpi-grid').boundingBox())!;
  for (const box of [frame,toolbar,filters,list]) {
    expect(Math.abs(box.x-summary.x)).toBeLessThan(1);
    expect(Math.abs(box.x+box.width-summary.x-summary.width)).toBeLessThan(1);
  }
  expect(filters.y-toolbar.y-toolbar.height).toBeGreaterThanOrEqual(12);
  expect(list.y-filters.y-filters.height).toBeGreaterThanOrEqual(12);
  expect(Math.abs(filters.x-list.x)).toBeLessThan(1);
  await listCard.screenshot({path:testInfo.outputPath('cooperation-list-spacing-'+width+'.png'),animations:'disabled'});
  await queue.scrollIntoViewIfNeeded();
  if(width===1440){
    const box=(await queue.boundingBox())!, sixth=(await queue.locator('tbody tr').nth(5).boundingBox())!, seventh=(await queue.locator('tbody tr').nth(6).boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(522);expect(sixth.y+sixth.height).toBeLessThanOrEqual(box.y+box.height+2);expect(seventh.y).toBeGreaterThanOrEqual(box.y+box.height-2);
  }
  const pageY=await page.evaluate(()=>scrollY), headerY=(await queue.locator('thead').boundingBox())!.y;
  await queue.hover();await page.mouse.wheel(0,250);
  await expect.poll(()=>queue.evaluate(node=>node.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(()=>scrollY)).toBe(pageY);
  if(width===1440) expect(Math.abs((await queue.locator('thead').boundingBox())!.y-headerY)).toBeLessThan(1);
  await page.evaluate(()=>{document.body.style.paddingBottom='900px';});
  await queue.evaluate(node=>{node.scrollTop=node.scrollHeight;});await queue.hover();
  const endPageY=await page.evaluate(()=>scrollY);
  await page.waitForTimeout(350);await page.mouse.wheel(0,200);
  await page.waitForTimeout(350);await page.mouse.wheel(0,200);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(endPageY);
  await queue.scrollIntoViewIfNeeded();await queue.evaluate(node=>{node.scrollTop=0;});await queue.hover();
  const startPageY=await page.evaluate(()=>scrollY);
  await page.waitForTimeout(350);await page.mouse.wheel(0,-200);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(startPageY);
  const last=queue.getByRole('button',{name:'Xem nội dung đề nghị 15',exact:true});
  await last.focus();await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Chi tiết đề nghị hợp tác',exact:true});
  await expect(dialog).toBeVisible();await expect(dialog.getByRole('heading',{name:'Hồ sơ hợp tác kiểm thử 15',exact:true})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Tải lịch sử các lần gửi',exact:true})).toBeVisible();
  await expect(dialog.locator('.cooperation-submission-history > p')).toHaveCount(0);
  await expect(dialog.locator('.review-reference-options')).not.toHaveAttribute('open');
  await dialog.getByRole('combobox',{name:'Kết quả xét duyệt',exact:true}).selectOption('REQUEST_INFO');
  await expect(dialog.getByRole('group',{name:'Thông tin cần bổ sung',exact:true})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Lưu kết quả xét duyệt',exact:true})).toBeDisabled();
  expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
  await dialog.screenshot({path:testInfo.outputPath('school-cooperation-review-'+width+'.png')});
  const behindDialog=await page.evaluate(()=>scrollY);
  await dialog.evaluate(node=>{node.scrollTop=node.scrollHeight;});await dialog.hover();
  await page.mouse.wheel(0,200);await page.waitForTimeout(350);
  expect(await page.evaluate(()=>scrollY)).toBe(behindDialog);
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  await page.getByLabel('Tìm kiếm đề nghị hợp tác',{exact:true}).fill('Hồ sơ hợp tác kiểm thử 15');
  await expect(queue.locator('tbody tr')).toHaveCount(1);await expect.poll(()=>queue.evaluate(node=>node.scrollTop)).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});





// Desktop-only regression cases for recruitment deadlines, using synthetic API fixtures.
async function nominationDeadlineFixture(page: Page, initial: string | null | undefined, options: { readonly?: boolean; errorCode?: string; openSlots?: number; eligible?: boolean } = {}) {
  await page.clock.install({ time: new Date('2026-12-27T03:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await session(page, true, false, false);
  const fixture = { deadline: initial, errorCode: options.errorCode, sent: [] as { body: unknown; key?: string }[], errors: [] as string[] };
  page.on('pageerror', error => fixture.errors.push(error.message));
  const secondCoop = { ...cooperation, cooperationId: 'second-deadline-coop', demandId: 'second-deadline-demand' };
  const permissions = ['cooperation:school:review','matching:run:execute','matching:school:detail_read',
    ...(!options.readonly ? ['matching:school:nominate','t5:proposal:manage'] : [])];
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{ role: 'SCHOOL_STAFF', organizationId: school, permissions }] }));
  await page.route('**/api/v1/school/cooperations?*', route => route.fulfill({ json: rows([cooperation, secondCoop]) }));
  await page.route('**/api/v1/school/cooperations/*', route => {
    const second = new URL(route.request().url()).pathname.endsWith('/second-deadline-coop');
    return route.fulfill({ json: { cooperation: second ? secondCoop : cooperation, demand: { ...demand,
      demandId: second ? secondCoop.demandId : demand.demandId, data: { ...demand.data,
        title: second ? 'Z - Nhu cầu còn hạn khác' : 'A - Nhu cầu kiểm thử thời hạn', quantity:15,
        deadline: second ? '2027-01-31T17:00:00Z' : fixture.deadline } } } });
  });
  const run = { matchRunId: 'deadline-run', demandId: demand.demandId, demandVersion: demand.version, criteriaVersion: demand.criteriaVersion,
    criteriaHash:'h',datasetSnapshotId:'ds',profileSnapshotVersion:'v',ruleVersion:'strict-v1',taxonomyVersion:'v1',scoringVersion:'preferred-v1',state:'COMPLETED' };
  const match = { studentUserId:'deadline-student',profileSnapshotId:'snapshot',profileVersion:1,relevantHash:'h',overallStatus:'MATCH',fitScore:100,details:[] };
  await page.route('**/api/v1/matching/evaluate', route => route.fulfill({ json: { audience:'SCHOOL',summary:{run,matched:1,missingData:0,notMatched:0} } }));
  await page.route('**/api/v1/school/matching/runs/*/candidates?*', route => route.fulfill({ json: {
    run,results:rows([match]),annotations:{},reviewedMatchingCount:0,capabilities:{canSearchNames:true,canReviewPreferences:true,canManageAcademics:false},
  } }));
  await page.route('**/api/v1/school/cooperations/*/capacity', route => route.fulfill({ json: {
    quantity:15,placedCount:options.openSlots===0?15:10,activeReservations:0,openForNomination:options.openSlots ?? 5,batchVersion:1,
  } }));
  await page.route('**/api/v1/school/cooperations/*/nomination-candidates?*', route => route.fulfill({ json: {
    candidates: rows([{match,selectable:options.eligible ?? true,reasonCode:options.eligible === false ? 'SCHOOL_APPROVAL_REQUIRED' : null}]),
  } }));
  await page.route('**/api/v1/students/deadline-student/profile?*', route => route.fulfill({ json: {
    studentUserId:'deadline-student',allowedFields:['displayName','studentCode','majorCode','skills'],data:{displayName:'Sinh viên giả lập thời hạn',studentCode:'DEADLINE001',majorCode:'BIO',skills:[]},
  } }));
  await page.route('**/api/v1/matching/runs/*/nominate', route => {
    fixture.sent.push({body:route.request().postDataJSON(),key:route.request().headers()['idempotency-key']});
    return fixture.errorCode ? route.fulfill({status:409,json:{errorCode:fixture.errorCode,message:'Thông báo chung giả lập'}})
      : route.fulfill({status:201,json:{batchVersion:2,items:[{studentUserId:'deadline-student'}]}});
  });
  await page.goto('/school/matching?orgId='+school+'&termId='+term);
  await expect(page.getByRole('combobox',{name:'Nhu cầu đã duyệt',exact:true})).toHaveValue(cooperationId);
  // Let the real application finish its startup timers before freezing the test clock.
  await page.clock.setSystemTime(new Date('2026-12-27T03:00:00Z'));
  await page.clock.pauseAt(new Date('2026-12-27T03:00:01Z'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  return fixture;
}
async function deadlineResults(page: Page) {
  await page.getByRole('button',{name:/^Chạy (lại )?Matching$/}).click();
  await expect(page.locator('.matching-results-table tbody tr')).toHaveCount(1);
  await expect(page.locator('.matching-quota-hint')).toBeVisible();
}
const deadlineCheckbox = (page: Page) => page.getByRole('checkbox',{name:'Chọn sinh viên DEADLINE001',exact:true});
const deadlineButton = (page: Page) => page.getByRole('button',{name:/^Đề cử/});

for (const timezoneId of ['UTC','America/Los_Angeles']) test.describe(`deadline timezone ${timezoneId}`,()=>{
test.use({timezoneId});
test(`nomination deadline expired demand stays readable and shows Vietnam time in ${timezoneId}`,async({page},testInfo)=>{
  const f=await nominationDeadlineFixture(page,'2026-10-03T17:00:00Z');
  await expect(page.locator('.matching-demand-summary')).toContainText('04/10/2026 · 00:00 (giờ Việt Nam)');
  await expect(page.locator('.matching-deadline-notice')).toContainText('Nhu cầu đã hết hạn tuyển');
  await deadlineResults(page);await expect(deadlineCheckbox(page)).toBeDisabled();await expect(deadlineButton(page)).toBeDisabled();
  await expect(page.locator('.matching-quota-hint')).toContainText('Còn 5 / 15 vị trí');
  await expect(deadlineButton(page)).toHaveAttribute('aria-describedby',await page.locator('.matching-deadline-notice').getAttribute('id') as string);
  const actionBox=(await page.locator('.matching-run-meta').boundingBox())!,warningBox=(await page.locator('.matching-deadline-notice').boundingBox())!;
  expect(warningBox.y).toBeGreaterThanOrEqual(actionBox.y+actionBox.height);await expect(page.locator('.matching-demand-summary')).toContainText('Chỉ tiêu 15 vị trí');
  expect(f.sent).toEqual([]);expect(f.errors).toEqual([]);
  if(timezoneId==='UTC')await page.screenshot({path:testInfo.outputPath('EXPIRED_DESKTOP.png'),fullPage:true});
});
});

test('nomination deadline open demand preserves explicit selection versions and idempotency header',async({page},testInfo)=>{
  const f=await nominationDeadlineFixture(page,'2027-01-31T17:00:00Z');await deadlineResults(page);
  await expect(deadlineButton(page)).toBeDisabled();await deadlineCheckbox(page).check();await expect(deadlineButton(page)).toBeEnabled();expect(f.sent).toEqual([]);
  await page.screenshot({path:testInfo.outputPath('OPEN_DESKTOP.png'),fullPage:true});
  await deadlineButton(page).click();await expect.poll(()=>f.sent.length).toBe(1);
  expect(f.sent[0].body).toEqual({studentUserIds:['deadline-student'],expectedDemandVersion:demand.version,expectedCriteriaVersion:demand.criteriaVersion,expectedCooperationVersion:cooperation.version,expectedBatchVersion:1});
  expect(f.sent[0].key).toBeTruthy();await expect(page.getByRole('button',{name:'Mở Đề xuất sinh viên →'})).toBeVisible();expect(f.errors).toEqual([]);
});

test('nomination deadline locks exactly at expiry while the page stays open',async({page})=>{
  const f=await nominationDeadlineFixture(page,'2026-12-27T03:00:11Z');await deadlineResults(page);await deadlineCheckbox(page).check();
  await page.clock.runFor(9999);await expect(deadlineButton(page)).toBeEnabled();
  await page.clock.runFor(1);await expect(deadlineButton(page)).toBeDisabled();await expect(deadlineCheckbox(page)).toBeDisabled();await expect(deadlineCheckbox(page)).toBeChecked();
  await expect(page.locator('.matching-deadline-notice')).toContainText('Nhu cầu đã hết hạn tuyển');expect(f.sent).toEqual([]);expect(f.errors).toEqual([]);
});

for(const event of ['focus','visibilitychange'])test(`nomination deadline rechecks ${event} after a sleeping tab or clock change`,async({page})=>{
  const f=await nominationDeadlineFixture(page,'2026-12-27T03:01:01Z');await deadlineResults(page);await deadlineCheckbox(page).check();
  await page.clock.setSystemTime(new Date('2026-12-27T03:02:00Z'));
  await page.evaluate(type=>type==='focus'?window.dispatchEvent(new Event(type)):document.dispatchEvent(new Event(type)),event);
  await expect(deadlineButton(page)).toBeDisabled();expect(f.sent).toEqual([]);expect(f.errors).toEqual([]);
});

for(const [name,value] of [['missing',undefined],['null',null],['malformed','not-a-date'],['without timezone','2027-01-31T17:00:00']] as const)test(`nomination deadline ${name} blocks nomination and asks to reload`,async({page})=>{
  const f=await nominationDeadlineFixture(page,value);await deadlineResults(page);
  await expect(page.locator('.matching-demand-summary')).toContainText('Hạn tuyển: Chưa xác định');await expect(page.locator('.matching-deadline-notice')).toContainText('Tải lại nhu cầu trước khi đề cử');
  await expect(deadlineButton(page)).toBeDisabled();await expect(deadlineCheckbox(page)).toBeDisabled();expect(f.sent).toEqual([]);expect(f.errors).toEqual([]);
});

test('nomination deadline server rejection gives a specific toast and remains locked until reloading demand',async({page},testInfo)=>{
  const f=await nominationDeadlineFixture(page,'2027-01-31T17:00:00Z',{errorCode:'RESERVATION_EXPIRED'});await deadlineResults(page);await deadlineCheckbox(page).check();await deadlineButton(page).click();
  await expect(page.getByText('Đã hết thời hạn đề cử',{exact:true})).toBeVisible();await expect(page.locator('.matching-deadline-notice')).toContainText('Máy chủ xác nhận thời hạn giữ chỗ đã hết');
  await expect(page.getByText('Máy chủ xác nhận thời hạn giữ chỗ đã hết. Tải lại nhu cầu để kiểm tra hạn tuyển trước khi đề cử tiếp.',{exact:true})).toHaveCount(1);
  await expect(deadlineButton(page)).toBeDisabled();expect(f.sent).toHaveLength(1);
  await page.screenshot({path:testInfo.outputPath('SERVER_REJECTION_DESKTOP.png'),fullPage:true});
  await deadlineResults(page);await expect(deadlineButton(page)).toBeDisabled();expect(f.sent).toHaveLength(1);
  f.errorCode=undefined;await page.getByRole('button',{name:'Tải lại nhu cầu',exact:true}).click();await expect(page.locator('.matching-deadline-notice')).toHaveText('');
  await deadlineResults(page);await deadlineCheckbox(page).check();await expect(deadlineButton(page)).toBeEnabled();expect(f.sent).toHaveLength(1);expect(f.errors).toEqual([]);
});

test('nomination deadline server rejection does not block another demand',async({page})=>{
  const f=await nominationDeadlineFixture(page,'2027-01-31T17:00:00Z',{errorCode:'RESERVATION_EXPIRED'});await deadlineResults(page);await deadlineCheckbox(page).check();await deadlineButton(page).click();
  await expect(deadlineButton(page)).toBeDisabled();await page.getByRole('combobox',{name:'Nhu cầu đã duyệt',exact:true}).selectOption('second-deadline-coop');
  await expect(page.locator('.matching-deadline-notice')).toHaveText('');await deadlineResults(page);await deadlineCheckbox(page).check();await expect(deadlineButton(page)).toBeEnabled();expect(f.sent).toHaveLength(1);expect(f.errors).toEqual([]);
});

for(const openAfterReload of [true,false])test(`nomination deadline demand reload applies ${openAfterReload?'extended':'shortened'} deadline`,async({page})=>{
  const f=await nominationDeadlineFixture(page,openAfterReload?'2026-10-03T17:00:00Z':'2027-01-31T17:00:00Z');await deadlineResults(page);
  f.deadline=openAfterReload?'2027-01-31T17:00:00Z':'2026-10-03T17:00:00Z';await page.getByRole('button',{name:'Tải lại nhu cầu',exact:true}).click();await deadlineResults(page);
  if(openAfterReload){await deadlineCheckbox(page).check();await expect(deadlineButton(page)).toBeEnabled();}else{await expect(deadlineCheckbox(page)).toBeDisabled();await expect(deadlineButton(page)).toBeDisabled();}
  expect(f.sent).toEqual([]);expect(f.errors).toEqual([]);
});

test('nomination deadline does not replace the profile stale error with expiry or retry automatically',async({page})=>{
  const f=await nominationDeadlineFixture(page,'2027-01-31T17:00:00Z',{errorCode:'PROFILE_STALE'});await deadlineResults(page);await deadlineCheckbox(page).check();await deadlineButton(page).click();
  await expect(page.locator('.matching-workspace')).toContainText('Hồ sơ sinh viên đã thay đổi');await expect(deadlineButton(page)).toBeEnabled();await expect(page.locator('.matching-deadline-notice')).toHaveText('');expect(f.sent).toHaveLength(1);expect(f.errors).toEqual([]);
});

for(const reason of ['capacity','eligibility','permission'])test(`nomination deadline open demand keeps the ${reason} guard`,async({page})=>{
  const f=await nominationDeadlineFixture(page,'2027-01-31T17:00:00Z',{openSlots:reason==='capacity'?0:5,eligible:reason!=='eligibility',readonly:reason==='permission'});
  if(reason==='permission'){
    await page.getByRole('button',{name:'Chạy Matching',exact:true}).click();await expect(page.locator('.matching-results-table tbody tr')).toHaveCount(1);await expect(deadlineButton(page)).toHaveCount(0);await expect(deadlineCheckbox(page)).toHaveCount(0);
  }else{await deadlineResults(page);await expect(deadlineCheckbox(page)).toBeDisabled();await expect(deadlineButton(page)).toBeDisabled();}
  expect(f.sent).toEqual([]);expect(f.errors).toEqual([]);
});


for (const kind of ['missing', 'empty']) test(`enterprise needs changes shows explicit guidance for ${kind} school feedback on desktop`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await session(page, false, false, false);
  await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [] }));
  const record = { ...cooperation, state: 'NEEDS_CHANGES' };
  const feedback = kind === 'missing' ? null : {
    reasonCode: 'ADDITIONAL_INFO_REQUIRED', missingFields: [], decisionRef: 'TB-BOSUNG-2027',
  };
  await page.route('**/api/v1/enterprise/cooperations?*', route => route.fulfill({ json: rows([record]) }));
  await page.route('**/api/v1/enterprise/cooperations/' + cooperationId, route => route.fulfill({ json: {
    demand: { ...demand, data: { ...demand.data, description: 'Nội dung vị trí thực tập, không phải nhận xét của trường.' } },
    cooperation: record, feedback,
  } }));
  const writes: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/api/v1/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !isSessionActivity(request)) writes.push(request.url());
  });
  await openEnterpriseCooperations(page);
  await page.getByRole('button', { name: 'Xem nội dung đề nghị 1', exact: true }).click();
  const response = page.getByRole('region', { name: 'Phản hồi nhà trường', exact: true });
  await expect(response).toBeVisible();
  await expect(response.getByRole('heading', { name: 'Yêu cầu bổ sung của nhà trường', exact: true })).toBeVisible();
  await expect(response).toContainText(kind === 'missing' ? 'Chưa có chi tiết yêu cầu bổ sung cho hồ sơ này.' : 'Chưa ghi rõ nội dung cần bổ sung.');
  await expect(response).toContainText('Vui lòng liên hệ nhà trường');
  await expect(response).not.toContainText('Không có');
  await expect(response).not.toContainText('Nội dung vị trí thực tập');
  if (feedback) await expect(response).toContainText(feedback.decisionRef);
  const responseBox = await response.boundingBox();
  const metaBox = await page.locator('.enterprise-coop-meta').boundingBox();
  expect(responseBox!.y + responseBox!.height).toBeLessThanOrEqual(metaBox!.y);
  expect(writes).toEqual([]);
});
