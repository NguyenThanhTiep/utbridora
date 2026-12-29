import {test,expect,type Page} from '@playwright/test';
import {isSessionActivity} from '../helpers/session-activity';
import {openWorkspacePage} from '../helpers/workspace';
import type {ContextAssignment} from '../../src/modules/internship/types';
const compactFixtureId=(id:string)=>Buffer.from(id.replaceAll('-',''),'hex').toString('base64url');
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const captures=resolve(process.env.NAVIGATION_CAPTURE_DIR||'test-results/navigation-captures');

test('enterprise account opens the assignment chooser before selecting a Mentor context',async({page})=>{
 const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB]});
 await page.goto('/tai-khoan');await ready(page);
 await openWorkspacePage(page,'Không gian thực tập');
 const select=page.getByLabel('Phân công đang làm việc',{exact:true});
 await expect(select).toHaveValue('');await select.selectOption(mentorA.id);await mentorLayout(page);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});
test.beforeAll(()=>mkdirSync(captures,{recursive:true}));
const school='22222222-2222-4222-8222-222222222222',enterprise='33333333-3333-4333-8333-333333333333',term='44444444-4444-4444-8444-444444444444',viewer='55555555-5555-4555-8555-555555555555';
const permissions=['schoolRosterImport:manage','enterprise_verification:school:review','cooperation:school:review','matching:run:execute','matching:school:detail_read','t5:proposal:manage','placement:school:write','student_profile:self:read','t3:workspace:read','student:preference:school:review','school:delegation:manage','t3:coordinator:confirm','t3:hr:manage','t3:mentors:manage','t3:mentor:invite','t3:grades:publish','t3:result_policy:manage','cooperation:enterprise:create','taxonomy:skills:read','account:admin:status','membership:admin:write','organization:admin:review','organization:sensitive:confirm','organization:concern:review','audit:global:read'];
type Grant={role:string;organizationId:string|null;permissions:string[]};
const schoolGrant:Grant={role:'SCHOOL_STAFF',organizationId:school,permissions};
const enterpriseGrant:Grant={role:'ENTERPRISE',organizationId:enterprise,permissions};
const studentGrant:Grant={role:'STUDENT',organizationId:school,permissions:['student_profile:self:read','taxonomy:skills:read','t3:workspace:read']};
const adminGrant:Grant={role:'ADMIN',organizationId:null,permissions};
const start='2026-01-01T00:00:00Z',end='2030-01-01T00:00:00Z';
const assignment=(kind:'HR'|'MENTOR'='HR',validUntil=end)=>({id:kind==='HR'?'66666666-6666-4666-8666-666666666666':'77777777-7777-4777-8777-777777777777',kind,userId:viewer,active:true,validFrom:start,validUntil,version:1,grantedBy:'synthetic',decisionRef:'SYNTHETIC-FIXTURE',scope:{enterpriseOrgId:enterprise,schoolOrgId:school,termId:term,groupId:kind==='MENTOR'?'88888888-8888-4888-8888-888888888888':null,caseId:null}});
const mandate=(kind:string,org:string)=>({id:org,organizationId:org,subjectUserId:viewer,kind,state:'ACTIVE',effective:true,version:1,validFrom:start,validUntil:end,permissionCeiling:['partner:directory:read','partner:profile:manage','partner:connection:manage'],profileFieldCeiling:[]});
const paged=(content:unknown[])=>({content,items:content,facets:[],page:0,number:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
const studentCase={caseId:'99999999-9999-4999-8999-999999999999',studentUserId:viewer,schoolOrgId:school,schoolName:'Trường kiểm thử',enterpriseOrgId:enterprise,enterpriseName:'Doanh nghiệp tiếp nhận',termId:term,termCode:'TEST',state:'WAITING_START',version:1};
type Fixture={assignmentError?:boolean;holdAssignments?:Promise<void>;grants:Grant[];assignments?:ContextAssignment[];navigationAssignments?:ContextAssignment[];mandates?:ReturnType<typeof mandate>[];mandateError?:boolean;schoolPermissions?:string[];capabilityError?:boolean;holdSchoolDelegations?:Promise<void>;cases?:typeof studentCase[];caseError?:boolean};
async function fixture(page:Page,data:Fixture){
 const errors:string[]=[],mutations:string[]=[],external:string[]=[];
 // The shell and the module read the same endpoint independently. Tag only the
 // synthetic request's initiator so stale-source tests can model both snapshots
 // even when navigation legitimately refreshes its own copy in the background.
 await page.addInitScript(()=>{
  const request=window.fetch.bind(window);
  window.fetch=(input,init)=>{
   const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;
   if(url.includes('/t3/context-assignments/me')&&new Error().stack?.includes('/src/navigation/useNavigation.ts')){
    const headers=new Headers(init?.headers);headers.set('X-Synthetic-Assignment-Reader','navigation');
    return request(input,{...init,headers});
   }
   return request(input,init);
  };
 });
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname!=='127.0.0.1'){external.push(url.origin);await route.abort();return;}
  if(!url.pathname.startsWith('/api/v1/')){await route.continue();return;}
  if(isSessionActivity(req)){await route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});return;}
  if(req.method()!=='GET'){mutations.push(req.method()+' '+url.pathname);await route.fulfill({status:403,json:{errorCode:'FIXTURE_MUTATION_BLOCKED'}});return;}
  const path=url.pathname.slice('/api/v1'.length);let body:unknown=paged([]);
  if(path==='/auth/me')body={userId:viewer,email:'synthetic@example.test',displayName:'Tài khoản minh họa',memberships:data.grants.map(({role,organizationId})=>({role,organizationId}))};
  else if(path==='/auth/me/permissions')body=data.grants;
  else if(path==='/auth/me/navigation-school-scopes'){
    if(data.capabilityError){await route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});return;}
    body=data.grants.filter(g=>g.role==='SCHOOL_STAFF').flatMap(g=>(data.schoolPermissions??g.permissions).map(permissionCode=>({schoolOrgId:g.organizationId,termId:term,permissionCode,validFrom:start,validUntil:end})));
  }
  else if(path==='/organization-mandates'){
    if(data.mandateError){await route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});return;}
    body=paged(data.mandates??[]);
  }
  else if(path==='/partner-discovery/eligibility')body={eligible:true};
  else if(path==='/t3/context-assignments/me'){if(data.holdAssignments)await data.holdAssignments;if(data.assignmentError){await route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});return;}body=req.headers()['x-synthetic-assignment-reader']==='navigation'?(data.navigationAssignments??data.assignments??[]):data.assignments??[];}
  else if(/^\/t3\/(hr|mentor)\/dashboard$/.test(path))body={cohortCount:0,caseCount:0,groupCount:0,mentorCount:0,lateAssignmentCount:0,pendingReviewCount:0,assignmentCounts:['NEW','IN_PROGRESS','SUBMITTED','REVISION_REQUIRED','COMPLETED'].map(state=>({state,count:0}))};
  else if(path==='/t3/me/cases'){
    if(data.caseError){await route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});return;}
    body=paged(data.cases??[]);
  }
  else if(path==='/t3/me/results')body={caseId:studentCase.caseId,visibility:'HIDDEN',reasonCode:'NOT_PUBLISHED',evaluation:null};
  else if(/^\/t3\/organizations\/[^/]+\/grade-visibility$/.test(path))body={enabled:false,version:0,enterpriseOrgId:path.split('/')[3],termId:url.searchParams.get('termId'),caseId:url.searchParams.get('caseId'),scope:url.searchParams.has('caseId')?'CASE':'ORGANIZATION_TERM'};
  else if(['/cooperation/organizations','/onboarding/organizations'].includes(path))body=[{id:school,name:'Trường A · dữ liệu kiểm thử',type:'UNIVERSITY',status:'VERIFIED'},{id:enterprise,name:'Doanh nghiệp A · dữ liệu kiểm thử',type:'ENTERPRISE',status:'VERIFIED'}];
  else if(path==='/school/preferences/scopes')body=paged([{schoolOrgId:school,termId:term,termCode:'TEST'}]);
  else if(path==='/t3/assignment-management/scopes')body=paged([{id:'scope-school',mode:'SCHOOL',schoolOrgId:school,enterpriseOrgId:null,termId:term,termCode:'TEST',validFrom:start,validUntil:end,contextId:null},{id:'scope-hr',mode:'HR',schoolOrgId:school,enterpriseOrgId:enterprise,termId:term,termCode:'TEST',validFrom:start,validUntil:end,contextId:'hr'}]);
  else if(path.endsWith('/school-delegations/scopes')){
    if(path.startsWith('/school/')&&data.holdSchoolDelegations)await data.holdSchoolDelegations;
    body=paged([{schoolOrgId:school,schoolName:'Trường A',termId:term,termCode:'TEST',termStatus:'ACTIVE'}]);
  }
  else if(path==='/taxonomy/editor-access')body={allowed:false};
  else if(path==='/student/profile')body={};
  await route.fulfill({json:body}).catch(()=>{});
 });
 return {data,errors,mutations,external};
}
const nav=(page:Page)=>page.getByTestId('workspace-navigation');
const mentorGrant={...enterpriseGrant,permissions:[...enterpriseGrant.permissions,'internship:enterprise:evaluate','t3:grade_visibility:manage']};
const mentorA=assignment('MENTOR');
const mentorB={...mentorA,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',scope:{...mentorA.scope,groupId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}};
async function rememberAssignment(page:Page,id:string,owner=viewer){
 await page.addInitScript(({id,owner})=>{const key='utbridora-internship:'+owner;if(sessionStorage.getItem(key)===null)sessionStorage.setItem(key,id);},{id,owner});
}
async function mentorLayout(page:Page){
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Nhóm được giao','Freelance','Theo dõi thực tập','Đánh giá thực tập']);
 await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText('Mentor');
}
async function enterpriseMenuSection(page:Page,label:string){
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();const menu=page.locator('.role-menu-popover');await menu.locator('summary').filter({hasText:label}).click();return menu;
}
async function ready(page:Page){
 await expect(nav(page)).toBeAttached();
 await expect(page.locator('#main-navigation .navigation-switcher, #main-navigation select')).toHaveCount(0);
 await expect(page.getByLabel('Không gian làm việc',{exact:true})).toHaveCount(0);
 await expect(page.locator('.navigation-scope-status')).not.toContainText('Đang kiểm tra');
}
async function chooseRole(page:Page,name:string){
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 const roles=page.getByRole('region',{name:'Chuyển vai trò làm việc',exact:true});
 await expect(roles.getByRole('button',{name:'Cá nhân',exact:true})).toHaveCount(0);
 await roles.getByRole('button',{name,exact:true}).click();
}
async function currentRole(page:Page,name:string){
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 await expect(page.getByRole('region',{name:'Chuyển vai trò làm việc',exact:true}).getByRole('button',{name,exact:true})).toHaveAttribute('aria-current','true');
 await page.keyboard.press('Escape');
}
test('school retains all authorized groups and personal workflow entry points',async({page})=>{
 const f=await fixture(page,{grants:[schoolGrant],mandates:[mandate('SCHOOL_PRIMARY',school)]});await page.goto('/school/overview');await ready(page);
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan','Sinh viên','Doanh nghiệp đối tác','Tuyển chọn','Đợt thực tập','Báo cáo']);await expect(nav(page)).not.toContainText('TIỆN ÍCH');await expect(nav(page)).not.toContainText('Tài khoản của tôi');
 for(const name of ['Vận hành tổ chức','Danh mục kỹ năng','Yêu cầu xem xét'])await expect(nav(page).getByRole('button',{name,exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 const organizationMenu=page.locator('.role-menu-popover');await organizationMenu.locator('summary').filter({hasText:'Tổ chức và phân quyền'}).click();await expect(organizationMenu.getByRole('button',{name:'Vận hành tổ chức',exact:true})).toBeVisible();await page.keyboard.press('Escape');
 await page.screenshot({path:resolve(captures,'SCHOOL_DESKTOP.png')});
 await nav(page).getByRole('button',{name:'Doanh nghiệp đối tác',exact:true}).click();await expect(nav(page).locator('.workspace-nav-children .workspace-nav-item')).toHaveText(['Khám phá đối tác','Danh bạ đối tác','Đề nghị kết nối','Xác minh doanh nghiệp','Duyệt hợp tác']);
 await nav(page).getByRole('button',{name:'Đợt thực tập',exact:true}).click();for(const name of ['Phân công thực tập','Đánh giá thực tập','Tiếp nhận thực tập'])await expect(nav(page).getByRole('button',{name,exact:true})).toBeVisible();
 await expect(nav(page).getByRole('button',{name:'Theo dõi hồ sơ thực tập',exact:true})).toBeVisible();
 await nav(page).getByRole('button',{name:'Phân công thực tập',exact:true}).click();await expect(page.getByLabel('Phạm vi cấp quyền',{exact:true}).locator('option')).toHaveCount(2);
 await expect(page.getByLabel('Phạm vi cấp quyền',{exact:true})).not.toContainText('HR quản lý Mentor');
 await nav(page).getByRole('button',{name:'Quản lý thực tập',exact:true}).click();await expect(page.getByRole('button',{name:'Theo dõi hồ sơ thực tập',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Theo dõi hồ sơ thực tập',exact:true}).click();await expect(page).toHaveURL(/\/school\/internship-cases$/);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();await expect(page.getByRole('region',{name:'Chuyển vai trò làm việc',exact:true})).toHaveCount(0);
 const menu=page.locator('.role-menu-popover');await expect(menu.getByRole('button',{name:'Tài khoản của tôi',exact:true})).toBeVisible();await expect(menu.getByRole('button',{name:'Đăng xuất',exact:true})).toBeVisible();await menu.getByRole('button',{name:'Tài khoản của tôi',exact:true}).click();
 const personal=page.locator('.account-personal-links');await expect(personal).not.toHaveAttribute('open');await personal.locator('summary').click();await expect(personal.getByRole('button')).toHaveCount(4);
 await personal.getByRole('button',{name:'Hồ sơ đăng ký tổ chức',exact:true}).click();await expect(page).toHaveURL(/\/onboarding$/);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

test('school read-only staff retain tracking and discovery without management or grade menus',async({page})=>{
 const f=await fixture(page,{grants:[{...schoolGrant,permissions:['t3:workspace:read']}]});await page.goto('/school/overview');await ready(page);
 for(const text of ['Danh sách và kích hoạt','Xác minh doanh nghiệp','Duyệt hợp tác','Đối chiếu hồ sơ','Đề xuất sinh viên','Đánh giá thực tập','Phân công thực tập','Báo cáo'])await expect(nav(page)).not.toContainText(text);
 await nav(page).getByRole('button',{name:'Đợt thực tập',exact:true}).click();await expect(nav(page).getByRole('button',{name:'Quản lý thực tập',exact:true})).toBeVisible();await expect(nav(page).getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeVisible();
 await nav(page).getByRole('button',{name:'Doanh nghiệp đối tác',exact:true}).click();await nav(page).getByRole('button',{name:'Khám phá đối tác',exact:true}).click();await expect(page).toHaveURL(/\/partners\/discovery$/);expect(f.errors).toEqual([]);
});

test('full school role catalogue only shows the delegated duties and describes them on the account',async({page})=>{
 const f=await fixture(page,{grants:[schoolGrant],schoolPermissions:['t3:workspace:read']});
 await page.goto('/school/overview');await ready(page);
 for(const text of ['Danh sách và kích hoạt','Xác minh doanh nghiệp','Duyệt hợp tác','Đối chiếu hồ sơ','Đề xuất sinh viên','Đánh giá thực tập'])await expect(nav(page)).not.toContainText(text);
 await nav(page).getByRole('button',{name:'Đợt thực tập',exact:true}).click();await expect(nav(page).getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeVisible();
 await page.goto('/tai-khoan');await ready(page);await expect(page.locator('.delegated-permissions')).toContainText('1 quyền có hiệu lực');
 await expect(page.locator('.delegated-permissions .permissions')).not.toContainText('Nhập danh sách');
 await expect(page.locator('.delegated-permissions').getByRole('note')).toContainText('Tài khoản này chưa có quyền đó');expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('delegated scope lookup failure blocks the school links until a successful retry',async({page})=>{
 const f=await fixture(page,{grants:[schoolGrant],capabilityError:true});await page.goto('/school/overview');await ready(page);
 await nav(page).getByRole('button',{name:'Sinh viên',exact:true}).click();await expect(nav(page).getByRole('button',{name:/^Danh sách và kích hoạt/})).toBeDisabled();
 f.data.capabilityError=false;await page.getByRole('button',{name:'Tải lại phạm vi',exact:true}).click();await ready(page);
 await expect(nav(page).getByRole('button',{name:'Danh sách và kích hoạt',exact:true})).toBeEnabled();expect(f.errors).toEqual([]);
});
test('student keeps four primary groups and personal workflows in account',async({page})=>{
 const f=await fixture(page,{grants:[studentGrant]});await page.goto('/tai-khoan');await ready(page);await expect(nav(page).locator('.workspace-nav-toggle')).toHaveCount(4);
 await expect(nav(page)).not.toContainText('Vận hành tổ chức');await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 await expect(page.locator('.role-menu-popover').getByRole('button')).toContainText(['Tài khoản của tôi','Đăng xuất']);await page.keyboard.press('Escape');
 const personal=page.locator('.account-personal-links');await expect(personal).not.toHaveAttribute('open');await personal.locator('summary').click();await expect(personal.getByRole('button')).toHaveCount(4);
 await expect(personal.getByRole('button',{name:'Lời mời thành viên',exact:true})).toBeVisible();
 await nav(page).getByRole('button',{name:'Thực tập',exact:true}).click();await expect(nav(page).getByRole('button',{name:'Thực tập của tôi',exact:true})).toBeVisible();await expect(nav(page).getByRole('button',{name:'Đánh giá thực tập',exact:true})).toBeVisible();
 expect(f.errors).toEqual([]);await page.screenshot({path:resolve(captures,'STUDENT_DESKTOP.png')});
});

test('student finds cases, reports and hidden results without any assigned tasks',async({page})=>{
 const f=await fixture(page,{grants:[studentGrant],cases:[studentCase]});await page.goto('/thuc-tap/cua-toi');await ready(page);
 await expect(page.getByRole('heading',{name:'Doanh nghiệp tiếp nhận',exact:true})).toBeVisible();await expect(page.getByText('Chờ bắt đầu',{exact:true})).toBeVisible();
 await page.getByRole('region',{name:'Hồ sơ '+studentCase.caseId,exact:true}).getByRole('button',{name:'Báo cáo và đánh giá',exact:true}).click();
 await expect(page.getByRole('combobox',{name:'Hồ sơ thực tập',exact:true}).locator('option')).toHaveCount(2);
 await page.getByRole('tab',{name:/Kết quả đánh giá/}).click();await expect(page.getByText('Chưa có kết quả được công bố',{exact:true})).toBeVisible();
 await expect(page.getByText('Tổng điểm (thang 100)',{exact:true})).toHaveCount(0);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

test('student case loading errors support retry and cannot become empty success',async({page})=>{
 const data:Fixture={grants:[studentGrant],caseError:true,cases:[studentCase]};const f=await fixture(page,data);await page.goto('/thuc-tap/cua-toi');
 await expect(page.getByRole('alert')).toContainText('DEPENDENCY_UNAVAILABLE');await expect(page.getByText('Chưa có hồ sơ thực tập',{exact:true})).toHaveCount(0);
 data.caseError=false;await page.getByRole('button',{name:'Tải lại hồ sơ',exact:true}).click();await expect(page.getByRole('heading',{name:'Doanh nghiệp tiếp nhận',exact:true})).toBeVisible();expect(f.errors).toEqual([]);
});

test('student case screen rejects an unexpected owner and mobile keeps the same simplified menu',async({page})=>{
 const data:Fixture={grants:[studentGrant],cases:[{...studentCase,studentUserId:enterprise}]};const f=await fixture(page,data);
 await page.setViewportSize({width:390,height:844});await page.goto('/thuc-tap/cua-toi');
 await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByRole('heading',{name:'Doanh nghiệp tiếp nhận',exact:true})).toHaveCount(0);
 data.cases=[studentCase];await page.getByRole('button',{name:'Tải lại hồ sơ',exact:true}).click();await expect(page.getByRole('heading',{name:'Doanh nghiệp tiếp nhận',exact:true})).toBeVisible();
 await page.screenshot({path:resolve(captures,'STUDENT_MY_INTERNSHIP_MOBILE.png'),fullPage:true});expect(f.errors).toEqual([]);
});

test('student discovery and personal invitation URLs remain accessible outside the sidebar',async({page})=>{
 const f=await fixture(page,{grants:[studentGrant]});await page.goto('/co-hoi');await ready(page);await expect(nav(page).getByRole('button',{name:'Đối tác và hợp tác',exact:true})).toHaveCount(0);
 await page.goto('/partners/discovery');await expect(page).toHaveURL(/\/partners\/discovery$/);
 await page.goto('/onboarding/member-invitations');await expect(page.locator('h1')).toHaveText('Lời mời thành viên');
 await page.goto('/loi-moi');await expect(page.getByRole('tab',{name:/Lời mời và chia sẻ hồ sơ/})).toBeVisible();expect(f.errors).toEqual([]);
});
test('enterprise HR opens one overview and its quick actions without duplicate sidebar entries',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],assignments:[assignment()],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});await page.goto('/workspace/internship/overview');await ready(page);
 if(!await nav(page).getByRole('button',{name:'Tổng quan HR',exact:true}).isVisible())await nav(page).getByRole('button',{name:'Thực tập',exact:true}).click();
 const overview=nav(page).getByRole('button',{name:'Tổng quan HR',exact:true});
 await expect(overview).toHaveCount(1);
 for(const title of ['Đợt thực tập','Nhóm thực tập','Người hướng dẫn','Theo dõi Case'])await expect(nav(page).getByRole('button',{name:title,exact:true})).toHaveCount(0);
 for(const [title,section] of [['Quản lý đợt thực tập','cohorts'],['Phân nhóm thực tập','groups'],['Mời người hướng dẫn','mentors'],['Theo dõi hồ sơ thực tập','cases']]){
   const actions=page.getByRole('navigation',{name:'Thao tác nhanh',exact:true});
   await expect(actions.getByRole('button')).toHaveCount(4);
   await actions.getByRole('button',{name:title,exact:true}).click();
   await expect(page).toHaveURL(new RegExp('/workspace/internship/'+section+'$'));
   await expect(overview).toHaveAttribute('aria-current','page');
   await page.getByRole('button',{name:'Về Tổng quan HR',exact:true}).click();
   await expect(page).toHaveURL(/\/workspace\/internship\/overview$/);
 }
 await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue(assignment().id);expect(f.errors).toEqual([]);await page.screenshot({path:resolve(captures,'HR_DESKTOP.png')});
});
test('Mentor sees assigned groups and does not see HR cohort/mentor management sections',async({page})=>{
 const grant={...enterpriseGrant,permissions:['t3:workspace:read','internship:enterprise:evaluate']};
 const f=await fixture(page,{grants:[grant],assignments:[assignment('MENTOR')]});await page.goto('/workspace/internship/overview');await ready(page);
 await expect(nav(page).getByRole('button',{name:'Nhóm được giao',exact:true})).toBeVisible();await expect(nav(page).getByRole('button',{name:'Người hướng dẫn',exact:true})).toHaveCount(0);await expect(nav(page)).not.toContainText('Lời mời Mentor đã gửi');expect(f.errors).toEqual([]);
});
test('Admin gets administrative groups without school/enterprise workflows',async({page})=>{
 const f=await fixture(page,{grants:[adminGrant]});await page.goto('/tai-khoan');await ready(page);
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveCount(5);await expect(nav(page)).not.toContainText('Phân công thực tập');await expect(nav(page)).not.toContainText('Sinh viên');
 for(const name of ['Danh mục kỹ năng','Thống kê Matching','Tuyển chọn','Freelance','Khám phá đối tác'])await expect(nav(page).getByRole('button',{name,exact:true})).toHaveCount(0);
 await nav(page).getByRole('button',{name:'Nhật ký hệ thống',exact:true}).click();await expect(page).toHaveURL(/\/admin\/audit$/);await expect(page.getByRole('navigation',{name:'Nhật ký và thống kê'}).getByRole('button',{name:'Thống kê Matching',exact:true})).toBeVisible();
 await nav(page).getByRole('button',{name:'Tổng quan quản trị',exact:true}).click();await expect(page.locator('.admin-shortcuts')).not.toContainText('Danh mục kỹ năng');
 expect(f.errors).toEqual([]);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();await expect(page.getByRole('region',{name:'Chuyển vai trò làm việc',exact:true})).toHaveCount(0);
 const menu=page.locator('.role-menu-popover');await expect(menu.getByRole('button')).toContainText(['Tài khoản của tôi','Đăng xuất']);await page.screenshot({path:resolve(captures,'ADMIN_DESKTOP.png')});
 await menu.getByRole('button',{name:'Tài khoản của tôi',exact:true}).click();await expect(page).toHaveURL(/\/tai-khoan$/);
 const links=page.locator('.admin-personal-links');await expect(links).not.toHaveAttribute('open');await links.locator('summary').click();
 await expect(links.getByRole('button')).toHaveCount(4);await links.getByRole('button',{name:'Lời mời thành viên',exact:true}).click();await expect(page).toHaveURL(/\/onboarding\/member-invitations$/);
});
test('account with no memberships retains invitations/onboarding and related case access',async({page})=>{
 await fixture(page,{grants:[]});await page.goto('/tai-khoan');await ready(page);await expect(nav(page).locator('.workspace-nav-toggle')).toHaveCount(3);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();for(const label of ['Hồ sơ đăng ký tổ chức','Lời mời thành viên','Yêu cầu xem xét'])await expect(page.getByRole('button',{name:label,exact:true})).toBeVisible();await expect(nav(page)).not.toContainText('Danh bạ đối tác');
});
test('mixed role selection updates route and the inner evaluation mode',async({page})=>{
 await fixture(page,{grants:[schoolGrant,enterpriseGrant,studentGrant,adminGrant],assignments:[assignment()]});await page.goto('/dang-nhap');await ready(page);await expect(page).toHaveURL(/\/tai-khoan$/);await expect(page.locator('.navigation-scope-status')).toBeHidden();
 await chooseRole(page,'Nhà trường');await expect(page).toHaveURL(/\/school\/overview/);await expect(nav(page)).not.toContainText('Nhu cầu thực tập');
 await nav(page).getByRole('button',{name:'Đợt thực tập',exact:true}).click();await nav(page).getByRole('button',{name:'Đánh giá thực tập',exact:true}).click();await expect(page).toHaveURL(/\/workspace\/evaluations/);await expect(page.getByLabel('Vai trò đánh giá',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Phạm vi đánh giá',exact:true})).toContainText('Chưa có kỳ đánh giá để chọn.');
 await page.locator('.school-evaluation-manual > summary').click();
 await expect(page.getByRole('button',{name:'Mở kỳ đánh giá',exact:true})).toBeVisible();
 await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveCount(0);
 await chooseRole(page,'Quản trị hệ thống');await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 await expect(page.getByRole('region',{name:'Chuyển vai trò làm việc',exact:true}).getByRole('button')).toHaveCount(4);
 await expect(page.locator('.role-menu-popover').getByRole('button',{name:'Hồ sơ đăng ký tổ chức',exact:true})).toBeVisible();await page.keyboard.press('Escape');
 await chooseRole(page,'Doanh nghiệp');await expect(page).toHaveURL(/\/workspace\/internship\/overview/);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();await page.locator('.role-menu-popover summary').filter({hasText:'Lời mời và đăng ký'}).click();await expect(page.locator('.role-menu-popover').getByRole('button',{name:'Hồ sơ đăng ký tổ chức',exact:true})).toBeVisible();
});

test('enterprise representative without HR keeps business workflows and contextual reports',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});
 await page.goto('/enterprise/demands?orgId='+enterprise+'&schoolId='+school+'&termId='+term);await ready(page);
 await expect(nav(page).getByRole('button',{name:'Nhu cầu thực tập',exact:true}).and(page.locator('.workspace-nav-item'))).toBeVisible();
 await expect(nav(page)).not.toContainText('Cơ hội và ứng tuyển');
 await nav(page).getByRole('button',{name:'Thực tập',exact:true}).click();await expect(nav(page)).not.toContainText('Tổng quan HR');
 for(const label of ['Ứng viên đề xuất','Tiếp nhận thực tập'])await expect(nav(page).getByRole('button',{name:label,exact:true})).toBeVisible();
 await nav(page).getByRole('button',{name:'Đối tác và hợp tác',exact:true}).click();
 await expect(nav(page).getByRole('button',{name:'Xác minh theo trường',exact:true})).toBeVisible();
 await expect(nav(page).getByRole('button',{name:'Khám phá đối tác',exact:true})).toBeVisible();await expect(nav(page).getByRole('button',{name:'Yêu cầu xem xét',exact:true})).toHaveCount(0);
 const statistics = '/enterprise/statistics?'+new URLSearchParams({o:compactFixtureId(enterprise),s:compactFixtureId(school),t:compactFixtureId(term)});
 await page.goto(statistics);
 await expect(page.getByRole('heading', { name: 'Thống kê ứng viên', level: 1, exact: true })).toBeVisible();
 await expect(page).toHaveURL(statistics);
 await page.goBack();await expect(page).toHaveURL(/\/enterprise\/demands\?/);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();const menu=page.locator('.role-menu-popover');
 await expect(menu.getByRole('button')).toContainText(['Tài khoản của tôi','Đăng xuất']);await page.screenshot({path:resolve(captures,'ENTERPRISE_REPRESENTATIVE.png')});
 await menu.getByRole('button',{name:'Tài khoản của tôi',exact:true}).click();const links=page.locator('.account-personal-links');
 await expect(links).not.toHaveAttribute('open');await links.locator('summary').click();await expect(links.getByRole('button')).toHaveCount(4);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();const supportMenu=page.locator('.role-menu-popover');await supportMenu.locator('summary').filter({hasText:'Tiện ích và hỗ trợ'}).click();await supportMenu.getByRole('button',{name:'Yêu cầu xem xét',exact:true}).click();await expect(page).toHaveURL(/\/partners\/review-cases$/);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

test('enterprise staff without mandate keeps discovery but cannot see organization management',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant]});await page.goto('/enterprise/overview');await ready(page);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();const orgMenu=page.locator('.role-menu-popover');await orgMenu.locator('summary').filter({hasText:'Tổ chức và phân quyền'}).click();await expect(orgMenu.getByRole('button',{name:'Vận hành tổ chức',exact:true})).toHaveCount(0);await page.keyboard.press('Escape');
 await nav(page).getByRole('button',{name:'Đối tác và hợp tác',exact:true}).click();
 await expect(nav(page).getByRole('button',{name:'Khám phá đối tác',exact:true})).toBeVisible();
 await expect(nav(page)).not.toContainText('Danh bạ đối tác');expect(f.errors).toEqual([]);
});

test('enterprise directory exposes discovery contextually and the mobile account retains invitations',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});
 await page.goto('/partners/directory?workspace='+enterprise);await ready(page);
 await nav(page).getByRole('button',{name:'Khám phá đối tác',exact:true}).click();await expect(page).toHaveURL(/\/partners\/discovery$/);
 await page.setViewportSize({width:390,height:844});await page.goto('/tai-khoan');
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();await expect(page.locator('.role-menu-popover').getByRole('button')).toContainText(['Tài khoản của tôi','Đăng xuất']);await page.keyboard.press('Escape');
 const links=page.locator('.account-personal-links');await links.locator('summary').click();await links.getByRole('button',{name:'Lời mời hướng dẫn',exact:true}).click();await expect(page).toHaveURL(/\/workspace\/mentor-invitations$/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(f.errors).toEqual([]);await page.screenshot({path:resolve(captures,'ENTERPRISE_MOBILE.png')});
});
test('menu navigation keeps portal scope, drops detail IDs and Back restores deep link',async({page})=>{
 await fixture(page,{grants:[schoolGrant]});const initial='/school/proposals?orgId='+school+'&termId='+term+'&recordId=old&cooperationId=coop';await page.goto(initial);await ready(page);
 await nav(page).getByRole('button',{name:'Sinh viên',exact:true}).click();await nav(page).getByRole('button',{name:'Danh sách và kích hoạt',exact:true}).click();await expect(page).toHaveURL('/school/students?'+new URLSearchParams({o:compactFixtureId(school),t:compactFixtureId(term)}));
 await page.goBack();await expect(page).toHaveURL(new RegExp('recordId=old'));await page.reload();await ready(page);await expect(nav(page).locator('.workspace-nav-toggle')).toHaveCount(6);
});
test('scope API failure is an error with retry, not an empty-permissions result',async({page})=>{
 const f=await fixture(page,{grants:[schoolGrant],mandates:[mandate('SCHOOL_PRIMARY',school)],mandateError:true});await page.goto('/partners/directory');await ready(page);
 await expect(page.getByRole('button',{name:'Thử lại phạm vi tổ chức',exact:true})).toBeVisible();await expect(page.locator('.partner-page')).not.toContainText('Chưa tìm thấy quyền đại diện');
 f.data.mandateError=false;await page.getByRole('button',{name:'Tải lại phạm vi',exact:true}).click();await page.getByRole('button',{name:'Thử lại phạm vi tổ chức',exact:true}).click();await expect(page.getByRole('button',{name:'Thử lại phạm vi tổ chức',exact:true})).toHaveCount(0);
});
test('changing space respects the existing unsaved-demand guard',async({page})=>{
 await fixture(page,{grants:[schoolGrant,enterpriseGrant]});await page.goto('/school/overview');await ready(page);
 await page.evaluate(()=>window.addEventListener('demand-before-leave',e=>e.preventDefault()));await chooseRole(page,'Doanh nghiệp');await expect(page).toHaveURL(/\/school\/overview/);await currentRole(page,'Nhà trường');
});
test('late school scope response does not populate an enterprise space',async({page})=>{
 let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});await fixture(page,{grants:[schoolGrant,enterpriseGrant],holdSchoolDelegations:gate});await page.goto('/school/overview');await currentRole(page,'Nhà trường');
 await chooseRole(page,'Doanh nghiệp');release();await ready(page);await expect(nav(page)).not.toContainText('Phân công quyền cán bộ');await currentRole(page,'Doanh nghiệp');
});
test('mobile drawer omits the selector and preserves focus trapping, Escape and separate channels',async({page})=>{
 await page.setViewportSize({width:390,height:844});await fixture(page,{grants:[schoolGrant],mandates:[mandate('SCHOOL_PRIMARY',school)]});await page.goto('/school/overview');
 await page.getByRole('button',{name:'Mở menu điều hướng',exact:true}).click();await ready(page);await expect(nav(page)).toBeVisible();
 await page.getByRole('button',{name:'Đóng menu điều hướng',exact:true}).focus();await page.keyboard.press('Shift+Tab');expect(await page.evaluate(()=>document.activeElement?.closest('aside')?.id)).toBe('main-navigation');
 await page.screenshot({path:resolve(captures,'SCHOOL_MOBILE_MENU.png')});await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Mở menu điều hướng',exact:true})).toBeFocused();
 await page.getByRole('button',{name:'Mở thông báo',exact:true}).click();
 await expect(page.getByRole('region',{name:'Thông báo nghiệp vụ',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Thông báo mạng lưới/})).toBeVisible();
 await page.keyboard.press('Escape');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:resolve(captures,'SCHOOL_MOBILE_CONTENT.png')});
});

test('sidebar reveals the current page after reload and expands its labels on mobile', async ({ page }) => {
 await page.setViewportSize({ width: 1280, height: 420 });
 await page.emulateMedia({ reducedMotion: 'reduce' });
 await fixture(page, { grants: [schoolGrant], mandates: [mandate('SCHOOL_PRIMARY', school)] });
 await page.goto('/school/reports');
 await ready(page);
 const navigation = nav(page);
 const report = navigation.getByRole('button', { name: 'Thống kê đối chiếu', exact: true });
 await expect(report).toHaveAttribute('aria-current', 'page');
 await page.reload();
 await expect(report).toHaveAttribute('aria-current', 'page');
 await expect.poll(() => report.evaluate(button => {
   const bounds = button.getBoundingClientRect(), scrollport = button.closest('nav')!.getBoundingClientRect();
   return bounds.top >= scrollport.top && bounds.bottom <= scrollport.bottom;
 })).toBe(true);
 await expect(page.locator('#main-navigation .u417-ind')).toHaveCSS('opacity', '1');
 await page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true }).click();
 await expect(navigation.getByRole('button', { name: 'Báo cáo', exact: true })).toHaveAttribute('aria-expanded', 'false');
 await page.setViewportSize({ width: 390, height: 700 });
 await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
 await expect(navigation.getByRole('button', { name: 'Báo cáo', exact: true })).toHaveAttribute('aria-expanded', 'true');
 await expect(report).toHaveAttribute('aria-current', 'page');
 await expect(report).toBeVisible();
 expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the active screening item keeps its highlight away from the pointer', async ({ page }) => {
 await page.emulateMedia({ reducedMotion: 'reduce' });
 await fixture(page, { grants: [enterpriseGrant], mandates: [mandate('ENTERPRISE_PRIMARY', enterprise)] });
 await page.goto('/tuyen-chon');
 await ready(page);
 const active = nav(page).getByRole('button', { name: 'Tuyển chọn', exact: true });
 const sibling = nav(page).getByRole('button', { name: 'Nhu cầu thực tập', exact: true });
 const activeBackground = 'rgb(19, 123, 108)';
 await expect(active).toHaveAttribute('aria-current', 'page');
 await expect(active).toHaveCSS('background-color', activeBackground);
 await active.hover();
 await expect(active).toHaveCSS('background-color', activeBackground);
 await sibling.hover();
 await expect(active).toHaveCSS('background-color', activeBackground);
 await expect(sibling).not.toHaveCSS('background-color', activeBackground);
});

