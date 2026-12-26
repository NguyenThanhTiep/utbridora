import { expect, test, type Locator, type Page, type Request } from '@playwright/test';

const PASS = [['CARD_READ', 'Đọc được mã QR trên CCCD'], ['BACK_SIDE', 'Có ảnh mặt sau CCCD'],
  ['CARD_NUMBER', 'Số CCCD khớp với năm sinh và giới tính trên thẻ'], ['NAME_MATCH', 'Họ tên trên CCCD trùng người liên hệ của hồ sơ'],
  ['LIVENESS', 'Người thật đứng trước camera (đã nhắm mắt, quay trái, quay phải, ngước lên, cúi xuống)'],
  ['FACE_MATCH', 'Khuôn mặt trước camera giống ảnh trên CCCD']] as const;
const STEPS = ['Nhìn thẳng vào khung', 'Nhắm mắt khoảng 1 giây rồi mở ra', 'Quay đầu sang trái', 'Quay đầu sang phải', 'Ngước mặt lên', 'Cúi mặt xuống'];
const DEMO_NOTE = 'Chế độ DEMO: mã QR trên CCCD không có chữ ký điện tử, còn phần kiểm người thật và so khuôn mặt chạy trên trình duyệt, nên kết quả chỉ để trình diễn.';
const verified = { verificationId: '0ea719b5-09c4-4d08-8db0-7953c7e464be', submissionNo: 1, mode: 'DEMO', status: 'VERIFIED', fullName: 'NGUYỄN VĂN AN',
  cardLast4: '2345', birthDate: '2003-03-15', faceSimilarity: 77, checks: PASS.map(([key, label]) => ({ key, state: 'PASS', passed: true, label })),
  reasons: [DEMO_NOTE], checkedAt: '2026-12-22T03:00:00Z' };
const notProvided = { ...verified, status: 'NOT_PROVIDED', fullName: null, cardLast4: null, birthDate: null, faceSimilarity: null, checks: [],
  reasons: ['Người nộp hồ sơ chưa xác minh eKYC.'], checkedAt: null };
// A 2×2 PNG: enough for the browser to decode, shrink and re-encode as JPEG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGM4cefZiTvPGCAUAEauCimLzMJvAAAAAElFTkSuQmCC', 'base64');
const photo = { name: 'cccd.png', mimeType: 'image/png', buffer: PNG };

// Synthetic card fields, not a real person.
const readable = { readable: true, cardLast4: '2345', numberConsistent: true, nameMatches: true, card: { number: '079203012345', oldNumber: null,
  fullName: 'NGUYỄN VĂN AN', birthDate: '2003-03-15', gender: 'Nam', address: '12 Đường Mẫu, Phường 1, TP. Hồ Chí Minh', issuedOn: '2021-05-01' } };
const unreadable = { readable: false, cardLast4: null, numberConsistent: false, nameMatches: false, card: null };

