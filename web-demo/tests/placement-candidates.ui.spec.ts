import {captureWorkspaceUi} from './helpers/capture-workspace-ui';
import { test, expect, type Page } from '@playwright/test';
import { cohort, grants, hr, ids, me, mockContextLabels, mockWorkspaceFeatureStatus } from './fixtures/internship';
import { openWorkspacePage } from './helpers/workspace';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', route => route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
  await page.route('**/api/v1/auth/activity', route => route.fulfill({ json: { idleTimeoutSeconds: 1800 } }));
  await mockWorkspaceFeatureStatus(page);
});

// Browser fixtures verify selection/review/retry behavior; server scope/privacy are tested with MySQL separately.
const first = '10000000-0000-4000-8000-000000000001', second = '10000000-0000-4000-8000-000000000002';
const waiting = '10000000-0000-4000-8000-000000000003';
function row(placementId: string, displayName: string, studentCode: string) {
  return { placementId, displayName, studentCode, allowedIdentityFields: ['displayName', 'studentCode'],
    placementState: 'APPROVED', caseState: 'WAITING_START', selectable: true, reasonCode: 'NONE' };
}
async function setup(page: Page, version = cohort.version) {
  await page.clock.install({ time: new Date('2026-11-19T10:00:00Z') });await mockContextLabels(page);
  await page.route('**/api/v1/organization-mandates?*', r => r.fulfill({ json: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } }));
  await page.route('**/api/v1/partner-discovery/eligibility', r => r.fulfill({ json: { eligible: false } }));
  await page.route('**/api/v1/auth/me/navigation-school-scopes', r => r.fulfill({ json: [] }));
  await page.route('**/api/v1/auth/me', r => r.fulfill({ json: me }));
  await page.route('**/api/v1/auth/me/permissions', r => r.fulfill({ json: grants }));
  await page.route('**/api/v1/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } }));
  await page.route('**/api/v1/t3/context-assignments/me', r => r.fulfill({ json: [hr] }));
  await page.route('**/api/v1/t3/cohorts/*/groups?*', r => r.fulfill({ json: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } }));
  await page.route('**/api/v1/t3/cohorts?*', r => r.fulfill({ json: { content: [cohort], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  // The other intake tab is mounted alongside the direct selector, but has no candidates in this fixture.
  await page.route('**/api/v1/t3/cohorts/*/placements/candidates?*', r => r.fulfill({ json: {
    cohortId: ids.cohort, cohortVersion: version, content: [], page: 0, size: 25, totalElements: 0, totalPages: 0,
  } }));
  await page.route('**/api/v1/t3/cohorts/*/placement-candidates?*', r => {
    const p = Number(new URL(r.request().url()).searchParams.get('page'));
    return r.fulfill({ json: { cohortVersion: version, page: p, size: 25, totalElements: 26, totalPages: 2,
      content: p === 0 ? [row(first, 'Sinh viên An', 'SV001'), { ...row(waiting, 'PRIVATE-NAME', 'PRIVATE-CODE'), allowedIdentityFields: [],
        selectable: false, caseState: null, reasonCode: 'WAITING_HANDOFF' }] : [row(second, 'Sinh viên Bình', 'SV002')] } });
  });
  await page.goto('/dang-nhap');await openWorkspacePage(page, 'Đợt thực tập');
  await page.getByLabel('Phân công đang làm việc').selectOption(ids.hr);
  await page.getByLabel('Đợt thực tập', { exact: true }).selectOption(ids.cohort);
}
test('HR selects permitted identities across pages, reviews and submits existing intake contract', async ({ page }) => {
  const requests: { body: unknown; context?: string; key?: string }[] = [];
  await page.route('**/api/v1/t3/cohorts/*/members:batch', r => {
    requests.push({ body: r.request().postDataJSON(), context: r.request().headers()['x-context-assignment-id'], key: r.request().headers()['idempotency-key'] });
    return r.fulfill({ json: { cohortId: ids.cohort, version: cohort.version + 1, items: [first, second].map(placementId => ({ placementId, outcome: 'ADDED', reasonCode: 'NONE' })) } });
  });
  await setup(page);
  await expect(page.getByRole('button', { name: 'Chọn hồ sơ tiếp nhận', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('PRIVATE-NAME')).toHaveCount(0);await expect(page.getByText('PRIVATE-CODE')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /Chưa cấp quyền hiển thị tên/ })).toBeDisabled();
  await page.getByLabel('Tìm theo tên hoặc MSSV', { exact: true }).fill('SV001');
  await page.getByRole('checkbox', { name: /Sinh viên An/ }).check();
  await page.getByRole('button', { name: 'Sau', exact: true }).click();
  await page.getByRole('checkbox', { name: /Sinh viên Bình/ }).check();
  await page.getByRole('button', { name: 'Tiếp nhận 2 sinh viên đã chọn', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Xác nhận danh sách sinh viên' }).getByText(/Sinh viên An/)).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận tiếp nhận 2 sinh viên', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Đã xử lý danh sách tiếp nhận/ })).toBeVisible();
  expect(requests).toHaveLength(1);expect(requests[0].body).toEqual({ expectedVersion: cohort.version, placementIds: [first, second], previewId: null, fileHash: null });
  expect(requests[0].context).toBe(ids.hr);expect(requests[0].key).toBeTruthy();
});
test('an uncertain intake locks editing and retry preserves exact payload and idempotency key', async ({ page }) => {
  const requests: { body: string | null; key?: string }[] = [];
  await page.route('**/api/v1/t3/cohorts/*/members:batch', r => {
    requests.push({ body: r.request().postData(), key: r.request().headers()['idempotency-key'] });
    return requests.length === 1 ? r.fulfill({ status: 503, json: { message: 'Temporary dependency failure' } })
      : r.fulfill({ json: { cohortId: ids.cohort, version: cohort.version + 1, items: [{ placementId: first, outcome: 'ADDED', reasonCode: 'NONE' }] } });
  });
  await setup(page);await page.getByRole('checkbox', { name: /Sinh viên An/ }).check();
  await page.getByRole('button', { name: 'Tiếp nhận 1 sinh viên đã chọn', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận tiếp nhận 1 sinh viên', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Nhập danh sách mã tiếp nhận', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Chọn sinh viên đã được duyệt', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Tải tệp CSV/XLSX', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Quay lại chọn', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Thử lại thao tác vừa gửi', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Đã xử lý danh sách tiếp nhận/ })).toBeVisible();
  expect(requests).toHaveLength(2);expect(requests[1]).toEqual(requests[0]);
});
test('a stale cohort response is not rendered or used to submit a selection', async ({ page }) => {
  await setup(page, cohort.version + 1);
  await expect(page.getByText('Đợt thực tập đã thay đổi. Bấm tải lại đợt để dùng phiên bản mới.', { exact: true })).toBeVisible();
  await expect(page.getByText('Sinh viên An', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Xác nhận tiếp nhận \d+ sinh viên/ })).toHaveCount(0);
});
test('the selection table remains usable on a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });await setup(page);
  await expect(page.getByRole('checkbox', { name: /Sinh viên An/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: '../../checks/placement-candidates-mobile.png', fullPage: true });
});

test('UIUX visual audit of intake selection and review',async({page})=>{test.skip(process.env.UIUX_CAPTURE!=='true','Visual capture opt-in');await setup(page);await expect(page.getByRole('checkbox',{name:/Sinh viên An/})).toBeVisible();await captureWorkspaceUi(page,'NGAY1_CHON_SINH_VIEN');await page.getByRole('checkbox',{name:/Sinh viên An/}).check();await page.getByRole('button',{name:'Tiếp nhận 1 sinh viên đã chọn',exact:true}).click();await captureWorkspaceUi(page,'NGAY1_KIEM_TRA_DANH_SACH');});