for(const role of [schoolGrant,enterpriseGrant,studentGrant,adminGrant])test('desktop account menu exposes personal workflows for '+role.role,async({page})=>{
 const f=await fixture(page,{grants:[role]});await page.goto('/tai-khoan');await ready(page);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 if(['SCHOOL_STAFF','ENTERPRISE'].includes(role.role))await page.locator('.role-menu-popover summary').filter({hasText:'Lời mời và đăng ký'}).click();
 const menu=page.locator('.role-menu-popover');if(role.role==='STUDENT'){await page.keyboard.press('Escape');const links=page.locator('.account-personal-links');await links.locator('summary').click();await links.getByRole('button',{name:'Lời mời hướng dẫn',exact:true}).click();await expect(page).toHaveURL(/\/workspace\/mentor-invitations$/);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);return;}for(const name of ['Hồ sơ đăng ký tổ chức','Đề nghị đại diện','Lời mời thành viên','Lời mời hướng dẫn'])await expect(menu.getByRole('button',{name,exact:true})).toBeVisible();
 await menu.getByRole('button',{name:'Lời mời hướng dẫn',exact:true}).click();await expect(page).toHaveURL(/\/workspace\/mentor-invitations$/);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('school internship steps run from matching through final evaluation',async({page})=>{
 const f=await fixture(page,{grants:[schoolGrant],mandates:[mandate('SCHOOL_PRIMARY',school)]});
 await page.goto('/school/matching?orgId='+school+'&termId='+term);await ready(page);
 await expect(nav(page).locator('.workspace-nav-children .workspace-nav-item')).toHaveText(['Đối chiếu hồ sơ','Đề xuất sinh viên','Tiếp nhận thực tập','Phân công thực tập','Quản lý thực tập','Theo dõi hồ sơ thực tập','Đánh giá thực tập']);
 await nav(page).getByRole('button',{name:'Đề xuất sinh viên',exact:true}).click();await expect(page).toHaveURL(/\/school\/proposals\?/);
 const scope=new URL(page.url()).searchParams;expect(scope.get('o')).toBe(compactFixtureId(school));expect(scope.get('t')).toBe(compactFixtureId(term));
 await page.goBack();await expect(nav(page).getByRole('button',{name:'Đối chiếu hồ sơ',exact:true})).toHaveAttribute('aria-current','page');
 await page.reload();await expect(nav(page).getByRole('button',{name:'Đối chiếu hồ sơ',exact:true})).toHaveAttribute('aria-current','page');
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

for(const width of [1440,768,390,320])test('school right menu keeps every moved function reachable by keyboard at '+width,async({page})=>{
 const f=await fixture(page,{grants:[schoolGrant],mandates:[mandate('SCHOOL_PRIMARY',school)]});await page.setViewportSize({width,height:900});
 await page.goto('/school/overview');await ready(page);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 const menu=page.locator('.role-menu-popover');
 const sections=[
  ['Tổ chức và phân quyền',['Vận hành tổ chức','Hồ sơ tổ chức của tôi','Phân công quyền cán bộ','Quản lý quyền và phân công']],
  ['Lời mời và đăng ký',['Đề nghị đại diện','Lời mời thành viên','Hồ sơ đăng ký tổ chức','Lời mời hướng dẫn']],
  ['Tiện ích và hỗ trợ',['Danh mục kỹ năng','Yêu cầu xem xét']],
 ] as const;
 for(const [label,names] of sections){
  const summary=menu.locator('summary').filter({hasText:label});await summary.focus();await page.keyboard.press('Enter');
  for(const name of names){const button=menu.getByRole('button',{name,exact:true});await expect(button).toHaveCount(1);await button.scrollIntoViewIfNeeded();await expect(button).toBeVisible();}
 }
 await menu.getByRole('button',{name:'Đăng xuất',exact:true}).scrollIntoViewIfNeeded();await expect(menu.getByRole('button',{name:'Đăng xuất',exact:true})).toBeVisible();
 const box=await menu.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);expect(box!.y+box!.height).toBeLessThanOrEqual(901);
 await page.screenshot({path:resolve(captures,'SCHOOL_ACCOUNT_'+width+'.png')});await page.keyboard.press('Escape');await expect(menu).toHaveCount(0);await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toBeFocused();
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

test('representative layout has four groups and confirmed missing assignment is an explanation on overview',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});await page.goto('/enterprise/overview');await ready(page);
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan','Đối tác và hợp tác','Nhu cầu và tuyển chọn','Thực tập']);
 await expect(page.getByRole('region',{name:'Phân công thực tập',exact:true})).toBeVisible();await expect(nav(page).getByRole('button',{name:/Không gian thực tập/})).toHaveCount(0);
 const menu=await enterpriseMenuSection(page,'Tổ chức và phân quyền');
 for(const name of ['Quản lý quyền và phân công','Hồ sơ tổ chức của tôi','Vận hành tổ chức','Phân công thực tập'])await expect(menu.getByRole('button',{name,exact:true})).toBeVisible();
 await page.keyboard.press('Escape');expect(f.mutations).toEqual([]);expect(f.errors).toEqual([]);
});
test('HR layout keeps scope, one overview, recruitment and result visibility entry',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],assignments:[assignment()],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});await page.goto('/workspace/internship/overview');await ready(page);
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan HR','Tuyển chọn','Thực tập']);
 await nav(page).getByRole('button',{name:'Thực tập',exact:true}).click();await expect(nav(page).locator('.workspace-nav-children .workspace-nav-item')).toHaveText(['Ứng viên đề xuất','Tiếp nhận thực tập','Quản lý thực tập','Quyền hiển thị kết quả','Lời mời Mentor đã gửi']);
 await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue(assignment().id);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('Mentor layout retains existing operations and evaluation while HR business routes stay out of sidebar',async({page})=>{
 const grants=[{...enterpriseGrant,permissions:[...enterpriseGrant.permissions,'internship:enterprise:evaluate']}];
 const f=await fixture(page,{grants,assignments:[assignment('MENTOR')],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});await page.goto('/workspace/internship/overview');await ready(page);
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Nhóm được giao','Freelance','Theo dõi thực tập','Đánh giá thực tập']);
 for(const name of ['Ứng viên đề xuất','Tiếp nhận thực tập','Tuyển chọn','Người hướng dẫn'])await expect(nav(page).getByRole('button',{name,exact:true})).toHaveCount(0);
 const menu=await enterpriseMenuSection(page,'Chức năng khác được cấp quyền');await expect(menu.getByRole('button',{name:'Tuyển chọn',exact:true})).toBeVisible();expect(f.mutations).toEqual([]);expect(f.errors).toEqual([]);
});
test('portal switch from HR respects unsaved guard before changing working context',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],assignments:[assignment()],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});await page.goto('/workspace/internship/overview');await ready(page);
 await expect(nav(page).getByRole('button',{name:'Tổng quan HR',exact:true})).toBeVisible();
 await page.evaluate(()=>{const guard=(event:Event)=>event.preventDefault();(window as unknown as {enterpriseGuard:(e:Event)=>void}).enterpriseGuard=guard;window.addEventListener('demand-before-leave',guard);});
 let menu=await enterpriseMenuSection(page,'Chức năng khác được cấp quyền');await menu.getByRole('button',{name:'Khu vực doanh nghiệp',exact:true}).click();
 await expect(page).toHaveURL(/\/workspace\/internship\/overview$/);await expect(nav(page).getByRole('button',{name:'Tổng quan HR',exact:true})).toBeVisible();
 await page.evaluate(()=>window.removeEventListener('demand-before-leave',(window as unknown as {enterpriseGuard:(e:Event)=>void}).enterpriseGuard));
 menu=await enterpriseMenuSection(page,'Chức năng khác được cấp quyền');await menu.getByRole('button',{name:'Khu vực doanh nghiệp',exact:true}).click();
 await expect(page).toHaveURL(/\/enterprise\/overview$/);await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan','Đối tác và hợp tác','Nhu cầu và tuyển chọn','Thực tập']);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('expired assignment does not become HR from role permissions',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],assignments:[assignment('HR','2020-01-01T00:00:00Z')]});await page.goto('/enterprise/overview');await ready(page);
 await expect(page.getByRole('region',{name:'Phân công thực tập',exact:true})).toBeVisible();await expect(nav(page).getByRole('button',{name:'Tổng quan HR',exact:true})).toHaveCount(0);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('assignment load failure remains an error and never becomes no assignment notice',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],assignmentError:true});await page.goto('/enterprise/overview');await ready(page);
 await expect(page.locator('.navigation-scope-status [role="alert"]')).toBeVisible();await expect(page.getByRole('region',{name:'Phân công thực tập',exact:true})).toHaveCount(0);
 await nav(page).getByRole('button',{name:'Thực tập',exact:true}).click();await expect(nav(page).getByRole('button',{name:/Không gian thực tập/})).toBeDisabled();expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('assignment loading remains loading and multiple assignments require explicit choice',async({page})=>{
 let release!:()=>void;const pending=new Promise<void>(resolve=>{release=resolve;});const f=await fixture(page,{grants:[enterpriseGrant],assignments:[assignment(),assignment('MENTOR')],holdAssignments:pending});await page.goto('/enterprise/overview');await expect(nav(page)).toBeAttached();await expect(page.locator('.navigation-scope-status')).toContainText('Đang kiểm tra');
 await expect(page.getByRole('region',{name:'Phân công thực tập',exact:true})).toHaveCount(0);await expect(nav(page).getByRole('button',{name:'Tổng quan HR',exact:true})).toHaveCount(0);
 release();await ready(page);await expect(page).toHaveURL(/\/workspace\/internship\/overview$/);await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toBeEnabled();await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue('');
 await page.getByLabel('Phân công đang làm việc',{exact:true}).selectOption(assignment('MENTOR').id);await expect(nav(page).getByRole('button',{name:'Nhóm được giao',exact:true})).toBeVisible();expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('mixed HR and Mentor account carries validated working selection into tracking and evaluation',async({page})=>{
 const grant={...enterpriseGrant,permissions:[...enterpriseGrant.permissions,'internship:enterprise:evaluate','t3:grade_visibility:manage']};
 const f=await fixture(page,{grants:[grant],assignments:[assignment(),assignment('MENTOR')]});await page.goto('/workspace/internship/overview');await ready(page);
 await page.getByLabel('Phân công đang làm việc',{exact:true}).selectOption(assignment('MENTOR').id);await expect(nav(page).getByRole('button',{name:'Nhóm được giao',exact:true})).toBeVisible();
 await nav(page).getByRole('button',{name:'Theo dõi thực tập',exact:true}).click();await expect(page.getByLabel('Phân công quản lý thực tập',{exact:true})).toHaveValue(assignment('MENTOR').id);
 await expect(page.getByRole('heading',{name:'Tiến độ thực tập',exact:true})).toBeVisible();
 await nav(page).getByRole('button',{name:'Đánh giá thực tập',exact:true}).click();await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue(assignment('MENTOR').id);expect(f.mutations).toEqual([]);expect(f.errors).toEqual([]);
});
test('tracking revalidates an inherited assignment and rejects another owner',async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],assignments:[assignment('MENTOR')]});await page.goto('/workspace/internship/overview');await ready(page);await expect(nav(page).getByRole('button',{name:'Nhóm được giao',exact:true})).toBeVisible();
 f.data.assignments=[{...assignment('MENTOR'),userId:'different-synthetic-viewer'}];
 await nav(page).getByRole('button',{name:'Theo dõi thực tập',exact:true}).click();await expect(page.getByLabel('Phân công quản lý thực tập',{exact:true})).toHaveValue('');await expect(page.locator('.operations-dashboard')).toHaveCount(0);expect(f.mutations).toEqual([]);expect(f.errors).toEqual([]);
});
test('evaluation does not silently fall back to HR when inherited Mentor is no longer authorized',async({page})=>{
 const grant={...enterpriseGrant,permissions:[...enterpriseGrant.permissions,'internship:enterprise:evaluate','t3:grade_visibility:manage']};
 const f=await fixture(page,{grants:[grant],assignments:[assignment('MENTOR')]});await page.goto('/workspace/internship/overview');await ready(page);await expect(nav(page).getByRole('button',{name:'Nhóm được giao',exact:true})).toBeVisible();
 f.data.navigationAssignments=[assignment('MENTOR')];
 f.data.assignments=[assignment(),{...assignment('MENTOR'),userId:'different-synthetic-viewer'}];
 await nav(page).getByRole('button',{name:'Đánh giá thực tập',exact:true}).click();await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue('');await expect(page.getByText('Cấu hình hiển thị kết quả',{exact:true})).toHaveCount(0);expect(f.mutations).toEqual([]);expect(f.errors).toEqual([]);
});