/** cards: the quick QR check's answers in order, the last one repeating. */
async function enterprise(page: Page, query = '', cards: object[] = [readable]) {
  const posts: Request[] = [], cardChecks: Request[] = [];
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-XSRF-TOKEN', parameterName: '_csrf', token: 'test' } }));
  await page.route('**/api/v1/enterprise/verifications/*/ekyc', route => route.fulfill({ json: notProvided }));
  await page.route('**/api/v1/enterprise/verifications/*/ekyc/check', route => { posts.push(route.request()); return route.fulfill({ json: verified }); });
  await page.route('**/api/v1/enterprise/verifications/*/ekyc/card/check', route => {
    cardChecks.push(route.request());
    return route.fulfill({ json: cards[Math.min(cardChecks.length, cards.length) - 1] });
  });
  await page.goto('/tests/fixtures/ekyc.html?side=enterprise' + query);
  const box = page.getByRole('region', { name: 'Xác minh người nộp hồ sơ (eKYC)' });
  return { box, posts, cardChecks, front: box.getByRole('group', { name: 'Mặt trước CCCD' }), back: box.getByRole('group', { name: 'Mặt sau CCCD' }) };
}
const field = (body: string, name: string) => new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)\\r\\n`).exec(body)?.[1] ?? null;
const upload = (side: Locator) => side.getByLabel('Tải ảnh lên').setInputFiles(photo);
// The scripted face holds each motion past the 0.8 s hold at about 15 frames a second: the six steps take several seconds.
const STEPS_DONE = { timeout: 30_000 };

for (const width of [1440, 390]) test(`the submitter consents, sends both card sides and passes the camera steps at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  const { box, posts, cardChecks, front, back } = await enterprise(page);
  const send = box.getByRole('button', { name: 'Gửi xác minh eKYC' });
  await expect(box.getByText('Chế độ DEMO', { exact: true })).toBeVisible();
  await expect(send).toBeDisabled();
  await expect(page.locator('body')).not.toHaveAttribute('data-models-loaded', 'true');
  await box.getByLabel(/^Tôi đồng ý cho hệ thống đọc ảnh CCCD/).check();
  // Consent starts loading the face models in the background, before the camera is asked for.
  await expect(page.locator('body')).toHaveAttribute('data-models-loaded', 'true');
  // The back waits for the front: shown but closed.
  await expect(back.getByRole('button', { name: 'Chụp bằng camera' })).toBeDisabled();
  await expect(back.getByLabel('Tải ảnh lên')).toBeDisabled();
  await expect(back.getByText('Chụp xong mặt trước để mở')).toBeVisible();
  await upload(front);
  await expect(front.getByRole('img', { name: 'Ảnh mặt trước CCCD đã chọn' })).toBeVisible();
  await expect(back.getByLabel('Tải ảnh lên')).toBeEnabled();
  // The front photo's QR is read at once.
  await expect(box.getByText('Đọc được mã QR ở mặt trước: thẻ •••• 2345, đúng người liên hệ của hồ sơ.')).toBeVisible();
  // Every field the QR carries is shown to the person who photographed the card; the missing old number is left out.
  const fields = box.getByRole('group', { name: 'Thông tin đọc từ mã QR' });
  await expect(fields.locator('dt')).toHaveText(['Số CCCD', 'Họ tên', 'Ngày sinh', 'Giới tính', 'Nơi thường trú', 'Ngày cấp']);
  await expect(fields.locator('dd')).toHaveText(['079203012345', 'NGUYỄN VĂN AN', '15/03/2003', 'Nam', '12 Đường Mẫu, Phường 1, TP. Hồ Chí Minh', '01/05/2021']);
  expect(cardChecks).toHaveLength(1);
  const quick = cardChecks[0].postDataBuffer()!.toString('latin1');
  expect(field(quick, 'consent')).toBe('true');
  expect(quick).toMatch(/name="card"; filename="cccd\.jpg"\r\nContent-Type: image\/jpeg/);
  expect(cardChecks[0].headers()['x-organization-id']).toBe('org-enterprise');
  await box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(box.getByText('Đã xong các bước trước camera.')).toBeVisible(STEPS_DONE);
  await expect(box.getByRole('list', { name: 'Các bước trước camera' }).locator('li.is-pass')).toHaveCount(6);
  await expect(page.locator('body')).toHaveAttribute('data-camera-stopped', 'true');
  // Sending waits for the back side too, and says so.
  const conditions = box.getByRole('list', { name: 'Điều kiện để gửi' }).getByRole('listitem');
  await expect(conditions).toHaveText(['Đã đồng ý xử lý ảnh', 'Đủ hai mặt CCCD', 'Xong bước camera']);
  await expect(conditions.filter({ hasText: 'Đủ hai mặt CCCD' })).not.toHaveClass('is-pass');
  await expect(send).toBeDisabled();
  await upload(back);
  await expect(back.getByRole('img', { name: 'Ảnh mặt sau CCCD đã chọn' })).toBeVisible();
  await expect(conditions.and(box.locator('li.is-pass'))).toHaveCount(3);
  await send.click();
  await expect(box.getByText('Đã xác minh eKYC', { exact: true })).toBeVisible();
  expect(posts).toHaveLength(1);
  const body = posts[0].postDataBuffer()!.toString('latin1');
  expect(posts[0].headers()['x-organization-id']).toBe('org-enterprise');
  for (const [name, value] of [['consent', 'true'], ['blinked', 'true'], ['turned', 'true'], ['nodded', 'true'], ['cardFaceFound', 'true'], ['faceDistance', '0.2263']])
    expect(field(body, name), name).toBe(value);
  expect(body).toMatch(/name="card"; filename="cccd-truoc\.jpg"\r\nContent-Type: image\/jpeg/);
  expect(body).toMatch(/name="cardBack"; filename="cccd-sau\.jpg"\r\nContent-Type: image\/jpeg/);
  await expect(box.getByText('•••• •••• 2345')).toBeVisible();
  await expect(box.getByText('77/100 (đạt từ 50)')).toBeVisible();
  await expect(box.getByRole('list', { name: 'Các điều eKYC đã kiểm' }).getByRole('listitem')).toHaveCount(6);
  await expect(box.getByRole('button', { name: 'Làm lại eKYC' })).toBeVisible();
  await expect(send).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('an unreadable front QR is reported at once, and the back is read in case the QR is there', async ({ page }) => {
  const { box, cardChecks, front, back } = await enterprise(page, '', [unreadable, readable]);
  await box.getByLabel(/^Tôi đồng ý cho hệ thống đọc ảnh CCCD/).check();
  await upload(front);
  const status = box.locator('.ekyc-qr');
  await expect(status).toHaveText(/^Chưa đọc được mã QR trên mặt trước\. Chụp lại rõ nét/);
  await expect(status).toHaveClass(/is-fail/);
  await expect(box.getByRole('group', { name: 'Thông tin đọc từ mã QR' })).toHaveCount(0);
  await upload(back);
  await expect(status).toHaveText('Đọc được mã QR ở mặt sau: thẻ •••• 2345, đúng người liên hệ của hồ sơ.');
  expect(cardChecks).toHaveLength(2);
});

