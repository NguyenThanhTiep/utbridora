import { expect, test, type Page } from '@playwright/test';
import { mockContextLabels, mockWorkspaceFeatureStatus } from './fixtures/internship';
// Browser contract fixtures; backend privacy/authorization is covered separately in EnterpriseProposalIT.
const fixture = '/tests/fixtures/proposals.html';
test.beforeEach(async ({page}) => {
  await page.route('**/api/v1/notification-center/status', r => r.fulfill({json:{enabled:false,automaticEmail:false,digestMinutes:15}}));
  await page.route('**/api/v1/taxonomy/skills?*', route => route.fulfill({json: {
    taxonomyVersion: 'fixture-taxonomy', skills: pageOf([]),
  }}));
  await page.route('**/api/v1/school/terms/term-1/majors', route => route.fulfill({json: []}));
});
const item = { proposalItemId: 'proposal-1', cooperationId: 'coop-1', state: 'SHARED', version: 4, shareId: 'share-1', reservationUntil: '2026-11-11T00:00:00Z', screening: { status: 'NOT_REQUIRED', required: false, satisfied: true, reasonCode: null, requiredRounds: 0, passedRounds: 0, rounds: [] } };
function pageOf(content: unknown[]) { return { content, page: 0, size: 10, totalElements: content.length, totalPages: content.length ? 1 : 0 }; }
async function mockNavigationReads(page: Page) {
  await mockWorkspaceFeatureStatus(page);
  await page.route('**/api/v1/organization-mandates?*', route => route.fulfill({ json: pageOf([]) }));
  await page.route('**/api/v1/partner-discovery/eligibility', route => route.fulfill({ json: { eligible: false } }));
  await page.route('**/api/v1/auth/me/navigation-school-scopes', route => route.fulfill({ json: [] }));
}
// Without an authorized school identity projection, the UI labels rows anonymously.
function schoolCandidateRow(page: Page, number: number) {
  return page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: `Ứng viên ${number}`, exact: true }) });
}
async function setup(page: Page) {
  await page.clock.install({ time: new Date('2026-11-10T10:00:00Z') });
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-token' } }));
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', route => route.fulfill({ json: pageOf([item]) }));
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['majorCode', 'skills'], data: { majorCode: 'IT',
      skills: [{ kind: 'CANONICAL', skill: { skillCode: 'JAVA', level: 3, yearsPractice: 2 } }],
      projects: [{ projectId: 'hidden', title: 'PRIVATE-PROJECT', description: '', role: '', skillCodes: [] }],
      email: 'PRIVATE-EMAIL@example.test', displayName: 'PRIVATE-NAME', studentUserId: 'PRIVATE-IDENTITY' },
  } }));
}
for (const width of [1440, 390, 320]) test(`candidate cards open from the full surface and keyboard without submitting decisions at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  const commands: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/v1/') && request.method() !== 'GET') commands.push(request.url()); });
  await page.goto(fixture);
  const card = page.locator('.enterprise-candidate-card');
  await expect(card).toHaveAttribute('data-record-card', 'ready');
  await card.locator('.candidate-state-badge').click({ modifiers: ['Control'] });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await card.click({ position: { x: 5, y: 5 } });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByText('JAVA', { exact: true }).click();
  await expect(dialog).toBeVisible();
  expect(commands).toEqual([]);
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(card).toBeFocused();
  for (const key of ['Enter', 'Space']) {
    await card.press(key);await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(card).toBeFocused();
  }
  await card.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(dialog).toBeVisible();await expect(dialog).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Thu gọn hồ sơ', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(commands).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const width of [1440, 390, 320]) test(`shared candidate dossier uses an internally scrolling dialog at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 844 });await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['displayName', 'email', 'skills', 'projects'], data: {
      displayName: 'Nguyễn Thị Minh Anh', email: 'nguyen.thi.minh.anh@example.test',
      skills: Array.from({ length: 12 }, () => ({ kind: 'CANONICAL', skill: { skillCode: 'JAVA', level: 3, yearsPractice: 2 } })),
      projects: Array.from({ length: 8 }, (_, i) => ({ projectId: `project-${i}`, title: `Dự án ${i + 1}`, description: 'Mô tả công việc và kết quả thực hiện. '.repeat(20), role: 'Lập trình viên', skillCodes: ['JAVA'] })),
    },
  } }));
  await page.goto(fixture);
  const opener = page.getByRole('button', { name: 'Xem hồ sơ', exact: true });await opener.click();
  const dialog = page.getByRole('dialog');await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Nguyễn Thị Minh Anh', exact: true })).toBeVisible();
  await expect(dialog.getByText('Dự án 1', { exact: true })).toBeVisible();
  expect(await dialog.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`candidate-dossier-${width}.png`) });
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(opener).toBeFocused();
});

test('enterprise sees only whitelist fields and acceptance updates the card', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/enterprise/proposals/proposal-1/decision', async route => {
    expect(route.request().headers()['x-organization-id']).toBe('enterprise-1');
    expect(route.request().headers()['x-csrf-token']).toBe('fixture-token');
    expect(route.request().postDataJSON()).toEqual({ expectedVersion: 4, decision: 'ACCEPT' });
    await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', r => r.fulfill({ json: pageOf([{ ...item, state: 'ENTERPRISE_ACCEPTED', version: 5 }]) }));
    await route.fulfill({ json: { ...item, state: 'ENTERPRISE_ACCEPTED', version: 5 } });
  });
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.getByText('JAVA', { exact: false })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Ứng viên 1', exact: true })).toBeVisible();
  await expect(page.getByText('Họ tên chưa được cấp quyền chia sẻ.', { exact: true })).toBeVisible();
  await expect(page.getByText(/PRIVATE-/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Tiếp nhận thực tập' }).click();
  await expect(page.locator('.proposal-card .cooperation-state').getByText('Doanh nghiệp đã đồng ý', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tiếp nhận thực tập' })).toHaveCount(0);
});

test('candidate header clears authorized identity on blur and cannot reuse it after access is revoked', async ({ page }) => {
  await setup(page);let revoked = false;
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', route => revoked
    ? route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } })
    : route.fulfill({ json: { profileVersion: 2, validUntil: item.reservationUntil,
      allowedFields: ['displayName', 'majorCode'], data: { displayName: 'Nguyễn Minh An', majorCode: 'IT', email: 'PRIVATE-EMAIL@example.test' } } }));
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Nguyễn Minh An', exact: true })).toBeVisible();
  await expect(page.locator('.candidate-identity')).not.toContainText('Ứng viên 1');
  await expect(page.getByText('Hồ sơ sinh viên được chia sẻ', { exact: true })).toBeVisible();
  await expect(page.locator('.candidate-avatar')).toHaveText('MA');
  await expect(page.getByText(/PRIVATE-/)).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByText('Nguyễn Minh An', { exact: true })).toHaveCount(0);
  await expect(page.locator('.candidate-avatar')).not.toHaveText('MA');
  revoked = true;await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText(/hồ sơ đã ngừng được chia sẻ/)).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Ứng viên 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tiếp nhận thực tập', exact: true })).toBeDisabled();
  await expect(page.getByText('Nguyễn Minh An', { exact: true })).toHaveCount(0);
});

