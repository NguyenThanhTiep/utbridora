import { test, expect, type Page, type Route } from '@playwright/test';
import type { Evaluation, Rubric, StudentResult } from '../src/modules/internship/evaluation';
import { hr,mentor,ids,me } from './fixtures/internship';
const caseId='00000000-0000-4000-8000-000000000001',termId='00000000-0000-4000-8000-000000000002';
const rubric:Rubric={templateId:'rubric',templateVersion:1,criteria:[{criterionCode:'Q',label:'Quality',weight:40},{criterionCode:'P',label:'Process',weight:60}]};
const draft=(patch:Partial<Evaluation>={}):Evaluation=>({evaluationId:'evaluation',caseId,template:rubric,scores:[{criterionCode:'Q',score:5,comment:'Private note',evidenceFileIds:[]},{criterionCode:'P',score:3,comment:null,evidenceFileIds:[]}],total100:76,state:'DRAFT',revisionNo:1,version:1,publishedAt:null,decisionRef:null,...patch});
const published=()=>draft({state:'PUBLISHED',publishedAt:'2026-11-14T03:00:00Z',decisionRef:'SCHOOL-1'});
const pageOf=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
const error=(errorCode:string)=>({errorCode,message:'fixture',requestId:'fixture',fieldErrors:[]});
async function setup(page:Page,current:Evaluation|null=draft()) {
  const state={current,result:{caseId,visibility:'VISIBLE',evaluation:published(),reasonCode:'VISIBLE'} as StudentResult,
    policy:{termId,schoolOrgId:'school',version:0,enabled:false}};
  const mutations:{path:string;body:Record<string,unknown>;key:string;context:string;csrf:string}[]=[];
  const paths:string[]=[];let intercept:((r:Route)=>Promise<boolean>)|undefined;
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1','');paths.push(path);
    if(req.method()!=='GET')mutations.push({path,body:req.postDataJSON(),key:req.headers()['idempotency-key'],context:req.headers()['x-context-assignment-id'],csrf:req.headers()['x-csrf-token']});
    if(intercept && await intercept(route))return;
    if(path==='/auth/csrf')return route.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'csrf-fixture'}});
    if(path==='/t3/me/results')return route.fulfill({json:state.result});
    if(path.includes('visibility')) {
      if(req.method()==='PUT')Object.assign(state.policy,req.postDataJSON(),{version:state.policy.version+1});
      return route.fulfill({json:state.policy});
    }
    if(path==='/t3/mentor-evaluation-templates')return route.fulfill({json:pageOf([{template:rubric,name:'Quality and process',groupId:null,caseId:null,managed:false}])});
    if(path==='/t3/school/evaluations')return route.fulfill({json:pageOf(state.current?[state.current]:[])});
    if(path.endsWith('/history'))return route.fulfill({json:pageOf([draft()])});
    if(path.startsWith('/t3/evaluations')) {
      if(req.method()==='GET')return route.fulfill(state.current?{json:url.searchParams.has('version')?draft():state.current}:{status:204});
      const body=req.postDataJSON();
      if(!state.current)state.current=draft({scores:body.scores});
      else {state.current={...state.current,version:state.current.version+1,...(body.scores?{scores:body.scores}:{})};}
      if(path.endsWith('/publish'))Object.assign(state.current,{state:'PUBLISHED',decisionRef:body.decisionRef,publishedAt:'2026-11-14T03:00:00Z'});
      if(path.endsWith('/submit'))state.current.state='SUBMITTED';
      if(path.endsWith('/revisions'))Object.assign(state.current,{state:'DRAFT',revisionNo:state.current.revisionNo+1,publishedAt:null,decisionRef:null});
      return route.fulfill({json:state.current});
    }
    return route.fulfill({status:404,json:error('RESOURCE_NOT_FOUND')});
  });
  return {state,mutations,paths,intercept:(handler:typeof intercept)=>{intercept=handler;}};
}
const open=(page:Page,role='mentor')=>page.goto('/tests/fixtures/internship-week4.html?role='+role);

for(const mode of ['name-and-code','code-only','anonymous'])test(`Mentor picker respects academic identity ${mode}`,async({page})=>{
 const s=await setup(page),name='Trần Minh Bình Demo',code='DC1426121001B';
 s.intercept(async r=>{
  const p=new URL(r.request().url()).pathname;
  if(p.endsWith('/context-assignments/me')){await r.fulfill({json:[{...mentor,validUntil:'2099-01-01T00:00:00Z'}]});return true;}
  if(p.endsWith('/mentors/me/groups')){await r.fulfill({json:pageOf([{groupId:ids.group,name:'Nhóm thực hành',caseIds:[caseId]}])});return true;}
  if(p.endsWith('/members')){await r.fulfill({json:{members:[{caseId,studentName:mode==='name-and-code'?name:null,studentCode:mode==='anonymous'?null:code}]}});return true;}
  return false;
 });
 if(mode==='anonymous')await page.setViewportSize({width:320,height:844});
 await open(page,'root');
 const assignment=page.getByRole('combobox',{name:'Phân công đánh giá',exact:true});
 await assignment.selectOption(ids.mentor);
 await expect(assignment.locator('option:checked')).toContainText('Nhóm thực hành');
 const chooser=page.locator('.ev-case-chooser');
 await expect(chooser.getByRole('link',{name:'Nộp đánh giá cho nhiều sinh viên',exact:true})).toHaveAttribute('href','/workspace/operations');
 const choice=page.getByRole('group',{name:'Danh sách sinh viên trong nhóm',exact:true}).getByRole('button');
 await expect(choice).toContainText(mode==='name-and-code'?name:mode==='code-only'?code:'Sinh viên 1');
 if(mode!=='name-and-code')await expect(choice).not.toContainText(name);
 if(mode==='anonymous')await expect(choice).not.toContainText(code);else await expect(choice).toContainText('MSSV: '+code);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 expect(s.mutations).toEqual([]);
});

