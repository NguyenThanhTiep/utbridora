import {test,expect,type Page} from '@playwright/test';
const appId='10000000-0000-4000-8000-000000000001';
async function reviewFixture(page:Page,school=true,approved=false) {
  const commands:Record<string,unknown>[]=[];
  await page.route('**/api/v1/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/v1','');
    if(path==='/auth/me')return route.fulfill({json:{userId:'admin-ui',email:'admin@execution.example.test',displayName:'Admin kiểm thử',memberships:[{role:'ADMIN',organizationId:null}]}});
    if(path==='/auth/me/permissions')return route.fulfill({json:[{role:'ADMIN',organizationId:null,permissions:['organization:admin:review','organization:sensitive:propose','organization:mandate:admin:manage','school:mandate:admin:manage']}]});
    if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture-only'}});
    if(path.endsWith('/decision')){commands.push(route.request().postDataJSON());return route.fulfill({json:{id:appId}});}
    if(path==='/admin/sensitive-decisions'&&route.request().method()==='POST'){commands.push(route.request().postDataJSON());return route.fulfill({status:409,json:{errorCode:'REVIEW_SNAPSHOT_STALE',message:'Fixture giữ biểu mẫu để kiểm nội dung đề nghị'}});}
    if(path==='/admin/organization-mandates')return route.fulfill({json:{content:[{id:'mandate-ui',organizationId:'org-ui',subjectUserId:'owner-ui',kind:'SCHOOL_PRIMARY',state:'ACTIVE',version:1,effective:true,validFrom:'2026-12-01T00:00:00Z',validUntil:'2027-06-01T00:00:00Z',permissionCeiling:['enterprise_verification:school:review'],profileFieldCeiling:[],directPermissionCodes:[],directProfileReadFields:[],directScope:'NONE',directConfigured:false}],totalPages:1,totalElements:1}});
    if(path==='/admin/organizations/org-ui/lifecycle')return route.fulfill({json:{evidenceEvents:[{id:'evidence-ui',action:'ORG_MANDATE_GRANTED'}]}});
    if(path==='/admin/organization-applications/'+appId)return route.fulfill({json:{application:{id:appId,purpose:'NEW_ORGANIZATION',organizationType:school?'UNIVERSITY':'ENTERPRISE',ownerUserId:'owner-ui',nomineeUserId:null,targetOrganizationId:approved?'org-ui':null,version:1,submissionNo:1,state:approved?'APPROVED':'SUBMITTED',data:{registeredName:'Tổ chức kiểm thử quyền trực tiếp',identityKey:{namespace:'DEMO',code:'DEMO-UI'},address:'Địa chỉ mô phỏng',contactName:'Người đại diện',contactEmail:'owner@execution.example.test',contactPhone:'0900000014',representativeBasis:'Căn cứ demo',evidence:[],policyVersion:'ORG-DEMO-2'}},checks:[],internalNote:'',targetOrganizationVersion:null}});
    if(path==='/admin/organization-applications')return route.fulfill({json:{content:[],totalPages:0,totalElements:0,page:0,size:25}});
    return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
  });
  await page.setViewportSize({width:1440,height:1000});await page.goto('/admin/organization-applications/'+appId);
  if(!approved)await expect(page.getByRole('heading',{name:'Đại diện được tự làm những công việc nào?'})).toBeVisible();
  return commands;
}
test('school approval separates direct work from delegation and requires explicit term scope',async({page})=>{
  const commands=await reviewFixture(page);
  const direct=page.getByRole('region',{name:'Quyền đại diện được trực tiếp thực hiện'});
  await direct.getByLabel('Xét duyệt doanh nghiệp tại trường',{exact:true}).check();
  const delegated=page.getByRole('group',{name:'Giới hạn quyền được phân công cho cán bộ'});
  await expect(delegated.getByLabel('Xét duyệt doanh nghiệp tại trường',{exact:true})).not.toBeChecked();
  await page.getByLabel('Số / tham chiếu quyết định',{exact:true}).fill('DEMO-DIRECT-UI');
  await page.getByRole('button',{name:'Phê duyệt và cấp quyền',exact:true}).click();expect(commands).toHaveLength(0);
  await direct.getByLabel('Xác nhận phạm vi quyền trực tiếp',{exact:false}).check();
  await page.getByRole('button',{name:'Phê duyệt và cấp quyền',exact:true}).click();await expect.poll(()=>commands.length).toBe(1);
  const plan=commands[0].mandatePlan as Record<string,unknown>;expect(plan.directPermissionCodes).toEqual(['enterprise_verification:school:review']);expect(plan.directScope).toBe('ACTIVE_TERMS');expect(plan.schoolPermissionCeiling).toEqual([]);
  await direct.scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/primary-execution-school.png'});
  await expect(page.locator('body')).not.toHaveText(/TypeError/);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('existing representative direct supplement keeps staff ceiling and submits governed amendment only',async({page})=>{
  const commands=await reviewFixture(page,true,true);
  await page.getByRole('button',{name:'Mở quyền đại diện hiện hành',exact:true}).click();
  await page.getByRole('combobox',{name:/Hình thức điều chỉnh/}).selectOption('REPLACE');
  const direct=page.getByRole('region',{name:'Quyền đại diện được trực tiếp thực hiện'});await direct.getByLabel('Xét duyệt doanh nghiệp tại trường',{exact:true}).check();await direct.getByLabel('Xác nhận phạm vi quyền trực tiếp',{exact:false}).check();
  await page.getByRole('combobox',{name:/Căn cứ đã ghi nhận/}).selectOption('evidence-ui');await page.getByLabel('Tham chiếu quyết định',{exact:true}).fill('DEMO-EXISTING-DIRECT');await page.getByLabel('Lý do bổ sung',{exact:true}).fill('Đại diện kiêm nhiệm xét duyệt trong trường');
  await page.getByRole('button',{name:'Gửi đề nghị cho Admin thứ hai',exact:true}).click();await expect.poll(()=>commands.length).toBe(1);
  const plan=commands[0].plan as {action:string;payload:Record<string,unknown>};expect(plan.action).toBe('AMEND_MANDATE_PERMISSIONS');expect(plan.payload.permissionCodes).toEqual(['enterprise_verification:school:review']);expect(plan.payload.directPermissionCodes).toEqual(['enterprise_verification:school:review']);
});
test('enterprise direct choices preserve plan assignments and never imply delegation rights',async({page})=>{
  const commands=await reviewFixture(page,false);const direct=page.getByRole('region',{name:'Quyền đại diện được trực tiếp thực hiện'});
  await direct.getByLabel('Quản lý kế hoạch tuyển chọn',{exact:true}).check();
  await expect(direct.getByLabel('Phân công người thực hiện tuyển chọn',{exact:true})).toHaveCount(0);
  await expect(direct.getByText('Phỏng vấn ứng viên',{exact:true})).toHaveCount(0);
  await direct.getByLabel('Xác nhận phạm vi quyền trực tiếp',{exact:false}).check();await page.getByLabel('Số / tham chiếu quyết định',{exact:true}).fill('DEMO-ENTERPRISE-UI');
  await page.getByRole('button',{name:'Phê duyệt và cấp quyền',exact:true}).click();await expect.poll(()=>commands.length).toBe(1);
  const plan=commands[0].mandatePlan as Record<string,unknown>;expect(plan.directPermissionCodes).toEqual(['SCREENING_MANAGE']);expect(plan.enterprisePermissionCeiling).toEqual([]);expect(plan.directScope).toBe('ORGANIZATION');
});
test('direct permission search accepts Vietnamese without accents and preserves selected work',async({page})=>{
  await reviewFixture(page);const direct=page.getByRole('region',{name:'Quyền đại diện được trực tiếp thực hiện'});
  await direct.getByLabel('Nhập danh sách sinh viên',{exact:true}).check();await direct.getByLabel('Tìm quyền trực tiếp',{exact:true}).fill('xac minh');
  await expect(direct.getByLabel('Xét duyệt doanh nghiệp tại trường',{exact:true})).toBeVisible();await expect(direct.getByRole('status')).toContainText('Đã chọn 1 quyền trực tiếp');
  await direct.getByLabel('Tìm quyền trực tiếp',{exact:true}).fill('');await expect(direct.getByLabel('Nhập danh sách sinh viên',{exact:true})).toBeChecked();
  await expect(direct.getByLabel('Phân công cán bộ theo kỳ',{exact:true})).toHaveCount(0);
});
test('direct profile read requires its own field selection before sending approval',async({page})=>{
  const commands=await reviewFixture(page);const direct=page.getByRole('region',{name:'Quyền đại diện được trực tiếp thực hiện'});
  await direct.getByLabel('Đọc hồ sơ sinh viên trong phạm vi',{exact:true}).check();await direct.getByLabel('Xác nhận phạm vi quyền trực tiếp',{exact:false}).check();await page.getByLabel('Số / tham chiếu quyết định',{exact:true}).fill('DEMO-DIRECT-MASK');
  await page.getByRole('button',{name:'Phê duyệt và cấp quyền',exact:true}).click();expect(commands).toHaveLength(0);
  await direct.getByLabel('Email',{exact:true}).check();await page.getByRole('button',{name:'Phê duyệt và cấp quyền',exact:true}).click();await expect.poll(()=>commands.length).toBe(1);
  const plan=commands[0].mandatePlan as Record<string,unknown>;expect(plan.directProfileReadFields).toEqual(['email']);expect(plan.profileFieldCeiling).toEqual([]);
});
