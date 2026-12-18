import { fillMeetingTime } from './helpers/meeting-time';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
test.skip(!process.env.MEETING_E2E, 'Requires isolated Java calendar harness');
const env = (key: string) => process.env['MEETING_' + key]!;
test.use({ actionTimeout: 15_000 });
const local = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
async function login(context: BrowserContext, who: string) {
  const csrf = await (await context.request.get('/api/v1/auth/csrf')).json() as { headerName: string; token: string };
  expect((await context.request.post('/api/v1/auth/login', { headers: { [csrf.headerName]: csrf.token }, data: { email: env(who + '_EMAIL'), password: env('PASSWORD') } })).status()).toBe(200);
}
async function open(page: Page, who: 'HR' | 'STUDENT') {
  await page.goto('/tests/fixtures/group-meetings.html?' + new URLSearchParams({ group: env('GROUP'), self: env(who + '_ID'), other: env(who === 'HR' ? 'STUDENT_ID' : 'HR_ID') })); await page.getByRole('button', { name: 'Mở lịch họp', exact: true }).click();
}
test('two sessions create, RSVP, reload, reschedule, RSVP again and cancel a persisted group meeting', async ({ browser, baseURL }) => {
  test.setTimeout(120000); const hr = await browser.newContext({ baseURL }), student = await browser.newContext({ baseURL });
  try {
    await login(hr, 'HR'); await login(student, 'STUDENT'); const hp = await hr.newPage(), sp = await student.newPage(); await open(hp, 'HR');
    await hp.getByRole('button',{name:'+ Tạo cuộc họp',exact:true}).click();await hp.getByLabel('Tiêu đề cuộc họp', { exact: true }).fill('Calendar API round trip'); await fillMeetingTime(hp, local(new Date(Date.now() + 7200000)), local(new Date(Date.now() + 9000000)));
    const invitees = hp.locator('.mt-invite-block').getByRole('checkbox', { checked: true });
    await expect(invitees).toHaveCount(2);
    const created = hp.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/meetings'));
    await hp.getByRole('button', { name: 'Đặt lịch họp', exact: true }).click();
    expect((await created).postDataJSON().participants).toEqual(expect.arrayContaining([
      { userId: env('HR_ID'), role: 'HOST' }, { userId: env('STUDENT_ID'), role: 'ATTENDEE' },
    ]));
    await expect(hp.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible();
    await open(sp, 'STUDENT'); await sp.getByRole('button', { name: /^Calendar API round trip ·/ }).click(); await expect(sp.getByRole('button', { name: 'Đặt lịch họp', exact: true })).toHaveCount(0); await sp.getByRole('button', { name: 'Gửi phản hồi tham dự', exact: true }).click(); await expect(sp.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible();
    await hp.reload(); await hp.getByRole('button', { name: 'Mở lịch họp', exact: true }).click(); await hp.getByRole('button', { name: /^Calendar API round trip ·/ }).click(); await hp.getByRole('button', { name: 'Mở rộng danh sách người tham dự' }).click(); await expect(hp.getByText('Người dự · Tham dự', { exact: true })).toBeVisible();
    await hp.getByRole('button', { name: 'Đổi lịch cuộc họp', exact: true }).click(); await hp.getByLabel('Lý do đổi lịch', { exact: true }).fill('Update official calendar'); await fillMeetingTime(hp, local(new Date(Date.now() + 10800000)), local(new Date(Date.now() + 12600000))); await hp.getByRole('button', { name: 'Lưu lịch thay thế', exact: true }).click(); await expect(hp.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible();
    await sp.reload(); await sp.getByRole('button', { name: 'Mở lịch họp', exact: true }).click(); await sp.getByRole('button', { name: /^Calendar API round trip ·/ }).click(); await expect(sp.getByRole('definition').filter({hasText:'Chưa phản hồi'})).toBeVisible(); await sp.getByRole('button', { name: 'Gửi phản hồi tham dự', exact: true }).click(); await expect(sp.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible();
    await hp.getByRole('button', { name: 'Tải lại lịch', exact: true }).click(); await hp.getByRole('button', { name: /^Calendar API round trip ·/ }).click(); await hp.getByRole('button', { name: 'Hủy cuộc họp', exact: true }).click();await hp.getByLabel('Căn cứ hủy', { exact: true }).fill('Calendar browser review'); await hp.getByRole('group', { name: 'Hủy cuộc họp', exact: true }).getByRole('button', { name: 'Xác nhận hủy lịch', exact: true }).click();await hp.getByRole('dialog').getByRole('button',{name:'Xác nhận hủy lịch',exact:true}).click(); await expect(hp.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible();
    await sp.reload(); await sp.getByRole('button', { name: 'Mở lịch họp', exact: true }).click(); await sp.getByRole('tab', { name: /^Đã hủy/ }).click(); await sp.getByRole('button', { name: /^Calendar API round trip ·/ }).click(); await expect(sp.getByRole('button', { name: 'Gửi phản hồi tham dự', exact: true })).toHaveCount(0); await expect(sp.getByRole('button', { name: 'Hủy lịch họp', exact: true })).toHaveCount(0);
  } finally { await hr.close(); await student.close(); }
});
