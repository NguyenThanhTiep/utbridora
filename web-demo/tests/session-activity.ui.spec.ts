import {test,expect} from '@playwright/test';

test('trusted activity keeps the session open and inactivity returns to the standard login',async({page})=>{
 const calls:string[]=[];
 await page.route('**/api/v1/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname.replace('/api/v1','');
  if(request.method()==='POST')calls.push(path);
  if(path==='/auth/activity')return route.fulfill({json:{idleTimeoutSeconds:60,lastActivityAt:new Date().toISOString()}});
  if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture-csrf'}});
  if(path==='/auth/me')return route.fulfill({json:{userId:'viewer-a',email:'viewer@example.test',displayName:'Người thử',memberships:[]}});
  if(path==='/auth/me/permissions')return route.fulfill({json:[]});
  if(path==='/auth/logout')return route.fulfill({status:204});
  return route.fulfill({json:{content:[]}});
 });
 await page.clock.install();
 await page.goto('/tai-khoan');
 await expect(page.locator('.workspace')).toBeVisible();
 for(let i=0;i<4;i++){
  await page.mouse.move(350+i*10,200);
  await page.clock.runFor(30000);
 }
 await expect(page).toHaveURL('/tai-khoan');
 expect(calls.filter(path=>path==='/auth/activity').length).toBeGreaterThan(2);
 await page.clock.runFor(65000);
 await expect(page).toHaveURL('/dang-nhap');
 await expect(page.getByRole('heading',{name:'Đăng nhập',exact:true})).toBeVisible();
 await expect(page.getByText(/Phiên đã hết hạn hoặc bị thu hồi/)).toBeVisible();
 await expect(page.locator('.workspace')).toHaveCount(0);
 await expect.poll(()=>calls.filter(path=>path==='/auth/logout').length).toBe(1);
 await page.clock.runFor(15000);
 expect(calls.filter(path=>path==='/auth/logout')).toHaveLength(1);
});
