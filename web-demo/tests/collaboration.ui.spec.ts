import {captureWorkspaceUi} from './helpers/capture-workspace-ui';
import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.route('**/api/v1/notification-center/status', r => r.fulfill({json:{enabled:false,automaticEmail:false,digestMinutes:15}}));
});

const self = '11111111-1111-4111-8111-111111111111', peer = '22222222-2222-4222-8222-222222222222';
const roomId = '44444444-4444-4444-8444-444444444444';
const parentId = '55555555-5555-4555-8555-555555555555';
const source = '<img src=x onerror="window.chatInjected=true">';
async function emitChatUpdate(page: Page) {
  await page.evaluate(() => (window as unknown as { emitCollaboration: (type: string) => void }).emitCollaboration('RESYNC_REQUIRED'));
}
async function fixture(page: Page, options: { uncertain?: boolean; enabled?: boolean; files?: boolean; historyCursor?: string; discover?: boolean; groupCursor?: string; inboxCursor?: string; viewerName?: string } = {}) {
  let allowed = true, version = 1, unread = 1;
  const sends: { key: string | undefined; body: string | null }[] = [], reads: unknown[] = [];
  const messages = [{ id: parentId, sequence: 1, clientMessageId: parentId, senderId: peer, senderLabel: null, text: source,
    createdAt: '2026-12-04T09:00:00Z', replyToMessageId: null as string | null, mentionUserIds: [] as string[] }];
  await page.addInitScript(() => {
    const streams: EventTarget[] = [];
    class FixtureStream extends EventTarget {
      onopen: ((e: Event) => void) | null = null; onerror: ((e: Event) => void) | null = null;
      constructor() { super(); streams.push(this); }
      close() { const index = streams.indexOf(this); if (index >= 0) streams.splice(index, 1); }
    }
    Object.defineProperty(window, 'EventSource', { value: FixtureStream });
    Object.defineProperty(window, 'emitCollaboration', { value: (type: string) => streams.forEach(s => s.dispatchEvent(new MessageEvent(type, { data: '{}' }))) });
  });
  const room = () => ({ id: roomId, state: 'OPEN', version, latestSequence: messages.length, lastReadSequence: unread ? 0 : messages.length,
    readCursorVersion: unread ? 0 : 1, unreadCount: unread, capabilities: ['READ','SEND_TEXT','REPLY','MENTION', ...(options.files ? ['SEND_FILE'] : [])] });
  await page.route('**/api/v1/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } }));
  await page.route('**/api/v1/collaboration/status', r => r.fulfill({ json: { enabled: options.enabled !== false } }));
  await page.route('**/api/v1/collaboration/groups', r => r.fulfill({ json: { content: [{ id: '33333333-3333-4333-8333-333333333333', label: 'GROUP-1' }], nextCursor: options.groupCursor || null } }));
  await page.route('**/api/v1/collaboration/conversations?*', r => allowed ? r.fulfill({ json: room() }) : r.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/members`, r => r.fulfill({ json: { content: [self,peer].map(userId => ({ userId, displayLabel: null, canMention: true })), nextCursor: null } }));
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages`, r => {
    if (r.request().method() === 'GET') return r.fulfill({ json: { content: [...messages].reverse(), nextCursor: options.historyCursor || null } });
    sends.push({ key: r.request().headers()['idempotency-key'], body: r.request().postData() });
    if (options.uncertain && sends.length === 1) return r.fulfill({ status: 503, json: { errorCode: 'DEPENDENCY_UNAVAILABLE' } });
    const body = r.request().postDataJSON();
    const next = { ...body, id: '66666666-6666-4666-8666-666666666666', senderId: self, senderLabel: null, sequence: 2, createdAt: '2026-12-04T09:01:00Z' };
    if (!messages.some(m => m.id === next.id)) { messages.push(next); version++; }
    return r.fulfill({ status: 201, json: next });
  });
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/read-cursor`, r => { reads.push(r.request().postDataJSON()); unread = 0; return r.fulfill({ json: room() }); });
  await page.route('**/api/v1/notifications', r => r.fulfill({ json: { content: [], nextCursor: options.inboxCursor || null } }));
  const params = new URLSearchParams();
  if (options.discover) params.set('discover', '1');
  if (options.viewerName) params.set('viewerName', options.viewerName);
  await page.goto('/tests/fixtures/collaboration.html?' + params);
  if (options.enabled !== false) { await page.getByRole('button', { name: 'Mở trao đổi', exact: true }).click(); await expect(page.getByText(source, { exact: true })).toBeVisible(); }
  return { sends, reads, revoke: () => { allowed = false; }, incoming: () => { unread++; version++; messages.push({ ...messages[0], id: '66666666-6666-4666-8666-666666666666', sequence: 2, text: 'Tin vừa đến qua SSE' }); } };
}

test('plain text, reply/mention and explicit own read cursor use the persisted API shapes', async ({ page }) => {
  const api = await fixture(page);
  await expect(page.locator('.chat-messages img')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { chatInjected?: boolean }).chatInjected)).toBeUndefined();
  const reply = page.getByRole('button', { name: 'Phản hồi', exact: true });
  await expect(reply).toHaveCSS('opacity', '0');
  await page.locator('.chat-message-bubble').hover();
  await expect(reply).toHaveCSS('opacity', '1');
  await page.mouse.move(0, 0);
  await expect(reply).toHaveCSS('opacity', '0');
  await reply.focus();
  await expect(reply).toHaveCSS('opacity', '1');
  await reply.press('Enter');
  await expect(page.getByLabel('Nội dung tin nhắn')).toBeFocused();
  await page.getByLabel('Nội dung tin nhắn').fill('Đã xem yêu cầu. ');
  await page.getByRole('button', { name: 'Chèn @', exact: true }).click();
  await page.getByRole('option', { name: 'Thành viên 2', exact: true }).click();
  await page.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
  await expect(page.locator('.chat-messages').getByText('Đã xem yêu cầu. @Thành viên 2', { exact: true })).toBeVisible();
  const feedback = await page.evaluate(async () => {
    const modulePath = '/src/ui/operationFeedback.ts';
    const { operationFeedbackStore } = await import(modulePath);
    return operationFeedbackStore.getSnapshot();
  });
  expect(feedback).toEqual([]);
  await page.getByRole('button', { name: 'Đến tin nhắn gốc' }).click();
  await expect(page.locator('.chat-messages > .chat-message').first()).toBeFocused();
  await expect.poll(() => api.sends.length).toBe(1);
  expect(api.sends).toHaveLength(1); expect(JSON.parse(api.sends[0].body!)).toMatchObject({ text: `Đã xem yêu cầu. @{${peer}} `, fileIds: [], resourceRef: null, replyToMessageId: parentId, mentionUserIds: [peer] });
  await expect(page.getByRole('button', { name: 'Đánh dấu đã đọc', exact: true })).toHaveCount(0);
  await expect(page.getByText(/\d+ tin chưa đọc/)).toHaveCount(0);
  expect(api.reads[0]).toEqual({ expectedVersion: 0, throughSequence: 1 });
});
test('uncertain send freezes editing and retries the exact intent and key', async ({ page }) => {
  const api = await fixture(page, { uncertain: true });
  await page.getByLabel('Nội dung tin nhắn').fill('Giữ đúng ý định gửi'); await page.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thử gửi lại', exact: true })).toBeVisible();
  await expect(page.getByLabel('Nội dung tin nhắn')).toHaveAttribute('readonly', '');
  await page.getByRole('button', { name: 'Thử gửi lại', exact: true }).click(); await expect(page.getByText('Giữ đúng ý định gửi', { exact: true })).toBeVisible();
  expect(api.sends).toHaveLength(2); expect(api.sends[1]).toEqual(api.sends[0]); await expect(page.locator('.chat-messages > .chat-message')).toHaveCount(2);
});
test('inline mention uses the authorized label and read status uses the server receipt', async ({ page }) => {
  const api = await fixture(page);
  const label = 'Nguyễn Minh Anh';
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/members`, route => route.fulfill({ json: {
    content: [{ userId: peer, displayLabel: label, canMention: true }], nextCursor: null,
  } }));
  await emitChatUpdate(page);
  await page.getByRole('button', { name: 'Thông tin cuộc trò chuyện', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Danh sách thành viên trong cuộc trò chuyện' })).toContainText(label);
  const input = page.getByLabel('Nội dung tin nhắn');
  await input.fill('Chào @nguyen');
  await expect(page.getByRole('option', { name: label })).toBeVisible();
  await input.press('Enter');
  await expect(input).toHaveValue(`Chào @${label} `);
  await input.press('Enter');
  await expect(page.locator('.chat-messages').getByText(`Chào @${label}`, { exact: true })).toBeVisible();
  await expect.poll(() => api.sends.length).toBe(1);
  expect(JSON.parse(api.sends[0].body!)).toMatchObject({ text: `Chào @{${peer}} `, mentionUserIds: [peer] });
  await expect(page.getByText('Đã gửi', { exact: true })).toBeVisible();
  await page.route('**/api/v1/collaboration/conversations?*', route => route.fulfill({
    headers: { 'X-Group-Peer-Read-Through': '2' },
    json: { id: roomId, state: 'OPEN', version: 2, latestSequence: 2, lastReadSequence: 0, readCursorVersion: 0, unreadCount: 1, capabilities: ['READ','SEND_TEXT','REPLY','MENTION'] },
  }));
  await expect(async () => {
    await emitChatUpdate(page);
    await expect(page.getByText('Đã xem', { exact: true })).toBeVisible({ timeout: 700 });
  }).toPass();
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages/*/readers`, route =>
    route.fulfill({ json: [{ userId: peer, displayLabel: label }] }));
  const ownMessage = page.locator('.chat-message.chat-own');
  await ownMessage.hover();
  await ownMessage.getByRole('button', { name: 'Thao tác tin nhắn', exact: true }).click();
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).click();
  const details = page.getByRole('dialog', { name: 'Thông tin tin nhắn' });
  await expect(details.getByRole('heading', { name: 'Đã xem (1)' })).toBeVisible();
  await expect(details.getByRole('listitem')).toContainText(label);
  await details.getByRole('button', { name: 'Đóng thông tin tin nhắn' }).click();
  await expect(details).toHaveCount(0);
});
test('student sees staff roles and pinned content while only retaining recall for their own messages', async ({ page }) => {
  await fixture(page);
  const hr = { id: parentId, sequence: 1, senderId: peer, senderLabel: 'Lê Ngọc Mai',
    senderStaffRoles: ['HR'], text: 'Lịch họp tuần này', createdAt: '2026-12-04T09:00:00Z', fileIds: [], mentionUserIds: [] };
  const own = { ...hr, id: roomId, sequence: 2, senderId: self, senderLabel: 'Lý Gia Hương', senderStaffRoles: [], text: 'Em đã xem lịch họp.' };
  await page.route('**/api/v1/collaboration/conversations?*', route => route.fulfill({ json: {
    id: roomId, state: 'OPEN', version: 2, latestSequence: 2, lastReadSequence: 2, readCursorVersion: 1,
    unreadCount: 0, capabilities: ['READ','SEND_TEXT','REPLY','RECALL_OWN_MESSAGE'], pinnedMessage: hr,
  } }));
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/members`, route => route.fulfill({ json: {
    content: [
      { userId: peer, displayLabel: hr.senderLabel, canMention: true, staffRoles: ['HR'] },
      { userId: self, displayLabel: own.senderLabel, canMention: true, staffRoles: [] },
      { userId: '88888888-8888-4888-8888-888888888888', displayLabel: 'Trần Minh Đức', canMention: true, staffRoles: ['MENTOR'] },
    ], nextCursor: null,
  } }));
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages`, route =>
    route.fulfill({ json: { content: [own, hr], nextCursor: null } }));
  await emitChatUpdate(page);
  await expect(page.locator('.chat-sender').filter({ hasText: hr.senderLabel }).getByText('HR', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Thông tin cuộc trò chuyện' }).click();
  await expect(page.getByText('HR phụ trách', { exact: true })).toBeVisible();
  await expect(page.getByText('Người hướng dẫn', { exact: true })).toBeVisible();
  const pinBar = page.getByRole('complementary', { name: 'Tin nhắn ghim', exact: true });
  await expect(pinBar).toContainText(hr.text);
  await expect(pinBar.getByRole('button', { name: 'Bỏ ghim tin nhắn' })).toHaveCount(0);
  await page.locator('.chat-message.chat-own').getByRole('button', { name: 'Thao tác tin nhắn' }).click();
  await expect(page.getByRole('button', { name: 'Thu hồi tin nhắn', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ghim tin nhắn', exact: true })).toHaveCount(0);
});
test('pin stays compact above the thread and confirming recall removes it for the group', async ({ page }) => {
  await fixture(page);
  const message = { id: roomId, sequence: 2, senderId: self, text: 'Họp nhóm vào sáng thứ Sáu.',
    createdAt: '2026-12-04T09:01:00Z', fileIds: [], mentionUserIds: [] };
  let pinned = false, recalled = false, version = 2;
  const pinEvents: { version: number; messageId: string; actorId: string; pinned: boolean; afterSequence: number; createdAt: string }[] = [];
  await page.route('**/api/v1/collaboration/conversations?*', route => route.fulfill({ json: {
    id: roomId, state: 'OPEN', version, latestSequence: 2, lastReadSequence: 2, readCursorVersion: 1,
    unreadCount: 0, capabilities: ['READ','SEND_TEXT','REPLY','PIN_MESSAGE','RECALL_OWN_MESSAGE'],
    pinnedMessage: pinned ? message : null, lastRecallVersion: recalled ? version : 0,
  } }));
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages`, route =>
    route.fulfill({ json: { content: [recalled ? { ...message, text: null, recalled } : message], nextCursor: null, pinEvents: recalled ? [] : pinEvents } }));
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/recalls?*`, route =>
    route.fulfill({ json: [{ messageId: message.id, version }] }));
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages/${message.id}/pin`, route => {
    pinned = route.request().method() === 'PUT';
    version++;
    pinEvents.push({ version, messageId: message.id, actorId: self, pinned, afterSequence: 2, createdAt: message.createdAt });
    return route.fulfill({ status: 204 });
  });
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages/${message.id}/recall`, route => {
    pinned = false;
    recalled = true;
    version++;
    return route.fulfill({ status: 204 });
  });
  await emitChatUpdate(page);
  const search = page.getByRole('searchbox', { name: 'Tìm trong tin đã tải' });
  await search.focus();
  await expect(search).toHaveCSS('outline-style', 'none');
  await expect(page.locator('.chat-header-search')).toHaveCSS('outline-style', 'solid');
  const row = page.locator('.chat-message.chat-own');
  const actions = row.getByRole('button', { name: 'Thao tác tin nhắn' });
  const pinBar = page.getByRole('complementary', { name: 'Tin nhắn ghim', exact: true });
  await row.hover();
  await actions.click();
  const menuRows = page.locator('.chat-message-menu:popover-open > button');
  await expect(menuRows).toHaveCount(4);
  const layout = await menuRows.evaluateAll(buttons => buttons.map(button => ({
    height: button.getBoundingClientRect().height,
    iconLeft: button.querySelector('svg')!.getBoundingClientRect().left,
    fontSize: getComputedStyle(button).fontSize,
  })));
  expect(layout).toEqual(Array.from({ length: 4 }, () => layout[0]));
  await page.getByRole('button', { name: 'Ghim tin nhắn', exact: true }).click();
  await expect(pinBar).toContainText(message.text);
  const notices = page.locator('.chat-messages > .chat-pin-feedback');
  const pinNotice = notices.first();
  await expect(pinNotice).toContainText('Bạn đã ghim tin nhắn');
  await expect(pinNotice).toContainText(message.text);
  await expect(page.locator('.chat-messages > li').last()).toHaveClass(/\bchat-pin-feedback\b/);
  await pinNotice.getByRole('button', { name: 'Xem', exact: true }).click();
  await expect(row).toBeFocused();
  await pinBar.getByRole('button', { name: 'Bỏ ghim tin nhắn' }).click();
  await expect(pinBar).toHaveCount(0);
  await expect(notices).toHaveCount(2);
  await expect(notices.last()).toContainText('Bạn đã bỏ ghim tin nhắn');
  await expect(notices.last()).toContainText(message.text);
  await page.reload();
  await page.getByRole('button', { name: 'Mở trao đổi', exact: true }).click();
  await expect(notices).toHaveCount(2);
  await expect(notices.first()).toContainText('Bạn đã ghim tin nhắn');
  await expect(notices.last()).toContainText('Bạn đã bỏ ghim tin nhắn');
  await actions.click();
  await page.getByRole('button', { name: 'Ghim tin nhắn', exact: true }).click();
  await expect(pinBar).toBeVisible();
  await actions.click();
  await page.getByRole('button', { name: 'Thu hồi tin nhắn', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Thu hồi tin nhắn?' });
  await expect(row).toContainText(message.text);
  await confirm.getByRole('button', { name: 'Thu hồi', exact: true }).click();
  await expect(row).toContainText('Tin nhắn đã được thu hồi');
  await expect(row).not.toContainText(message.text);
  await expect(notices).toHaveCount(0);
  await expect(pinBar).toHaveCount(0);
});

test('revoked scope clears cached messages, composer and member choices', async ({ page }) => {
  const api = await fixture(page); await page.getByLabel('Nội dung tin nhắn').fill('Own unsent text'); api.revoke();
  await emitChatUpdate(page);
  await expect(page.getByText('Bạn không còn quyền truy cập trao đổi nhóm này.', { exact: true })).toBeVisible();
  await expect(page.getByText(source, { exact: true })).toHaveCount(0); await expect(page.getByLabel('Nội dung tin nhắn')).toHaveCount(0);
});

test('401 hides private chat snapshots and restores an uncertain intent only after authorized reads',async({page})=>{
  const state=await fixture(page,{uncertain:true});
  await page.getByLabel('Nội dung tin nhắn').fill('Giữ ý định sau khi đăng nhập lại');
  await page.getByRole('button',{name:'Gửi tin nhắn',exact:true}).click();
  await expect(page.getByRole('button',{name:'Thử gửi lại',exact:true})).toBeVisible();
  const path='**/api/v1/collaboration/conversations?*';
  const expired=(route:import('@playwright/test').Route)=>route.fulfill({status:401,json:{errorCode:'SESSION_EXPIRED'}});
  await page.route(path,expired);
  await emitChatUpdate(page);
  await expect(page.locator('.chat-messages > .chat-message')).toHaveCount(0);
  await expect(page.getByLabel('Nội dung tin nhắn')).toHaveCount(0);
  await expect(page.getByRole('listbox', { name: 'Gợi ý thành viên' })).toHaveCount(0);
  expect(state.sends).toHaveLength(1);
  await page.unroute(path,expired);
  await page.evaluate(async()=>{const path='/src/api.ts';const client=await import(path);client.resumeSession();});
  await page.evaluate(()=>(window as unknown as {emitCollaboration:(type:string)=>void}).emitCollaboration('RESYNC_REQUIRED'));
  await expect(page.getByText(source,{exact:true})).toBeVisible();
  await expect(page.getByLabel('Nội dung tin nhắn')).toHaveValue('Giữ ý định sau khi đăng nhập lại');
  expect(state.sends).toHaveLength(1);
  await page.getByRole('button',{name:'Thử gửi lại',exact:true}).click();
  await expect(page.locator('.chat-messages > .chat-message')).toHaveCount(2);
  expect(state.sends).toHaveLength(2);expect(state.sends[1]).toEqual(state.sends[0]);
});
test.describe('touch chat', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('mobile composer and history fit the viewport and show the reply action', async ({ page }) => {
    await fixture(page);
    const reply = page.getByRole('button', { name: 'Phản hồi', exact: true });
    await expect(reply).toHaveCSS('opacity', '1');
    await reply.tap();
    await expect(page.locator('.chat-reply-active')).toBeVisible();
    await page.getByLabel('Nội dung tin nhắn').fill('Tin nhắn trên điện thoại');
    const members = page.getByRole('complementary', { name: 'Thông tin cuộc trò chuyện' });
    const toggle = page.getByRole('button', { name: 'Thông tin cuộc trò chuyện', exact: true });
    await expect(members).toBeHidden();
    await toggle.tap();
    await expect(members).toBeVisible();
    await toggle.tap();
    await expect(members).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: '../../checks/collaboration-mobile.png', fullPage: true });
  });
});
test('feature OFF hides the module and makes no private-room request', async ({ page }) => {
  let privateReads = 0; page.on('request', r => { if (r.url().includes('/collaboration/conversations')) privateReads++; });
  await fixture(page, { enabled: false }); await expect(page.getByRole('region', { name: 'Trao đổi nhóm' })).toHaveCount(0); expect(privateReads).toBe(0);
});
test('SSE invalidation loads the current REST state and clears access after revocation', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Tải lại trao đổi', exact: true })).toHaveCount(0);
  const api = await fixture(page); api.incoming();
  await page.evaluate(() => (window as unknown as { emitCollaboration: (type: string) => void }).emitCollaboration('MESSAGE_CREATED'));
  await expect(page.getByText('Tin vừa đến qua SSE', { exact: true })).toBeVisible({ timeout: 1500 });
  api.revoke(); await page.evaluate(() => (window as unknown as { emitCollaboration: (type: string) => void }).emitCollaboration('ACCESS_CHANGED'));
  await expect(page.getByLabel('Nội dung tin nhắn')).toHaveCount(0, { timeout: 1500 });
});

