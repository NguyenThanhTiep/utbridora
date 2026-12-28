import {test,expect,type Page} from '@playwright/test';
import {isSessionActivity} from './helpers/session-activity';
import type {ContextAssignment} from '../src/modules/internship/types';
const compactFixtureId=(id:string)=>Buffer.from(id.replaceAll('-',''),'hex').toString('base64url');
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const captures=resolve(process.env.NAVIGATION_CAPTURE_DIR||'test-results/navigation-captures');
test.beforeAll(()=>mkdirSync(captures,{recursive:true}));
const school='22222222-2222-4222-8222-222222222222',enterprise='33333333-3333-4333-8333-333333333333',term='44444444-4444-4444-8444-444444444444',viewer='55555555-5555-4555-8555-555555555555';
const permissions=['schoolRosterImport:manage','enterprise_verification:school:review','cooperation:school:review','matching:run:execute','matching:school:detail_read','t5:proposal:manage','placement:school:write','student_profile:self:read','t3:workspace:read','student:preference:school:review','school:delegation:manage','t3:coordinator:confirm','t3:hr:manage','t3:mentors:manage','t3:mentor:invite','t3:grades:publish','t3:result_policy:manage','cooperation:enterprise:create','taxonomy:skills:read','account:admin:status','membership:admin:write','organization:admin:review','organization:sensitive:confirm','organization:concern:review','audit:global:read'];
type Grant={role:string;organizationId:string|null;permissions:string[]};
const schoolGrant:Grant={role:'SCHOOL_STAFF',organizationId:school,permissions};
const enterpriseGrant:Grant={role:'ENTERPRISE',organizationId:enterprise,permissions};
const studentGrant:Grant={role:'STUDENT',organizationId:school,permissions:["account:self:password_change","account:self:read","file:download","file:upload","internship:student:submission_write","student_profile:self:read","student_profile:self:write","student:consent:self:manage","student:preference:self:manage","t3:comments:write","t3:workspace:read","taxonomy:skills:read"]};
const adminGrant:Grant={role:'ADMIN',organizationId:null,permissions};
const start='2026-01-01T00:00:00Z',end='2030-01-01T00:00:00Z';
const assignment=(kind:'HR'|'MENTOR'='HR',validUntil=end)=>({id:kind==='HR'?'66666666-6666-4666-8666-666666666666':'77777777-7777-4777-8777-777777777777',kind,userId:viewer,active:true,validFrom:start,validUntil,version:1,grantedBy:'synthetic',decisionRef:'SYNTHETIC-FIXTURE',scope:{enterpriseOrgId:enterprise,schoolOrgId:school,termId:term,groupId:kind==='MENTOR'?'88888888-8888-4888-8888-888888888888':null,caseId:null}});
const mandate=(kind:string,org:string)=>({id:org,organizationId:org,subjectUserId:viewer,kind,state:'ACTIVE',effective:true,version:1,validFrom:start,validUntil:end,permissionCeiling:['partner:directory:read','partner:profile:manage','partner:connection:manage'],profileFieldCeiling:[]});
const paged=(content:unknown[])=>({content,items:content,facets:[],page:0,number:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
const studentCase={caseId:'99999999-9999-4999-8999-999999999999',studentUserId:viewer,schoolOrgId:school,schoolName:'Trường kiểm thử',enterpriseOrgId:enterprise,enterpriseName:'Doanh nghiệp tiếp nhận',termId:term,termCode:'TEST',state:'WAITING_START',version:1};
type Fixture={assignmentError?:boolean;holdAssignments?:Promise<void>;grants:Grant[];assignments?:ContextAssignment[];mandates?:ReturnType<typeof mandate>[];mandateError?:boolean;schoolPermissions?:string[];capabilityError?:boolean;holdSchoolDelegations?:Promise<void>;cases?:typeof studentCase[];caseError?:boolean};
async function fixture(page:Page,data:Fixture){
 const errors:string[]=[],mutations:string[]=[],external:string[]=[],reads:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname!=='127.0.0.1'){external.push(url.origin);await route.abort();return;}
  if(!url.pathname.startsWith('/api/v1/')){await route.continue();return;}
  if(isSessionActivity(req)){await route.fulfill({json:{idleTimeoutSeconds:1800,lastActivityAt:new Date().toISOString()}});return;}
  if(req.method()!=='GET'){mutations.push(req.method()+' '+url.pathname);await route.fulfill({status:403,json:{errorCode:'FIXTURE_MUTATION_BLOCKED'}});return;}
  const path=url.pathname.slice('/api/v1'.length);reads.push(path);let body:unknown={...paged([]),nextCursor:null};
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
  else if(path==='/t3/context-assignments/me'){if(data.holdAssignments)await data.holdAssignments;if(data.assignmentError){await route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});return;}body=data.assignments??[];}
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
 return {data,errors,mutations,external,reads};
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



