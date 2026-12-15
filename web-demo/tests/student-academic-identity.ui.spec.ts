import {test,expect,type Page} from '@playwright/test';
import {isSessionActivity} from './helpers/session-activity';
const user='00000000-0000-4000-8000-000000000002',school='00000000-0000-4000-8000-000000000011',term='00000000-0000-4000-8000-000000000021';
const pageOf=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
const identity={studentUserId:user,schoolOrgId:school,termId:term,fullName:'Trần Minh Bình Demo',studentCode:'DC1426121001B'};
async function session(page:Page,options:{identity?:Record<string,unknown>;second?:boolean}={}){
 const writes:string[]=[];
 await page.route('**/api/v1/**',async route=>{
  const r=route.request(),url=new URL(r.url()),path=url.pathname.replace('/api/v1','');
  if(isSessionActivity(r))return route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});
  if(r.method()!=='GET')writes.push(path);
  if(path==='/auth/me')return route.fulfill({json:{userId:user,displayName:'DC1426121001B',email:'student@example.test',memberships:[{role:'STUDENT',organizationId:school}]}});
  if(path==='/auth/me/permissions')return route.fulfill({json:[{role:'STUDENT',organizationId:school,permissions:['student_profile:self:read','student_profile:self:write']}]});
  if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture'}});
  if(path==='/terms')return route.fulfill({json:pageOf((options.second?[term,term.replace(/21$/,'22')]:[term]).map((id,i)=>({termId:id,schoolOrgId:school,termCode:'Học kỳ '+(i+1),startDate:'2026-12-01',endDate:'2027-08-31',status:'ACTIVE',version:1})))});
  if(path==='/students/me/profile/academic-identity'){
   if(url.searchParams.get('termId')!==term)return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
   return route.fulfill({json:options.identity||identity});
  }
  if(path==='/students/me/profile')return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
  if(path==='/students/me/catalogs')return route.fulfill({json:{catalogVersion:'v1',entries:pageOf([])}});
  if(path==='/taxonomy/categories'||path==='/t3/me/cases'||path==='/invitations/me'||path==='/preferences/me')return route.fulfill({json:pageOf([])});
  if(path==='/taxonomy/skills')return route.fulfill({json:{taxonomyVersion:'v1',skills:pageOf([])}});
  return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
 });
 await page.goto('/ho-so');return writes;
}
for(const width of [1440,1920])test(`academic identity separates school name student code and account alias at ${width}`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:1000});const writes=await session(page);
 const panel=page.getByRole('region',{name:'Thông tin định danh sinh viên',exact:true});
 await expect(page.getByRole('heading',{name:identity.fullName,exact:true})).toBeVisible();
 await expect(panel).toContainText('Họ tên theo danh sách trường');await expect(panel).toContainText(identity.fullName);await expect(panel).toContainText('Tên hiển thị tài khoản');await expect(panel).toContainText(identity.studentCode);
 await expect(panel.getByRole('textbox')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath(`ACADEMIC_IDENTITY_${width}.png`),fullPage:true});expect(writes).toEqual([]);
});
test('academic identity clears old school information on term change and rejects another user or school',async({page})=>{
 const writes=await session(page,{second:true});await page.getByRole('combobox',{name:'Học kỳ',exact:true}).selectOption(term);await expect(page.getByRole('heading',{name:identity.fullName,exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Học kỳ',exact:true}).selectOption(term.replace(/21$/,'22'));await expect(page.getByText(identity.fullName,{exact:true})).toHaveCount(0);await expect(page.getByRole('region',{name:'Thông tin định danh sinh viên'})).toContainText('Chưa tải được thông tin');
 await page.route('**/api/v1/students/me/profile/academic-identity?**',r=>r.fulfill({json:{...identity,studentUserId:'foreign',fullName:'Không được hiển thị'}}));
 await page.getByRole('combobox',{name:'Học kỳ',exact:true}).selectOption(term);await expect(page.getByRole('region',{name:'Thông tin định danh sinh viên'})).toContainText('Chưa tải được thông tin');await expect(page.getByText('Không được hiển thị',{exact:true})).toHaveCount(0);expect(writes).toEqual([]);
});
