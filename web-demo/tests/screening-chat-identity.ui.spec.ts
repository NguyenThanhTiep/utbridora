import { test, expect, type Page } from '@playwright/test';
const self='11111111-1111-4111-8111-111111111111', candidate='22222222-2222-4222-8222-222222222222', manager='33333333-3333-4333-8333-333333333333';
const room='44444444-4444-4444-8444-444444444444', message='55555555-5555-4555-8555-555555555555';
async function fixture(page:Page, named=true){
  let shared=named,allowed=true;const changes:string[]=[];
  await page.addInitScript(()=>{
    const streams:EventTarget[]=[];
    class Stream extends EventTarget{onopen=null;onerror=null;constructor(){super();streams.push(this);}close(){const i=streams.indexOf(this);if(i>=0)streams.splice(i,1);}}
    Object.defineProperty(window,'EventSource',{value:Stream});
    Object.defineProperty(window,'identityResync',{value:()=>streams.forEach(s=>s.dispatchEvent(new MessageEvent('RESYNC_REQUIRED',{data:'{}'})))});
  });
  await page.route('**/api/v1/**',async route=>{
    const request=route.request(),path=new URL(request.url()).pathname.replace('/api/v1','');
    if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'synthetic'}});
    if(path==='/collaboration/status')return route.fulfill({json:{enabled:true}});
    if(path==='/notification-center/status'||path==='/meetings/status')return route.fulfill({json:{enabled:false}});
    if(!allowed)return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
    const snapshot={id:room,state:'OPEN',version:1,latestSequence:1,lastReadSequence:1,readCursorVersion:1,unreadCount:0,capabilities:['READ','SEND_TEXT','REPLY','MENTION']};
    if(path==='/collaboration/conversations')return route.fulfill({json:snapshot});
    if(path.endsWith('/members'))return route.fulfill({json:{content:[
      {userId:self,displayLabel:'Lê Mai phụ trách',canMention:true,staffRoles:['SCREENING_INTERVIEWER','SCREENING_ASSESSOR']},
      {userId:candidate,displayLabel:shared?'Nguyễn An ứng viên':null,canMention:true,staffRoles:[]},
      {userId:manager,displayLabel:'Trần Minh quản lý',canMention:true,staffRoles:['SCREENING_MANAGER']}],nextCursor:null}});
    if(path.endsWith('/messages')){
      if(request.method()==='POST'){changes.push(request.postData()||'');return route.fulfill({status:201,json:{...request.postDataJSON(),id:message,sequence:2,senderId:self,senderLabel:'Lê Mai phụ trách',createdAt:new Date().toISOString()}});}
      return route.fulfill({json:{content:[{id:message,sequence:1,clientMessageId:message,senderId:candidate,senderLabel:shared?'Nguyễn An ứng viên':null,text:'Em đã chuẩn bị phỏng vấn',fileIds:[],createdAt:new Date().toISOString(),replyToMessageId:null,mentionUserIds:[],senderStaffRoles:[]}],nextCursor:null}});
    }
    if(path.endsWith('/read-cursor'))return route.fulfill({json:snapshot});
    if(path==='/notifications')return route.fulfill({json:{content:[],nextCursor:null}});
    return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
  });
  await page.goto('/tests/fixtures/collaboration.html?ownerType=SCREENING_CASE');
  await page.getByRole('button',{name:'Mở trao đổi',exact:true}).click();
  await expect(page.getByText('Em đã chuẩn bị phỏng vấn',{exact:true})).toBeVisible();
  return {changes,hideName:()=>{shared=false;},deny:()=>{allowed=false;}};
}
async function roster(page:Page){const list=page.getByRole('list',{name:'Danh sách thành viên trong cuộc trò chuyện'});if(!await list.isVisible())await page.getByRole('button',{name:'Thông tin cuộc trò chuyện',exact:true}).click();return list;}
test('consented student and current staff names appear with the right screening duties',async({page})=>{
  const f=await fixture(page);const list=await roster(page);
  await expect(list.getByText('Nguyễn An ứng viên',{exact:true})).toBeVisible();
  await expect(list.getByText('Trần Minh quản lý',{exact:true})).toBeVisible();
  await expect(list.getByText('Quản lý kế hoạch',{exact:true})).toBeVisible();
  await expect(list.getByText('Người phỏng vấn',{exact:true})).toBeVisible();await expect(list.getByText('Người chấm kết quả',{exact:true})).toBeVisible();
  await expect(page.locator('.chat-sender').getByText('Nguyễn An ứng viên',{exact:true})).toBeVisible();expect(f.changes).toHaveLength(0);
});
test('unshared student remains anonymous while staff retain scoped names',async({page})=>{
  await fixture(page,false);const list=await roster(page);await expect(list.getByText('Nguyễn An ứng viên')).toHaveCount(0);
  await expect(list.getByText('Thành viên 2',{exact:true})).toBeVisible();await expect(list.getByText('Trần Minh quản lý',{exact:true})).toBeVisible();
});
test('resync removes a formerly shared name from roster and existing messages',async({page})=>{
  const f=await fixture(page);await roster(page);await expect(page.locator('.chat-sender').getByText('Nguyễn An ứng viên',{exact:true})).toBeVisible();
  f.hideName();await page.evaluate(()=>(window as unknown as {identityResync:()=>void}).identityResync());
  await expect(page.getByText('Nguyễn An ứng viên',{exact:true})).toHaveCount(0);await expect(page.getByText('Em đã chuẩn bị phỏng vấn',{exact:true})).toBeVisible();expect(f.changes).toHaveLength(0);
});
test('mention chooser uses the current shared name rather than a stored message label',async({page})=>{
  await fixture(page);await page.getByRole('button',{name:'Chèn @',exact:true}).click();await expect(page.getByRole('option',{name:'Nguyễn An ứng viên',exact:true})).toBeVisible();
});
test('desktop chat with three duties has no horizontal page overflow',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});await fixture(page);await roster(page);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'D:/HKDN-TTTV-UTH/outputs/screening-chat-identity-20261213/CHAT_TUYEN_CHON_CO_TEN.png',fullPage:true});
});
