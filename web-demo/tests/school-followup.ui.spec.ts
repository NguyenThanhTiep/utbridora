import { test, expect, type Page } from '@playwright/test';
import { openWorkspacePage } from './helpers/workspace';

// HTTP fixtures verify exceptional UI outcomes. SchoolFollowUpManagementIT supplies real MySQL and Chromium evidence.
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1), school=id(2), enterprise=id(3), term=id(4), grant=id(5), preference=id(6), invitation=id(7), group=id(8);
const pageOf=(content:unknown[],page=0,total=content.length)=>({content,page,size:25,totalElements:total,totalPages:Math.ceil(total/25)});
async function identity(page:Page,role:string,permissions:string[]) {
  await page.route('**/api/v1/**',route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/v1','');
    const organizationId=role==='SCHOOL_STAFF'?school:enterprise;
    const json=path==='/auth/me'?{userId:actor,email:'synthetic@example.test',displayName:'UI Actor',memberships:[{role,organizationId}]}
      :path==='/auth/me/permissions'?[{role,organizationId,permissions}]
      :path==='/auth/csrf'?{headerName:'X-CSRF-TOKEN',token:'ui-fixture'}
      :path==='/cooperation/organizations'?[{id:school,name:'UI School',type:'UNIVERSITY'},{id:enterprise,name:'UI Enterprise',type:'ENTERPRISE'}]:undefined;
    return json===undefined?route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}}):route.fulfill({json});
  });
}

test('preference review reloads version after conflict, retries exact uncertain command, and clears PII on lost scope',async({page})=>{
  await identity(page,'SCHOOL_STAFF',['student:preference:school:review']);
  let version=1,reviewed=false,lost=false;
  const commands:{body:string|null;key:string|undefined}[]=[];
  const value=()=>({preferenceId:preference,studentUserId:actor,schoolOrgId:school,termId:term,opportunityId:id(9),intentVersion:1,version,status:reviewed?'REVIEWED':'SUBMITTED',message:'Private synthetic intent',createdAt:'2026-11-25T01:00:00Z',display:{fullName:'Nguyễn Minh Anh',studentCode:'SV001',opportunityTitle:'Thực tập phân tích dữ liệu'}});
  await page.route('**/api/v1/school/preferences**',route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    if(lost)return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
    if(path.endsWith('/scopes'))return route.fulfill({json:pageOf([{schoolOrgId:school,termId:term,termCode:'utb-synth-20261128-v1-2026-2027'}])});
    if(request.method()==='POST'){
      commands.push({body:request.postData(),key:request.headers()['idempotency-key']});
      if(commands.length===1){version=2;return route.fulfill({status:409,json:{errorCode:'VERSION_CONFLICT'}});}
      if(commands.length===2)return route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});
      reviewed=true;version=3;return route.fulfill({json:value()});
    }
    if(path.endsWith('/'+preference))return route.fulfill({json:value()});
    expect(request.headers()['x-organization-id']).toBe(school);
    expect(new URL(request.url()).searchParams.has('status')).toBe(false);
    const listPage = Number(new URL(request.url()).searchParams.get('page'));
    const entries = listPage === 0
      ? [value(), ...Array.from({ length: 24 }, (_, index) => ({ ...value(), preferenceId: id(100 + index), display: undefined }))]
      : [{ ...value(), preferenceId: id(124), display: undefined }];
    return route.fulfill({json:pageOf(entries, listPage, 26)});
  });
  await page.goto('/dang-nhap');await openWorkspacePage(page,'Rà soát nguyện vọng');
  await expect(page.getByLabel('Phạm vi rà soát nguyện vọng',{exact:true})).toHaveValue(school+':'+term);
  await expect(page.getByLabel('Trạng thái nguyện vọng',{exact:true})).toHaveValue('');
  await expect(page.getByText('Kỳ thực tập 2026–2027',{exact:true})).toBeVisible();
  const results = page.locator('.preference-review-results');
  const stage = page.locator('.app-page-stage');
  const topbar = page.locator('.topbar');
  const contextBar = page.locator('.preference-review-scope');
  await expect.poll(async () => {
    const frame = await stage.boundingBox(), context = await contextBar.boundingBox();
    return Math.max(Math.abs(frame!.x - context!.x), Math.abs(frame!.width - context!.width));
  }).toBeLessThan(2);
  expect((await contextBar.boundingBox())!.y).toBeGreaterThanOrEqual((await topbar.boundingBox())!.y+(await topbar.boundingBox())!.height);
  await expect.poll(async () => Math.abs((await results.boundingBox())!.width - (await stage.boundingBox())!.width)).toBeLessThan(2);
  const scrollFrame = results.getByRole('region', { name: 'Bảng nguyện vọng' });
  const namedRow = scrollFrame.getByRole('row').filter({ hasText: 'Nguyễn Minh Anh' });
  await expect(namedRow).toContainText('MSSV SV001');
  await expect(namedRow).toContainText('Thực tập phân tích dữ liệu');
  await expect(namedRow).not.toContainText('…00000001');
  const column = scrollFrame.getByRole('columnheader', { name: 'Ngày gửi' });
  const initialOffset = (await column.boundingBox())!.y - (await scrollFrame.boundingBox())!.y;
  await scrollFrame.evaluate(frame => { frame.scrollTop = 240; });
  await expect.poll(() => scrollFrame.evaluate(frame => frame.scrollTop)).toBeGreaterThan(0);
  expect(Math.abs((await column.boundingBox())!.y - (await scrollFrame.boundingBox())!.y - initialOffset)).toBeLessThan(2);
  await results.getByRole('button', { name: 'Trang sau' }).click();
  await expect(scrollFrame.getByRole('button', { name: 'Xem nguyện vọng' })).toHaveCount(1);
  await expect(scrollFrame.getByText('Sinh viên …00000001')).toBeVisible();
  await results.getByRole('button', { name: 'Trang trước' }).click();
  await expect(scrollFrame.getByRole('button', { name: 'Xem nguyện vọng' })).toHaveCount(25);
  const desktopViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  const resultTable = results.getByRole('table');
  await expect(resultTable).toBeVisible();
  await expect.poll(() => resultTable.evaluate(table => table.scrollWidth - table.clientWidth)).toBeLessThan(2);
  await page.setViewportSize(desktopViewport);
  await page.getByRole('button',{name:'Xem nguyện vọng',exact:true}).first().click();await page.getByLabel('Mã lý do rà soát',{exact:true}).fill('SCHOOL_REVIEWED');
  const details = page.getByRole('region', { name: 'Chi tiết nguyện vọng' });
  await expect(details.getByText('Nguyễn Minh Anh')).toBeVisible();
  await expect(details).not.toContainText('Mã và phiên bản');
  await expect(details).not.toContainText(preference);
  const confirm=page.getByRole('checkbox',{name:'Tôi xác nhận đã rà soát ý định này.',exact:true}),send=page.getByRole('button',{name:'Ghi nhận đã rà soát',exact:true});await confirm.check();await send.click();
  await expect(page.getByText('Nguyện vọng đã thay đổi. Hãy tải lại trước khi tiếp tục rà soát.',{exact:true})).toBeVisible();await expect(send).toBeDisabled();
  const reload = page.getByRole('dialog').getByRole('button', { name: 'Tải lại nguyện vọng', exact: true });
  await reload.click();await confirm.check();await send.click();
  await expect(page.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true})).toBeVisible();await expect(page.getByLabel('Phạm vi rà soát nguyện vọng',{exact:true})).toBeDisabled();await expect(page.getByLabel('Mã lý do rà soát',{exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true}).click();await expect(page.getByText('Đã ghi nhận rà soát nguyện vọng.',{exact:true})).toBeVisible();
  expect(commands[1]).toEqual(commands[2]);expect(commands[0].key).not.toBe(commands[1].key);expect(JSON.parse(commands[1].body!)).toEqual({expectedVersion:2,reasonCode:'SCHOOL_REVIEWED'});
  // Wait for the successful command's automatic refresh before simulating a later revocation.
  await expect(details.getByText('Đã rà soát', { exact: true })).toBeVisible();
  lost=true;await reload.click();await expect(page.getByText('Private synthetic intent',{exact:true})).toHaveCount(0);await expect(details).toHaveCount(0);
});

