import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';

const test = base.extend<{ apiDiagnostics: void }>({
  apiDiagnostics: [async ({ page }, use, info) => {
    const errors: string[] = [];
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.hostname === '127.0.0.1' && url.pathname.startsWith('/api/') && response.status() >= 500) {
        errors.push(`${response.request().method()} ${url.pathname} → HTTP ${response.status()}`);
      }
    });
    await use();
    if (errors.length) {
      const summary = errors.join('\n');
      console.warn(summary);
      await info.attach('responses-5xx', { body: summary, contentType: 'text/plain' });
    }
  }, { auto: true }],
});

const landing = '/partner-network/index.html';
const articles = '/api/v1/public-articles';
const adminArticles = '/api/v1/admin/public-articles';
const reviews = '/api/v1/community-reviews';
const draft = 'Bản nháp QA không công khai';
const toPublish = 'Bài QA chờ xuất bản';
const original = 'Nội dung QA trước khi chỉnh sửa';
const edited = 'Nội dung QA sau khi chỉnh sửa';
const review = 'Nhận xét QA dùng để kiểm duyệt.';
const archiveTitle = 'Bài lưu trữ sau khi công bố';
const deleteTitle = 'Bài lưu trữ sẽ xóa';
const consentReview = 'Nhận xét tổng hợp kiểm tra nội dung thông báo.';

function fixture(): {
  oneStarEmail: string;
  fiveStarsEmail: string;
  reviewAuthorEmail: string;
  representativeEmail: string;
  consentEmail: string;
  publishedId: string;
  archiveId: string;
  deleteId: string;
  priorPublishedAt: string;
  selectedOrganizationId: string;
} {
  return JSON.parse(process.env.PUBLIC_QA_FIXTURE!);
}

async function csrfHeaders(request: APIRequestContext): Promise<Record<string, string>> {
  const csrf = await request.get('/api/v1/auth/csrf');
  expect(csrf.status()).toBe(200);
  const { token, headerName } = await csrf.json();
  expect(typeof token).toBe('string');
  return { [headerName || 'X-CSRF-TOKEN']: token };
}

async function signIn(request: APIRequestContext, email: string, password = process.env.PUBLIC_QA_PASSWORD) {
  const login = await request.post('/api/v1/auth/login', { data: { email, password }, headers: await csrfHeaders(request) });
  expect(login.status()).toBe(200);
}

async function openReviewForm(page: Page, reload = false) {
  if (reload) await page.reload();
  else await page.goto(landing + '#danh-gia');
  const mine = await responseFrom(page, reviews + '/mine', 'GET', () => page.locator('#ur-open').click());
  expect(mine.status()).toBe(200);
  return page.locator('#ur-dialog');
}

async function submitReview(page: Page, rating: number, message: string) {
  const dialog = page.locator('#ur-dialog');
  await dialog.getByRole('button', { name: rating + ' sao', exact: true }).click();
  await dialog.getByLabel('Cảm nhận').fill(message);
  await dialog.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(dialog.locator('#ur-fields')).toBeHidden();
  const saved = await page.request.get(reviews + '/mine');
  expect(saved.status()).toBe(200);
  const { review: persisted } = await saved.json();
  expect(persisted).toMatchObject({ rating, message });
  return persisted;
}

async function responseFrom(page: Page, endpoint: string, method: string, action: () => Promise<unknown>) {
  const [response] = await Promise.all([
    page.waitForResponse(candidate =>
      new URL(candidate.url()).pathname === endpoint && candidate.request().method() === method),
    action(),
  ]);
  return response;
}

function articleCard(page: Page, title: string, selector: string) {
  return page.locator(selector).filter({ has: page.getByRole('heading', { name: title, exact: true }) });
}

test.beforeEach(async ({ context }) => {
  const { PUBLIC_QA_ADMIN: email, PUBLIC_QA_PASSWORD: password, API_PROXY_TARGET: target } = process.env;
  if (!email || !password || !process.env.PUBLIC_QA_FIXTURE || !target || !/^http:\/\/127\.0\.0\.1:\d+$/.test(target)) {
    throw new Error('Run PublicContentIT to start the isolated local API and browser fixture.');
  }
  await signIn(context.request, email, password);
});

