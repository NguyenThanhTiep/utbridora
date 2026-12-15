import {test,expect,type Page} from '@playwright/test';
import {isSessionActivity} from './helpers/session-activity';
import type {SelfProfileView} from '../src/modules/student/types';
const user='00000000-0000-4000-8000-000000000002',school='00000000-0000-4000-8000-000000000011',term='00000000-0000-4000-8000-000000000021';
const pageOf=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
const identity={studentUserId:user,schoolOrgId:school,termId:term,fullName:'Trần Minh Bình Demo',studentCode:'DC1426121001B'};
const demoTermCode='utb-synth-20261128-v1-2026-2027';
const profile:SelfProfileView={
 studentUserId:user,schoolOrgId:school,profileVersion:1,
 profile:{termId:term,majorCode:'SE',phone:null,skillsDeclared:true,skills:[],customSkills:[],
  availabilityDeclared:true,availablePeriods:[{startDate:'2026-12-01',endDate:'2027-02-28'},{startDate:'2026-12-01',endDate:'2027-02-28'}],
  orientationCodes:[],subjectCodes:[],projects:[],certificates:[],cvFileId:null},
 completeness:{policyVersion:'demo-v1',complete:true,checks:[{code:'MAJOR_VALID',passed:true,reasonCode:'OK'}]},
};
async function session(page:Page,options:{identity?:Record<string,unknown>;second?:boolean;profile?:SelfProfileView}={}){
 const writes:string[]=[];
 await page.route('**/api/v1/**',async route=>{
  const r=route.request(),url=new URL(r.url()),path=url.pathname.replace('/api/v1','');
  if(isSessionActivity(r))return route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});
  if(r.method()!=='GET')writes.push(path);
  if(path==='/auth/me')return route.fulfill({json:{userId:user,displayName:'DC1426121001B',email:'student@example.test',memberships:[{role:'STUDENT',organizationId:school}]}});
  if(path==='/auth/me/permissions')return route.fulfill({json:[{role:'STUDENT',organizationId:school,permissions:['student_profile:self:read','student_profile:self:write']}]});
  if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture'}});
  if(path==='/terms')return route.fulfill({json:pageOf((options.second?[term,term.replace(/21$/,'22')]:[term]).map((id,i)=>({termId:id,schoolOrgId:school,termCode:options.profile&&!i?demoTermCode:'Học kỳ '+(i+1),startDate:'2026-12-01',endDate:'2027-08-31',status:'ACTIVE',version:1})))});
  if(path==='/students/me/profile/academic-identity'){
   if(url.searchParams.get('termId')!==term)return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
   return route.fulfill({json:options.identity||identity});
  }
  if(path==='/students/me/profile')return options.profile?route.fulfill({json:options.profile}):route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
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
for(const width of [320,390,1440])test(`profile shows a readable term and independent availability rows at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:900});
 const writes=await session(page,{profile});
 const hero=page.getByRole('region',{name:'Hồ sơ sinh viên',exact:true});
 await expect(hero.getByText('Kỳ thực tập 2026–2027 · 01/12/2026 – 31/08/2027',{exact:true})).toBeVisible();
 await expect(hero).not.toContainText(demoTermCode);
 await expect(hero.getByRole('progressbar')).toHaveAttribute('aria-valuenow','1');
 const criteria=hero.locator('details');
 await expect(criteria).not.toHaveAttribute('open','');
 await criteria.locator('summary').click();
 await expect(criteria.getByText('Ngành học hợp lệ')).toBeVisible();
 const periods=page.locator('.student-period');
 await expect(periods).toHaveCount(2);
 await expect(periods.first()).not.toHaveAttribute('data-draft-row',String(await periods.last().getAttribute('data-draft-row')));
 await periods.first().getByRole('button',{name:'Xóa khoảng 1'}).click();
 await expect(periods).toHaveCount(1);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await hero.screenshot({path:testInfo.outputPath(`profile-${width}.png`)});
 expect(writes).toEqual([]);
});

test('profile rejects data for another term instead of rendering its skills or editable fields',async({page})=>{
 await session(page,{profile:{...profile,profile:{...profile.profile,termId:term.replace(/21$/,'22')}}});
 await expect(page.getByRole('heading',{name:'Không tải được hồ sơ'})).toBeVisible();
 await expect(page.getByLabel('Số điện thoại',{exact:true})).toHaveCount(0);
});
test('academic identity clears old school information on term change and rejects another user or school',async({page})=>{
 const writes=await session(page,{second:true});await page.getByRole('combobox',{name:'Học kỳ',exact:true}).selectOption(term);await expect(page.getByRole('heading',{name:identity.fullName,exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Học kỳ',exact:true}).selectOption(term.replace(/21$/,'22'));await expect(page.getByText(identity.fullName,{exact:true})).toHaveCount(0);await expect(page.getByRole('region',{name:'Thông tin định danh sinh viên'})).toContainText('Chưa tải được thông tin');
 await page.route('**/api/v1/students/me/profile/academic-identity?**',r=>r.fulfill({json:{...identity,studentUserId:'foreign',fullName:'Không được hiển thị'}}));
 await page.getByRole('combobox',{name:'Học kỳ',exact:true}).selectOption(term);await expect(page.getByRole('region',{name:'Thông tin định danh sinh viên'})).toContainText('Chưa tải được thông tin');await expect(page.getByText('Không được hiển thị',{exact:true})).toHaveCount(0);expect(writes).toEqual([]);
});