test('assignment sync: evaluation selects a working Mentor before visiting the workspace',async({page})=>{
 const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB]});await page.goto('/workspace/evaluations');await ready(page);
 const select=page.getByLabel('Phân công đánh giá',{exact:true});await expect(select.locator('option')).toHaveCount(3);await expect(select).toHaveValue('');
 await select.selectOption(mentorA.id);await mentorLayout(page);
 expect(await page.evaluate(key=>sessionStorage.getItem(key),'utbridora-internship:'+viewer)).toBe(mentorA.id);
 await nav(page).getByRole('button',{name:'Theo dõi thực tập',exact:true}).click();await expect(page.getByLabel('Phân công quản lý thực tập',{exact:true})).toHaveValue(mentorA.id);
 await nav(page).getByRole('button',{name:'Nhóm được giao',exact:true}).click();await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue(mentorA.id);await mentorLayout(page);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

test('assignment sync: tracking changes propagate to evaluation and survive reload and Back',async({page})=>{
 await rememberAssignment(page,mentorA.id);const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB]});await page.goto('/workspace/operations');await ready(page);
 const select=page.getByLabel('Phân công quản lý thực tập',{exact:true});await expect(select).toHaveValue(mentorA.id);await select.selectOption(mentorB.id);await mentorLayout(page);
 await nav(page).getByRole('button',{name:'Đánh giá thực tập',exact:true}).click();await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue(mentorB.id);
 await page.reload();await ready(page);await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue(mentorB.id);await mentorLayout(page);
 await page.goBack();await expect(page.getByLabel('Phân công quản lý thực tập',{exact:true})).toHaveValue(mentorB.id);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('assignment sync: an older remembered workspace cannot override the newly selected evaluation group',async({page})=>{
 await rememberAssignment(page,mentorB.id);const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB]});await page.goto('/workspace/evaluations');await ready(page);
 await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue(mentorB.id);await page.getByLabel('Phân công đánh giá',{exact:true}).selectOption(mentorA.id);await mentorLayout(page);
 // Recreate an old workspace preference, while the active shell selection remains A.
 await page.evaluate(({owner,id})=>sessionStorage.setItem('utbridora-internship:'+owner,id),{owner:viewer,id:mentorB.id});
 const contexts:string[]=[];page.on('request',r=>{if(new URL(r.url()).pathname==='/api/v1/t3/cohorts')contexts.push(r.headers()['x-context-assignment-id']);});
 await nav(page).getByRole('button',{name:'Nhóm được giao',exact:true}).click();await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue(mentorA.id);
 await expect.poll(()=>contexts.length).toBeGreaterThan(0);expect(contexts.every(id=>id===mentorA.id)).toBe(true);await mentorLayout(page);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