test('the quick check waits for consent, and warns when the card is someone else’s', async ({ page }) => {
  const { box, cardChecks, front } = await enterprise(page, '', [{ ...readable, nameMatches: false }]);
  await upload(front);
  await expect(box.locator('.ekyc-qr')).toHaveText('Tích ô đồng ý ở trên để hệ thống đọc thử mã QR trên ảnh.');
  expect(cardChecks).toHaveLength(0);
  await box.getByLabel(/^Tôi đồng ý cho hệ thống đọc ảnh CCCD/).check();
  await expect(box.locator('.ekyc-qr')).toHaveText(/họ tên trên thẻ khác người liên hệ của hồ sơ/);
  await expect(box.locator('.ekyc-qr')).toHaveClass(/is-warn/);
});

test('closed eyes seen only by the eye contrast still count as a blink', async ({ page }) => {
  const { box } = await enterprise(page, '&eyes=contrast&moves=right-first');
  await box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(box.getByRole('list', { name: 'Các bước trước camera' }).getByRole('listitem').filter({ hasText: STEPS[1] })).toHaveClass('is-pass');
});

test('?ekycdebug shows the measured values under the camera for the rest of the tab', async ({ page }) => {
  const { box } = await enterprise(page, '&moves=right-first&ekycdebug=1');
  await box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(box.locator('.ekyc-debug')).toHaveText(/^Quay -0\.\d\d \(cần ±0\.18\), ngước\/cúi 0% \(cần ±15%\), đạt -\d+%$/);
  const plain = await enterprise(page, '&moves=right-first');
  await plain.box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(plain.box.getByText('Quay đầu sang trái.', { exact: true })).toBeVisible();
  // The flag is kept for the tab once seen, as navigation inside the app drops the address query.
  await expect(plain.box.locator('.ekyc-debug')).toBeVisible();
});

