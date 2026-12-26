import { expect, test } from '@playwright/test';
import { readRoute } from '../src/routing/routes';
import { signOutFromAccountMenu } from './helpers/workspace';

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

test.describe('Local AI fixtures', () => {
  const org = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/**', route => route.fulfill({ json: { content: [], totalPages: 0 } }));
    await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
      userId: 'assistant-fixture-user', email: 'demo@example.test', displayName: 'Demo HR',
      memberships: [{ role: 'ENTERPRISE', organizationId: org }],
    } }));
    await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [
      { role: 'ENTERPRISE', organizationId: org, permissions: ['cooperation:enterprise:create'] },
    ] }));
    await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({ json: [{ id: org, name: 'Demo', type: 'ENTERPRISE' }] }));
    await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: {
      headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf',
    } }));
  });

  for (const eligibilityStatus of [200, 503]) {
    test(`previews 5 Java interns, edits to 7 and cancels without a demand write (eligibility ${eligibilityStatus})`, async ({ page }, testInfo) => {
      const writes: string[] = [];
      let eligibilityCalls = 0;
      await page.route('**/api/v1/t3/context-assignments/me', route => route.fulfill({ json: [] }));
      await page.route('**/api/v1/partner-discovery/eligibility', route => {
        eligibilityCalls += 1;
        return route.fulfill({
          status: eligibilityStatus,
          json: eligibilityStatus === 503 ? { errorCode: 'DEPENDENCY_UNAVAILABLE' } : { eligible: false },
        });
      });
      await page.route('**/api/v1/enterprise/demands**', route => {
        if (route.request().method() !== 'GET') writes.push(route.request().method());
        return route.fulfill({ json: { content: [], totalPages: 0 } });
      });
      await page.route('**/api/v1/assistant/chat', route => {
        expect(route.request().headers()['x-csrf-token']).toBe('fixture-csrf');
        expect(route.request().postDataJSON().message).toBe('Tuyển 5 thực tập sinh Java');
        return route.fulfill({ json: {
          mode: 'mock', intent: 'create_internship_draft', confidence: 0, actions: [], suggestions: [], alternatives: [],
          reply: 'Bạn muốn tuyển sinh viên trường nào và trong học kỳ nào?',
          fixture: { modelVersion: 'mock-v0.1', draft: { quantity: 5, skillCandidates: ['Java'] }, source: null },
        } });
      });
      await page.goto('/enterprise/overview?orgId=' + org);
      await expect.poll(() => eligibilityCalls).toBeGreaterThan(0);
      const scopeWarning = page.getByText('Chưa tải được một số phạm vi.', { exact: false });
      if (eligibilityStatus === 503) {
        await expect(scopeWarning).toBeVisible();
        const callsBeforeReload = eligibilityCalls;
        await page.getByRole('button', { name: 'Tải lại phạm vi', exact: true }).click();
        await expect.poll(() => eligibilityCalls).toBeGreaterThan(callsBeforeReload);
        await expect(scopeWarning).toBeVisible();
        await scopeWarning.screenshot({ path: testInfo.outputPath('scope-warning.png') });
      }
      await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
      await page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' }).fill('Tuyển 5 thực tập sinh Java');
      await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
      const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
      await expect(log).toContainText('Bạn muốn tuyển sinh viên trường nào và trong học kỳ nào?');
      await expect(log).toContainText('mock-v0.1');
      if (eligibilityStatus === 200) await expect(scopeWarning).toBeHidden();
      await log.getByRole('button', { name: 'Xem trước bản nháp' }).click();
      const dialog = page.getByRole('dialog', { name: 'Bản xem trước nhu cầu' });
      const quantity = dialog.getByRole('spinbutton', { name: 'Số lượng vị trí' });
      await expect(quantity).toHaveValue('5');
      await expect(dialog).toContainText('Gợi ý kỹ năng cần đối chiếu danh mục: Java');
      await quantity.fill('7');
      await expect(quantity).toHaveValue('7');
      await expect(dialog.getByRole('button', { name: 'Lưu bản nháp' })).toHaveCount(0);
      await dialog.screenshot({ path: testInfo.outputPath('g1-preview.png') });
      await dialog.getByRole('button', { name: 'Hủy xem trước' }).click();
      await expect(dialog).toHaveCount(0);
      await log.getByRole('button', { name: 'Xem trước bản nháp' }).click();
      await expect(quantity).toHaveValue('5');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      expect(writes).toEqual([]);
    });
  }

  test('shows fixture failures and preserves each question', async ({ page }, testInfo) => {
    const failures = new Map([
      ['Thử model bận', { status: 503, errorCode: 'ASSISTANT_FIXTURE_BUSY', message: 'Trợ lý thử nghiệm đang bận' }],
      ['Thử khác phạm vi', { status: 403, errorCode: 'ASSISTANT_FIXTURE_FORBIDDEN', message: 'Yêu cầu nằm ngoài phạm vi thử nghiệm được phép' }],
      ['Thử phản hồi sai định dạng', { status: 502, errorCode: 'ASSISTANT_FIXTURE_INVALID', message: 'Trợ lý thử nghiệm trả kết quả không hợp lệ' }],
      ['Thử khi mock đã dừng', { status: 503, errorCode: 'ASSISTANT_FIXTURE_UNAVAILABLE', message: 'Chưa kết nối được trợ lý thử nghiệm' }],
    ]);
    await page.route('**/api/v1/assistant/chat', route => {
      const failure = failures.get(route.request().postDataJSON().message);
      if (!failure) throw new Error('Unexpected fixture failure case');
      return route.fulfill({ status: failure.status, json: { errorCode: failure.errorCode } });
    });
    await page.goto('/enterprise/overview?orgId=' + org);
    await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
    const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
    const status = page.getByRole('log', { name: 'Cuộc trò chuyện' }).getByRole('status');
    for (const [message, { message: expected, errorCode }] of failures) {
      await input.fill(message);
      await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
      await expect(status).toContainText(expected);
      await expect(input).toHaveValue(message);
      await page.locator('.portal-assistant-panel').screenshot({ path: testInfo.outputPath('g5-' + errorCode + '.png') });
    }
    await expect(page.getByRole('button', { name: 'Xem trước bản nháp' })).toHaveCount(0);
  });

  for (const failure of [
    { status: 504, errorCode: 'TIMEOUT', notice: 'Chưa kết nối được trợ lý. Bạn có thể thử lại câu hỏi.' },
    { status: 429, errorCode: 'RATE_LIMITED', notice: 'Bạn đã gửi nhiều câu hỏi. Vui lòng thử lại sau.' },
  ]) {
    test(`G5 assistant recovers from HTTP ${failure.status} without auto retry or losing the question`, async ({ page }, testInfo) => {
      const question = 'Hạn nộp hồ sơ là ngày nào?';
      const requests: { conversation: string; message: string }[] = [];
      const writes: string[] = [];
      page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (request.method() !== 'GET' && (path.startsWith('/api/v1/enterprise/demands')
            || path.startsWith('/api/v1/enterprise/cooperations'))) writes.push(path);
      });
      await page.route('**/api/v1/assistant/chat', route => {
        const request = route.request();
        const body = request.postDataJSON();
        requests.push({ conversation: request.headers()['x-assistant-conversation'], message: body.message });
        expect(body.message).toBe(question);
        if (requests.length === 1) {
          return route.fulfill({
            status: failure.status,
            headers: failure.status === 429 ? { 'Retry-After': '1' } : {},
            json: { errorCode: failure.errorCode },
          });
        }
        expect(requests).toHaveLength(2);
        return route.fulfill({ json: {
          reply: 'Hạn nộp hồ sơ là ngày 14/05/2027.', mode: 'mock', intent: 'document_qa',
          confidence: 0, actions: [], suggestions: [],
          fixture: { modelVersion: 'mock-v0.1', draft: null, source: { documentId: 'R01-1', version: '0.1', page: 2 } },
        } });
      });
      await page.goto('/enterprise/overview?orgId=' + org);
      await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
      const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
      const send = page.getByRole('button', { name: 'Gửi câu hỏi' });
      const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
      const panel = page.locator('.portal-assistant-panel');
      await input.fill(question);
      await send.click();
      await expect(log.getByRole('status')).toContainText(failure.notice);
      await expect(input).toHaveValue(question);
      await expect(send).toBeEnabled();
      await expect(log.locator('.portal-assistant-message.is-assistant')).toHaveCount(0);
      await panel.screenshot({ path: testInfo.outputPath(`g5-http-${failure.status}.png`) });
      // The second response represents the provider being ready again. Retry remains an explicit user action.
      expect(requests).toHaveLength(1);
      expect(requests[0].conversation).toBeTruthy();
      await send.click();
      await expect(log.locator('.portal-assistant-message.is-assistant')).toHaveCount(1);
      await expect(log).toContainText('Nguồn mẫu: R01-1 · 0.1 · trang 2');
      await expect(input).toHaveValue('');
      await expect(log.getByRole('status')).toHaveCount(0);
      expect(requests[1]).toEqual(requests[0]);
      expect(writes).toEqual([]);
      await panel.screenshot({ path: testInfo.outputPath(`g5-http-${failure.status}-recovered.png`) });
    });
  }

  test('G5 assistant isolates R01 history after logout and login as another account', async ({ page }, testInfo) => {
    const first = { userId: 'fixture-account-a', email: 'account-a@example.test', displayName: 'Demo A', memberships: [{ role: 'ENTERPRISE', organizationId: org }] };
    const second = { userId: 'fixture-account-b', email: 'account-b@example.test', displayName: 'Demo B', memberships: [{ role: 'ENTERPRISE', organizationId: org }] };
    let user: typeof first | null = first;
    let logoutCalls = 0;
    let loginCalls = 0;
    await page.route('**/api/v1/auth/me', route => user
      ? route.fulfill({ json: user })
      : route.fulfill({ status: 401, json: { errorCode: 'SESSION_EXPIRED' } }));
    await page.route('**/api/v1/auth/logout', route => {
      expect(user?.userId).toBe(first.userId);
      logoutCalls++;
      user = null;
      return route.fulfill({ status: 204 });
    });
    await page.route('**/api/v1/auth/login', route => {
      expect(user).toBeNull();
      expect(route.request().postDataJSON().email).toBe(second.email);
      loginCalls++;
      user = second;
      return route.fulfill({ json: second });
    });
    const calls: { userId: string; conversation: string; history: unknown[] }[] = [];
    const evidence = 'Hạn nộp hồ sơ là ngày 14/05/2027.';
    const askText = 'Còn hạn nộp?';
    await page.route('**/api/v1/assistant/chat', route => {
      expect(user).not.toBeNull();
      const request = route.request();
      expect(request.headers()['x-organization-id']).toBe(org);
      const body = request.postDataJSON();
      calls.push({ userId: user!.userId, conversation: request.headers()['x-assistant-conversation'], history: body.history });
      const hasContext = user?.userId === first.userId;
      return route.fulfill({ json: {
        reply: hasContext ? evidence : 'Bạn muốn hỏi tài liệu nào? Hãy chọn tài liệu mẫu trước.',
        mode: hasContext ? 'mock' : 'rule', intent: 'document_qa', confidence: 0, actions: [], suggestions: [],
        fixture: { modelVersion: 'mock-v0.1', draft: null, source: hasContext ? { documentId: 'R01-1', version: '0.1', page: 2 } : null },
      } });
    });
    await page.goto('/enterprise/overview?orgId=' + org);
    const open = page.getByRole('button', { name: 'Mở trợ lý UTBridora' });
    const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
    const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
    const send = page.getByRole('button', { name: 'Gửi câu hỏi' });
    const panel = page.locator('.portal-assistant-panel');
    await open.click();
    await input.fill(askText);
    await send.click();
    await expect(log).toContainText('Nguồn mẫu: R01-1 · 0.1 · trang 2');
    await panel.screenshot({ path: testInfo.outputPath('g5-account-a-r01.png') });
    await page.getByRole('button', { name: 'Đóng trợ lý', exact: true }).click();
    await signOutFromAccountMenu(page);
    await expect(log).toHaveCount(0);
    expect(logoutCalls).toBe(1);
    await page.screenshot({ path: testInfo.outputPath('g5-account-logged-out.png') });

    await page.getByLabel('Email', { exact: true }).fill(second.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill('Test-only-password-123!');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tổng quan doanh nghiệp', exact: true })).toBeVisible();
    await open.click();
    await expect(log).not.toContainText(evidence);
    await expect(log).not.toContainText('Nguồn mẫu');
    await expect(input).toHaveValue('');
    await input.fill(askText);
    await send.click();
    await expect(log).toContainText('Bạn muốn hỏi tài liệu nào?');
    await expect(log).not.toContainText(evidence);
    await expect(log).not.toContainText('Nguồn mẫu');
    expect(loginCalls).toBe(1);
    expect(calls).toHaveLength(2);
    expect(calls.map(call => call.userId)).toEqual([first.userId, second.userId]);
    expect(calls[0].conversation).toBeTruthy();
    expect(calls[1].conversation).toBeTruthy();
    expect(calls[1].conversation).not.toBe(calls[0].conversation);
    expect(calls[1].history).toEqual([]);
    await panel.screenshot({ path: testInfo.outputPath('g5-account-b-isolated.png') });
  });

  test('renders a citation on its own answer and preserves a retry after changing documents', async ({ page }, testInfo) => {
    const firstDocument = { documentId: 'DEMO-001', version: 'synthetic-v1', page: 2 };
    const replies = [
      { message: 'Chọn tài liệu DEMO-001', reply: 'Đã chọn tài liệu mẫu DEMO-001.', source: null },
      { message: 'Còn hạn nộp?', reply: 'Hạn nộp là 14/05/2027.', source: firstDocument },
      { message: 'Đổi sang DEMO-002', reply: 'Đã chọn tài liệu mẫu DEMO-002.', source: null },
      { message: 'Hạn nộp là ngày nào?', error: true },
      { message: 'Hạn nộp là ngày nào?', reply: 'Fixture chưa có dữ kiện trả lời cho tài liệu DEMO-002.', source: null },
      { message: 'Đổi sang DEMO-001', reply: 'Đã chọn lại tài liệu mẫu DEMO-001.', source: null },
      { message: 'Còn hạn nộp?', reply: 'Hạn nộp là 14/05/2027.', source: firstDocument },
    ];
    const conversations: string[] = [];
    await page.route('**/api/v1/assistant/chat', route => {
      const payload = route.request().postDataJSON();
      const expected = replies[conversations.length];
      expect(expected?.message).toBe(payload.message);
      conversations.push(route.request().headers()['x-assistant-conversation']);
      if (expected.error) return route.abort('connectionreset');
      return route.fulfill({ json: {
        reply: expected.reply, mode: expected.source ? 'mock' : 'rule', intent: 'document_qa',
        confidence: 0, actions: [], suggestions: [],
        fixture: { modelVersion: 'mock-v0.1', draft: null, source: expected.source },
      } });
    });

    await page.goto('/enterprise/overview?orgId=' + org);
    await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
    const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
    const send = page.getByRole('button', { name: 'Gửi câu hỏi' });
    const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
    const answers = log.locator('.portal-assistant-message.is-assistant');
    const citation = 'Nguồn mẫu: DEMO-001 · synthetic-v1 · trang 2';
    async function ask(message: string, reply: string) {
      await input.fill(message);
      await send.click();
      await expect(answers.last()).toContainText(reply);
    }
    await ask('Chọn tài liệu DEMO-001', 'Đã chọn tài liệu mẫu DEMO-001.');
    await ask('Còn hạn nộp?', 'Hạn nộp là 14/05/2027.');
    await expect(answers.last()).toContainText(citation);
    await ask('Đổi sang DEMO-002', 'Đã chọn tài liệu mẫu DEMO-002.');
    await expect(answers.last()).not.toContainText('Nguồn mẫu');

    const question = 'Hạn nộp là ngày nào?';
    await input.fill(question);
    await send.click();
    await expect(log.getByRole('status')).toContainText('Chưa kết nối được trợ lý');
    await expect(input).toHaveValue(question);
    await expect(answers).toHaveCount(3);
    await send.click();
    await expect(answers.last()).toContainText('Fixture chưa có dữ kiện trả lời cho tài liệu DEMO-002.');
    await expect(answers.last()).not.toContainText('Nguồn mẫu');
    await expect(log.getByText(citation, { exact: true })).toHaveCount(1);
    await log.screenshot({ path: testInfo.outputPath('g3-doi-tai-lieu.png') });

    await ask('Đổi sang DEMO-001', 'Đã chọn lại tài liệu mẫu DEMO-001.');
    await ask('Còn hạn nộp?', 'Hạn nộp là 14/05/2027.');
    await expect(answers.last()).toContainText(citation);
    await expect(log.getByText(citation, { exact: true })).toHaveCount(2);
    expect(conversations).toHaveLength(replies.length);
    expect(conversations[0]).toBeTruthy();
    expect(new Set(conversations).size).toBe(1);
  });

  test('renders R01 development citations, rejects stale versions and clears them on scope revocation', async ({ page }, testInfo) => {
    const source = { documentId: 'R01-1', version: '0.1', page: 2 };
    const evidence = 'Hạn nộp hồ sơ là ngày 14/05/2027.';
    const question = 'Còn hạn nộp?';
    const citation = 'Nguồn mẫu: R01-1 · 0.1 · trang 2';
    const steps = [
      { message: 'Chọn tài liệu R01-1 phiên bản 0.1', reply: 'Đã chọn tài liệu development R01-1@0.1.', source: null },
      { message: question, reply: evidence, source },
      { message: 'Đổi sang R01-3', reply: 'Đã chọn tài liệu development R01-3@0.1.', source: null },
      { message: question, reply: 'Fixture R01 chưa có dữ kiện được phép trả lời cho tài liệu R01-3@0.1.', source: null },
      { message: 'Đổi sang R01-1 phiên bản 0.2', reply: 'Đã chọn tài liệu development R01-1@0.2.', source: null },
      { message: question, reply: 'Fixture R01 chưa có dữ kiện được phép trả lời cho tài liệu R01-1@0.2.', source: null },
      { message: 'Đổi sang R01-1 phiên bản 0.1', reply: 'Đã chọn tài liệu development R01-1@0.1.', source: null },
      { message: question, reply: evidence, source },
    ];
    let calls = 0;
    let conversation: string | undefined;
    await page.route('**/api/v1/assistant/chat', route => {
      const request = route.request();
      const payload = request.postDataJSON();
      expect(request.headers()['x-organization-id']).toBe(org);
      conversation ??= request.headers()['x-assistant-conversation'];
      expect(conversation).toBeTruthy();
      expect(request.headers()['x-assistant-conversation']).toBe(conversation);
      const step = steps[calls++];
      if (!step) {
        expect(payload.message).toBe(question);
        return route.fulfill({ status: 403, json: { errorCode: 'ASSISTANT_SCOPE_REVOKED' } });
      }
      expect(payload.message).toBe(step.message);
      return route.fulfill({ json: {
        reply: step.reply, mode: step.source ? 'mock' : 'rule', intent: 'document_qa',
        confidence: 0, actions: [], suggestions: [],
        fixture: { modelVersion: 'mock-v0.1', draft: null, source: step.source },
      } });
    });
    await page.goto('/enterprise/overview?orgId=' + org);
    await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
    const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
    const send = page.getByRole('button', { name: 'Gửi câu hỏi' });
    const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
    const answers = log.locator('.portal-assistant-message.is-assistant');
    for (const [index, step] of steps.entries()) {
      await input.fill(step.message);
      await send.click();
      await expect(answers).toHaveCount(index + 1);
      await expect(answers.last()).toContainText(step.reply);
      if (step.source) await expect(answers.last()).toContainText(citation);
      else await expect(answers.last()).not.toContainText('Nguồn mẫu');
      if (index === 1) await log.screenshot({ path: testInfo.outputPath('r01-citation.png') });
      if (index === 5) await log.screenshot({ path: testInfo.outputPath('r01-stale-version.png') });
    }
    await input.fill(question);
    await send.click();
    await expect(log.getByRole('status')).toContainText('Bạn không có quyền dùng trợ lý trong tổ chức đã chọn.');
    await expect(input).toHaveValue(question);
    await expect(log.getByText(citation, { exact: true })).toHaveCount(0);
    await expect(log.getByText(evidence, { exact: true })).toHaveCount(0);
    await page.locator('.portal-assistant-panel').screenshot({ path: testInfo.outputPath('r01-revoked.png') });
    expect(calls).toBe(steps.length + 1);
  });

  test('keeps newer input when an earlier question fails', async ({ page }) => {
    let failRequest!: () => void;
    const waitForFailure = new Promise<void>(resolve => { failRequest = resolve; });
    await page.route('**/api/v1/assistant/chat', async route => {
      await waitForFailure;
      await route.abort('connectionreset');
    });
    await page.goto('/enterprise/overview?orgId=' + org);
    await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
    const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
    await input.fill('Hạn nộp là ngày nào?');
    const pending = page.waitForRequest(request => request.url().endsWith('/api/v1/assistant/chat') && request.method() === 'POST');
    await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
    await pending;
    await input.fill('Tài liệu mới có gì?');
    failRequest();
    const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
    await expect(log.getByRole('status')).toContainText('Chưa kết nối được trợ lý');
    await expect(input).toHaveValue('Tài liệu mới có gì?');
    await expect(log).toContainText('Hạn nộp là ngày nào?');
  });

  test('keeps conversation within the current organization and resets the history', async ({ page }) => {
    const other = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
      userId: 'assistant-fixture-user', email: 'demo@example.test', displayName: 'Demo HR',
      memberships: [org, other].map(organizationId => ({ role: 'ENTERPRISE', organizationId })),
    } }));
    await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [org, other].map(
      organizationId => ({ role: 'ENTERPRISE', organizationId, permissions: ['cooperation:enterprise:create'] }),
    ) }));
    await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({
      json: [org, other].map((id, index) => ({ id, name: 'Demo ' + index, type: 'ENTERPRISE' })),
    }));

    const seen: { conversation?: string; organization?: string; history: unknown[] }[] = [];
    await page.route('**/api/v1/assistant/chat', route => {
      const headers = route.request().headers();
      const chat = route.request().postDataJSON();
      seen.push({ conversation: headers['x-assistant-conversation'], organization: headers['x-organization-id'], history: chat.history });
      if (chat.message === 'Thử sau khi thu hồi quyền') {
        return route.fulfill({ status: 403, json: { errorCode: 'ASSISTANT_SCOPE_REVOKED' } });
      }
      return route.fulfill({ json: {
        mode: 'rule', intent: 'document_qa', confidence: 0, actions: [], suggestions: [],
        reply: 'Kết quả cho ' + chat.message,
        fixture: { modelVersion: 'mock-v0.1', draft: null, source: null },
      } });
    });

    await page.goto('/enterprise/overview?orgId=' + org);
    const open = page.getByRole('button', { name: 'Mở trợ lý UTBridora' });
    const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
    async function ask(message: string) {
      await page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' }).fill(message);
      await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
      await expect(log).toContainText('Kết quả cho ' + message);
    }
    await open.click();
    await ask('Chọn tài liệu DEMO-001');
    await ask('Còn hạn nộp?');
    expect(seen[0].organization).toBe(org);
    expect(seen[0].conversation).toMatch(/^[a-f0-9-]{36}$/);
    expect(seen[1].conversation).toBe(seen[0].conversation);
    expect(seen[1].history).toHaveLength(2);

    await page.getByRole('button', { name: 'Xóa lịch sử' }).click();
    await expect(log).not.toContainText('DEMO-001');
    await ask('Câu hỏi sau khi xóa lịch sử');
    expect(seen[2].history).toEqual([]);
    expect(seen[2].conversation).not.toBe(seen[0].conversation);

    await page.getByRole('combobox', { name: 'Doanh nghiệp đang làm việc' }).selectOption(other);
    await open.click();
    await expect(log).not.toContainText('Câu hỏi sau khi xóa lịch sử');
    await ask('Câu hỏi ở tổ chức mới');
    expect(seen[3].organization).toBe(other);
    expect(seen[3].conversation).not.toBe(seen[2].conversation);
    expect(seen[3].history).toEqual([]);

    await page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' }).fill('Thử sau khi thu hồi quyền');
    await page.getByRole('button', { name: 'Gửi câu hỏi' }).click();
    await expect(log).toContainText('Bạn không có quyền dùng trợ lý trong tổ chức đã chọn.');
    await expect(log).not.toContainText('Câu hỏi ở tổ chức mới');
  });
});