async function student(page:Page,{taxonomy=true,eligible=true}={}){
 const f=await fixture(page,{grants:[{...studentGrant,permissions:studentGrant.permissions.filter(p=>taxonomy||p!=='taxonomy:skills:read')}],cases:[studentCase]});
 await page.route('**/api/v1/**',async route=>{
  const path=new URL(route.request().url()).pathname.slice('/api/v1'.length);
  if(route.request().method()!=='GET')return route.fallback();
  const reply=(json:unknown,status=200)=>route.fulfill({json,status});
  if(path==='/partner-discovery/eligibility')return reply({eligible});
  if(path==='/permission-management/overview')return reply({received:[],issued:[],receivedTotal:0,issuedTotal:0,catalog:[],asOf:new Date().toISOString(),routes:[]});
  if(path==='/permission-management/grants')return reply(paged([]));
  if(path==='/permission-management/help')return reply({title:'Hướng dẫn',steps:[],notes:[]});
  if(path==='/taxonomy/categories')return reply(paged([{categoryCode:'GENERAL',name:'Kỹ năng chung',parentCategoryCode:null,status:'ACTIVE',version:1}]));
  if(path==='/taxonomy/skills')return reply({skills:paged([{skillCode:'PYTHON',name:'Python',categoryCode:'GENERAL',parentSkillCode:null,status:'ACTIVE',version:1}]),resolutions:[]});
  if(path==='/taxonomy/skills/PYTHON/aliases')return reply([]);
  if(path==='/screening/status')return reply({enabled:true,available:true});
  if(path==='/freelance/status')return reply({enabled:true});
  if(path==='/freelance/scopes')return reply({content:[],reviewScopes:[]});
  if(path==='/freelance/mail-deliveries')return reply({errorCode:'ACCESS_DENIED'},403);
  if(path==='/freelance/cancellation-queue')return reply({available:false,content:[],nextCursor:null});
  return route.fallback();
 });
 return f;
}
async function clean(f:Awaited<ReturnType<typeof student>>,page:Page,name:string){
 expect(f.errors).toEqual([]);expect(f.mutations).toEqual([]);expect(f.external).toEqual([]);
 await page.screenshot({path:resolve(captures,name+'.png'),fullPage:true});
}

test('student complete sidebar contains no staff or administrator-only destinations',async({page})=>{
 const f=await student(page);await page.goto('/tai-khoan');await ready(page);
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan','Hồ sơ của tôi','Cơ hội và ứng tuyển','Thực tập']);
 const labels:string[]=[];
 for(const group of ['Hồ sơ của tôi','Cơ hội và ứng tuyển','Thực tập']){
  await nav(page).getByRole('button',{name:group,exact:true}).click();
  labels.push(...await nav(page).locator('.workspace-nav-item').allTextContents());
 }
 expect(labels).toEqual(expect.arrayContaining(['Thông tin và kỹ năng','Năng lực','Cơ hội thực tập','Lời mời và nguyện vọng','Freelance','Tuyển chọn','Nhiệm vụ và sản phẩm','Báo cáo và đánh giá','Đánh giá thực tập']));
 for(const item of ['Phân công thực tập','Tài khoản và phân quyền','Xét duyệt tổ chức','Vận hành email','Quản lý thực tập','Duyệt hợp tác','Danh bạ đối tác','Hồ sơ tổ chức của tôi','Thống kê ứng viên'])expect(labels).not.toContain(item);
 await clean(f,page,'STUDENT_SIDEBAR');
});

