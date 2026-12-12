import {captureWorkspaceUi} from './helpers/capture-workspace-ui';
import { test, expect, type Page } from '@playwright/test';

const caseId = '11111111-1111-4111-8111-111111111111', reportId = '22222222-2222-4222-8222-222222222222';
const groupId = '33333333-3333-4333-8333-333333333333', roomId = '44444444-4444-4444-8444-444444444444';
const source = 'PRIVATE REPORT BODY MUST STAY IN THE OWNER API';
async function fixture(page: Page, options: { enabled?: boolean; uncertain?: boolean; wrongGroup?: boolean; readOnly?: boolean; emptyFirst?: boolean } = {}) {
  const sends: { path: string; key: string | undefined; body: string | null }[] = [];
  let ownerAllowed = true, groupsReads = 0;
  const report = { reportId, caseId, weekStart: '2026-11-30', revisionNo: 2, version: 3, state: 'SUBMITTED', completedWork: source, difficulties: '', nextPlan: 'private plan', evidenceFileIds: [], dueAt: '2026-12-07T16:59:59Z', submittedAt: '2026-12-05T00:00:00Z', reviewedAt: null, lateFlag: false };
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1', '');
    if (path === '/collaboration/status') return route.fulfill({ json: { enabled: options.enabled !== false } });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic-csrf' } });
    if (path === '/t3/reports') return route.fulfill({ json: { content: [report], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
    if (path === '/t3/reports/' + reportId) return ownerAllowed ? route.fulfill({ json: url.searchParams.has('revisionNo') ? { ...report, revisionNo: 1, version: 2 } : report }) : route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
    if (path === '/collaboration/groups') { groupsReads++; return route.fulfill({ json: options.emptyFirst && !url.searchParams.has('cursor') ? { content: [], nextCursor: 'next-groups' } : { content: [{ id: groupId, label: 'G-1' }], nextCursor: null } }); }
    if (path === '/collaboration/conversations') return route.fulfill({ json: { id: roomId, capabilities: options.readOnly ? ['READ'] : ['READ', 'SEND_TEXT'] } });
    if (path === `/collaboration/conversations/${roomId}/messages`) {
      sends.push({ path, key: request.headers()['idempotency-key'], body: request.postData() });
      if (options.uncertain && sends.length === 1) return route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } });
      if (options.wrongGroup) return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
      return route.fulfill({ status: 201, json: { ...request.postDataJSON(), id: 'saved-message' } });
    }
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/tests/fixtures/weekly-report-share.html');
  await page.getByRole('combobox', { name: 'Hồ sơ thực tập', exact: true }).selectOption(caseId);
  await page.getByRole('button', { name: /^Tuần (?:từ )?30\/11\/2026/ }).click(); await expect(page.getByText(source, { exact: true })).toBeVisible();
  return { sends, groupReads: () => groupsReads, revoke: () => { ownerAllowed = false; } };
}

test('owner report flow shares only a reference, without requiring an existing task', async ({ page }) => {
  const api = await fixture(page); await page.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true }).click();
  await page.getByRole('button', { name: 'Gửi liên kết báo cáo', exact: true }).click(); await expect(page.getByText(/^Đã chia sẻ liên kết báo cáo/)).toBeVisible();
  expect(api.sends).toHaveLength(1); expect(JSON.parse(api.sends[0].body!)).toMatchObject({ text: 'Báo cáo tuần 2026-11-30', resourceRef: { resourceType: 'WEEKLY_REPORT', resourceId: reportId }, fileIds: [] });
  expect(api.sends[0].body).not.toContain(source); expect(api.sends[0].body).not.toContain('private plan');
});