test('candidate header and avatar disappear when the current shared projection expires', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', route => route.fulfill({ json: {
    profileVersion: 2, validUntil: '2026-11-10T10:00:03Z', allowedFields: ['displayName'], data: { displayName: 'Nguyễn Minh An' },
  } }));
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();await expect(page.getByRole('dialog').getByRole('heading', { name: 'Nguyễn Minh An', exact: true })).toBeVisible();
  await page.clock.fastForward(3100);
  await expect(page.getByText('Nguyễn Minh An', { exact: true })).toHaveCount(0);
  await expect(page.locator('.candidate-avatar')).not.toHaveText('MA');
  await expect(page.getByText('Quyền xem hồ sơ đã hết hạn.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tiếp nhận thực tập', exact: true })).toBeDisabled();
});
test('manual refresh fetches newly shared candidates and removes profiles after access is revoked', async ({ page }) => {
  await setup(page);
  let visible: typeof item[] = [], reads = 0;
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', route => {
    reads++;
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['x-organization-id']).toBe('enterprise-1');
    const query = new URL(route.request().url()).searchParams;
    expect(query.get('page')).toBe('0'); expect(query.get('size')).toBe('10');
    return route.fulfill({ json: pageOf(visible) });
  });
  await page.goto(fixture);
  await expect(page.getByText('Chưa có hồ sơ được chia sẻ hợp lệ.')).toBeVisible();
  expect(reads).toBe(1);

  visible = [item];
  await page.getByRole('button', { name: 'Tải lại ứng viên', exact: true }).click();
  await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.getByText('JAVA', { exact: false })).toBeVisible();
  await expect(page.getByText('Chưa có hồ sơ được chia sẻ hợp lệ.')).toHaveCount(0);
  expect(reads).toBe(2);

  visible = [];
  await page.getByRole('dialog').getByRole('button', { name: 'Thu gọn hồ sơ', exact: true }).click();
  await page.getByRole('button', { name: 'Tải lại ứng viên', exact: true }).click();
  await expect(page.getByText('Chưa có hồ sơ được chia sẻ hợp lệ.')).toBeVisible();
  await expect(page.getByText('JAVA', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tiếp nhận thực tập' })).toHaveCount(0);
  expect(reads).toBe(3);
});
test('decline requires a selected reason', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/enterprise/proposals/proposal-1/decision', async route => {
    expect(route.request().postDataJSON()).toEqual({ expectedVersion: 4, decision: 'DECLINE', reasonCode: 'SCHEDULE_CONFLICT' });
    await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', r => r.fulfill({ json: pageOf([{ ...item, state: 'DECLINED', version: 5 }]) }));
    await route.fulfill({ json: { ...item, state: 'DECLINED', version: 5 } });
  });
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click(); await page.getByRole('button', { name: 'Từ chối', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Xác nhận từ chối' })).toBeDisabled();
  await page.getByLabel('Lý do từ chối').selectOption('SCHEDULE_CONFLICT');
  await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
  await expect(page.locator('.proposal-card .cooperation-state').getByText('Doanh nghiệp đã từ chối', { exact: true })).toBeVisible();
});

test('enterprise state filter resets the accumulated candidates and requests the first matching page', async ({ page }) => {
  await setup(page);const requests: {page: number; state: string | null}[] = [];
  const rows = Array.from({length: 12}, (_, n) => ({...item, proposalItemId: `proposal-${n + 1}`, state: n === 0 ? 'DECLINED' : 'ENTERPRISE_ACCEPTED'}));
  await page.route('**/api/v1/enterprise/proposals/*/profile', r => r.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['skills'], data: {skills: []}}}));
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', r => {
    const q = new URL(r.request().url()).searchParams, pageIndex = Number(q.get('page')), state = q.get('state');requests.push({page: pageIndex, state});
    const visible = state ? rows.filter(row => row.state === state) : rows;
    return r.fulfill({json: {content: visible.slice(pageIndex * 10, pageIndex * 10 + 10), page: pageIndex, size: 10, totalElements: visible.length, totalPages: Math.ceil(visible.length / 10)}});
  });
  await page.goto(fixture);await expect(page.locator('.enterprise-candidate-card')).toHaveCount(10);
  await page.locator('.candidate-load-more').scrollIntoViewIfNeeded();
  await expect(page.locator('.enterprise-candidate-card')).toHaveCount(12);
  await page.getByRole('group', {name: 'Lọc trạng thái ứng viên', exact: true}).getByRole('button', {name: /Đã từ chối/}).click();
  await expect(page.locator('.proposal-card .cooperation-state').getByText('Doanh nghiệp đã từ chối', {exact: true})).toBeVisible();
  expect(requests.at(-1)).toEqual({page: 0, state: 'DECLINED'});
  await expect(page.getByRole('heading', {name: 'Ứng viên 1', exact: true})).toBeVisible();
  await expect(page.locator('.candidate-load-more')).toHaveCount(0);
});