test('PC-09 Admin creates a draft, which stays private after reload', async ({ page, browser, baseURL }, info) => {
  await page.goto('/admin/articles');
  await page.getByRole('button', { name: 'Viết bài mới' }).click();
  await page.getByLabel('Tiêu đề bài viết').fill(draft);
  await page.getByLabel('Tóm tắt ngắn (hiển thị ngoài thẻ)').fill('Tóm tắt bản nháp QA.');
  await page.getByLabel('Nội dung chi tiết').fill('Nội dung bản nháp kiểm thử.');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'qa.txt', mimeType: 'text/plain', buffer: Buffer.from('Synthetic file') });
  await expect(page.getByText('Vui lòng chọn tệp hình ảnh (PNG, JPG hoặc WebP).')).toBeVisible();
  await expect(page.getByLabel('Tiêu đề bài viết')).toHaveValue(draft);
  await expect(page.getByLabel('Nội dung chi tiết')).toHaveValue('Nội dung bản nháp kiểm thử.');
  await page.screenshot({ path: info.outputPath('invalid-cover-keeps-article-form.png'), animations: 'disabled' });
  const upload = await responseFrom(page, adminArticles + '/covers', 'POST', () =>
    input.setInputFiles('public/partner-network/image-01.webp'));
  expect(upload.status()).toBe(201);
  const created = await responseFrom(page, adminArticles, 'POST', () => page.getByRole('button', { name: 'Lưu nháp' }).click());
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  await page.reload();
  await expect(articleCard(page, draft, '.pa-card')).toBeVisible();
  await page.screenshot({ path: info.outputPath('draft-after-reload.png') });
  const guest = await browser.newContext({ baseURL });
  try {
    expect((await guest.request.get(articles + '/' + id)).status()).toBe(404);
    const guestPage = await guest.newPage();
    const list = await responseFrom(guestPage, articles, 'GET', () => guestPage.goto(landing));
    expect(list.status()).toBe(200);
    expect((await list.json()).map((article: { id: string }) => article.id)).not.toContain(id);
    await expect(articleCard(guestPage, draft, '.portal-article')).toHaveCount(0);
  } finally {
    await guest.close();
  }
});

test('PC-10 Publishing a draft exposes the real article and reader content to a guest', async ({ page, browser, baseURL }, info) => {
  await page.goto('/admin/articles');
  const publish = articleCard(page, toPublish, '.pa-card').getByRole('button', { name: 'Xuất bản' });
  const [changed] = await Promise.all([
    page.waitForResponse(r => /\/api\/v1\/admin\/public-articles\/[^/]+\/status$/.test(new URL(r.url()).pathname) && r.request().method() === 'PATCH'),
    publish.click(),
  ]);
  expect(changed.status()).toBe(200);
  const published = await changed.json();
  expect(published.status).toBe('PUBLISHED');
  expect(published.id).toBe(fixture().publishedId);
  const guest = await browser.newContext({ baseURL });
  try {
    const guestPage = await guest.newPage();
    expect((await responseFrom(guestPage, articles, 'GET', () => guestPage.goto(landing))).status()).toBe(200);
    const card = articleCard(guestPage, toPublish, '.portal-article');
    await expect(card).toBeVisible();
    const detail = await guest.request.get(articles + '/' + published.id);
    expect(detail.status()).toBe(200);
    expect((await detail.json()).content).toBe('Nội dung sẽ xuất bản\n\nChữ Việt: chữ ữ và <b>Nhịp cầu</b>.');
    await card.getByRole('button', { name: /Đọc bài viết/ }).click();
    const reader = guestPage.getByRole('dialog');
    await expect(reader.getByText('Nội dung sẽ xuất bản', { exact: true })).toBeVisible();
    await expect(reader.getByText('Chữ Việt: chữ ữ và <b>Nhịp cầu</b>.', { exact: true })).toBeVisible();
    await expect(reader.locator('b')).toHaveCount(0);
    const cover = reader.getByRole('img', { name: toPublish });
    await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(2);
    await guestPage.screenshot({ path: info.outputPath('public-article-reader.png') });
  } finally {
    await guest.close();
  }
});

