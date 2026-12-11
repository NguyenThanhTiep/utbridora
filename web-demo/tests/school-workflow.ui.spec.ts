import { expect, test, type Page } from '@playwright/test';
// UI API contract tests. Placement API availability/transactions belong to DEV10's runtime verification.
const url = '/tests/fixtures/proposals.html?school&workflow';
const pageOf = (content: object[]) => ({ content, page: 0, size: 25, totalElements: content.length, totalPages: content.length ? 1 : 0 });
const reserved = { proposalItemId: 'proposal-a', batchId: 'batch-1', studentUserId: 'student-a', cooperationId: 'coop-1', state: 'RESERVED', version: 1, reservationUntil: '2026-11-11T10:00:00Z',
  invitationId: null as string | null, shareId: null as string | null, placementId: null as string | null, activeConsentId: null, activeConsentVersion: null, activeConsentExpiresAt: null,
  shareableFields: [], shareIsActive: false, shareNeedsUpdate: false, shareVersion: null as number | null, eligibilityVersion: 7 };
async function setup(page: Page) {
  await page.clock.install({ time: new Date('2026-11-10T10:00:00Z') });
  await page.route('**/api/v1/school/terms/term-1/majors', r => r.fulfill({ json: [] }));
  await page.route('**/api/v1/taxonomy/skills?*', r => r.fulfill({ json: { taxonomyVersion: 'fixture-taxonomy', skills: pageOf([]) } }));
  // The school has no shared identity projection; keep student labels anonymous.
  await page.route(/\/api\/v1\/students\/student-a\/profile(?:\?.*)?$/, r => r.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
  await page.route('**/api/v1/auth/csrf', r => r.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'test-token' } }));
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', r => r.fulfill({ json: pageOf([]) }));
  await page.route('**/api/v1/school/cooperations/coop-1/capacity', r => r.fulfill({ json: { quantity: 3, placedCount: 0, activeReservations: 0, openForNomination: 3, declinedCount: 0 } }));
  await page.route('**/api/v1/school/cooperations/coop-1/publication', r => r.fulfill({ json: { cooperationId: 'coop-1', version: 3, publishedAt: null, closedAt: null } }));
  await page.route('**/api/v1/school/placements**', r => r.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } }));
}
test('school proposal progress reads Matching nominations and sends invitations without repeating Matching', async ({ page }) => {
  await setup(page);let invited=false;const matchingRequests:string[]=[];
  page.on('request',request=>{if(request.url().includes('/matching/'))matchingRequests.push(request.url());});
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*',route=>route.fulfill({json:pageOf([{
    ...reserved,state:invited?'INVITED':'RESERVED',invitationId:invited?'invite-a':null,version:invited?2:1,
  }])}));
  await page.route('**/api/v1/school/proposals/proposal-a/invite',route=>{
    expect(route.request().postDataJSON()).toEqual({expectedVersion:1,expiresAt:null});
    expect(route.request().headers()['x-csrf-token']).toBe('test-token');
    expect(route.request().headers()['x-organization-id']).toBe('school-1');
    invited=true;return route.fulfill({status:202,json:{invitationId:'invite-a',state:'PENDING'}});
  });
  await page.goto(url);
  await expect(page.getByRole('button',{name:'Tìm sinh viên phù hợp',exact:true})).toHaveCount(0);
  await expect(page.locator('.proposal-nomination')).toHaveCount(0);
  await expect(page.getByRole('table',{name:'Tiến trình của từng ứng viên'})).toContainText('Chưa gửi');
  await page.getByRole('button',{name:'Gửi lời mời thực tập',exact:true}).click();
  await page.getByRole('dialog',{name:'Gửi lời mời thực tập?',exact:true}).getByRole('button',{name:'Quay lại',exact:true}).click();
  expect(invited).toBe(false);
  await page.getByRole('button',{name:'Gửi lời mời thực tập',exact:true}).click();
  await page.getByRole('dialog',{name:'Gửi lời mời thực tập?',exact:true}).getByRole('button',{name:'Gửi lời mời',exact:true}).click();
  await expect(page.getByText('Đang chờ sinh viên',{exact:true})).toBeVisible();
  expect(matchingRequests).toEqual([]);
});
test('empty school proposal progress keeps publication and reception without a second candidate search', async ({page})=>{
  await setup(page);await page.goto(url);
  await expect(page.getByText('Chưa có ứng viên được đề xuất.',{exact:true})).toBeVisible();
  await expect(page.locator('.proposal-nomination')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Tìm sinh viên phù hợp',exact:true})).toHaveCount(0);
  await expect(page.getByText('Chưa truy cập được chức năng tiếp nhận thực tập.',{exact:false})).toBeVisible();
});
test('school revokes a share using its current version without revoking student consent', async ({ page }) => {
  await setup(page);let revoked = false;
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', r => r.fulfill({ json: pageOf([{ ...reserved, state: 'SHARED', invitationId: 'invite-a', shareId: 'share-a', shareIsActive: !revoked,
    activeConsentId: 'consent-a', activeConsentVersion: 1, activeConsentExpiresAt: reserved.reservationUntil, shareableFields: ['skills'], shareNeedsUpdate: revoked, shareVersion: revoked ? 7 : 6 }]) }));
  await page.route('**/api/v1/school/profile-shares/share-a/revoke', r => {
    expect(r.request().postDataJSON()).toEqual({ expectedVersion: 6, reasonCode: 'SCHOOL_REVIEW_REQUIRED' });revoked = true;
    return r.fulfill({ json: { shareId: 'share-a', revokedAt: '2026-11-10T10:00:00Z' } });
  });
  let consentRequests = 0;await page.route('**/api/v1/students/me/consents/**', r => { consentRequests++;return r.fulfill({status: 500}); });
  await page.goto(url);await page.getByRole('button', {name: 'Thu hồi chia sẻ hồ sơ', exact: true}).click();await page.getByLabel('Lý do thu hồi').selectOption('SCHOOL_REVIEW_REQUIRED');
  await page.getByRole('button', {name: 'Xác nhận thu hồi chia sẻ', exact: true}).click();await expect(page.getByText('Chia sẻ cũ không còn hiệu lực')).toBeVisible();
  await expect(page.getByRole('button', {name: 'Cập nhật chia sẻ', exact: true})).toBeVisible();expect(consentRequests).toBe(0);
});

