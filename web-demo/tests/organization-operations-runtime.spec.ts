import {test,expect,type Page} from '@playwright/test';
test.skip(process.env.ORG_OPERATIONS_E2E!=='true','Real isolated backend harness required');
async function signIn(page:Page,email:string){await page.goto('/dang-nhap');await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.ORG_PASSWORD!);const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/auth/login')&&r.request().method()==='POST');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();expect((await response).status()).toBe(200);await expect(page).not.toHaveURL(/\/dang-nhap$/);expect((await page.request.get('/api/v1/auth/me')).status()).toBe(200);}
async function capture(page:Page,path:string){while(await page.getByRole('button',{name:'Đóng thông báo thao tác',exact:true}).count())await page.getByRole('button',{name:'Đóng thông báo thao tác',exact:true}).first().click();await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});});await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(0);await page.screenshot({path,fullPage:true});}
for(const mobile of [false,true])test(`review and initialize a new school on ${mobile?'mobile':'desktop'}`,async({page,browser})=>{
  test.setTimeout(90000);await page.setViewportSize(mobile?{width:390,height:844}:{width:1366,height:768});
  const id=process.env[mobile?'ORG_MOBILE_APPLICATION':'ORG_DESKTOP_APPLICATION']!,owner=process.env[mobile?'ORG_MOBILE_OWNER':'ORG_DESKTOP_OWNER']!;
  await signIn(page,process.env.ORG_ADMIN_EMAIL!);await page.goto('/admin/organization-applications/'+id);await expect(page.getByRole('heading',{name:'Checklist xét duyệt độc lập',exact:true})).toBeVisible();
  const names=['Định danh và pháp danh khớp','Có căn cứ đại diện','Đã xác nhận liên hệ','Minh chứng hợp lệ và đã quét sạch','Đã kiểm tra trùng tổ chức'];
  for(const name of names)await page.getByLabel(name,{exact:true}).selectOption('PASS');
  for(const field of await page.getByLabel('Nguồn kiểm tra',{exact:true}).all())await field.fill('Đã đối chiếu minh chứng tổng hợp trong môi trường thử nghiệm');
  await page.getByLabel('Ghi chú nội bộ',{exact:true}).fill('Ghi chú chỉ dành cho reviewer thử nghiệm');
  for(const name of names)await expect(page.getByLabel(name,{exact:true})).toHaveValue('PASS');
  await page.getByRole('button',{name:'Lưu checklist xét duyệt',exact:true}).click();await expect(page.getByRole('status')).toContainText('Đã lưu checklist');
  const saved=await page.request.get('/api/v1/admin/organization-applications/'+id);expect(saved.status()).toBe(200);const reviewed=await saved.json() as {checks:{result:string}[]};expect(reviewed.checks).toHaveLength(5);expect(reviewed.checks.every(c=>c.result==='PASS')).toBeTruthy();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();await capture(page,`../target/org-operations-review-${mobile?'mobile':'desktop'}.png`);
  await page.getByLabel('Số / tham chiếu quyết định',{exact:true}).fill('DEMO-BROWSER-'+(mobile?'MOBILE':'DESKTOP'));
  await page.getByLabel('Nhập danh sách sinh viên',{exact:true}).check();await page.getByRole('button',{name:'Phê duyệt và cấp quyền',exact:true}).click();await expect(page.getByRole('status')).toContainText('Đã duyệt và cấp quyền');
  const response=await page.request.get('/api/v1/admin/organization-applications/'+id);const approved=await response.json() as {application:{state:string;targetOrganizationId:string}};expect(approved.application.state).toBe('APPROVED');
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768}}),school=await context.newPage();
  await signIn(school,owner);await school.goto('/school/setup');
  await expect(school.getByLabel('Tổ chức vận hành',{exact:true})).toHaveCount(0);
  await expect(school.getByRole('heading',{name:'Thiết lập kỳ thực tập',exact:true})).toBeVisible();
  await school.getByLabel('Loại kỳ',{exact:true}).selectOption('CUSTOM');
  await school.getByLabel('Mã kỳ',{exact:true}).fill('2027-'+(mobile?'MOBILE':'DESKTOP'));await school.getByLabel('Từ ngày',{exact:true}).fill('2026-12-01');await school.getByLabel('Đến ngày',{exact:true}).fill('2027-04-30');await school.getByRole('button',{name:'Tạo kỳ nháp',exact:true}).click();
  await expect(school.getByRole('button',{name:'Thêm mục',exact:true})).toBeVisible();await school.getByRole('button',{name:'Thêm mục',exact:true}).click();await school.getByLabel('Mã danh mục 1',{exact:true}).fill('CNTT');await school.getByLabel('Tên danh mục 1',{exact:true}).fill('Công nghệ thông tin');await school.getByRole('button',{name:'Lưu danh mục',exact:true}).click();await expect(school.getByText('Đã lưu phiên bản danh mục.',{exact:true})).toBeVisible();
  await school.getByRole('button',{name:'Kích hoạt kỳ',exact:true}).click();await expect(school.getByRole('button',{name:'Đóng kỳ',exact:true})).toBeVisible();
  expect(await school.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();await capture(school,`../target/org-operations-setup-${mobile?'mobile':'desktop'}.png`);const termHref=school.url();expect(termHref).toMatch(/\/school\/setup\/terms\/[0-9a-f-]{36}$/);await school.reload();await expect(school).toHaveURL(termHref);await expect(school.getByRole('button',{name:'Đóng kỳ',exact:true})).toBeVisible();
  if(!mobile){await school.getByLabel('Email người được mời',{exact:true}).fill(process.env.ORG_MEMBER_EMAIL!);await school.getByRole('button',{name:'Gửi lời mời thành viên',exact:true}).click();await expect(school.getByRole('status')).toContainText('Đã ghi nhận');const memberContext=await browser.newContext(),member=await memberContext.newPage();await signIn(member,process.env.ORG_MEMBER_EMAIL!);await member.goto('/onboarding/member-invitations');await member.getByRole('button',{name:'Nhận lời và tham gia tổ chức',exact:true}).click();await expect(member.getByRole('status')).toContainText('đăng nhập lại');await memberContext.close();}
  await context.close();
});