for(const module of ['evaluation','tracking','workspace'] as const)test('assignment sync: unsaved guard blocks scope changes in '+module,async({page})=>{
 await rememberAssignment(page,mentorA.id);const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB]});
 await page.goto(module==='evaluation'?'/workspace/evaluations':module==='tracking'?'/workspace/operations':'/workspace/internship/overview');await ready(page);await mentorLayout(page);
 const select=page.getByLabel(module==='evaluation'?'Phân công đánh giá':module==='tracking'?'Phân công quản lý thực tập':'Phân công đang làm việc',{exact:true});await expect(select).toHaveValue(mentorA.id);
 await page.evaluate(()=>{const guard=(event:Event)=>event.preventDefault();(window as unknown as {assignmentGuard:(event:Event)=>void}).assignmentGuard=guard;window.addEventListener('demand-before-leave',guard);});
 await select.selectOption(mentorB.id);await expect(select).toHaveValue(mentorA.id);expect(await page.evaluate(key=>sessionStorage.getItem(key),'utbridora-internship:'+viewer)).toBe(mentorA.id);
 await page.evaluate(()=>window.removeEventListener('demand-before-leave',(window as unknown as {assignmentGuard:(event:Event)=>void}).assignmentGuard));
 await select.selectOption(mentorB.id);await expect(select).toHaveValue(mentorB.id);await mentorLayout(page);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('assignment sync: overview school and term filters retain Mentor identity and explain the other scope',async({page})=>{
 await rememberAssignment(page,mentorA.id);const otherSchool='cccccccc-cccc-4ccc-8ccc-cccccccccccc',otherTerm='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB]});await page.goto('/enterprise/overview?o='+compactFixtureId(enterprise)+'&s='+compactFixtureId(otherSchool)+'&t='+compactFixtureId(otherTerm));await ready(page);
 await mentorLayout(page);const notice=page.getByRole('region',{name:'Phân công và bộ lọc tổng quan',exact:true});await expect(notice).toContainText('Bộ lọc này chỉ thay đổi số liệu tổng quan');
 expect(new URL(page.url()).searchParams.get('s')).toBe(compactFixtureId(otherSchool));await notice.getByRole('button',{name:'Về Nhóm được giao',exact:true}).click();
 await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue(mentorA.id);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('assignment sync: a different company never inherits the remembered Mentor profile',async({page})=>{
 await rememberAssignment(page,mentorA.id);const otherOrg='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 const f=await fixture(page,{grants:[mentorGrant,{...enterpriseGrant,organizationId:otherOrg}],assignments:[mentorA]});await page.goto('/enterprise/overview?o='+compactFixtureId(otherOrg));await ready(page);
 await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).not.toContainText('Mentor');await expect(nav(page).getByRole('button',{name:'Nhóm được giao',exact:true})).toHaveCount(0);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

for(const invalid of ['expired','other-owner','unknown'] as const)test('assignment sync: invalid remembered '+invalid+' does not select another assignment',async({page})=>{
 const invalidId=invalid==='unknown'?'ffffffff-ffff-4fff-8fff-ffffffffffff':mentorB.id;
 await rememberAssignment(page,invalidId);const stale=invalid==='expired'?{...mentorB,validUntil:'2020-01-01T00:00:00Z'}:{...mentorB,userId:'foreign-user'};
 const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,stale]});await page.goto('/workspace/evaluations');await ready(page);
 await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue('');await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText('Mentor');
 await page.getByLabel('Phân công đánh giá',{exact:true}).selectOption(mentorA.id);await mentorLayout(page);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('assignment sync: another viewer preference is ignored and delayed authority does not choose a random group',async({page})=>{
 await rememberAssignment(page,mentorA.id,'another-viewer');let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});
 const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB],holdAssignments:held});await page.goto('/workspace/evaluations');await expect(page.locator('.navigation-scope-status')).toContainText('Đang kiểm tra');
 release();await ready(page);await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue('');
 await page.getByLabel('Phân công đánh giá',{exact:true}).selectOption(mentorB.id);await mentorLayout(page);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('assignment sync: case-only evaluation never establishes a whole-group workspace',async({page})=>{
 const caseOnly={...mentorA,scope:{...mentorA.scope,caseId:studentCase.caseId}};const f=await fixture(page,{grants:[mentorGrant],assignments:[caseOnly]});await page.goto('/workspace/evaluations');await ready(page);
 const select=page.getByLabel('Phân công đánh giá',{exact:true});await expect(select).toHaveValue('');await select.selectOption(caseOnly.id);await expect(select).toHaveValue(caseOnly.id);
 await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).not.toContainText('Mentor');await expect(nav(page).getByRole('button',{name:'Nhóm được giao',exact:true})).toHaveCount(0);
 expect(await page.evaluate(key=>sessionStorage.getItem(key),'utbridora-internship:'+viewer)).toBeNull();expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
for(const profile of ['REPRESENTATIVE','HR','MENTOR'] as const)for(const width of [1440,768,390,320])test('enterprise account sections preserve navigation and keyboard '+profile+' '+width,async({page})=>{
 const f=await fixture(page,{grants:[enterpriseGrant],assignments:profile==='REPRESENTATIVE'?[]:[assignment(profile)],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});await page.setViewportSize({width,height:900});await page.goto('/tai-khoan');await ready(page);
 const expected=profile==='HR'?['Tổng quan HR','Tuyển chọn','Thực tập']:profile==='MENTOR'?['Nhóm được giao','Freelance','Theo dõi thực tập','Đánh giá thực tập']:['Tổng quan','Đối tác và hợp tác','Nhu cầu và tuyển chọn','Thực tập'];
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(expected);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();const menu=page.locator('.role-menu-popover');
 for(const [label,names]of [
  ['Tổ chức và phân quyền',['Quản lý quyền và phân công','Hồ sơ tổ chức của tôi','Vận hành tổ chức','Phân công thực tập']],
  ['Lời mời và đăng ký',['Đề nghị đại diện','Lời mời thành viên','Hồ sơ đăng ký tổ chức','Lời mời hướng dẫn']],
  ['Tiện ích và hỗ trợ',['Danh mục kỹ năng','Yêu cầu xem xét']],
 ] as const){const summary=menu.locator('summary').filter({hasText:label});await summary.focus();await page.keyboard.press('Enter');for(const name of names){const item=menu.getByRole('button',{name,exact:true});await expect(item).toHaveCount(1);await item.scrollIntoViewIfNeeded();await expect(item).toBeVisible();}}
 await menu.getByRole('button',{name:'Đăng xuất',exact:true}).scrollIntoViewIfNeeded();const bounds=await menu.boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width+1);expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(901);
 await page.screenshot({path:resolve(captures,profile+'_ACCOUNT_'+width+'.png')});await page.keyboard.press('Escape');await expect(menu).toHaveCount(0);await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toBeFocused();expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

const hrA=assignment('HR');
async function expandHRInternship(page:Page){const group=nav(page).getByRole('button',{name:'Thực tập',exact:true});if(await group.getAttribute('aria-expanded')!=='true')await group.click();}
const hrB={...hrA,id:'abababab-abab-4bab-8bab-abababababab',scope:{...hrA.scope,schoolOrgId:'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd'}};
async function hrLayout(page:Page){
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan HR','Tuyển chọn','Thực tập']);
 await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText('HR');
}
test('assignment sync HR: evaluation selects and shares the chosen HR school with tracking and overview',async({page})=>{
 const f=await fixture(page,{grants:[mentorGrant],assignments:[hrA,hrB]});await page.goto('/workspace/evaluations');await ready(page);
 const select=page.getByLabel('Phân công đánh giá',{exact:true});await expect(select.locator('option')).toHaveCount(3);await expect(select).toHaveValue('');
 await select.selectOption(hrB.id);await hrLayout(page);await expandHRInternship(page);await nav(page).getByRole('button',{name:'Quản lý thực tập',exact:true}).click();
 const tracking=page.getByLabel('Phân công quản lý thực tập',{exact:true});await expect(tracking).toHaveValue(hrB.id);await tracking.selectOption(hrA.id);await hrLayout(page);
 await nav(page).getByRole('button',{name:'Tổng quan HR',exact:true}).click();await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue(hrA.id);
 await page.reload();await ready(page);await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue(hrA.id);await hrLayout(page);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});
test('assignment sync HR: one valid HR initializes evaluation without first visiting overview',async({page})=>{
 const f=await fixture(page,{grants:[mentorGrant],assignments:[hrA]});await page.goto('/workspace/evaluations');await ready(page);await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue(hrA.id);await hrLayout(page);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('assignment sync HR: switching HR and Mentor updates both menus and the next module',async({page})=>{
 const f=await fixture(page,{grants:[mentorGrant],assignments:[hrA,mentorA]});await page.goto('/workspace/evaluations');await ready(page);
 await page.getByLabel('Phân công đánh giá',{exact:true}).selectOption(hrA.id);await hrLayout(page);
 await page.getByLabel('Phân công đánh giá',{exact:true}).selectOption(mentorA.id);await mentorLayout(page);await nav(page).getByRole('button',{name:'Theo dõi thực tập',exact:true}).click();
 const tracking=page.getByLabel('Phân công quản lý thực tập',{exact:true});await expect(tracking).toHaveValue(mentorA.id);await tracking.selectOption(hrA.id);await hrLayout(page);
 await expandHRInternship(page);await nav(page).getByRole('button',{name:'Quyền hiển thị kết quả',exact:true}).click();await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue(hrA.id);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('assignment sync HR: an expired saved HR never falls through to an active Mentor',async({page})=>{
 await rememberAssignment(page,hrA.id);const f=await fixture(page,{grants:[mentorGrant],assignments:[{...hrA,validUntil:'2020-01-01T00:00:00Z'},mentorA]});await page.goto('/workspace/evaluations');await ready(page);
 await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue('');await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText('Mentor');
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});
test('assignment sync HR: choosing no assignment remains explicit across reload',async({page})=>{
 await rememberAssignment(page,hrA.id);const f=await fixture(page,{grants:[mentorGrant],assignments:[hrA,hrB]});await page.goto('/workspace/evaluations');await ready(page);
 await page.getByLabel('Phân công đánh giá',{exact:true}).selectOption('');await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue('');await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText('HR');
 await page.reload();await ready(page);await expect(page.getByLabel('Phân công đánh giá',{exact:true})).toHaveValue('');expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('assignment sync: a stale shell rejects a newly granted group until both authority reads agree',async({page})=>{
 await rememberAssignment(page,mentorA.id);const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA]});await page.goto('/workspace/internship/overview');await ready(page);await mentorLayout(page);
 f.data.navigationAssignments=[mentorA];
 f.data.assignments=[mentorB];await nav(page).getByRole('button',{name:'Theo dõi thực tập',exact:true}).click();
 const select=page.getByLabel('Phân công quản lý thực tập',{exact:true});await expect(select.locator('option[value="'+mentorB.id+'"]').first()).toBeAttached();await expect(select).toHaveValue('');
 await select.selectOption(mentorB.id);await expect(select).toHaveValue('');await expect(page.getByRole('alert')).toContainText('chưa chuyển phân công làm việc');
 expect(await page.evaluate(key=>sessionStorage.getItem(key),'utbridora-internship:'+viewer)).toBe(mentorA.id);
 delete f.data.navigationAssignments;await page.reload();await ready(page);await expect(select).toHaveValue('');await select.selectOption(mentorB.id);await expect(select).toHaveValue(mentorB.id);await mentorLayout(page);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});


for(const kind of ['MENTOR','HR'] as const)test('entry profile: fresh homogeneous '+kind+' opens its selector without selecting a random scope',async({page})=>{
 const a=assignment(kind),b={...a,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',scope:{...a.scope,groupId:kind==='MENTOR'?'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb':null,termId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'}};
 const f=await fixture(page,{grants:[mentorGrant],assignments:[a,b]});const scoped:string[]=[];
 page.on('request',r=>{if(/\/t3\/(hr|mentor)\/dashboard|\/t3\/case-directory|\/t3\/cohorts|\/t3\/groups/.test(new URL(r.url()).pathname))scoped.push(new URL(r.url()).pathname);});
 await page.goto('/enterprise/overview');await ready(page);await expect(page).toHaveURL(/\/workspace\/internship\/overview$/);
 const select=page.getByLabel('Phân công đang làm việc',{exact:true});await expect(select).toBeEnabled();await expect(select).toHaveValue('');await expect(select.locator('option')).toHaveCount(3);
 await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText(kind==='MENTOR'?'Mentor':'HR');
 if(kind==='MENTOR')await mentorLayout(page);else await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan HR','Tuyển chọn','Thực tập']);
 expect(scoped).toEqual([]);await page.screenshot({path:resolve(captures,'FRESH_'+kind+'_SELECTOR.png'),fullPage:true});
 await select.selectOption(b.id);await expect(select).toHaveValue(b.id);await page.reload();await expect(select).toHaveValue(b.id);await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText(kind==='MENTOR'?'Mentor':'HR');
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

test('entry profile: homogeneous Mentor display never turns a pending assignment response into authority',async({page})=>{
 let release!:()=>void;const held=new Promise<void>(r=>{release=r;});const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB],holdAssignments:held});
 await page.goto('/enterprise/overview');await expect(page.locator('.navigation-scope-status')).toContainText('Đang kiểm tra');
 await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).not.toContainText('Mentor');await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveCount(0);
 release();await ready(page);await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toBeEnabled();await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toHaveValue('');expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

test('entry profile: explicit enterprise portal stays available after reload and workspace selection restores Mentor',async({page})=>{
 const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB]});await page.goto('/enterprise/overview');await ready(page);
 await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toBeEnabled();await page.getByLabel('Phân công đang làm việc',{exact:true}).selectOption(mentorA.id);await mentorLayout(page);
 const menu=await enterpriseMenuSection(page,'Chức năng khác được cấp quyền');await menu.getByRole('button',{name:'Khu vực doanh nghiệp',exact:true}).click();await expect(page).toHaveURL(/\/enterprise\/overview$/);await page.reload();await ready(page);
 await expect(page).toHaveURL(/\/enterprise\/overview$/);await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).not.toContainText('Mentor');
 await nav(page).getByRole('button',{name:'Thực tập',exact:true}).click();await nav(page).getByRole('button',{name:/Không gian thực tập/}).click();await expect(page.getByLabel('Phân công đang làm việc',{exact:true})).toBeEnabled();await page.getByLabel('Phân công đang làm việc',{exact:true}).selectOption(mentorB.id);await mentorLayout(page);
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});

