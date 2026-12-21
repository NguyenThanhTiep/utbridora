import { expect, test } from '@playwright/test';
import { readRoute } from '../src/routing/routes';

for (const width of [390, 1440]) {
  test(`marketing assistant safely opens a published article at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await page.route('**/api/v1/**', route => route.fulfill({ json: [] }));
    await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'assistant-csrf' } }));
    await page.route('**/api/v1/public-articles/' + id, route => route.fulfill({ json: { id, title: 'Bài viết đã công bố', content: 'Nội dung bài viết' } }));
    await page.route('**/api/v1/public-assistant/chat', route => {
      expect(route.request().headers()['x-csrf-token']).toBe('assistant-csrf');
      expect(route.request().postDataJSON()).toMatchObject({ audienceHint: 'STUDENT', message: 'Có bài viết nào mới?', history: [] });
      return route.fulfill({ json: {
        mode: 'local-ml', intent: 'PUBLIC_ARTICLE', confidence: 0.93, reply: 'Đọc bài sau <img src=x>', suggestions: ['Tìm hiểu quy trình'], actions: [
          { label: 'Đọc bài đã công bố', type: 'article', target: id },
          { label: 'Liên kết ngoài', type: 'link', target: '//example.test' },
        ],
      } });
    });
    await page.goto('/mang-luoi-doi-tac');
    await page.locator('#ut-chat-launch').click();
    const panel = page.locator('#ut-chat-panel');
    await panel.getByRole('button', { name: 'Sinh viên', exact: true }).click();
    const box = await panel.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? width) + (box?.width ?? width)).toBeLessThanOrEqual(width + 1);
    await panel.getByRole('button', { name: 'Có bài viết nào mới?' }).click();
    await expect(panel.getByRole('log')).toContainText('Đọc bài sau <img src=x>');
    await expect(panel.getByRole('log').locator('img')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Liên kết ngoài' })).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Tìm hiểu quy trình' })).toBeVisible();
    await panel.getByRole('button', { name: 'Đọc bài đã công bố' }).click();
    await expect(page.locator('#portal-reader')).toBeVisible();
    await expect(page.locator('#portal-reader').getByRole('heading')).toHaveText('Bài viết đã công bố');
    await page.keyboard.press('Escape');
    if (width === 390) await page.locator('#ut-chat-launch').click();
    await panel.getByRole('button', { name: 'Xóa lịch sử' }).click();
    await expect(panel.getByRole('log')).not.toContainText('Đọc bài sau');
    expect(errors).toEqual([]);
  });
}

test('portal assistant opens a status page without losing the current portal scope', async ({ page }) => {
  const org = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const school = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const term = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  await page.route('**/api/v1/**', route => route.fulfill({ json: { content: [], totalPages: 0 } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    userId: 'assistant-user', email: 'demo@example.test', displayName: 'Demo HR', memberships: [{ role: 'ENTERPRISE', organizationId: org }],
  } }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [
    { role: 'ENTERPRISE', organizationId: org, permissions: ['cooperation:enterprise:create'] },
  ] }));
  await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({ json: [{ id: org, name: 'Demo', type: 'ENTERPRISE' }] }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'portal-csrf' } }));
  await page.route('**/api/v1/assistant/chat', route => {
    expect(route.request().headers()['x-csrf-token']).toBe('portal-csrf');
    expect(route.request().postDataJSON()).toMatchObject({ currentPath: '/enterprise/overview', currentScreen: 'demands', message: 'Đề nghị hợp tác đã được duyệt chưa?' });
    return route.fulfill({ json: { mode: 'local-ml', intent: 'STATUS_GUIDANCE', confidence: 1, reply: 'Mở Hợp tác để xem trạng thái mới nhất.', actions: [{ label: 'Hợp tác', type: 'route', target: '/enterprise/cooperations' }], suggestions: [] } });
  });
  const scope = new URLSearchParams({ orgId: org, schoolId: school, termId: term });
  await page.goto('/enterprise/overview?' + scope);
  await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
  await page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' }).fill('Đề nghị hợp tác đã được duyệt chưa?');
  await page.getByRole('button', { name: 'Gửi câu hỏi', exact: true }).click();
  const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
  await expect(log).toContainText('Mở Hợp tác để xem trạng thái mới nhất.');
  await expect(log).toContainText('Nguồn: nội bộ / nhập tay.');
  await expect(page.getByText('0 token')).toHaveCount(0);
  await expect(log.getByRole('button', { name: 'Hữu ích', exact: true })).toBeVisible();
  await log.getByRole('button', { name: 'Đi tới: Hợp tác', exact: true }).click();
  await expect.poll(() => {
    const { pathname, search } = new URL(page.url());
    return readRoute(pathname, search);
  }).toMatchObject({ screen: 'demands', portalPage: 'cooperations', orgId: org, schoolId: school, termId: term });
  await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
  await expect(log).toContainText('Mở Hợp tác để xem trạng thái mới nhất.');
});