test('a refused camera says what to do and keeps sending closed', async ({ page }) => {
  const { box, front, back } = await enterprise(page, '&camera=denied');
  await box.getByLabel(/^Tôi đồng ý cho hệ thống đọc ảnh CCCD/).check();
  await upload(front);
  await upload(back);
  await box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(box.getByRole('alert')).toHaveText('Trình duyệt chưa cho dùng camera. Cho phép camera rồi bấm Bật camera lại.');
  await expect(box.getByRole('button', { name: 'Gửi xác minh eKYC' })).toBeDisabled();
});

test('the back side opens after the front, and the card camera goes on from the front to the back', async ({ page }) => {
  const { box, front, back } = await enterprise(page);
  const camera = box.getByLabel('Hình camera để chụp CCCD');
  const frontImage = front.getByRole('img', { name: 'Ảnh mặt trước CCCD đã chọn' }), backImage = back.getByRole('img', { name: 'Ảnh mặt sau CCCD đã chọn' });
  await expect(camera).toBeHidden();
  await expect(back.getByRole('button', { name: 'Chụp bằng camera' })).toBeDisabled();
  await front.getByRole('button', { name: 'Chụp bằng camera' }).click();
  await expect(camera).toBeVisible();
  await expect(box.getByText('Đặt mặt trước CCCD vừa khung, giữ yên cho rõ mã QR rồi bấm Chụp.')).toBeVisible();
  await box.getByRole('button', { name: 'Chụp', exact: true }).click();
  await expect(frontImage).toBeVisible();
  // The camera stays on and now asks for the back, which has opened.
  await expect(back).not.toHaveClass(/is-locked/);
  await expect(camera).toBeVisible();
  await expect(box.getByText('Lật thẻ sang mặt sau, đặt vừa khung, giữ yên rồi bấm Chụp.')).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-card-camera-stopped', 'true');
  await box.getByRole('button', { name: 'Chụp', exact: true }).click();
  await expect(backImage).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-card-camera-stopped', 'true');
  await expect(camera).toBeHidden();
  // Removing one side keeps the other.
  await front.getByRole('button', { name: 'Gỡ ảnh' }).click();
  await expect(frontImage).toHaveCount(0);
  await expect(backImage).toBeVisible();
  // The same file can be chosen again right after removing it.
  await upload(front);
  await expect(frontImage).toBeVisible();
  await front.getByRole('button', { name: 'Gỡ ảnh' }).click();
  await upload(front);
  await expect(frontImage).toBeVisible();
});