test('candidate dialogs open one profile at a time and scrolling the closed list appends batches without unshared fields', async ({ page }) => {
  await setup(page);
  const requests: {page: number; size: number; state: string | null}[] = [];
  const candidates = Array.from({length: 23}, (_, n) => ({...item, proposalItemId: `proposal-${n + 1}`, state: n === 0 ? 'DECLINED' : 'SHARED'}));
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', route => {
    const q = new URL(route.request().url()).searchParams;
    const number = Number(q.get('page')), size = Number(q.get('size')), state = q.get('state');
    requests.push({page: number, size, state});
    const visible = state ? candidates.filter(row => row.state === state) : candidates;
    return route.fulfill({json: {content: visible.slice(number * size, (number + 1) * size), page: number, size, totalElements: visible.length, totalPages: Math.ceil(visible.length / size)}});
  });
  await page.route('**/api/v1/enterprise/proposals/*/profile', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!;
    return route.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['displayName', 'skills'],
      data: {displayName: 'Sinh viên ' + id.split('-').at(-1), email: 'PRIVATE@example.test', skills: [{kind: 'CANONICAL', skill: {skillCode: 'JAVA', level: 3, yearsPractice: 1}}]}}});
  });
  await page.goto(fixture);
  const cards = page.locator('.enterprise-candidate-card');
  await expect(cards).toHaveCount(10);
  await expect(page.locator('.proposal-profile')).toHaveCount(0);
  await expect(cards.nth(2).getByRole('heading', {name: 'Sinh viên 3', exact: true})).toBeVisible();
  await cards.nth(2).getByRole('button', {name: 'Xem hồ sơ', exact: true}).click();
  await expect(page.locator('.proposal-profile')).toHaveCount(1);
  await expect(page.getByRole('dialog').getByRole('button', {name: 'Thu gọn hồ sơ', exact: true})).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('dialog').getByRole('button', {name: 'Thu gọn hồ sơ', exact: true}).click();
  await cards.nth(3).getByRole('heading', {name: 'Sinh viên 4', exact: true}).click();
  await expect(cards.nth(2).locator('.proposal-profile')).toHaveCount(0);
  await expect(cards.nth(3).locator('.proposal-profile')).toHaveCount(1);
  await expect(page.getByText('PRIVATE@example.test', {exact: true})).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', {name: 'Thu gọn hồ sơ', exact: true}).click();
  await page.locator('.candidate-load-more').scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(20);
  expect(requests.at(-1)).toEqual({page: 1, size: 10, state: null});
  await expect(page.locator('.proposal-profile')).toHaveCount(0);
  await page.locator('.candidate-load-more').scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(23);
  await expect(page.locator('.candidate-load-more')).toHaveCount(0);
  expect(requests.map(request => request.page)).toEqual([0, 1, 2]);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({width, height: 844});
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await cards.first().evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
  await page.getByRole('group', {name: 'Lọc trạng thái ứng viên', exact: true}).getByRole('button', {name: /Đã từ chối/}).click();
  await expect(cards).toHaveCount(1);
  expect(requests.at(-1)).toEqual({page: 0, size: 10, state: 'DECLINED'});
  await expect(page.getByRole('heading', {name: 'Sinh viên 1', exact: true})).toBeVisible();
});

test('an uncertain decision keeps its profile mounted and blocks automatic or manual loading', async ({ page }) => {
  await setup(page);
  const candidates = Array.from({length: 10}, (_, n) => ({...item, proposalItemId: `proposal-${n + 1}`}));
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', route => route.fulfill({json: {content: candidates, page: 0, size: 10, totalElements: 11, totalPages: 2}}));
  await page.route('**/api/v1/enterprise/proposals/*/profile', route => route.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['majorCode'], data: {majorCode: 'IT'}}}));
  await page.route('**/api/v1/enterprise/proposals/proposal-1/decision', route => route.abort());
  await page.goto(fixture);
  const cards = page.locator('.enterprise-candidate-card');
  await cards.first().getByRole('button', {name: 'Xem hồ sơ', exact: true}).click();
  await cards.first().getByRole('button', {name: 'Tiếp nhận thực tập', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Thử lại quyết định đã gửi', exact: true})).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', {name: 'Thu gọn hồ sơ', exact: true})).toBeDisabled();
  await expect(cards.nth(1).getByRole('button', {name: 'Xem hồ sơ', exact: true, includeHidden: true})).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(cards.first().locator('.proposal-profile')).toBeVisible();
  await expect(cards.nth(1).locator('.proposal-profile')).toHaveCount(0);
  await page.locator('.candidate-load-more').scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', {name: 'Tải thêm ứng viên', exact: true, includeHidden: true})).toBeDisabled();
  await expect(cards).toHaveCount(10);
  await expect(page.getByRole('group', {name: 'Lọc trạng thái ứng viên', exact: true, includeHidden: true}).getByRole('button', {name: /Đã từ chối/, includeHidden: true})).toBeDisabled();
});

test('loading more retries the same failed page, deduplicates rows and works without IntersectionObserver', async ({ page }) => {
  await page.addInitScript(() => { Reflect.deleteProperty(window, 'IntersectionObserver'); });
  await setup(page);
  const candidates = Array.from({length: 12}, (_, n) => ({...item, proposalItemId: `proposal-${n + 1}`}));
  const requests: number[] = [];let failures = 1;
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', route => {
    const number = Number(new URL(route.request().url()).searchParams.get('page'));requests.push(number);
    if (number === 1 && failures-- > 0) return route.fulfill({status: 503, json: {errorCode: 'DEPENDENCY_UNAVAILABLE'}});
    return route.fulfill({json: {content: number === 0 ? candidates.slice(0, 10) : candidates.slice(9), page: number, size: 10, totalElements: 12, totalPages: 2}});
  });
  await page.route('**/api/v1/enterprise/proposals/*/profile', route => route.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['majorCode'], data: {majorCode: 'IT'}}}));
  await page.goto(fixture);
  const cards = page.locator('.enterprise-candidate-card');
  await expect(cards).toHaveCount(10);
  await cards.first().getByRole('button', {name: 'Xem hồ sơ', exact: true}).click();
  await expect(cards.first().locator('.proposal-profile')).toHaveCount(1);
  await page.getByRole('dialog').getByRole('button', {name: 'Thu gọn hồ sơ', exact: true}).click();
  await page.getByRole('button', {name: 'Tải thêm ứng viên', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Thử tải thêm ứng viên', exact: true})).toBeVisible();
  await expect(cards).toHaveCount(10);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', {name: 'Thử tải thêm ứng viên', exact: true}).click();
  await expect(cards).toHaveCount(12);
  await cards.first().getByRole('button', {name: 'Xem hồ sơ', exact: true}).click();
  await expect(cards.first().locator('.proposal-profile')).toHaveCount(1);
  await expect(page.locator('.candidate-list-end')).toHaveText('Đã hiển thị tất cả 12 ứng viên.');
  expect(requests).toEqual([0, 1, 1]);
});