test('Placement UI separates create, approve, activate, handoff and cancel; enterprise remains read-only', async ({ page }) => {
  await setup(page);
  const accepted = { ...reserved, state: 'ENTERPRISE_ACCEPTED', version: 5, shareId: 'share-a', shareIsActive: true, eligibilityVersion: 7 };
  await page.route('**/api/v1/school/cooperations/coop-1/proposals?*', r => r.fulfill({ json: pageOf([accepted]) }));
  type Placement = { placementId: string; schoolOrgId: string; enterpriseOrgId: string; cooperationId: string; proposalItemId: string; state: string; version: number; effectiveAt: string; startDate: string; endDate: string };
  let placements: Placement[] = [], handedOff = false;const commands: string[] = [];
  await page.route('**/api/v1/school/placements**', r => {
    if (r.request().method() === 'POST') {
      const body = r.request().postDataJSON();expect(body).toMatchObject({proposalItemId: 'proposal-a', expectedProposalVersion: 5, expectedEligibilityVersion: 7, startDate: '2026-11-24', endDate: '2027-02-24'});commands.push('create');
      placements = [{placementId: 'placement-a', schoolOrgId: 'school-1', enterpriseOrgId: 'enterprise-1', cooperationId: 'coop-1', proposalItemId: 'proposal-a', state: 'PENDING_APPROVAL', version: 1, effectiveAt: '2026-11-11T10:00:00Z', startDate: body.startDate, endDate: body.endDate}];
      return r.fulfill({status: 201, json: placements[0]});
    }
    if (r.request().url().includes('/internship-link')) return r.fulfill({json: {state: handedOff ? 'AVAILABLE' : 'WAITING_HANDOFF', route: handedOff ? '/workspace/cases/00000000-0000-4000-8000-000000000099' : null}});
    if (r.request().url().includes('/summary')) return r.fulfill({json: {demandId: 'demand-1', cooperationId: 'coop-1', target: 3, placed: 0, pending: 1, remaining: 3}});
    return r.fulfill({json: pageOf(placements)});
  });
  await page.route('**/api/v1/placements/placement-a/*', r => {
    const action = r.request().url().split('/').pop()!;const body = r.request().postDataJSON();expect(body.expectedVersion).toBe(placements[0].version);expect(body.decisionRef).toBeTruthy();commands.push(action);
    placements = [{...placements[0], state: action === 'approve' ? 'APPROVED' : action === 'activate' ? 'ACTIVE' : 'CANCELLED', version: placements[0].version + 1}];
    return r.fulfill({json: placements[0]});
  });
  await page.goto(url);await page.getByLabel('Ứng viên đã được doanh nghiệp đồng ý').selectOption('proposal-a');
  const start=page.getByLabel('Ngày bắt đầu', {exact: true}), end=page.getByLabel('Ngày kết thúc', {exact: true});
  await expect(start).toHaveValue('2026-11-24');await expect(end).toHaveValue('2027-02-24');
  await expect(start).toHaveJSProperty('readOnly',true);await expect(end).toHaveJSProperty('readOnly',true);
  await expect(page.getByText('Ngày bắt đầu và kết thúc được lấy theo nhu cầu doanh nghiệp đã được duyệt.',{exact:true})).toBeVisible();
  await start.evaluate(node => { (node as HTMLInputElement).value='2026-12-01'; });
  await end.evaluate(node => { (node as HTMLInputElement).value='2027-01-01'; });
  await page.getByLabel('Thời điểm có hiệu lực').fill('2026-11-11T10:00');
  await page.getByRole('button', {name: 'Tạo hồ sơ chờ phê duyệt', exact: true}).click();
  await page.getByRole('button', { name: 'Xem hồ sơ tiếp nhận 1', exact: true }).click();
  await expect(page.getByText('Tiếp nhận 1 · Chờ trường phê duyệt')).toBeVisible();expect(commands).toEqual(['create']);
  await page.getByRole('button', {name: 'Phê duyệt tiếp nhận', exact: true}).click();await page.getByLabel('Căn cứ thao tác tiếp nhận').fill('QD-APPROVE');await page.getByRole('button', {name: 'Xác nhận phê duyệt', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Kích hoạt thực tập', exact: true})).toBeDisabled();expect(commands).toEqual(['create', 'approve']);
  await page.clock.fastForward(24 * 3600 * 1000 + 1000);await page.getByRole('button', {name: 'Kích hoạt thực tập', exact: true}).click();await page.getByLabel('Căn cứ thao tác tiếp nhận').fill('QD-START');
  await page.getByRole('button', {name: 'Xác nhận kích hoạt', exact: true}).click();await expect(page.getByText('Tiếp nhận 1 · Đang thực tập')).toBeVisible();
  await page.getByRole('button', {name: 'Kiểm tra bàn giao sang không gian thực tập'}).click();await expect(page.getByText('Đang chờ bàn giao sang không gian thực tập.')).toBeVisible();
  handedOff = true;await page.getByRole('button', {name: 'Kiểm tra bàn giao sang không gian thực tập'}).click();await expect(page.getByRole('link', {name: 'Mở hồ sơ thực tập'})).toHaveAttribute('href', '/workspace/cases/00000000-0000-4000-8000-000000000099');
  await page.getByRole('button', {name: 'Hủy tiếp nhận', exact: true}).click();await page.getByLabel('Căn cứ thao tác tiếp nhận').fill('QD-CANCEL');await page.getByRole('combobox', {name: 'Lý do hủy', exact: true}).selectOption('SCHOOL_CANCELLED');
  await page.getByRole('button', {name: 'Xác nhận hủy tiếp nhận', exact: true}).click();await expect(page.getByText('Tiếp nhận 1 · Đã hủy')).toBeVisible();expect(commands).toEqual(['create', 'approve', 'activate', 'cancel']);
  await page.route('**/api/v1/enterprise/placements**', r => r.fulfill({json: r.request().url().includes('/summary') ? {demandId: 'demand-1', cooperationId: 'coop-1', target: 3, placed: 0, pending: 0, remaining: 3} : pageOf(placements)}));
  await page.goto('/tests/fixtures/proposals.html?enterprise-placement');
  await expect(page.getByRole('row').filter({ hasText: 'Hồ sơ tiếp nhận #1' })).toContainText('Đã hủy');
  await expect(page.getByRole('button', {name: 'Tạo hồ sơ chờ phê duyệt', exact: true})).toHaveCount(0);await expect(page.getByRole('button', {name: 'Hủy tiếp nhận', exact: true})).toHaveCount(0);
});

test('focus refresh preserves share edits; stale version blocks submission and revoked access removes details',async({page})=>{
 await setup(page);let version=1,denied=false,reads=0;
 await page.route('**/api/v1/school/cooperations/coop-1/proposals?*',r=>{reads++;return denied?r.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}}):r.fulfill({json:pageOf([{...reserved,state:'ACCEPTED',invitationId:'invite-a',version,activeConsentId:'consent-a',activeConsentVersion:1,activeConsentExpiresAt:reserved.reservationUntil,shareableFields:['phone','email']}])});});
 await page.goto(url);await page.getByRole('button',{name:'Cấp chia sẻ',exact:true}).click();
 const phone=page.getByRole('checkbox',{name:'Điện thoại',exact:true});await phone.uncheck();
 const form=page.locator('form[data-draft-id="grant-share"]');await form.evaluate(node=>node.setAttribute('data-persisted','yes'));
 const before=reads;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>reads).toBeGreaterThan(before);
 await expect(page.getByText('Đang tải tiến trình…',{exact:true})).toHaveCount(0);await expect(form).toHaveAttribute('data-persisted','yes');await expect(phone).not.toBeChecked();
 version=2;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.getByText('Hồ sơ vừa thay đổi.',{exact:false})).toBeVisible();await expect(phone).not.toBeChecked();
 await expect(page.getByRole('button',{name:'Xác nhận cấp chia sẻ',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Hủy chỉnh sửa để tải dữ liệu mới'}).click();await page.getByRole('button',{name:'Cấp chia sẻ',exact:true}).click();await expect(phone).toBeChecked();
 denied=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(form).toHaveCount(0);await expect(page.getByRole('table',{name:'Tiến trình của từng ứng viên'})).toHaveCount(0);
});
