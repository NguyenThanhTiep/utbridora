import { expectSignedIn, openWorkspacePage } from './helpers/workspace';
import { expect, test, type Page } from '@playwright/test';

// Real MySQL, quarantine scanner, owner APIs and Chromium. No route interception.
test.skip(!process.env.T3OPS_E2E, 'Requires the isolated T3 operations backend harness');
// This owner-API workflow verifies state transitions; motion is covered by UI specs.
// Honor the supported reduced-motion preference so sticky-header collapse cannot
// race the pointer while the issue list refreshes after a command.
test.use({ actionTimeout: 20000, reducedMotion: 'reduce' });
const env = (name: string) => process.env['T3OPS_' + name]!;
async function login(page: Page, email: string) {
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))console.log('T3 runtime HTTP',r.status(),new URL(r.url()).pathname);});
  await page.goto('/dang-nhap');await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(env('PASSWORD'));
  const authenticated=page.waitForResponse(r=>r.url().endsWith('/auth/login')&&r.request().method()==='POST');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const response=await authenticated;expect(response.status()).toBe(200);
  const user=await response.json();expect(user.email).toBe(email);
  await expectSignedIn(page);
  console.log('T3 runtime: authenticated role navigation available',email,user.memberships);
}
async function openCase(page: Page) {
  const list=page.getByRole('region',{name:'Danh sách hồ sơ thực tập',exact:true});
  await list.getByLabel('Tìm sinh viên, MSSV hoặc doanh nghiệp').fill(env('CASE'));
  await list.getByRole('button', { name: 'Mở hồ sơ', exact: true }).click();
  await page.getByRole('button',{name:'Quan tâm tuyển dụng',exact:true}).click();
  await expect(page.getByRole('heading', { name: 'Quan tâm tuyển dụng', exact: true })).toBeVisible();
}
test('HR selects 40 students into four groups; school coordinates, evaluates quality and closes the case', async ({ page, browser }) => {
  test.setTimeout(180000);await login(page, env('HR_EMAIL'));
  await openWorkspacePage(page, "Không gian thực tập");
  await openWorkspacePage(page, "Đợt thực tập");
  await page.getByLabel('Phân công đang làm việc', { exact: true }).selectOption(env('ASSIGNMENT'));
  await page.getByRole('button', { name: '+ Tạo đợt thực tập', exact: true }).click();
  await page.getByLabel('Mã đợt', { exact: true }).fill('SYNTHETIC-T3-UI');
  await page.getByLabel('Tên đợt', { exact: true }).fill('Synthetic T3 runtime UI');
  const candidatesForPage = (index: number) => page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === 'GET' && url.pathname.endsWith('/placements/candidates')
      && url.searchParams.get('page') === String(index);
  }, { timeout: 30000 });
  const [firstCandidates] = await Promise.all([
    candidatesForPage(0),
    (async () => {
      await page.getByRole('button', { name: 'Tạo đợt', exact: true }).click();
      await page.getByRole('button', { name: 'Chọn sinh viên đã được duyệt', exact: true }).click();
    })(),
  ]);
  await expect(page.getByRole('heading', { name: 'Tiếp nhận sinh viên vào đợt', exact: true })).toBeVisible();
  console.log('T3 runtime: cohort created');
  const intake=page.getByRole('region',{name:'Tiếp nhận sinh viên vào đợt',exact:true});
  await expect(intake.locator('input[type=file],textarea')).toHaveCount(0);
  const selectGroupStudents=async(response:Awaited<ReturnType<Page['waitForResponse']>>)=>{
    expect(response.ok()).toBe(true);
    const data=await response.json() as {content:{placementId:string}[]};
    await expect(intake.locator('tbody tr')).toHaveCount(data.content.length);
    await intake.getByLabel('Chọn tất cả sinh viên trong trang', { exact: true }).check();
    const direct=data.content.findIndex(row=>row.placementId===env('DIRECT_PLACEMENT'));
    if(direct>=0)await intake.locator('tbody tr').nth(direct).getByRole('checkbox').uncheck();
  };
  await selectGroupStudents(firstCandidates);
  await page.setViewportSize({ width: 390, height: 844 });
  const nextPage = intake.getByRole('button', { name: 'Trang sau', exact: true });
  // Center the pager before clicking so sticky scope changes from the resize and scroll can settle.
  await nextPage.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(nextPage).toBeInViewport({ ratio: 1 });
  const [nextCandidates] = await Promise.all([
    candidatesForPage(1),
    nextPage.click(),
  ]);
  await selectGroupStudents(nextCandidates);
  await expect(intake.getByText('Đã chọn 40 sinh viên',{exact:true})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
  await page.setViewportSize({ width: 1280, height: 900 });
  const groupIntake=page.waitForRequest(request=>request.method()==='POST'&&request.url().endsWith('/members:batch'));
  await intake.getByRole('button', { name: 'Tiếp nhận 40 sinh viên', exact: true }).click();
  expect((await groupIntake).postDataJSON().placementIds.sort()).toEqual(env('PLACEMENTS').split(',').sort());
  await expect(page.getByText('Đã thêm 40; đã có 0; không hợp lệ 0.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tải phiên bản đợt mới', exact: true }).click();
  await openWorkspacePage(page, 'Nhóm thực tập');
  await page.getByLabel('Số sinh viên mỗi nhóm', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Xem trước nhóm', exact: true }).click();
  await expect(page.locator('.t3-group-name-option').filter({ has: page.getByText('Nhóm 4', { exact: true }) }).getByText('10 sinh viên', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận chia nhóm', exact: true }).click();
  await expect(page.getByText('4 nhóm', { exact: true })).toBeVisible();
  for(let number=1;number<=4;number++)await expect(page.getByRole('button',{name:'Xem nhóm '+number,exact:true})).toContainText('10 sinh viên');
  console.log('T3 runtime: student selection intake and grouping committed');
  // The 41st fixture has a separate purpose: intake through the existing Placement selector.
  await openWorkspacePage(page, 'Đợt thực tập');
  await page.getByRole('button',{name:'Chọn hồ sơ tiếp nhận',exact:true}).click();
  const selector=page.locator('.placement-candidates');
  const direct=selector.locator('tbody tr').filter({hasText:env('DIRECT_PLACEMENT').slice(-8)});
  await expect(selector.locator('tbody tr').first()).toBeVisible();
  if(!await direct.count())await selector.getByRole('button',{name:'Sau',exact:true}).click();
  await direct.getByRole('checkbox').check();
  await selector.getByRole('button',{name:'Tiếp nhận 1 sinh viên đã chọn',exact:true}).click();
  const directIntake=page.waitForRequest(request=>request.method()==='POST'&&request.url().endsWith('/members:batch'));
  await selector.getByRole('button',{name:'Xác nhận tiếp nhận 1 sinh viên',exact:true}).click();
  expect((await directIntake).postDataJSON().placementIds).toEqual([env('DIRECT_PLACEMENT')]);
  await expect(selector.getByRole('status')).toContainText('Đã nhận vào đợt');
  await openWorkspacePage(page, 'Quản lý thực tập');
  await page.getByRole('combobox', { name: 'Phân công quản lý thực tập', exact: true }).selectOption(env('ASSIGNMENT'));await openCase(page);
  await page.getByLabel('Doanh nghiệp quan tâm tuyển dụng', { exact: true }).check();
  await page.getByLabel('Ghi chú quan tâm tuyển dụng', { exact: true }).fill('Synthetic retained hiring interest');
  await page.getByRole('button', { name: 'Lưu quan tâm tuyển dụng', exact: true }).click();
  await expect(page.getByText('Đã lưu ý định tuyển dụng.', { exact: true })).toBeVisible();
  console.log('T3 runtime: hiring interest saved');
  const schoolContext = await browser.newContext({ baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || '5178') });
  const school = await schoolContext.newPage();
  try {
    await login(school, env('STAFF_EMAIL'));await openWorkspacePage(school, 'Quản lý thực tập');
    await school.getByRole('combobox', { name: 'Kỳ quản lý thực tập', exact: true }).selectOption(env('TERM'));
    const kpi = school.locator('.operations-kpis > div').filter({ has: school.getByText('Hồ sơ thực tập', { exact: true }) });
    await expect(kpi.locator('dd')).toHaveText('41');
    await school.getByLabel('Mã doanh nghiệp được đánh giá', { exact: true }).fill(env('ENTERPRISE'));
    await school.getByRole('combobox', { name: 'Mẫu đánh giá', exact: true }).selectOption(env('TEMPLATE') + ':1');
    await school.getByRole('combobox', { name: 'Synthetic mentoring support', exact: true }).selectOption('5');
    await school.getByRole('button', { name: 'Lưu đánh giá doanh nghiệp', exact: true }).click();
    await expect(school.getByText('Đã lưu đánh giá doanh nghiệp.', { exact: true })).toBeVisible();
    await openCase(school);await expect(school.getByText('Synthetic retained hiring interest', { exact: true })).toBeVisible();
    await school.getByRole('button',{name:'Phối hợp',exact:true}).click();
    await school.getByLabel('Nội dung vấn đề', { exact: true }).fill('Synthetic coordination resolution');
    await school.getByLabel('Người phụ trách', { exact: true }).selectOption(env('HR_ID'));
    await school.getByRole('button', { name: 'Tạo yêu cầu phối hợp', exact: true }).click();
    await school.getByRole('button', { name: 'Bắt đầu xử lý', exact: true }).click();
    const resolve=school.getByRole('button', { name: 'Đánh dấu đã giải quyết', exact: true });
    await expect(resolve).toBeEnabled();
    await resolve.evaluate(element=>element.scrollIntoView({block:'center',behavior:'instant'}));
    await resolve.click();
    await expect(school.getByRole('heading', { name: 'COMMUNICATION · RESOLVED', exact: true })).toBeVisible();
    await school.getByRole('button',{name:'Tổng kết và kết thúc',exact:true}).click();
    await school.getByRole('combobox', { name: 'Hình thức kết thúc', exact: true }).selectOption('EARLY_TERMINATION');
    await school.getByLabel('Căn cứ quyết định đóng Case', { exact: true }).fill('SYNTHETIC_UI_CLOSURE');
    await school.getByLabel('Mã lý do đóng Case', { exact: true }).fill('EARLY_TERMINATION');
    await school.getByRole('button', { name: 'Xác nhận đóng Case', exact: true }).click();
    await expect(school.locator('.operations-case-header .t3-case-state')).toHaveText('Đã dừng');
    console.log('T3 runtime: school quality, coordination and closure committed');
    await page.bringToFront();await page.getByRole('button', { name: 'Tải lại hồ sơ vận hành', exact: true }).click();
    await expect(page.getByText('Case đã đóng; nội dung này chỉ được xem.', { exact: true })).toBeVisible();
    await expect(page.getByText('Synthetic retained hiring interest', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lưu quan tâm tuyển dụng', exact: true })).toHaveCount(0);
  } finally {await schoolContext.close();}
});