test('self permission page hides management tabs and keeps received rights/help',async({page})=>{
 const f=await student(page);await page.goto('/workspace/permissions');await ready(page);
 await expect(page.getByRole('heading',{name:'Quyền truy cập của tôi',level:1,exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Quyền truy cập của tôi',level:2,exact:true})).toBeVisible();
 for(const name of ['Phân công tôi quản lý','Cấp quyền đúng nơi'])await expect(page.locator('.permission-tabs').getByRole('button',{name,exact:true})).toHaveCount(0);
 await expect(page.locator('.permission-summary-card')).toHaveCount(1);
 await expect(page.locator('.permission-tabs').getByRole('button',{name:'Quyền tôi được giao',exact:true})).toBeVisible();
 await page.locator('.permission-tabs').getByRole('button',{name:'Thiếu quyền: tìm nơi cấp',exact:true}).click();
 await expect(page.getByRole('button',{name:/Xác nhận điều chỉnh|Thu hồi phân công/})).toHaveCount(0);
 await clean(f,page,'PERMISSION_SELF_ONLY');
});

test('taxonomy reader cannot see editing controls',async({page})=>{
 const f=await student(page);await page.goto('/danh-muc/ky-nang');await ready(page);
 await expect(page.locator('.taxonomy-node').filter({hasText:'Python'})).toBeVisible();
 await page.locator('.taxonomy-node').filter({hasText:'Python'}).click();
 for(const name of ['Thêm danh mục','Thêm kỹ năng','Chỉnh sửa','Lưu thay đổi','Gỡ tên'])await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0);
 expect(f.reads).toContain('/taxonomy/editor-access');await clean(f,page,'TAXONOMY_READ_ONLY');
});

test('taxonomy entry is absent without read permission and direct route is blocked',async({page})=>{
 const f=await student(page,{taxonomy:false});await page.goto('/tai-khoan');await ready(page);
 await expect(nav(page).getByRole('button',{name:'Danh mục kỹ năng',exact:true})).toHaveCount(0);
 await page.goto('/danh-muc/ky-nang');await expect(page.getByText('Không có quyền truy cập',{exact:true})).toBeVisible();
 expect(f.reads.filter(p=>p.startsWith('/taxonomy/'))).toEqual([]);await clean(f,page,'TAXONOMY_NO_PERMISSION');
});

test('screening student has own cases and no plan/template authoring controls',async({page})=>{
 const f=await student(page);await page.goto('/tuyen-chon');await ready(page);
 await expect(page.getByRole('region',{name:'Tuyển chọn',exact:true}).getByRole('button',{name:'Hồ sơ của tôi',exact:true})).toBeVisible();
 await expect(page.getByText('Chưa có hồ sơ tuyển chọn của bạn.',{exact:true})).toBeVisible();
 for(const name of ['Kế hoạch tuyển chọn','Đề tự luận/thực hành','Tạo kế hoạch bằng AI','Tạo câu hỏi phỏng vấn bằng AI'])await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0);
 await clean(f,page,'SCREENING_STUDENT');
});

test('freelance student has own workflow and no enterprise/school/mail operation tabs',async({page})=>{
 const f=await student(page);await page.goto('/freelance');await ready(page);
 const tabs=page.getByRole('navigation',{name:'Chức năng Freelance',exact:true});
 await expect(tabs).toBeVisible();await expect(tabs.getByRole('button')).toContainText(['Khám phá dự án','Đơn của tôi','Đã nhận việc','Thông báo']);
 for(const name of ['Dự án phụ trách','Chờ trường duyệt','Giải quyết hủy','Theo dõi chất lượng','Vận hành email'])await expect(tabs.getByRole('button',{name,exact:false})).toHaveCount(0);
 await clean(f,page,'FREELANCE_STUDENT');
});

test('student account menu keeps rights/help while personal organization workflows stay in account',async({page})=>{
 const f=await student(page);await page.goto('/tai-khoan');await ready(page);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 const menu=page.locator('.role-menu-popover');
 for(const name of ['Đề nghị đại diện','Lời mời thành viên','Hồ sơ đăng ký tổ chức','Lời mời hướng dẫn'])await expect(menu.getByRole('button',{name,exact:true})).toHaveCount(0);
 await expect(menu.getByRole('button',{name:'Quyền truy cập của tôi',exact:true})).toBeVisible();await expect(menu.locator('summary').filter({hasText:'Trợ giúp'})).toBeVisible();
 await page.keyboard.press('Escape');const links=page.locator('.account-personal-links');await links.locator('summary').click();await expect(links.getByRole('button')).toHaveCount(4);await clean(f,page,'STUDENT_ACCOUNT');
});

test('unverified discovery has no student shortcut and does not expose the full directory',async({page})=>{
 const f=await student(page,{eligible:false});await page.goto('/tai-khoan');await ready(page);
 await expect(nav(page).getByRole('button',{name:'Đối tác và hợp tác',exact:true})).toHaveCount(0);await expect(nav(page).getByRole('button',{name:'Danh bạ đối tác',exact:true})).toHaveCount(0);await clean(f,page,'DISCOVERY_NOT_ELIGIBLE');
});

test('student direct admin account route is blocked before protected data is requested',async({page})=>{
 const f=await student(page);await page.goto('/admin/users');await ready(page);
 await expect(page.getByText('Không có quyền truy cập',{exact:true})).toBeVisible();
 expect(f.reads.some(p=>p.startsWith('/admin/'))).toBe(false);await clean(f,page,'ADMIN_ROUTE_BLOCKED');
});

for(const path of ['/workspace/evaluations','/thuc-tap/bao-cao-danh-gia'])test('unpublished student result stays hidden with no grading actions at '+path,async({page})=>{
 const f=await student(page);await page.goto(path);await ready(page);
 if(path.includes('bao-cao'))await page.getByRole('tab',{name:/Kết quả đánh giá/}).click();
 await expect.poll(()=>f.reads.filter(p=>p==='/t3/me/results').length).toBeGreaterThan(0);
 await expect(page.getByText('Tổng điểm (thang 100)',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:/Lưu điểm|Chấm điểm|Công bố điểm/})).toHaveCount(0);
 await expect(page.locator('input[type="number"]')).toHaveCount(0);
 await clean(f,page,path.includes('bao-cao')?'REPORT_RESULTS_HIDDEN':'EVALUATION_HIDDEN');
});

