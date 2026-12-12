import {captureWorkspaceUi} from './helpers/capture-workspace-ui';
import { test, expect, type Page } from '@playwright/test';
const self = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222', group = '33333333-3333-4333-8333-333333333333';
const id = '44444444-4444-4444-8444-444444444444';
function local(iso: string) { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
async function fixture(page: Page, options: { enabled?: boolean; organizer?: boolean; uncertain?: boolean; conflict?: boolean; history?: boolean; uninvited?: boolean } = {}) {
  const sends: { path: string; method: string; body: string | null; key: string | undefined }[] = []; let revoked = false, reads = 0;
  let meeting = { id, owner: { ownerType: 'GROUP', ownerId: group }, title: 'Lịch test riêng', startsAt: new Date(Date.now() + 86400000).toISOString(), endsAt: new Date(Date.now() + 88200000).toISOString(), state: 'SCHEDULED', version: 1, scheduleVersion: 1, hostUserId: self, capabilities: options.uninvited ? [] : options.organizer === false ? ['READ', 'RSVP'] : ['READ', 'RESCHEDULE', 'CANCEL', 'RSVP'], mediaEnforcement: 'CONFIRMED', mediaDesiredState: 'ABSENT' };
  const people = [{ userId: self, role: 'HOST', response: null as string | null, scheduleVersion: 1, suggestedStartsAt: null, note: null }, { userId: other, role: 'ATTENDEE', response: null, scheduleVersion: 1, suggestedStartsAt: null, note: null }];
  await page.route('**/api/v1/**', async route => {
    const r = route.request(), url = new URL(r.url()), path = url.pathname.replace('/api/v1', '');
    if (path === '/meetings/status') return route.fulfill({ json: { enabled: options.enabled !== false } });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic-csrf' } });
    if (revoked) return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
    if (path === '/meetings' && r.method() === 'GET') { reads++; if (options.history && url.searchParams.has('cursor')) return route.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } }); return route.fulfill({ json: { content: [meeting], nextCursor: options.history && reads === 1 ? 'old-cursor' : null }, headers: { 'X-Meeting-Organize': options.organizer === false ? 'false' : 'true' } }); }
    if (path === '/meetings/' + id && r.method() === 'GET') return route.fulfill({ json: meeting });
    if (path === '/meetings/' + id + '/participants') return route.fulfill({ json: people });
    if (r.method() !== 'GET') {
      sends.push({ path, method: r.method(), key: r.headers()['idempotency-key'], body: r.postData() });
      if (options.uncertain && sends.length === 1) return route.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } });
      if (options.conflict && sends.length === 1) { meeting = { ...meeting, version: 2 }; return route.fulfill({ status: 409, json: { errorCode: 'VERSION_CONFLICT' } }); }
      const body = r.postDataJSON() as Record<string, unknown>;
      if (path.endsWith('/rsvp')) people[0].response = body.response as string;
      if (path.endsWith('/schedule')) { meeting = { ...meeting, ...body, version: meeting.version + 1, scheduleVersion: meeting.scheduleVersion + 1 }; people.forEach(p => { p.response = null; p.scheduleVersion = meeting.scheduleVersion; }); }
      if (path.endsWith('/cancel')) meeting = { ...meeting, state: 'CANCELLED', capabilities: ['READ'], version: meeting.version + 1 };
      return route.fulfill({ status: path === '/meetings' ? 201 : 200, json: meeting });
    }
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });
  await page.goto('/tests/fixtures/group-meetings.html');
  return { sends, revoke: () => { revoked = true; }, reads: () => reads, meeting: () => meeting };
}
async function open(page: Page) { await page.getByRole('button', { name: 'Mở lịch họp', exact: true }).click(); await expect(page.getByRole('button', { name: /^Lịch test riêng ·/ })).toBeVisible(); }
async function openEditor(page:Page){if(!await page.getByLabel('Tiêu đề cuộc họp',{exact:true}).isVisible())await page.locator('.meeting-create>summary').click();}
async function fill(page: Page) {
  await openEditor(page);
  await page.getByLabel('Tiêu đề cuộc họp', { exact: true }).fill('Họp tuần mới'); await page.getByLabel('Bắt đầu', { exact: true }).fill(local(new Date(Date.now() + 86400000).toISOString())); await page.getByLabel('Kết thúc', { exact: true }).fill(local(new Date(Date.now() + 88200000).toISOString()));
  await page.getByRole('checkbox', { name: 'Thành viên', exact:true }).check();
}
test('feature OFF has no calendar discovery or controls', async ({ page }) => { const api = await fixture(page, { enabled: false }); await expect(page.getByRole('button', { name: 'Mở lịch họp', exact: true })).toHaveCount(0); expect(api.reads()).toBe(0); });
test('organizer creates UTC calendar invitation with one host and actual owner', async ({ page }) => {
  const api = await fixture(page); await open(page); await fill(page); await page.getByRole('button', { name: 'Đặt lịch họp', exact: true }).click(); await expect(page.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible();
  expect(api.sends).toHaveLength(1); const body = JSON.parse(api.sends[0].body!); expect(body.owner).toEqual({ ownerType: 'GROUP', ownerId: group }); expect(body.participants).toEqual([{ userId: self, role: 'HOST' }, { userId: other, role: 'ATTENDEE' }]); expect(Date.parse(body.endsAt) - Date.parse(body.startsAt)).toBe(1800000); expect(api.sends[0].key).toMatch(/^[a-f0-9-]{36}$/);
});
test('uncertain calendar command freezes all edits and retries identical path key and payload', async ({ page }) => {
  const api = await fixture(page, { uncertain: true }); await open(page); await fill(page); await page.getByRole('button', { name: 'Đặt lịch họp', exact: true }).click(); await expect(page.getByRole('button', { name: 'Thử lại thao tác lịch', exact: true })).toBeVisible();
  await expect(page.getByLabel('Tiêu đề cuộc họp', { exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: 'Đóng lịch họp', exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: 'Tải lại lịch họp', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Thử lại thao tác lịch', exact: true }).click(); await expect(page.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible(); expect(api.sends[1]).toEqual(api.sends[0]);
});
test('invited student can propose another time without organizer controls or changing official time', async ({ page }) => {
  const api = await fixture(page, { organizer: false }); await open(page); const before = api.meeting().startsAt; await page.getByRole('button', { name: /^Lịch test riêng ·/ }).click(); await page.getByRole('combobox', { name: 'Phản hồi', exact: true }).selectOption('PROPOSE_TIME'); await page.getByLabel('Giờ đề nghị', { exact: true }).fill(local(new Date(Date.now() + 90000000).toISOString())); await page.getByLabel('Ghi chú phản hồi', { exact: true }).fill('Khung giờ phù hợp'); await page.getByRole('button', { name: 'Gửi phản hồi tham dự', exact: true }).click();
  await expect(page.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible(); expect(api.meeting().startsAt).toBe(before); expect(JSON.parse(api.sends[0].body!)).toMatchObject({ expectedVersion: 1, response: 'PROPOSE_TIME', note: 'Khung giờ phù hợp' }); await expect(page.getByRole('button', { name: 'Đặt lịch họp', exact: true })).toHaveCount(0);
});
test('schedule conflict preserves inputs and explicit refresh obtains the current version', async ({ page }) => {
  const api = await fixture(page, { conflict: true }); await open(page); await page.getByRole('button', { name: /^Lịch test riêng ·/ }).click(); await page.getByRole('button', { name: 'Đổi lịch cuộc họp', exact: true }).click(); await page.getByLabel('Lý do đổi lịch', { exact: true }).fill('Điều chỉnh lịch tuần'); await page.getByLabel('Tiêu đề cuộc họp', { exact: true }).fill('Bản sửa giữ lại'); await page.getByRole('button', { name: 'Lưu lịch thay thế', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Lịch đã thay đổi'); await expect(page.getByLabel('Tiêu đề cuộc họp', { exact: true })).toHaveValue('Bản sửa giữ lại');
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.getByRole('button', { name: 'Quay lại danh sách', exact: true }).click();
  await page.getByRole('button', { name: 'Tải lại lịch', exact: true }).click();
  await page.getByRole('button', { name: /^Lịch test riêng ·/ }).click(); await page.getByRole('button', { name: 'Đổi lịch cuộc họp', exact: true }).click(); await page.getByLabel('Lý do đổi lịch', { exact: true }).fill('Lịch hiện tại'); await page.getByRole('button', { name: 'Lưu lịch thay thế', exact: true }).click(); await expect(page.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible(); expect(JSON.parse(api.sends[1].body!).expectedVersion).toBe(2); expect(api.sends[1].key).not.toBe(api.sends[0].key);
});
test('revocation clears selected details, invitations and unsaved calendar content', async ({ page }) => {
  const api = await fixture(page); await open(page); await page.getByRole('button', { name: /^Lịch test riêng ·/ }).click(); await fill(page); api.revoke(); await page.getByRole('button', { name: 'Đặt lịch họp', exact: true }).click(); await expect(page.getByRole('alert')).toHaveText('Bạn không còn quyền truy cập lịch họp này.'); await expect(page.getByLabel('Tiêu đề cuộc họp', { exact: true })).toHaveCount(0); await expect(page.getByRole('region', { name: 'Chi tiết lịch họp' })).toHaveCount(0);
});
test('expired calendar cursor reloads a fresh snapshot and leaves the draft intact', async ({ page }) => {
  const api = await fixture(page, { history: true }); await open(page); await openEditor(page); await page.getByLabel('Tiêu đề cuộc họp', { exact: true }).fill('Bản nháp lịch'); await page.getByRole('button', { name: 'Xem thêm lịch họp', exact: true }).click(); await expect(page.getByRole('button', { name: 'Xem thêm lịch họp', exact: true })).toHaveCount(0); await expect(page.getByLabel('Tiêu đề cuộc họp', { exact: true })).toHaveValue('Bản nháp lịch'); expect(api.reads()).toBe(3);
});
test('calendar create and RSVP fit a mobile viewport', async ({ page }) => { await page.setViewportSize({ width: 390, height: 844 }); await fixture(page); await open(page); await fill(page); await expect(page.getByRole('button', { name: 'Đặt lịch họp', exact: true })).toBeEnabled(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); });
test('owner calendar metadata does not permit opening invitations without a current invite', async ({ page }) => { await fixture(page, { uninvited: true }); await open(page); await expect(page.getByRole('button', { name: /^Lịch test riêng ·/ })).toBeDisabled(); await expect(page.getByRole('region', { name: 'Chi tiết lịch họp' })).toHaveCount(0); });
test('changing the calendar range discards its old cursor and requires a fresh load', async ({ page }) => { const api = await fixture(page, { history: true }); await open(page); await page.getByLabel('Từ ngày', { exact: true }).fill(new Date().toISOString().slice(0, 10)); await expect(page.getByRole('button', { name: 'Xem thêm lịch họp', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: /^Lịch test riêng ·/ })).toHaveCount(0); await page.getByRole('button', { name: 'Tải lại lịch họp', exact: true }).click(); await expect(page.getByRole('button', { name: /^Lịch test riêng ·/ })).toBeVisible(); expect(api.reads()).toBe(2); });

test('UIUX visual audit of scheduling and invitation response',async({page})=>{test.skip(process.env.UIUX_CAPTURE!=='true','Visual capture opt-in');await fixture(page);await open(page);await fill(page);await page.getByRole('button',{name:/^Lịch test riêng ·/}).click();await captureWorkspaceUi(page,'NGAY3_LICH_VA_RSVP');});

test('calendar editor is optional and keeps its draft when collapsed',async({page})=>{await fixture(page);await open(page);await expect(page.getByLabel('Tiêu đề cuộc họp',{exact:true})).not.toBeVisible();await fill(page);await page.locator('.meeting-create>summary').click();await expect(page.getByLabel('Tiêu đề cuộc họp',{exact:true})).not.toBeVisible();await page.locator('.meeting-create>summary').click();await expect(page.getByLabel('Tiêu đề cuộc họp',{exact:true})).toHaveValue('Họp tuần mới');});
test('cancel is deliberate and Enter in the reason never submits before confirmation',async({page})=>{const f=await fixture(page);await open(page);await page.getByRole('button',{name:/^Lịch test riêng ·/}).click();await page.getByRole('button',{name:'Hủy cuộc họp',exact:true}).click();await page.getByLabel('Căn cứ hủy',{exact:true}).fill('Reviewed change of plan');await page.getByLabel('Căn cứ hủy',{exact:true}).press('Enter');expect(f.sends).toHaveLength(0);await page.getByRole('button',{name:'Xác nhận hủy lịch',exact:true}).click();expect(f.sends).toHaveLength(0);await page.getByRole('dialog').getByRole('button',{name:'Xác nhận hủy lịch',exact:true}).click();await expect.poll(()=>f.sends.length).toBe(1);expect(f.sends[0].path).toContain('/cancel');});