test('entry profile: a representative with multiple Mentor duties retains enterprise landing until choosing a duty',async({page})=>{
 const f=await fixture(page,{grants:[mentorGrant],assignments:[mentorA,mentorB],mandates:[mandate('ENTERPRISE_PRIMARY',enterprise)]});await page.goto('/enterprise/overview');await ready(page);
 await expect(page).toHaveURL(/\/enterprise\/overview$/);await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).not.toContainText('Mentor');await expect(nav(page).getByRole('button',{name:'Tổng quan',exact:true})).toBeVisible();expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);
});

for(const role of ['SCHOOL','REPRESENTATIVE','HR','MENTOR','STUDENT'] as const)test('Freelance primary entry '+role,async({page})=>{
 const enterpriseRole=['REPRESENTATIVE','HR','MENTOR'].includes(role),kind=role==='HR'?'HR':'MENTOR';
 const f=await fixture(page,{grants:[role==='SCHOOL'?schoolGrant:role==='STUDENT'?studentGrant:mentorGrant],assignments:enterpriseRole&&role!=='REPRESENTATIVE'?[assignment(kind)]:[],mandates:role==='REPRESENTATIVE'?[mandate('ENTERPRISE_PRIMARY',enterprise)]:[]});
 await page.goto(role==='SCHOOL'?'/school/overview':role==='STUDENT'?'/tai-khoan':role==='REPRESENTATIVE'?'/enterprise/overview':'/workspace/internship/overview');await ready(page);
 const freelance=nav(page).getByRole('button',{name:'Freelance',exact:true});if(!await freelance.isVisible())await nav(page).locator('[aria-controls="workspace-group-opportunities"]').click();
 await expect(freelance).toBeVisible();await expect(nav(page)).not.toContainText('Thống kê ứng viên');
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();await expect(page.locator('.role-menu-popover').getByRole('button',{name:'Freelance',exact:true})).toHaveCount(0);await page.keyboard.press('Escape');
 await page.screenshot({path:resolve(captures,'FREELANCE_'+role+'.png'),fullPage:true});await freelance.click();await expect(page).toHaveURL(/\/freelance$/);expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
});