const permissionTabs=(page:Page)=>page.locator('.permission-tabs');
const overviewWith=(value:Record<string,unknown>)=>({received:[],issued:[],receivedTotal:0,issuedTotal:0,routes:[],catalog:[],asOf:new Date().toISOString(),...value});
const grantRoute={id:'authorized-test',title:'Phân công được cấp quyền thử',description:'Phạm vi giả lập được backend xác nhận',path:'/workspace/assignments',category:'Thực tập'};

test('manager with a grant route and zero existing grants keeps management entry points',async({page})=>{
 const f=await student(page);await page.route('**/api/v1/permission-management/overview',r=>r.fulfill({json:overviewWith({routes:[grantRoute]})}));
 await page.goto('/workspace/permissions');await ready(page);
 await expect(permissionTabs(page).getByRole('button',{name:'Phân công tôi quản lý',exact:true})).toBeVisible();
 await permissionTabs(page).getByRole('button',{name:'Cấp quyền đúng nơi',exact:true}).click();
 await expect(page.getByRole('link',{name:'Mở nơi cấp quyền',exact:true})).toHaveAttribute('href','/workspace/assignments');
 await clean(f,page,'MANAGER_NEW_GRANTS');
});

test('authorized issued history remains available without showing a new grant tab',async({page})=>{
 const f=await student(page);await page.route('**/api/v1/permission-management/overview',r=>r.fulfill({json:overviewWith({issuedTotal:1})}));
 await page.goto('/workspace/permissions');await ready(page);
 await permissionTabs(page).getByRole('button',{name:'Phân công tôi quản lý',exact:true}).click();
 await expect(permissionTabs(page).getByRole('button',{name:'Cấp quyền đúng nơi',exact:true})).toHaveCount(0);
 await expect(page.locator('.permission-summary-card')).toHaveCount(2);await clean(f,page,'ISSUED_READ_ONLY');
});

