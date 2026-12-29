import {test,expect,type Page} from '@playwright/test';
import {isSessionActivity} from '../helpers/session-activity';

const viewer='55555555-5555-4555-8555-555555555555';
const base=['audit:global:read','taxonomy:skills:read','account:admin:status','membership:admin:write','organization:admin:review','organization:sensitive:confirm','organization:concern:review'];
const paged={content:[],items:[],facets:[],page:0,number:0,size:100,totalElements:0,totalPages:0};
async function fixture(page:Page,{delivery=true,denied=false,proof=true,scoped=false}: {delivery?:boolean;denied?:boolean;proof?:boolean;scoped?:boolean}={}){
  const requests:string[]=[],writes:string[]=[],errors:string[]=[],external:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname!=='127.0.0.1'){external.push(url.origin);await route.abort();return;}
    if(!url.pathname.startsWith('/api/v1/')){await route.continue();return;}
    if(isSessionActivity(req)){await route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});return;}
    requests.push(url.pathname);
    if(req.method()!=='GET'){writes.push(req.method()+' '+url.pathname);await route.fulfill({status:403,json:{errorCode:'FIXTURE_MUTATION_BLOCKED'}});return;}
    const path=url.pathname.slice(7);let body:unknown=paged;
    const grants=[{role:'ADMIN',organizationId:null,permissions:[...base,...delivery&&!scoped?['DELIVERY_OPERATE']:[]]},...scoped?[{role:'ENTERPRISE',organizationId:'33333333-3333-4333-8333-333333333333',permissions:['DELIVERY_OPERATE']}]:[]];
    if(path==='/auth/me')body={userId:viewer,email:'admin@synthetic.test',displayName:'Quản trị minh họa',memberships:grants.map(({role,organizationId})=>({role,organizationId}))};
    else if(path==='/auth/me/permissions')body=grants;
    else if(path==='/partner-discovery/eligibility')body={eligible:proof,reason:proof?null:'EMAIL_PROOF_REQUIRED'};
    else if(path==='/freelance/status')body={enabled:true};
    else if(path==='/notifications/status')body={enabled:false};
    else if(path==='/taxonomy/editor-access')body={allowed:false};
    else if(path==='/freelance/mail-deliveries'){
      if(denied){await route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED'}});return;}
      body={content:[{id:'99999999-9999-4999-8999-999999999999',state:'FAILED',attemptCount:1,version:3,errorCode:'SYNTHETIC_FAILURE'},{id:'88888888-8888-4888-8888-888888888888',state:'FAILED',attemptCount:5,version:7,errorCode:'SYNTHETIC_LIMIT'}]};
    }else if(path==='/admin/matching-statistics')body={totalExecutions:2,distinctActors:1,firstExecutionAt:'2026-12-25T00:00:00Z',lastExecutionAt:'2026-12-25T01:00:00Z'};
    await route.fulfill({json:body});
  });
  return {requests,writes,errors,external};
}
async function menu(page:Page){await page.getByRole('button',{name:/Mở menu tài khoản/}).click();return page.locator('.role-menu-popover');}
const sidebar=(page:Page)=>page.getByTestId('workspace-navigation');

test('Admin sidebar is compact and account sections preserve scoped discovery hint',async({page})=>{
  const f=await fixture(page,{proof:false});await page.goto('/admin/audit');
  await expect(sidebar(page).getByRole('button',{name:'Nhật ký hệ thống',exact:true})).toBeVisible();
  for(const name of ['Cơ hội và ứng tuyển','Tuyển chọn','Freelance','Thống kê Matching','Danh mục kỹ năng','Đối tác và hợp tác','Khám phá đối tác'])await expect(sidebar(page).getByRole('button',{name,exact:true})).toHaveCount(0);
  const m=await menu(page);await m.locator('summary').filter({hasText:'Quản trị bổ sung'}).click();
  await expect(m.getByRole('button',{name:'Danh mục kỹ năng',exact:true})).toBeVisible();await expect(m.getByRole('button',{name:'Vận hành email',exact:true})).toBeVisible();
  await m.locator('summary').filter({hasText:'Lối tắt'}).click();await expect(m.getByRole('button',{name:/Khám phá đối tác/})).toContainText('Cần xác thực email');
  expect(f.writes).toEqual([]);expect(f.external).toEqual([]);expect(f.errors).toEqual([]);
});
test('Matching navigation supports deep link, Back and reload with audit selected',async({page})=>{
  const f=await fixture(page);await page.goto('/admin/audit');const tabs=page.getByRole('navigation',{name:'Nhật ký và thống kê'});
  await tabs.getByRole('button',{name:'Thống kê Matching'}).click();await expect(page).toHaveURL(/\/admin\/matching-statistics$/);
  await expect(sidebar(page).getByRole('button',{name:'Nhật ký hệ thống',exact:true})).toHaveAttribute('aria-current','page');
  await page.getByRole('button',{name:'Tải thống kê Matching',exact:true}).click();await expect(page.getByLabel('Kết quả thống kê Matching')).toContainText('2');
  await page.reload();await expect(tabs.getByRole('button',{name:'Thống kê Matching'})).toHaveAttribute('aria-current','page');
  await page.goBack();await expect(page).toHaveURL(/\/admin\/audit$/);expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});