test('changing the state filter cancels an in-flight append and ignores its late response', async ({ page }) => {
  await setup(page);
  let release: (() => void) | undefined, delivered = false;
  const candidates = Array.from({length: 10}, (_, n) => ({...item, proposalItemId: `proposal-${n + 1}`}));
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', async route => {
    const q = new URL(route.request().url()).searchParams;
    if (q.get('state') === 'DECLINED') return route.fulfill({json: pageOf([{...item, proposalItemId: 'filtered-candidate', state: 'DECLINED'}])});
    if (q.get('page') === '1') {
      await new Promise<void>(resolve => {release = resolve;});
      await route.fulfill({json: {content: [{...item, proposalItemId: 'stale-candidate'}], page: 1, size: 10, totalElements: 11, totalPages: 2}}).catch(() => {});
      delivered = true;return;
    }
    return route.fulfill({json: {content: candidates, page: 0, size: 10, totalElements: 11, totalPages: 2}});
  });
  const profileReads: string[] = [];
  await page.route('**/api/v1/enterprise/proposals/*/profile', route => {
    profileReads.push(route.request().url());
    return route.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['majorCode'], data: {majorCode: 'IT'}}});
  });
  await page.goto(fixture);
  await expect(page.locator('.enterprise-candidate-card')).toHaveCount(10);
  await page.locator('.candidate-load-more').scrollIntoViewIfNeeded();
  await expect.poll(() => Boolean(release)).toBe(true);
  await page.getByRole('group', {name: 'Lọc trạng thái ứng viên', exact: true}).getByRole('button', {name: /Đã từ chối/}).click();
  await expect(page.locator('.enterprise-candidate-card')).toHaveCount(1);
  release!();await expect.poll(() => delivered).toBe(true);
  await expect(page.locator('.enterprise-candidate-card')).toHaveCount(1);
  await expect(page.locator('.candidate-state-badge')).toHaveText('Doanh nghiệp đã từ chối');
  expect(profileReads.some(url => url.includes('stale-candidate'))).toBe(false);
});

test('an authorization failure while appending clears the previously visible candidates', async ({ page }) => {
  await setup(page);
  const candidates = Array.from({length: 10}, (_, n) => ({...item, proposalItemId: `proposal-${n + 1}`}));
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', route => new URL(route.request().url()).searchParams.get('page') === '1'
    ? route.fulfill({status: 403, json: {errorCode: 'ACCESS_DENIED'}})
    : route.fulfill({json: {content: candidates, page: 0, size: 10, totalElements: 11, totalPages: 2}}));
  await page.route('**/api/v1/enterprise/proposals/*/profile', route => route.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['displayName'], data: {displayName: 'Tên đã cấp quyền'}}}));
  await page.goto(fixture);
  await expect(page.locator('.enterprise-candidate-card')).toHaveCount(10);
  await expect(page.getByText('Tên đã cấp quyền', {exact: true}).first()).toBeVisible();
  await page.locator('.candidate-load-more').scrollIntoViewIfNeeded();
  await expect(page.locator('.enterprise-candidate-card')).toHaveCount(0);
  await expect(page.getByText('Tên đã cấp quyền', {exact: true})).toHaveCount(0);
  await expect(page.getByRole('button', {name: 'Tải lại ứng viên', exact: true})).toBeEnabled();
});

for (const field of ['cv', 'evidence'] as const) test(`${field} download rechecks the profile and uses the authenticated binary File API with a neutral filename`, async ({ page }) => {
  await setup(page);const fileId = '00000000-0000-4000-8000-000000000081', pdf = '%PDF-1.4\nsynthetic test\n%%EOF';let profileReads = 0, downloads = 0;
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', r => {
    const file = {fileId, contentType: 'application/pdf', sizeBytes: pdf.length, scanStatus: 'CLEAN', originalName: 'PRIVATE-STUDENT.pdf'};
    profileReads++;return r.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: [field],
      data: {[field]: field === 'cv' ? file : [file]}}});
  });
  await page.route(`**/api/v1/files/${fileId}/content`, r => {
    downloads++;expect(r.request().method()).toBe('GET');expect(r.request().headers()['x-organization-id']).toBe('enterprise-1');
    return r.fulfill({contentType: 'application/pdf', body: pdf});
  });
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();const downloaded = page.waitForEvent('download');
  await page.getByRole('button', {name: field === 'cv' ? 'Tải CV' : 'Tải minh chứng', exact: true}).click();
  expect((await downloaded).suggestedFilename()).toBe(`${fileId}.pdf`);expect(profileReads).toBeGreaterThanOrEqual(2);expect(downloads).toBe(1);
});