for(const width of [1440,1920]) test(`Mentor workbench keeps three criteria and actions compact at ${width}px`,async({page},testInfo)=>{
  const template={...rubric,criteria:[{criterionCode:'A',label:'Chất lượng công việc',weight:30},{criterionCode:'B',label:'Tiến độ thực hiện',weight:35},{criterionCode:'C',label:'Phối hợp và trách nhiệm',weight:35}]};
  const s=await setup(page,draft({template,total100:73,scores:template.criteria.map((c,i)=>({criterionCode:c.criterionCode,score:i===1?3:4,comment:'Nhận xét dựa trên nhiệm vụ đã hoàn thành.',evidenceFileIds:[]}))}));
  await page.setViewportSize({width,height:900});await open(page);
  await expect(page.locator('.mew-total')).toContainText('73.00');
  await expect(page.getByText('3/3 tiêu chí đã có điểm hợp lệ',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Mẫu trong phạm vi được giao')).toBeHidden();
  await expect(page.getByRole('button',{name:'Lưu đánh giá',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Nộp đánh giá',exact:true})).toBeEnabled();
  await page.getByRole('textbox',{name:'Nhận xét Phối hợp và trách nhiệm',exact:true}).scrollIntoViewIfNeeded();
  await expect(page.getByRole('textbox',{name:'Nhận xét Phối hợp và trách nhiệm',exact:true})).toBeInViewport();
  await expect(page.getByRole('button',{name:'Nộp đánh giá',exact:true})).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath(`MENTOR_WORKBENCH_${width}.png`),fullPage:true});
  expect(s.mutations).toEqual([]);
});

test('Mentor workbench preserves scores comments and selected upload across tabs and criteria',async({page})=>{
  const s=await setup(page);await open(page);
  await page.getByLabel('Điểm Quality (0–5)',{exact:true}).fill('4.25');
  await page.getByLabel('Nhận xét Quality',{exact:true}).fill('Chưa lưu, giữ nguyên khi đổi tab.');
  await page.getByLabel('Điểm Process (0–5)', { exact: true }).fill('2.75');
  await page.getByRole('tab',{name:/^Minh chứng/}).click();
  const active=page.locator('.t3-criterion-evidence:not([hidden])');
  await active.getByLabel('Tệp minh chứng đánh giá',{exact:true}).setInputFiles({name:'bang-khoi-luong.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 fixture')});
  await page.getByLabel('Tiêu chí nhận minh chứng').selectOption('1');
  await expect(active.getByRole('button',{name:'Tải tệp đánh giá',exact:true})).toBeDisabled();
  await page.getByRole('tab',{name:'Chấm điểm',exact:true}).click();
  await expect(page.getByLabel('Điểm Quality (0–5)',{exact:true})).toHaveValue('4.25');
  await expect(page.getByLabel('Điểm Process (0–5)', { exact: true })).toHaveValue('2.75');
  await expect(page.getByLabel('Nhận xét Quality',{exact:true})).toHaveValue('Chưa lưu, giữ nguyên khi đổi tab.');
  await expect(page.getByRole('button',{name:'Nộp đánh giá',exact:true})).toBeDisabled();
  await page.getByRole('tab',{name:/^Minh chứng/}).click();await page.getByLabel('Tiêu chí nhận minh chứng').selectOption('0');
  await expect(active.getByText('bang-khoi-luong.pdf',{exact:true})).toBeVisible();
  await expect(active.getByRole('button',{name:'Tải tệp đánh giá',exact:true})).toBeEnabled();expect(s.mutations).toEqual([]);
});

test('Mentor history cancellation preserves draft and published result has read only evidence tab',async({page})=>{
  const s=await setup(page,draft({version:3}));await open(page);
  await page.getByLabel('Nhận xét Quality',{exact:true}).fill('Giữ lại');await page.getByRole('tab',{name:'Lịch sử',exact:true}).click();
  page.once('dialog',d=>d.dismiss());await page.getByLabel('Lịch sử đánh giá').selectOption('1');
  await expect(page.getByLabel('Lịch sử đánh giá')).toHaveValue('');
  await page.getByRole('tab',{name:'Chấm điểm',exact:true}).click();await expect(page.getByLabel('Nhận xét Quality',{exact:true})).toHaveValue('Giữ lại');
  expect(s.mutations).toEqual([]);
  await page.goto('about:blank');s.state.current=published();await open(page);
  await expect(page.getByRole('button',{name:'Nộp đánh giá',exact:true})).toHaveCount(0);
  await page.getByRole('tab',{name:/^Minh chứng/}).click();await expect(page.getByRole('heading',{name:'Minh chứng đã lưu',exact:true})).toBeVisible();
  await expect(page.getByLabel('Tệp minh chứng đánh giá',{exact:true})).toHaveCount(0);expect(s.mutations).toEqual([]);
});
test('Mentor creates a scoped template then grades immediately with numeric weights',async({page},testInfo)=>{
  const s=await setup(page,null);const choices:unknown[]=[];
  s.intercept(async r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    if(path.endsWith('/mentor-evaluation-templates')) {
      if(req.method()==='GET'){await r.fulfill({json:pageOf(choices)});return true;}
      const body=req.postDataJSON();const created={template:{templateId:'new-template',templateVersion:1,criteria:body.criteria},name:body.name,groupId:'group',caseId:null,managed:true};
      choices.push(created);await r.fulfill({status:201,json:created});return true;
    }return false;
  });
  await page.setViewportSize({width:1440,height:1000});await open(page);
  await expect(page.getByText('Chưa có mẫu đánh giá phù hợp',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'+ Tạo mẫu đánh giá',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Tạo mẫu đánh giá',exact:true});
  await dialog.getByLabel('Tên mẫu đánh giá',{exact:true}).fill('Đánh giá thực hành xây dựng');
  await dialog.getByLabel('Tên tiêu chí 1',{exact:true}).fill('Chất lượng sản phẩm');await dialog.getByLabel('Trọng số 1 (%)',{exact:true}).fill('60');
  const save=dialog.getByRole('button',{name:'Lưu mẫu và dùng để chấm'});await expect(save).toBeDisabled();
  await dialog.getByRole('button',{name:'+ Thêm tiêu chí',exact:true}).click();
  await dialog.getByLabel('Tên tiêu chí 2',{exact:true}).fill('Phối hợp và tiến độ');await dialog.getByLabel('Trọng số 2 (%)',{exact:true}).fill('40');
  await expect(save).toBeEnabled();await expect(dialog.getByText('Tổng 100% / 100%')).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('MENTOR_TEMPLATE_1440.png')});await save.click();
  await expect(dialog).toHaveCount(0);await expect(page.getByLabel('Mẫu đánh giá áp dụng')).toHaveValue('new-template:1');
  const m=s.mutations[0];expect(m.body).toEqual({caseId,name:'Đánh giá thực hành xây dựng',criteria:[{criterionCode:'C1',label:'Chất lượng sản phẩm',weight:60},{criterionCode:'C2',label:'Phối hợp và tiến độ',weight:40}]});
  expect(m.context).toBe('mentor-context');expect(m.csrf).toBe('csrf-fixture');expect(m.key).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.getByLabel('Điểm Chất lượng sản phẩm (0–5)',{exact:true})).toHaveValue('');
  await page.getByLabel('Điểm Chất lượng sản phẩm (0–5)',{exact:true}).fill('4');await page.getByLabel('Điểm Phối hợp và tiến độ (0–5)',{exact:true}).fill('5');
  await expect(page.locator('.mew-total')).toContainText('88.00');
  await page.getByRole('button',{name:'Tạo bản nháp đánh giá',exact:true}).click();
  expect(s.mutations[1].body).toMatchObject({caseId,templateId:'new-template',templateVersion:1});
});
test('Mentor template version conflict retains editor and prevents accidental close of unsaved input',async({page})=>{
  const s=await setup(page,null);s.intercept(async r=>{
    const p=new URL(r.request().url()).pathname;
    if(p.endsWith('/mentor-evaluation-templates')){await r.fulfill({json:pageOf([{template:rubric,name:'Group evaluation',groupId:'group',caseId:null,managed:true}])});return true;}
    if(p.endsWith('/versions')){await r.fulfill({status:409,json:error('VERSION_CONFLICT')});return true;}return false;
  });await open(page);await page.getByLabel('Mẫu đánh giá áp dụng').selectOption('rubric:1');
  await page.getByRole('button',{name:'Tạo phiên bản mới',exact:true}).click();
  const d=page.getByRole('dialog',{name:'Tạo phiên bản mẫu đánh giá'});await d.getByLabel('Tên mẫu đánh giá',{exact:true}).fill('New version');
  page.once('dialog',dialog=>dialog.dismiss());await page.keyboard.press('Escape');await expect(d).toBeVisible();
  await d.getByRole('button',{name:'Lưu phiên bản mới',exact:true}).click();await expect(d.getByRole('alert')).toContainText('VERSION_CONFLICT');
  await expect(d.getByLabel('Tên mẫu đánh giá',{exact:true})).toHaveValue('New version');expect(s.mutations[0].body.expectedVersion).toBe(1);
});
test('Mentor template uncertain creation retries the same operation and blocks dismiss',async({page})=>{
  const s=await setup(page,null);let fail=true;
  s.intercept(async r=>{if(r.request().method()==='POST' && new URL(r.request().url()).pathname.endsWith('/mentor-evaluation-templates')){
    if(fail){fail=false;await r.abort('failed');}else{const b=r.request().postDataJSON();await r.fulfill({status:201,json:{template:{...rubric,criteria:b.criteria},name:b.name,groupId:'group',caseId:null,managed:true}});}return true;
  }return false;});await open(page);await page.getByRole('button',{name:'+ Tạo mẫu đánh giá',exact:true}).click();
  const d=page.getByRole('dialog',{name:'Tạo mẫu đánh giá',exact:true});await d.getByLabel('Tên mẫu đánh giá',{exact:true}).fill('Assessment');
  await d.getByLabel('Tên tiêu chí 1',{exact:true}).fill('Quality');await d.getByLabel('Trọng số 1 (%)',{exact:true}).fill('100');
  await d.getByRole('button',{name:'Lưu mẫu và dùng để chấm'}).click();await expect(d.getByLabel('Tên mẫu đánh giá',{exact:true})).toBeDisabled();
  await page.keyboard.press('Escape');await expect(d).toBeVisible();await d.getByRole('button',{name:'Thử lại thao tác vừa gửi'}).click();
  await expect(d).toHaveCount(0);expect(s.mutations[1]).toEqual(s.mutations[0]);
});
test('Mentor can prepare a new group template after submission without changing the saved grade',async({page})=>{
  const s=await setup(page,draft({state:'SUBMITTED'}));s.intercept(async r=>{
    if(new URL(r.request().url()).pathname.endsWith('/mentor-evaluation-templates')&&r.request().method()==='POST'){
      const b=r.request().postDataJSON();await r.fulfill({status:201,json:{template:{...rubric,criteria:b.criteria},name:b.name,groupId:'group',caseId:null,managed:true}});return true;
    }return false;
  });await open(page);await page.getByText('Quản lý mẫu đánh giá của nhóm',{exact:true}).click();await page.getByRole('button',{name:'+ Tạo mẫu đánh giá',exact:true}).click();
  const d=page.getByRole('dialog',{name:'Tạo mẫu đánh giá',exact:true});await d.getByLabel('Tên mẫu đánh giá',{exact:true}).fill('Next evaluations');await d.getByLabel('Tên tiêu chí 1',{exact:true}).fill('Quality');await d.getByLabel('Trọng số 1 (%)',{exact:true}).fill('100');await d.getByRole('button',{name:'Lưu mẫu đánh giá',exact:true}).click();
  await expect(d).toHaveCount(0);expect(s.mutations).toHaveLength(1);expect(s.state.current).toEqual(draft({state:'SUBMITTED'}));await expect(page.getByRole('tabpanel',{name:'Chấm điểm',exact:true}).getByText('Private note',{exact:true})).toBeVisible();
});
test('T3-12 204 rubric requires explicit scores and sends numeric DTO, context, CSRF and key',async({page})=>{
  const s=await setup(page,null);await open(page);await page.getByLabel('Mẫu đánh giá áp dụng').selectOption('rubric:1');
  const save=page.getByRole('button',{name:'Tạo bản nháp đánh giá'});await expect(save).toBeDisabled();
  await page.getByLabel('Điểm Quality (0–5)',{exact:true}).fill('5');await page.getByLabel('Điểm Process (0–5)',{exact:true}).fill('3');
  await expect(page.locator('.mew-total')).toContainText('76.00');await save.click();
  await expect(page.getByRole('button',{name:'Nộp đánh giá',exact:true})).toBeEnabled();
  expect(s.mutations[0]).toMatchObject({body:{caseId,templateId:'rubric',templateVersion:1,scores:[{criterionCode:'Q',score:5},{criterionCode:'P',score:3}]},context:'mentor-context',csrf:'csrf-fixture'});
  expect(s.mutations[0].key).toMatch(/^[0-9a-f-]{36}$/);
});
test('T3-12 conflict preserves draft and explicit refresh uses latest version',async({page})=>{
  const s=await setup(page);let conflict=true;s.intercept(async r=>{if(r.request().method()==='PUT' && conflict){conflict=false;s.state.current!.version=7;await r.fulfill({status:409,json:error('VERSION_CONFLICT')});return true;}return false;});
  await open(page);await page.getByLabel('Nhận xét Quality',{exact:true}).fill('Giữ bản nháp');await page.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('VERSION_CONFLICT');await page.getByRole('button',{name:'Tải lại đánh giá',exact:true}).click();
  await expect(page.locator('.mew-overview').getByText(/Lần đánh giá 1 · Bản lưu 7/)).toBeVisible();await expect(page.getByLabel('Nhận xét Quality',{exact:true})).toHaveValue('Giữ bản nháp');
  await page.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();await expect.poll(()=>s.mutations.length).toBe(2);
    expect(s.mutations[1].body.scores).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ criterionCode: 'Q', comment: 'Giữ bản nháp' }),
    ]),
  );
});
test('T3-12 uncertain mutation retries identical payload/key and locks edits',async({page})=>{
  const s=await setup(page);let fail=true;s.intercept(async r=>{if(r.request().method()==='PUT' && fail){fail=false;await r.abort('failed');return true;}return false;});
  await open(page);await page.getByLabel('Nhận xét Quality',{exact:true}).fill('Retry note');await page.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();
  await expect(page.getByLabel('Nhận xét Quality',{exact:true})).toBeDisabled();await page.getByRole('button',{name:'Thử lại thao tác vừa gửi'}).click();
  await expect.poll(()=>s.mutations.length).toBe(2);expect(s.mutations[1]).toEqual(s.mutations[0]);
});
test('T3-12 immutable historical version is read only and wrong version closes view',async({page})=>{
  const s=await setup(page,draft({version:3}));await open(page);await page.getByRole('tab',{name:'Lịch sử',exact:true}).click();await page.getByLabel('Lịch sử đánh giá').selectOption('1');
  await expect(page.getByText(/Lần đánh giá 1 · Bản lưu 1/)).toBeVisible();await expect(page.getByLabel('Nhận xét Quality',{exact:true})).toHaveCount(0);
  await expect(page.getByLabel('Nhận xét Process', { exact: true })).toHaveCount(0);
  s.intercept(async r=>{if(r.request().url().includes('?version=1')){await r.fulfill({json:draft({version:2})});return true;}return false;});
  await page.getByRole('button',{name:'Tải lại đánh giá',exact:true}).click();await expect(page.getByText('Đã đóng dữ liệu fixture')).toBeVisible();
  await expect(page.getByText(/Lần đánh giá 1 · Bản lưu 1/)).toHaveCount(0);
});
test('T3-12 missing CASE=false policy can be explicitly created with expectedVersion zero',async({page})=>{
  const s=await setup(page);Object.assign(s.state.policy, { scope: 'CASE', caseId });
  await open(page,'hr');await expect(page.getByText('Kế thừa toàn kỳ', { exact: true })).toBeVisible();
  await page.getByRole('button',{name:'Lưu quyền xem điểm'}).click();
  await expect(page.getByText('Trạng thái đã lưu: Đang tắt')).toBeVisible();expect(s.mutations[0]).toMatchObject({body:{expectedVersion:0,enabled:false},context:'hr-context'});
  await expect(page.getByRole('button',{name:'Lưu quyền xem điểm'})).toBeDisabled();
});
test('T3-12 School publish requires decision and preserves expectedVersion',async({page})=>{
  const s=await setup(page,draft({state:'SUBMITTED',version:4}));await open(page,'school');await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();
  const publish=page.getByRole('button',{name:'Công bố điểm',exact:true});await expect(publish).toBeDisabled();await page.getByLabel('Căn cứ quyết định').fill('x'.repeat(121));await expect(publish).toBeDisabled();
    await page.getByLabel('Căn cứ quyết định').fill('   ');
  await expect(publish).toBeDisabled();
  expect(s.mutations).toHaveLength(0);
  await page.getByLabel('Căn cứ quyết định').fill(' DECISION-1 ');await publish.click();await expect(page.getByRole('button',{name:/Hồ sơ .*Đã công bố/})).toBeVisible();
  expect(s.mutations[0]).toMatchObject({path:'/t3/evaluations/evaluation/publish',body:{expectedVersion:4,decisionRef:'DECISION-1'}});
});
test('T3-12 student reload HIDDEN removes all cached scores and uses only results API',async({page})=>{
  const s=await setup(page);await open(page,'student');await expect(page.getByRole('heading',{name:'Điểm tổng 76 / 100'})).toBeVisible();
  s.state.result={caseId,visibility:'HIDDEN',evaluation:null,reasonCode:'NOT_AVAILABLE'};await page.getByRole('button',{name:'Tải lại kết quả'}).click();
  await expect(page.getByText('Kết quả chưa được phép hiển thị.')).toBeVisible();await expect(page.getByText('Private note')).toHaveCount(0);expect(new Set(s.paths)).toEqual(new Set(['/t3/me/results']));
  await expect(page.getByRole('heading', { name: 'Điểm tổng 76 / 100', exact: true })).toHaveCount(0);
});
test('T3-12 student rejects accidental draft payload and removes visible data on 404',async({page})=>{
  const s=await setup(page);s.state.result.evaluation=draft();await open(page,'student');await expect(page.getByRole('alert')).toContainText('Không thể xác nhận');await expect(page.getByText('Private note')).toHaveCount(0);
  s.state.result.evaluation=published();await page.getByRole('button',{name:'Tải lại kết quả'}).click();await expect(page.getByText('Private note')).toBeVisible();
  s.intercept(async r=>{await r.fulfill({status:404,json:error('RESOURCE_NOT_FOUND')});return true;});await page.getByRole('button',{name:'Tải lại kết quả'}).click();
  await expect(page.getByText('Đã đóng dữ liệu fixture')).toBeVisible();await expect(page.getByText('Private note')).toHaveCount(0);
});
test('T3-12 changing case clears old result immediately and rejects mismatched response', async ({ page }) => {
  await setup(page);
  await open(page, 'student');

  const oldScore = page.getByRole('heading', { name: 'Điểm tổng 76 / 100', exact: true });
  await expect(oldScore).toBeVisible();
  await expect(page.getByText('Private note')).toBeVisible();

  await page.getByRole('button', { name: 'Đổi hồ sơ fixture' }).click();

  await expect(oldScore).toHaveCount(0);
  await expect(page.getByText('Private note')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Không thể xác nhận');
});
test('student evaluation opens a single owned placement by name and fits a small screen', async ({ page }) => {
  const s = await setup(page);
  s.intercept(async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/t3/me/cases')) {
      await route.fulfill({ json: pageOf([{ caseId, studentUserId: me.userId, enterpriseName: 'Công ty Minh Họa' }]) });
    } else if (path.endsWith('/invitations/me')) {
      await route.fulfill({ json: pageOf([{ placementId: 'placement', state: 'ACCEPTED',
        title: 'DEMO-0112-A - Thực tập kiểm soát chất lượng', enterpriseName: 'Công ty Minh Họa' }]) });
    } else if (path.endsWith('/t3/cases/' + caseId)) {
      await route.fulfill({ json: { caseId, placementId: 'placement' } });
    } else return false;
    return true;
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, 'student-root');
  await expect(page.getByText('Thực tập kiểm soát chất lượng', { exact: true })).toBeVisible();
  await expect(page.getByText('Công ty Minh Họa', { exact: true })).toBeVisible();
const score = page.getByRole('heading', { name: 'Điểm tổng 76 / 100', exact: true });
await expect(score).toBeVisible();
await score.scrollIntoViewIfNeeded();
await expect(score).toBeInViewport();
  await expect(page.getByText('Đã công bố', { exact: true })).toBeVisible();
  await expect(page.getByText(/PUBLISHED|Revision|Version|SCHOOL-1|DEMO-0112/)).toHaveCount(0);
  await expect(page.getByLabel('Mã hồ sơ thực tập')).toBeHidden();
  expect(s.paths).not.toContain('/t3/tasks');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByText('Mở hồ sơ khác', { exact: true }).click();
  await expect(page.getByLabel('Mã hồ sơ thực tập')).toBeVisible();
});
test('T3-12 rubric editor fits 320px and keyboard input validates before save',async({page})=>{
  await setup(page);await page.setViewportSize({width:320,height:740});await open(page);
  const input=page.getByLabel('Điểm Quality (0–5)',{exact:true});await input.fill('5.001');await input.press('Tab');await expect(page.getByLabel('Nhận xét Quality',{exact:true})).toBeFocused();
  await expect(page.getByRole('button',{name:'Lưu đánh giá',exact:true})).toBeDisabled();
    await input.fill('4.5');
  await input.press('Tab');
  await expect(page.getByLabel('Nhận xét Quality', { exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Lưu đánh giá', exact: true })).toBeEnabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
test('T3-12 group-scoped HR has only CASE policy and revoked session closes it',async({page})=>{
  const s=await setup(page);s.intercept(async r=>{
    const url=new URL(r.request().url());
    if(url.pathname.endsWith('/context-assignments/me')){await r.fulfill({json:[{...hr,validUntil:'2099-01-01T00:00:00Z',scope:{...hr.scope,groupId:ids.group}}]});return true;}
    if(url.pathname.includes('grade-visibility')){await r.fulfill({json:{enterpriseOrgId:ids.enterprise,termId:ids.term,caseId,scope:'CASE',enabled:false,version:0}});return true;}
    return false;
  });await open(page,'root');await page.getByRole('combobox',{name:'Phân công đánh giá',exact:true}).selectOption(ids.hr);
  await expect(page.getByLabel('Phạm vi chính sách')).toHaveCount(0);await page.getByLabel('Mã hồ sơ thực tập',{exact:true}).fill(caseId);
  await page.getByRole('button',{name:'Mở đánh giá hồ sơ'}).click();await expect(page.getByRole('region',{name:'Quyền xem điểm theo hồ sơ'})).toBeVisible();
  const conditions=page.getByRole('region',{name:'Ba điều kiện hiển thị điểm'});
  await expect(conditions.getByText('Theo từng hồ sơ',{exact:true})).toBeVisible();
  await expect(conditions.getByText('Do nhà trường quản lý',{exact:true})).toBeVisible();
  await expect(conditions.getByText('Kế thừa toàn kỳ',{exact:true})).toBeVisible();
  await page.getByLabel('Cho phép sinh viên xem điểm').check();
  await expect(conditions.getByText('Kế thừa toàn kỳ',{exact:true})).toBeVisible();
  expect(s.paths.some(p=>p.includes('school/evaluations'))).toBe(false);await expect(page.getByRole('button',{name:'Công bố điểm',exact:true})).toHaveCount(0);
  await page.evaluate(()=>window.dispatchEvent(new Event('session-expired')));await expect(page.getByText('Quyền truy cập đã thay đổi. Dữ liệu đánh giá đã được đóng.')).toBeVisible();
  await expect(page.getByRole('region',{name:'Quyền xem điểm theo hồ sơ'})).toHaveCount(0);
});
test('HR evaluation panels align and reload keeps the selected assignment', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await setup(page);
  const first = { ...hr, validUntil: '2099-01-01T00:00:00Z' };
  const second = { ...first, id: ids.other };
  s.intercept(async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/context-assignments/me')) {
      await route.fulfill({ json: [first, second] });
      return true;
    }
    if (path.endsWith('/grade-visibility')) {
      await route.fulfill({ json: { enterpriseOrgId: ids.enterprise, termId: ids.term, caseId: null, scope: 'ORGANIZATION_TERM', enabled: true, version: 2 } });
      return true;
    }
    return false;
  });
  await open(page, 'root');
  const assignment = page.getByRole('combobox', { name: 'Phân công đánh giá' });
  await assignment.selectOption(second.id);
  await page.locator('.ev-scope-bar').getByRole('button', { name: 'Tải lại', exact: true }).click();
  await expect(assignment).toHaveValue(second.id);
  const policy = page.getByRole('region', { name: 'Quyền xem điểm doanh nghiệp/kỳ' });
  await expect(policy.getByRole('checkbox')).toBeChecked();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => {
      const scope = await page.locator('.ev-scope-bar').boundingBox();
      const modes = await page.locator('.ev-mode-bar').boundingBox();
      const settings = await policy.boundingBox();
      return !!scope && !!modes && !!settings && Math.abs(scope.width - settings.width) < 1 && Math.abs(modes.width - settings.width) < 1;
    }).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
test('T3-12 Mentor context expiry unmounts private draft without another request',async({page})=>{
  await page.clock.install({time:new Date('2026-11-14T03:00:00Z')});const s=await setup(page);
  s.intercept(async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith('/context-assignments/me')){await r.fulfill({json:[{...mentor,validUntil:'2026-11-14T03:00:10Z'}]});return true;}
    if(path.endsWith('/mentors/me/groups')){await r.fulfill({json:pageOf([{groupId:ids.group,caseIds:[caseId]}])});return true;}return false;
  });await open(page,'root');await page.getByRole('combobox',{name:'Phân công đánh giá',exact:true}).selectOption(ids.mentor);
  await page.getByRole('group', { name: 'Danh sách sinh viên trong nhóm', exact: true }).getByRole('button', { name: new RegExp(caseId.slice(-6), 'i') }).click();await expect(page.getByRole('region',{name:'Nội dung đánh giá'}).getByText('Private note',{exact:true})).toBeVisible();
  await page.clock.fastForward(11000);await expect(page.getByText('Private note',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Nhận xét Quality',{exact:true})).toHaveCount(0);
  await expect(page.getByText('Chưa có phân công Mentor/HR phù hợp còn hiệu lực.')).toBeVisible();
});

test('DEV06 School conflict reload preserves decision and reason, then uses current version',async({page})=>{
  const s=await setup(page,draft({state:'SUBMITTED',version:4}));let conflict=true;
  s.intercept(async r=>{if(r.request().url().endsWith('/publish') && conflict){conflict=false;s.state.current!.version=8;
    await r.fulfill({status:409,json:error('VERSION_CONFLICT')});return true;}return false;});
  await open(page,'school');await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();
  await page.getByLabel('Căn cứ quyết định').fill(' DECISION-RETRY ');
  await page.getByLabel('Mã lý do chỉnh sửa').fill('CORRECTION');
  await page.getByRole('button',{name:'Công bố điểm',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('VERSION_CONFLICT');
  await page.getByRole('button',{name:'Tải lại đánh giá đang chọn'}).click();
  await expect(page.getByRole('button',{name:'Công bố điểm',exact:true})).toBeEnabled();
  await expect(page.getByLabel('Căn cứ quyết định')).toHaveValue(' DECISION-RETRY ');
  await expect(page.getByLabel('Mã lý do chỉnh sửa')).toHaveValue('CORRECTION');
  await page.getByRole('button',{name:'Công bố điểm',exact:true}).click();
  await expect(page.getByText(/Đã công bố điểm\. Sinh viên/)).toBeVisible();
  expect(s.mutations[1].body).toEqual({expectedVersion:8,decisionRef:'DECISION-RETRY'});
  expect(s.mutations[1].key).not.toBe(s.mutations[0].key);
  expect(s.paths.some(p=>p.endsWith('/history') || p==='/t3/evaluations/evaluation')).toBe(false);
});

test('DEV06 School revision shows DRAFT and preserves previously published student result',async({page})=>{
  const s=await setup(page,published());await open(page,'school');
  await page.getByRole('button',{name:/Hồ sơ .*Đã công bố/}).click();
  await page.getByLabel('Căn cứ quyết định').fill('REVISION-1');await page.getByLabel('Mã lý do chỉnh sửa').fill('CORRECTION');
  await page.getByRole('button',{name:'Tạo bản chỉnh sửa'}).click();
  await page.getByRole('button',{name:/Hồ sơ .*Bản nháp/}).click();
  await expect(page.getByText(/Đang chờ Mentor hoàn thiện/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Công bố điểm',exact:true})).toHaveCount(0);
  expect(s.mutations[0].body).toEqual({expectedVersion:1,decisionRef:'REVISION-1',reasonCode:'CORRECTION'});
  await open(page,'student');await expect(page.getByRole('heading',{name:'Điểm tổng 76 / 100'})).toBeVisible();
});

test('school evaluation shows the authorized student name and a readable demo decision', async ({page}) => {
  await setup(page, draft({
    state: 'PUBLISHED',
    studentName: 'Nguyễn Minh Anh',
    publishedAt: '2026-11-25T00:00:00Z',
    decisionRef: 'utb-synth-20261128-v1/EVALUATION/12/0/2',
  }));
  await open(page, 'school');
  const table = page.getByRole('region', { name: 'Danh sách kết quả' });
  await expect(table.getByRole('rowheader', { name: 'Nguyễn Minh Anh' })).toBeVisible();
  await table.getByRole('button', { name: 'Nguyễn Minh Anh · Đã công bố' }).click();
  const detail = page.getByRole('dialog', { name: 'Chi tiết đánh giá' });
  await expect(detail.getByText('Nguyễn Minh Anh', { exact: true })).toBeVisible();
  await expect(detail.getByText('Đánh giá mẫu', { exact: true })).toBeVisible();
  await expect(detail).not.toContainText('utb-synth');
});

test('DEV06 policy conflict keeps unsaved choice across reload, persists after browser reload',async({page})=>{
  const s=await setup(page);let conflict=true;s.intercept(async r=>{
    if(r.request().method()==='PUT' && conflict){conflict=false;s.state.policy.version=4;
      await r.fulfill({status:409,json:error('VERSION_CONFLICT')});return true;}return false;});
  await open(page,'hr');await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Lưu quyền xem điểm'}).click();
  await expect(page.getByRole('alert')).toContainText('VERSION_CONFLICT');await page.getByRole('button',{name:'Tải lại chính sách'}).click();
  await expect(page.getByText('Trạng thái đã lưu: Đang tắt')).toBeVisible();await expect(page.getByRole('checkbox')).toBeChecked();
  await page.getByRole('button',{name:'Lưu quyền xem điểm'}).click();await expect(page.getByText('Trạng thái đã lưu: Đang bật')).toBeVisible();
  expect(s.mutations[1].body).toEqual({expectedVersion:4,enabled:true});
  await page.reload();await expect(page.getByRole('checkbox')).toBeChecked();
});

test('DEV06 School filter uses scoped list, empty state and removes old decision',async({page})=>{
  const s=await setup(page,draft({state:'SUBMITTED'}));let query='';
  s.intercept(async r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/school/evaluations') && u.searchParams.has('caseId')){
    query=u.search;await r.fulfill({json:pageOf([])});return true;}return false;});
  await open(page,'school');await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();await page.getByLabel('Căn cứ quyết định').fill('PRIVATE-DRAFT');
    await expect(page.getByLabel('Căn cứ quyết định')).toHaveValue('PRIVATE-DRAFT');
  await page.getByRole('dialog',{name:'Chi tiết đánh giá'}).getByRole('button',{name:'Đóng',exact:true}).click();
  await page.getByLabel('Lọc theo mã hồ sơ').fill(caseId);await page.getByRole('button',{name:'Áp dụng bộ lọc'}).click();
  await expect(page.getByText(/Chưa có đánh giá trong phạm vi này/)).toBeVisible();
  expect(query).toContain('termId='+termId);expect(query).toContain('caseId='+caseId);
  await expect(page.getByLabel('Căn cứ quyết định')).toHaveCount(0);
  await page.getByLabel('Lọc theo mã hồ sơ').fill('');await page.getByRole('button',{name:'Áp dụng bộ lọc'}).click();
  await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();await expect(page.getByLabel('Căn cứ quyết định')).toHaveValue('');
    expect(s.mutations).toHaveLength(0);
});

test('DEV06 School revoked access clears private score and draft on refresh',async({page})=>{
  const s=await setup(page,draft({state:'SUBMITTED'}));await open(page,'school');
  await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();await page.getByLabel('Căn cứ quyết định').fill('PRIVATE-DRAFT');
  s.intercept(async r=>{await r.fulfill({status:403,json:error('ACCESS_DENIED')});return true;});
  await page.getByRole('button',{name:'Tải lại đánh giá đang chọn'}).click();await expect(page.getByText('Đã đóng dữ liệu fixture')).toBeVisible();
  await expect(page.getByText('Private note')).toHaveCount(0);await expect(page.getByLabel('Căn cứ quyết định')).toHaveCount(0);
});

test('DEV06 School uncertain publish locks selection and retries same key/body',async({page})=>{
  const s=await setup(page,draft({state:'SUBMITTED'}));let fail=true;s.intercept(async r=>{
    if(r.request().url().endsWith('/publish') && fail){fail=false;await r.abort('failed');return true;}return false;});
  await open(page,'school');await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();await page.getByLabel('Căn cứ quyết định').fill('RETRY');
  await page.getByRole('button',{name:'Công bố điểm',exact:true}).click();await expect(page.getByRole('button',{name:'Thử lại thao tác vừa gửi'})).toBeVisible();
  await expect(page.getByLabel('Lọc trạng thái đánh giá')).toBeDisabled();await expect(page.getByLabel('Căn cứ quyết định')).toBeDisabled();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Đóng',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Thử lại thao tác vừa gửi'}).click();await expect.poll(()=>s.mutations.length).toBe(2);expect(s.mutations[1]).toEqual(s.mutations[0]);
});

test('DEV06 School desktop and mobile layout has no horizontal overflow',async({page},testInfo)=>{
  const fixture = await setup(page);
  fixture.intercept(async route => {
    if (!new URL(route.request().url()).pathname.endsWith('/t3/school/evaluations')) return false;
    const evaluations = Array.from({ length: 41 }, (_, index) => draft({
      evaluationId: 'evaluation-' + index,
      caseId: '00000000-0000-4000-8000-' + String(1_000_000 + index).padStart(12,'0'),
      state: index % 2 === 0 ? 'DRAFT' : 'SUBMITTED',
    }));
    await route.fulfill({json:pageOf(evaluations)});
    return true;
  });
  await open(page,'school');
  const list = page.getByRole('region',{name:'Danh sách kết quả'});
  await expect(list.getByRole('row')).toHaveCount(42);
  await list.evaluate(element => { element.scrollTop = 160; });
  const headerOffset = await list.evaluate(element =>
    element.querySelector('thead th')!.getBoundingClientRect().top - element.getBoundingClientRect().top);
  expect(headerOffset).toBeLessThan(3);
  expect(headerOffset).toBeGreaterThanOrEqual(0);
  for(const width of [1440,768,375,320]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect.poll(() => list.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThan(2);
    await page.screenshot({path:testInfo.outputPath('school-'+width+'.png'),fullPage:true});
    await list.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).first().click();
    const dialog = page.getByRole('dialog',{name:'Chi tiết đánh giá'});
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThan(2);
    await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
  }
});

test('DEV06 School changing term clears policy draft and selected decision',async({page})=>{
  const s=await setup(page,draft({state:'SUBMITTED'})),otherTerm='00000000-0000-4000-8000-000000000099';
  s.intercept(async r=>{const u=new URL(r.request().url());
    if(u.pathname.endsWith('/terms')){await r.fulfill({json:pageOf([
      {termId,schoolOrgId:'school',termCode:'utb-synth-20261128-v1-2026-2027',startDate:'2026-08-20',endDate:'2027-04-07'},
      {termId:otherTerm,schoolOrgId:'school',termCode:'2026-2027-HK2'},
    ])});return true;}
    if(u.pathname.includes(otherTerm) && u.pathname.endsWith('/result-visibility')){await r.fulfill({json:{termId:otherTerm,schoolOrgId:'school',enabled:false,version:0}});return true;}
    return false;});
  await open(page,'school-root');
  const termSelect = page.getByRole('combobox',{name:'Kỳ đánh giá',exact:true});
  await expect(termSelect.locator('option', { hasText: 'Kỳ thực tập 2026–2027 · 20/08/2026 – 07/04/2027' })).toHaveCount(1);
  await termSelect.selectOption(termId);
  await page.getByRole('checkbox',{name:'Cho phép sinh viên xem điểm',exact:true}).check();await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();await page.getByLabel('Căn cứ quyết định').fill('TERM-PRIVATE');
  await expect(page.getByLabel('Căn cứ quyết định')).toHaveValue('TERM-PRIVATE');
  await page.getByRole('dialog',{name:'Chi tiết đánh giá'}).getByRole('button',{name:'Đóng',exact:true}).click();
  await page.getByRole('combobox',{name:'Kỳ đánh giá',exact:true}).selectOption(otherTerm);await expect(page.getByRole('checkbox',{name:'Cho phép sinh viên xem điểm',exact:true})).not.toBeChecked();
  await expect(page.getByLabel('Căn cứ quyết định')).toHaveCount(0);
  await page.getByRole('button',{name:/Hồ sơ .*Chờ công bố/}).click();await expect(page.getByLabel('Căn cứ quyết định')).toHaveValue('');
  expect(s.mutations).toEqual([]);
});

test('DEV06 School expired session during term lookup closes the scope',async({page})=>{
  const s=await setup(page);s.intercept(async r=>{if(new URL(r.request().url()).pathname.endsWith('/terms')){
    await r.fulfill({status:401,json:error('SESSION_EXPIRED')});return true;}return false;});
  await open(page,'school-root');await expect(page.getByText('Quyền truy cập đã thay đổi. Dữ liệu đánh giá đã được đóng.')).toBeVisible();
  await expect(page.getByLabel('Mã kỳ thực tập')).toHaveCount(0);expect(s.paths.some(p=>p==='/t3/school/evaluations')).toBe(false);
});

test('DEV06 School without T5 term permission can use a delegated term checked by grade APIs',async({page})=>{
  const s=await setup(page);s.intercept(async r=>{if(new URL(r.request().url()).pathname.endsWith('/terms')){
    await r.fulfill({status:404,json:error('RESOURCE_NOT_FOUND')});return true;}return false;});
  await open(page,'school-root');await expect(page.getByRole('alert')).toContainText('Không tải được danh sách kỳ');
  await page.getByText('Nhập mã kỳ được phân công',{exact:true}).click();await page.getByLabel('Mã kỳ thực tập').fill(termId);
  await page.getByRole('button',{name:'Mở kỳ đánh giá'}).click();await expect(page.getByRole('button',{name:/Hồ sơ .*Bản nháp/})).toBeVisible();
  expect(s.paths).toContain('/t3/school/evaluations');
});
