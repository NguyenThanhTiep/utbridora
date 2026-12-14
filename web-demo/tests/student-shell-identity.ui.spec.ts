import {test,expect,type Page,type Route} from '@playwright/test';
import {isSessionActivity} from './helpers/session-activity';

const user='00000000-0000-4000-8000-000000000002',school='00000000-0000-4000-8000-000000000011';
const term='00000000-0000-4000-8000-000000000021',secondTerm='00000000-0000-4000-8000-000000000022';
const name='Trần Minh Bình Demo C14',code='DC1426121001B',alias='Tên tài khoản riêng';
const identity={studentUserId:user,schoolOrgId:school,termId:term,fullName:name,studentCode:code};
const pageOf=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
async function session(page:Page,options:{url?:string;second?:boolean;identity?:Record<string,unknown>;staff?:boolean;read?:(route:Route)=>Promise<void>}={}){
 const writes:string[]=[],reads:string[]=[];
 await page.route('**/api/v1/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname.replace('/api/v1','');
  if(isSessionActivity(request))return route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});
  if(request.method()!=='GET')writes.push(path);
  const role=options.staff?'SCHOOL_STAFF':'STUDENT';
  if(path==='/auth/me')return route.fulfill({json:{userId:user,displayName:alias,email:'student@example.test',memberships:[{role,organizationId:school}]}});
  if(path==='/auth/me/permissions')return route.fulfill({json:[{role,organizationId:school,permissions:options.staff?[]:['student_profile:self:read','student_profile:self:write']}]});
  if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture'}});
  if(path==='/terms')return route.fulfill({json:pageOf((options.second?[term,secondTerm]:[term]).map((id,i)=>({termId:id,schoolOrgId:school,termCode:'Học kỳ '+(i+1),startDate:'2026-12-01',endDate:'2027-08-31',status:'ACTIVE',version:1})))});
  if(path==='/students/me/profile/academic-identity'){
   reads.push(url.searchParams.get('termId')||'');
   if(options.read)return options.read(route);
   return route.fulfill({json:options.identity||identity});
  }
  if(path==='/students/me/profile')return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
  if(path==='/students/me/catalogs')return route.fulfill({json:{catalogVersion:'v1',entries:pageOf([])}});
  if(['/taxonomy/categories','/t3/me/cases','/invitations/me','/preferences/me','/opportunities'].includes(path))return route.fulfill({json:pageOf([])});
  return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
 });
 await page.goto(options.url||'/tong-quan');return {writes,reads};
}
for(const width of [1440,1920])test(`student overview menu and sidebar show academic name with separate MSSV at ${width}`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
 const {writes}=await session(page);
 await expect(page.getByRole('heading',{name:`Xin chào, ${name}!`,exact:true})).toBeVisible();
 await expect(page.locator('.sidebar-user b')).toHaveText(name);
 await expect(page.locator('.sidebar-user small')).toHaveText('MSSV: '+code);
 await page.getByRole('button',{name:'Sinh viên — Mở menu tài khoản',exact:true}).click();
 const menu=page.getByRole('region',{name:'Menu Sinh viên',exact:true});
 await expect(menu.locator('.role-menu-header strong')).toHaveText(name);
 await expect(menu).toContainText('MSSV: '+code);await expect(menu).toContainText('student@example.test');
 await expect(menu).not.toContainText(alias);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath(`STUDENT_OVERVIEW_IDENTITY_${width}.png`),fullPage:true});expect(writes).toEqual([]);
});
test('cold reload on another student screen resolves self identity without opening profile first',async({page})=>{
 const {writes}=await session(page,{url:'/thuc-tap/bao-cao-danh-gia'});
 await expect(page.locator('.sidebar-user b')).toHaveText(name);await page.reload();
 await expect(page.locator('.sidebar-user b')).toHaveText(name);expect(writes).toEqual([]);
});
test('multiple terms require explicit scope and a late response cannot restore the old identity',async({page})=>{
 let release!:()=>void;const pending=new Promise<void>(resolve=>{release=resolve;});
 const {writes,reads}=await session(page,{url:'/ho-so',second:true,read:async route=>{
  const id=new URL(route.request().url()).searchParams.get('termId');
  if(id===term){await pending;await route.fulfill({json:identity}).catch(()=>{});}
  else await route.fulfill({json:{...identity,termId:secondTerm,fullName:'Họ tên theo kỳ mới',studentCode:'MSSV-KY-MOI'}});
 }});
 const select=page.getByRole('combobox',{name:'Học kỳ',exact:true});await expect(select).toBeVisible();
 await expect(page.locator('.sidebar-user b')).toHaveText(alias);expect(reads).toEqual([]);
 await select.selectOption(term);await expect.poll(()=>reads.includes(term)).toBe(true);
 await select.selectOption(secondTerm);await expect(page.locator('.sidebar-user b')).toHaveText('Họ tên theo kỳ mới');
 release();await expect(page.locator('.sidebar-user small')).toHaveText('MSSV: MSSV-KY-MOI');
 await expect(page.getByRole('heading',{name:'Họ tên theo kỳ mới',exact:true})).toBeVisible();
 await expect(page.getByText(name,{exact:true})).toHaveCount(0);expect(writes).toEqual([]);
});
for(const field of ['studentUserId','schoolOrgId','termId'])test(`rejects mismatched ${field} in all student shell labels`,async({page})=>{
 const {writes,reads}=await session(page,{identity:{...identity,[field]:'foreign',fullName:'Tên ngoài phạm vi'}});
 await expect.poll(()=>reads.length).toBeGreaterThan(0);await expect(page.locator('.sidebar-user b')).toHaveText(alias);
 await expect(page.getByRole('heading',{name:'Xin chào bạn!',exact:true})).toBeVisible();
 await expect(page.getByText('Tên ngoài phạm vi',{exact:true})).toHaveCount(0);expect(writes).toEqual([]);
});
test('session expiration removes academic identity from the current workspace',async({page})=>{
 await session(page);await expect(page.locator('.sidebar-user b')).toHaveText(name);
 await page.evaluate(()=>window.dispatchEvent(new Event('session-expired')));
 await expect(page.locator('.sidebar-user')).toHaveCount(0);await expect(page.getByText(name,{exact:true})).toHaveCount(0);
});
test('staff workspace keeps the account alias and does not request student identity',async({page})=>{
 const {reads,writes}=await session(page,{url:'/school/setup',staff:true});
 await expect(page.locator('.sidebar-user b')).toHaveText(alias);expect(reads).toEqual([]);expect(writes).toEqual([]);
});