test('PC-11 Admin edits a published article and withdraws it without losing the edit', async ({ page, browser, baseURL }, info) => {
  await page.goto('/admin/articles');
  await articleCard(page, original, '.pa-card').getByRole('button', { name: 'Chỉnh sửa' }).click();
  await page.getByLabel('Tiêu đề bài viết').fill(edited);
  await page.getByLabel('Tóm tắt ngắn (hiển thị ngoài thẻ)').fill('Tóm tắt mới sau khi sửa.');
  const [saved] = await Promise.all([
    page.waitForResponse(r => /\/api\/v1\/admin\/public-articles\/[^/]+$/.test(new URL(r.url()).pathname) && r.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Lưu và xuất bản' }).click(),
  ]);
  expect(saved.status()).toBe(200);
  const { id, publishedAt } = await saved.json();
  expect(publishedAt).toBe(fixture().priorPublishedAt);
  const guest = await browser.newContext({ baseURL });
  try {
    const guestPage = await guest.newPage();
    expect((await responseFrom(guestPage, articles, 'GET', () => guestPage.goto(landing))).status()).toBe(200);
    await expect(articleCard(guestPage, edited, '.portal-article').getByText('Tóm tắt mới sau khi sửa.')).toBeVisible();
    const detail = await guest.request.get(articles + '/' + id);
    expect(detail.status()).toBe(200);
    expect(await detail.json()).toMatchObject({ id, title: edited, summary: 'Tóm tắt mới sau khi sửa.', publishedAt });
    const withdrew = await responseFrom(page, adminArticles + '/' + id + '/status', 'PATCH', () =>
      articleCard(page, edited, '.pa-card').getByRole('button', { name: 'Chuyển nháp' }).click());
    expect(withdrew.status()).toBe(200);
    const list = await responseFrom(guestPage, articles, 'GET', () => guestPage.reload());
    expect(list.status()).toBe(200);
    expect((await list.json()).map((article: { id: string }) => article.id)).not.toContain(id);
    await expect(articleCard(guestPage, edited, '.portal-article')).toHaveCount(0);
    expect((await guest.request.get(articles + '/' + id)).status()).toBe(404);
    await page.reload();
    await expect(articleCard(page, edited, '.pa-card')).toBeVisible();
    await page.screenshot({ path: info.outputPath('edited-withdrawn-article.png') });
  } finally {
    await guest.close();
  }
});

test('PC-12 Moderator hides a review from the real public page and retains it in moderation', async ({ page, browser, baseURL }, info) => {
  await page.goto('/admin/community-reviews');
  const guest = await browser.newContext({ baseURL });
  try {
    const guestPage = await guest.newPage();
    expect((await responseFrom(guestPage, reviews, 'GET', () => guestPage.goto(landing))).status()).toBe(200);
    await expect(guestPage.getByText(review, { exact: true })).toBeVisible();
    await guestPage.screenshot({ path: info.outputPath('public-review-before-hide.png') });
    const [decision] = await Promise.all([
      page.waitForResponse(r => /\/api\/v1\/admin\/community-reviews\/[^/]+\/decision$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST'),
      page.getByRole('article').filter({ hasText: review }).getByRole('button', { name: 'Ẩn đánh giá' }).click(),
    ]);
    expect(decision.status()).toBe(204);
    const list = await responseFrom(guestPage, reviews, 'GET', () => guestPage.reload());
    expect(list.status()).toBe(200);
    expect((await list.json()).map((item: { message: string }) => item.message)).not.toContain(review);
    await expect(guestPage.getByText(review, { exact: true })).toHaveCount(0);
    await page.getByLabel('Trạng thái').selectOption('REJECTED');
    await expect(page.getByRole('article').filter({ hasText: review })).toBeVisible();
    const author = await browser.newContext({ baseURL });
    try {
      await signIn(author.request, fixture().reviewAuthorEmail);
      const mine = await author.request.get(reviews + '/mine');
      expect(mine.status()).toBe(200);
      expect((await mine.json()).review).toMatchObject({ status: 'REJECTED', version: 2, message: review });
      const form = await openReviewForm(await author.newPage());
      await expect(form.getByText('Đánh giá trước đã được ẩn. Bạn có thể chỉnh sửa và gửi lại.')).toBeVisible();
    } finally {
      await author.close();
    }
    await page.screenshot({ path: info.outputPath('review-in-hidden-queue.png') });
  } finally {
    await guest.close();
  }
});

test('PUB-04 and PUB-05 Archived items disappear after reload and deletion removes the admin record', async ({ page, browser, baseURL }, info) => {
  const { archiveId, deleteId } = fixture();
  const guest = await browser.newContext({ baseURL });
  try {
    const guestPage = await guest.newPage();
    await responseFrom(guestPage, articles, 'GET', () => guestPage.goto(landing));
    await expect(articleCard(guestPage, archiveTitle, '.portal-article')).toBeVisible();
    expect((await guest.request.get(articles + '/' + archiveId)).status()).toBe(200);
    const archived = await page.request.patch(adminArticles + '/' + archiveId + '/status', {
      data: { status: 'ARCHIVED' }, headers: await csrfHeaders(page.request),
    });
    expect(archived.status()).toBe(200);
    const publicList = await responseFrom(guestPage, articles, 'GET', () => guestPage.reload());
    expect(publicList.ok()).toBe(true);
    expect((await publicList.json()).map((item: { id: string }) => item.id)).not.toContain(archiveId);
    await expect(articleCard(guestPage, archiveTitle, '.portal-article')).toHaveCount(0);
    expect((await guest.request.get(articles + '/' + archiveId)).status()).toBe(404);

    await page.goto('/admin/articles');
    await page.getByLabel('Lọc theo trạng thái').selectOption('ARCHIVED');
    await expect(articleCard(page, archiveTitle, '.pa-card')).toBeVisible();
    await articleCard(page, deleteTitle, '.pa-card').getByRole('button', { name: 'Xóa', exact: true }).click();
    const removed = await responseFrom(page, adminArticles + '/' + deleteId, 'DELETE', () =>
      page.getByRole('dialog').getByRole('button', { name: 'Xóa bài viết', exact: true }).click());
    expect(removed.status()).toBe(204);
    await page.reload();
    await expect(articleCard(page, archiveTitle, '.pa-card')).toBeVisible();
    await expect(articleCard(page, deleteTitle, '.pa-card')).toHaveCount(0);
    const adminList = await page.request.get(adminArticles);
    expect(adminList.ok()).toBe(true);
    expect((await adminList.json()).map((item: { id: string }) => item.id)).not.toContain(deleteId);
    await guestPage.reload();
    const afterDelete = await guest.request.get(articles);
    expect(afterDelete.ok()).toBe(true);
    expect((await afterDelete.json()).map((item: { id: string }) => item.id)).not.toContain(deleteId);
    await expect(articleCard(guestPage, deleteTitle, '.portal-article')).toHaveCount(0);
    expect((await guest.request.get(articles + '/' + deleteId)).status()).toBe(404);
    await page.screenshot({ path: info.outputPath('archive-and-delete.png') });
  } finally {
    await guest.close();
  }
});

test('PUB-12 and PUB-15 Two student accounts submit ratings and reload the used form', async ({ browser, baseURL }, info) => {
  const { oneStarEmail, fiveStarsEmail } = fixture();
  const messages = ['Nhận xét một sao từ sinh viên tổng hợp.', 'Nhận xét năm sao từ sinh viên tổng hợp.'];
  for (const [index, email] of [oneStarEmail, fiveStarsEmail].entries()) {
    const author = await browser.newContext({ baseURL });
    try {
      await signIn(author.request, email);
      const authorPage = await author.newPage();
      await openReviewForm(authorPage);
      const saved = await submitReview(authorPage, index === 0 ? 1 : 5, messages[index]);
      expect(saved).toMatchObject({ audience: 'STUDENT' });
      const used = await openReviewForm(authorPage, true);
      await expect(used.getByText('Đánh giá của bạn đã được công bố.')).toBeVisible();
      await expect(used.getByRole('button', { name: 'Gửi đánh giá' })).toBeHidden();
      if (index === 1) await authorPage.screenshot({ path: info.outputPath('review-dialog-after-reload.png') });
    } finally {
      await author.close();
    }
  }
  const guest = await browser.newContext({ baseURL });
  try {
    const guestPage = await guest.newPage();
    const response = await responseFrom(guestPage, reviews, 'GET', () => guestPage.goto(landing + '#danh-gia'));
    const found = (await response.json()).filter((item: { message: string }) => messages.includes(item.message));
    expect(found).toEqual([
      { audience: 'STUDENT', publicName: 'Tài khoản QA tổng hợp', rating: 5, message: messages[1] },
      { audience: 'STUDENT', publicName: 'Tài khoản QA tổng hợp', rating: 1, message: messages[0] },
    ]);
    await guestPage.getByRole('group', { name: 'Lọc theo số sao' }).getByRole('button', { name: '1 ★' }).click();
    await expect(guestPage.getByText(messages[0], { exact: true })).toBeVisible();
    await expect(guestPage.getByText(messages[1], { exact: true })).toHaveCount(0);
  } finally {
    await guest.close();
  }
});

test('PUB-13 Representative selects organization B and guest sees the chosen name', async ({ browser, baseURL }, info) => {
  const author = await browser.newContext({ baseURL });
  const guest = await browser.newContext({ baseURL });
  const message = 'Nhận xét QA theo danh nghĩa tổ chức được chọn.';
  try {
    await signIn(author.request, fixture().representativeEmail);
    const authorPage = await author.newPage();
    const form = await openReviewForm(authorPage);
    const select = form.getByLabel('Gửi đánh giá với tư cách');
    await expect(select.locator('option')).toHaveCount(3);
    await select.selectOption({ label: 'Doanh nghiệp · Doanh nghiệp UI Nam' });
    await expect(form.locator('#ur-public-name')).toHaveText('Doanh nghiệp UI Nam');
    const saved = await submitReview(authorPage, 5, message);
    expect(saved).toMatchObject({ organizationId: fixture().selectedOrganizationId });
    const guestPage = await guest.newPage();
    const displayed = await responseFrom(guestPage, reviews, 'GET', () => guestPage.goto(landing + '#danh-gia'));
    expect((await displayed.json()).find((item: { message: string }) => item.message === message)).toEqual({
      audience: 'ENTERPRISE', publicName: 'Doanh nghiệp UI Nam', rating: 5, message,
    });
    await expect(guestPage.getByText('Doanh nghiệp UI Nam', { exact: true })).toBeVisible();
    await guestPage.screenshot({ path: info.outputPath('selected-organization-public.png') });
  } finally {
    await author.close();
    await guest.close();
  }
});

test('EX-01 Pending reviews can be published or rejected through moderation', async ({ page, browser, baseURL }, info) => {
  const adminReviews = '/api/v1/admin/community-reviews';
  const approved = 'Đánh giá QA đang chờ duyệt';
  const rejected = 'Đánh giá QA đang chờ từ chối';
  await page.goto('/admin/community-reviews');
  await page.getByLabel('Trạng thái').selectOption('PENDING');
  for (const [message, button] of [[approved, 'Công bố'], [rejected, 'Ẩn']]) {
    const [response] = await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname.startsWith(adminReviews + '/') && r.request().method() === 'POST'),
      page.getByRole('article').filter({ hasText: message }).getByRole('button', { name: button, exact: true }).click(),
    ]);
    expect(response.status()).toBe(204);
  }
  await expect(page.getByRole('article').filter({ hasText: approved })).toHaveCount(0);
  await expect(page.getByRole('article').filter({ hasText: rejected })).toHaveCount(0);
  await page.getByLabel('Trạng thái').selectOption('REJECTED');
  await expect(page.getByRole('article').filter({ hasText: rejected })).toBeVisible();
  const guest = await browser.newContext({ baseURL });
  try {
    const list = await guest.request.get(reviews);
    expect(list.ok()).toBe(true);
    const messages = (await list.json()).map((item: { message: string }) => item.message);
    expect(messages).toContain(approved);
    expect(messages).not.toContain(rejected);
  } finally {
    await guest.close();
  }
  await page.screenshot({ path: info.outputPath('pending-review-moderated.png') });
});