test('uncertain report sharing freezes the destination and retries the exact operation', async ({ page }) => {
  const api = await fixture(page, { uncertain: true });
  await page.getByText('Tìm hồ sơ chưa có nhiệm vụ', { exact: true }).click(); await page.getByLabel('Mã hồ sơ thực tập', { exact: true }).fill(caseId);
  await page.getByLabel('Thứ Hai bắt đầu tuần', { exact: true }).fill('2026-12-07');
  await page.getByLabel('Việc đã làm', { exact: true }).fill('Prepared new report'); await page.getByLabel('Kế hoạch tiếp theo', { exact: true }).fill('Next week');
  await expect(page.getByRole('button', { name: 'Tạo bản nháp báo cáo', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true }).click(); await page.getByRole('button', { name: 'Gửi liên kết báo cáo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thử chia sẻ lại', exact: true })).toBeVisible(); await expect(page.getByLabel('Nhóm nhận báo cáo', { exact: true })).toBeDisabled(); await expect(page.getByLabel('Lời nhắn kèm báo cáo')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Tải phiên bản báo cáo hiện tại', exact: true })).toBeDisabled(); await expect(page.getByRole('combobox', { name: 'Phiên bản báo cáo', exact: true })).toBeDisabled();
  const parentControls = [page.getByRole('combobox', { name: 'Hồ sơ thực tập', exact: true }), page.getByLabel('Mã hồ sơ thực tập', { exact: true }),
    page.getByRole('button', { name: 'Xác nhận hồ sơ', exact: true }), page.getByRole('button', { name: /^Tuần (?:từ )?30\/11\/2026/ }),
    page.getByRole('button', { name: 'Tải danh sách báo cáo', exact: true }), page.getByLabel('Thứ Hai bắt đầu tuần', { exact: true }),
    page.getByRole('textbox', { name: 'Việc đã làm', exact: true }), page.getByRole('button', { name: 'Tạo bản nháp báo cáo', exact: true })];
  for (const control of parentControls) await expect(control).toBeDisabled();
  await page.getByRole('button', { name: 'Thử chia sẻ lại', exact: true }).click(); await expect(page.getByText(/^Đã chia sẻ liên kết báo cáo/)).toBeVisible(); expect(api.sends).toHaveLength(2); expect(api.sends[1]).toEqual(api.sends[0]);
  for (const control of parentControls) await expect(control).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Tải phiên bản báo cáo hiện tại', exact: true })).toBeEnabled(); await expect(page.getByRole('combobox', { name: 'Phiên bản báo cáo', exact: true })).toBeEnabled();
});

test('revoked report access closes owner content before posting the link', async ({ page }) => {
  const api = await fixture(page); await page.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true }).click(); await expect(page.getByRole('button', { name: 'Gửi liên kết báo cáo', exact: true })).toBeEnabled(); api.revoke();
  await page.getByRole('button', { name: 'Gửi liên kết báo cáo', exact: true }).click(); await expect(page.getByText('Quyền xem báo cáo đã thay đổi. Nội dung đã được đóng.', { exact: true })).toBeVisible(); await expect(page.getByText(source, { exact: true })).toHaveCount(0); expect(api.sends).toHaveLength(0);
});

test('read-only rooms and historical revisions cannot start report sharing', async ({ page }) => {
  const api = await fixture(page, { readOnly: true }); await page.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true }).click(); await expect(page.getByText('Nhóm đang ở chế độ chỉ đọc.', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Gửi liên kết báo cáo', exact: true })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Phiên bản báo cáo', exact: true }).selectOption('1'); await expect(page.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true })).toHaveCount(0); expect(api.sends).toHaveLength(0);
});

test('feature OFF hides sharing and makes no group discovery request', async ({ page }) => {
  const api = await fixture(page, { enabled: false }); await expect(page.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true })).toHaveCount(0); expect(api.groupReads()).toBe(0);
});

test('empty filtered group pages can continue and a moved report explains the rejected destination', async ({ page }) => {
  const api = await fixture(page, { emptyFirst: true, wrongGroup: true }); await page.setViewportSize({ width: 390, height: 844 }); await page.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true }).click();
  await page.getByRole('button', { name: 'Xem thêm nhóm nhận báo cáo', exact: true }).click(); await page.getByRole('button', { name: 'Gửi liên kết báo cáo', exact: true }).click();
  await expect(page.getByText('Nhóm không chứa hồ sơ của báo cáo hoặc quyền đã thay đổi. Hãy tải lại nhóm và chọn lại.', { exact: true })).toBeVisible(); expect(api.sends).toHaveLength(1); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('UIUX visual audit of weekly report sharing',async({page})=>{test.skip(process.env.UIUX_CAPTURE!=='true','Visual capture opt-in');await fixture(page);await page.getByRole('button',{name:'Chia sẻ báo cáo vào nhóm',exact:true}).click();await expect(page.getByRole('button',{name:'Gửi liên kết báo cáo',exact:true})).toBeEnabled();await captureWorkspaceUi(page,'NGAY2_CHIA_SE_BAO_CAO');});
