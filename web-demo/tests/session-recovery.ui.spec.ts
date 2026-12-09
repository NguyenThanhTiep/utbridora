import {test,expect,type Page} from '@playwright/test';
const entry='/tests/fixtures/session-recovery.html';
async function services(page:Page) {
 const writes:{path:string;body:unknown;key?:string}[]=[];
 await page.route('**/api/v1/**',route=>{
  const request=route.request(),path=new URL(request.url()).pathname.replace('/api/v1','');
  if(request.method()==='POST')writes.push({path,body:request.postDataJSON(),key:request.headers()['idempotency-key']});
  if(path==='/auth/activity')return route.fulfill({json:{idleTimeoutSeconds:60,lastActivityAt:new Date().toISOString()}});
  if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture-csrf'}});
  if(path==='/auth/login')return route.fulfill({json:{userId:'viewer-a',email:'viewer@example.test',displayName:'Người thử',memberships:[]}});
  if(path==='/probe')return route.fulfill({status:401,json:{error:'SESSION_EXPIRED'}});
  return route.fulfill({json:{}});
 });
 return writes;
}
test('typing continues beyond idle timeout; inactivity opens recovery and preserves the mounted controlled form',async({page})=>{
 const calls=await services(page);await page.clock.install();await page.goto(entry);
 const title=page.getByLabel('Tiêu đề',{exact:true});
 for(let i=0;i<4;i++){await title.fill('Bản nháp '+i);await page.clock.runFor(30000);}
 await expect(page.getByRole('dialog')).toHaveCount(0);
 expect(calls.filter(c=>c.path==='/auth/activity').length).toBeGreaterThan(2);
 await page.clock.runFor(65000);
 await expect(page.getByRole('dialog',{name:'Đăng nhập lại để tiếp tục'})).toBeVisible();
 await expect(title).toHaveValue('Bản nháp 3');
 expect(calls.filter(c=>c.path==='/auth/logout')).toHaveLength(1);
 await page.clock.runFor(15000);
 expect(calls.filter(c=>c.path==='/auth/logout')).toHaveLength(1);
});
test('401 preserves URL and draft; reauthentication never replays a mutation automatically',async({page})=>{
 const calls=await services(page);await page.goto(entry);
 await page.getByLabel('Tiêu đề',{exact:true}).fill('Giữ nguyên tiêu đề');
 await page.getByLabel('Ghi chú',{exact:true}).fill('Giữ cả ghi chú');
 await page.getByRole('button',{name:'Lưu thử'}).click();
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page).toHaveURL(entry);
 await page.getByLabel('Mật khẩu để tiếp tục',{exact:true}).fill('Synthetic-Password-123');
 await page.getByRole('button',{name:'Đăng nhập và tiếp tục'}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(page.getByLabel('Tiêu đề',{exact:true})).toHaveValue('Giữ nguyên tiêu đề');
 await expect(page.getByLabel('Ghi chú',{exact:true})).toHaveValue('Giữ cả ghi chú');
 expect(calls.filter(c=>c.path==='/probe')).toEqual([{path:'/probe',body:{title:'Giữ nguyên tiêu đề',note:'Giữ cả ghi chú',expectedVersion:7},key:'original-key'}]);
});
test('reload offers explicit draft restore; passwords and CAS metadata are excluded and other scopes cannot see it',async({page})=>{
 await services(page);await page.goto(entry);
 await page.getByLabel('Tiêu đề',{exact:true}).fill('Khôi phục sau reload');
 await page.getByLabel('Ghi chú',{exact:true}).fill('Bản ghi chú cũ');
 await page.getByLabel('Mật khẩu',{exact:true}).fill('Never-Persist-123');
 const storage=await page.evaluate(()=>JSON.stringify(sessionStorage));
 expect(storage).not.toContain('Never-Persist-123');expect(storage).not.toContain('expectedVersion');
 await page.reload();await page.getByRole('button',{name:'Khôi phục nội dung'}).click();
 await expect(page.getByLabel('Tiêu đề',{exact:true})).toHaveValue('Khôi phục sau reload');
 await expect(page.getByLabel('Ghi chú',{exact:true})).toHaveValue('Bản ghi chú cũ');
 await page.goto(entry+'?scope=group-b');
 await expect(page.getByRole('button',{name:'Khôi phục nội dung'})).toHaveCount(0);
 await expect(page.getByLabel('Tiêu đề',{exact:true})).toHaveValue('');
 await page.goto(entry+'?viewer=viewer-b');
 await expect(page.getByRole('button',{name:'Khôi phục nội dung'})).toHaveCount(0);
});
