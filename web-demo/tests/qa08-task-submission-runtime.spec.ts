import { expect, test, type Browser, type Page } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';

type TaskSubmissionConfig = {
  password: string;
  studentEmail: string;
  mentorEmail: string;
  mentorContext: string;
  cohortId: string;
  groupId: string;
  assignmentId: string;
  title: string;
};

const cfg: TaskSubmissionConfig | null = process.env.QA08_TS_CONFIG
  ? (JSON.parse(process.env.QA08_TS_CONFIG) as TaskSubmissionConfig)
  : null;

test.beforeEach(() =>
  test.skip(!cfg, 'Run Qa08TaskSubmissionIT to start isolated backend fixture')
);

async function signInActor(browser: Browser, email: string, password: string) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
  });
  const page = await context.newPage();
  await page.goto('/dang-nhap');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/dang-nhap$/);
  return { context, page };
}

async function openTaskPanel(page: Page, title: string) {
  await page.locator('article').getByRole('button', { name: title, exact: true }).click();
  return page.getByRole('region', { name: 'Bài nộp và trao đổi', exact: true });
}

test('QA08 TS08 - Real browser uploads clean PDF and mentor accepts submission', async ({
  browser,
}) => {
  test.setTimeout(180000);

  const student = await signInActor(browser, cfg!.studentEmail, cfg!.password);
  const mentor = await signInActor(browser, cfg!.mentorEmail, cfg!.password);

  try {
    const cleanPdf = Buffer.from(
      '%PDF-1.7\nQA08 TS08 clean task submission PDF fixture.\n%%EOF'
    );

    // 1. Student uploads a single CLEAN PDF file and submits the assignment.
    await student.page.goto('/thuc-tap/nhiem-vu');
    let studentPanel = await openTaskPanel(student.page, cfg!.title);
    await studentPanel
      .getByRole('combobox', { name: /^Hình thức bài nộp/ })
      .selectOption('files');

    await studentPanel.locator('input[type=file]').setInputFiles([
      {
        name: 'qa08-clean-submission.pdf',
        mimeType: 'application/pdf',
        buffer: cleanPdf,
      },
    ]);

    const submitButton = studentPanel.getByRole('button', {
      name: 'Gửi bài nộp',
      exact: true,
    });
    await expect(submitButton).toBeEnabled({ timeout: 60000 });

    const submitResponsePromise = student.page.waitForResponse(
      response =>
        response
          .url()
          .endsWith(`/t3/assignments/${cfg!.assignmentId}/submissions`) &&
        response.request().method() === 'POST'
    );
    await submitButton.click();
    const submitResponse = await submitResponsePromise;
    expect(submitResponse.status()).toBe(201);

    const submitted = (await submitResponse.json()) as {
      fileIds: string[];
      url: string | null;
    };
    expect(submitted.url).toBeNull();
    expect(submitted.fileIds).toHaveLength(1);

    const currentVersionCard = studentPanel
      .getByRole('article')
      .filter({ hasText: 'Bản nộp v1 · Hiện tại' });
    await expect(
      currentVersionCard.getByText('1 tệp đính kèm', { exact: true })
    ).toBeVisible();

    // 2. Reload student view to confirm persistence in MySQL.
    await student.page.reload();
    studentPanel = await openTaskPanel(student.page, cfg!.title);
    await expect(
      studentPanel
        .getByRole('article')
        .filter({ hasText: 'Bản nộp v1 · Hiện tại' })
        .getByText('1 tệp đính kèm', { exact: true })
    ).toBeVisible();
    await expect(
      studentPanel.getByRole('button', {
        name: 'Tải tệp 1 · bản v1',
        exact: true,
      })
    ).toBeEnabled();

    // 3. Mentor opens the group board, downloads the clean PDF, and accepts the submission.
    await openWorkspacePage(mentor.page, 'Không gian thực tập');
    await mentor.page
      .getByLabel('Phân công đang làm việc')
      .selectOption(cfg!.mentorContext);
    await mentor.page
      .getByRole('button', { name: 'Nhóm được giao', exact: true })
      .click();
    await mentor.page
      .getByLabel('Đợt thực tập', { exact: true })
      .selectOption(cfg!.cohortId);
    await mentor.page.locator('#t3-open-group-' + cfg!.groupId).click();
    await mentor.page
      .getByRole('tab', { name: 'Nhiệm vụ', exact: true })
      .click();
    await mentor.page
      .getByRole('button', { name: 'Bảng tiến độ', exact: true })
      .click();

    const mentorPanel = await openTaskPanel(mentor.page, cfg!.title);

    const downloadPromise = mentor.page.waitForEvent('download');
    await mentorPanel
      .getByRole('button', { name: 'Tải tệp 1 · bản v1', exact: true })
      .click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    if (!stream) {
      throw new Error('Expected download stream for clean PDF');
    }
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks)).toEqual(cleanPdf);

    await mentorPanel
      .getByRole('combobox', { name: /^Kết quả nhận xét/ })
      .selectOption('ACCEPT');
    await mentorPanel
      .getByRole('textbox', { name: 'Nhận xét bài nộp', exact: true })
      .fill('QA08 verified clean PDF submission and accepted.');

    const reviewResponsePromise = mentor.page.waitForResponse(
      response =>
        response.url().includes('/reviews') &&
        response.request().method() === 'POST'
    );
    await mentorPanel
      .getByRole('button', { name: 'Gửi nhận xét bài nộp', exact: true })
      .click();
    const reviewResponse = await reviewResponsePromise;
    expect(reviewResponse.ok()).toBeTruthy();

    await expect(
      mentorPanel.getByText(/COMPLETED|Đã hoàn thành|Hoàn thành/).first()
    ).toBeVisible();
  } finally {
    await student.context.close();
    await mentor.context.close();
  }
});
