import { expect, test, type BrowserContext } from '@playwright/test';

test.skip(!process.env.QA08_CH_CONFIG, 'Requires Qa08CollaborationIT.CH07');

test('CH07 exchanges messages between HR and student and restores history', async ({ browser, baseURL }) => {
  test.setTimeout(90000);
  const config = JSON.parse(process.env.QA08_CH_CONFIG!);
  const hr = await browser.newContext({ baseURL });
  const student = await browser.newContext({ baseURL });
  const openChat = async (context: BrowserContext, email: string, userId: string, contextId?: string) => {
    const csrf = await context.request.get('/api/v1/auth/csrf');
    expect(csrf.ok()).toBeTruthy();
    const { headerName, token } = await csrf.json();
    const login = await context.request.post('/api/v1/auth/login', {
      headers: { [headerName]: token }, data: { email, password: config.password },
    });
    expect(login.status()).toBe(200);
    const page = await context.newPage();
    const params = new URLSearchParams({ userId, groupId: config.groupId });
    if (contextId) params.set('contextId', contextId);
    await page.goto('/tests/fixtures/collaboration.html?' + params);
    const open = page.getByRole('button', { name: 'Mở trao đổi', exact: true });
    await open.click();
    const input = page.getByLabel('Nội dung tin nhắn', { exact: true });
    await expect(input).toBeVisible();
    return {
      messages: page.locator('.chat-message-bubble'),
      async send(text: string) {
        await input.fill(text);
        await page.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
      },
      async reload() {
        await page.reload();
        await open.click();
      },
    };
  };

  try {
    const employer = await openChat(hr, config.hrEmail, config.hrId, config.hrContext);
    const learner = await openChat(student, config.studentEmail, config.studentId);
    const message = 'QA08 browser message from HR';
    const reply = 'QA08 browser reply from student';
    await employer.send(message);
    await expect(learner.messages.getByText(message, { exact: true })).toBeVisible();
    await learner.send(reply);
    await expect(employer.messages.getByText(reply, { exact: true })).toBeVisible();
    await learner.reload();
    await expect(learner.messages).toHaveCount(2);
    await expect(learner.messages).toContainText([message, reply]);
  } finally {
    await Promise.all([hr.close(), student.close()]);
  }
});
