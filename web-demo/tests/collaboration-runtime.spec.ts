import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Actual owner APIs, SQL persistence and SSE; no network interception.
test.skip(!process.env.CHAT_E2E, 'Requires the isolated collaboration backend harness');
const env = (key: string) => process.env['CHAT_' + key]!;
async function signIn(context: BrowserContext, email: string) {
  const csrf = await (await context.request.get('/api/v1/auth/csrf')).json() as { headerName: string; token: string };
  const result = await context.request.post('/api/v1/auth/login', { headers: { [csrf.headerName]: csrf.token }, data: { email, password: env('PASSWORD') } });
  expect(result.status()).toBe(200);
}
async function open(page: Page, userId: string) {
  await page.goto('/tests/fixtures/collaboration.html?' + new URLSearchParams({ userId, groupId: env('GROUP'), ...(userId === env('HR_ID') ? { contextId: env('HR_CONTEXT') } : {}) }));
  const stream = page.waitForResponse(r => r.url().endsWith('/api/v1/realtime/events') && r.status() === 200);
  await page.getByRole('button', { name: 'Mở trao đổi', exact: true }).click(); await stream;
  await expect(page.getByLabel('Nội dung tin nhắn', { exact: true })).toBeVisible();
}
test('two authorized browsers exchange durable text and CLEAN files by SSE, reload, download and lose data on logout', async ({ browser, baseURL }) => {
  test.setTimeout(90000);
  const hr = await browser.newContext({ baseURL }), student = await browser.newContext({ baseURL });
  try {
    await signIn(hr, env('HR_EMAIL')); await signIn(student, env('STUDENT_EMAIL'));
    // Disable the 5s room polling fallback to prove this browser receives an SSE-triggered refresh.
    await student.addInitScript(() => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }));
    const hp = await hr.newPage(), sp = await student.newPage(); await open(hp, env('HR_ID')); await open(sp, env('STUDENT_ID'));
    await hp.getByLabel('Nội dung tin nhắn').fill('Synthetic real API chat from HR'); await hp.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
    await expect(sp.getByText('Synthetic real API chat from HR', { exact: true })).toBeVisible();
    await sp.evaluate(() => Reflect.deleteProperty(document, 'visibilityState'));
    await expect(hp.getByText('Đã xem', { exact: true })).toBeVisible();
    const hrLabel = await sp.locator('.chat-message').filter({ hasText: 'Synthetic real API chat from HR' }).locator('.chat-sender strong').innerText();
    await sp.getByRole('button', { name: 'Phản hồi', exact: true }).click();
    await sp.getByLabel('Nội dung tin nhắn').fill('Synthetic student reply ');
    await sp.getByRole('button', { name: 'Chèn @', exact: true }).click();
    await sp.getByRole('option', { name: hrLabel, exact: true }).click();
    await sp.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
    await expect(hp.locator('.chat-message-bubble').getByText(/^Synthetic student reply @/)).toBeVisible();
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n');
    await sp.getByLabel('Đính kèm tệp', { exact: true }).setInputFiles({ name: 'private-student-name.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(sp.getByText('private-student-name.pdf', { exact: true })).toBeVisible();
    const sendAttachment = sp.getByRole('button', { name: 'Gửi tin nhắn', exact: true });
    await expect(sendAttachment).toBeEnabled();
    await sendAttachment.click();
    const file = hp.getByRole('button', { name: /^Tải tệp .*\.pdf$/ }); await expect(file).toBeEnabled();
    const downloading = hp.waitForEvent('download'); await file.click(); const downloaded = await downloading;
    expect(downloaded.suggestedFilename()).not.toContain('private-student-name'); expect(await readFile((await downloaded.path())!)).toEqual(pdf);
    await hp.getByRole('button', { name: 'Liên kết công việc', exact: true }).click(); await hp.getByLabel('Công việc liên quan', { exact: true }).selectOption(env('ASSIGNMENT'));
    await hp.getByLabel('Nội dung tin nhắn').fill('Synthetic task link'); await hp.getByRole('button', { name: 'Gửi tin nhắn', exact: true }).click();
    await sp.getByRole('button', { name: 'Xem công việc liên quan', exact: true }).click(); await expect(sp.getByText('Synthetic task', { exact: true })).toBeVisible();
    await sp.reload(); await sp.getByRole('button', { name: 'Mở trao đổi', exact: true }).click();
    await expect(sp.locator('.chat-messages > .chat-message')).toHaveCount(4); await expect(sp.getByText(/^Synthetic student reply @/)).toBeVisible();
    const csrf = await (await student.request.get('/api/v1/auth/csrf')).json() as { headerName: string; token: string };
    expect((await student.request.post('/api/v1/auth/logout', { headers: { [csrf.headerName]: csrf.token } })).status()).toBe(200);
    await expect(sp.getByLabel('Nội dung tin nhắn')).toHaveCount(0); await expect(sp.locator('.chat-messages > .chat-message')).toHaveCount(0);
  } finally { await hr.close(); await student.close(); }
});
