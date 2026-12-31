import { test, expect, type Locator, type Page } from '@playwright/test';

// Interface fixtures only. Backend authorization, source ancestry and CAS are covered by separate MySQL tests.
const ids = { actor: '11111111-1111-4111-8111-111111111111', user: '22222222-2222-4222-8222-222222222222',
  org: '33333333-3333-4333-8333-333333333333', grant: '44444444-4444-4444-8444-444444444444' };
const catalog = [
  { code: 'student_profile:school:read', label: 'Xem hồ sơ sinh viên', description: 'Xem đúng trường, kỳ và phần thông tin được giao.', group: 'Hồ sơ sinh viên' },
  { code: 'schoolRosterImport:manage', label: 'Nhập danh sách sinh viên', description: 'Nhập danh sách cho kỳ được phân công.', group: 'Hồ sơ sinh viên' },
];
type Command = { method: string; path: string; body: Record<string, unknown>; key?: string };
async function fixtures(page: Page, options: { conflict?: boolean; forbidden?: boolean; empty?: boolean; overviewError?: boolean; large?: boolean; narrowed?: boolean; screeningRevoke?: boolean; restrictedHelp?: boolean } = {}) {
  await page.clock.install({ time: new Date('2026-12-11T03:00:00Z') });
  const commands: Command[] = [], queries: URLSearchParams[] = [];
  let version = 7, revoked = false, permissions = options.narrowed ? catalog.map(row => row.code) : ['student_profile:school:read'];
  const grant = () => ({ id: ids.grant, kind: options.screeningRevoke ? 'SCREENING_ASSIGNMENT' : 'SCHOOL_DELEGATION', userId: ids.user, displayName: 'Trần Thị Minh Anh', email: 'minhanh@permission-ui.example.test',
    organizationId: ids.org, organizationName: 'Trường Đại học kiểm thử', scopeLabel: 'Trường Đại học kiểm thử · Kỳ thực tập 2026–2027',
    permissionCodes: permissions, effectivePermissionCodes: revoked ? [] : permissions, validFrom: '2026-12-01T03:00:12.345Z', validUntil: '2026-12-31T03:00:45.678Z',
    active: !revoked, effective: !revoked, version, grantedBy: ids.actor, grantorName: 'Nguyễn Văn Người Cấp', canAmend: !revoked, canRevoke: !revoked,
    managePath: '/workspace/delegations', explanation: 'Phân công đang hợp lệ theo quyền nguồn trong trường và kỳ.',
    amendment: { path: '/school/delegations/' + ids.grant, values: { expectedVersion: version, permissionCodes: permissions, profileReadFields: ['displayName'], validFrom: '2026-12-01T03:00:12.345Z', validUntil: '2026-12-31T03:00:45.678Z' },
      permissionField: 'permissionCodes', allowedPermissionCodes: options.narrowed ? ['student_profile:school:read'] : catalog.map(row => row.code), allowedProfileReadFields: ['displayName', 'email'], minValidFrom: '2026-12-01T03:00:12.345Z', maxValidUntil: '2026-12-31T03:00:45.678Z' },
    revocation: { path: options.screeningRevoke ? '/screening/assignments/' + ids.grant + '/revoke' : '/school/delegations/' + ids.grant, method: options.screeningRevoke ? 'POST' : 'DELETE', requiresDecisionRef: !!options.screeningRevoke, values: { expectedVersion: version, ...(options.screeningRevoke ? { decisionRef: 'Old grant reference' } : {}) } } });
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1', '');
    const respond = (json: unknown, status = 200) => route.fulfill({ json, status });
    if (path === '/auth/me') return respond({ userId: ids.actor, email: 'manager@permission-ui.example.test', displayName: 'Nguyễn Văn Người Cấp', memberships: [{ role: 'SCHOOL_STAFF', organizationId: ids.org }] });
    if (path === '/auth/me/permissions') return respond([{ role: 'SCHOOL_STAFF', organizationId: ids.org, permissions: ['school:delegation:manage'] }]);
    if (path === '/auth/csrf') return respond({ headerName: 'X-CSRF-TOKEN', token: 'interface-fixture' });
    if (path === '/permission-management/overview') {
      if (options.overviewError) return respond({ code: 'AUTHORITY_SOURCE_UNAVAILABLE', traceId: 'fixture-safe' }, 503);
      return respond({ received: [], issued: [], receivedTotal: options.empty ? 0 : 1, issuedTotal: options.empty ? 0 : options.large ? 101 : 1,
        catalog, asOf: '2026-12-11T03:00:00Z', routes: options.empty ? [] : [{ id: 'school', title: 'Phân công cán bộ trường', description: 'Chọn người, nhiệm vụ, thông tin được xem và thời hạn trong trường/kỳ.', category: 'Nhà trường', path: '/workspace/delegations' }] });
    }
    if (path === '/permission-management/grants') {
      queries.push(url.searchParams);
      const view = url.searchParams.get('view'), search = url.searchParams.get('search') || '', state = url.searchParams.get('state');
      const empty = options.empty || !!search && !'minhanh trần thị minh anh'.includes(search.toLowerCase()) || state === 'effective' && revoked;
      const row = grant();
      if (view === 'received') { row.userId = ids.actor; row.displayName = 'Nguyễn Văn Người Cấp'; row.email = 'manager@permission-ui.example.test'; row.canAmend = false; row.canRevoke = false; }
      const count = empty ? 0 : options.large && view === 'issued' && !search && !state ? 101 : 1;
      return respond({ content: empty ? [] : [row], page: Number(url.searchParams.get('page') || 0), size: 25, totalElements: count, totalPages: Math.ceil(count / 25) });
    }
    if (path === '/permission-management/history') return respond({ content: [{ id: 'one', action: 'SCHOOL_DELEGATION_GRANTED', occurredAt: '2026-12-01T03:00:00Z', actorName: 'Nguyễn Văn Người Cấp', reasonCode: 'PERMISSION_CORRECTION' }], page: 0, size: 25, totalElements: 1, totalPages: 1 });
    if (path === '/permission-management/help') return respond({ title: 'Đúng người cấp, đúng trường và kỳ', steps: [{ title: 'Liên hệ người quản lý phân công', description: 'Người có quyền quản lý trong trường/kỳ bổ sung nhiệm vụ còn thiếu tại Phân công quyền cán bộ.', path: '/workspace/delegations', canOpen: !options.restrictedHelp }], notes: ['Nếu quyền nguồn chưa có nhiệm vụ cần giao, đại diện chính phải đề nghị Admin bổ sung theo quy trình duyệt.'] });
    if ([('/school/delegations/' + ids.grant), ('/screening/assignments/' + ids.grant + '/revoke')].includes(path) && request.method() !== 'GET') {
      commands.push({ path, method: request.method(), body: request.postDataJSON(), key: request.headers()['idempotency-key'] });
      if (options.conflict) return respond({ code: 'VERSION_CONFLICT', traceId: 'conflict-fixture' }, 409);
      if (options.forbidden) return respond({ code: 'ACCESS_DENIED', traceId: 'denied-fixture' }, 403);
      if (request.method() === 'PUT') permissions = request.postDataJSON().permissionCodes;
      else revoked = true;
      version++;
      return respond(grant());
    }
    if (path === '/cooperation/organizations') return respond([{ id: ids.org, name: 'Trường Đại học kiểm thử', type: 'UNIVERSITY' }]);
    if (path === '/partner-discovery/eligibility') return respond({ eligible: true });
    if (path.endsWith('/scopes')) return respond({ content: [], page: 0, size: 25, totalElements: 0, totalPages: 0 });
    if (['/organization-mandates', '/t3/context-assignments/me', '/auth/me/navigation-school-scopes'].includes(path)) return respond([]);
    return respond({ code: 'RESOURCE_NOT_FOUND' }, 404);
  });
  await page.goto('/workspace/permissions');
  await expect(page.getByRole('heading', { name: options.empty ? 'Quyền truy cập của tôi' : 'Một nơi để biết ai được làm gì' })).toBeVisible();
  return { commands, queries };
}
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Các phần quản lý quyền' }).getByRole('button', { name, exact: true });
async function issuedDetail(page: Page) {
  await tab(page, 'Phân công tôi quản lý').click();
  await expect(page.getByText('minhanh@permission-ui.example.test', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Chi tiết và điều chỉnh', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chi tiết phân quyền' });
  await expect(dialog).toBeVisible();
  return dialog;
}
async function prepareAmendment(page: Page, opened?: Locator) {
  const dialog = opened ?? await issuedDetail(page);
  await dialog.getByRole('button', { name: 'Bổ sung / giảm quyền / thời hạn', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Chọn / bỏ cả nhóm Hồ sơ sinh viên', exact: true }).check();
  await dialog.getByLabel('Căn cứ quyết định', { exact: true }).fill('QĐ phân công 12/2026');
  await dialog.getByLabel('Lý do điều chỉnh', { exact: true }).selectOption('PERMISSION_CORRECTION');
  await dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
  await expect(dialog.locator('.permission-change-review')).toBeFocused();
  return dialog;
}

test('desktop hub shows identities, source, real status and all received permission labels', async ({ page }) => {
  await fixtures(page);
  await expect(page.getByText('manager@permission-ui.example.test', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Trường Đại học kiểm thử', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Chi tiết và điều chỉnh', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chi tiết phân quyền' });
  await expect(dialog.getByText('Xem đúng trường, kỳ và phần thông tin được giao.', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Bổ sung / giảm quyền / thời hạn', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('heading', { name: 'Lịch sử cấp và điều chỉnh' })).toBeVisible();
  await expect(dialog.getByText('Cấp hoặc xác nhận phân công', { exact: true })).toBeVisible();
});

test('server paging and filters do not silently truncate to overview first hundred rows', async ({ page }) => {
  const { queries } = await fixtures(page, { large: true });
  await tab(page, 'Phân công tôi quản lý').click();
  await expect(page.getByText('Tìm thấy 101 phân công.', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Phân trang phân công' }).getByRole('button', { name: 'Sau', exact: true }).click();
  await expect.poll(() => queries.at(-1)?.get('page')).toBe('1');
  await page.getByLabel('Tìm người, email, tổ chức hoặc quyền', { exact: true }).fill('minhanh');
  await expect.poll(() => queries.at(-1)?.get('search')).toBe('minhanh');
  expect(queries.at(-1)?.get('page')).toBe('0');
  await page.getByLabel('Nhóm phân công', { exact: true }).selectOption('SCHOOL_DELEGATION');
  await page.getByLabel('Trạng thái', { exact: true }).selectOption('effective');
  await expect.poll(() => queries.at(-1)?.get('kind')).toBe('SCHOOL_DELEGATION');
  await expect.poll(() => queries.at(-1)?.get('state')).toBe('effective');
});

test('group selection supplements exact permissions only after diff and explicit confirmation; untouched instants retain seconds', async ({ page }) => {
  const { commands } = await fixtures(page);
  const dialog = await prepareAmendment(page);
  await expect(dialog.getByText('Bổ sung: Nhập danh sách sinh viên', { exact: true })).toBeVisible();
  const confirm = dialog.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true });
  await expect(confirm).toBeDisabled(); expect(commands).toHaveLength(0);
  await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
  await confirm.click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({ method: 'PUT', body: { expectedVersion: 7, reasonCode: 'PERMISSION_CORRECTION', decisionRef: 'QĐ phân công 12/2026',
    permissionCodes: catalog.map(row => row.code), profileReadFields: ['displayName'], validFrom: '2026-12-01T03:00:12.345Z', validUntil: '2026-12-31T03:00:45.678Z' } });
  expect(commands[0].key).toBeTruthy();
  await expect(page.getByText('Đã điều chỉnh phân công. Người nhận và các phân công phụ thuộc cần đăng nhập lại để cập nhật quyền.', { exact: true })).toBeVisible();
});

test('revoke explains dependent impact and never submits before explicit confirmation', async ({ page }) => {
  const { commands } = await fixtures(page);
  const dialog = await issuedDetail(page);
  await dialog.getByRole('button', { name: 'Thu hồi phân công', exact: true }).click();
  await dialog.getByLabel('Lý do điều chỉnh', { exact: true }).selectOption('ASSIGNMENT_ENDED');
  await dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
  await expect(dialog.getByText(/Phân công con dựa trên nguồn này có thể mất hiệu lực/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Xác nhận thu hồi', exact: true })).toBeDisabled();
  expect(commands).toHaveLength(0);
  await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
  await dialog.getByRole('button', { name: 'Xác nhận thu hồi', exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({ method: 'DELETE', body: { expectedVersion: 7, reasonCode: 'ASSIGNMENT_ENDED' } });
});

test('version conflict prevents stale resubmission instead of overwriting the newer decision', async ({ page }) => {
  const { commands } = await fixtures(page, { conflict: true });
  const dialog = await prepareAmendment(page);
  await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
  await dialog.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true }).click();
  await expect(dialog.getByText(/Hãy đóng chi tiết và tải lại quyền trước khi tiếp tục/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true })).toBeDisabled();
  expect(commands).toHaveLength(1);
});

test('blocked explicit mutation points immediately to relevant grant help without exposing target ID', async ({ page }) => {
  await fixtures(page, { forbidden: true });
  const dialog = await prepareAmendment(page);
  await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
  await dialog.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Tìm nơi cấp / bổ sung quyền', exact: true })).toHaveAttribute('href', '/workspace/permissions?area=school');
});

test('new account can discover missing-authority guidance without displaying grant commands', async ({ page }) => {
  await fixtures(page, { empty: true });
  await expect(tab(page, 'Cấp quyền đúng nơi')).toHaveCount(0);
  await expect(tab(page, 'Phân công tôi quản lý')).toHaveCount(0);
  await tab(page, 'Thiếu quyền: tìm nơi cấp').click();
  await page.getByLabel('Bạn đang vướng ở nghiệp vụ nào?', { exact: true }).selectOption('screening');
  await expect(page.getByText('Liên hệ người quản lý phân công', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true })).toHaveCount(0);
});

test('unavailable authority source is an error and locks management rather than rendering empty success', async ({ page }) => {
  await fixtures(page, { overviewError: true });
  await expect(page.getByText('Chưa xác minh được quyền hiện hành. Hãy tải lại; các thao tác quản lý đang tạm khóa.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chi tiết và điều chỉnh', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thử tải lại', exact: true })).toBeVisible();
});

test('desktop overview and detail have a readable density and preserve keyboard dialog focus', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fixtures(page);
  await tab(page, 'Phân công tôi quản lý').click();
  await expect(page.getByText('minhanh@permission-ui.example.test', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('.permission-summary-card').first()).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(tab(page, 'Quyền tôi được giao')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(tab(page, 'Phân công tôi quản lý')).toHaveCSS('background-color', 'rgb(7, 94, 99)');
  expect((await page.locator('.permission-card').first().boundingBox())!.width).toBeLessThan(600);
  if (process.env.PERMISSION_SCREENSHOT_DIR) await page.screenshot({ path: process.env.PERMISSION_SCREENSHOT_DIR + '/permission-management-desktop.png', fullPage: true });
  const dialog = await issuedDetail(page);
  await expect(dialog).toBeVisible();
  if (process.env.PERMISSION_SCREENSHOT_DIR) await dialog.screenshot({ path: process.env.PERMISSION_SCREENSHOT_DIR + '/permission-management-detail-desktop.png' });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Chi tiết và điều chỉnh', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  const review = await prepareAmendment(page, dialog);
  if (process.env.PERMISSION_SCREENSHOT_DIR) await review.locator('.permission-change-review').screenshot({ path: process.env.PERMISSION_SCREENSHOT_DIR + '/permission-management-review-desktop.png' });
  await review.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
  const discard = page.getByRole('button', { name: 'Bỏ chỉnh sửa và đóng', exact: true });
  if (await discard.isVisible()) await discard.click();
  await tab(page, 'Thiếu quyền: tìm nơi cấp').click();
  await expect(page.getByText('Liên hệ người quản lý phân công', { exact: true })).toBeVisible();
  if (process.env.PERMISSION_SCREENSHOT_DIR) await page.screenshot({ path: process.env.PERMISSION_SCREENSHOT_DIR + '/permission-management-help-desktop.png', fullPage: true });
});

test('narrowed source removes old unsupported rights explicitly and never submits hidden unavailable codes', async ({ page }) => {
  const { commands } = await fixtures(page, { narrowed: true });
  const dialog = await issuedDetail(page);
  await dialog.getByRole('button', { name: 'Bổ sung / giảm quyền / thời hạn', exact: true }).click();
  await expect(dialog.getByText(/Quyền nguồn đã thu hẹp/)).toContainText('Nhập danh sách sinh viên');
  await expect(dialog.getByRole('checkbox', { name: /^Nhập danh sách sinh viên/ })).toHaveCount(0);
  await dialog.getByLabel('Căn cứ quyết định', { exact: true }).fill('QĐ sửa đúng nguồn hiện hành');
  await dialog.getByLabel('Lý do điều chỉnh', { exact: true }).selectOption('PERMISSION_CORRECTION');
  await dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
  await expect(dialog.getByText('Giảm: Nhập danh sách sinh viên', { exact: true })).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
  await dialog.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0].body.permissionCodes).toEqual(['student_profile:school:read']);
});

test('removing student-profile read also removes its field mask and review makes the reduction visible', async ({ page }) => {
  const { commands } = await fixtures(page);
  const dialog = await prepareAmendment(page);
  await dialog.getByRole('checkbox', { name: /^Xem hồ sơ sinh viên/ }).uncheck();
  await expect(dialog.getByRole('checkbox', { name: 'Họ tên', exact: true })).not.toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Họ tên', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
  await expect(dialog.getByText('Thông tin sinh viên được xem sau sửa: Không chọn trường dữ liệu', { exact: true })).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
  await dialog.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0].body.permissionCodes).toEqual(['schoolRosterImport:manage']); expect(commands[0].body.profileReadFields).toEqual([]);
});

test('screening revoke requires a fresh decision reference and uses the native POST body only', async ({ page }) => {
  const { commands } = await fixtures(page, { screeningRevoke: true });
  const dialog = await issuedDetail(page);
  await dialog.getByRole('button', { name: 'Thu hồi phân công', exact: true }).click();
  await dialog.getByLabel('Lý do điều chỉnh', { exact: true }).selectOption('ASSIGNMENT_ENDED');
  await expect(dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true })).toBeDisabled();
  await dialog.getByLabel('Căn cứ quyết định', { exact: true }).fill('QĐ kết thúc phỏng vấn');
  await dialog.getByRole('button', { name: 'Xem lại thay đổi', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Tôi đã kiểm tra đúng người, phạm vi và hiểu ảnh hưởng tới quyền phụ thuộc.', exact: true }).check();
  await dialog.getByRole('button', { name: 'Xác nhận thu hồi', exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  expect(commands[0]).toMatchObject({ method: 'POST', path: '/screening/assignments/' + ids.grant + '/revoke', body: { expectedVersion: 7, reasonCode: 'ASSIGNMENT_ENDED', decisionRef: 'QĐ kết thúc phỏng vấn' } });
  expect(Object.keys(commands[0].body).sort()).toEqual(['decisionRef', 'expectedVersion', 'reasonCode']);
});

test('help explains the grantor destination without sending an unauthorized recipient into its page', async ({ page }) => {
  await fixtures(page, { restrictedHelp: true });
  await tab(page, 'Thiếu quyền: tìm nơi cấp').click();
  await expect(page.getByText('Người có thẩm quyền thực hiện tại:', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở nơi kiểm tra / cấp quyền', exact: true })).toHaveCount(0);
});

test('closing an edited grant preserves the draft until the user chooses to discard it', async ({ page }) => {
  const { commands } = await fixtures(page);
  const dialog = await prepareAmendment(page);
  await dialog.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
  await expect(dialog.getByText('Nội dung điều chỉnh chưa được lưu', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Tiếp tục chỉnh sửa', exact: true }).click();
  await expect(dialog.getByLabel('Căn cứ quyết định', { exact: true })).toHaveValue('QĐ phân công 12/2026');
  expect(commands).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
  await dialog.getByRole('button', { name: 'Bỏ chỉnh sửa và đóng', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});
