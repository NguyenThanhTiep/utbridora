import {test,expect,type Page,type Route} from '@playwright/test';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),term=id(2);
const item=(n:number)=>({caseId:id(n),schoolOrgId:'school',termId:term,enterpriseOrgId:'enterprise',displayName:'Sinh viên '+n,studentCode:'SV'+n,enterpriseName:'Doanh nghiệp xây dựng',state:'IN_PROGRESS',version:1,startDate:'2026-12-01',endDate:'2026-12-14'});
const error=(code:string)=>({errorCode:code,message:'Synthetic error',requestId:'fixture'});
async function setup(page:Page,count=77){const state={rows:Array.from({length:count},(_,i)=>item(i+1)),reads:[] as string[],writes:[] as {path:string;body:Record<string,unknown>;key:string;context?:string}[],intercept:undefined as undefined|((r:Route)=>Promise<boolean>)};
 await page.route('**/api/v1/**',async r=>{const req=r.request(),u=new URL(req.url()),path=u.pathname.replace('/api/v1','');
  if(req.method()!=='GET')state.writes.push({path,body:req.postDataJSON(),key:req.headers()['idempotency-key'],context:req.headers()['x-context-assignment-id']});else state.reads.push(path);
  if(state.intercept&&await state.intercept(r))return;
  if(path==='/auth/csrf')return r.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture'}});
  if(path==='/t3/case-directory'){const p=Number(u.searchParams.get('page')),size=Number(u.searchParams.get('size'));return r.fulfill({json:{content:state.rows.slice(p*size,(p+1)*size),page:p,size,totalElements:state.rows.length,totalPages:Math.ceil(state.rows.length/size)}});}
  if(path.endsWith('/close/readiness'))return r.fulfill({json:{caseId:path.split('/')[3],version:1,active:true,endDateReached:true,allTasksCompleted:true,allReportsReviewed:true,evaluationPublished:true,ready:true,endDate:'2026-12-14',requiredReportWeeks:3,reviewedReportWeeks:3}});
  if(path.endsWith('/close')&&req.method()==='POST')return r.fulfill({json:{caseId:path.split('/')[3],state:'COMPLETED',version:2}});
  if(path.endsWith('/hiring-interest'))return r.fulfill({json:{caseId:path.split('/')[3],interested:false,version:1,note:null}});
  if(path==='/t3/school/evaluations')return r.fulfill({json:{content:state.rows.map((v,i)=>({evaluationId:'e'+i,caseId:v.caseId,studentName:v.displayName,state:i===2?'DRAFT':'SUBMITTED',version:1,total100:70+i,template:{criteria:[]},scores:[]})),page:0,size:100,totalElements:state.rows.length,totalPages:1}});
  if(path.endsWith('/publish')){const n=Number(path.split('/')[3].slice(1));return r.fulfill({json:{evaluationId:'e'+n,caseId:id(n+1),state:'PUBLISHED'}});}
  return r.fulfill({status:404,json:error('RESOURCE_NOT_FOUND')});
 });return state;
}
const open=(page:Page,role='school')=>page.goto('/tests/fixtures/internship-directory.html?role='+role);
async function closeBatch(page:Page){await page.getByRole('button',{name:/Chọn tất cả \d+ kết quả/}).click();await page.getByLabel('Thao tác',{exact:true}).selectOption('close');await page.getByLabel('Căn cứ quyết định',{exact:true}).fill('DEMO-REVIEWED');await page.getByRole('button',{name:'Xem trước xử lý nhiều hồ sơ'}).click();await page.getByRole('button',{name:/^Kiểm tra \d+ hồ sơ$/}).click();}
async function ackRun(page:Page){await page.getByRole('checkbox',{name:'Tôi đã kiểm tra nội dung và xác nhận xử lý các hồ sơ đủ điều kiện'}).check();await page.getByRole('button',{name:/Tiếp tục \/ thử lại/}).click();}

