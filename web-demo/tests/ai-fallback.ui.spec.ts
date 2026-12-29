import {test,expect,type Page} from '@playwright/test';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const assignment={assignmentId:id(2),caseId:id(3),studentUserId:id(4),state:'SUBMITTED',version:2,currentSubmissionId:id(5)};
const weekly={reportId:id(8),caseId:id(3),weekStart:'2026-12-14',revisionNo:1,version:2,state:'SUBMITTED',completedWork:'Synthetic work',difficulties:'None',nextPlan:'Next task',evidenceFileIds:[],dueAt:'2026-12-21T00:00:00Z',submittedAt:'2026-12-20T00:00:00Z',reviewedAt:null,lateFlag:false};
const paged=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
async function prepare(page:Page,view:string){
  const writes:string[]=[];let aiCalls=0,release:()=>void=()=>{};
  let held=Promise.resolve();
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')throw new Error('External network forbidden in G2A fixture');
    if(!url.pathname.startsWith('/api/v1/'))return route.continue();
    const path=url.pathname.replace('/api/v1','');
    let body:unknown;
    if(path==='/auth/csrf')body={headerName:'X-CSRF-TOKEN',token:'synthetic-csrf'};
    else if(path.endsWith('/ai-task-plan/validate'))body={groupId:id(7)};
    else if(path==='/collaboration/status')body={enabled:false};
    else if(path.endsWith('/ai-review-draft')){
      aiCalls++;await held;body={mode:'local-fallback',suggestedVerdict:'ACCEPT',comment:'Fallback suggestion',privacySummary:'Synthetic privacy note'};
    }else if(path.endsWith('/ai-task-plan')){
      aiCalls++;await held;body={groupId:id(7),mode:aiCalls===1?'gemini':'fallback',modelUsed:'synthetic',canCommit:true,privacySummary:'Synthetic',notice:'Nguồn nội bộ khi kết nối gián đoạn',termEndDate:null,members:[{caseId:id(3),displayLabel:'Student',activeTasks:0,revisionTasks:0,overdueTasks:0}],tasks:[{draftId:'draft-1',title:aiCalls===1?'Generated task':'Fallback task',description:'Synthetic task details',priority:'NORMAL',dueAt:'2026-12-25T10:00:00Z',assignees:[{caseId:id(3),displayLabel:'Student'}],reason:'Synthetic',warnings:[]}]};
    }else if(request.method()!=='GET'){writes.push(path);throw new Error('Unexpected business write '+path);}
    else if(path==='/t3/tasks/'+id(1))body={taskId:id(1),title:'Task',description:'Requirements',groupId:id(7),dueAt:'2026-12-25T00:00:00Z',priority:'NORMAL',lateAllowed:false,version:1,assignments:[assignment]};
    else if(path==='/t3/assignments/'+id(2)+'/submissions')body=paged([{submissionId:id(5),assignmentId:id(2),versionNo:1,fileIds:[],url:null,note:'Synthetic student note',submittedAt:'2026-12-20T00:00:00Z',lateFlag:false}]);
    else if(path==='/t3/assignments/'+id(2)+'/comments')body=paged([]);
    else if(path==='/t3/case-labels')body=[{caseId:id(3),displayName:'Synthetic student'}];
    else if(path==='/t3/reports')body=paged([weekly]);
    else if(path==='/t3/reports/'+id(8))body=weekly;
    else if(path.endsWith('/reviews'))return route.fulfill({status:204});
    else throw new Error('Unmocked fixture API '+path);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/tests/fixtures/ai-fallback.html?view='+view);
  return {writes,get calls(){return aiCalls;},hold(){held=new Promise<void>(resolve=>{release=resolve;});},release(){release();}};
}
test('submission fallback preserves an existing manual comment and verdict, without a business write',async({page})=>{
  const state=await prepare(page,'submission');
  const comment=page.getByRole('textbox',{name:'Nhận xét bài nộp',exact:true});
  await expect(page.getByRole('button',{name:'Gợi ý nhận xét'})).toBeEnabled();
  await comment.fill('Manual comment before call');
  await page.getByRole('combobox',{name:'Kết quả nhận xét',exact:true}).selectOption('REQUEST_REVISION');
  await page.getByRole('button',{name:'Gợi ý nhận xét'}).click();
  await expect(page.getByText(/Nguồn: AI UTBridora./)).toBeVisible();
  await expect(comment).toHaveValue('Manual comment before call');
  await expect(page.getByRole('combobox',{name:'Kết quả nhận xét',exact:true})).toHaveValue('REQUEST_REVISION');
  expect(state.calls).toBe(1);expect(state.writes).toEqual([]);
});
test('weekly review fallback preserves a manual draft and labels its source',async({page})=>{
  const state=await prepare(page,'weekly');
  const week=page.getByRole('button',{name:/Tuần 14\/12\/2026/});
  if(await week.count())await week.click();
  const comment=page.getByRole('textbox',{name:'Nhận xét báo cáo',exact:true});
  await expect(comment).toBeVisible();await comment.fill('My weekly review draft');
  await page.getByRole('button',{name:'Gợi ý nhận xét'}).click();
  await expect(page.getByText(/Nguồn: AI UTBridora./)).toBeVisible();await expect(comment).toHaveValue('My weekly review draft');
  expect(state.calls).toBe(1);expect(state.writes).toEqual([]);
});
test('planner waits for a user action and keeps edited tasks after provider fallback',async({page})=>{
  const state=await prepare(page,'planner');expect(state.calls).toBe(0);
  await page.getByLabel('Những việc cần làm').fill('- Prepare synthetic weekly chart');
  await page.getByRole('button',{name:'Gợi ý chia việc',exact:true}).click();
  await expect(page.getByRole('region',{name:'Bản xem trước chia việc'})).toBeVisible();
  await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Thêm gợi ý 1',exact:true}).click();
  const title=page.getByLabel('Tiêu đề nhiệm vụ',{exact:true});await expect(title).toHaveValue('Generated task');
  await expect(page.getByText('Nguồn: AI UTBridora.',{exact:true})).toBeVisible();
  await title.fill('My edited task');
  await page.getByLabel('Nội dung và kết quả cần đạt').fill('My manually edited details');
  await page.getByRole('button',{name:'Tạo lại gợi ý',exact:true}).click();
  await expect(title).toHaveValue('My edited task');await expect(page.getByLabel('Nội dung và kết quả cần đạt')).toHaveValue('My manually edited details');
  await expect(page.getByText('Nguồn: AI UTBridora.',{exact:true})).toBeVisible();
  expect(state.calls).toBe(2);expect(state.writes).toEqual([]);
});
