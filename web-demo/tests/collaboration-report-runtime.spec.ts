import { test, expect, type BrowserContext, type Page } from '@playwright/test';

test.skip(!process.env.REPORT_CHAT_E2E, 'Requires isolated collaboration report backend harness');
const env = (key: string) => process.env['REPORT_CHAT_' + key]!;
async function signIn(context: BrowserContext, email: string) {
  const csrf = await (await context.request.get('/api/v1/auth/csrf')).json() as { headerName: string; token: string };
  expect((await context.request.post('/api/v1/auth/login', { headers: { [csrf.headerName]: csrf.token }, data: { email, password: env('PASSWORD') } })).status()).toBe(200);
}
async function open(page: Page, user: 'STUDENT' | 'HR' | 'PEER') {
  await page.goto('/tests/fixtures/weekly-report-share.html?' + new URLSearchParams({ caseId: env('CASE'), userId: env(user + '_ID'), groupId: env('GROUP'), chat: 'true', ...(user === 'HR' ? { contextId: env('HR_CONTEXT') } : {}) }));
  await page.getByRole('button', { name: 'Mở trao đổi', exact: true }).click(); await expect(page.getByLabel('Nội dung tin nhắn', { exact: true })).toBeVisible();
}

test('owner shares report without a task, peer cannot read content and case move removes old group links', async ({ browser, baseURL }) => {
  test.setTimeout(120000);
  const owner = await browser.newContext({ baseURL }), hr = await browser.newContext({ baseURL }), peer = await browser.newContext({ baseURL });
  try {
    await signIn(owner, env('STUDENT_EMAIL')); await signIn(hr, env('HR_EMAIL')); await signIn(peer, env('PEER_EMAIL'));
    const op = await owner.newPage(), hp = await hr.newPage(), pp = await peer.newPage(); await open(op, 'STUDENT'); await open(hp, 'HR'); await open(pp, 'PEER');
    await op.getByRole('combobox', { name: 'Hồ sơ thực tập', exact: true }).selectOption(env('CASE')); await op.getByRole('button', { name: /^Tuần / }).click();
    await op.getByRole('button', { name: 'Chia sẻ báo cáo vào nhóm', exact: true }).click();
    const recipient = op.getByLabel('Nhóm nhận báo cáo', { exact: true });
    const share = op.getByRole('button', { name: 'Gửi liên kết báo cáo', exact: true });
    await expect(recipient).toHaveValue(env('GROUP'));
    await expect(share).toBeEnabled();
    await recipient.selectOption(env('GROUP'));
    await expect(share).toBeEnabled();
    await share.click(); await expect(op.getByText(/^Đã chia sẻ liên kết báo cáo/)).toBeVisible();
    await hp.getByRole('button', { name: 'Xem báo cáo liên quan', exact: true }).click(); await expect(hp.locator('.chat-messages').getByText('Private report source for owner only', { exact: true })).toBeVisible();
    await pp.getByRole('button', { name: 'Xem báo cáo liên quan', exact: true }).click(); await expect(pp.locator('.chat-messages').getByText('Không còn quyền xem hoặc nội dung đã chuyển phạm vi.', { exact: true })).toBeVisible(); await expect(pp.getByText('Private report source for owner only', { exact: true })).toHaveCount(0);
    const peerHistory = await (await peer.request.get(`/api/v1/collaboration/conversations/${env('ROOM')}/messages`)).json() as { content: { resourceRef: unknown; text: string }[] };
    expect(peerHistory.content).toHaveLength(1); expect(JSON.stringify(peerHistory)).not.toContain('Private report source for owner only');
    await hp.reload(); await hp.getByRole('button', { name: 'Mở trao đổi', exact: true }).click(); await expect(hp.getByRole('button', { name: 'Xem báo cáo liên quan', exact: true })).toBeVisible();
    const headers = { 'X-Context-Assignment-Id': env('HR_CONTEXT') };
    const groups = await (await hr.request.get(`/api/v1/t3/cohorts/${env('COHORT')}/groups?size=100`, { headers })).json() as { content: { groupId: string; version: number }[] };
    const currentCase = await (await hr.request.get(`/api/v1/t3/cases/${env('CASE')}`, { headers })).json() as { version: number };
    const csrf = await (await hr.request.get('/api/v1/auth/csrf')).json() as { headerName: string; token: string };
    const move = await hr.request.post(`/api/v1/t3/groups/${env('GROUP')}/members:move`, { headers: { ...headers, [csrf.headerName]: csrf.token, 'Idempotency-Key': crypto.randomUUID() }, data: { caseId: env('CASE'), toGroupId: env('TARGET_GROUP'), expectedCaseVersion: currentCase.version, expectedFromGroupVersion: groups.content.find(group => group.groupId === env('GROUP'))!.version, expectedToGroupVersion: groups.content.find(group => group.groupId === env('TARGET_GROUP'))!.version, reasonCode: 'REPORT_CHAT_SCOPE_TEST' } });
    expect(move.status(), await move.text()).toBe(200);
    await expect(hp.getByRole('button', { name: 'Xem báo cáo liên quan', exact: true })).toHaveCount(0); await expect(pp.getByRole('button', { name: 'Xem báo cáo liên quan', exact: true })).toHaveCount(0);
    const movedHistory = await (await hr.request.get(`/api/v1/collaboration/conversations/${env('ROOM')}/messages`)).json() as { content: { resourceRef: unknown }[] }; expect(movedHistory.content[0].resourceRef).toBeNull();
    await expect(op.getByLabel('Nội dung tin nhắn', { exact: true })).toHaveCount(0);
  } finally { await owner.close(); await hr.close(); await peer.close(); }
});
