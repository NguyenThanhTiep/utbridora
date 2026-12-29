import {test,expect,type BrowserContext,type Page} from '@playwright/test';
test.skip(process.env.FREELANCE_E2E!=='true','Requires disposable backend harness');
async function login(c:BrowserContext,email:string){const csrf=await(await c.request.get('/api/v1/auth/csrf')).json() as {headerName:string;token:string};const r=await c.request.post('/api/v1/auth/login',{headers:{[csrf.headerName]:csrf.token},data:{email,password:process.env.FREELANCE_PASSWORD}});expect(r.status(),await r.text()).toBe(200);}
async function confirmCommand(page: Page, endpoint: RegExp, status: number, label = 'Xác nhận') {
  const [response] = await Promise.all([
    page.waitForResponse(result => result.request().method() === 'POST'
      && endpoint.test(new URL(result.url()).pathname), { timeout: 15_000 }),
    page.getByRole('dialog').last().getByRole('button', { name: label, exact: true }).click(),
  ]);
  expect(response.status()).toBe(status);
}
async function closeProject(page: Page) {
  const detail=page.getByRole('dialog',{name:'Chi tiết dự án',exact:true});
  if(await detail.isVisible()) {
    await detail.getByRole('button',{name:'Đóng chi tiết dự án',exact:true}).click();
    await expect(detail).toBeHidden();
  }
}
test('three actual app sessions complete Day5 with explicit school review and student confirmation',async({browser,baseURL})=>{
 test.setTimeout(180000);const contexts=await Promise.all([browser.newContext({baseURL,viewport:{width:1440,height:1000}}),browser.newContext({baseURL,viewport:{width:1440,height:1000}}),browser.newContext({baseURL,viewport:{width:1440,height:1000}})]);const [m,r,s]=contexts;contexts.forEach(c=>c.setDefaultTimeout(15000));try{
  await login(m,'coordinator@example.test');await login(r,'school@example.test');await login(s,'student@example.test');const manager=await m.newPage(),reviewer=await r.newPage(),student=await s.newPage(),errors:string[]=[];for(const page of[manager,reviewer,student])page.on('pageerror',e=>errors.push(e.message));
  console.log('Day5: enterprise draft and submission');await manager.goto('/freelance');await manager.getByRole('button',{name:/Dự án phụ trách/}).click();await manager.getByRole('button',{name:'Tạo dự án',exact:true}).click();await manager.getByLabel('Tên dự án',{exact:true}).fill('Dự án đối soát từ ba phiên trình duyệt');await manager.getByLabel('Phạm vi công việc',{exact:true}).fill('Xây dựng công cụ đối soát và tài liệu.');await manager.getByLabel('Sản phẩm bàn giao',{exact:true}).fill('Mã nguồn, dữ liệu mẫu và báo cáo kiểm thử.');await manager.getByLabel('Tiêu chí nghiệm thu',{exact:true}).fill('Đối chiếu đúng các ca và cung cấp minh chứng.');await manager.getByLabel('Kỹ năng cần có',{exact:true}).fill('Java, SQL');await manager.getByLabel('Thù lao tham khảo (VND)',{exact:true}).fill('1000000');await manager.getByRole('button',{name:'Tạo bản nháp',exact:true}).click();await manager.getByRole('button',{name:/Dự án đối soát từ ba phiên trình duyệt/}).click();await manager.getByRole('button',{name:'Gửi trường duyệt',exact:true}).click();await manager.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(manager.getByRole('button',{name:'Gửi trường duyệt',exact:true})).toHaveCount(0);
   console.log('Day5: school review');await reviewer.goto('/freelance');await reviewer.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Chờ trường duyệt/}).click();await reviewer.getByRole('button',{name:/Dự án đối soát từ ba phiên trình duyệt/}).click();await reviewer.getByLabel('Nhận xét',{exact:true}).fill('Đã đối chiếu phạm vi, mốc thời gian và tiêu chí.');await reviewer.getByLabel('Căn cứ quyết định',{exact:true}).fill('Biên bản thử nghiệm local ngày 5');await reviewer.getByRole('button',{name:'Duyệt dự án',exact:true}).click();
   await confirmCommand(reviewer, /\/freelance\/projects\/[^/]+\/review$/, 200);
  await closeProject(manager);
  await manager.getByRole('button',{name:'Tải lại',exact:true}).click();
  await manager.getByRole('button',{name:/Dự án đối soát từ ba phiên trình duyệt/}).click();
  await manager.getByRole('button',{name:'Công bố tuyển',exact:true}).click();await manager.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(manager.getByRole('button',{name:'Đóng tuyển',exact:true})).toBeVisible();await manager.screenshot({path:(process.env.WORKSPACE_SCREENSHOT_ROOT||'../../../../outputs/workspace-day5-20261208/images/')+'API_THAT_DOANH_NGHIEP.png',fullPage:true});
  console.log('Day5: student application');await student.goto('/freelance');await student.getByRole('button',{name:/Dự án đối soát từ ba phiên trình duyệt/}).click();await student.getByRole('button',{name:'Ứng tuyển dự án',exact:true}).click();await student.getByLabel('Lời giới thiệu',{exact:true}).fill('Tôi sẽ xây dựng công cụ và cung cấp bằng chứng cho từng tiêu chí.');await student.getByLabel('Tôi đồng ý chia sẻ các mục đã chọn cho việc tuyển chọn dự án này.').check();await student.getByRole('button',{name:'Gửi đơn ứng tuyển',exact:true}).click();await expect(student.getByRole('button',{name:'Gửi đơn ứng tuyển',exact:true})).toHaveCount(0);
   console.log('Day5: enterprise offer');
   await manager.getByRole('button', { name: 'Xem đơn ứng tuyển', exact: true }).click();
   await manager.getByRole('button', { name: /Ứng viên ·/ }).click();
   await manager.getByRole('button', { name: 'Gửi lời mời nhận việc', exact: true }).click();
   await confirmCommand(manager, /\/freelance\/applications\/[^/]+\/offer$/, 201);
   await closeProject(student);
   await student.getByRole('button', { name: 'Tải lại', exact: true }).click();
   await student.getByRole('button', { name: /Đơn của tôi/ }).click();
   await student.getByRole('button', { name: /Đơn ứng tuyển ·/ }).click();
   const acceptOffer = student.getByRole('button', { name: 'Đồng ý tham gia', exact: true });
   await expect(acceptOffer).toBeVisible();
   await student.screenshot({path:(process.env.WORKSPACE_SCREENSHOT_ROOT||'../../../../outputs/workspace-day5-20261208/images/')+'API_THAT_SINH_VIEN_OFFER.png',fullPage:true});
   await acceptOffer.click();
   await confirmCommand(student, /\/freelance\/offers\/[^/]+\/decision$/, 201, 'Đồng ý tham gia');
   await expect(student.getByRole('button', { name: 'Đồng ý tham gia', exact: true })).toHaveCount(0);
   const applicationDetail=student.getByRole('dialog',{name:'Chi tiết đơn ứng tuyển',exact:true});
   if(await applicationDetail.isVisible())await applicationDetail.getByRole('button',{name:/^Đóng/}).click();
   await student.getByRole('button', { name: /Đã nhận việc/ }).click();
   await student.getByRole('button', { name: /Dự án đối soát từ ba phiên trình duyệt/ }).click();
   await student.getByRole('tab', { name: 'Điều khoản', exact: true }).click();
   await expect(student.getByText('Điều khoản đã xác nhận', { exact: true })).toBeVisible();
   await student.screenshot({path:(process.env.WORKSPACE_SCREENSHOT_ROOT||'../../../../outputs/workspace-day5-20261208/images/')+'API_THAT_AGREEMENT.png',fullPage:true});
   for(const page of[manager,reviewer,student])expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(errors).toEqual([]);
 }catch(e){for(const c of contexts)for(const page of c.pages())console.log('Day5 browser failure:',await page.locator('body').innerText().catch(()=>'(closed)'));throw e;}finally{await Promise.allSettled(contexts.map(c=>c.close()));}
});
