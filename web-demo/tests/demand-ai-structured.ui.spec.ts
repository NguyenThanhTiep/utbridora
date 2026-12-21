import {test,expect,type Page} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {d01,proposal as sampleProposal,catalog,majors} from './fixtures/demand-ai-structured-data';
import type {Demand,DemandInput} from '../src/modules/cooperation/types';
import type {DemandDraft} from '../src/modules/cooperation/demand/aiDraft';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
// The final harness consumes actual Java service output, never a live backend or user dataset.
const proposal:DemandDraft=process.env.G3A2_BACKEND_FIXTURE?JSON.parse(fs.readFileSync(process.env.G3A2_BACKEND_FIXTURE,'utf8')):sampleProposal;
async function prepare(page:Page,options:{mode?:string;hold?:boolean;result?:DemandDraft}={}){
  let release=()=>{};const held=options.hold?new Promise<void>(r=>release=r):Promise.resolve();let calls=0,checks=0,denied=false,record:Demand|null=null;const writes:DemandInput[]=[];
  await page.route('**/*',async route=>{const r=route.request(),u=new URL(r.url());if(!['127.0.0.1','localhost'].includes(u.hostname))throw Error('External hosts forbidden');if(!u.pathname.startsWith('/api/v1/'))return route.continue();const p=u.pathname.slice(7);let json:unknown;
    if(p==='/auth/csrf')json={headerName:'X-CSRF-TOKEN',token:'synthetic'};
    else if(p==='/enterprise/demands/ai-draft'){calls++;await held;const mode=options.mode||'local-java';json={...(options.result||proposal),mode,status:mode==='local-java'?proposal.status:'SUCCESS'};}
    else if(p.endsWith('/ai-draft/validate-context')){checks++;if(denied)return route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED',message:'Quyền đã thay đổi'}});json={valid:true};}
    else if(p==='/enterprise/demands'&&r.method()==='POST'){const data=r.postDataJSON() as DemandInput;writes.push(data);record={demandId:id(4),enterpriseOrgId:id(1),state:'DRAFT',version:1,criteriaVersion:1,validationState:'VALID',cooperationId:null,softDeletedAt:null,data};json=record;}
    else if(r.method()!=='GET')throw Error('Unexpected business command '+p);
    else if(p==='/enterprise/demands')json={content:record?[record]:[],page:0,size:20,totalPages:1,totalElements:record?1:0};
    else if(p.endsWith('/schools'))json={content:[{schoolOrgId:id(2),name:'Đại học Cần Thơ (mô phỏng)'}],page:0,size:100,totalPages:1,totalElements:1};
    else if(p.endsWith('/terms'))json={content:[{termId:id(3),termCode:'Kỳ thực tập 2026–2027',startDate:'2026-08-20',endDate:'2027-04-07'}],page:0,size:100,totalPages:1,totalElements:1};
    else if(p.includes('/academic-catalog'))json={schoolOrgId:id(2),termId:id(3),academicCatalogVersion:'academic-v1'};
    else if(p.endsWith('/majors'))json=majors;
    else if(p.startsWith('/taxonomy/skills')){const size=Number(u.searchParams.get('size')||10),pageNo=Number(u.searchParams.get('page')||0);const q=(u.searchParams.get('q')||'').toLowerCase();const all=catalog.filter(s=>(s.name+' '+s.skillCode).toLowerCase().includes(q));json={taxonomyVersion:'skills-v1',skills:{content:all.slice(pageNo*size,(pageNo+1)*size).map(s=>({...s,categoryCode:'FIXTURE',parentSkillCode:null,status:'ACTIVE',version:1})),page:pageNo,size,totalElements:all.length,totalPages:Math.ceil(all.length/size)}};}
    else return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
    return route.fulfill({status:200,json});
  });
  await page.goto('/tests/fixtures/demand-ai-structured.html');
  await page.getByLabel('Danh mục ngành của trường',{exact:false}).selectOption('academic-v1');await page.getByLabel('Danh mục kỹ năng',{exact:false}).first().selectOption('skills-v1');
  return {release,writes,deny(){denied=true;},get calls(){return calls;},get checks(){return checks;}};
}
async function open(page:Page){await page.getByRole('button',{name:'Tạo bằng AI',exact:true}).click();await page.getByLabel('Mô tả nhu cầu bằng tiếng Việt',{exact:true}).fill(d01);}
async function preview(page:Page){await page.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();await expect(page.getByRole('table')).toBeVisible();}
async function apply(page:Page){await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();await expect(page.getByLabel('Số lượng vị trí',{exact:false})).toHaveValue('20');}
for(const mode of ['gemini','ollama','local-java'])test('G3A2 '+mode+' D01 preview/apply preserves all eleven fields without writes',async({page})=>{
  const s=await prepare(page,{mode});await open(page);await preview(page);await expect(page.getByLabel('Gợi ý Ngày bắt đầu',{exact:true})).toHaveValue('11/01/2027');await expect(page.getByRole('table')).toContainText('Kỹ thuật môi trường');await expect(page.getByRole('table')).toContainText('Chuẩn độ');await expect(page.getByRole('table')).not.toContainText('skillCode');await apply(page);
  await expect(page.getByLabel(/^Ngày bắt đầu thực tập/)).toHaveValue('2027-01-11');await expect(page.getByLabel(/^Ngày kết thúc thực tập/)).toHaveValue('2027-04-04');await expect(page.getByLabel(/^Hạn tuyển/)).toHaveValue('2027-01-05T17:00');await expect(page.getByLabel(/^Quyền lợi/)).toHaveValue(proposal.fields.benefits);for(const name of ['Chuẩn độ','Python','Giao tiếp tiếng Anh','Lập kế hoạch sản xuất'])await expect(page.locator('.demand-skill-name-tag').filter({hasText:new RegExp('^'+name+'$')})).toBeVisible();expect(s.writes).toEqual([]);expect(s.calls).toBe(1);expect(s.checks).toBe(1);
});
test('G3A2 save and HTTP read-back use the standard draft payload including majors, skills and Vietnam deadline',async({page})=>{
  const s=await prepare(page);await open(page);await preview(page);await apply(page);expect(s.writes).toHaveLength(0);await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await expect(page.getByText('Đã lưu bản nháp mô phỏng; chưa gửi hoặc phát hành.')).toBeVisible();expect(s.writes).toHaveLength(1);const data=s.writes[0];expect(data.required.majorCodes).toEqual(['BIO','ENV']);expect(data.required.skills.map(s=>s.skillCode)).toEqual(['CHEM_2','SEC_4']);expect(data.preferred.map(s=>s.skillCode)).toEqual(['ENG_4','IND_2']);expect(data.deadline).toBe('2027-01-05T10:00:00.000Z');expect(data.quantity).toBe(20);expect(data.description).not.toContain('Hạn tuyển:');expect(data.benefits).toContain('Có cơ hội');
  await page.getByRole('button',{name:'Đọc lại nháp mô phỏng'}).click();await expect(page.getByLabel(/^Ngày bắt đầu thực tập/)).toHaveValue('2027-01-11');await expect(page.getByLabel(/^Hạn tuyển/)).toHaveValue('2027-01-05T17:00');await expect(page.getByLabel(/^Quyền lợi/)).toHaveValue(data.benefits!);expect(s.writes).toHaveLength(1);
});
test('G3A2 user edits during generation are retained',async({page})=>{const s=await prepare(page,{hold:true});await open(page);await page.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();await page.getByLabel('Tên nhu cầu',{exact:false}).fill('Tiêu đề người dùng đang sửa');s.release();await expect(page.getByRole('table')).toBeVisible();await apply(page);await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Tiêu đề người dùng đang sửa');expect(s.writes).toEqual([]);});
test('G3A2 permission revoked before apply keeps form and blocks writes',async({page})=>{const s=await prepare(page);await open(page);await preview(page);s.deny();await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();await expect(page.getByText('Bạn không có quyền thực hiện thao tác này trong tổ chức đang chọn.',{exact:false})).toBeVisible();await expect(page.getByLabel('Số lượng vị trí',{exact:false})).toHaveValue('1');expect(s.writes).toEqual([]);});
test('G3A2 catalog mismatch is visible before applying and cannot invent skill codes',async({page})=>{const missing={...proposal,required:[],preferred:[],notices:['Chưa tìm thấy Spring Boot, MySQL, Docker trong danh mục kỹ năng đang áp dụng.']};const s=await prepare(page,{result:missing});await open(page);await preview(page);await expect(page.getByText('Chưa tìm thấy Spring Boot, MySQL, Docker trong danh mục kỹ năng đang áp dụng.',{exact:true}).first()).toBeVisible();expect(s.writes).toEqual([]);});
test('G3A2 Vietnamese preview dates are editable without browser locale inversion',async({page})=>{const s=await prepare(page);await open(page);await preview(page);await page.getByLabel('Gợi ý Ngày bắt đầu',{exact:true}).fill('12/01/2027');await page.getByLabel('Gợi ý Ngày kết thúc',{exact:true}).fill('05/04/2027');await page.getByLabel('Gợi ý Hạn tuyển',{exact:true}).fill('06/01/2027 17:30');await apply(page);await expect(page.getByLabel(/^Ngày bắt đầu thực tập/)).toHaveValue('2027-01-12');await expect(page.getByLabel(/^Ngày kết thúc thực tập/)).toHaveValue('2027-04-05');await expect(page.getByLabel(/^Hạn tuyển/)).toHaveValue('2027-01-06T17:30');expect(s.writes).toEqual([]);});

test('G3A2L applied summary omits zero counters and explains unsaved draft',async({page})=>{const s=await prepare(page);await open(page);await preview(page);await apply(page);const summary=page.locator('.demand-ai-summary');await expect(summary).toContainText('Đã điền thành công 11 trường.');await expect(summary).not.toContainText('0 trường');await expect(summary).toContainText('kiểm tra trước khi lưu');expect(s.writes).toEqual([]);});
test('G3A2L catalog warnings are counted and remain open after applying valid fields',async({page})=>{const s=await prepare(page,{result:{...proposal,required:[],preferred:[],notices:['Chưa tìm thấy Spring Boot, MySQL, Docker trong danh mục kỹ năng đang áp dụng.']}});await open(page);await preview(page);await apply(page);await expect(page.locator('.demand-ai-summary')).toContainText('1 cảnh báo danh mục');await expect(page.locator('.demand-ai-summary')).not.toContainText('0 trường cần kiểm tra');await expect(page.getByRole('table')).toBeVisible();await expect(page.getByText('Chưa tìm thấy Spring Boot, MySQL, Docker trong danh mục kỹ năng đang áp dụng.',{exact:true}).first()).toBeVisible();expect(s.writes).toEqual([]);});
test('G3A2L read-back reference loading never presents UUID as school or term name',async({page})=>{
  const s=await prepare(page);await open(page);await preview(page);await apply(page);let release=()=>{};const hold=new Promise<void>(r=>release=r);
  await page.route('**/api/v1/enterprise/demand-references/schools?**',async route=>{await hold;await route.fulfill({json:{content:[{schoolOrgId:id(2),name:'Trường mô phỏng đã xác minh'}],page:0,size:100,totalPages:1,totalElements:1}});});
  try{await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await expect(page.getByLabel('Trường nhận nhu cầu',{exact:false}).locator('option:checked')).not.toContainText(id(2));await expect(page.getByLabel('Kỳ thực tập',{exact:false}).locator('option:checked')).not.toContainText(id(3));}
  finally{release();}await expect(page.getByLabel('Trường nhận nhu cầu',{exact:false}).locator('option:checked')).toHaveText('Trường mô phỏng đã xác minh');expect(s.writes).toHaveLength(1);
});

if(process.env.G3A2_CAPTURE_DIR)for(const width of [1440,1366])test('G3A2 desktop evidence '+width,async({page})=>{
  page.on('dialog',dialog=>void dialog.accept());
  await page.setViewportSize({width,height:width===1440?900:768});const s=await prepare(page);
  const capture=async(name:string)=>{const dir=process.env.G3A2_CAPTURE_DIR!;fs.mkdirSync(dir,{recursive:true});for(const fullPage of [false,true])await page.screenshot({path:path.join(dir,`${width}-${name}-${fullPage?'full':'viewport'}.png`),fullPage});};
  await capture('initial');await open(page);await capture('input-d01');await preview(page);await capture('preview-dates-majors');const expand=page.getByRole('button',{name:'Xem đầy đủ nội dung',exact:true});while(await expand.count())await expand.first().click();await page.getByRole('row').filter({has:page.getByRole('rowheader',{name:/^Quyền lợi/})}).scrollIntoViewIfNeeded();await capture('preview-skills-benefits');
  await page.getByRole('button',{name:'Áp dụng tiêu đề',exact:true}).click();await capture('single-apply');await apply(page);await capture('all-applied');await page.getByLabel(/^Ngày bắt đầu thực tập/).scrollIntoViewIfNeeded();await capture('form-dates-majors');
  await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await page.getByRole('button',{name:'Đọc lại nháp mô phỏng'}).click();await capture('read-back');expect(s.writes).toHaveLength(1);
  for(const mode of ['gemini','ollama']){await prepare(page,{mode});await open(page);await preview(page);await capture(mode+'-fake');}
  await prepare(page,{result:{...proposal,required:[],preferred:[],notices:['Chưa tìm thấy Spring Boot, MySQL, Docker trong danh mục kỹ năng đang áp dụng.']}});await open(page);await preview(page);await capture('missing-catalog');
  await prepare(page,{result:{...proposal,fields:{...proposal.fields,startDate:''},conflicts:['Ngày bắt đầu không hợp lệ; không tự sửa ngày.']}});await open(page);await preview(page);await capture('invalid-date');
  await prepare(page,{result:{...proposal,fields:{...proposal.fields,startDate:'2027-02-01',endDate:'2027-05-01'}}});await open(page);await preview(page);await capture('duration-conflict');
  const delayed=await prepare(page,{hold:true});await open(page);await page.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();await page.getByLabel('Tên nhu cầu',{exact:false}).fill('Nội dung người dùng đang chỉnh sửa');await capture('editing-while-waiting');delayed.release();await expect(page.getByRole('table')).toBeVisible();
});