test('manager controls stay absent while server scope is pending and after a failed read',async({page})=>{
 const f=await student(page);let release!:()=>void;const held=new Promise<void>(r=>{release=r;});
 await page.route('**/api/v1/permission-management/overview',async r=>{await held;await r.fulfill({status:503,json:{errorCode:'AUTHORITY_SOURCE_UNAVAILABLE'}});});
 await page.goto('/workspace/permissions');await ready(page);
 for(const name of ['Phân công tôi quản lý','Cấp quyền đúng nơi'])await expect(permissionTabs(page).getByRole('button',{name,exact:true})).toHaveCount(0);
 release();await expect(page.getByText('Chưa xác minh được quyền hiện hành. Hãy tải lại; các thao tác quản lý đang tạm khóa.',{exact:true})).toBeVisible();
 await expect(page.locator('.permission-summary-card')).toHaveCount(0);await clean(f,page,'AUTHORITY_UNAVAILABLE');
});

test('scope loss closes management and selects received rights without reviving an old grant tab',async({page})=>{
 const f=await student(page);let allowed=true;
 await page.route('**/api/v1/permission-management/overview',r=>r.fulfill({json:overviewWith({routes:allowed?[grantRoute]:[]})}));
 await page.goto('/workspace/permissions');await ready(page);await permissionTabs(page).getByRole('button',{name:'Cấp quyền đúng nơi',exact:true}).click();
 allowed=false;await page.getByRole('button',{name:'Tải lại quyền',exact:true}).click();
 await expect(page.locator('.permission-summary-card')).toHaveCount(1);
 await expect(permissionTabs(page).getByRole('button',{name:'Cấp quyền đúng nơi',exact:true})).toHaveCount(0);
 await expect(permissionTabs(page).getByRole('button',{name:'Quyền tôi được giao',exact:true})).toHaveAttribute('aria-current','page');
 allowed=true;await page.getByRole('button',{name:'Tải lại quyền',exact:true}).click();
 await expect(permissionTabs(page).getByRole('button',{name:'Cấp quyền đúng nơi',exact:true})).toBeVisible();
 await expect(permissionTabs(page).getByRole('button',{name:'Quyền tôi được giao',exact:true})).toHaveAttribute('aria-current','page');await clean(f,page,'SCOPE_LOSS');
});

for(const width of [1440])test('student self entry moves to account and remains usable at '+width,async({page})=>{
 const f=await student(page);await page.setViewportSize({width,height:900});await page.goto('/tai-khoan');await ready(page);
 await expect(nav(page).getByRole('button',{name:'Tổ chức và phân quyền',exact:true})).toHaveCount(0);
 await expect(nav(page).getByRole('button',{name:'Quản lý quyền và phân công',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 await page.locator('.role-menu-popover').getByRole('button',{name:'Quyền truy cập của tôi',exact:true}).click();
 await expect(page).toHaveURL(/\/workspace\/permissions$/);
 await expect(page.getByRole('heading',{name:'Quyền truy cập của tôi',level:1,exact:true})).toBeVisible();
 await expect(page.locator('.permission-summary-card')).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await clean(f,page,'SELF_'+width);
});

test('mixed student and enterprise account retains its other working role and authorized manager controls',async({page})=>{
 const f=await student(page);
 const managerGrant={role:'ENTERPRISE',organizationId:enterprise,permissions:[]};
 await page.route('**/api/v1/auth/me',r=>r.fulfill({json:{userId:viewer,email:'synthetic@example.test',displayName:'Tài khoản minh họa',memberships:[{role:'STUDENT',organizationId:school},{role:'ENTERPRISE',organizationId:enterprise}]}}));
 await page.route('**/api/v1/auth/me/permissions',r=>r.fulfill({json:[studentGrant,managerGrant]}));
 await page.route('**/api/v1/permission-management/overview',r=>r.fulfill({json:overviewWith({routes:[grantRoute]})}));
 await page.goto('/tong-quan');await ready(page);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 await page.locator('.role-menu-popover').getByRole('button',{name:'Quyền truy cập của tôi',exact:true}).click();
 await expect(permissionTabs(page).getByRole('button',{name:'Cấp quyền đúng nơi',exact:true})).toBeVisible();
 await chooseRole(page,'Doanh nghiệp');await expect(page.getByRole('button',{name:/Mở menu tài khoản/})).toContainText('Doanh nghiệp');await clean(f,page,'MIXED_ROLES');
});
