import {expect,test} from '@playwright/test';
import {expectNoStoredCredentials} from './helpers/browser-storage';

test.skip(!process.env.ORG_E2E,'Requires isolated MySQL/SMTP/scanner backend harness');
for(const mobile of [false,true])test(`applicant saves organization draft and sees scan/submit workflow ${mobile?'mobile':'desktop'}`,async({page})=>{
  await page.setViewportSize(mobile?{width:390,height:844}:{width:1366,height:768});
  await page.goto('/dang-ky-to-chuc');await expect(page.getByRole('heading',{level:1,name:'Đăng ký tổ chức',exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Đăng nhập',exact:true}).click();
  await page.getByLabel('Email',{exact:true}).fill(process.env.ORG_EMAIL!);await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.ORG_PASSWORD!);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await expect(page).toHaveURL(/\/partners\/discovery$/);
  await page.getByRole('link',{name:'Bắt đầu hoặc theo dõi xác minh',exact:true}).click();await expect(page).toHaveURL(/\/onboarding$/);await page.getByRole('button',{name:'Tạo hồ sơ tổ chức'}).click();await expect(page).toHaveURL(/\/onboarding\/applications\/new$/);
  await page.getByLabel('Tên đăng ký',{exact:true}).fill('Synthetic Browser Organization '+(mobile?'Mobile':'Desktop'));
  await page.getByLabel('Mã số thuế / mã đăng ký',{exact:true}).fill(mobile?'0312282562':'0312282561');await page.getByLabel('Địa chỉ',{exact:true}).fill('123 Synthetic Street');
  await page.getByLabel('Điện thoại',{exact:true}).fill('0901234567');await page.getByLabel('Căn cứ quyền đại diện',{exact:true}).fill('Synthetic signed representation document');
  await page.getByRole('button',{name:'Lưu hồ sơ để tải minh chứng'}).click();await expect(page).toHaveURL(/\/onboarding\/applications\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading',{name:'Minh chứng quyền đại diện',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Gửi hồ sơ xét duyệt',exact:true})).toBeDisabled();
  await page.getByLabel('Chọn tệp',{exact:true}).setInputFiles({name:'registration.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nSynthetic browser fixture\n%%EOF')});
  await expect(page.getByText(/registration.pdf/)).toBeVisible();
  await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
  await expect(page.getByRole('button',{name:'Gửi hồ sơ xét duyệt',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Đối chiếu MST theo bản đã lưu',exact:true}).click();
  await expect(page.getByText('Chính sách vận hành cần nguồn thật hoặc quản trị viên đối chiếu độc lập; dữ liệu minh họa chưa đáp ứng.',{exact:true})).toBeVisible();
  await page.getByLabel('Loại minh chứng',{exact:true}).selectOption('REPRESENTATIVE_AUTHORITY');
  await page.getByLabel('Chọn tệp',{exact:true}).setInputFiles({name:'authority.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nSynthetic browser authority fixture\n%%EOF')});
  await expect(page.getByText(/authority.pdf/)).toBeVisible();
  await page.getByLabel('Tôi xác nhận quyền đại diện và chịu trách nhiệm về hồ sơ.',{exact:true}).check();
  await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
  await expect(page.getByRole('button',{name:'Gửi hồ sơ xét duyệt',exact:true})).toBeEnabled({timeout:30000});
  await page.getByRole('button',{name:'Gửi hồ sơ xét duyệt',exact:true}).click();
  await expect(page.getByText(/Chờ quản trị viên duyệt · Phiên bản/)).toBeVisible();
  await page.reload();await expect(page.getByRole('heading',{name:'Minh chứng quyền đại diện',exact:true})).toBeVisible();
  await expect(page.getByText(/Đã kiểm tra · Lần thử 1\/4 · Bản nộp 1 · Phiên bản 4/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await page.screenshot({path:`../target/org-onboarding-${mobile?'mobile':'desktop'}.png`,fullPage:true});
  await page.getByRole('link',{name:'Lịch sử bản nộp',exact:true}).click();await expect(page.getByRole('heading',{name:'Các bản đã nộp',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Bản nộp 1/})).toBeVisible();
});

test('public registration opens a single-use email link and signs in with no organization role',async({page,request})=>{
  await page.goto('/dang-ky-to-chuc');await page.getByLabel('Email',{exact:true}).fill(process.env.ORG_NEW_EMAIL!);await page.getByRole('button',{name:'Gửi hướng dẫn qua email'}).click();
  await expect(page.getByRole('status')).toContainText('hướng dẫn');let token='';
  await expect.poll(async()=>{
    const list=await(await request.get(process.env.ORG_MAILPIT+'/api/v1/messages')).json() as {messages:{ID:string}[]};
    for(const item of list.messages) {const message=await(await request.get(process.env.ORG_MAILPIT+'/api/v1/message/'+item.ID)).json() as {To:unknown;Text:string};if(JSON.stringify(message.To).includes(process.env.ORG_NEW_EMAIL!)&&message.Text.includes('/xac-thuc-email-to-chuc#token=')){token=/#token=([A-Za-z0-9_-]{43})/.exec(message.Text)?.[1]||'';return !!token;}}
    return false;
  },{timeout:30000}).toBeTruthy();
  await page.goto('/xac-thuc-email-to-chuc#token='+token);await page.getByLabel('Họ tên',{exact:true}).fill('Synthetic Browser Applicant');await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.ORG_PASSWORD!);
  await page.getByLabel('Xác nhận mật khẩu',{exact:true}).fill(process.env.ORG_PASSWORD!);
  expect(page.url()).not.toContain(token);await page.getByRole('button',{name:'Xác thực email',exact:true}).click();await expect(page.getByRole('status')).toContainText('đã được xác thực');
  await page.getByRole('link',{name:'Đăng nhập',exact:true}).click();await page.getByLabel('Email',{exact:true}).fill(process.env.ORG_NEW_EMAIL!);await page.getByLabel('Mật khẩu',{exact:true}).fill(process.env.ORG_PASSWORD!);await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await expect(page).toHaveURL(/\/partners\/discovery$/);
  const directory=await page.request.get('/api/v1/partner-discovery');expect(directory.status()).toBe(200);const applications=await(await page.request.get('/api/v1/organization-applications')).json() as {content:unknown[]};expect(applications.content).toEqual([]);const me=await(await page.request.get('/api/v1/auth/me')).json() as {memberships:unknown[]};expect(me.memberships).toEqual([]);
  await expectNoStoredCredentials(page,[process.env.ORG_PASSWORD!,token]);
});
