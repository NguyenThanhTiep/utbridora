import {test,expect,type Page} from '@playwright/test';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function planner(page:Page, failure:'lost'|'timeout'|'none'='lost',view='planner') {
  const received:{key:string;body:string;scope:string}[]=[],stored=new Map<string,unknown>();let created=0;
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.replace('/api/v1','');
    if(!['127.0.0.1','localhost'].includes(url.hostname))throw Error('External request forbidden');
    if(!url.pathname.startsWith('/api/v1/'))return route.continue();let body:unknown;
    if(p==='/auth/csrf')body={headerName:'X-CSRF-TOKEN',token:'synthetic'};
    else if(p.endsWith('/ai-task-plan/validate'))body={groupId:id(7)};
    else if(p.endsWith('/ai-task-plan'))body={groupId:id(7),mode:'gemini',modelUsed:'synthetic',canCommit:true,privacySummary:'Synthetic',notice:null,termEndDate:null,members:[{caseId:id(3),displayLabel:'Student',activeTasks:0,revisionTasks:0,overdueTasks:0}],tasks:[{draftId:'draft',title:'Synthetic task',description:'Synthetic details',priority:'NORMAL',dueAt:'2026-12-25T10:00:00Z',assignees:[{caseId:id(3),displayLabel:'Student'}],reason:'Synthetic',warnings:[]}]};
    else if(p.endsWith('/ai-task-plan/commit')){
      const key=req.headers()['idempotency-key'],scope=req.headers()['x-context-assignment-id'],text=req.postData()!;received.push({key,body:text,scope});
      if(!stored.has(key)) {created++;stored.set(key,{groupId:id(7),createdCount:1,tasks:[{taskId:id(100+created),title:'Synthetic task',dueAt:'2026-12-25T10:00:00Z',priority:'NORMAL',assignments:[{caseId:id(3)}]}]});}
      if(received.length===1&&failure==='lost')return route.abort('connectionreset');
      if(received.length===1&&failure==='timeout'){await new Promise(resolve=>setTimeout(resolve,21_000));return route.abort('timedout');}
      body=stored.get(key);
    }else throw Error('Unmocked API '+p);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.setViewportSize({width:1440,height:1000});await page.goto('/tests/fixtures/ai-fallback.html?view='+view);
  await page.getByLabel('Những việc cần làm').fill('Prepare synthetic task');await page.getByRole('button',{name:'Gợi ý chia việc',exact:true}).click();
  await page.getByRole('button',{name:'Thêm gợi ý 1',exact:true}).click();await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toHaveValue('Synthetic task');
  return {received,get created(){return created;}};
}
test('F04 lost response after save must freeze the attempt and replay the same key, scope and body',async({page})=>{
  const state=await planner(page);await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();
  await expect(page.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true})).toBeVisible();
  await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true}).click();await expect(page.getByText('Đã tạo thành công 1 nhiệm vụ vào Bảng công việc.',{exact:true})).toBeVisible();
  expect(state.received).toHaveLength(2);expect(state.received[1]).toEqual(state.received[0]);expect(state.created).toBe(1);
});
test('F04 a pending retry cannot migrate into a different selected context',async({page})=>{
  const state=await planner(page,'lost','planner-scope');await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();
  const retry=page.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true});await expect(retry).toBeVisible();
  await page.getByRole('button',{name:'Chuyển phạm vi thử nghiệm',exact:true}).click();await retry.click();
  await expect(page.getByText(/Phạm vi đã đổi/)).toBeVisible();expect(state.received).toHaveLength(1);
  await page.getByRole('button',{name:'Về phạm vi ban đầu',exact:true}).click();await retry.click();
  await expect(page.getByText('Đã tạo thành công 1 nhiệm vụ vào Bảng công việc.',{exact:true})).toBeVisible();expect(state.received[1]).toEqual(state.received[0]);expect(state.created).toBe(1);
});
test('F04 a real client deadline retains the same operation for reconciliation',async({page})=>{
  const state=await planner(page,'timeout');await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();
  await expect(page.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true})).toBeVisible({timeout:25_000});
  await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Thử lại thao tác vừa gửi',exact:true}).click();
  await expect(page.getByText('Đã tạo thành công 1 nhiệm vụ vào Bảng công việc.',{exact:true})).toBeVisible();
  expect(state.received).toHaveLength(2);expect(state.received[1]).toEqual(state.received[0]);expect(state.created).toBe(1);
});
test('F04 rapid double click sends one immutable business command',async({page})=>{
  const state=await planner(page,'none');await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).evaluate(button=>{(button as HTMLButtonElement).click();(button as HTMLButtonElement).click();});
  await expect(page.getByText('Đã tạo thành công 1 nhiệm vụ vào Bảng công việc.',{exact:true})).toBeVisible();expect(state.received).toHaveLength(1);expect(state.created).toBe(1);
});
test('F04 a new confirmed batch receives a new operation key',async({page})=>{
  const state=await planner(page,'none');await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();
  await page.getByRole('button',{name:'Tạo đợt chia việc mới',exact:true}).click();await page.getByLabel('Những việc cần làm').fill('Prepare synthetic task');
  await page.getByRole('button',{name:'Gợi ý chia việc',exact:true}).click();await page.getByRole('button',{name:'Thêm gợi ý 1',exact:true}).click();
  await page.getByRole('button',{name:'Giao 1 việc đã chọn',exact:true}).click();await expect.poll(()=>state.created).toBe(2);
  expect(state.received).toHaveLength(2);expect(state.received[0].key).not.toBe(state.received[1].key);expect(state.received[0].body).toBe(state.received[1].body);
});
