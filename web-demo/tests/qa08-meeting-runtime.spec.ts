import { expect, test, type BrowserContext, type Page } from '@playwright/test';

type Config = {
  meetingId: string;
  hrEmail: string;
  studentEmail: string;
  password: string;
  hrId: string;
  studentId: string;
  groupId: string;
};

async function login(context: BrowserContext, email: string, password: string) {
  const csrf = (await (await context.request.get('/api/v1/auth/csrf')).json()) as {
    headerName: string;
    token: string;
  };
  const response = await context.request.post('/api/v1/auth/login', {
    headers: { [csrf.headerName]: csrf.token },
    data: { email, password },
  });
  expect(response.status()).toBe(200);
}

async function openMeetings(page: Page, cfg: Config, who: 'HR' | 'STUDENT') {
  const params = new URLSearchParams({
    group: cfg.groupId,
    self: who === 'HR' ? cfg.hrId : cfg.studentId,
    other: who === 'HR' ? cfg.studentId : cfg.hrId,
  });
  await page.goto('/tests/fixtures/group-meetings.html?' + params.toString());
  await page.getByRole('button', { name: 'Mở lịch họp', exact: true }).click();
}

test('QA08 ME07 - Student RSVP decline persists across sessions and is visible to HR', async ({
  browser,
  baseURL,
}) => {
  test.skip(!process.env.QA08_ME_CONFIG, 'Run through Qa08MeetingScheduleIT with -Dfrontend.e2e=true');
  test.setTimeout(120000);

  const cfg = JSON.parse(process.env.QA08_ME_CONFIG!) as Config;
  const hr = await browser.newContext({ baseURL });
  const student = await browser.newContext({ baseURL });

  try {
    await login(hr, cfg.hrEmail, cfg.password);
    await login(student, cfg.studentEmail, cfg.password);

    const sp = await student.newPage();
    const hp = await hr.newPage();

    // 1. Student opens meeting and submits DECLINE with note.
    await openMeetings(sp, cfg, 'STUDENT');
    await sp.getByRole('button', { name: /^QA08 browser meeting ·/ }).click();
    await sp.getByLabel('Phản hồi', { exact: true }).selectOption('DECLINE');
    await sp.getByLabel('Ghi chú phản hồi', { exact: true }).fill('QA08 browser unavailable');

    const rsvpPromise = sp.waitForResponse(
      response =>
        response.url().endsWith(`/api/v1/meetings/${cfg.meetingId}/rsvp`) &&
        response.request().method() === 'POST'
    );
    await sp.getByRole('button', { name: 'Gửi phản hồi tham dự', exact: true }).click();
    const rsvpResponse = await rsvpPromise;
    expect(rsvpResponse.ok()).toBeTruthy();
    await expect(sp.getByText('Đã lưu thao tác lịch họp.', { exact: true })).toBeVisible();

    // 2. Reload student page and confirm response and note persisted.
    await sp.reload();
    await sp.getByRole('button', { name: 'Mở lịch họp', exact: true }).click();
    await sp.getByRole('button', { name: /^QA08 browser meeting ·/ }).click();
    await expect(sp.getByLabel('Phản hồi', { exact: true })).toHaveValue('DECLINE');
    await expect(sp.getByLabel('Ghi chú phản hồi', { exact: true })).toHaveValue('QA08 browser unavailable');

    // 3. HR opens meeting and confirms the declined status is visible.
    await openMeetings(hp, cfg, 'HR');
    await hp.getByRole('button', { name: /^QA08 browser meeting ·/ }).click();
    await hp.getByRole('button', { name: 'Mở rộng danh sách người tham dự' }).click();
    await expect(hp.getByText('Người dự · Không tham dự', { exact: true })).toBeVisible();
  } finally {
    await hr.close();
    await student.close();
  }
});