test('revoked profile prevents a CV content request and an unavailable File API never fabricates a download', async ({ page }) => {
  await setup(page);const fileId = '00000000-0000-4000-8000-000000000081';let revoked = false, contentRequests = 0;
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', r => revoked
    ? r.fulfill({status: 403, json: {errorCode: 'ACCESS_DENIED'}})
    : r.fulfill({json: {profileVersion: 2, validUntil: item.reservationUntil, allowedFields: ['cv'], data: {cv: {fileId, contentType: 'application/pdf', sizeBytes: 100, scanStatus: 'CLEAN'}}}}));
  await page.route(`**/api/v1/files/${fileId}/content`, r => {contentRequests++;return r.fulfill({status: 503, json: {errorCode: 'DEPENDENCY_UNAVAILABLE'}});});
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();await page.getByRole('button', {name: 'Tải CV', exact: true}).click();
  await expect(page.getByText('Chưa tải được tệp. Vui lòng thử lại sau.', {exact: true})).toBeVisible();expect(contentRequests).toBe(1);
  revoked = true;await page.getByRole('button', {name: 'Tải CV', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Kiểm tra lại ứng viên', exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Tải CV', exact: true})).toHaveCount(0);expect(contentRequests).toBe(1);
});
test('lost response retries the exact key and payload and blocks a second decision', async ({ page }) => {
  await setup(page); const attempts: { key: string; body: string | null }[] = [];
  await page.route('**/api/v1/enterprise/proposals/proposal-1/decision', async route => {
    attempts.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData() });
    if (attempts.length === 1) return route.abort('failed');
    await route.fulfill({ json: { ...item, state: 'ENTERPRISE_ACCEPTED', version: 5 } });
  });
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click(); await page.getByRole('button', { name: 'Tiếp nhận thực tập' }).click();
  await expect(page.getByRole('button', { name: 'Tiếp nhận thực tập' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Tải lại ứng viên', includeHidden: true })).toBeDisabled();
  expect(await page.evaluate(() => window.dispatchEvent(new Event('demand-before-leave', {cancelable: true})))).toBe(false);
  await page.getByRole('button', { name: 'Thử lại quyết định đã gửi' }).click();
  await expect.poll(() => attempts.length).toBe(2); expect(attempts[0]).toEqual(attempts[1]); expect(attempts[0].key).toMatch(/^[0-9a-f-]{36}$/);
});
test('version conflict clears the profile and forces a reload', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/enterprise/proposals/proposal-1/decision', route => route.fulfill({ status: 409, json: { errorCode: 'VERSION_CONFLICT' } }));
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click(); await page.getByRole('button', { name: 'Tiếp nhận thực tập' }).click();
  await expect(page.getByRole('button', { name: 'Kiểm tra lại ứng viên' })).toBeVisible();
  await expect(page.getByText('JAVA', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tiếp nhận thực tập' })).toHaveCount(0);
});
test('expired reservation and revoked profile cannot be decided', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/enterprise/cooperations/coop-1/proposals?*', route => route.fulfill({ json: pageOf([{ ...item, reservationUntil: '2026-11-09T00:00:00Z' }]) }));
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click(); await expect(page.getByRole('button', { name: 'Tiếp nhận thực tập' })).toBeDisabled();
  await expect(page.getByText('Đã hết thời gian giữ chỗ.')).toBeVisible();
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', route => route.fulfill({ status: 403, json: { errorCode: 'ACCESS_DENIED' } }));
  await page.getByRole('dialog').getByRole('button', { name: 'Thu gọn hồ sơ', exact: true }).click();
  await page.getByRole('button', { name: 'Tải lại ứng viên' }).click();
  await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();
  await expect(page.getByText(/hồ sơ đã ngừng được chia sẻ/)).toBeVisible();
  await expect(page.getByText('JAVA', { exact: false })).toHaveCount(0);
});

test('shared profile expires on screen and focus rechecks revoked authority', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', route => route.fulfill({json: {
    profileVersion: 2, validUntil: '2026-11-10T10:00:03Z', allowedFields: ['phone', 'certificates'],
    data: {phone: '0901234567', certificates: [{certificateId: 'cert-1', title: 'Java Certificate', issuer: 'School', issuedOn: '2026-01-01', expiresOn: null}], email: 'PRIVATE-EMAIL'},
  }}));
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();await expect(page.getByText('Java Certificate', {exact: true})).toBeVisible();
  await expect(page.getByText('0901234567', {exact: false})).toBeVisible();await expect(page.getByText('PRIVATE-EMAIL')).toHaveCount(0);
  await page.clock.fastForward(4000);await expect(page.getByText('Quyền xem hồ sơ đã hết hạn.', {exact: true})).toBeVisible();
  await expect(page.getByText('Java Certificate', {exact: true})).toHaveCount(0);
  await expect(page.getByRole('button', {name: 'Tiếp nhận thực tập'})).toBeDisabled();
  await page.route('**/api/v1/enterprise/proposals/proposal-1/profile', route => route.fulfill({status: 403, json: {errorCode: 'ACCESS_DENIED'}}));
  await page.evaluate(() => {window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'));});
  await expect(page.getByText(/hồ sơ đã ngừng được chia sẻ/)).toBeVisible();
  await expect(page.getByText('0901234567', {exact: false})).toHaveCount(0);
});

