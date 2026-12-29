import {test,expect,type Page} from '@playwright/test';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const titles=['Đọc và tìm hiểu quy trình quan trắc','Chuẩn bị bảng theo dõi quan trắc','Thực hiện đo mẫu giả lập','Đối chiếu sai số kết quả đo','Viết báo cáo tổng hợp kết quả quan trắc'];
const tasks=titles.map((title,index)=>({draftId:'draft-'+index,title,
  description:'Nghiên cứu và thực hiện công việc theo quy trình đã thống nhất.\n- Đọc kỹ tài liệu hướng dẫn\n- Ghi chép kết quả và nêu giới hạn của dữ liệu',
  priority:index===0?'HIGH':index===4?'LOW':'NORMAL',dueAt:'2027-01-20T10:00:00Z',
  assignees:[{caseId:id(3+index%2),displayLabel:'Sinh viên demo '+(1+index%2)}],
  reason:'Phân công dựa trên tải công việc hiện tại.',warnings:index===3?['Cần Mentor đối chiếu ngưỡng sai số trước khi giao.']:[],
  checklist:['Đọc yêu cầu và ghi nguồn','Nộp minh chứng kèm kết quả'],dependencies:index?['Hoàn thành bước chuẩn bị trước khi thực hiện']:[]}));
async function fixture(page:Page,mode='gemini') {
  const calls:{path:string,body:any}[]=[];
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.replace('/api/v1','');
    if(url.hostname!=='127.0.0.1')throw Error('External network prohibited');
    if(!url.pathname.startsWith('/api/v1/'))return route.continue();
    calls.push({path:p,body:req.postDataJSON()});let body:unknown;
    if(p==='/auth/csrf')body={headerName:'X-CSRF-TOKEN',token:'synthetic'};
    else if(p.endsWith('/ai-task-plan/validate'))body={groupId:id(7)};
    else if(p.endsWith('/ai-task-plan'))body={groupId:id(7),mode,modelUsed:'synthetic',canCommit:true,privacySummary:'Ẩn danh trước khi xử lý',notice:null,termEndDate:null,members:[3,4].map((n,index)=>({caseId:id(n),displayLabel:'Sinh viên demo '+(index+1),activeTasks:0,revisionTasks:0,overdueTasks:0})),tasks};
    else throw Error('Unexpected API request '+p);
    return route.fulfill({json:body});
  });
  await page.goto('/tests/fixtures/ai-fallback.html?view=planner');
  await page.getByLabel('Những việc cần làm').fill('Đọc quy trình quan trắc, đo mẫu giả lập và viết báo cáo tổng hợp.');
  await page.getByRole('button',{name:'Gợi ý chia việc',exact:true}).click();
  await expect(page.getByRole('article')).toHaveCount(5);
  return calls;
}

for(const width of [1440,768,390,320])test(`Five suggestions remain readable and usable at ${width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:1100});const calls=await fixture(page);
  const section=page.getByRole('region',{name:'Bản xem trước chia việc',exact:true});
  await expect(section.getByText('Nguồn: AI UTBridora',{exact:true})).toBeVisible();
  const first=page.getByRole('article').first();
  await expect(first.getByRole('heading',{name:titles[0],exact:true})).toBeVisible();
  await expect(first.getByText('Ưu tiên cao',{exact:true})).toBeVisible();
  await expect(first.getByText('Sinh viên demo 1',{exact:true})).toBeVisible();
  await expect(first.getByText('20/01/2027 · 17:00',{exact:false})).toBeVisible();
  await expect(first.locator('.ai-suggestion-description li')).toHaveCount(2);
  await first.locator('.ai-suggestion-extra > summary').click();
  await expect(first.getByText('Nộp minh chứng kèm kết quả',{exact:true})).toBeVisible();
  expect(calls.filter(c=>c.path.endsWith('/ai-task-plan'))).toHaveLength(1);
  expect(calls.some(c=>c.path.includes('/commit'))).toBe(false);
  await expect(section.getByText('Chưa giao nhiệm vụ.',{exact:true})).toBeVisible();
  const bounds=await page.evaluate(()=>({screen:innerWidth,document:document.documentElement.scrollWidth,cards:[...document.querySelectorAll('.ai-suggestion-card')].map(e=>{const r=e.getBoundingClientRect();return{left:r.left,right:r.right,width:r.width};})}));
  expect(bounds.document).toBeLessThanOrEqual(bounds.screen);
  expect(bounds.cards.every(c=>c.left>=0&&c.right<=width&&c.width>=220)).toBe(true);
  if(width===1440)expect(Math.round(bounds.cards[0].left)).not.toBe(Math.round(bounds.cards[1].left));
  if(width<=768)expect(Math.round(bounds.cards[0].left)).toBe(Math.round(bounds.cards[1].left));
  if(width===1440||width===390){await section.scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath(`UI_${width}.png`),fullPage:true});}
});

test('Adding is explicit, validated, preserves manual edits and does not commit',async({page})=>{
  const calls=await fixture(page);await page.getByRole('button',{name:'Thêm gợi ý 1',exact:true}).click();
  const title=page.getByLabel('Tiêu đề nhiệm vụ',{exact:true});await expect(title).toHaveValue(titles[0]);
  await expect(page.getByText('1/5 đã thêm',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Đã thêm gợi ý 1',exact:true})).toBeDisabled();
  await title.fill('Nội dung Mentor chỉnh sửa');
  await page.getByRole('button',{name:'Thêm gợi ý 2',exact:true}).click();
  await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true}).first()).toHaveValue('Nội dung Mentor chỉnh sửa');
  await page.getByRole('button',{name:'Xem bản soạn (2)',exact:true}).click();
  expect(calls.filter(c=>c.path.endsWith('/ai-task-plan/validate'))).toHaveLength(2);
  expect(calls.filter(c=>c.path.endsWith('/ai-task-plan'))).toHaveLength(1);
  expect(calls.some(c=>c.path.includes('/commit'))).toBe(false);
  await page.getByRole('button',{name:'Hủy gợi ý',exact:true}).click();
  await expect(page.getByRole('region',{name:'Bản xem trước chia việc',exact:true})).toHaveCount(0);
  await expect(page.locator('.ai-draft-card')).toHaveCount(2);
});

test('Local fallback keeps truthful source and the same explicit add action',async({page})=>{
  await fixture(page,'fallback');const section=page.getByRole('region',{name:'Bản xem trước chia việc',exact:true});
  await expect(section.getByText('Nguồn: AI UTBridora',{exact:true})).toBeVisible();
  await expect(section.getByText('Nguồn: AI UTBridora',{exact:true})).toHaveCount(1);
  await page.getByRole('button',{name:'Thêm gợi ý 1',exact:true}).click();
  await expect(page.getByLabel('Tiêu đề nhiệm vụ',{exact:true})).toHaveValue(titles[0]);
});

test('Keyboard can open details and add a task without sending a command',async({page})=>{
  const calls=await fixture(page);const summary=page.getByRole('article').first().locator('.ai-suggestion-extra > summary');
  await summary.focus();await page.keyboard.press('Enter');await expect(page.getByRole('article').first().getByText('Nộp minh chứng kèm kết quả',{exact:true})).toBeVisible();
  const add=page.getByRole('button',{name:'Thêm gợi ý 1',exact:true});await add.focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('button',{name:'Đã thêm gợi ý 1',exact:true})).toBeDisabled();
  expect(calls.some(c=>c.path.includes('/commit'))).toBe(false);
});