test('attachment-only send waits for CLEAN, freezes retry and downloads through the private API', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fileId = '77777777-7777-4777-8777-777777777777'; let clean = false, uploads = 0;
  const info = () => ({ fileId, originalName: `${fileId}.pdf`, scanStatus: clean ? 'CLEAN' : 'PENDING', sizeBytes: 24 });
  await page.route('**/api/v1/files', async r => { uploads++; expect(r.request().postDataBuffer()!.toString()).toContain('CHAT_ATTACHMENT'); await r.fulfill({ status: 202, json: info() }); });
  await page.route(`**/api/v1/files/${fileId}/metadata`, r => r.fulfill({ json: info() }));
  await page.route(`**/api/v1/files/${fileId}/content`, r => r.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' }));
  const api = await fixture(page, { files: true, uncertain: true });
  await page.getByLabel('Đính kèm tệp', { exact: true }).setInputFiles({ name: 'local-name.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  const tile = page.locator('.chat-file-tile').filter({ hasText: 'local-name.pdf' });
  await expect(tile.getByText('Đang quét…', { exact: true })).toBeVisible();
  const send = page.getByRole('button', { name: 'Gửi tin nhắn', exact: true });
  await expect(send).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  clean = true;
  await expect(send).toBeEnabled();
  await send.click(); await expect(page.getByRole('button', { name: 'Thử gửi lại', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bỏ tệp local-name.pdf', exact: true })).toBeDisabled(); await page.getByRole('button', { name: 'Thử gửi lại', exact: true }).click();
  const button = page.getByRole('button', { name: `Tải tệp ${fileId}.pdf`, exact: true }); await expect(button).toBeEnabled();
  const download = page.waitForEvent('download'); await button.click(); expect((await download).suggestedFilename()).toBe(`${fileId}.pdf`);
  expect(uploads).toBe(1); expect(api.sends[1]).toEqual(api.sends[0]); expect(JSON.parse(api.sends[0].body!)).toMatchObject({ text: null, fileIds: [fileId] });
});

test('rejected files block sending and can be removed without publishing', async ({ page }) => {
  const fileId = '77777777-7777-4777-8777-777777777777';
  await page.route('**/api/v1/files', r => r.fulfill({ status: 202, json: { fileId, scanStatus: 'REJECTED', originalName: 'rejected.pdf' } }));
  const api = await fixture(page, { files: true });
  await page.getByLabel('Đính kèm tệp', { exact: true }).setInputFiles({ name: 'rejected.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  await page.getByLabel('Nội dung tin nhắn').fill('Chờ tệp');
  const tile = page.locator('.chat-file-tile').filter({ hasText: 'rejected.pdf' });
  await expect(tile.getByText('Bị từ chối', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi tin nhắn', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Bỏ tệp rejected.pdf', exact: true }).click(); await expect(page.getByRole('button', { name: 'Gửi tin nhắn', exact: true })).toBeEnabled(); expect(api.sends).toHaveLength(0);
});

test('member paging loads later choices and refresh removes a revoked label', async ({ page }) => {
  await fixture(page); const later = '88888888-8888-4888-8888-888888888888'; let allowed = true;
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/members*`, r => r.fulfill({ json: r.request().url().includes('cursor=') ? { content: [{ userId: later, displayLabel: allowed ? 'Tên được chia sẻ' : null, canMention: true }], nextCursor: null } : { content: [{ userId: self, displayLabel: null, canMention: true }], nextCursor: 'opaque-member-page' } }));
  await page.getByRole('button', { name: 'Thông tin cuộc trò chuyện', exact: true }).click();
  await emitChatUpdate(page); await page.getByRole('button', { name: 'Xem thêm thành viên', exact: true }).click();
  await page.getByRole('button', { name: 'Chèn @', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Tên được chia sẻ', exact: true })).toBeVisible();
  allowed = false; await emitChatUpdate(page);
  await expect(page.getByRole('list', { name: 'Danh sách thành viên trong cuộc trò chuyện' })).not.toContainText('Tên được chia sẻ');
  await page.getByRole('button', { name: 'Chèn @', exact: true }).click();
  await expect(page.getByRole('option', { name: /^Thành viên [0-9]+$/ }).last()).toBeVisible();
});

test('display names appear in the thread, replies and roster and clear when unavailable', async ({ page }) => {
  await fixture(page, { viewerName: 'Lê Ngọc Mai' });
  let displayLabel: string | null = 'Nguyễn Thị Minh Anh';
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/members`, route => route.fulfill({ json: {
    content: [{ userId: self, displayLabel: null, canMention: true }, { userId: peer, displayLabel, canMention: true }], nextCursor: null,
  } }));
  const roster = page.getByRole('list', { name: 'Danh sách thành viên trong cuộc trò chuyện' });
  await page.getByRole('button', { name: 'Thông tin cuộc trò chuyện', exact: true }).click();
  await expect(roster.getByRole('listitem').filter({ hasText: 'Lê Ngọc Mai' })).toContainText('Bạn');
  await emitChatUpdate(page);
  await expect(roster.getByText(displayLabel, { exact: true })).toBeVisible();
  await expect(page.locator('.chat-message-bubble .chat-sender strong')).toHaveText(displayLabel);
  await page.getByRole('button', { name: 'Phản hồi', exact: true }).click();
  await expect(page.locator('.chat-reply-active')).toContainText(displayLabel);
  displayLabel = null;
  await emitChatUpdate(page);
  await expect(page.getByText('Một số thành viên chưa có tên hiển thị.', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Nguyễn Thị Minh Anh', { exact: true })).toHaveCount(0);
});

test('task links contain only the target id and opening checks its current owner API', async ({ page }) => {
  const api = await fixture(page); let allowed = true;
  await page.route('**/api/v1/t3/context-assignments/me', r => r.fulfill({ json: [] }));
  const taskId = '99999999-9999-4999-8999-999999999999', assignmentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const task = { taskId, groupId: '33333333-3333-4333-8333-333333333333', title: 'Nhiệm vụ nguồn', description: 'Nội dung chỉ từ owner API', assignments: [{ assignmentId, caseId: peer }] };
  await page.route('**/api/v1/t3/tasks?*', r => allowed ? r.fulfill({ json: { content: [task], totalPages: 1 } }) : r.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } }));
  await page.route(`**/api/v1/t3/tasks/${taskId}`, r => allowed ? r.fulfill({ json: task }) : r.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
  await page.getByRole('button', { name: 'Liên kết công việc', exact: true }).click(); await page.getByLabel('Công việc liên quan', { exact: true }).selectOption(assignmentId);
  await page.getByLabel('Nội dung tin nhắn').fill('Xem nhiệm vụ liên quan.'); await page.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
  await expect(page.locator('.chat-messages').getByText('Xem nhiệm vụ liên quan.', { exact: true })).toBeVisible();
  await expect.poll(() => api.sends.length).toBe(1);
  expect(JSON.parse(api.sends[0].body!).resourceRef).toEqual({ resourceType: 'TASK_ASSIGNMENT', resourceId: assignmentId });
  await expect(page.getByText('Nội dung chỉ từ owner API', { exact: true })).toHaveCount(0); await page.getByRole('button', { name: 'Xem công việc liên quan', exact: true }).click(); await expect(page.getByText('Nội dung chỉ từ owner API', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng nội dung liên kết', exact: true }).click(); allowed = false; await page.getByRole('button', { name: 'Xem công việc liên quan', exact: true }).click();
  await expect(page.getByText('Không còn quyền xem hoặc nội dung đã chuyển phạm vi.', { exact: true })).toBeVisible(); await expect(page.getByText('Nội dung chỉ từ owner API', { exact: true })).toHaveCount(0);
});

test('empty filtered discovery pages still allow the next group page', async ({ page }) => {
  const group = '33333333-3333-4333-8333-333333333333';
  await page.addInitScript(() => { Object.defineProperty(window, 'EventSource', { value: class { addEventListener() {} close() {} } }); });
  await page.route('**/api/v1/**', r => {
    const url = new URL(r.request().url());
    if (url.pathname.endsWith('/collaboration/status')) return r.fulfill({ json: { enabled: true } });
    if (url.pathname.endsWith('/collaboration/groups')) return r.fulfill({ json: url.searchParams.has('cursor') ? { content: [{ id: group, label: 'GROUP-2' }], nextCursor: null } : { content: [], nextCursor: 'opaque-groups-page' } });
    if (url.pathname.endsWith('/collaboration/conversations')) return r.fulfill({ json: { id: roomId, unreadCount: 0, capabilities: ['READ'], latestSequence: 0 } });
    return r.fulfill({ json: { content: [], nextCursor: null } });
  });
  await page.goto('/tests/fixtures/collaboration.html?discover=1'); await page.getByRole('button', { name: 'Mở trao đổi', exact: true }).click(); await page.getByRole('button', { name: 'Xem thêm nhóm', exact: true }).click();
  await expect(page.getByLabel('Nhóm trao đổi', { exact: true })).toHaveValue(group); await expect(page.getByText('Phòng đang ở chế độ chỉ đọc.', { exact: true })).toBeVisible();
});

test('clicking a reply loads older pages and focuses the original message', async ({ page }) => {
  await fixture(page);
  const targetId = '88888888-8888-4888-8888-888888888888';
  const baseMessage = { senderId: peer, mentionUserIds: [], fileIds: [], createdAt: '2026-12-04T08:00:00Z' };
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages?*`, route => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    return route.fulfill({ json: cursor === 'older-one' ? { content: [], nextCursor: 'older-two' } : {
      content: [{ ...baseMessage, id: targetId, sequence: 1, text: 'Tin gốc trước đó' }], nextCursor: null,
    } });
  });
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages`, route => route.fulfill({ json: {
    content: [{ ...baseMessage, id: roomId, sequence: 3, text: 'Tin trả lời', replyToMessageId: targetId }], nextCursor: 'older-one',
  } }));
  // A fresh room establishes the first history cursor before the quoted message is selected.
  await page.reload();
  await page.getByRole('button', { name: 'Mở trao đổi', exact: true }).click();
  await page.getByRole('button', { name: 'Đến tin nhắn gốc' }).click();
  const original = page.locator('.chat-message').filter({ has: page.getByText('Tin gốc trước đó', { exact: true }) }).first();
  await expect(original).toBeFocused();
});

test('expired history receipt refreshes the current boundary and resumes paging', async ({ page }) => {
  await fixture(page, { historyCursor: 'expired-history' }); const cursors: string[] = [];
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages*`, r => {
    const cursor = new URL(r.request().url()).searchParams.get('cursor'); if (cursor) cursors.push(cursor);
    return cursor === 'expired-history' ? r.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } }) : r.fulfill({ json: { content: [], nextCursor: cursor ? null : 'fresh-history' } });
  });
  await page.getByRole('button', { name: 'Xem tin nhắn cũ hơn', exact: true }).click();
  await expect.poll(() => cursors).toEqual(['expired-history']); await page.getByRole('button', { name: 'Xem tin nhắn cũ hơn', exact: true }).click();
  await expect.poll(() => cursors).toEqual(['expired-history', 'fresh-history']); await expect(page.getByRole('button', { name: 'Xem tin nhắn cũ hơn', exact: true })).toHaveCount(0);
});

test('expired member receipt replaces stale choices and resumes paging without losing the draft or read state', async ({ page }) => {
  await page.clock.install(); await fixture(page);
  const later = '88888888-8888-4888-8888-888888888888', cursors: string[] = []; let refreshed = false;
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/members*`, r => {
    const cursor = new URL(r.request().url()).searchParams.get('cursor');
    if (cursor) cursors.push(cursor);
    if (cursor === 'expired-members') { refreshed = true; return r.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } }); }
    if (cursor === 'fresh-members') return r.fulfill({ json: { content: [{ userId: later, displayLabel: 'Thành viên hiện tại', canMention: true }], nextCursor: null } });
    return r.fulfill({ json: { content: refreshed ? [{ userId: self, displayLabel: null, canMention: true }] : [{ userId: peer, displayLabel: 'Tên cũ đã thu hồi', canMention: true }], nextCursor: refreshed ? 'fresh-members' : 'expired-members' } });
  });
  await emitChatUpdate(page);
  await page.getByRole('button', { name: 'Chèn @', exact: true }).click();
  await page.getByRole('option', { name: 'Tên cũ đã thu hồi', exact: true }).click();
  // Finish the queued mention caret placement before fill selects/replaces text.
  // This test controls requestAnimationFrame through the installed clock.
  await page.clock.runFor(32);
  await expect(page.getByLabel('Nội dung tin nhắn')).toHaveValue('@Tên cũ đã thu hồi ');
  await page.getByLabel('Nội dung tin nhắn').fill('Bản nháp vẫn ở đây');
  await page.clock.runFor(650);
  await expect(page.getByText(/\d+ tin chưa đọc/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Thông tin cuộc trò chuyện', exact: true }).click();
  await page.getByRole('button', { name: 'Xem thêm thành viên', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Danh sách thành viên trong cuộc trò chuyện' })).not.toContainText('Tên cũ đã thu hồi');
  await expect(page.getByLabel('Nội dung tin nhắn')).toHaveValue('Bản nháp vẫn ở đây'); await expect(page.getByText(/\d+ tin chưa đọc/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem thêm thành viên', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Xem thêm thành viên', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Chèn @', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Thành viên hiện tại', exact: true })).toBeVisible();
  expect(cursors).toEqual(['expired-members', 'fresh-members']);
});

test('member receipt reset cannot restore cached labels or composer after access is revoked', async ({ page }) => {
  await page.clock.install(); const api = await fixture(page); let reset = false, resetStarted = false;
  let release = () => {}; const barrier = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/members*`, async r => {
    if (new URL(r.request().url()).searchParams.has('cursor')) { reset = true; return r.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } }); }
    if (reset) { resetStarted = true; await barrier; }
    return r.fulfill({ json: { content: [{ userId: peer, displayLabel: 'Tên không được khôi phục', canMention: true }], nextCursor: reset ? null : 'expired-members' } });
  });
  await page.getByRole('button', { name: 'Thông tin cuộc trò chuyện', exact: true }).click();
  await emitChatUpdate(page); await expect(page.getByRole('button', { name: 'Xem thêm thành viên', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem thêm thành viên', exact: true }).click(); await expect.poll(() => resetStarted).toBe(true);
  api.revoke(); await emitChatUpdate(page);
  await expect(page.getByText('Bạn không còn quyền truy cập trao đổi nhóm này.', { exact: true })).toBeVisible();
  release(); await page.waitForResponse(r => r.url().endsWith(`/conversations/${roomId}/members`) && r.status() === 200);
  await expect(page.getByLabel('Nội dung tin nhắn')).toHaveCount(0); await expect(page.getByText('Tên không được khôi phục', { exact: true })).toHaveCount(0); await expect(page.getByText(source, { exact: true })).toHaveCount(0);
});

test('expired group receipt reloads current choices and continues with the fresh cursor while keeping the selected draft', async ({ page }) => {
  await page.clock.install(); await fixture(page, { discover: true, groupCursor: 'expired-groups' });
  const group = '33333333-3333-4333-8333-333333333333', later = '88888888-8888-4888-8888-888888888888', cursors: string[] = [];
  await page.route('**/api/v1/collaboration/groups*', r => {
    const cursor = new URL(r.request().url()).searchParams.get('cursor'); if (cursor) cursors.push(cursor);
    if (cursor === 'expired-groups') return r.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } });
    return r.fulfill({ json: cursor ? { content: [{ id: later, label: 'GROUP-2' }], nextCursor: null } : { content: [{ id: group, label: 'GROUP-CURRENT' }], nextCursor: 'fresh-groups' } });
  });
  await page.getByLabel('Nội dung tin nhắn').fill('Bản nháp của nhóm đang chọn'); await page.getByRole('button', { name: 'Xem thêm nhóm', exact: true }).click();
  await expect(page.getByText('Danh sách cũ đã hết hạn. Đã tải lại các nhóm hiện tại.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Nhóm trao đổi', { exact: true })).toHaveValue(group); await expect(page.getByLabel('Nội dung tin nhắn')).toHaveValue('Bản nháp của nhóm đang chọn');
  await page.getByRole('button', { name: 'Xem thêm nhóm', exact: true }).click();
  await expect(page.getByLabel('Nhóm trao đổi', { exact: true }).locator('option')).toHaveCount(2); await expect(page.getByRole('button', { name: 'Xem thêm nhóm', exact: true })).toHaveCount(0);
  expect(cursors).toEqual(['expired-groups', 'fresh-groups']);
});

test('denied group snapshot during receipt recovery clears the room and cancels the in-flight refresh', async ({ page }) => {
  await page.clock.install(); await fixture(page, { discover: true, groupCursor: 'expired-groups' }); let pendingRead = false;
  let release = () => {}; const barrier = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages`, async r => { pendingRead = true; await barrier; return r.fulfill({ json: { content: [{ id: parentId, sequence: 1, senderId: peer, senderLabel: 'Cached label', text: 'Late private text', fileIds: [], mentionUserIds: [], createdAt: '2026-12-04T09:00:00Z' }], nextCursor: null } }); });
  await page.route('**/api/v1/collaboration/groups*', r => new URL(r.request().url()).searchParams.has('cursor') ? r.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } }) : r.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } }));
  await emitChatUpdate(page); await expect.poll(() => pendingRead).toBe(true);
  const cancelled = page.waitForEvent('requestfailed', {
    predicate: request => request.url().endsWith(`/conversations/${roomId}/messages`),
  });
  await page.getByRole('button', { name: 'Xem thêm nhóm', exact: true }).click(); await expect(page.getByRole('region', { name: 'Trao đổi nhóm' })).toHaveCount(0);
  await cancelled; release();
  await expect(page.getByText('Late private text', { exact: true })).toHaveCount(0); await expect(page.getByLabel('Nội dung tin nhắn')).toHaveCount(0);
});