test('the face check shows the camera picture and turns each step green', async ({ page }) => {
  const { box } = await enterprise(page);
  // Each rainbow colour shows for 0.2 s, shorter than Playwright's polling: record every colour the stage takes on.
  await page.evaluate(() => {
    const seen = new Set<string>();
    (window as unknown as { colours?: Set<string> }).colours = seen;
    new MutationObserver(() => {
      const match = /is-flash-(\d)/.exec(document.querySelector('.ekyc-stage')?.className ?? '');
      if (match) seen.add(match[1]);
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(box.getByRole('img', { name: 'Hình từ camera với khung đặt khuôn mặt' })).toBeAttached();
  // A motion has to be held: the instruction says so and the ring round the oval fills past half.
  await expect(box.getByText('Giữ nguyên…', { exact: true })).toBeVisible();
  await page.waitForFunction(() => parseInt(document.querySelector('.ekyc-stage-ring')?.getAttribute('stroke-dasharray') ?? '0') >= 50);
  await expect(box.getByText('Tốt. Giờ nhìn thẳng lại vào camera.', { exact: true })).toBeVisible();
  // The closing rainbow flash runs through all seven colours before the check ends, and no ring dot is left behind.
  await expect(box.getByText('Đã xong các bước trước camera.')).toBeVisible(STEPS_DONE);
  expect(await page.evaluate(() => [...(window as unknown as { colours: Set<string> }).colours].sort().join(''))).toBe('0123456');
  await expect(box.locator('.ekyc-stage')).not.toHaveClass(/is-flash/);
  await expect(box.locator('.ekyc-stage-ring')).toHaveCount(0);
  const steps = box.getByRole('list', { name: 'Các bước trước camera' }).getByRole('listitem');
  await expect(steps).toHaveText(STEPS);
  for (const label of STEPS) await expect(steps.filter({ hasText: label })).toHaveClass('is-pass');
});

test('someone else stepping in after a motion stops the camera check', async ({ page }) => {
  const { box } = await enterprise(page, '&face=swap');
  await box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(box.getByRole('alert')).toHaveText('Khuôn mặt trước camera đã đổi giữa các bước. Bấm Bật camera và để một người làm từ đầu đến cuối.', STEPS_DONE);
  await expect(page.locator('body')).toHaveAttribute('data-camera-stopped', 'true');
  await expect(box.getByRole('list', { name: 'Các bước trước camera' }).locator('li.is-pass')).toHaveCount(0);
  await expect(box.getByRole('button', { name: 'Bật camera' })).toBeEnabled();
});

test('a quick head jerk does not pass a turn: the pose has to be held', async ({ page }) => {
  const { box } = await enterprise(page, '&moves=quick-left');
  await box.getByRole('button', { name: 'Bật camera' }).click();
  const steps = box.getByRole('list', { name: 'Các bước trước camera' }).getByRole('listitem');
  await expect(steps.filter({ hasText: STEPS[1] })).toHaveClass('is-pass');
  // Well past the jerk and a full hold time.
  await page.waitForTimeout(1500);
  await expect(steps.filter({ hasText: STEPS[2] })).toHaveClass('is-current');
  await expect(box.getByText('Quay đầu sang trái.', { exact: true })).toBeVisible();
  await expect(box.locator('li.is-pass')).toHaveCount(2);
});

test('the motions count only in order: turning right first does not pass the right turn', async ({ page }) => {
  const { box } = await enterprise(page, '&moves=right-first');
  await box.getByRole('button', { name: 'Bật camera' }).click();
  const steps = box.getByRole('list', { name: 'Các bước trước camera' }).getByRole('listitem');
  await expect(steps.filter({ hasText: STEPS[1] })).toHaveClass('is-pass');
  await expect(box.getByText('Quay đầu sang trái.', { exact: true })).toBeVisible();
  // Give the loop time to read the right turn many times over.
  await page.waitForTimeout(500);
  await expect(steps.filter({ hasText: STEPS[2] })).toHaveClass('is-current');
  await expect(steps.filter({ hasText: STEPS[2] })).toHaveAttribute('aria-current', 'step');
  await expect(steps.filter({ hasText: STEPS[3] })).not.toHaveClass('is-pass');
  await expect(box.locator('li.is-pass')).toHaveCount(2);
  await expect(box.locator('.ekyc-debug')).toHaveCount(0);
});

test('a card photo without a face is reported, and no distance is sent', async ({ page }) => {
  const { box, posts, front, back } = await enterprise(page, '&face=none');
  await box.getByLabel(/^Tôi đồng ý cho hệ thống đọc ảnh CCCD/).check();
  await upload(front);
  await upload(back);
  // With reduced motion asked for, the rainbow flash is left out.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => new MutationObserver(() => {
    if (document.querySelector('.ekyc-stage.is-flash')) (window as unknown as { flashed?: boolean }).flashed = true;
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }));
  await box.getByRole('button', { name: 'Bật camera' }).click();
  await expect(box.getByText('Đã xong các bước trước camera.')).toBeVisible(STEPS_DONE);
  expect(await page.evaluate(() => (window as unknown as { flashed?: boolean }).flashed ?? false)).toBe(false);
  await box.getByRole('button', { name: 'Gửi xác minh eKYC' }).click();
  await expect.poll(() => posts.length).toBe(1);
  const body = posts[0].postDataBuffer()!.toString('latin1');
  expect(field(body, 'cardFaceFound')).toBe('false');
  expect(field(body, 'faceDistance')).toBeNull();
});

async function school(page: Page, answer: object) {
  await page.route('**/api/v1/school/verifications/*/ekyc', route => route.fulfill({ json: answer }));
  await page.goto('/tests/fixtures/ekyc.html?side=school');
  return page.getByRole('region', { name: 'eKYC người nộp hồ sơ' });
}

test('the school reads who submitted the dossier and what passed', async ({ page }) => {
  const box = await school(page, verified);
  await expect(box.getByText('Người nộp hồ sơ đã xác minh eKYC', { exact: true })).toBeVisible();
  await expect(box.getByText('NGUYỄN VĂN AN', { exact: true })).toBeVisible();
  await expect(box.getByText('•••• •••• 2345')).toBeVisible();
  await expect(box.getByText('Ngày sinh', { exact: true })).toBeVisible();
  await expect(box.getByText('15/03/2003', { exact: true })).toBeVisible();
  for (const [, label] of PASS) await expect(box.getByRole('listitem').filter({ hasText: 'Đạt: ' + label })).toHaveClass('is-pass');
  await expect(box.getByText(/^eKYC DEMO chỉ để trình diễn/)).toBeVisible();
});

test('the school sees the reason when the card belongs to someone else or could not be read', async ({ page }) => {
  const box = await school(page, { ...verified, status: 'FAILED', checks: [
    { key: 'CARD_READ', state: 'PASS', passed: true, label: 'Đọc được mã QR trên CCCD' },
    { key: 'BACK_SIDE', state: 'FAIL', passed: false, label: 'Thiếu ảnh mặt sau CCCD hoặc trùng ảnh mặt trước' },
    { key: 'CARD_NUMBER', state: 'PASS', passed: true, label: 'Số CCCD khớp với năm sinh và giới tính trên thẻ' },
    { key: 'NAME_MATCH', state: 'FAIL', passed: false, label: 'Họ tên trên CCCD khác người liên hệ của hồ sơ' },
    { key: 'LIVENESS', state: 'PASS', passed: true, label: PASS[4][1] },
    { key: 'FACE_MATCH', state: 'UNKNOWN', passed: false, label: 'Chưa kiểm được vì không đọc được mã QR' }],
    reasons: ['Họ tên trên CCCD là NGUYỄN VĂN AN, khác người liên hệ đã khai trong hồ sơ.', DEMO_NOTE] });
  await expect(box.getByText('eKYC chưa đạt — kiểm tra người nộp hồ sơ thủ công')).toBeVisible();
  await expect(box.getByText('Lý do: Họ tên trên CCCD là NGUYỄN VĂN AN, khác người liên hệ đã khai trong hồ sơ.')).toBeVisible();
  await expect(box.getByRole('listitem').filter({ hasText: 'Chưa đạt: Thiếu ảnh mặt sau CCCD hoặc trùng ảnh mặt trước' })).toHaveClass('is-fail');
  await expect(box.getByRole('listitem').filter({ hasText: 'Chưa đạt: Họ tên trên CCCD khác người liên hệ của hồ sơ' })).toHaveClass('is-fail');
  await expect(box.getByRole('listitem').filter({ hasText: 'Chưa kiểm được: Chưa kiểm được vì không đọc được mã QR' })).toHaveClass('is-unknown');
});

test('a switched-off demo shows nothing on either side', async ({ page }) => {
  await page.route('**/api/v1/enterprise/verifications/*/ekyc', route => route.fulfill({ json: { ...notProvided, status: 'DISABLED', reasons: [] } }));
  await page.goto('/tests/fixtures/ekyc.html?side=enterprise');
  await expect(page.getByRole('region', { name: 'Xác minh người nộp hồ sơ (eKYC)' })).toHaveCount(0);
  const box = await school(page, { ...notProvided, status: 'DISABLED', reasons: [] });
  await expect(box).toHaveCount(0);
});
