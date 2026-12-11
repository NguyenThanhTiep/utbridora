import {expect,test,type Page} from '@playwright/test';
const user='11111111-1111-4111-8111-111111111111',org='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
async function fixture(page:Page,role:string){
  let read=false,denied=false;const mutations:string[]=[];
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url()),path=url.pathname.replace('/api/v1','');
    if(path==='/auth/me')return route.fulfill({json:{userId:user,displayName:'Tài khoản kiểm thử',email:'fixture@example.test',memberships:[{role,organizationId:role==='ADMIN'?null:org}]}});
    if(path==='/auth/me/permissions')return route.fulfill({json:[{role,organizationId:role==='ADMIN'?null:org,permissions:['t3:workspace:read','student_profile:self:read','student_profile:self:write','cooperation:school:review','cooperation:enterprise:create']}]});
    if(path==='/auth/me/navigation-school-scopes')return route.fulfill({json:[]});
    if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture-csrf'}});
    if(path==='/notification-center/status')return route.fulfill({json:{enabled:true,automaticEmail:true,digestMinutes:15}});
    if(path==='/notification-center/count')return route.fulfill({json:{unreadCount:read?0:1}});
    if(path==='/notification-center/scopes')return route.fulfill({json:{organizations:[{id:org,name:'Tổ chức thử nghiệm'}],terms:[]}});
    if(path==='/notification-center')return route.fulfill({json:{content:((url.searchParams.get('state')==='unread'&&read)||(url.searchParams.get('state')==='read'&&!read)||url.searchParams.get('category')&&url.searchParams.get('category')!=='tasks')?[]:[{id,category:'tasks',title:'Nhiệm vụ cần xử lý',message:'Mở nhiệm vụ được phân công.',createdAt:'2026-12-10T01:00:00Z',readAt:read?'2026-12-10T02:00:00Z':null,version:read?2:1,available:!denied,schoolOrgId:org,enterpriseOrgId:null,termId:null}],nextCursor:null,unreadCount:read?0:1}});
    if(path.startsWith('/notification-center/')&&route.request().method()==='POST'){
      mutations.push(path);
      if(path.endsWith('/read')||path.endsWith('/read-all')){read=true;return route.fulfill({json:{unreadCount:0}});}
      if(path.endsWith('/open'))return denied?route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}}):route.fulfill({json:{href:'/tai-khoan'}});
    }
    if(path==='/cooperation/organizations')return route.fulfill({json:[{id:org,name:'Tổ chức thử nghiệm',type:role==='SCHOOL_STAFF'?'UNIVERSITY':'ENTERPRISE'}]});
    if(path==='/t3/context-assignments/me')return route.fulfill({json:[]});
    return route.fulfill({json:{content:[],page:0,size:100,totalElements:0,totalPages:0}});
  });
  return {mutations,revoke:()=>{denied=true;}};
}
for(const role of ['ADMIN','SCHOOL_STAFF','ENTERPRISE','STUDENT'])for(const width of [1440,390])test(`${role} has one common bell and persistent read state at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});const f=await fixture(page,role);await page.goto('/tai-khoan');
  const bell=page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true});await expect(bell).toHaveCount(1);await bell.click();const hub=page.getByRole('dialog',{name:'Trung tâm thông báo'});
  await expect(hub.getByText('Nhiệm vụ cần xử lý',{exact:true})).toBeVisible();await expect(hub.getByText(/Email công việc được gửi tự động/)).toBeVisible();
  await hub.getByRole('button',{name:'Đánh dấu đã đọc',exact:true}).click();await expect(hub.getByText('0 thông báo chưa đọc',{exact:true})).toBeVisible();
  await page.reload();await bell.click();await hub.getByRole('combobox',{name:'Trạng thái',exact:true}).selectOption('read');await expect(hub.getByText('Nhiệm vụ cần xử lý',{exact:true})).toBeVisible();
  await hub.getByRole('combobox',{name:'Loại thông báo',exact:true}).selectOption('meetings');await expect(hub.getByText('Chưa có thông báo phù hợp với bộ lọc.')).toBeVisible();
  expect(f.mutations.every(path=>path.startsWith('/notification-center/'))).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('open checks current access and keeps history after revocation',async({page})=>{
  const f=await fixture(page,'ENTERPRISE');await page.goto('/tai-khoan');await page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true}).click();
  f.revoke();await page.getByRole('dialog').getByRole('button',{name:'Mở nội dung',exact:true}).click();await expect(page.getByRole('dialog').getByText('Nội dung không còn được phép mở.')).toBeVisible();expect(f.mutations.filter(p=>p.endsWith('/read'))).toHaveLength(0);
});
test('opening a notification navigates without replaying or silently reading business work',async({page})=>{
  const f=await fixture(page,'STUDENT');await page.goto('/thuc-tap/cua-toi');await page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Mở nội dung',exact:true}).click();await expect(page).toHaveURL(/\/tai-khoan$/);expect(f.mutations).toEqual(['/notification-center/'+id+'/open']);
});
test('notification navigation respects an existing unsaved-work boundary',async({page})=>{
  await fixture(page,'STUDENT');await page.goto('/thuc-tap/cua-toi');await page.evaluate(()=>window.addEventListener('demand-before-leave',event=>event.preventDefault()));await page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Mở nội dung',exact:true}).click();await expect(page).toHaveURL(/\/thuc-tap\/cua-toi$/);await expect(page.getByRole('dialog')).toBeVisible();
});
test('a meeting deep link opens the selected calendar without automatically responding or entering the room',async({page})=>{
  const f=await fixture(page,'STUDENT'),room='44444444-4444-4444-8444-444444444444';
  await page.route('**/api/v1/**',route=>{
    const path=new URL(route.request().url()).pathname.replace('/api/v1','');
    if(path==='/collaboration/status')return route.fulfill({json:{enabled:true}});
    if(path==='/collaboration/conversations')return route.fulfill({json:{id:room,state:'OPEN',version:1,latestSequence:0,lastReadSequence:0,readCursorVersion:0,unreadCount:0,capabilities:['READ','SEND']}});
    if(path==='/collaboration/conversations/'+room+'/members')return route.fulfill({json:{content:[{userId:user,displayLabel:'Bạn',canMention:true}],nextCursor:null}});
    if(path==='/collaboration/conversations/'+room+'/messages')return route.fulfill({json:{content:[],nextCursor:null}});
    if(path==='/meetings/status')return route.fulfill({json:{enabled:true,features:['GROUP_CALENDAR','RSVP']}});
    if(path==='/meetings')return route.fulfill({json:{content:[],nextCursor:null}});
    if(path==='/meetings/'+id)return route.fulfill({json:{id,title:'Cuộc họp từ thông báo',startsAt:new Date(Date.now()+3600000).toISOString(),endsAt:new Date(Date.now()+7200000).toISOString(),state:'SCHEDULED',scheduleVersion:1,version:1,hostUserId:org,capabilities:['READ','RSVP']}});
    if(path==='/meetings/'+id+'/participants')return route.fulfill({json:[{userId:user,role:'ATTENDEE',response:null,scheduleVersion:1,suggestedStartsAt:null,note:null}]});
    return route.fallback();
  });
  await page.goto('/trao-doi?ownerType=GROUP&ownerId='+org+'#meeting='+id);await expect(page.getByRole('button',{name:'Gửi phản hồi tham dự',exact:true})).toBeVisible();await expect(page.getByText('Cuộc họp từ thông báo',{exact:true})).toBeVisible();expect(f.mutations).toHaveLength(0);
});