test('sent invitation pagination reads details, rejects stale revoke and preserves exact retry payload',async({page},testInfo)=>{
  await identity(page,'ENTERPRISE',['t3:mentor:invite','t3:mentors:manage','t3:workspace:read']);
  const assignment={id:grant,userId:actor,kind:'HR',active:true,validFrom:'2020-01-01T00:00:00Z',validUntil:'2099-01-01T00:00:00Z',scope:{schoolOrgId:school,enterpriseOrgId:enterprise,termId:term,groupId:null,caseId:null}};
  let version=1,state='ACCEPTED',detailFailure=false;const commands:{body:string|null;key:string|undefined}[]=[];
  const value=()=>({invitation:{invitationId:invitation,version,state,enterpriseOrgId:enterprise,termId:term,groupIds:[group],expiresAt:'2099-01-01T00:00:00Z'},email:'mentor@example.test',recipientUserId:id(10)});
  await page.route('**/api/v1/t3/**',route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname;
    if(path.endsWith('/context-assignments/me'))return route.fulfill({json:[assignment]});
    if(path.endsWith('/assignment-management/scopes')){
      expect(request.headers()['x-context-assignment-id']).toBeUndefined();
      return route.fulfill({json:pageOf([])});
    }
    expect(request.headers()['x-context-assignment-id']).toBe(grant);
    if(path.endsWith('/assignment-management/groups'))return route.fulfill({json:pageOf([{groupId:group,code:'utb-synth-20261128-v1-ENV-2',cohortCode:'UI',name:'Nhóm Quan trắc môi trường'}])});
    if(path.endsWith('/revoke')){
      commands.push({body:request.postData(),key:request.headers()['idempotency-key']});
      if(commands.length===1){version=2;return route.fulfill({status:409,json:{errorCode:'VERSION_CONFLICT'}});}
      if(commands.length===2)return route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}});
      version=3;state='REVOKED';return route.fulfill({json:value().invitation});
    }
    if(path.endsWith('/sent/'+invitation))return detailFailure?route.fulfill({status:503,json:{errorCode:'DEPENDENCY_UNAVAILABLE'}}):route.fulfill({json:value()});
    if(path.endsWith('/sent')){const p=Number(url.searchParams.get('page')||0);return route.fulfill({json:{...pageOf(p?[value()]:[],p,26),totalPages:2}});}
    return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
  });
  await page.goto('/dang-nhap');await openWorkspacePage(page,'Lời mời Mentor đã gửi');
  for(const width of [1440,1366,1280]){
    await page.setViewportSize({width,height:900});
    const scope=page.locator('.t3-sent-scope');await expect(scope).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect((await page.locator('.topbar').boundingBox())!.height).toBeLessThan(170);
    await scope.screenshot({path:testInfo.outputPath('mentor-scope-'+width+'.png'),animations:'disabled'});
  }
  await page.setViewportSize({width:1440,height:900});await page.getByLabel('Phân công HR quản lý lời mời',{exact:true}).selectOption(grant);await page.getByRole('button',{name:'Trang sau',exact:true}).click();
  const openDetail=page.getByRole('button',{name:'Chi tiết lời mời',exact:true});
  const detail=page.getByRole('dialog',{name:'Chi tiết lời mời',exact:true});
  await openDetail.click();await expect(detail).toContainText('mentor@example.test');
  expect(await detail.evaluate(node=>(node as HTMLDialogElement).matches(':modal'))).toBe(true);
  // The native stable scrollbar gutter can shift the available viewport center by 7.5px.
  await expect.poll(()=>detail.evaluate(node=>{const box=node.getBoundingClientRect();return Math.abs(box.x+box.width/2-document.documentElement.clientWidth/2);})).toBeLessThan(10);
  await expect.poll(()=>detail.evaluate(node=>{const box=node.getBoundingClientRect();return Math.abs(box.y+box.height/2-document.documentElement.clientHeight/2);})).toBeLessThan(3);
  await detail.screenshot({path:testInfo.outputPath('mentor-invitation-dialog-desktop.png'),animations:'disabled'});
  await page.keyboard.press('Escape');await expect(detail).toHaveCount(0);await expect(openDetail).toBeFocused();
  await openDetail.click();await detail.getByRole('button',{name:'Đóng',exact:true}).click();await expect(detail).toHaveCount(0);await expect(openDetail).toBeFocused();
  await openDetail.click();await page.mouse.click(5,5);await expect(detail).toHaveCount(0);await expect(openDetail).toBeFocused();
  detailFailure=true;await openDetail.click();await expect(detail.getByRole('button',{name:'Tải lại chi tiết',exact:true})).toBeVisible();
  detailFailure=false;await detail.getByRole('button',{name:'Tải lại chi tiết',exact:true}).click();await expect(detail).toContainText('mentor@example.test');
  await expect(detail).toContainText('Nhóm Quan trắc môi trường');
  await expect(detail).not.toContainText(/Phiên bản dữ liệu|utb-synth/);
  const reason=detail.getByRole('combobox',{name:'Lý do thu hồi',exact:true}),confirm=detail.getByRole('checkbox',{name:'Tôi xác nhận thu hồi lời mời.',exact:true}),send=detail.getByRole('button',{name:'Xác nhận thu hồi',exact:true});
  await expect(reason).toBeHidden();await detail.getByText('Thu hồi lời mời',{exact:true}).click();
  await reason.selectOption({label:'Đổi người hướng dẫn'});await confirm.check();await send.click();await expect(send).toBeDisabled();await expect(page.getByText('Lời mời vừa thay đổi. Tải lại trước khi thu hồi.',{exact:true})).toBeVisible();
  await detail.getByRole('button',{name:'Tải lại chi tiết',exact:true}).click();
  if(!await reason.isVisible())await detail.getByText('Thu hồi lời mời',{exact:true}).click();
  await reason.selectOption({label:'Đổi người hướng dẫn'});await confirm.check();await send.click();
  await expect(detail.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true})).toBeVisible();
  await expect(detail.getByRole('button',{name:'Đóng',exact:true})).toBeDisabled();await page.keyboard.press('Escape');await expect(detail).toBeVisible();
  await detail.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true}).click();
  await expect(page.getByText('Đã thu hồi lời mời.',{exact:true})).toBeVisible();expect(commands[1]).toEqual(commands[2]);expect(JSON.parse(commands[1].body!)).toEqual({expectedVersion:2,reasonCode:'MENTOR_CHANGED'});
  await expect(detail).toHaveCount(0);await openDetail.click();await detail.getByRole('button',{name:'Chuẩn bị gửi lại lời mời',exact:true}).click();
  await expect(detail).toHaveCount(0);await expect(page.getByLabel('Email Mentor được mời',{exact:true})).toHaveValue('mentor@example.test');expect(commands).toHaveLength(3);
  await page.setViewportSize({width:1280,height:900});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
