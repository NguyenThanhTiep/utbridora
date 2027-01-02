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
test('desktop notification term names are readable, wrap and preserve the selected scope',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const f=await fixture(page,'ENTERPRISE');
  const termId='44444444-4444-4444-8444-444444444444';
  const longTerm='Kỳ thực tập tốt nghiệp dành cho sinh viên chương trình liên kết doanh nghiệp và thực hành chuyên sâu năm học 2026–2027';
  await page.route('**/api/v1/notification-center/scopes',r=>r.fulfill({json:{organizations:[],terms:[
    {id:termId,name:'utb-synth-20261128-v1-2026-2027'},
    {id:'55555555-5555-4555-8555-555555555555',name:longTerm},
  ]}}));
  await page.goto('/workspace/evaluations');
  await page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true}).click();
  const hub=page.getByRole('dialog',{name:'Trung tâm thông báo'});
  const select=hub.getByRole('combobox',{name:'Kỳ thực tập',exact:true});
  await expect(select.getByRole('option',{name:'Kỳ thực tập 2026–2027',exact:true})).toHaveCount(1);
  const request=page.waitForRequest(r=>new URL(r.url()).pathname==='/api/v1/notification-center'&&new URL(r.url()).searchParams.get('termId')===termId);
  await select.selectOption(termId);
  await request;
  await expect(select).toHaveAttribute('title','Kỳ thực tập 2026–2027');
  await select.selectOption({label:longTerm});
  await select.click();
  const option=select.getByRole('option',{name:longTerm,exact:true});
  await expect(option).toBeVisible();
  for(const control of [select,option]){
    expect(await control.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
    const box=(await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(1440);
    expect(box.height).toBeGreaterThan(34);
  }
  await page.keyboard.press('Escape');
  expect(f.mutations).toEqual([]);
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

async function populatedInbox(page:Page,role:string) {
  const f=await fixture(page,role);
  const notices=Array.from({length:30},(_,i)=>({id:`88888888-8888-4888-8888-${String(i+1).padStart(12,'0')}`,
    category:'tasks',title:`Thông báo demo ${String(i+1).padStart(2,'0')}`,message:'Mở nội dung liên quan để kiểm tra và xử lý theo quyền hiện hành.',
    createdAt:'2026-12-14T01:00:00Z',readAt:null,version:1,available:true,schoolOrgId:org,enterpriseOrgId:null,termId:null,emailState:'SENT'}));
  await page.route('**/api/v1/notification-center/count',r=>r.fulfill({json:{unreadCount:30}}));
  await page.route('**/api/v1/notification-center?*',r=>{
    const params=new URL(r.request().url()).searchParams;
    const result=notices.filter(n=>!params.get('search')||n.title.includes(params.get('search')!));
    return r.fulfill({json:{content:params.has('cursor')?result.slice(25):result.slice(0,25),nextCursor:!params.has('cursor')&&result.length>25?'older-notices':null,unreadCount:30}});
  });
  const room='44444444-4444-4444-8444-444444444444';
  await page.addInitScript(()=>Object.defineProperty(window,'EventSource',{value:class {addEventListener(){}close(){}}}));
  await page.route('**/api/v1/collaboration/status',r=>r.fulfill({json:{enabled:true}}));
  await page.route('**/api/v1/collaboration/groups',r=>r.fulfill({json:{content:[{id:org,label:'Nhóm demo'}],nextCursor:null}}));
  await page.route('**/api/v1/collaboration/conversations?*',r=>r.fulfill({json:{id:room,state:'OPEN',version:1,latestSequence:0,lastReadSequence:0,readCursorVersion:0,unreadCount:0,capabilities:['READ']}}));
  await page.route(`**/api/v1/collaboration/conversations/${room}/members`,r=>r.fulfill({json:{content:[],nextCursor:null}}));
  await page.route(`**/api/v1/collaboration/conversations/${room}/messages`,r=>r.fulfill({json:{content:[],nextCursor:null}}));
  await page.route('**/api/v1/meetings/status',r=>r.fulfill({json:{enabled:false}}));
  return f;
}

for(const variant of [
  {mode:'bell',role:'ADMIN',width:1280,height:720},
  {mode:'bell',role:'SCHOOL_STAFF',width:1440,height:900},
  {mode:'bell',role:'ENTERPRISE',width:1920,height:1080},
  {mode:'student-bell',role:'STUDENT',width:1440,height:900},
  {mode:'student-bell',role:'STUDENT',width:1920,height:1080},
  {mode:'chat-tab',role:'ENTERPRISE',width:1280,height:800},
])test(`bounded notification results keep filters accessible in ${variant.mode} ${variant.role} at ${variant.width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width:variant.width,height:variant.height});
  const f=await populatedInbox(page,variant.role);
  const usesBell=variant.mode!=='chat-tab';
  if(usesBell){
    await page.goto(variant.mode==='student-bell'?'/thuc-tap/nhiem-vu':'/tai-khoan');
    await page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true}).click();
  }else{
    await page.goto('/trao-doi?ownerType=GROUP&ownerId='+org);
    await page.getByRole('button',{name:'Mở trao đổi',exact:true}).click();
    await page.getByRole('tab',{name:'Thông báo và email',exact:true}).click();
  }
  const hub=usesBell?page.getByRole('dialog',{name:'Trung tâm thông báo'}):page.locator('.unified-notification-center').filter({visible:true});
  const list=hub.getByRole('region',{name:'Danh sách thông báo',exact:true});
  await expect(list.locator('li')).toHaveCount(25);
  await expect(list).toHaveCSS('overflow-y','auto');
  expect(await list.evaluate(n=>n.scrollHeight>n.clientHeight+100&&n.clientHeight<=560)).toBe(true);
  if(usesBell)expect(await hub.evaluate(n=>n.scrollHeight<=n.clientHeight+1&&n.getBoundingClientRect().height<=innerHeight*.9+2)).toBe(true);
  await list.scrollIntoViewIfNeeded();await list.hover();
  const filters=hub.locator('.notification-hub-filters');
  // Native scrollIntoView and web fonts must settle before measuring wheel containment.
  await page.evaluate(()=>document.fonts.ready);
  await expect.poll(async()=>{const y=(await filters.boundingBox())!.y;await new Promise(resolve=>setTimeout(resolve,100));return Math.abs((await filters.boundingBox())!.y-y);}).toBeLessThan(0.1);
  const before=await filters.boundingBox();
  await page.mouse.wheel(0,500);
  await expect.poll(()=>list.evaluate(n=>n.scrollTop)).toBeGreaterThan(0);
  expect((await filters.boundingBox())!.y).toBeCloseTo(before!.y,0);
  await list.focus();await page.keyboard.press('End');
  await list.getByRole('button',{name:'Xem thông báo cũ hơn',exact:true}).click();
  await expect(list.locator('li')).toHaveCount(30);
  await expect(list.getByRole('button',{name:'Xem thông báo cũ hơn',exact:true})).toHaveCount(0);
  expect(await list.evaluate(n=>n.clientHeight<=560&&n.scrollHeight>n.clientHeight)).toBe(true);
  await list.evaluate(n=>{n.scrollTop=0;});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.screenshot({path:testInfo.outputPath(`${variant.mode}-${variant.width}.png`),fullPage:false});
  await hub.getByRole('searchbox',{name:'Tìm thông báo',exact:true}).fill('Thông báo demo 29');
  await expect(list.locator('li')).toHaveCount(1);
  await expect(list.getByRole('heading',{name:'Thông báo demo 29',exact:true})).toBeVisible();
  expect(f.mutations).toEqual([]);
  if(usesBell){
    await list.focus();await page.keyboard.press('Escape');await expect(hub).not.toBeVisible();
    await expect(page.getByRole('button',{name:'Mở trung tâm thông báo',exact:true})).toBeFocused();
  }
});