test('expired inbox receipt replaces stale entries, uses the current unread count and resumes paging and reading', async ({ page }) => {
  await page.clock.install(); await fixture(page, { inboxCursor: 'expired-inbox' }); let refreshed = false, read = false; const cursors: string[] = [];
  const item = (id: string, safeTitle: string, readAt: string | null = null) => ({ id, safeTitle, createdAt: '2026-12-04T09:00:00Z', readAt, version: readAt ? 2 : 1 });
  await page.route('**/api/v1/notifications/*/read', r => { read = true; return r.fulfill({ json: item('current', 'Thông báo hiện tại', '2026-12-04T09:01:00Z') }); });
  await page.route('**/api/v1/notifications*', r => {
    const cursor = new URL(r.request().url()).searchParams.get('cursor'); if (cursor) cursors.push(cursor);
    if (cursor === 'expired-inbox') { refreshed = true; return r.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } }); }
    const content = cursor ? [item('older', 'Thông báo trang tiếp', '2026-12-04T08:00:00Z')] : refreshed ? [item('current', 'Thông báo hiện tại', read ? '2026-12-04T09:01:00Z' : null)] : [item('stale', 'Thông báo cũ không còn trong trang hiện tại')];
    return r.fulfill({ headers: { 'X-Unread-Count': refreshed ? read ? '0' : '1' : '5' }, json: { content, nextCursor: cursor ? null : refreshed ? 'fresh-inbox' : 'expired-inbox' } });
  });
  await page.evaluate(() => (window as unknown as { emitCollaboration: (type: string) => void }).emitCollaboration('NOTIFICATION_CREATED'));
  await page.getByRole('tab',{name:'Thông báo và email',exact:true}).click(); await page.getByText('Thông báo trong ứng dụng (5 chưa đọc)', { exact: true }).click(); await expect(page.getByText('Thông báo cũ không còn trong trang hiện tại', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem thông báo cũ hơn', exact: true }).click(); await expect(page.getByText('Thông báo hiện tại', { exact: true })).toBeVisible();
  await expect(page.getByText('Thông báo cũ không còn trong trang hiện tại', { exact: true })).toHaveCount(0); await expect(page.getByText('Thông báo trong ứng dụng (1 chưa đọc)', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem thông báo cũ hơn', exact: true }).click(); await expect(page.getByText('Thông báo trang tiếp', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Xem thông báo cũ hơn', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Đã đọc', exact: true }).click(); await expect(page.getByText('Thông báo trong ứng dụng (0 chưa đọc)', { exact: true })).toBeVisible();
  expect(cursors).toEqual(['expired-inbox', 'fresh-inbox']);
});

for (const deniedStatus of [401, 403]) test(`inbox receipt recovery cannot restore entries after HTTP ${deniedStatus} revokes access`, async ({ page }) => {
  await page.clock.install(); await fixture(page, { inboxCursor: 'expired-inbox' }); let resetting = false, resetStarted = false, denied = false;
  let release = () => {}; const barrier = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/v1/notifications*', async r => {
    if (new URL(r.request().url()).searchParams.has('cursor')) { resetting = true; return r.fulfill({ status: 410, json: { errorCode: 'CURSOR_EXPIRED' } }); }
    if (denied) return r.fulfill({ status: deniedStatus, json: { errorCode: deniedStatus === 401 ? 'AUTH_REQUIRED' : 'ACCESS_DENIED' } });
    if (resetting) { resetStarted = true; await barrier; }
    return r.fulfill({ headers: { 'X-Unread-Count': '3' }, json: { content: [{ id: 'private', safeTitle: 'Thông báo riêng không được khôi phục', createdAt: '2026-12-04T09:00:00Z', readAt: null, version: 1 }], nextCursor: resetting ? null : 'expired-inbox' } });
  });
  await page.evaluate(() => (window as unknown as { emitCollaboration: (type: string) => void }).emitCollaboration('NOTIFICATION_CREATED'));
  await page.getByRole('tab',{name:'Thông báo và email',exact:true}).click(); await page.getByText('Thông báo trong ứng dụng (3 chưa đọc)', { exact: true }).click(); await page.getByRole('button', { name: 'Xem thông báo cũ hơn', exact: true }).click(); await expect.poll(() => resetStarted).toBe(true);
  denied = true; await page.evaluate(() => (window as unknown as { emitCollaboration: (type: string) => void }).emitCollaboration('ACCESS_CHANGED'));
  await expect(page.getByText('Chưa tải được thông báo.', { exact: true })).toBeVisible(); release();
  await page.waitForResponse(r => r.url().endsWith('/notifications') && r.status() === 200);
  await expect(page.getByText('Thông báo riêng không được khôi phục', { exact: true })).toHaveCount(0); await expect(page.getByText('Thông báo trong ứng dụng (0 chưa đọc)', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Xem thông báo cũ hơn', exact: true })).toHaveCount(0);
});

test('UIUX visual audit of populated group chat and private attachment',async({page})=>{test.skip(process.env.UIUX_CAPTURE!=='true','Visual capture opt-in');await page.route('**/api/v1/meetings/status',r=>r.fulfill({json:{enabled:false}}));await fixture(page,{files:true});await page.route(`**/api/v1/collaboration/conversations/${roomId}/messages`,r=>r.fulfill({json:{content:[{id:parentId,sequence:1,senderId:peer,senderLabel:'Người hướng dẫn',text:'Nhóm cập nhật tiến độ tuần này trước 17 giờ thứ Sáu. Khi gửi minh chứng, hãy ghi rõ phần việc và kết quả đã hoàn thành.',fileIds:[],mentionUserIds:[],createdAt:'2026-12-06T09:00:00Z',replyToMessageId:null}],nextCursor:null}}));await emitChatUpdate(page);await page.getByLabel('Nội dung tin nhắn',{exact:true}).fill('Em đã hoàn thành phần tiếp nhận và đang tổng hợp minh chứng để nhóm xem lại.');await page.getByRole('button',{name:'Phản hồi',exact:true}).click();await captureWorkspaceUi(page,'NGAY2_CHAT_NHOM');});
