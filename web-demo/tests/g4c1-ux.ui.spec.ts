import {test,expect,type Page} from '@playwright/test';
import {id,prepareG4c} from './fixtures/g4c-helper';
const fixture='/tests/fixtures/g4c-student.html?view=';
test('G4C1 UX03 drawer checklist layout keeps checkbox beside the step',async({page})=>{const p=await prepareG4c(page);await page.goto(fixture+'history');await page.getByRole('button',{name:'Chia nhỏ công việc bằng AI'}).click();await expect(page.getByRole('checkbox')).toHaveCount(5);const label=page.locator('.student-task-drawer .student-checklist label').first();await expect(label).toHaveCSS('display','flex');await expect(label.locator('input')).toHaveCSS('width','18px');const boxes=await label.evaluate(e=>{const input=e.querySelector('input')!.getBoundingClientRect(),text=e.querySelector('span')!.getBoundingClientRect();return {gap:text.left-input.right,vertical:Math.abs(text.top-input.top)};});expect(boxes.gap).toBeGreaterThanOrEqual(9.5);expect(boxes.vertical).toBeLessThanOrEqual(3);expect(p.writes).toEqual([]);});
async function weekly(page:Page,fields:Record<string,unknown>={}){
  const state=await prepareG4c(page);
  await page.route('**/ai-weekly-draft?*',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({caseId:id(3),suggestedWeekStart:'2026-12-21',mode:'local-db',eventCount:1,taskCount:1,dataComplete:true,completedWork:'Đã nộp phiên bản đầu tiên.',difficulties:'',nextPlan:'Theo dõi phản hồi của Mentor.',notice:'Hệ thống chưa đọc nội dung tệp/liên kết.',...fields})}));
  await page.goto(fixture+'weekly');await expect(page.locator('#swr-input-issue')).toBeVisible();return state;
}
test('G4C1-UX05 RED empty optional suggestion cannot erase manual difficulties',async({page})=>{
  const p=await weekly(page);await page.locator('#swr-input-issue').fill('Khó khăn do sinh viên tự nhập');
  await page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();
  await expect(page.getByRole('button',{name:'Áp dụng khó khăn',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Áp dụng tất cả phần hợp lệ'}).click();
  await expect(page.locator('#swr-input-issue')).toHaveValue('Khó khăn do sinh viên tự nhập');
  await expect(page.getByRole('status')).toContainText('2 trường');expect(p.writes).toEqual([]);
});

for(const [name,value] of [['null',null],['undefined',undefined],['whitespace','   \n '],['object',{}],['number',42]] as const)test('G4C1 UX05 '+name+' is not an applicable suggestion',async({page})=>{
  const p=await weekly(page,{difficulties:value,nextPlan:''});await page.locator('#swr-input-issue').fill('Giữ khó khăn tự nhập');await page.locator('#swr-input-plan').fill('Giữ kế hoạch tự nhập');
  await page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();await expect(page.getByRole('button',{name:'Áp dụng khó khăn',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Áp dụng tất cả phần hợp lệ'}).click();await expect(page.locator('#swr-input-issue')).toHaveValue('Giữ khó khăn tự nhập');await expect(page.locator('#swr-input-plan')).toHaveValue('Giữ kế hoạch tự nhập');await expect(page.getByRole('status')).toContainText('1 trường');expect(p.writes).toEqual([]);
});

for(const [name,now,dueAt,text] of [
  ['midnight','2026-12-22T16:30:00Z','2026-12-22T17:15:00Z','Còn 1 giờ'],
  ['one-hour-overdue','2026-12-22T10:00:00Z','2026-12-22T09:00:00Z','Quá hạn 1 giờ'],
  ['less-than-hour','2026-12-22T10:00:00Z','2026-12-22T09:30:00Z','Quá hạn dưới 1 giờ'],
  ['today','2026-12-22T10:00:00Z','2026-12-22T13:00:00Z','Hết hạn hôm nay · Còn 3 giờ'],
])test('G4C1 UX01 deadline boundary '+name,async({page})=>{await page.clock.setFixedTime(new Date(now));const p=await prepareG4c(page);await page.route('**/next-actions',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({caseId:id(3),source:'java',version:'synthetic',coverage:'Đúng hồ sơ mô phỏng',actions:[{key:'a',title:'Kiểm tra mốc thời gian',reason:'Tiếp tục công việc đã được giao',handler:'Sinh viên',missing:'',state:'IN_PROGRESS',dueAt,kind:'TASK',taskId:id(1),assignmentId:id(2),enabled:true,version:1}]})}));await page.goto(fixture+'priorities');await expect(page.getByText(text,{exact:true})).toBeVisible();await expect(page.getByText(/Quá hạn 0 ngày/)).toHaveCount(0);expect(p.llm).toBe(0);expect(p.writes).toEqual([]);});
test('G4C1 UX03 provider fallback during regeneration retains checked steps',async({page})=>{const p=await prepareG4c(page);await page.goto(fixture+'checklist');await page.getByRole('button',{name:'Chia nhỏ công việc bằng AI'}).click();await expect(page.getByRole('checkbox')).toHaveCount(5);await page.getByRole('checkbox').first().check();p.fallback();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Tạo lại checklist',exact:true}).click();await expect(page.getByText('Provider chưa trả được gợi ý mới.',{exact:false})).toBeVisible();await expect(page.getByRole('checkbox').first()).toBeChecked();await expect(page.getByRole('progressbar',{name:'Tiến độ tự kiểm tra cá nhân'})).toHaveJSProperty('value',20);expect(p.writes).toEqual([]);});
test('G4C1 UX05 identical values do not report a successful change',async({page})=>{const p=await weekly(page,{completedWork:'Nội dung trùng',nextPlan:''});await page.locator('#swr-input-work').fill('Nội dung trùng');await page.getByRole('button',{name:'Gợi ý báo cáo tuần'}).click();await expect(page.getByRole('button',{name:'Áp dụng việc đã làm',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Áp dụng tất cả phần hợp lệ'})).toBeDisabled();await expect(page.getByText('Không có thay đổi so với nội dung đang soạn')).toBeVisible();await expect(page.getByText(/Đã áp dụng \d+ trường/)).toHaveCount(0);expect(p.writes).toEqual([]);});
test('G4C1 UX05 empty week preserves a manual draft and supports deliberate suggestion edits',async({page})=>{
  const p=await weekly(page,{completedWork:'',difficulties:null,nextPlan:' \n ',eventCount:0,taskCount:0});await page.locator('#swr-input-issue').fill('Khó khăn riêng');await page.locator('#swr-input-work').fill('Công việc tự ghi nhận');await page.getByRole('button',{name:'Gợi ý báo cáo tuần'}).click();
  await expect(page.getByText('Chưa có hoạt động được ghi nhận trong tuần này.',{exact:true})).toBeVisible();await page.getByText('Bổ sung gợi ý thủ công',{exact:true}).click();await page.getByRole('textbox',{name:'Gợi ý · Khó khăn',exact:true}).fill('Nội dung do sinh viên chủ động bổ sung');await page.getByRole('button',{name:'Áp dụng khó khăn',exact:true}).click();await expect(page.locator('#swr-input-issue')).toHaveValue('Nội dung do sinh viên chủ động bổ sung');await expect(page.locator('#swr-input-work')).toHaveValue('Công việc tự ghi nhận');await page.getByRole('button',{name:'Hủy gợi ý',exact:true}).click();await expect(page.locator('#swr-input-work')).toHaveValue('Công việc tự ghi nhận');expect(p.writes).toEqual([]);
});
test('G4C1 UX05 revocation before apply never writes a report',async({page})=>{const p=await weekly(page);await page.getByRole('button',{name:'Gợi ý báo cáo tuần'}).click();await expect(page.getByRole('table')).toBeVisible();await page.route('**/ai-weekly-draft?*',route=>route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({errorCode:'ACCESS_DENIED',message:'Denied'})}));await page.getByRole('button',{name:'Áp dụng việc đã làm',exact:true}).click();await expect(page.getByText('Quyền hoặc phiên làm việc đã thay đổi. Đã đóng dữ liệu cũ.')).toBeVisible();expect(p.writes).toEqual([]);});

for(const count of [0,1,3,4,10,21,101])test(`G4C1 UX02 ${count} targets have explicit expandable coverage`,async({page})=>{
  const p=await prepareG4c(page);const actions=Array.from({length:count},(_,i)=>({key:'a'+i,title:`Nhiệm vụ ${i+1} với tên dài để kiểm tra xuống dòng và khả năng truy cập`,reason:'Đây là lý do dài đã được bộ xử lý nội bộ xác minh trong phạm vi hồ sơ. '.repeat(2),handler:'Sinh viên',missing:'',state:'IN_PROGRESS',dueAt:'2026-12-26T10:00:00Z',kind:'TASK',taskId:id(i+100),assignmentId:id(i+300),submissionId:null,reportId:null,weekStart:null,enabled:true,version:1}));
  await page.route('**/next-actions',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({caseId:id(3),source:'java',version:'fixture',actions,coverage:'Đã kiểm tra đủ các trang công việc được phép của hồ sơ đang chọn.'})}));await page.goto(fixture+'priorities');
  const rows=page.getByRole('list',{name:'Công việc cần chú ý'}).getByRole('listitem');if(!count){await expect(page.getByText('Chưa có công việc cần bạn xử lý trong hồ sơ này.')).toBeVisible();}else{await expect(rows).toHaveCount(Math.min(3,count));if(count>3){await page.getByRole('button',{name:'Xem thêm công việc',exact:true}).click();await expect(rows).toHaveCount(count);await page.getByRole('button',{name:'Thu gọn công việc',exact:true}).scrollIntoViewIfNeeded();await page.getByRole('button',{name:'Thu gọn công việc',exact:true}).click();await expect(rows).toHaveCount(3);}await expect(page.getByText(`Hiển thị ${Math.min(3,count)} trong ${count} gợi ý cần chú ý được trả về.`)).toBeVisible();}expect(p.llm).toBe(0);expect(p.writes).toEqual([]);
});
for(const timezoneId of ['America/Los_Angeles','Asia/Tokyo'])test('G4C1 UX01/07 Vietnam deadline is independent of '+timezoneId,async({browser})=>{
  const context=await browser.newContext({baseURL:test.info().project.use.baseURL,timezoneId,viewport:{width:1366,height:768}}),page=await context.newPage();try{await page.clock.setFixedTime(new Date('2026-12-22T10:00:00Z'));const p=await prepareG4c(page);await page.goto(fixture+'priorities');await expect(page.getByText('Quá hạn 2 ngày',{exact:true})).toBeVisible();await expect(page.getByText('Hạn hoàn thành: 20/12/2026 · 17:00:00',{exact:true})).toBeVisible();const waiting=page.getByRole('region',{name:'Đang chờ phản hồi'});await expect(waiting.getByText('Chờ Mentor nhận xét',{exact:true})).toBeVisible();await expect(waiting.locator('.is-overdue')).toHaveCount(0);expect(p.llm).toBe(0);expect(p.writes).toEqual([]);}finally{await context.close();}
});
test('G4C1 UX03 personal progress, keyboard, regeneration confirmation and failed request retain data',async({page})=>{
  const p=await prepareG4c(page);await page.goto(fixture+'checklist');await page.getByRole('button',{name:'Chia nhỏ công việc bằng AI'}).click();const progress=page.getByRole('progressbar',{name:'Tiến độ tự kiểm tra cá nhân'});await expect(progress).toHaveJSProperty('value',0);
  await page.getByRole('checkbox').first().focus();await page.keyboard.press('Space');await page.getByRole('checkbox').nth(1).check();await expect(progress).toHaveJSProperty('value',40);
  page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Tạo lại checklist',exact:true}).click();expect(p.llm).toBe(1);await expect(page.getByRole('checkbox').first()).toBeChecked();
  await page.route('**/checklist-draft',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({errorCode:'UNAVAILABLE',message:'Unavailable'})}),{times:1});page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Tạo lại checklist',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Nội dung hiện tại được giữ');await expect(progress).toHaveJSProperty('value',40);
  await page.getByRole('button',{name:'Thu gọn checklist'}).click();await page.getByRole('button',{name:'Xem lại checklist'}).click();await expect(page.getByRole('checkbox').nth(1)).toBeChecked();for(const box of await page.getByRole('checkbox').all())await box.check();await expect(progress).toHaveJSProperty('value',100);await expect(page.getByText('Bạn đã tự kiểm tra đầy đủ các bước.',{exact:false})).toBeVisible();await page.getByRole('checkbox').last().uncheck();await expect(progress).toHaveJSProperty('value',80);expect(p.writes).toEqual([]);
});
for(const state of ['NEW','IN_PROGRESS','REVISION_REQUIRED'])test('G4C1 UX03 prepare submission respects canonical '+state,async({page})=>{
  const p=await prepareG4c(page);await page.route('**/api/v1/t3/tasks/'+id(1),route=>route.fulfill({contentType:'application/json',body:JSON.stringify({taskId:id(1),groupId:id(7),title:'API quản lý sản phẩm',description:'Đọc yêu cầu API',version:1,dueAt:'2026-12-26T10:00:00Z',priority:'NORMAL',lateAllowed:true,assignments:[{assignmentId:id(2),caseId:id(3),studentUserId:id(4),state,version:2,currentSubmissionId:null}]})}));await page.goto(fixture+'history');await page.getByRole('button',{name:'Chia nhỏ công việc bằng AI'}).click();await expect(page.getByRole('checkbox')).toHaveCount(5);for(const box of await page.getByRole('checkbox').all())await box.check();
  if(state==='IN_PROGRESS'){await page.getByRole('button',{name:'Chuẩn bị nộp bài',exact:true}).click();await expect(page.getByRole('form',{name:'Chuẩn bị bài nộp'})).toBeFocused();await expect(page.getByRole('button',{name:'Gửi bài nộp',exact:true})).toBeVisible();}else{await expect(page.getByRole('button',{name:'Chuẩn bị nộp bài',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:state==='NEW'?'Bắt đầu làm':'Bắt đầu bản sửa',exact:true})).toBeEnabled();}expect(p.writes).toEqual([]);
});
for(const width of [1366,1440])test(`G4C1 UX04/07 ${width} preview controls remain reachable at 125 percent CSS zoom`,async({page})=>{
  await page.setViewportSize({width,height:width===1366?768:900});const p=await weekly(page,{completedWork:'Dữ kiện dài có căn cứ. '.repeat(80),difficulties:'Nhận xét cần xử lý. '.repeat(30),nextPlan:'Theo dõi nhiệm vụ đang thực hiện. '.repeat(30)});await page.evaluate(()=>{document.documentElement.style.zoom='1.25';});await page.getByRole('button',{name:'Gợi ý báo cáo tuần'}).click();const area=page.getByRole('textbox',{name:'Gợi ý · Việc đã làm',exact:true});await expect(area).toHaveCSS('font-family',await page.locator('#swr-input-work').evaluate(e=>getComputedStyle(e).fontFamily));
  for(const name of ['Áp dụng tất cả phần hợp lệ','Hủy gợi ý','Tạo lại gợi ý']){const button=page.getByRole('button',{name,exact:true});await button.scrollIntoViewIfNeeded();await expect(button).toBeInViewport();expect(await button.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})).toBe(true);}
  await page.getByRole('button',{name:'Áp dụng tất cả phần hợp lệ'}).click();await expect(page.getByRole('status')).toContainText('3 trường');await page.getByRole('button',{name:'Xem lại gợi ý',exact:true}).click();await page.getByRole('button',{name:'Đến biểu mẫu chính',exact:true}).click();await expect(page.locator('#swr-input-work')).toBeFocused();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(p.writes).toEqual([]);
});

for(const timezoneId of ['Asia/Ho_Chi_Minh','America/Los_Angeles'])test('G6A weekly 409 preserves manual draft in '+timezoneId,async({browser})=>{
 const context=await browser.newContext({baseURL:test.info().project.use.baseURL,timezoneId,viewport:{width:1366,height:768}}),page=await context.newPage();
 try{
 const state=await prepareG4c(page);
 await page.route('**/ai-weekly-draft?*',route=>route.fulfill({status:409,json:{errorCode:'STATE_CONFLICT',message:'Không thể thực hiện thao tác (STATE_CONFLICT).'}}));
 await page.goto(fixture+'weekly');await page.locator('#swr-input-issue').fill('Khó khăn đang soạn');
 await page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:'Kiểm tra ngày bắt đầu'})).toBeVisible();
 await expect(page.locator('#swr-input-issue')).toHaveValue('Khó khăn đang soạn');
 expect(state.writes).toEqual([]);
 }finally{await context.close();}
});

 test('G6A1 weekly error stays beside its trigger and preserves manual input',async({page})=>{
 await page.setViewportSize({width:1366,height:768});const p=await weekly(page);
 await page.route('**/ai-weekly-draft?*',route=>route.fulfill({status:409,json:{errorCode:'STATE_CONFLICT',message:'STATE_CONFLICT',fieldErrors:[]}}));
 await page.locator('#swr-input-issue').fill('Nội dung thủ công cần giữ');
 const trigger=page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true});await trigger.click();
 const alert=page.getByRole('alert').filter({hasText:'Nội dung đang nhập được giữ'});await expect(alert).toBeVisible();
 const triggerBox=await trigger.boundingBox(),alertBox=await alert.boundingBox();expect(triggerBox).not.toBeNull();expect(alertBox).not.toBeNull();
 expect(alertBox!.y-triggerBox!.y-triggerBox!.height).toBeGreaterThanOrEqual(0);
 expect(alertBox!.y-triggerBox!.y-triggerBox!.height).toBeLessThan(120);
 await expect(page.locator('#swr-input-issue')).toHaveValue('Nội dung thủ công cần giữ');expect(p.writes).toEqual([]);
 });
