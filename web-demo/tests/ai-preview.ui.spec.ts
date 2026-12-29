import {test, expect, type Page} from '@playwright/test';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function prepare(page: Page, mode='gemini', hold=false) {
  let release=()=>{}; const held=hold?new Promise<void>(resolve=>{release=resolve;}):Promise.resolve();
  const writes:string[]=[], hosts=new Set<string>(); let calls=0;
  await page.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url()); hosts.add(url.hostname);
    if(!['127.0.0.1','localhost'].includes(url.hostname))throw Error('External host forbidden');
    const p=url.pathname.replace('/api/v1',''); if(!url.pathname.startsWith('/api/v1/'))return route.continue();
    const paged=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0}); let body:unknown;
    if(p==='/auth/csrf')body={headerName:'X-CSRF-TOKEN',token:'synthetic'};
    else if(p.endsWith('/ai-review-draft')){calls++; await held; if(mode==='error')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({code:'UNAVAILABLE',message:'Synthetic unavailable'})}); body={mode,comment:'Please check evidence and clarify the result.',suggestedVerdict:'ACCEPT',sourceRef:'submission:'+id(5),sourceVersion:1};}
    else if(req.method()!=='GET'){writes.push(p);throw Error('Unexpected business write');}
    else if(p==='/t3/tasks/'+id(1))body={taskId:id(1),groupId:id(7),version:1,title:'Task',description:'Requirements',priority:'NORMAL',dueAt:'2026-12-25T00:00:00Z',lateAllowed:false,assignments:[{assignmentId:id(2),caseId:id(3),studentUserId:id(4),state:'SUBMITTED',version:2,currentSubmissionId:id(5)}]};
    else if(p.endsWith('/submissions'))body=paged([{submissionId:id(5),assignmentId:id(2),versionNo:1,fileIds:[],url:null,note:'Synthetic note',submittedAt:'2026-12-20T00:00:00Z',lateFlag:false}]);
    else if(p.endsWith('/comments'))body=paged([]);
    else if(p.endsWith('/reviews'))return route.fulfill({status:204});
    else throw Error('Unmocked API '+p);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.setViewportSize({width:1440,height:1000}); await page.goto('/tests/fixtures/ai-fallback.html?view=submission');
  await expect(page.getByRole('button',{name:'Gợi ý nhận xét',exact:true})).toBeEnabled();
  return {release,writes,hosts,get calls(){return calls;}};
}
test('F03 successful AI must preview without overwriting a manual comment or verdict',async({page})=>{
  const state=await prepare(page); const comment=page.getByRole('textbox',{name:'Nhận xét bài nộp',exact:true});
  await comment.fill('Manual draft before AI'); await page.getByRole('button',{name:'Gợi ý nhận xét',exact:true}).click();
  await expect(page.getByText(/Nguồn: AI UTBridora./)).toBeVisible();
  await expect(comment).toHaveValue('Manual draft before AI');
  await expect(page.getByRole('combobox',{name:'Kết quả nhận xét',exact:true})).toHaveValue('REQUEST_REVISION');
  expect(state.calls).toBe(1); expect(state.writes).toEqual([]);
});
test('F03 edit while waiting is retained and cannot be overwritten by Apply',async({page})=>{
  const state=await prepare(page,'gemini',true),comment=page.getByRole('textbox',{name:'Nhận xét bài nộp',exact:true});
  await comment.fill('Before');await page.getByRole('button',{name:'Gợi ý nhận xét',exact:true}).click();
  await expect.poll(()=>state.calls).toBe(1);await comment.fill('Edited during request');state.release();
  await expect(page.getByRole('region',{name:'Bản xem trước gợi ý'})).toBeVisible();await expect(comment).toHaveValue('Edited during request');
  await expect(page.getByRole('button',{name:'Áp dụng nhận xét',exact:true})).toBeDisabled();expect(state.writes).toEqual([]);
});
test('F03 changing the Mentor choice invalidates a late response',async({page})=>{
  const state=await prepare(page,'gemini',true),comment=page.getByRole('textbox',{name:'Nhận xét bài nộp',exact:true});
  await comment.fill('Mine');await page.getByRole('button',{name:'Gợi ý nhận xét',exact:true}).click();await expect.poll(()=>state.calls).toBe(1);
  await page.getByRole('combobox',{name:'Kết quả nhận xét',exact:true}).selectOption('ACCEPT');state.release();
  await expect(page.getByRole('button',{name:'Gợi ý nhận xét',exact:true})).toBeEnabled();
  await expect(page.getByRole('region',{name:'Bản xem trước gợi ý'})).toHaveCount(0);await expect(comment).toHaveValue('Mine');expect(state.writes).toEqual([]);
});
test('F03 explicit apply, editable preview, cancel and regenerate work without changing the verdict',async({page})=>{
  const state=await prepare(page),comment=page.getByRole('textbox',{name:'Nhận xét bài nộp',exact:true});
  await page.getByRole('button',{name:'Gợi ý nhận xét',exact:true}).click();await page.getByRole('textbox',{name:'Gợi ý · Nhận xét',exact:true}).fill('Mentor edited preview');
  await page.getByRole('button',{name:'Áp dụng nhận xét',exact:true}).click();await expect(comment).toHaveValue('Mentor edited preview');
  await expect(page.getByRole('combobox',{name:'Kết quả nhận xét',exact:true})).toHaveValue('REQUEST_REVISION');
  await page.getByRole('button',{name:'Hủy gợi ý',exact:true}).click();await expect(page.getByRole('region',{name:'Bản xem trước gợi ý'})).toHaveCount(0);
  await page.getByRole('button',{name:'Gợi ý nhận xét',exact:true}).click();await expect(page.getByRole('region',{name:'Bản xem trước gợi ý'})).toBeVisible();
  await page.getByRole('button',{name:'Tạo lại gợi ý',exact:true}).click();await expect.poll(()=>state.calls).toBe(3);await expect(comment).toHaveValue('Mentor edited preview');expect(state.writes).toEqual([]);
});
for(const mode of ['error','local-fallback'])test(`F03 ${mode} keeps manually entered data`,async({page})=>{
  const state=await prepare(page,mode),comment=page.getByRole('textbox',{name:'Nhận xét bài nộp',exact:true});await comment.fill('Keep this text');
  await page.getByRole('button',{name:'Gợi ý nhận xét',exact:true}).click();
  if(mode==='error')await expect(page.getByRole('alert')).toBeVisible();else await expect(page.getByRole('region',{name:'Bản xem trước gợi ý'})).toBeVisible();
  await expect(comment).toHaveValue('Keep this text');expect(state.writes).toEqual([]);
});
async function weekly(page:Page,hold=false) {
  let release=()=>{};const held=hold?new Promise<void>(resolve=>{release=resolve;}):Promise.resolve();const weeks:string[]=[],writes:string[]=[];
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External host forbidden');
    if(!u.pathname.startsWith('/api/v1/'))return route.continue();const p=u.pathname.replace('/api/v1','');let body:unknown;
    if(p.endsWith('/ai-weekly-draft')){const week=u.searchParams.get('weekStart')!;weeks.push(week);await held;body={caseId:id(3),suggestedWeekStart:week,mode:'local-deterministic',completedWork:'Event work',difficulties:'Event issue',nextPlan:'Event plan',notice:'Synthetic history',taskCount:1};}
    else if(p==='/t3/reports')body={content:[],page:0,size:100,totalElements:0,totalPages:0};
    else if(req.method()!=='GET'){writes.push(p);throw Error('Unexpected write');}else throw Error('Unmocked API '+p);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.setViewportSize({width:1440,height:1000});await page.goto('/tests/fixtures/ai-fallback.html?view=student-weekly');
  await page.getByRole('button',{name:'+ Tạo báo cáo tuần',exact:true}).click();
  const week=page.getByLabel('Thứ Hai bắt đầu tuần',{exact:true});await expect(week).toBeVisible();await week.fill('2026-12-14');
  return {release,weeks,writes,week};
}
test('F02/F03 weekly draft uses the selected week and applies only the selected field',async({page})=>{
  const state=await weekly(page),work=page.getByRole('textbox',{name:'Việc đã làm',exact:true}),issue=page.getByRole('textbox',{name:'Khó khăn',exact:true});
  await work.fill('My work');await issue.fill('My issue');await page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();
  await expect(page.getByRole('region',{name:'Bản xem trước gợi ý'})).toBeVisible();expect(state.weeks).toEqual(['2026-12-14']);
  await expect(work).toHaveValue('My work');await page.getByRole('button',{name:'Áp dụng việc đã làm',exact:true}).click();
  await expect(work).toHaveValue('Event work');await expect(issue).toHaveValue('My issue');expect(state.writes).toEqual([]);
});
test('F03 changing week while waiting discards a late local suggestion and retains text',async({page})=>{
  const state=await weekly(page,true),work=page.getByRole('textbox',{name:'Việc đã làm',exact:true});await work.fill('Keep work');
  await page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();await expect.poll(()=>state.weeks.length).toBe(1);
  await state.week.fill('2026-12-21');state.release();await expect(page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true})).toBeEnabled();
  await expect(page.getByRole('region',{name:'Bản xem trước gợi ý'})).toHaveCount(0);await expect(work).toHaveValue('Keep work');expect(state.writes).toEqual([]);
});
