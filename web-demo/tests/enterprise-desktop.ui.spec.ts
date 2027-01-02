import {test,expect,type Page} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ids} from './fixtures/internship';

const agreement='33333333-3333-4333-8333-333333333333',application='44444444-4444-4444-8444-444444444444',offer='55555555-5555-4555-8555-555555555555';
const terms={schoolId:ids.school,title:'Công cụ đối soát dữ liệu doanh nghiệp',scope:'Đối soát dữ liệu và tổng hợp kết quả có thể kiểm chứng.',deliverables:'Sản phẩm và tài liệu hướng dẫn',acceptanceCriteria:'Đạt các tình huống kiểm thử đã thỏa thuận',skills:['TypeScript','SQL'],capacity:3,referenceFee:'2500000',currency:'VND',applyFrom:'2026-12-01T00:00:00Z',applyUntil:'2026-12-20T00:00:00Z',workStart:'2026-12-21T00:00:00Z',dueAt:'2027-01-20T00:00:00Z'};
const row={id:application,projectId:ids.other,projectRevision:1,studentUserId:ids.user,state:'SELECTED_PENDING_CONFIRM',version:2,message:'Sẵn sàng thực hiện công việc theo phạm vi đã thống nhất.',sharedFields:['DISPLAY_NAME']};
async function setup(page:Page){
 await page.clock.setFixedTime(new Date('2026-12-10T08:00:00Z'));
 const requests:string[]=[];let revoked=false;
 await page.addInitScript(()=>{class Stream extends EventTarget{onopen=null;onerror=null;close(){}}Object.defineProperty(window,'EventSource',{value:Stream});});
 const messages=[
  {id:'parent',sequence:1,senderId:ids.other,senderLabel:'Người hướng dẫn',text:'Cần gửi bản tổng hợp trước 17 giờ thứ Sáu.',createdAt:'2026-12-09T08:00:00Z',fileIds:[],mentionUserIds:[],replyToMessageId:null},
  {id:'continued',sequence:2,senderId:ids.other,senderLabel:'Người hướng dẫn',text:'Nhớ đính kèm minh chứng và ghi rõ kết quả.',createdAt:'2026-12-09T08:01:00Z',fileIds:[],mentionUserIds:[],replyToMessageId:null},
  {id:'reply',sequence:3,senderId:ids.user,senderLabel:'Bạn',text:'Em đang hoàn thiện bản tổng hợp.',createdAt:'2026-12-09T08:02:00Z',fileIds:[],mentionUserIds:[],replyToMessageId:'parent'},
  {id:'orphan',sequence:4,senderId:ids.user,senderLabel:'Bạn',text:'Em sẽ kiểm lại nội dung được phân công.',createdAt:'2026-12-09T08:03:00Z',fileIds:[],mentionUserIds:[],replyToMessageId:'not-in-authorized-page'}];
 await page.route('**/api/v1/**',route=>{
  const url=new URL(route.request().url()),path=url.pathname.replace('/api/v1','');requests.push(path+url.search);
  const answer=(json:unknown,status=200,headers?:Record<string,string>)=>route.fulfill({json,status,headers});
  const pageOf=(content:unknown[],nextCursor:string|null=null)=>({content,nextCursor,totalElements:content.length,totalPages:1,number:0,page:0,size:25});
  if(path==='/auth/csrf')return answer({headerName:'X-CSRF-TOKEN',token:'synthetic'});
  if(path==='/notification-center/status')return answer({enabled:false,automaticEmail:false,digestMinutes:15});
  if(path.endsWith('/status'))return answer({enabled:true,available:true,features:[]});
  if(revoked&&path.startsWith('/collaboration/'))return answer({errorCode:'RESOURCE_NOT_FOUND'},404);
  if(path==='/collaboration/groups')return answer(pageOf([{id:ids.group,label:'Nhóm thực tập'}]));
  if(path==='/collaboration/conversations')return answer({id:ids.group,state:'OPEN',version:1,latestSequence:4,lastReadSequence:0,readCursorVersion:0,unreadCount:4,capabilities:['READ','SEND_TEXT','REPLY','MENTION']});
  if(path.endsWith('/messages'))return answer(pageOf(messages));
  if(path.endsWith('/members'))return answer(pageOf([{userId:ids.user,displayLabel:'Bạn',canMention:true},{userId:ids.other,displayLabel:'Người hướng dẫn',canMention:true}]));
  if(path==='/notifications')return answer(pageOf([]));
  if(path==='/notification-preferences')return answer({version:1,workspaceImportant:true,workspaceDigest:false});
  if(path==='/meetings')return answer(pageOf([]),200,{'X-Meeting-Organize':'false'});
  if(path==='/freelance/scopes')return answer({content:[{cooperationId:ids.other,enterpriseOrgId:ids.enterprise,schoolOrgId:ids.school,termId:ids.term,label:'Doanh nghiệp · Trường · Học kỳ'}],reviewScopes:[]});
  if(path==='/freelance/cancellation-queue')return answer({available:false,...pageOf([])});
  if(path==='/freelance/mail-deliveries')return answer({errorCode:'ACCESS_DENIED'},403);
  if(path==='/freelance/projects'||path==='/freelance/me/projects')return answer(pageOf([{id:ids.other,enterpriseOrgId:ids.enterprise,terms,revision:1,state:'PUBLISHED',version:1,capabilities:['MANAGE'],acceptedCount:1,pendingCount:1}]));
  if(path==='/freelance/me/applications')return answer(url.searchParams.has('cursor')?pageOf([row]):pageOf([],'page-two'));
  if(path==='/freelance/me/agreements')return answer(pageOf([{id:agreement,terms,state:'ACTIVE',version:1,latestDeliveryVersion:0}]));
  if(path==='/freelance/offers/'+offer)return answer({id:offer,applicationId:application,state:'PENDING',version:3,terms:{...terms,scope:'Offer gốc được liên kết'},confirmBy:'2026-12-20T00:00:00Z'});
  if(path.endsWith('/profile'))return answer({selectedFields:{DISPLAY_NAME:'Sinh viên chia sẻ tên'},fileIds:[]});
  if(path.endsWith('/offer'))return answer({offer:null});
  if(path.startsWith('/freelance/agreements/')&&!path.endsWith('/deliveries')&&!path.endsWith('/delivery-reviews')&&!path.endsWith('/cancellations'))return answer({id:agreement,terms,state:'ACTIVE',version:1,latestDeliveryVersion:0,capabilities:['READ','STUDENT','DELIVER','REQUEST_CANCEL','CHAT']});
  if(path==='/terms')return answer(pageOf([{termId:ids.term,schoolOrgId:ids.school,termCode:'HK-2026',startDate:'2026-11-01',endDate:'2027-01-31',status:'ACTIVE',version:1}]));
  if(path==='/t3/tasks')return answer(pageOf([{taskId:ids.other,title:'Tổng hợp kết quả thực tập và minh chứng',description:'Đối chiếu kết quả trong phạm vi được giao.',priority:'NORMAL',groupId:ids.group,dueAt:'2026-12-10T17:00:00Z',version:1,assignments:[{assignmentId:ids.other,caseId:ids.case,studentUserId:ids.user,state:'IN_PROGRESS',version:1,currentSubmissionId:null}]}]));
  if(path==='/t3/cases/'+ids.case)return answer({caseId:ids.case,schoolOrgId:ids.school,enterpriseOrgId:ids.enterprise,termId:ids.term,placementId:ids.other,state:'IN_PROGRESS',version:1});
  if(path.includes('result-visibility'))return answer({schoolOrgId:ids.school,termId:ids.term,scope:'SCHOOL_TERM',enabled:false,version:1});
  return answer(pageOf([]));
 });
 return {requests,revoke:()=>{revoked=true;}};
}
const url=(mode:string,extra='')=>'/tests/fixtures/enterprise-desktop.html?mode='+mode+extra;