test('focus revalidation preserves an uncertain enterprise decision key', async ({ page }) => {
  await setup(page);const attempts: {key: string;body: string | null}[] = [];
  await page.route('**/api/v1/enterprise/proposals/proposal-1/decision', route => {
    attempts.push({key: route.request().headers()['idempotency-key'], body: route.request().postData()});
    return attempts.length === 1 ? route.abort('failed') : route.fulfill({json: {...item, state: 'ENTERPRISE_ACCEPTED', version: 5}});
  });
  await page.goto(fixture);await page.getByRole('button', { name: 'Xem hồ sơ', exact: true }).click();await page.getByRole('button', {name: 'Tiếp nhận thực tập'}).click();
  await expect(page.getByRole('button', {name: 'Thử lại quyết định đã gửi'})).toBeVisible();
  await page.evaluate(() => {window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'));});
  await page.getByRole('button', {name: 'Thử lại quyết định đã gửi'}).click();
  await expect.poll(() => attempts.length).toBe(2);expect(attempts[0]).toEqual(attempts[1]);
});

test('enterprise aggregate consumes only the protected T4 bands and rejects raw counters', async ({ page }) => {
  await setup(page);let unsafe = false;
  await page.route('**/api/v1/matching/evaluate', route => {
    expect(route.request().postDataJSON()).toEqual({demandId: 'demand-1', expectedDemandVersion: 2, expectedCriteriaVersion: 1});
    return route.fulfill({json: {audience: 'ENTERPRISE', release: {releaseId: 'release-1', matchRunId: 'run-1', eligibleBand: '5-9'}, ...(unsafe ? {rawCount: 7, students: ['PRIVATE-STUDENT']} : {})}});
  });
  await page.goto(fixture + '?aggregate');await page.getByRole('button', {name: 'Xem thống kê đối chiếu', exact: true}).click();
  await expect(page.getByText('5–9 ứng viên', {exact: true})).toBeVisible();
  unsafe = true;await page.getByRole('button', {name: 'Xem thống kê đối chiếu', exact: true}).click();
  await expect(page.getByText('Chưa nhận được bản thống kê được bảo vệ hợp lệ.', {exact: true})).toBeVisible();
  await expect(page.getByText('5–9 ứng viên', {exact: true})).toHaveCount(0);await expect(page.getByText('PRIVATE-STUDENT')).toHaveCount(0);
});

test('case deep link opens the exact T3 resource and respects denied reads', async ({ page }) => {
  await mockNavigationReads(page);
  const caseId = '00000000-0000-4000-8000-000000000099';
  await page.route('**/api/v1/**', route => route.fulfill({ json: pageOf([]) }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({json: {userId: 'school-staff', email: 'school@example.test', displayName: 'Cán bộ trường', memberships: [{role: 'SCHOOL_STAFF', organizationId: 'school-1'}]}}));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({json: [{role: 'SCHOOL_STAFF', organizationId: 'school-1', permissions: []}]}));
  let denied = false;
  await page.route(`**/api/v1/t3/cases/${caseId}`, route => denied
    ? route.fulfill({status: 404, json: {errorCode: 'RESOURCE_NOT_FOUND'}})
    : route.fulfill({json: {caseId, placementId: 'placement-1', schoolOrgId: 'school-1', enterpriseOrgId: 'enterprise-1', termId: 'term-1', state: 'WAITING_START', version: 1}}));
  await page.goto(`/workspace/cases/${caseId}`);await expect(page.getByText('Trạng thái: Chờ bắt đầu', {exact: true})).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/workspace/cases/${caseId}$`));
  denied = true;await page.getByRole('button', {name: 'Tải lại hồ sơ thực tập'}).click();
  await expect(page.getByText('Không đọc được hồ sơ thực tập. Kiểm tra phân công và quyền truy cập hiện hành.', {exact: true})).toBeVisible();
  await expect(page.getByText('Trạng thái: Chờ bắt đầu', {exact: true})).toHaveCount(0);
});

test('HR case deep link selects a current assignment and preserves T3 denial after revocation', async ({ page }) => {
  const caseId = '00000000-0000-4000-8000-000000000099';
  const membership = {role: 'ENTERPRISE', organizationId: 'enterprise-1'};
  const unexpected: string[] = [];
  await page.route('**/api/v1/**', r => {
    unexpected.push(new URL(r.request().url()).pathname);
    return r.fulfill({status: 401, json: {errorCode: 'SESSION_EXPIRED'}});
  });
  await mockNavigationReads(page);
  await page.route('**/api/v1/auth/activity', r => r.fulfill({json: {idleTimeoutSeconds: 1800}}));
  await page.route('**/api/v1/notifications', r => r.fulfill({json: pageOf([])}));
  await page.route('**/api/v1/partner-discovery/enterprise-1', r => r.fulfill({json: {organizationId: 'enterprise-1', media: []}}));
  await page.route('**/api/v1/auth/me', r => r.fulfill({json: {userId: 'hr-1', email: 'hr@example.test', displayName: 'HR', memberships: [membership]}}));
  await page.route('**/api/v1/auth/csrf', r => r.fulfill({json: {headerName: 'X-CSRF-TOKEN', token: 'fixture-token'}}));
  await page.route('**/api/v1/auth/me/permissions', r => r.fulfill({json: [{...membership, permissions: ['t3:workspace:read']}]}));
  await page.route('**/api/v1/cooperation/organizations', r => r.fulfill({json: [
    {id: 'school-1', name: 'Synthetic School', type: 'UNIVERSITY'},
    {id: 'enterprise-1', name: 'Synthetic Enterprise', type: 'ENTERPRISE'},
  ]}));
  const assignment = {kind: 'HR', userId: 'hr-1', active: true, version: 1, grantedBy: 'coordinator-1', decisionRef: 'TEST',
    validFrom: '2020-01-01T00:00:00Z', validUntil: '2099-01-01T00:00:00Z',
    scope: {schoolOrgId: 'school-1', enterpriseOrgId: 'enterprise-1', termId: 'term-1', groupId: null, caseId: null}};
  await mockContextLabels(page, assignment.scope);
  await page.route('**/api/v1/t3/context-assignments/me', r => r.fulfill({json: [
    {...assignment, id: 'expired', validUntil: '2020-01-02T00:00:00Z'},
    {...assignment, id: 'other-scope', scope: {...assignment.scope, termId: 'other-term'}},
    {...assignment, id: 'current-scope'},
  ]}));
  await page.route('**/api/v1/t3/cohorts?*', r => r.fulfill({json: pageOf([])}));
  let denied = false;const selected: string[] = [];
  await page.route(`**/api/v1/t3/cases/${caseId}`, r => {
    const context = r.request().headers()['x-context-assignment-id'] || '';selected.push(context);
    return context === 'current-scope' && !denied
      ? r.fulfill({json: {...assignment.scope, caseId, placementId: 'placement-1', state: 'IN_PROGRESS', version: 1}})
      : r.fulfill({status: 404, json: {errorCode: 'RESOURCE_NOT_FOUND'}});
  });
  await page.goto(`/workspace/cases/${caseId}`);
  await expect(page.getByText('Trạng thái: Đang thực tập', {exact: true})).toBeVisible();
  // The merged cohort UI has no assignment dropdown on a case deep link.
  // Verify the selected authority through actual scoped requests below.
  await expect(page.getByRole('region', {name: 'Phạm vi đợt thực tập'})).toBeVisible();
  expect(selected).toContain('');
  // Reference refresh may revalidate a read; only the current scope may expose the case.
  expect([...new Set(selected.filter(Boolean))]).toEqual(['other-scope', 'current-scope']);
  expect(selected.at(-1)).toBe('current-scope');
  denied = true;await page.getByRole('button', {name: 'Tải lại hồ sơ thực tập'}).click();
  await expect(page.getByText('Không đọc được hồ sơ thực tập. Kiểm tra phân công và quyền truy cập hiện hành.', {exact: true})).toBeVisible();
  await expect(page.getByText('Trạng thái: Đang thực tập', {exact: true})).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('school progress and capacity distinguish acceptance from placement', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', route => route.fulfill({ json: pageOf([
    { ...item, studentUserId: 'school-student-1', invitationId: 'invite-1', placementId: null, state: 'ENTERPRISE_ACCEPTED', shareIsActive: true, shareNeedsUpdate: false, activeConsentId: 'consent-1', activeConsentVersion: 1, activeConsentExpiresAt: item.reservationUntil, shareableFields: ['skills'] },
  ]) }));
  await page.route('**/api/v1/school/cooperations/coop-1/capacity', route => route.fulfill({ json: { quantity: 3, activeReservations: 1, placedCount: 0, openForNomination: 2 } }));
  await page.route('**/api/v1/school/cooperations/coop-1/publication', route => route.fulfill({ json: { cooperationId: 'coop-1', publishedAt: null, closedAt: null, version: 3 } }));
  await page.goto(fixture + '?school');
  await expect(page.locator('.proposal-capacity dd')).toHaveText(['3', '1', '0', '2']);
  const row = schoolCandidateRow(page, 1);
  await expect(row).toContainText('Sinh viên đã đồng ý'); await expect(row).toContainText('Đã cấp chia sẻ'); await expect(row).toContainText('Doanh nghiệp đã đồng ý');
  await expect(page.getByLabel('Thời điểm công bố')).toBeVisible();
});

test('school separates consent evidence from sharing and filters proposals without changing capacity', async ({ page }) => {
  await setup(page);const until = '2026-11-10T10:01:00Z';
  const accepted = {...item, studentUserId: 'student-accepted', state: 'ACCEPTED', invitationId: 'invite-1', shareId: null,
    activeConsentId: 'consent-1', activeConsentVersion: 1, activeConsentExpiresAt: until, shareableFields: ['skills'], shareIsActive: false, shareNeedsUpdate: false};
  const reserved = {...accepted, proposalItemId: 'proposal-2', studentUserId: 'student-reserved', state: 'RESERVED', invitationId: null,
    activeConsentId: null, activeConsentVersion: null, activeConsentExpiresAt: null, shareableFields: []};
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', r => {
    const state = new URL(r.request().url()).searchParams.get('state'), rows = [accepted, reserved];
    return r.fulfill({json: pageOf(state ? rows.filter(row => row.state === state) : rows)});
  });
  await page.route('**/api/v1/school/cooperations/coop-1/capacity', r => r.fulfill({json: {quantity: 3, activeReservations: 2, placedCount: 0, openForNomination: 1}}));
  await page.route('**/api/v1/school/cooperations/coop-1/publication', r => r.fulfill({json: {cooperationId: 'coop-1', version: 3, publishedAt: null, closedAt: null}}));
  await page.goto(fixture + '?school');
  await expect(page.getByRole('columnheader', {name: 'Sinh viên đồng ý chia sẻ', exact: true})).toBeVisible();
  const row = schoolCandidateRow(page, 1);
  await expect(row.locator('td').nth(1)).toContainText('Đồng ý chia sẻ còn hiệu lực.');
  await expect(row.locator('td').nth(1)).toContainText('Thông tin có thể chia sẻ: Kỹ năng');
  await expect(row.locator('td').nth(2)).toContainText('Chưa chia sẻ');
  await page.clock.fastForward(61000);await expect(row.locator('td').nth(1)).toContainText('Chưa có đồng ý chia sẻ còn hiệu lực.');
  await page.getByRole('combobox', {name: 'Lọc trạng thái đề xuất', exact: true}).selectOption('RESERVED');
  await expect(page.getByRole('rowheader')).toHaveCount(1);
  await expect(schoolCandidateRow(page, 1).locator('td').last()).toHaveText('Đang giữ chỗ');
  await expect(page.locator('.proposal-capacity dd')).toHaveText(['3', '2', '0', '1']);
});

const schoolItem = { ...item, studentUserId: 'school-student-1', invitationId: 'invite-1', placementId: null,
  activeConsentId: 'consent-new', activeConsentVersion: 3, activeConsentExpiresAt: '2026-11-10T12:00:00Z',
  shareableFields: ['skills'], shareIsActive: false, shareNeedsUpdate: true };
async function schoolSetup(page: Page, proposal: object) {
  await setup(page);
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', route => route.fulfill({ json: pageOf([proposal]) }));
  await page.route('**/api/v1/school/cooperations/coop-1/capacity', route => route.fulfill({ json: { quantity: 3, activeReservations: 1, placedCount: 0, openForNomination: 2 } }));
  await page.route('**/api/v1/school/cooperations/coop-1/publication', route => route.fulfill({ json: { cooperationId: 'coop-1', publishedAt: null, closedAt: null, version: 3 } }));
}
test('consent remains separate from reservation and expires correctly for a 30-day grant', async ({ page }) => {
  await schoolSetup(page, {...schoolItem, activeConsentExpiresAt: '2026-12-10T10:00:00Z'});
  await page.goto(fixture + '?school');const cell = schoolCandidateRow(page, 1).locator('td').nth(1);
  await expect(cell).toContainText('Đồng ý chia sẻ còn hiệu lực.');
  // Each fake-clock jump must stay below the browser's signed 32-bit timer limit.
  await page.clock.fastForward(24 * 86400000);await page.clock.fastForward(2 * 86400000);
  await expect(cell).toContainText('Đồng ý chia sẻ còn hiệu lực.');
  await page.clock.fastForward(5 * 86400000);await expect(cell).toContainText('Chưa có đồng ý chia sẻ còn hiệu lực.');
});
for (const first of [true, false]) test(first ? 'school explicitly grants the first share with actual consent version' : 'school re-shares only new consent fields within its expiry', async ({ page }) => {
  const proposal = { ...schoolItem, state: first ? 'ACCEPTED' : 'SHARED', shareId: first ? null : 'old-share', shareNeedsUpdate: !first };
  await schoolSetup(page, proposal);
  let submitted = false;
  await page.route('**/api/v1/school/proposals/proposal-1/shares', async route => {
    const body = route.request().postDataJSON();submitted = true;
    expect(route.request().headers()['x-organization-id']).toBe('school-1');
    expect(body).toMatchObject({ proposalItemId: 'proposal-1', consentId: 'consent-new', expectedConsentVersion: 3, expectedProposalVersion: 4, fieldWhitelist: ['skills'] });
    expect(Date.parse(body.expiresAt)).toBeGreaterThan(Date.parse('2026-11-10T10:00:00Z'));
    expect(Date.parse(body.expiresAt)).toBeLessThanOrEqual(Date.parse(schoolItem.activeConsentExpiresAt));
    await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', r => r.fulfill({ json: pageOf([{ ...proposal, shareId: 'new-share', version: 5, state: 'SHARED', shareIsActive: true, shareNeedsUpdate: false }]) }));
    await route.fulfill({ status: 201, json: { shareId: 'new-share' } });
  });
  await page.goto(fixture + '?school');
  await page.getByRole('button', { name: first ? 'Cấp chia sẻ' : 'Cập nhật chia sẻ', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Kỹ năng', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Ngành', exact: true })).toHaveCount(0);
  expect(submitted).toBe(false);
  await page.getByRole('button', { name: 'Xác nhận cấp chia sẻ' }).click();
  await expect(page.getByText('Đã cấp chia sẻ', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cập nhật chia sẻ', exact: true })).toHaveCount(0);
});
test('school waits for active consent and hides unnecessary updates for an active share', async ({ page }) => {
  await schoolSetup(page, { ...schoolItem, activeConsentId: null, activeConsentVersion: null, activeConsentExpiresAt: null, shareableFields: [], shareNeedsUpdate: false });
  await page.goto(fixture + '?school');
  await expect(page.getByText('Chờ sinh viên cấp quyền chia sẻ còn hiệu lực.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cập nhật chia sẻ', exact: true })).toHaveCount(0);
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', route => route.fulfill({ json: pageOf([{ ...schoolItem, state: 'ENTERPRISE_ACCEPTED', shareIsActive: true, shareNeedsUpdate: false }]) }));
  await page.getByRole('button', { name: 'Tải lại tiến trình' }).click();
  await expect(page.getByRole('cell', { name: 'Doanh nghiệp đã đồng ý', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cập nhật chia sẻ', exact: true })).toHaveCount(0);
});
test('school updates sharing after enterprise acceptance without changing that decision', async ({ page }) => {
  const proposal = { ...schoolItem, state: 'ENTERPRISE_ACCEPTED', version: 5 };
  await schoolSetup(page, proposal);
  let decisions = 0;
  await page.route('**/api/v1/enterprise/proposals/*/decision', route => { decisions++; return route.fulfill({ status: 500, json: {} }); });
  await page.route('**/api/v1/school/proposals/proposal-1/shares', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ expectedProposalVersion: 5, consentId: 'consent-new', expectedConsentVersion: 3, fieldWhitelist: ['skills'] });
    await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', r => r.fulfill({ json: pageOf([{ ...proposal, shareId: 'new-share', version: 6, shareIsActive: true, shareNeedsUpdate: false }]) }));
    await route.fulfill({ status: 201, json: { shareId: 'new-share' } });
  });
  await page.goto(fixture + '?school');
  await expect(page.getByText('Doanh nghiệp đã đồng ý tiếp nhận. Cập nhật chia sẻ vẫn giữ nguyên quyết định này.')).toBeVisible();
  await page.getByRole('button', { name: 'Cập nhật chia sẻ', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận cấp chia sẻ' }).click();
  await expect(page.getByText('Đã cấp chia sẻ', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Doanh nghiệp đã đồng ý', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cập nhật chia sẻ', exact: true })).toHaveCount(0);
  expect(decisions).toBe(0);
});
test('student withdraw confirmation cancels the opportunity, while consent revoke uses a separate action', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/invitations/me?*', route => route.fulfill({ json: pageOf([{ invitationId: 'invite-1', title: 'Lời mời thử nghiệm', enterpriseName: 'Doanh nghiệp mẫu', enterpriseOrgId: 'enterprise-1', schoolOrgId: 'school-1', termId: 'term-1', state: 'ACCEPTED', version: 2, expiresAt: item.reservationUntil }]) }));
  await page.route('**/api/v1/students/me/consents?*', route => route.fulfill({ json: pageOf([{ consentId: 'consent-1', invitationId: 'invite-1', recipientOrgId: 'enterprise-1', schoolOrgId: 'school-1', termId: 'term-1', fieldWhitelist: ['skills'], lineageVersion: 3, expiresAt: item.reservationUntil, revokedAt: null, replacedByConsentId: null }]) }));
  await page.route('**/api/v1/school/terms/term-1/profile-sharing-policy', route => route.fulfill({ json: { version: 0, allowedFields: ['skills'] } }));
  let withdrawals = 0, revocations = 0;
  await page.route('**/api/v1/invitations/invite-1/withdraw', route => { withdrawals++; return route.fulfill({ json: {} }); });
  await page.route('**/api/v1/students/me/consents/consent-1/revoke', route => {
    revocations++; expect(route.request().postDataJSON()).toEqual({ expectedLineageVersion: 3, reasonCode: 'STUDENT_REVOKED' }); return route.fulfill({ json: {} });
  });
  await page.goto(fixture + '?student');
  const sharingLedger = page.locator('.student-consent-ledger');
  await expect(sharingLedger.getByRole('heading', { name: 'Quyền chia sẻ hồ sơ tuyển chọn', exact: true })).toBeVisible();
  // Hộp xác nhận của giao diện (confirm.tsx) thay cho window.confirm: kiểm nội dung cảnh báo, Quay lại không gửi lệnh.
  const withdrawDialog = page.getByRole('dialog', { name: 'Rút nhận lời?', exact: true });
  await page.getByRole('button', { name: 'Rút nhận lời', exact: true }).click();
  await expect(withdrawDialog).toContainText('không thể hoàn tác'); await expect(withdrawDialog).toContainText('HỦY BỎ');
  await withdrawDialog.getByRole('button', { name: 'Quay lại', exact: true }).click();
  await expect(withdrawDialog).toHaveCount(0);expect(withdrawals).toBe(0);
  await sharingLedger.getByRole('button', { name: 'Thu hồi quyền chia sẻ', exact: true }).click();
  await expect.poll(() => revocations).toBe(1);expect(withdrawals).toBe(0);
  await page.getByRole('button', { name: 'Rút nhận lời', exact: true }).click();
  await withdrawDialog.getByRole('button', { name: 'Rút nhận lời', exact: true }).click();
  await expect.poll(() => withdrawals).toBe(1);
});

test('school publication banner sits at top of proposals and collapses when schedule already exists', async ({ page }) => {
  await schoolSetup(page, schoolItem);
  let currentPublication = {
    cooperationId: 'coop-1',
    publishedAt: '2026-11-09T02:00:00Z',
    closedAt: '2026-11-20T02:00:00Z',
    version: 3,
  };
  await page.route('**/api/v1/school/cooperations/coop-1/publication', async route => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      currentPublication = {
        cooperationId: 'coop-1',
        publishedAt: body.publishedAt,
        closedAt: body.closedAt,
        version: currentPublication.version + 1,
      };
      await route.fulfill({ json: currentPublication });
      return;
    }
    await route.fulfill({ json: currentPublication });
  });

  await page.goto(fixture + '?school');
  const publicationBox = await page.locator('.proposal-publication').boundingBox();
  const progressBox = await page.getByRole('heading', { name: 'Tiến trình đề xuất và chỉ tiêu', exact: true }).boundingBox();
  expect(publicationBox).not.toBeNull();
  expect(progressBox).not.toBeNull();
  expect(publicationBox!.y).toBeLessThan(progressBox!.y);

  await expect(page.locator('.proposal-publication-badge')).toHaveText('Đang công bố');
  await expect(page.getByLabel('Thời điểm công bố')).toHaveCount(0);

  await page.getByRole('button', { name: 'Chỉnh sửa lịch', exact: true }).click();
  await expect(page.getByLabel('Thời điểm công bố')).toBeVisible();
  await page.getByLabel('Thời điểm đóng').fill('2026-11-25T16:30');
  await page.getByRole('button', { name: 'Lưu thời gian công bố', exact: true }).click();

  await expect(page.getByText('Đã lưu thời gian công bố cơ hội.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Thời điểm công bố')).toHaveCount(0);
});