test('PUB-17 Moderation UI applies both filters and shows two non-overlapping pages', async ({ page }, info) => {
  await page.goto('/admin/community-reviews');
  await page.getByLabel('Phân loại').selectOption('STUDENT');
  await page.getByLabel('Số sao').selectOption('3');
  const rows = page.getByRole('article').locator('p');
  await expect(rows).toHaveText(Array.from({ length: 20 }, (_, i) => 'Đánh giá phân trang UI ' + (20 - i)));
  await expect(page.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(rows).toHaveText(['Đánh giá phân trang UI 0']);
  await expect(page.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
  await page.screenshot({ path: info.outputPath('moderation-filter-page-2.png') });
});

test('PUB-06 and PUB-07 Public UI shows the order of the capped API feed', async ({ page, browser, baseURL }, info) => {
  const headers = await csrfHeaders(page.request);
  const created = [];
  for (let i = 0; i < 31; i++) {
    const title = 'Bài xác minh thứ tự ' + i;
    const response = await page.request.post(adminArticles, {
      headers, data: { title, summary: 'Tóm tắt thứ tự kiểm thử.', content: 'Nội dung thứ tự kiểm thử.',
        category: 'hop-tac', coverUrl: '/partner-network/image-01.webp', status: 'PUBLISHED', displayOrder: 100 + i },
    });
    expect(response.status()).toBe(201);
    created.push(title);
  }
  await page.goto('/admin/articles');
  for (const title of [created[0], created[30]]) {
    await articleCard(page, title, '.pa-card').getByRole('button', { name: 'Chỉnh sửa' }).click();
    await page.getByRole('checkbox', { name: /Đặt làm bài nổi bật/ }).check();
    const [saved] = await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname.startsWith(adminArticles + '/') && r.request().method() === 'PUT'),
      page.getByRole('button', { name: 'Lưu và xuất bản' }).click(),
    ]);
    expect(saved.status()).toBe(200);
    await expect(articleCard(page, title, '.pa-card')).toHaveClass(/\bis-featured\b/);
  }
  await expect(page.locator('.pa-card.is-featured')).toHaveCount(1);
  const guest = await browser.newContext({ baseURL });
  try {
    const guestPage = await guest.newPage();
    const list = await responseFrom(guestPage, articles, 'GET', () => guestPage.goto(landing + '#bai-viet'));
    expect(list.ok()).toBe(true);
    const titles = (await list.json()).map((item: { title: string }) => item.title);
    expect(titles).toHaveLength(30);
    expect(titles[0]).toBe(created[30]);
    await expect(guestPage.locator('.portal-article h3')).toHaveText(titles);
    await expect(articleCard(guestPage, archiveTitle, '.portal-article')).toHaveCount(0);
    await guestPage.screenshot({ path: info.outputPath('public-feed-order.png') });
  } finally {
    await guest.close();
  }
});