for (const width of [390, 1440]) test(`internship group keeps the same tab styling across views at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  await page.goto(url('hr'));
  const tabs = page.getByRole('tablist', { name: 'Điều hướng nhóm thực tập' });
  const tabStyle = (name: string) => tabs.getByRole('tab', { name, exact: true }).evaluate(tab => {
    const style = getComputedStyle(tab);
    return [style.borderRadius, style.borderBottomWidth, style.backgroundColor, style.minHeight];
  });
  const barStyle = () => tabs.evaluate(bar => {
    const style = getComputedStyle(bar);
    return [style.borderRadius, style.padding, style.backgroundColor];
  });
  const reports = tabs.getByRole('tab', { name: 'Báo cáo', exact: true });
  await reports.click();
  await expect(reports).toHaveAttribute('aria-selected', 'true');
  const reportTab = await tabStyle('Báo cáo');
  const reportBar = await barStyle();
  for (const name of ['Trao đổi', 'Lịch họp']) {
    const tab = tabs.getByRole('tab', { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => tabStyle(name)).toEqual(reportTab);
    await expect.poll(barStyle).toEqual(reportBar);
  }
});

test('group weekly reports open one step at a time and return to the selected student', async ({page}) => {
 await page.setViewportSize({width:390,height:844});
 await setup(page);
 const studentName='Lý Gia Hương';
 const report={reportId:ids.other,caseId:ids.case,weekStart:'2026-11-30',revisionNo:1,version:1,
  state:'SUBMITTED',completedWork:'Tổng hợp số liệu tuần thực tập.',difficulties:'',nextPlan:'Kiểm tra số liệu.',evidenceFileIds:[],
  dueAt:'2026-12-07T16:59:59Z',submittedAt:'2026-12-05T00:00:00Z',lateFlag:false};
 let listReads=0,detailReads=0;
 await page.route('**/api/v1/t3/groups/*/members',route=>route.fulfill({json:{members:[{caseId:ids.case,studentName}]}}));
 await page.route('**/api/v1/t3/case-labels?*',route=>route.fulfill({json:[{
  caseId:ids.case,displayName:null,studentCode:null,enterpriseName:'Doanh nghiệp demo',termCode:'utb-synth-20261128-v1-2026-2027',state:'IN_PROGRESS',
 }]}));
 await page.route('**/api/v1/t3/reports?*',route=>{
  listReads++;
  return route.fulfill({json:{content:[report],number:0,page:0,totalPages:1}});
 });
 await page.route(`**/api/v1/t3/reports/${report.reportId}`,route=>{
  detailReads++;
  return route.fulfill({json:report});
 });
 await page.goto(url('hr'));
 await page.getByRole('tab',{name:'Báo cáo',exact:true}).click();
 const students=page.getByRole('region',{name:'Chọn sinh viên',exact:true});
 const weeks=page.getByRole('complementary',{name:'Chọn tuần báo cáo',exact:true});
 const detail=page.getByRole('region',{name:'Chi tiết báo cáo',exact:true});
 await expect(students.getByRole('button',{name:studentName,exact:true})).toBeVisible();
 await expect(weeks).toHaveCount(0);
 await expect(detail).toHaveCount(0);
 expect(listReads).toBe(0);
 await students.getByRole('button',{name:studentName,exact:true}).click();
 await expect(students).toHaveCount(0);
 await expect(weeks.getByRole('heading',{name:studentName,exact:true})).toBeFocused();
 await expect(weeks).toContainText(studentName);
 await expect(detail).toHaveCount(0);
 expect(detailReads).toBe(0);
 await weeks.getByRole('button',{name:/Tuần 30\/11\/2026/}).click();
 await expect(weeks).toHaveCount(0);
 await expect(detail.getByRole('heading',{name:studentName})).toBeFocused();
 await expect(detail).toContainText(report.completedWork);
 expect(detailReads).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await detail.getByRole('button',{name:'Danh sách tuần',exact:true}).click();
 await expect(weeks).toContainText(studentName);
 expect(listReads).toBe(1);
 await weeks.getByRole('button',{name:'Danh sách sinh viên',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Báo cáo tuần',exact:true})).toBeFocused();
 await expect(detail).toHaveCount(0);
});

test('mentor report picker uses a neutral label when the student name and code are unavailable', async ({page}) => {
 await setup(page);
 await page.route('**/api/v1/t3/case-labels?*',route=>route.fulfill({json:[{
  caseId:ids.case,displayName:null,studentCode:null,enterpriseName:'Doanh nghiệp demo',termCode:'utb-synth-20261128-v1-2026-2027',state:'IN_PROGRESS',
 }]}));
 await page.goto(url('mentor'));
 await Promise.all([
  page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/t3/case-labels')),
  page.getByRole('tab',{name:'Báo cáo',exact:true}).click(),
 ]);
 const picker=page.getByRole('region',{name:'Chọn sinh viên',exact:true});
 await expect(picker.getByRole('button',{name:'Sinh viên 1',exact:true})).toBeVisible();
 await expect(picker).not.toContainText(/Doanh nghiệp demo|utb-synth/);
 await expect(page.getByRole('link',{name:'Nhận xét báo cáo của nhiều sinh viên',exact:true})).toHaveAttribute('href','/workspace/operations');
});

test('agreement deep link resolves once and list refresh never changes the chosen workspace',async({page})=>{
 const api=await setup(page);await page.goto(url('freelance','&type=AGREEMENT&record='+agreement));
 await expect(page.getByRole('region',{name:'Thực hiện thỏa thuận công việc'})).toBeVisible();
 // The deep link opens a modal detail; the list behind it is reachable after closing it.
 await page.getByRole('button',{name:'Đóng chi tiết việc đã nhận',exact:true}).click();
 await page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Khám phá dự án/}).click();const before=api.requests.filter(p=>p==='/freelance/agreements/'+agreement).length;
 await page.getByRole('button',{name:'Tải lại',exact:true}).click();await expect(page.getByRole('button',{name:'Tải lại',exact:true})).toBeEnabled();
 await expect(page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Khám phá dự án/})).toHaveAttribute('aria-current','page');
 expect(api.requests.filter(p=>p==='/freelance/agreements/'+agreement)).toHaveLength(before);
});
test('offer deep link finds an authorized application on a later page and keeps the exact offer',async({page})=>{
 const api=await setup(page);await page.goto(url('freelance','&type=OFFER&record='+offer));
 await expect(page.locator('.fl-offer')).toContainText('Offer gốc được liên kết');
 expect(api.requests).toContain('/freelance/me/applications?cursor=page-two');
 expect(api.requests.some(p=>p.endsWith('/applications/'+application+'/offer'))).toBe(false);
 // Closing the modal detail ends the deep-link context; refreshing the list must still not fetch the latest offer.
 await page.getByRole('button',{name:'Đóng chi tiết đơn ứng tuyển',exact:true}).click();
 await page.getByRole('button',{name:'Tải lại',exact:true}).click();
 await expect(page.getByRole('button',{name:'Tải lại',exact:true})).toBeEnabled();
 expect(api.requests.some(p=>p.endsWith('/applications/'+application+'/offer'))).toBe(false);
 await page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Khám phá dự án/}).click();await page.getByRole('button',{name:'Tải lại',exact:true}).click();
 await expect(page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Khám phá dự án/})).toHaveAttribute('aria-current','page');
});
test('a late deep-link response cannot override a manual navigation choice',async({page})=>{
 await setup(page);let release!:()=>void;const wait=new Promise<void>(done=>{release=done;});
 await page.route('**/api/v1/freelance/agreements/'+agreement,async route=>{await wait;await route.fulfill({json:{id:agreement,terms,state:'ACTIVE',version:1,latestDeliveryVersion:0,capabilities:['READ']}});});
 await page.goto(url('freelance','&type=AGREEMENT&record='+agreement));
 await page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Dự án phụ trách/}).click();
 const response=page.waitForResponse(r=>r.url().endsWith('/freelance/agreements/'+agreement));release();await response;
 await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
 await expect(page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Dự án phụ trách/})).toHaveAttribute('aria-current','page');
 await expect(page.getByRole('region',{name:'Thực hiện thỏa thuận công việc'})).toHaveCount(0);
});
test('manager offer deep link opens the project management context using authorized project lists',async({page})=>{
 await setup(page);
 await page.route('**/api/v1/freelance/me/applications*',r=>r.fulfill({json:{content:[],nextCursor:null}}));
 await page.route('**/api/v1/freelance/projects/'+ids.other+'/applications*',r=>r.fulfill({json:{content:[{...row,studentUserId:ids.other}],nextCursor:null}}));
 await page.route('**/api/v1/freelance/projects/'+ids.other+'/draft',r=>r.fulfill({json:{id:ids.other,terms,state:'PUBLISHED',version:1,revision:1,capabilities:['MANAGE']}}));
 await page.goto(url('freelance','&type=OFFER&record='+offer));
 await expect(page.getByRole('navigation',{name:'Chức năng Freelance'}).getByRole('button',{name:/Dự án phụ trách/})).toHaveAttribute('aria-current','page');
 await expect(page.locator('.fl-offer')).toContainText('Offer gốc được liên kết');
 await expect(page.getByLabel('Lý do điều chỉnh / thu hồi',{exact:true})).toBeVisible();
});
test('a denied offer target never exposes an application snapshot or decision controls',async({page})=>{
 await setup(page);await page.route('**/api/v1/freelance/offers/'+offer,r=>r.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}}));
 await page.goto(url('freelance','&type=OFFER&record='+offer));
 await expect(page.getByText(/Quyền truy cập dữ liệu đã thay đổi/)).toBeVisible();
 await expect(page.locator('.fl-offer')).toHaveCount(0);await expect(page.getByText('Sinh viên chia sẻ tên',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Đồng ý tham gia',exact:true})).toHaveCount(0);
});
test('reply quotes authorized text, groups consecutive messages and uses neutral missing-context text',async({page})=>{
 const api=await setup(page);await page.goto(url('mentor'));await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();
 await expect(page.locator('.chat-reply-preview').first()).toContainText('Cần gửi bản tổng hợp');
 await expect(page.locator('.chat-reply-preview').last()).toContainText('không có trong phạm vi đang xem');
 await expect(page.locator('.chat-continuation')).toHaveCount(2);
 expect(api.requests.some(p=>p.includes('/messages/not-in-authorized-page'))).toBe(false);
 await page.getByRole('button',{name:'Phản hồi',exact:true}).first().click();await expect(page.locator('.chat-reply-active')).toContainText('Cần gửi bản tổng hợp');
 await page.getByLabel('Nội dung tin nhắn',{exact:true}).fill('Bản soạn được giữ khi đổi tab');
 await page.getByRole('tab',{name:'Nhiệm vụ',exact:true}).click();await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();
 await expect(page.getByLabel('Nội dung tin nhắn',{exact:true})).toHaveValue('Bản soạn được giữ khi đổi tab');
 api.revoke();await page.evaluate(()=>window.dispatchEvent(new Event('collaboration-updated')));
 await expect(page.locator('.chat-quote')).toHaveCount(0);await expect(page.getByLabel('Nội dung tin nhắn',{exact:true})).toHaveCount(0);
});
test('an unavailable embedded module explains its state without reading a private conversation',async({page})=>{
 const api=await setup(page);await page.route('**/api/v1/collaboration/status',r=>r.fulfill({json:{enabled:false}}));
 await page.goto(url('mentor'));await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();
 await expect(page.getByText('Trao đổi và lịch họp chưa khả dụng',{exact:true})).toBeVisible();
 expect(api.requests.some(p=>p.startsWith('/collaboration/conversations'))).toBe(false);
});
test('anonymous mention choices have distinct neutral roster labels and retain the authorized identity',async({page})=>{
 await setup(page);await page.route('**/api/v1/collaboration/conversations/*/members',r=>r.fulfill({json:{content:[{userId:ids.user,displayLabel:null,canMention:true},{userId:ids.other,displayLabel:null,canMention:true},{userId:ids.mentor,displayLabel:null,canMention:true}],nextCursor:null}}));
 await page.goto(url('mentor'));await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();await page.getByRole('button',{name:'Chèn @',exact:true}).click();
 const suggestions=page.getByRole('listbox',{name:'Gợi ý thành viên'});
 await expect(suggestions.getByRole('option',{name:/^Thành viên [0-9]+$/})).toHaveCount(2);
 await expect(suggestions).not.toContainText(ids.other);
 await suggestions.getByRole('option',{name:'Thành viên 2',exact:true}).click();
 await expect(page.getByLabel('Nội dung tin nhắn',{exact:true})).toHaveValue('@Thành viên 2 ');
 const sent=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith(`/conversations/${ids.group}/messages`));
 await page.getByRole('button',{name:'Gửi tin nhắn',exact:true}).click();
 expect((await sent).postDataJSON().mentionUserIds).toEqual([ids.other]);
});
test('agreement navigation preserves delivery draft and keyboard tab navigation',async({page})=>{
 await setup(page);await page.goto(url('freelance','&type=AGREEMENT&record='+agreement));
 await page.getByLabel('Liên kết sản phẩm',{exact:true}).fill('https://example.test/saved-draft');
 await page.getByLabel('Ghi chú bàn giao',{exact:true}).fill('Giữ nguyên khi xem điều khoản');
 await page.getByRole('tab',{name:'Điều khoản',exact:true}).click();await page.keyboard.press('Home');
 await expect(page.getByRole('tab',{name:'Bàn giao và nghiệm thu',exact:true})).toBeFocused();
 await expect(page.getByLabel('Liên kết sản phẩm',{exact:true})).toHaveValue('https://example.test/saved-draft');
 await expect(page.getByLabel('Ghi chú bàn giao',{exact:true})).toHaveValue('Giữ nguyên khi xem điều khoản');
});
test('screen sharing owns the main stage, remote audio attaches once and camera grid returns',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto(url('meeting'));await expect(page.getByRole('region',{name:'Màn hình đang chia sẻ'})).toBeVisible();
 const stage=await page.locator('.meeting-presentation').boundingBox(),strip=await page.locator('.meeting-participant-strip').boundingBox();
 expect(stage!.width).toBeGreaterThan(strip!.width);expect(strip!.x).toBeGreaterThanOrEqual(stage!.x+stage!.width);await expect(page.locator('audio')).toHaveCount(1);
 expect(await page.locator('.meeting-stage').innerText()).not.toContain(ids.other);
 await page.getByRole('button',{name:'Đổi trạng thái chia sẻ'}).click();await expect(page.locator('.meeting-presentation')).toHaveCount(0);await expect(page.locator('.meeting-participant')).toHaveCount(2);
});
test('a student calendar event opens its task in the visible work area',async({page})=>{
 await setup(page);
 const task={taskId:ids.other,groupId:ids.group,title:'Nhiệm vụ từ lịch',description:'Mở đúng công việc và bản nộp.',priority:'NORMAL',dueAt:'2026-12-10T10:00:00Z',version:1,assignments:[{assignmentId:ids.other,caseId:ids.case,studentUserId:ids.user,state:'IN_PROGRESS',version:1,currentSubmissionId:null}]};
 await page.route('**/api/v1/t3/calendar?*',r=>r.fulfill({json:{content:[{taskId:ids.other,assignmentId:ids.other,title:task.title,dueAt:task.dueAt,state:'IN_PROGRESS'}],page:0,totalPages:1}}));
 await page.route('**/api/v1/t3/tasks/'+ids.other,r=>r.fulfill({json:task}));
 await page.goto(url('student'));await page.getByRole('button',{name:'Lịch công việc',exact:true}).click();
 await page.getByLabel('Tháng',{exact:true}).fill('2026-12');await page.getByRole('grid',{name:'Lịch hạn công việc'}).getByRole('button',{name:/Nhiệm vụ từ lịch/}).click();
 await expect(page.getByRole('heading',{name:'Nhiệm vụ từ lịch',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Bảng nhiệm vụ',exact:true})).toHaveAttribute('aria-pressed','true');
});

test('student chat and meetings match HR and Mentor controls at desktop width', async ({page}) => {
 await page.setViewportSize({width:1440,height:900});
 await setup(page);
 async function measure(mode: 'hr' | 'mentor' | 'student') {
  await page.goto(url(mode,'&shell=1'));
  await page.getByRole('tab',{name:mode==='student'?'Trao đổi nhóm':'Trao đổi',exact:true}).click();
  const search=page.locator('.chat-header-search');
  await expect(search).toBeVisible();
  const layout = await search.evaluate(element => {
   const conversation = element.closest('.chat-conversation')!;
   const tabs = conversation.closest('.ws-views')!.querySelector('.ws-view-tabs')!;
   const chat = conversation.getBoundingClientRect();
   return {
    extraWidth: chat.width - tabs.getBoundingClientRect().width,
    bodyHeight: conversation.querySelector('.chat-main')!.getBoundingClientRect().height,
    composerGap: chat.bottom - conversation.querySelector('.chat-composer')!.getBoundingClientRect().bottom,
    fits: chat.left >= 0 && chat.right <= window.innerWidth,
   };
  });
  expect(layout.extraWidth).toBeGreaterThanOrEqual(23);
  expect(layout.bodyHeight).toBeGreaterThanOrEqual(596);
  expect(layout.composerGap).toBeGreaterThanOrEqual(0);
  expect(layout.composerGap).toBeLessThanOrEqual(14);
  expect(layout.fits).toBe(true);
  const chat=await search.evaluate(element=>{
   const composer=document.querySelector('.chat-compose-line > label')!;
   return {direction:getComputedStyle(element).flexDirection, searchHeight:element.getBoundingClientRect().height,
    searchMargin:getComputedStyle(element).marginTop, composerHeight:composer.getBoundingClientRect().height,
    composerMargin:getComputedStyle(composer).marginTop};
  });
  await page.getByRole('tab',{name:'Lịch họp',exact:true}).click();
  const dates=page.locator('.mt-toolbar');
  await expect(dates).toBeVisible();
  const meetings=await dates.evaluate(element=>[...element.querySelectorAll('label, input, button')].map(control=>({
   height:control.getBoundingClientRect().height,
   direction:getComputedStyle(control).flexDirection,
   margin:getComputedStyle(control).marginTop,
   background:getComputedStyle(control).backgroundColor,
  })));
  return {chat,meetings};
 }
 const hr=await measure('hr');
 expect(await measure('mentor')).toEqual(hr);
 expect(await measure('student')).toEqual(hr);
});

test('student chat and meetings use the group layout and preserve the chat draft between tabs', async ({page}) => {
 await page.setViewportSize({width:390,height:844});
 await setup(page);
 const meeting={id:ids.other,title:'Rà soát tiến độ thực tập',startsAt:'2026-12-14T03:00:00Z',endsAt:'2026-12-14T03:45:00Z',
  state:'SCHEDULED',scheduleVersion:1,version:1,hostUserId:ids.other,capabilities:['READ','RSVP']};
 await page.route('**/api/v1/meetings?*',route=>route.fulfill({json:{content:[meeting],nextCursor:null},headers:{'X-Meeting-Organize':'false'}}));
 await page.route(`**/api/v1/meetings/${meeting.id}`,route=>route.fulfill({json:meeting}));
 await page.route(`**/api/v1/meetings/${meeting.id}/participants`,route=>route.fulfill({json:[
  {userId:ids.other,role:'HOST',response:null,scheduleVersion:1,suggestedStartsAt:null,note:null},
  {userId:ids.user,role:'ATTENDEE',response:null,scheduleVersion:1,suggestedStartsAt:null,note:null},
 ]}));
 await page.goto(url('student'));
 await expect(page.locator('.student-task-content')).toBeVisible();
 await page.getByRole('tab',{name:'Trao đổi nhóm',exact:true}).click();
 await expect(page.locator('.student-task-content')).toBeHidden();
 await expect(page.locator('.chat-conversation-header').getByRole('heading',{name:'Nhóm thực tập'})).toBeVisible();
 await expect(page.getByRole('combobox',{name:'Nhóm trao đổi'})).toHaveCount(0);
 const input=page.getByRole('textbox',{name:'Nội dung tin nhắn'});
 await input.fill('Tin nhắn đang soạn của sinh viên');
 await page.getByRole('tab',{name:'Lịch họp',exact:true}).click();
 const schedule=page.getByRole('region',{name:'Lịch họp nhóm',exact:true});
 await expect(input).toBeHidden();
 await expect(schedule.getByRole('heading',{name:'Lịch họp nhóm'})).toBeVisible();
 await expect(schedule).toContainText('Nhóm thực tập');
 await expect(schedule.getByRole('button',{name:'Tải lại lịch'})).toBeVisible();
 await expect(schedule.getByRole('button',{name:/Tạo cuộc họp/})).toHaveCount(0);
 await schedule.getByRole('button',{name:/Rà soát tiến độ thực tập/}).click();
 const detail=schedule.getByRole('region',{name:'Chi tiết lịch họp'});
 await expect(detail.getByRole('button',{name:'Gửi phản hồi tham dự'})).toBeVisible();
 await detail.getByRole('button',{name:'Quay lại danh sách'}).click();
 await expect(schedule.getByRole('button',{name:/Rà soát tiến độ thực tập/})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('tab',{name:'Trao đổi nhóm',exact:true}).click();
 await expect(schedule).toBeHidden();
 await expect(input).toHaveValue('Tin nhắn đang soạn của sinh viên');
});
for(const [width,height] of [[1280,800],[1440,900],[1920,1080]])for(const mode of ['hr','mentor','student','chat','meeting','freelance','agreement','grades','closure'])test(`desktop ${mode} fits ${width}x${height}`,async({page})=>{
 await page.setViewportSize({width,height});await setup(page);
 await page.goto(url(mode==='chat'?'mentor':mode==='agreement'?'freelance':mode,mode==='agreement'?'&type=AGREEMENT&record='+agreement:''));
 if(mode==='chat')await page.getByRole('tab',{name:'Trao đổi',exact:true}).click();
 if(mode==='freelance'){await page.getByRole('button',{name:/Dự án phụ trách/}).click();await page.getByRole('button',{name:/Công cụ đối soát/}).click();}
 await expect(page.locator('h2').first()).toBeVisible();await page.evaluate(()=>document.fonts.ready);
 if(mode==='chat')await expect(page.locator('.chat-messages > .chat-message')).toHaveCount(4);
 if(mode==='agreement')await expect(page.getByRole('region',{name:'Thực hiện thỏa thuận công việc'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 const session=await page.context().newCDPSession(page),tree=await session.send('Accessibility.getFullAXTree');await session.detach();
 expect(tree.nodes.filter(n=>!n.ignored&&['button','textbox','combobox','checkbox','searchbox'].includes(String(n.role?.value))&&!String(n.name?.value||'').trim()).map(n=>n.role?.value)).toEqual([]);
 const root=resolve(process.env.WORKSPACE_SCREENSHOT_ROOT||'test-results/enterprise-desktop');await mkdir(root,{recursive:true});
 await page.screenshot({path:resolve(root,`${mode}-${width}x${height}.png`),fullPage:true});
});