test('email operations shortcut reaches existing queue without loading business workspaces or sending',async({page})=>{
  const f=await fixture(page);await page.goto('/admin/audit');const m=await menu(page);await m.locator('summary').filter({hasText:'Quản trị bổ sung'}).click();await m.getByRole('button',{name:'Vận hành email',exact:true}).click();
  await expect(page).toHaveURL(/\/admin\/mail-deliveries$/);await expect(page.getByRole('button',{name:'Thử gửi lại',exact:true})).toHaveCount(1);
  await expect(page.getByRole('table')).toContainText('99999999');await page.reload();await expect(page.getByRole('table')).toBeVisible();
  expect(f.requests.some(p=>/freelance\/(scopes|projects|review-queue|me\/)/.test(p))).toBe(false);expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});
for(const scoped of [false,true])test('missing global delivery permission hides entry and blocks direct route '+scoped,async({page})=>{
  const f=await fixture(page,{delivery:scoped,scoped});await page.goto('/admin/audit');const m=await menu(page);await m.locator('summary').filter({hasText:'Quản trị bổ sung'}).click();await expect(m.getByRole('button',{name:'Vận hành email',exact:true})).toHaveCount(0);
  await page.goto('/admin/mail-deliveries');await expect(page.getByRole('table')).toHaveCount(0);expect(f.requests).not.toContain('/api/v1/freelance/mail-deliveries');expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});
test('server revocation hides queue contents and retry actions',async({page})=>{
  const f=await fixture(page,{denied:true});await page.goto('/admin/mail-deliveries');await expect(page.getByText('Quyền truy cập dữ liệu đã thay đổi. Hãy tải lại dữ liệu hiện tại.',{exact:true})).toBeVisible();await expect(page.getByRole('table')).toHaveCount(0);await expect(page.getByRole('button',{name:'Thử gửi lại',exact:true})).toHaveCount(0);expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});
test('taxonomy moves through supplementary menu while existing editor restrictions remain',async({page})=>{
  const f=await fixture(page);await page.goto('/admin/audit');const m=await menu(page);await m.locator('summary').filter({hasText:'Quản trị bổ sung'}).click();await m.getByRole('button',{name:'Danh mục kỹ năng',exact:true}).click();
  await expect(page).toHaveURL(/\/danh-muc\/ky-nang$/);await expect(page.getByRole('button',{name:'Thêm kỹ năng',exact:true})).toHaveCount(0);expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});
for(const width of [1440,768,390,320])test('account menu keyboard and viewport '+width,async({page},testInfo)=>{
  const f=await fixture(page);await page.setViewportSize({width,height:900});await page.goto('/admin/audit');const m=await menu(page);
  await m.locator('summary').filter({hasText:'Quản trị bổ sung'}).focus();await page.keyboard.press('Enter');await expect(m.getByRole('button',{name:'Vận hành email',exact:true})).toBeVisible();await m.locator('summary').filter({hasText:'Lối tắt'}).click();
  const bounds=await m.boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width+1);expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(901);
  await m.getByRole('button',{name:'Đăng xuất',exact:true}).scrollIntoViewIfNeeded();await expect(m.getByRole('button',{name:'Đăng xuất',exact:true})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('ADMIN_'+width+'.png')});await page.keyboard.press('Escape');await expect(m).toHaveCount(0);await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toBeFocused();expect(f.errors).toEqual([]);expect(f.writes).toEqual([]);
});
