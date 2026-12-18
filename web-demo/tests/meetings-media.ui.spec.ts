import {captureWorkspaceUi} from './helpers/capture-workspace-ui';
import { test, expect, type Page } from '@playwright/test';
const self = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222', group = '33333333-3333-4333-8333-333333333333', id = '44444444-4444-4444-8444-444444444444', aid = '55555555-5555-4555-8555-555555555555';
test('call fills only the browser tab and preserves microphone state, pin and notifications', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tests/fixtures/group-meetings.html?preview=call&toast=1');
  const call = page.getByRole('region', { name: 'Họp nhóm demo' });
  const microphone = call.locator('[data-device=microphone]');
  const guestTile = call.locator('.meeting-participant').filter({ hasText: 'Nguyễn Minh An' });
  await expect(guestTile).toBeVisible();
  const pin = guestTile.getByRole('button', { name: 'Ghim Nguyễn Minh An', exact: true });
  await expect(pin).toHaveCSS('opacity', '0');
  await guestTile.locator('.meeting-participant-video').click();
  await expect(guestTile).toHaveAttribute('data-actions-open', 'true');
  await expect(pin).toHaveCSS('opacity', '1');
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(guestTile).toHaveAttribute('data-pinned', 'true');
  await page.getByRole('button', { name: 'Mở tab nhiệm vụ' }).click();
  await expect(call).toHaveClass(/meeting-call--mini/);
  await expect(call).toBeInViewport();
  await expect(microphone).toHaveAttribute('aria-pressed', 'false');
  const mutedColor = await microphone.evaluate(element => getComputedStyle(element).backgroundColor);
  await microphone.click();
  await expect(microphone).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => microphone.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe(mutedColor);

  await call.getByRole('button', { name: 'Phóng to trong tab', exact: true }).click();
  await expect(call).toHaveClass(/meeting-call--expanded/);
  expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  expect(await call.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  const narrowStrip = call.locator('.meeting-participant-strip');
  expect((await narrowStrip.boundingBox())!.y).toBeGreaterThanOrEqual((await guestTile.boundingBox())!.y + (await guestTile.boundingBox())!.height);
  const toast = page.locator('.operation-toast');
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText('Đã lưu thay đổi');
  await expect(toast).toBeInViewport();
  expect((await toast.boundingBox())!.y).toBeLessThan(160);
  await toast.getByRole('button', { name: 'Đóng thông báo thao tác' }).click();
  await expect(microphone).toHaveAttribute('aria-pressed', 'true');
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await call.getByRole('button', { name: 'Thoát phóng to trong tab', exact: true }).click();
  await expect(call).toHaveClass(/meeting-call--mini/);
  await page.getByRole('button', { name: 'Mở tab lịch họp' }).click();
  await expect(call).toHaveClass(/meeting-call--inline/);
  await guestTile.hover();
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await call.getByRole('button', { name: 'Thu gọn cuộc họp' }).click();
  await expect(call).toHaveClass(/meeting-call--mini/);
});
test('expanded gallery centers participant tiles and Escape returns to the original page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tests/fixtures/group-meetings.html?preview=call');
  const call = page.getByRole('region', { name: 'Họp nhóm demo' });
  const heading = call.getByRole('heading', { name: 'Họp nhóm demo' });
  const muted = call.getByRole('button', { name: 'Bật micro', exact: true });
  await expect(heading).toHaveCSS('color', 'rgb(245, 252, 250)');
  await expect(muted).toHaveCSS('background-color', 'rgb(73, 53, 62)');
  await call.getByRole('button', { name: 'Phóng to trong tab', exact: true }).click();
  await expect(call).toHaveClass(/meeting-call--expanded/);
  await expect(heading).toHaveCSS('color', 'rgb(245, 252, 250)');
  await expect(muted).toHaveCSS('background-color', 'rgb(73, 53, 62)');
  await expect(call.locator('.meeting-participant-label').first()).toHaveCSS('position', 'absolute');
  await expect(call.getByRole('button', { name: 'Thoát phóng to trong tab' })).toBeFocused();
  const cards = await call.locator('.meeting-participant').all();
  const first = (await cards[0].boundingBox())!;
  const second = (await cards[1].boundingBox())!;
  expect(first.y).toBeGreaterThan(125);
  expect(first.y).toBe(second.y);
  expect(first.width).toBeCloseTo(second.width);
  const guest = call.locator('.meeting-participant').filter({ hasText: 'Nguyễn Minh An' });
  await guest.hover();
  await guest.getByRole('button', { name: 'Ghim Nguyễn Minh An', exact: true }).click();
  const featured = call.locator('.meeting-participant[data-pinned=true]');
  const strip = call.locator('.meeting-participant-strip');
  const stage = call.locator('.meeting-stage');
  await expect.poll(() => featured.evaluate(tile => {
    const size = tile.getBoundingClientRect();
    const surface = tile.querySelector('.meeting-camera-off')!.getBoundingClientRect();
    const stage = tile.closest('.meeting-stage')!;
    return Math.abs(size.width - surface.width) <= 2
      && Math.abs(size.height - surface.height) <= 2
      && stage.scrollHeight <= stage.clientHeight + 1;
  })).toBe(true);
  await expect(strip.getByText('Bạn', { exact: true })).toBeInViewport();
  await expect(strip.getByRole('button', { name: 'Ghim Bạn', exact: true })).toBeInViewport();
  expect((await strip.boundingBox())!.x).toBeGreaterThanOrEqual((await featured.boundingBox())!.x + (await featured.boundingBox())!.width);
  expect((await strip.boundingBox())!.y).toBe((await featured.boundingBox())!.y);
  expect((await strip.boundingBox())!.y + (await strip.boundingBox())!.height)
    .toBeLessThanOrEqual((await stage.boundingBox())!.y + (await stage.boundingBox())!.height + 1);
  await page.keyboard.press('Escape');
  await expect(call).toHaveClass(/meeting-call--inline/);
  await call.getByRole('button', { name: 'Phóng to trong tab', exact: true }).click();
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  await expect(call.getByRole('button', { name: 'Về khu làm việc' })).toHaveCount(0);
  await call.getByRole('button', { name: 'Thoát phóng to trong tab' }).click();
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await page.getByRole('button', { name: 'Mở tab nhiệm vụ' }).click();
  await expect(page.getByRole('button', { name: 'Mở tab lịch họp' })).toBeVisible();
  await expect(call).toHaveClass(/meeting-call--mini/);
  await expect(call).toContainText('Đã kết nối');
  await expect(featured).toContainText('Nguyễn Minh An');
});
test('a shared screen uses the main stage and a separate live roster can be opened and closed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tests/fixtures/group-meetings.html?preview=call&share=1&host=1');
  const call = page.getByRole('region', { name: 'Họp nhóm demo' });
  const share = call.getByRole('region', { name: 'Màn hình đang chia sẻ' });
  const video = share.locator('video');
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.videoWidth)).toBe(1280);
  const strip = call.locator('.meeting-participant-strip');
  const sharedBox = await video.boundingBox();
  const stripBox = await strip.boundingBox();
  await expect(strip.locator('.meeting-participant')).toHaveCount(2);
  await expect(call.getByText('Nguyễn Minh An đang trình bày')).toBeVisible();
  const inlineMic = call.getByRole('button', { name: 'Bật micro', exact: true });
  await expect(inlineMic).toHaveText('');
  const guestTile = strip.locator('.meeting-participant').filter({ hasText: 'Nguyễn Minh An' });
  const guestName = guestTile.getByText('Nguyễn Minh An', { exact: true });
  await expect(guestName).toHaveCSS('color', 'rgb(255, 255, 255)');
  const tileGeometry = (await guestTile.boundingBox())!;
  const nameGeometry = (await guestName.boundingBox())!;
  expect(nameGeometry.y + nameGeometry.height).toBeLessThanOrEqual(tileGeometry.y + tileGeometry.height);
  expect(sharedBox!.width).toBeGreaterThan(stripBox!.width * 2);
  expect(stripBox!.x).toBeGreaterThanOrEqual(sharedBox!.x + sharedBox!.width);
  await share.getByRole('button', { name: 'Lấp đầy', exact: true }).click();
  await expect(video).toHaveCSS('object-fit', 'cover');
  await share.getByRole('button', { name: 'Vừa khung', exact: true }).click();
  await expect(video).toHaveCSS('object-fit', 'contain');

  const list = call.getByRole('complementary', { name: 'Danh sách người tham gia' });
  const toggle = call.getByRole('button', { name: 'Người tham gia (2)', exact: true });
  await expect(list).toBeHidden();
  await toggle.click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByText('Nguyễn Minh An')).toBeVisible();
  await expect(list.getByText('Đang chia sẻ màn hình')).toBeVisible();
  await list.getByRole('button', { name: 'Ghim Nguyễn Minh An cho mọi người', exact: true }).click();
  const selfPin = call.locator('.meeting-media-grid').getByRole('button', { name: 'Ghim Bạn cho mọi người', exact: true });
  await expect(selfPin).toBeVisible();
  await selfPin.focus();
  await selfPin.click();
  await expect(selfPin).toHaveAttribute('aria-pressed', 'true');
  await selfPin.focus();
  await selfPin.click();
  await list.getByRole('button', { name: 'Đóng danh sách người tham gia' }).click();
  await expect(list).toBeHidden();
  await expect(toggle).toBeFocused();
  expect((await video.boundingBox())!.width).toBeCloseTo(sharedBox!.width);
});
test('expanded sharing fits tall content with a bottom overlay and stacked participants', async ({ page }) => {
  await page.setViewportSize({ width: 1880, height: 840 });
  await page.goto('/tests/fixtures/group-meetings.html?preview=call&share=1&host=1&localShare=1&crowd=1');
  const call = page.getByRole('region', { name: 'Họp nhóm demo' });
  await call.getByRole('button', { name: 'Phóng to trong tab', exact: true }).click();
  const leave = call.getByRole('button', { name: 'Rời cuộc họp', exact: true });
  const sharing = call.getByRole('button', { name: 'Dừng chia sẻ', exact: true });
  await expect(call.getByText('Nguyễn Minh An đang trình bày')).toBeVisible();
  await expect(sharing).toHaveText('');
  await expect(leave).toHaveCSS('background-color', 'rgb(164, 56, 69)');
  await expect(sharing).toHaveAttribute('aria-pressed', 'true');
  const stage = call.locator('.meeting-stage');
  const shared = call.getByRole('region', { name: 'Màn hình đang chia sẻ' }).locator('video');
  const side = call.locator('.meeting-participant-strip');
  const cards = side.locator('.meeting-participant');
  const bounds = (await shared.boundingBox())!;
  const stageBounds = (await stage.boundingBox())!;
  const controls = (await leave.boundingBox())!;
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(stageBounds.y + stageBounds.height + 1);
  expect(840 - controls.y - controls.height).toBeLessThan(35);
  expect(controls.y).toBeLessThan(stageBounds.y + stageBounds.height);
  await expect.poll(() => stage.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
  await expect(cards).toHaveCount(3);
  await expect(side.locator('video')).toHaveCSS('object-fit', 'cover');
  const cameraTile = side.locator('.meeting-participant').filter({ has: page.locator('video') });
  await expect(cameraTile).toHaveCSS('aspect-ratio', '16 / 9');
  await expect.poll(() => cameraTile.evaluate(tile => {
    const card = tile.getBoundingClientRect();
    const video = tile.querySelector('video')!.getBoundingClientRect();
    const label = tile.querySelector('.meeting-participant-label')!.getBoundingClientRect();
    return Math.abs(card.bottom - video.bottom) <= 2 && Math.abs(card.width - video.width) <= 2
      && label.top >= video.top && label.bottom <= video.bottom;
  })).toBe(true);
  const positions = await cards.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().x));
  expect(new Set(positions).size).toBe(1);
  const more = side.getByRole('button', { name: 'Thêm 3 người' });
  await expect(more).toBeInViewport();
  await more.click();
  const roster = call.getByRole('complementary', { name: 'Danh sách người tham gia' });
  await expect(roster.getByRole('listitem')).toHaveCount(6);
  await roster.getByRole('button', { name: 'Đóng danh sách người tham gia' }).click();
  await page.setViewportSize({ width: 390, height: 720 });
  await expect(more).toBeInViewport();
  await expect.poll(() => side.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  const narrowCards = await cards.evaluateAll(nodes => nodes.map(node => {
    const { x, y, bottom } = node.getBoundingClientRect();
    return { x, y, bottom };
  }));
  expect(new Set(narrowCards.map(card => card.x)).size).toBe(1);
  expect(narrowCards.every((card, index) => index === 0 || card.y >= narrowCards[index - 1].bottom)).toBe(true);
  for (const card of await cards.all()) {
    await expect(card.getByRole('button', { name: /Ghim/ })).toBeInViewport();
  }
});
test('expanded call controls hide on idle and reappear on movement without resizing the stage', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tests/fixtures/group-meetings.html?preview=call&share=1');
  const call = page.getByRole('region', { name: 'Họp nhóm demo' });
  await call.getByRole('button', { name: 'Phóng to trong tab', exact: true }).click();
  const controls = call.getByRole('group', { name: 'Điều khiển cuộc họp' });
  const stage = call.locator('.meeting-stage');
  const bounds = await stage.boundingBox();
  await page.mouse.move(120, 300);
  await expect(controls).toHaveCSS('opacity', '0');
  expect(await stage.boundingBox()).toEqual(bounds);
  await page.mouse.move(140, 310);
  await expect(controls).toHaveCSS('opacity', '1');
  expect(await stage.boundingBox()).toEqual(bounds);
  await controls.getByRole('button', { name: 'Bật micro', exact: true }).focus();
  await expect(controls).toHaveAttribute('data-idle', 'true');
  await expect(controls).toHaveCSS('opacity', '1');
});
test('shared screen has its own in-tab focus and zoom without moving the frame or call controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 840 });
  await page.goto('/tests/fixtures/group-meetings.html?preview=call&share=1');
  const call = page.getByRole('region', { name: 'Họp nhóm demo' });
  const share = call.getByRole('region', { name: 'Màn hình đang chia sẻ' });
  await call.getByRole('button', { name: 'Phóng to trong tab', exact: true }).click();
  const controls = call.getByRole('group', { name: 'Điều khiển cuộc họp' });
  const controlsBefore = await controls.boundingBox();
  const frame = share.locator('.meeting-share-frame');
  const frameBefore = await frame.boundingBox();
  await share.getByRole('button', { name: 'Zoom nội dung chia sẻ', exact: true }).click();
  await expect(share.getByRole('button', { name: 'Đặt lại mức zoom, hiện tại 125%' })).toBeVisible();
  expect(await frame.boundingBox()).toEqual(frameBefore);
  expect(await frame.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  await share.getByRole('button', { name: 'Phóng to khung chia sẻ trong tab' }).click();
  await expect(call).toHaveClass(/meeting-call--share-focus/);
  await expect(call.locator('.meeting-participant-strip')).toBeHidden();
  await expect(controls).toBeHidden();
  await page.mouse.move(140, 310);
  await expect(controls).toBeHidden();
  expect((await frame.boundingBox())!.width).toBeGreaterThan(frameBefore!.width);
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  await page.keyboard.press('Escape');
  await expect(call).toHaveClass(/meeting-call--expanded/);
  await expect(call).not.toHaveClass(/meeting-call--share-focus/);
  await expect(call.locator('.meeting-participant-strip')).toBeVisible();
  await expect(controls).toBeVisible();
  expect((await controls.boundingBox())!.y).toBe(controlsBefore!.y);
});
async function fixture(page: Page, options: { attendee?: boolean; uncertain?: boolean; delayedWaiting?: boolean; decisionUncertain?: boolean; opened?: boolean; mediaDisabled?: boolean; unconfirmed?: boolean; canOrganize?: boolean; returning?: boolean; mockMedia?: boolean; mockNav?: 'enterprise' | 'student'; blockedMic?: boolean; sharedPin?: { identity: string | null }; ownerType?: 'GROUP' | 'SCREENING_CASE'; participantNames?: { labels: Record<string, string>; status?: number } } = {}) {
  const sends: { path: string; key: string | undefined; body: string | null }[] = []; let revoked = false, approved = false, confirmed = false;
  let attendanceConfirmed = !options.unconfirmed, nameReads = 0;
  let waiting = !options.delayedWaiting;
  let meeting = { id, owner: { ownerType: options.ownerType || 'GROUP', ownerId: group }, title: 'Họp tích hợp test', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 1800000).toISOString(), state: options.opened ? 'OPEN' : 'SCHEDULED', version: 3, scheduleVersion: 1, hostUserId: self, capabilities: attendanceConfirmed ? ['READ', 'RSVP'] : ['READ', 'CONFIRM_ATTENDANCE'], mediaEnforcement: 'CONFIRMED', mediaDesiredState: options.opened ? 'PRESENT' : 'ABSENT' };
  if (options.returning) meeting.capabilities.push('MEDIA_ACTIVE', 'MEDIA_REJOIN');
  const own = () => ({ id: aid, userId: options.attendee ? other : self, state: approved || options.returning ? 'APPROVED' : 'WAITING', version: approved ? 2 : 1, expiresAt: new Date(Date.now() + 60000).toISOString() });
  await page.route('**/api/v1/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname.replace('/api/v1', '');
    if (path === '/meetings/status') return route.fulfill({ json: { enabled: true, features: options.mediaDisabled ? [] : ['MEDIA'] } });
    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } });
    if (revoked) return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
    if (req.method() === 'GET') {
      if (path === '/meetings') return route.fulfill({ json: { content: [meeting], nextCursor: null }, headers: { 'X-Meeting-Organize': String(!!options.canOrganize) } });
      if (path.endsWith('/participants')) return route.fulfill({ json: [{ userId: self, role: 'HOST', response: 'ACCEPT', scheduleVersion: 1 }, { userId: other, role: 'ATTENDEE', response: attendanceConfirmed ? 'ACCEPT' : null, scheduleVersion: 1 }] });
      if (path.endsWith('/admissions')) return route.fulfill({ json: { content: waiting && !approved ? [{ ...own(), userId: other, state: 'WAITING' }] : [] } });
      if (path.endsWith('/admissions/' + aid)) return route.fulfill({ json: own() });
      if (path.includes('/media-operations/')) return route.fulfill({ json: { id: aid, state: confirmed ? 'CONFIRMED' : 'PENDING' } });
      if (path.endsWith('/media-participants')) {
        nameReads++;
        return route.fulfill({ status: options.participantNames?.status || 200, json: options.participantNames?.labels ?? (options.sharedPin ? { ['p-' + self]: 'Chủ trì', ['p-' + other]: 'Sinh viên A' } : {}) });
      }
      return route.fulfill({ json: { ...meeting, presentationPinIdentity: options.sharedPin?.identity } });
    }
    sends.push({ path, key: req.headers()['idempotency-key'], body: req.postData() });
    if (options.sharedPin && path.includes('/presentation-pin')) {
      if (options.attendee) return route.fulfill({ status: 404 });
      options.sharedPin.identity = req.method() === 'DELETE' ? null : path.split('/').at(-1)!;
      return route.fulfill({ status: 204 });
    }
    if (options.uncertain && sends.length === 1) return route.fulfill({ status: 503, json: { errorCode: 'MEDIA_PROVIDER_UNAVAILABLE' } });
    if (path.endsWith('/rsvp')) {
      const payload = req.postDataJSON();
      if (!Object.hasOwn(payload, 'suggestedStartsAt') || !Object.hasOwn(payload, 'note')) {
        return route.fulfill({ status: 400, json: { errorCode: 'SCHEMA_VALIDATION' } });
      }
      attendanceConfirmed = true;
      meeting = { ...meeting, capabilities: ['READ', 'MEDIA_ACTIVE'], version: meeting.version + 1 };
      return route.fulfill({ json: meeting });
    }
    if (path.endsWith('/open')) { meeting = { ...meeting, state: 'OPEN', version: 5, mediaDesiredState: 'PRESENT' }; return route.fulfill({ json: meeting }); }
    if (path.endsWith('/admissions')) return route.fulfill({ status: 201, json: own() });
    if (path.endsWith('/join') && (options.returning || options.mockMedia)) {
      if (!meeting.capabilities.includes('MEDIA_ACTIVE')) meeting.capabilities.push('MEDIA_ACTIVE');
      return route.fulfill({ status: 200, json: {
        serverUrl: 'wss://fixture.invalid', accessToken: 'fixture', expiresAt: new Date(Date.now() + (options.mockMedia ? 60000 : -1000)).toISOString(),
      } });
    }
    if (path.endsWith('/decision')) {
      if (options.decisionUncertain && sends.filter(send => send.path === path).length === 1) return route.fulfill({ status: 503, json: { errorCode: 'MEDIA_PROVIDER_UNAVAILABLE' } });
      approved = true;
      return route.fulfill({ json: own() });
    }
    if (path.endsWith('/end')) meeting = { ...meeting, state: 'ENDING', version: 6, mediaDesiredState: 'ABSENT', mediaEnforcement: 'PENDING' };
    return route.fulfill({ status: 202, json: { id: aid, state: 'PENDING' } });
  });
  await page.goto('/tests/fixtures/group-meetings.html?' + new URLSearchParams({ self: options.attendee ? other : self, other: options.attendee ? self : other, group,
    ...(options.mockMedia ? { mockMedia: '1' } : {}), ...(options.mockNav ? { mockNav: options.mockNav } : {}),
    ...(options.ownerType ? { owner: options.ownerType } : {}),
    ...(options.blockedMic ? { blockedMic: '1' } : {}), ...(options.sharedPin || options.participantNames ? { mockPeer: '1' } : {}) }));
  if (!options.mockMedia) await page.getByRole('button', { name: 'Mở lịch họp', exact: true }).click();
  await page.getByRole('button', { name: /^Họp tích hợp test ·/ }).click();
  return { sends, nameReads: () => nameReads, arrive: () => { waiting = true; }, approve: () => { approved = true; }, revoke: () => { revoked = true; }, confirm: () => { confirmed = true; } };
}
for (const attendee of [false, true]) {
  test(`screening call shows authorized participant names for ${attendee ? 'student' : 'HR host'}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: attendee ? 1440 : 1920, height: 1080 });
    const names = { labels: { ['p-' + self]: 'Lê Mai phụ trách', ['p-' + other]: 'Huỳnh Ngọc Mai' } };
    const api = await fixture(page, { attendee, ownerType: 'SCREENING_CASE', opened: true, returning: true, mockMedia: true, participantNames: names });
    api.confirm();
    await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
    const call = page.getByRole('region', { name: 'Họp tích hợp test' });
    const own = attendee ? 'Huỳnh Ngọc Mai (Bạn)' : 'Lê Mai phụ trách (Bạn)';
    const remote = attendee ? 'Lê Mai phụ trách' : 'Huỳnh Ngọc Mai';
    await expect(call.locator('.meeting-participant-label').getByText(own, { exact: true })).toBeVisible();
    await expect(call.locator('.meeting-participant-label').getByText(remote, { exact: true })).toBeVisible();
    expect(api.nameReads()).toBeGreaterThan(0);
    await call.getByRole('button', { name: 'Phóng to trong tab' }).click();
    await call.getByRole('button', { name: 'Người tham gia (2)', exact: true }).click();
    const roster = call.getByRole('complementary', { name: 'Danh sách người tham gia' });
    await expect(roster.getByText(own, { exact: true })).toBeVisible();
    await expect(roster.getByText(remote, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('screening-participant-names.png') });
  });
}
for (const unavailable of ['masked', 'lookup-failure'] as const) {
  test(`screening call clears a previously visible name after ${unavailable}`, async ({ page }) => {
    const names: { labels: Record<string, string>; status?: number } = { labels: { ['p-' + self]: 'Lê Mai phụ trách', ['p-' + other]: 'Huỳnh Ngọc Mai' } };
    const api = await fixture(page, { ownerType: 'SCREENING_CASE', opened: true, returning: true, mockMedia: true, participantNames: names });
    api.confirm();
    await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
    const call = page.getByRole('region', { name: 'Họp tích hợp test' });
    await expect(call.locator('.meeting-participant-label').getByText('Huỳnh Ngọc Mai', { exact: true })).toBeVisible();
    const mediaCommandsBefore = api.sends.filter(send => /\/(leave|end|remove)$/.test(send.path));
    if (unavailable === 'masked') names.labels = { ['p-' + self]: 'Lê Mai phụ trách' };
    else names.status = 503;
    await expect(call.getByText('Huỳnh Ngọc Mai', { exact: true })).toHaveCount(0);
    await expect(call.locator('.meeting-participant-label').getByText('Người tham dự 1', { exact: true })).toBeVisible();
    await expect(call).toContainText('Đã kết nối');
    expect(api.sends.filter(send => /\/(leave|end|remove)$/.test(send.path))).toEqual(mediaCommandsBefore);
  });
}
test('a workspace menu changes the same tab while the floating group call stays connected', async ({ page, context }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'documentPictureInPicture', { value: undefined }));
  const api = await fixture(page, { opened: true, returning: true, mockMedia: true, mockNav: 'enterprise' });
  api.confirm();
  await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
  const call = page.getByRole('region', { name: 'Họp tích hợp test' });
  await expect(call).toContainText('Đã kết nối');
  await call.getByRole('button', { name: 'Phóng to trong tab' }).click();
  await call.getByRole('button', { name: 'Thoát phóng to trong tab' }).click();
  await page.getByRole('button', { name: 'Báo cáo và đánh giá' }).click();
  await expect(page).toHaveURL(/\/thuc-tap\/bao-cao-danh-gia$/);
  await expect(page.getByRole('heading', { name: 'Báo cáo' })).toBeVisible();
  expect(context.pages()).toHaveLength(1);
  await expect(call).toHaveClass(/meeting-call--mini/);
  await expect(call).toContainText('Đã kết nối');
  await call.getByRole('button', { name: 'Về khung họp' }).click();
  await expect(page).toHaveURL(/\/workspace\/internship\/groups$/);
  await expect(call).toHaveClass(/meeting-call--inline/);
  await expect(call).toContainText('Đã kết nối');
});
for (const { role, attendee, workspace } of [
  { role: 'HR host', attendee: false, workspace: 'enterprise' },
  { role: 'mentor attendee', attendee: true, workspace: 'enterprise' },
  { role: 'student attendee', attendee: true, workspace: 'student' },
] as const) {
  test(`picture-in-picture stays connected during workspace navigation for ${role}`, async ({ page }) => {
    const api = await fixture(page, { attendee, opened: true, returning: true, mockMedia: true, mockNav: workspace });
    test.skip(!await page.evaluate(() => 'documentPictureInPicture' in window), 'Document Picture-in-Picture is unavailable');
    api.confirm();
    await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Họp tích hợp test' })).toContainText('Đã kết nối');
    await page.getByRole('button', { name: 'Báo cáo và đánh giá' }).click();
    await expect(page.getByRole('heading', { name: 'Báo cáo' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const picture = (window as Window & { documentPictureInPicture?: { window: Window | null } }).documentPictureInPicture?.window;
      return picture?.document.querySelector('.meeting-call--picture')?.textContent;
    })).toContain('Đã kết nối');
    const endButtonVisible = await page.evaluate(() => {
      const picture = (window as Window & { documentPictureInPicture?: { window: Window | null } }).documentPictureInPicture?.window;
      const button = picture?.document.querySelector<HTMLButtonElement>('.meeting-call-end');
      button?.click();
      return !!button;
    });
    expect(endButtonVisible).toBe(!attendee);
    if (!attendee) {
      await expect.poll(() => page.evaluate(() => {
        const picture = (window as Window & { documentPictureInPicture?: { window: Window | null } }).documentPictureInPicture?.window;
        return picture?.document.querySelector('dialog[open] h2')?.textContent;
      })).toBe('Kết thúc cuộc họp cho tất cả?');
      expect(api.sends.filter(send => send.path.endsWith('/end'))).toHaveLength(0);
    }
  });
}
test('the connected host can end the meeting from expanded mode only after confirming', async ({ page }) => {
  const api = await fixture(page, { opened: true, returning: true, mockMedia: true });
  api.confirm();
  await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
  const call = page.getByRole('region', { name: 'Họp tích hợp test' });
  await call.getByRole('button', { name: 'Phóng to trong tab' }).click();
  const end = call.getByRole('button', { name: 'Kết thúc cuộc họp', exact: true });
  await expect(call.getByRole('button', { name: 'Rời cuộc họp', exact: true })).toBeVisible();
  await end.click();
  const confirm = page.getByRole('dialog', { name: 'Kết thúc cuộc họp cho tất cả?' });
  await expect(confirm.getByRole('button', { name: 'Quay lại' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(call).toHaveClass(/meeting-call--expanded/);
  expect(api.sends.filter(send => send.path.endsWith('/end'))).toHaveLength(0);
  await end.click();
  const request = page.waitForRequest(request => request.url().endsWith('/end') && request.method() === 'POST');
  await confirm.getByRole('button', { name: 'Kết thúc cho tất cả' }).click();
  expect((await request).postDataJSON()).toMatchObject({ reasonCode: 'HOST_DECISION', decisionRef: 'Chủ trì xác nhận kết thúc cuộc họp' });
  await expect(call).toHaveCount(0);
});
test('a joined host can approve and retry a waiting request without exiting the expanded call', async ({ page }) => {
  const api = await fixture(page, { opened: true, returning: true, mockMedia: true, delayedWaiting: true, decisionUncertain: true });
  api.confirm();
  await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
  const call = page.getByRole('region', { name: 'Họp tích hợp test' });
  await call.getByRole('button', { name: 'Phóng to trong tab' }).click();
  const approve = call.getByRole('button', { name: 'Cho phép vào', exact: true });
  await expect(approve).toHaveCount(0);
  api.arrive();
  await expect(approve).toBeInViewport();
  await approve.click();
  await call.getByRole('button', { name: 'Thử lại duyệt vào phòng' }).click();
  await expect(approve).toHaveCount(0);
  await expect(call).toHaveClass(/meeting-call--expanded/);
  const decisions = api.sends.filter(send => send.path.endsWith('/decision'));
  expect(decisions).toHaveLength(2);
  expect(decisions[0]).toEqual(decisions[1]);
  expect(JSON.parse(decisions[0].body!)).toEqual({ expectedVersion: 1, decision: 'APPROVE' });
});
test('a host can pin a participant for the other viewer and clear that shared pin', async ({ page, context }) => {
  const guestPage = await context.newPage();
  const sharedPin = { identity: null };
  const [hostApi, guestApi] = await Promise.all([
    fixture(page, { opened: true, returning: true, mockMedia: true, sharedPin }),
    fixture(guestPage, { attendee: true, opened: true, returning: true, mockMedia: true, sharedPin }),
  ]);
  hostApi.confirm();
  guestApi.confirm();
  await Promise.all([page, guestPage].map(view => view.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click()));
  const shared = page.getByRole('button', { name: 'Ghim Sinh viên A cho mọi người', exact: true });
  await expect(shared).toBeVisible();
  await expect(shared.locator('path')).toHaveAttribute('d', /^m16 3/);
  await shared.focus();
  await shared.click();
  const guestTile = guestPage.locator('.meeting-participant').filter({ hasText: 'Sinh viên A' });
  await expect(guestTile.getByText('Ghim chung')).toBeVisible();
  await expect(guestTile).toHaveAttribute('data-pinned', 'true');
  await expect(guestPage.getByRole('button', { name: /cho mọi người/ })).toHaveCount(0);
  await shared.focus();
  await shared.click();
  await expect(guestTile).toHaveAttribute('data-pinned', 'false');
});
test('reload restores the same meeting while explicit leave clears recovery', async ({ page }) => {
  const api = await fixture(page, { attendee: true, opened: true, returning: true, mockMedia: true });
  api.confirm();
  await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Bật micro', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Bật micro', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tắt micro', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Bật micro', exact: true })).toBeVisible({ timeout: 16000 });
  expect(api.sends.filter(send => send.path.endsWith('/join'))).toHaveLength(2);
  expect(api.sends.every(send => send.path.startsWith('/meetings/' + id + '/'))).toBe(true);
  await page.getByRole('button', { name: 'Rời cuộc họp', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Họp tích hợp test ·/ })).toBeVisible();
  expect(api.sends.filter(send => send.path.endsWith('/join'))).toHaveLength(2);
});
test('blocked microphone shows the consent problem and exposes input settings', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { value: 'Win32' }));
  const api = await fixture(page, { attendee: true, opened: true, returning: true, mockMedia: true, blockedMic: true });
  api.confirm();
  await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
  await page.getByRole('button', { name: 'Bật micro', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Trong Cài đặt Windows > Quyền riêng tư > Micro');
  await page.getByText('Cài đặt micro', { exact: true }).click();
  const input = page.getByLabel('Thiết bị đầu vào');
  await expect(input).toBeVisible();
  expect((await input.boundingBox())!.width).toBeGreaterThan(180);
});
test('the floating meeting shows one full-width tile without a stage scrollbar', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'documentPictureInPicture', {
      value: { requestWindow: async () => window.open('about:blank', '_blank', 'popup,width=396,height=346') },
    });
  });
  await page.goto('/tests/fixtures/group-meetings.html?preview=call');
  const popupReady = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Mở cửa sổ nổi của trình duyệt' }).click();
  const popup = await popupReady;
  await popup.setViewportSize({ width: 396, height: 346 });
  const controls = popup.getByRole('group', { name: 'Điều khiển cuộc họp' });
  await expect(controls.getByRole('button')).toHaveCount(4);
  for (const label of ['Bật micro', 'Bật camera', 'Chia sẻ màn hình', 'Rời cuộc họp']) {
    const button = controls.getByRole('button', { name: label, exact: true });
    await expect(button).toHaveText('');
    await expect(button).toHaveAttribute('title', label);
    await expect(button).toHaveCSS('width', '44px');
  }
  const card = popup.locator('.meeting-participant:visible');
  await expect(card).toHaveCount(1);
  await expect.poll(() => card.evaluate(node => {
    const stage = node.closest('.meeting-stage')!;
    const video = node.querySelector('.meeting-participant-video')!;
    return Math.abs(stage.clientWidth - video.clientWidth) <= 2 && stage.scrollHeight <= stage.clientHeight;
  })).toBe(true);
});
test('a transient sync failure clears after the next successful poll while the call stays connected', async ({ page }) => {
  const api = await fixture(page, { attendee: true, opened: true, returning: true, mockMedia: true });
  api.confirm();
  await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
  const call = page.getByRole('region', { name: 'Họp tích hợp test' });
  await expect(call).toBeVisible();
  await page.route('**/api/v1/meetings/' + id, route => route.fulfill({ status: 503 }), { times: 1 });
  const sync = call.getByText('Đang đồng bộ lại trạng thái cuộc họp…');
  await expect(sync).toBeVisible();
  await expect(call.getByText('Đã kết nối', { exact: true })).toBeVisible();
  await expect(sync).toBeHidden();
});
for (const attendee of [true, false]) {
  test(`returning ${attendee ? 'student' : 'host'} closes the stale connection and joins the same room in one action`, async ({ page }) => {
    const api = await fixture(page, { attendee, opened: true, returning: true });
    await expect(page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Vào lại cuộc họp', exact: true }).click();
    await expect(page.getByText('Đang chuẩn bị vào lại cuộc họp…')).toBeVisible();
    expect(api.sends.map(send => send.path.split('/').at(-1))).toEqual(['leave']);
    api.confirm();
    await expect.poll(() => api.sends.map(send => send.path.split('/').at(-1))).toEqual(['leave', 'admissions', 'join']);
    expect(api.sends.every(send => send.path.startsWith('/meetings/' + id + '/'))).toBe(true);
    expect(JSON.parse(api.sends[2].body!)).toEqual({ admissionId: aid, scheduleVersion: 1 });
  });
}
test('an open meeting explains when the video service is unavailable', async ({ page }) => {
  await fixture(page, { opened: true, mediaDisabled: true });
  await expect(page.getByText(/Phòng đang mở nhưng kết nối gọi video chưa khả dụng/)).toBeVisible();
});
test('a mentor invited to another organizer’s group meeting sees attendee controls', async ({ page }) => {
  await fixture(page, { attendee: true, opened: true, canOrganize: true });
  await expect(page.locator('.mt-people-block')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Tạo cuộc họp', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Quay lại danh sách', exact: true }).click();
  await expect(page.getByRole('button', { name: '+ Tạo cuộc họp', exact: true })).toBeVisible();
});
test('an unconfirmed attendee can confirm and then request admission without leaving the room screen', async ({ page }) => {
  const api = await fixture(page, { attendee: true, opened: true, unconfirmed: true });
  await expect(page.getByRole('button', { name: 'Tải lại trạng thái họp', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xác nhận tham dự', exact: true }).click();
  await expect(page.locator('.mt-invitation-summary')).toContainText('Tham dự');
  await page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đang chờ duyệt' })).toBeVisible();
  expect(api.sends.map(send => send.path.split('/').at(-1))).toEqual(['rsvp', 'admissions']);
  expect(JSON.parse(api.sends[0].body!)).toEqual({ expectedVersion: 3, response: 'ACCEPT', suggestedStartsAt: null, note: null });
});
test('a host can get fresh approval when the previous admission expires during join', async ({ page }) => {
  const api = await fixture(page, { opened: true });
  api.approve();
  await page.route('**/api/v1/meetings/*/join', route => route.fulfill({ status: 409, json: { errorCode: 'ADMISSION_EXPIRED' } }));
  await page.getByRole('button', { name: 'Chuẩn bị vào phòng', exact: true }).click();
  await page.getByRole('button', { name: 'Vào cuộc họp', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Quyền vào phòng đã hết hạn.');
  await page.getByRole('button', { name: 'Chuẩn bị vào phòng', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Vào cuộc họp', exact: true })).toBeEnabled();
  expect(api.sends.filter(send => send.path.endsWith('/admissions'))).toHaveLength(2);
});
test('a retained connection can be cleared before asking for a fresh admission', async ({ page }) => {
  const api = await fixture(page, { opened: true });
  api.approve();
  await page.route('**/api/v1/meetings/*/join', route => route.fulfill({ status: 409, json: { errorCode: 'MEDIA_SESSION_ACTIVE' } }));
  await page.getByRole('button', { name: 'Chuẩn bị vào phòng', exact: true }).click();
  await page.getByRole('button', { name: 'Vào cuộc họp', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Máy chủ còn giữ lượt kết nối trước.');
  await page.getByRole('button', { name: 'Đóng lượt kết nối trước', exact: true }).click();
  await expect(page.getByText('Đang đóng lượt kết nối trước…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chuẩn bị vào phòng', exact: true })).toHaveCount(0);
  api.confirm();
  await expect(page.getByRole('button', { name: 'Chuẩn bị vào phòng', exact: true })).toBeEnabled();
});
test('an attendee can clear a consumed admission when the connection fails', async ({ page }) => {
  const api = await fixture(page, { attendee: true, opened: true });
  await page.route('**/api/v1/meetings/*/join', route => route.fulfill({ json: {
    serverUrl: 'wss://fixture.invalid', accessToken: 'fixture', expiresAt: new Date(Date.now() - 1000).toISOString(),
  } }));
  await page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true }).click();
  api.approve();
  await expect(page.getByRole('alert')).toContainText('Máy chủ đã cấp quyền nhưng trình duyệt chưa kết nối được.');
  await expect(page.getByRole('button', { name: 'Thử lại thao tác phòng họp' })).toHaveCount(0);
  await expect(page.getByText('Yêu cầu vào phòng:', { exact: false })).toHaveCount(0);
  api.confirm();
  await page.getByRole('button', { name: 'Đóng lượt kết nối trước', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true })).toBeEnabled();
});
test('open provider uncertainty freezes parent and retries exact command without false OPEN', async ({ page }) => { const api = await fixture(page, { uncertain: true }); await page.getByRole('button', { name: 'Mở phòng họp', exact: true }).click(); await expect(page.getByRole('alert')).toContainText('Chưa xác nhận'); await expect(page.getByRole('button', { name: 'Đóng lịch họp', exact: true })).toBeDisabled(); await expect(page.getByRole('status').filter({ hasText: 'Đã lên lịch' })).toBeVisible(); await page.getByRole('button', { name: 'Thử lại thao tác phòng họp', exact: true }).click(); await expect(page.getByRole('region', { name: 'Danh sách phòng chờ' })).toBeVisible(); expect(api.sends[1]).toEqual(api.sends[0]); });
for (const canOrganize of [false, true]) {
  test(`an invited ${canOrganize ? 'mentor' : 'student'} joins automatically after the host approves`, async ({ page }) => {
    const api = await fixture(page, { attendee: true, opened: true, canOrganize, mockMedia: true });
    await expect(page.locator('.mt-people-block')).toHaveCount(0);
    await expect(page.locator('.mt-invitation-summary')).toContainText('Phản hồi của bạn');
    await page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đang chờ duyệt' })).toBeVisible();
    expect(api.sends.filter(send => send.path.endsWith('/join'))).toHaveLength(0);
    api.approve();
    const call = page.getByRole('region', { name: 'Họp tích hợp test' });
    await expect(call.getByText('Đã kết nối', { exact: true })).toBeVisible();
    await expect(call.getByRole('button', { name: 'Bật micro', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(call.getByRole('button', { name: 'Bật camera', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('button', { name: 'Kết thúc cuộc họp', exact: true })).toHaveCount(0);
    expect(api.sends.filter(send => send.path.endsWith('/join'))).toHaveLength(1);
  });
}
test('host approves current admission with exact CAS and no credential in queue', async ({ page }) => { const api = await fixture(page, { opened: true }); const roster = page.locator('.mt-people-block');
  await expect(roster.getByRole('list')).toBeHidden();
  await roster.getByRole('button', { name: 'Mở rộng danh sách người tham dự' }).click();
  await expect(roster.getByRole('list')).toBeVisible();
  const collapse = roster.getByRole('button', { name: 'Thu gọn danh sách người tham dự' });
  await collapse.click();
  await expect(roster.getByRole('list')).toBeHidden();
  await expect(roster.getByText('Người tham dự (2)', { exact: true })).toBeVisible();
  await roster.getByRole('button', { name: 'Mở rộng danh sách người tham dự' }).press('Enter');
  await expect(roster.getByRole('list')).toBeVisible();
  await page.getByRole('button', { name: 'Quay lại danh sách', exact: true }).click();
  await page.getByRole('button', { name: /^Họp tích hợp test ·/ }).click();
  await expect(roster.getByRole('list')).toBeHidden();
  await page.getByRole('button', { name: 'Cho phép vào', exact: true }).click(); await expect.poll(() => api.sends.filter(x => x.path.endsWith('/decision')).length).toBe(1); const sent = api.sends.find(x => x.path.endsWith('/decision'))!; expect(JSON.parse(sent.body!)).toEqual({ expectedVersion: 1, decision: 'APPROVE' }); expect(await page.locator('body').innerText()).not.toContain('accessToken'); });
test('ending response stays pending until provider operation is confirmed', async ({ page }) => { const api = await fixture(page, { opened: true });
  const reason = page.getByLabel('Lý do thao tác', { exact: true });
  await expect(reason).toBeHidden();
  await page.getByText('Quản lý phiên họp', { exact: true }).click();
  await reason.fill('Hoàn thành buổi họp'); await page.getByRole('button', { name: 'Kết thúc cuộc họp', exact: true }).click();await page.getByRole('dialog').getByRole('button',{name:'Kết thúc cho tất cả',exact:true}).click(); await expect(page.getByRole('status').filter({ hasText: 'Xử lý thu hồi:' })).toContainText('Đang chờ xác nhận'); await expect(page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true })).toHaveCount(0); api.confirm(); await expect(page.getByRole('status').filter({ hasText: 'Xử lý thu hồi:' })).toContainText('Đã xác nhận'); expect(JSON.parse(api.sends[0].body!)).toMatchObject({ expectedVersion: 3, reasonCode: 'HOST_DECISION' }); });
test('remove selects an invited member and does not claim immediate enforcement', async ({ page }) => { const api = await fixture(page, { opened: true });
  const reason = page.getByLabel('Lý do thao tác', { exact: true });
  await expect(reason).toBeHidden();
  await page.getByText('Quản lý phiên họp', { exact: true }).click();
  await reason.fill('Quyền tham dự kết thúc'); await page.getByRole('combobox', { name: 'Người dự cần loại', exact: true }).selectOption(other); await page.getByRole('button', { name: 'Loại người dự', exact: true }).click();await page.getByRole('dialog').getByRole('button',{name:'Xác nhận loại người dự',exact:true}).click(); await expect(page.getByRole('status').filter({ hasText: 'Xử lý thu hồi:' })).toContainText('Đang chờ xác nhận'); expect(api.sends[0].path).toContain('/participants/' + other + '/remove'); });
test('revoked meeting clears admission details and controls', async ({ page }) => { const api = await fixture(page, { attendee: true, opened: true }); await page.getByRole('button', { name: 'Xin vào phòng chờ', exact: true }).click(); await expect(page.getByRole('status').filter({ hasText: 'Đang chờ duyệt' })).toBeVisible(); api.revoke(); await expect(page.getByRole('alert')).toContainText('Bạn không còn quyền truy cập lịch họp này.'); await expect(page.getByRole('status').filter({ hasText: 'Yêu cầu vào phòng:' })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Vào cuộc họp', exact: true })).toHaveCount(0); });
test('media management fits mobile without a manual identity field', async ({ page }) => { await page.setViewportSize({ width: 390, height: 844 }); await fixture(page, { opened: true }); await page.getByText('Quản lý phiên họp',{exact:true}).click(); await expect(page.getByRole('combobox', { name: 'Người dự cần loại', exact: true })).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); });

test('slow queue reads cannot starve confirmed media operations during periodic refresh',async({page})=>{await fixture(page,{opened:true});let slow=0;await page.route('**/api/v1/meetings/*/admissions',async route=>{if(route.request().method()!=='GET')return route.fallback();slow++;await new Promise(resolve=>setTimeout(resolve,4200));return route.fulfill({json:{content:[]}});});await page.getByText('Quản lý phiên họp',{exact:true}).click();await page.getByLabel('Lý do thao tác',{exact:true}).fill('Delayed current queue fixture');await page.getByRole('combobox', { name: 'Người dự cần loại', exact: true }).selectOption(other);await page.getByRole('button',{name:'Loại người dự',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Xác nhận loại người dự',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Xử lý thu hồi:'})).toContainText('Đang chờ xác nhận');await page.route('**/api/v1/meetings/*/media-operations/*',route=>route.fulfill({json:{id:aid,state:'CONFIRMED'}}));await expect(page.getByRole('status').filter({hasText:'Xử lý thu hồi:'})).toContainText('Đã xác nhận');expect(slow).toBeGreaterThan(0);});

test('ending a meeting requires explicit confirmation and Escape sends no provider operation',async({page})=>{const api=await fixture(page,{opened:true});await page.getByText('Quản lý phiên họp',{exact:true}).click();await page.getByLabel('Lý do thao tác',{exact:true}).fill('Human confirmed closure');await page.getByRole('button',{name:'Kết thúc cuộc họp',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();expect(api.sends).toHaveLength(0);await page.keyboard.press('Escape');expect(api.sends).toHaveLength(0);await expect(page.getByRole('button',{name:'Kết thúc cuộc họp',exact:true})).toBeFocused();});
test('opening a room updates the calendar card from the same authoritative response',async({page})=>{await fixture(page);await page.getByRole('button',{name:'Mở phòng họp',exact:true}).click();await expect(page.getByRole('status').filter({ hasText: 'Đang diễn ra' })).toBeVisible(); await page.getByRole('button', { name: 'Quay lại danh sách', exact: true }).click(); await expect(page.getByRole('button',{name:/^Họp tích hợp test ·/})).toContainText('Đang diễn ra');await expect(page.getByRole('button',{name:/^Họp tích hợp test ·/})).not.toContainText('Đã lên lịch');});

test('UIUX visual audit of waiting room and ending confirmation',async({page})=>{test.skip(process.env.UIUX_CAPTURE!=='true','Visual capture opt-in');await fixture(page,{opened:true});await page.getByText('Quản lý phiên họp',{exact:true}).click();await page.getByLabel('Lý do thao tác',{exact:true}).fill('Buổi trao đổi đã hoàn tất');await captureWorkspaceUi(page,'NGAY3_PHONG_CHO');await page.getByRole('button',{name:'Kết thúc cuộc họp',exact:true}).click();await captureWorkspaceUi(page,'NGAY3_XAC_NHAN_KET_THUC');await page.keyboard.press('Escape');});
