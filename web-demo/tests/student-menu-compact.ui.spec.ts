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



const organizationWorkflows=[
 {label:'Đề nghị đại diện',path:'/onboarding/nominations'},
 {label:'Lời mời thành viên',path:'/onboarding/member-invitations'},
 {label:'Hồ sơ đăng ký tổ chức',path:'/onboarding'},
 {label:'Lời mời hướng dẫn',path:'/workspace/mentor-invitations'},
];
async function syntheticStudent(page:Page){
 const f=await student(page);
 await page.route('**/api/v1/**',async r=>{
  const path=new URL(r.request().url()).pathname.slice('/api/v1'.length);if(r.request().method()!=='GET')return r.fallback();
  if(['/organization-nominations/me','/organization-member-invitations/me','/organization-applications','/t3/mentor-invitations/me'].includes(path))f.reads.push(path);
  if(path==='/organization-nominations/me')return r.fulfill({json:paged([{applicationId:'abababab-abab-4bab-8bab-abababababab',organizationName:'Tổ chức minh họa',applicantDisplayName:'Người đề nghị thử',accepted:null,version:1}])});
  if(path==='/organization-member-invitations/me')return r.fulfill({json:paged([{id:'abababab-abab-4bab-8bab-abababababab',role:'ENTERPRISE',state:'PENDING',expiresAt:'2030-01-01T00:00:00Z',version:1}])});
  if(path==='/onboarding/status')return r.fulfill({json:{emailVerifiedForOnboarding:true}});
  if(path==='/organization-applications')return r.fulfill({json:paged([])});
  if(path==='/t3/mentor-invitations/me')return r.fulfill({json:paged([{invitationId:'abababab-abab-4bab-8bab-abababababab',state:'MEMBERSHIP_PENDING',version:1,groupIds:['88888888-8888-4888-8888-888888888888'],enterpriseOrgId:enterprise,termId:term,expiresAt:'2030-01-01T00:00:00Z'}])});
  return r.fallback();
 });return f;
}

test('compact student sidebar contains exactly four primary groups and retains Freelance',async({page})=>{
 const f=await syntheticStudent(page);await page.goto('/tai-khoan');await ready(page);
 await expect(nav(page).locator('.workspace-nav-toggle')).toHaveText(['Tổng quan','Hồ sơ của tôi','Cơ hội và ứng tuyển','Thực tập']);
 await nav(page).getByRole('button',{name:'Cơ hội và ứng tuyển',exact:true}).click();await expect(nav(page).getByRole('button',{name:'Freelance',exact:true})).toBeVisible();
 await clean(f,page,'COMPACT_LEFT');
});

test('student dropdown has four direct personal actions and collapsed help without duplicate organization links',async({page})=>{
 const f=await syntheticStudent(page);await page.goto('/tai-khoan');await ready(page);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 const menu=page.locator('.role-menu-popover');
 await expect(menu.locator('.role-menu-list > button')).toHaveText(['Tài khoản của tôi','Đổi mật khẩu','Quyền truy cập của tôi','Đăng xuất']);
 const help=menu.locator('details').filter({hasText:'Trợ giúp'});await expect(help).not.toHaveAttribute('open');
 for(const {label}of organizationWorkflows)await expect(menu.getByRole('button',{name:label,exact:true})).toHaveCount(0);
 await expect(menu.getByRole('button',{name:'Yêu cầu xem xét',exact:true})).toBeHidden();
 expect(f.reads.some(s=>/organization-nominations\/me|organization-member-invitations\/me|t3\/mentor-invitations\/me|organization-applications/.test(s))).toBe(false);
 await clean(f,page,'COMPACT_RIGHT');
});

test('student help exposes related case access only after explicit expansion',async({page})=>{
 const f=await syntheticStudent(page);await page.goto('/tai-khoan');await ready(page);await page.getByRole('button',{name:/Mở menu tài khoản/}).click();
 const menu=page.locator('.role-menu-popover');await menu.locator('summary').filter({hasText:'Trợ giúp'}).click();await expect(menu.getByRole('button',{name:'Yêu cầu xem xét',exact:true})).toBeVisible();
 await menu.getByRole('button',{name:'Yêu cầu xem xét',exact:true}).click();await expect(page).toHaveURL(/\/partners\/review-cases$/);await clean(f,page,'HELP_CASES');
});

for(const {label,path}of organizationWorkflows)test('account retains personal workflow '+label,async({page})=>{
 const f=await syntheticStudent(page);await page.goto('/tai-khoan');await ready(page);
 const links=page.locator('.account-personal-links');await expect(links).not.toHaveAttribute('open');await links.locator('summary').click();await expect(links.getByRole('button')).toHaveCount(4);
 await links.getByRole('button',{name:label,exact:true}).click();await expect(page).toHaveURL(path);
 if(label==='Đề nghị đại diện')await expect(page.getByRole('button',{name:'Tôi đồng ý nhận tư cách đại diện',exact:true})).toBeVisible();
 if(label==='Lời mời thành viên')await expect(page.getByRole('button',{name:'Nhận lời và tham gia tổ chức',exact:true})).toBeVisible();
 if(label==='Lời mời hướng dẫn')await expect(page.getByRole('button',{name:'Chấp thuận hướng dẫn',exact:true})).toBeVisible();
 await clean(f,page,'PERSONAL_'+organizationWorkflows.findIndex(x=>x.label===label));
});

test('standalone taxonomy remains read-only through its existing direct URL',async({page})=>{
 const f=await syntheticStudent(page);await page.goto('/danh-muc/ky-nang');await ready(page);
 await expect(page.locator('.taxonomy-node').filter({hasText:'Python'})).toBeVisible();await expect(nav(page)).not.toContainText('Danh mục kỹ năng');
 await expect(page.getByRole('button',{name:'Thêm kỹ năng',exact:true})).toHaveCount(0);await clean(f,page,'TAXONOMY_DIRECT');
});

test('switching away from student preserves enterprise organization account sections',async({page})=>{
 const f=await fixture(page,{grants:[studentGrant,enterpriseGrant]});await page.goto('/tong-quan');await ready(page);await chooseRole(page,'Doanh nghiệp');await ready(page);
 await page.getByRole('button',{name:/Mở menu tài khoản/}).click();const menu=page.locator('.role-menu-popover');await menu.locator('summary').filter({hasText:'Lời mời và đăng ký'}).click();
 for(const {label}of organizationWorkflows)await expect(menu.getByRole('button',{name:label,exact:true})).toBeVisible();await clean(f,page,'OTHER_ROLE_PRESERVED');
});