test('EX-02 Review consent and actual public visibility agree', async ({ browser, baseURL }, info) => {
  const author = await browser.newContext({ baseURL });
  const guest = await browser.newContext({ baseURL });
  try {
    await signIn(author.request, fixture().consentEmail);
    const authorPage = await author.newPage();
    const form = await openReviewForm(authorPage);
    await expect(form.getByLabel('Cảm nhận')).toBeVisible();
    const disclosure = await form.locator('#ur-fields p').filter({ hasText: 'Bằng việc gửi' }).innerText();
    await authorPage.screenshot({ path: info.outputPath('review-disclosure-before-submit.png') });
    const record = await submitReview(authorPage, 4, consentReview);
    const guestPage = await guest.newPage();
    const list = await responseFrom(guestPage, reviews, 'GET', () => guestPage.goto(landing + '#danh-gia'));
    expect(list.ok()).toBe(true);
    const visible = (await list.json()).some((item: { message: string }) => item.message === consentReview);
    if (visible) await expect(guestPage.getByText(consentReview, { exact: true })).toBeVisible();
    await guestPage.screenshot({ path: info.outputPath('guest-after-review-submission.png') });
    expect(disclosure, 'The form should state when a submitted review becomes public')
      .toMatch(/sau khi (được )?duyệt|công khai ngay|công bố ngay|hiển thị ngay/i);
    if (/sau khi (được )?duyệt/i.test(disclosure)) {
      expect(visible, 'The form promises review before public display, but the guest feed already contains the review').toBe(false);
      expect(record.status).toBe('PENDING');
    } else {
      expect(visible, 'The immediate-publication disclosure must match the guest feed').toBe(true);
      expect(record.status).toBe('PUBLISHED');
    }
  } finally {
    await author.close();
    await guest.close();
  }
});