for(const width of [1440,1920])test(`school directory distinguishes page and all 77 records at ${width}`,async({page},info)=>{
 const s=await setup(page);await page.setViewportSize({width,height:900});await open(page);await expect(page.getByText('77 kết quả · đã tải 77/77 hồ sơ.',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'Chọn trang này (25)'}).click();await expect(page.getByText('Đã chọn 25 hồ sơ',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Trang sau'}).click();await expect(page.getByRole('checkbox',{name:'Chọn Sinh viên 26',exact:true})).not.toBeChecked();
 await page.getByRole('button',{name:'Chọn tất cả 77 kết quả'}).click();await expect(page.getByText('Đã chọn 77 hồ sơ',{exact:true})).toBeVisible();
 await page.getByLabel('Tìm sinh viên, MSSV hoặc doanh nghiệp').fill('SV77');await expect(page.getByText('Đã chọn 0 hồ sơ',{exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Mở hồ sơ'})).toHaveAttribute('href','/workspace/cases/'+id(77));
 expect(s.writes).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('DIRECTORY_'+width+'.png'),fullPage:true});
});
test('masked identity uses stable case reference without an account fallback',async({page})=>{const s=await setup(page,1);s.rows[0].displayName=null as unknown as string;s.rows[0].studentCode=null as unknown as string;await open(page);await expect(page.getByRole('rowheader')).toContainText('Hồ sơ');await expect(page.getByRole('rowheader')).not.toContainText('Sinh viên 1');expect(s.writes).toEqual([]);});
test('school directory follows the organization header and never silently chooses a different school',async({page})=>{const s=await setup(page,1);await open(page,'lookup-denied');await expect(page.getByRole('alert')).toContainText('tổ chức đang chọn');await expect(page.getByRole('region',{name:'Danh sách hồ sơ thực tập',exact:true})).toHaveCount(0);expect(s.reads.some(p=>p==='/t3/case-directory'||p==='/terms')).toBe(false);expect(s.writes).toEqual([]);});
for(const width of [1440,1920])test(`case operation tab uses full width with production CSS at ${width}`,async({page})=>{
 const s=await setup(page,1);s.intercept=async r=>{const u=new URL(r.request().url());if(u.pathname==='/api/v1/t3/cases/'+id(1)){await r.fulfill({json:{...item(1),placementId:id(50),studentUserId:id(60)}});return true;}
  if(u.pathname.endsWith('/coordination-owners')){await r.fulfill({json:[{userId:'viewer',displayName:'Cán bộ demo'}]});return true;}
  if(['/api/v1/t3/school/issues','/api/v1/t3/calendar'].includes(u.pathname)){await r.fulfill({json:{content:[],page:0,totalPages:0,totalElements:0}});return true;}return false;};
 await page.setViewportSize({width,height:1000});await open(page,'case');await page.getByRole('button',{name:'Tổng kết và kết thúc',exact:true}).click();await expect(page.getByText('Đủ điều kiện hoàn thành bình thường',{exact:true})).toBeVisible();
 const card=await page.locator('.t3-close-card').boundingBox(),frame=await page.locator('.operations-case-panel').boundingBox();expect(card!.width/frame!.width).toBeGreaterThan(0.9);expect(await page.locator('.t3-close-card fieldset').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length)).toBe(3);expect(s.writes).toEqual([]);
});
test('missing coordination or closure authority keeps the authorized read-only case visible',async({page})=>{
 const s=await setup(page,1);s.intercept=async r=>{const p=new URL(r.request().url()).pathname;if(p==='/api/v1/t3/cases/'+id(1)){await r.fulfill({json:{...item(1),placementId:id(50),studentUserId:id(60)}});return true;}
  if(p.endsWith('/coordination-owners')||p.endsWith('/close/readiness')){await r.fulfill({status:403,json:error('ACCESS_DENIED')});return true;}
  if(['/api/v1/t3/school/issues','/api/v1/t3/calendar'].includes(p)){await r.fulfill({json:{content:[],page:0,totalPages:0,totalElements:0}});return true;}return false;};
 await open(page,'case');await expect(page.getByRole('heading',{name:'Hồ sơ …000001',exact:true})).toBeVisible();await page.getByRole('button',{name:'Tổng kết và kết thúc',exact:true}).click();await expect(page.getByRole('button',{name:'Xác nhận đóng Case',exact:true})).toBeDisabled();await expect(page.getByText('Đã đóng phạm vi fixture')).toHaveCount(0);expect(s.writes).toEqual([]);
});
test('normal completion previews and skips an ineligible case',async({page})=>{const s=await setup(page,2);s.intercept=async r=>{const path=new URL(r.request().url()).pathname;if(path.endsWith(id(2)+'/close/readiness')){await r.fulfill({json:{caseId:id(2),version:1,active:true,endDateReached:false,allTasksCompleted:true,allReportsReviewed:false,evaluationPublished:true,ready:false,endDate:'2027-03-31',requiredReportWeeks:16,reviewedReportWeeks:1}});return true;}return false;};
 await open(page);await closeBatch(page);await expect(page.getByRole('cell',{name:/Đợt thực tập chưa kết thúc/})).toBeVisible();await expect(page.getByRole('cell',{name:/Báo cáo toàn đợt: 1\/16 tuần đã nhận xét/})).toBeVisible();expect(s.writes).toEqual([]);await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(1);expect(s.writes).toHaveLength(1);expect(s.writes[0].body.decision).toBe('NORMAL_COMPLETION');
                             expect(s.writes[0].path).toBe(`/t3/cases/${id(1)}/close`);                                                    
});
test('uncertain outcome stops queue and retries exact body and idempotency key',async({page})=>{const s=await setup(page,2);let failed=false;s.intercept=async r=>{if(r.request().method()==='POST'&&new URL(r.request().url()).pathname.endsWith('/close')&&!failed){failed=true;await r.fulfill({status:503,json:error('DEPENDENCY_UNAVAILABLE')});return true;}return false;};
 await open(page);await closeBatch(page);await ackRun(page);await expect(page.getByRole('alert')).toContainText('chưa rõ kết quả');expect(s.writes).toHaveLength(1);await page.getByRole('button',{name:/Tiếp tục \/ thử lại/}).click();await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(2);expect(s.writes).toHaveLength(3);expect(s.writes[1]).toEqual(s.writes[0]);expect(s.writes[2].key).not.toBe(s.writes[0].key);
});
test('a definite row conflict keeps other successes and is not blindly retried',async({page})=>{const s=await setup(page,2);s.intercept=async r=>{if(r.request().method()==='POST'&&new URL(r.request().url()).pathname.includes(id(1))){await r.fulfill({status:409,json:error('VERSION_CONFLICT')});return true;}return false;};await open(page);await closeBatch(page);await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(1);await expect(page.getByRole('cell',{name:/VERSION_CONFLICT/})).toBeVisible();await expect(page.getByRole('button',{name:/Tiếp tục \/ thử lại/})).toBeDisabled();  expect(s.writes.map(({ path }) => path).sort()).toEqual([
    `/t3/cases/${id(1)}/close`,
    `/t3/cases/${id(2)}/close`,
  ].sort());
});
test('lost authority stops following commands and removes roster',async({page})=>{const s=await setup(page,2);s.intercept=async r=>{if(r.request().method()==='POST'){await r.fulfill({status:403,json:error('ACCESS_DENIED')});return true;}return false;};await open(page);await closeBatch(page);await ackRun(page);await expect(page.getByText('Đã đóng phạm vi fixture')).toBeVisible();await expect(page.getByText('Sinh viên 1',{exact:true})).toHaveCount(0);  await expect(page.getByText('Sinh viên 2', { exact: true })).toHaveCount(0);
  expect(s.writes.map(({ path }) => path)).toEqual([`/t3/cases/${id(1)}/close`]);
});
test('scope change clears selection and rejects late or mismatched scope',async({page})=>{const s=await setup(page,3);await open(page);await page.getByRole('button',{name:'Chọn tất cả 3 kết quả'}).click();await page.getByRole('button',{name:'Đổi phạm vi fixture'}).click();await expect(page.getByText('Đã chọn 3 hồ sơ',{exact:true})).toHaveCount(0);await expect(page.getByRole('rowheader')).toHaveCount(0);expect(s.writes).toEqual([]);});
test('session expiry clears names and prevents prepared commands',async({page})=>{const s=await setup(page,2);await open(page);await closeBatch(page);await page.evaluate(()=>window.dispatchEvent(new Event('session-expired')));await expect(page.getByText('Đã đóng phạm vi fixture')).toBeVisible();expect(s.writes).toEqual([]);});
test('HR interest is offered in context without school closure or scoring actions',async({page})=>{const s=await setup(page,1);await open(page,'hr');await page.getByRole('button',{name:'Chọn tất cả 1 kết quả'}).click();const actions=page.getByLabel('Thao tác',{exact:true});await expect(actions.locator('option')).toHaveCount(2);await actions.selectOption('interest');await page.getByRole('button',{name:'Xem trước xử lý nhiều hồ sơ'}).click();await page.getByRole('button',{name:'Kiểm tra 1 hồ sơ',exact:true}).click();await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(1);expect(s.writes[0].context).toBe('context');expect(s.writes[0].body.interested).toBe(true);});
test('Mentor submit skips missing or already submitted evaluation and never invents scores',async({page})=>{const s=await setup(page,2);s.intercept=async r=>{if(new URL(r.request().url()).pathname==='/api/v1/t3/evaluations'){await r.fulfill({status:204});return true;}return false;};await open(page,'mentor');await page.getByRole('button',{name:'Chọn tất cả 2 kết quả'}).click();await page.getByLabel('Thao tác',{exact:true}).selectOption('submit');await page.getByRole('button',{name:'Xem trước xử lý nhiều hồ sơ'}).click();await page.getByRole('button',{name:'Kiểm tra 2 hồ sơ',exact:true}).click();await expect(page.getByRole('cell',{name:'Bỏ qua: chưa có đánh giá',exact:true})).toHaveCount(2);expect(s.writes).toEqual([]);});
test('Mentor batch submission preserves saved scores and submits only complete drafts',async({page})=>{
 const s=await setup(page,2);s.intercept=async r=>{const u=new URL(r.request().url());if(u.pathname==='/api/v1/t3/evaluations'){
  const c=u.searchParams.get('caseId');await r.fulfill({json:{caseId:c,evaluationId:c,state:c===id(1)?'DRAFT':'PUBLISHED',version:7,total100:80,template:{templateId:'template',templateVersion:1,criteria:[{criterionCode:'A',label:'Chất lượng',weight:100}]},scores:[{criterionCode:'A',score:4,comment:'Đã kiểm tra',evidenceFileIds:[]}]}});return true;}
  if(u.pathname.endsWith('/submit')){await r.fulfill({json:{caseId:id(1),state:'SUBMITTED'}});return true;}return false;
 };await open(page,'mentor');await page.getByRole('button',{name:'Chọn tất cả 2 kết quả'}).click();await page.getByLabel('Thao tác',{exact:true}).selectOption('submit');await page.getByRole('button',{name:'Xem trước xử lý nhiều hồ sơ'}).click();await page.getByRole('button',{name:'Kiểm tra 2 hồ sơ',exact:true}).click();await expect(page.getByRole('cell',{name:/Nộp đánh giá đã lưu · 80.00/})).toBeVisible();expect(s.writes).toEqual([]);await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(1);expect(s.writes[0].body).toEqual({expectedVersion:7});
   expect(s.writes.map(({ path }) => path)).toEqual([
    `/t3/evaluations/${id(1)}/submit`,
  ]);
});
test('Mentor report batch exposes each report content before recording a reviewed comment',async({page})=>{
 const s=await setup(page,2);s.intercept=async r=>{const req=r.request(),u=new URL(req.url());if(u.pathname==='/api/v1/t3/reports'||u.pathname.startsWith('/api/v1/t3/reports/')){
  const c=u.searchParams.get('caseId')||u.pathname.split('/')[5],report={caseId:c,reportId:c,weekStart:'2026-12-14',state:'SUBMITTED',version:3,completedWork:'Công việc riêng '+c,difficulties:'Cần xác nhận đơn vị',nextPlan:'Sửa bản v2',evidenceFileIds:[]};
  if(req.method()==='POST'){await r.fulfill({json:{...report,caseId:u.pathname.split('/')[5],state:'REVIEWED'}});return true;}
  await r.fulfill({json:u.pathname==='/api/v1/t3/reports'?{content:[report],page:0,totalPages:1,totalElements:1}:report});return true;}return false;
 };await open(page,'mentor');await page.getByRole('button',{name:'Chọn tất cả 2 kết quả'}).click();await page.getByLabel('Thao tác',{exact:true}).selectOption('review');await page.getByLabel('Nhận xét chung (chỉ dùng nếu phù hợp từng báo cáo)').fill('Đã đối chiếu đầu ra của từng sinh viên');await page.getByLabel('Tuần báo cáo (Thứ Hai)').fill('2026-12-14');await page.getByRole('button',{name:'Xem trước xử lý nhiều hồ sơ'}).click();await page.getByRole('button',{name:'Kiểm tra 2 hồ sơ',exact:true}).click();await expect(page.getByRole('cell',{name:/Công việc riêng/})).toHaveCount(2);expect(s.writes).toEqual([]);await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(2);expect(s.writes.every(w=>w.body.expectedVersion===3&&w.body.comment==='Đã đối chiếu đầu ra của từng sinh viên')).toBe(true);
   expect(s.writes.map(({ path }) => path).sort()).toEqual([
    `/t3/reports/${id(1)}/reviews`,
    `/t3/reports/${id(2)}/reviews`,
  ].sort());
});
test('school selects only SUBMITTED grades and publishes each version separately',async({page})=>{const s=await setup(page,3);await open(page,'grades');await page.getByRole('button',{name:'Chọn tất cả đánh giá chờ công bố (2)'}).click();await expect(page.getByRole('checkbox',{name:'Chọn đánh giá Sinh viên 3',exact:true})).toBeDisabled();await page.getByLabel('Căn cứ công bố các đánh giá đã chọn').fill('DECISION-2026');await page.getByRole('button',{name:'Xem trước công bố 2 đánh giá'}).click();await page.getByRole('button',{name:'Kiểm tra 2 hồ sơ',exact:true}).click();expect(s.writes).toEqual([]);await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(2);expect(s.writes.every(w=>w.body.expectedVersion===1&&w.body.decisionRef==='DECISION-2026')).toBe(true);});
test('HR bulk group intake refreshes the group version between each command',async({page})=>{
 const s=await setup(page,3);let version=1;const remaining=[id(1),id(2),id(3)];s.intercept=async r=>{const req=r.request(),p=new URL(req.url()).pathname;
  if(p.includes('/t3/groups/group/members')){
   if(req.method()==='GET')return r.fulfill({json:{groupId:'group',groupVersion:version,members:[],unassigned:remaining.map((c,i)=>({caseId:c,studentName:'Sinh viên '+i,state:'IN_PROGRESS'}))}}).then(()=>true);
   const b=req.postDataJSON();expect(b.expectedGroupVersion).toBe(version);remaining.splice(remaining.indexOf(b.caseId),1);version++;await r.fulfill({json:{caseRef:{caseId:b.caseId},groupVersion:version}});return true;
  }
  if(p.startsWith('/api/v1/t3/cases/')){const c=p.split('/').pop()!;await r.fulfill({json:{...item(1),caseId:c}});return true;}return false;
 };
 await open(page,'hr-group');await page.getByText('Thêm / chuyển nhiều sinh viên',{exact:true}).click();await page.getByRole('button',{name:'Chọn tất cả 3 sinh viên'}).click();await page.getByRole('button',{name:'Xem trước 3 sinh viên'}).click();await page.getByRole('button',{name:'Kiểm tra 3 hồ sơ',exact:true}).click();expect(s.writes).toEqual([]);await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(3);expect(s.writes.map(w=>w.body.expectedGroupVersion)).toEqual([1,2,3]);
});
test('school placement batch loads every page and uses organization-scoped commands',async({page})=>{
 const s=await setup(page,101);s.intercept=async r=>{const req=r.request(),u=new URL(req.url());if(u.pathname==='/api/v1/school/placements'){
  const p=Number(u.searchParams.get('page'));const rows=Array.from({length:p===0?100:1},(_,i)=>({placementId:id(p*100+i+1),cooperationId:'cooperation',schoolOrgId:'school',enterpriseOrgId:'enterprise',version:2,state:p===0?'ACTIVE':'PENDING_APPROVAL',effectiveAt:'2026-12-01T00:00:00Z',startDate:'2026-12-01',endDate:'2027-01-01'}));await r.fulfill({json:{content:rows,page:p,totalPages:2,totalElements:101}});return true;}
  if(req.method()==='POST'&&u.pathname.endsWith('/approve')){expect(req.headers()['x-organization-id']).toBe('school');await r.fulfill({json:{placementId:id(101),state:'APPROVED'}});return true;}return false;
 };
 await open(page,'placements');await page.getByText('Phê duyệt / kích hoạt nhiều hồ sơ tiếp nhận',{exact:true}).click();await page.getByRole('button',{name:'Tải toàn bộ kết quả tiếp nhận để chọn'}).click();await page.getByRole('button',{name:'Chọn tất cả hồ sơ đúng trạng thái'}).click();await expect(page.getByText('Đã chọn 1/101')).toBeVisible();await page.getByLabel('Căn cứ quyết định tiếp nhận hàng loạt').fill('DEMO-APPROVE');await page.getByRole('button',{name:'Xem trước 1 hồ sơ tiếp nhận'}).click();await page.getByRole('button',{name:'Kiểm tra 1 hồ sơ',exact:true}).click();expect(s.writes).toEqual([]);await ackRun(page);await expect(page.getByRole('cell',{name:'Thành công',exact:true})).toHaveCount(1);expect(s.writes).toHaveLength(1);
});

for(const reviewed of [1,16])test(`closure explains whole-placement report progress ${reviewed}/16 and future end date`,async({page})=>{
 const s=await setup(page,1);s.intercept=async r=>{const p=new URL(r.request().url()).pathname;
  if(p==='/api/v1/t3/cases/'+id(1)){await r.fulfill({json:{...item(1),placementId:id(50),studentUserId:id(60),startDate:'2026-12-20',endDate:'2027-03-31'}});return true;}
  if(p.endsWith('/close/readiness')){await r.fulfill({json:{caseId:id(1),version:1,active:true,endDateReached:false,allTasksCompleted:true,allReportsReviewed:reviewed===16,evaluationPublished:true,ready:false,endDate:'2027-03-31',requiredReportWeeks:16,reviewedReportWeeks:reviewed}});return true;}
  if(p.endsWith('/coordination-owners')){await r.fulfill({json:[]});return true;}
  if(['/api/v1/t3/school/issues','/api/v1/t3/calendar'].includes(p)){await r.fulfill({json:{content:[],page:0,totalPages:0,totalElements:0}});return true;}return false;};
 await open(page,'case');await page.getByRole('button',{name:'Tổng kết và kết thúc',exact:true}).click();
 await expect(page.locator('.case-readiness')).toContainText(`Báo cáo toàn đợt: ${reviewed}/16 tuần đã nhận xét`);
 await expect(page.locator('.case-readiness span').filter({hasText:'Báo cáo toàn đợt:'})).toHaveAttribute('data-ok',String(reviewed===16));
 await expect(page.locator('.t3-close-card [role="status"]')).toContainText('Đợt thực tập chưa kết thúc (ngày kết thúc: 31/03/2027)');
 await expect(page.getByText(/Bạn không cần nhận xét lại báo cáo đó/)).toHaveCount(reviewed===1?1:0);
 await page.getByLabel('Căn cứ quyết định đóng Case').fill('DEMO-READ-ONLY');await page.getByLabel('Mã lý do đóng Case').fill('NORMAL_COMPLETION');
 await expect(page.getByRole('button',{name:'Xác nhận đóng Case',exact:true})).toBeDisabled();expect(s.writes).toEqual([]);
});
