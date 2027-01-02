import {test,expect,type Page} from '@playwright/test';
import {demandAiExample} from '../src/modules/cooperation/demand/aiDraft';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const response={mode:'gemini',status:'SUCCESS',contextVersion:'synthetic-context',fields:{title:'Backend Java',description:demandAiExample,quantity:'20',location:'TP.HCM',benefits:'3.000.000 VND/tháng (3 triệu đồng mỗi tháng)'},required:[{skillCode:'SPRING_BOOT',minLevel:null,minYearsPractice:null},{skillCode:'MYSQL',minLevel:null,minYearsPractice:null}],preferred:[{skillCode:'DOCKER',minLevel:null,minYearsPractice:null}],majorCodes:[],durationWeeks:12,supportVndPerMonth:3000000,missing:['startDate','endDate','deadline'],conflicts:[],notices:['Cần chọn ngày cụ thể.']};
async function prepare(page:Page,options:{hold?:boolean;mode?:string;failure?:boolean;steps?:boolean;create?:boolean;capture?:boolean;viewport?:{width:number;height:number}}={}){
  let release=()=>{};const held=options.hold?new Promise<void>(r=>release=r):Promise.resolve();let calls=0,checks=0,denied=false;const writes:string[]=[],hosts=new Set<string>();
  await page.route('**/*',async route=>{const request=route.request(),u=new URL(request.url());hosts.add(u.hostname);if(!['127.0.0.1','localhost'].includes(u.hostname))throw new Error('External host forbidden');if(!u.pathname.startsWith('/api/v1/'))return route.continue();const p=u.pathname.slice(7);let data:unknown;
    if(p==='/auth/csrf')data={headerName:'X-CSRF-TOKEN',token:'synthetic'};
    else if(p==='/enterprise/demands/ai-draft'){calls++;await held;if(options.failure)return route.fulfill({status:503,json:{errorCode:'UNAVAILABLE',message:'Không thể tạo gợi ý mô phỏng'}});data={...response,mode:options.mode||'gemini'};}
    else if(p.endsWith('/ai-draft/validate-context')){checks++;if(denied)return route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED',message:'Quyền đã thay đổi'}});data={valid:true};}
    else if(request.method()!=='GET'){writes.push(p);return route.fulfill({status:500,json:{errorCode:'UNEXPECTED_WRITE'}});}
    else if(p.endsWith('/next-steps')){if(denied)return route.fulfill({status:403,json:{errorCode:'ACCESS_DENIED',message:'Quyền đã thay đổi'}});data={source:'java',summary:'Hợp tác đã duyệt; có thể mở tuyển chọn.',actions:[{code:'OPEN_SCREENING',label:'Mở kế hoạch tuyển chọn của hợp tác',href:'/tuyen-chon?cooperationId='+id(5),targetId:id(5)}]};}
    else if(p.includes('/schools'))data={content:[{schoolOrgId:id(2),name:'Trường mô phỏng'}],page:0,size:100,totalElements:1,totalPages:1};
    else if(p.includes('/terms'))data={content:[{termId:id(3),termCode:'HK mô phỏng',startDate:'2027-01-01',endDate:'2027-06-30'}],page:0,size:100,totalElements:1,totalPages:1};
    else if(p.includes('/academic-catalog'))data={schoolOrgId:id(2),termId:id(3),academicCatalogVersion:'academic-v1'};
    else if(p.includes('/majors'))data=[];
    else if(p.startsWith('/taxonomy/skills'))data={taxonomyVersion:'skills-v1',skills:{content:[{skillCode:'SPRING_BOOT',name:'Spring Boot'},{skillCode:'MYSQL',name:'MySQL'},{skillCode:'DOCKER',name:'Docker'}].map(s=>({...s,categoryCode:'TECH',parentSkillCode:null,status:'ACTIVE',version:1})),totalPages:1,page:0,size:10,totalElements:3}};
    else return route.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}});
    return route.fulfill({status:200,json:data});});
  await page.setViewportSize(options.viewport||{width:1440,height:1000});const query=new URLSearchParams();if(options.steps)query.set('view','steps');if(options.create)query.set('view','create');if(options.capture)query.set('capture','1');await page.goto('/tests/fixtures/demand-ai.html?'+query);
  return {release,writes,hosts,deny(){denied=true;},get calls(){return calls;},get checks(){return checks;}};
}
async function open(page:Page){await page.getByRole('button',{name:'Tạo bằng AI',exact:true}).click();await page.getByRole('textbox',{name:'Mô tả nhu cầu bằng tiếng Việt',exact:true}).fill(demandAiExample);}
const generate=(page:Page)=>page.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();
test('G3A desktop input, preview and explicit apply preserve dates and never write',async({page},info)=>{const state=await prepare(page);expect(state.calls).toBe(0);await open(page);await page.screenshot({path:info.outputPath('01-input-desktop.png'),fullPage:true});await generate(page);await expect(page.getByText('Nguồn: AI UTBridora.',{exact:false})).toBeVisible();await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Bản nháp doanh nghiệp');await expect(page.getByText('12 tuần',{exact:true})).toBeVisible();await expect(page.getByText('3.000.000 VND/tháng',{exact:true})).toBeVisible();await page.screenshot({path:info.outputPath('02-preview-desktop.png'),fullPage:true});await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();await expect(page.getByLabel('Số lượng vị trí',{exact:false})).toHaveValue('20');await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Backend Java');await expect(page.getByLabel('Ngày bắt đầu thực tập',{exact:false}).first()).toHaveValue('2027-02-01');await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).not.toContainText('skillCode');await page.screenshot({path:info.outputPath('03-applied-desktop.png'),fullPage:true});expect(state.calls).toBe(1);expect(state.checks).toBe(1);expect(state.writes).toEqual([]);expect([...state.hosts]).toEqual(['127.0.0.1']);});
test('G3A Java fallback remains a preview and preserves manual form',async({page},info)=>{const state=await prepare(page,{mode:'local-java'});await open(page);await generate(page);await expect(page.locator('.demand-ai-source').filter({hasText:'AI UTBridora'})).toBeVisible();await expect(page.getByLabel('Mô tả công việc',{exact:false})).toHaveValue('Nội dung đang soạn');await page.screenshot({path:info.outputPath('04-fallback-desktop.png'),fullPage:true});expect(state.writes).toEqual([]);});
test('G3A edits during AI request cannot be overwritten',async({page})=>{const state=await prepare(page,{hold:true});await open(page);await generate(page);await expect.poll(()=>state.calls).toBe(1);await page.getByLabel('Tên nhu cầu',{exact:false}).fill('Người dùng sửa khi chờ');state.release();await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toBeVisible();await expect(page.getByRole('button',{name:'Áp dụng tiêu đề',exact:true})).toBeDisabled();await page.getByRole('button',{name:'Áp dụng số lượng sinh viên',exact:true}).click();await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Người dùng sửa khi chờ');await expect(page.getByLabel('Số lượng vị trí',{exact:false})).toHaveValue('20');expect(state.writes).toEqual([]);});
test('G3A double generation and cancel ignore late response',async({page})=>{const state=await prepare(page,{hold:true});await open(page);await generate(page);await expect.poll(()=>state.calls).toBe(1);await expect(page.getByRole('button',{name:'Đang tạo gợi ý…'})).toBeDisabled();await page.getByRole('button',{name:'Hủy gợi ý',exact:true}).click();state.release();await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toHaveCount(0);await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Bản nháp doanh nghiệp');expect(state.writes).toEqual([]);});
test('G3A changing period discards pending preview',async({page})=>{const state=await prepare(page,{hold:true});await open(page);await generate(page);await expect.poll(()=>state.calls).toBe(1);await page.getByRole('button',{name:'Đổi kỳ mô phỏng'}).click();state.release();await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toHaveCount(0);expect(state.writes).toEqual([]);});
test('G3A provider error keeps form and permits manual editing',async({page})=>{const state=await prepare(page,{failure:true});await open(page);await generate(page);await expect(page.getByText('Không thể xử lý yêu cầu. Vui lòng thử lại sau.',{exact:false})).toBeVisible();await page.getByLabel('Tên nhu cầu',{exact:false}).fill('Nhập tay sau lỗi');await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Nhập tay sau lỗi');expect(state.writes).toEqual([]);});
test('G3A apply reauthorizes and preserves form after denial',async({page})=>{const state=await prepare(page);await open(page);await generate(page);await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toBeVisible();state.deny();await page.getByRole('button',{name:'Áp dụng tiêu đề',exact:true}).click();await expect(page.getByText('Bạn không có quyền thực hiện thao tác này trong tổ chức đang chọn.',{exact:false})).toBeVisible();await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Bản nháp doanh nghiệp');expect(state.writes).toEqual([]);});
test('G3A preview is editable and can regenerate',async({page})=>{const state=await prepare(page);await open(page);await generate(page);await page.getByRole('textbox',{name:'Gợi ý Tiêu đề',exact:true}).fill('Tiêu đề đã chỉnh');await page.getByRole('button',{name:'Áp dụng tiêu đề',exact:true}).click();await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Tiêu đề đã chỉnh');await page.getByRole('button',{name:'Tạo lại gợi ý',exact:true}).click();await expect.poll(()=>state.calls).toBe(2);expect(state.writes).toEqual([]);});
test('G3A AI06 exact object navigation has zero model calls',async({page})=>{const state=await prepare(page,{steps:true});await page.getByRole('button',{name:'Mở kế hoạch tuyển chọn của hợp tác'}).click();await expect(page).toHaveURL(new RegExp('/tuyen-chon\\?cooperationId='+id(5)));expect(state.calls).toBe(0);expect(state.writes).toEqual([]);});
test('G3A AI06 revoked permission blocks navigation without model calls',async({page})=>{const state=await prepare(page,{steps:true});await expect(page.getByRole('button',{name:'Mở kế hoạch tuyển chọn của hợp tác'})).toBeVisible();state.deny();await page.getByRole('button',{name:'Mở kế hoạch tuyển chọn của hợp tác'}).click();await expect(page.getByText(/Quyền, phiên bản hoặc trạng thái đã thay đổi/)).toBeVisible();await expect(page).toHaveURL(/demand-ai.html/);expect(state.calls).toBe(0);expect(state.writes).toEqual([]);});
test('G3A a new demand previews without inventing dates or saving a draft',async({page})=>{const state=await prepare(page,{create:true});await page.getByLabel('Danh mục ngành của trường',{exact:false}).selectOption('academic-v1');await page.getByLabel('Danh mục kỹ năng',{exact:false}).first().selectOption('skills-v1');await open(page);await generate(page);await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();await expect(page.getByLabel('Số lượng vị trí',{exact:false})).toHaveValue('20');await expect(page.getByLabel('Ngày bắt đầu thực tập',{exact:false}).first()).toHaveValue('');await expect(page.getByLabel('Ngày kết thúc thực tập',{exact:false}).first()).toHaveValue('');await expect(page.getByLabel('Hạn tuyển',{exact:false}).first()).toHaveValue('');expect(state.checks).toBe(1);expect(state.writes).toEqual([]);});

test('G3A1 compact apply action keeps its complete accessible field name',async({page})=>{
  await prepare(page);await open(page);await generate(page);
  const action=page.getByRole('button',{name:'Áp dụng tiêu đề',exact:true});
  await expect(action).toHaveText('Áp dụng');await action.click();
  const row=page.getByRole('row').filter({has:page.getByRole('rowheader',{name:'Tiêu đề',exact:true})});
  await expect(row.getByText('Đã áp dụng',{exact:true})).toBeVisible();
  await expect(row.locator('svg')).toHaveCount(1);
});
test('G3A1 inclusive calendar conflict is advisory and never changes dates',async({page})=>{
  const state=await prepare(page);await open(page);await generate(page);
  await expect(page.getByRole('alert').filter({hasText:'Thời lượng chưa khớp'})).toContainText('90 ngày');
  await expect(page.getByRole('alert').filter({hasText:'Thời lượng chưa khớp'})).toContainText('84 ngày');
  await page.getByRole('button',{name:'Giữ ngày trên biểu mẫu',exact:true}).click();
  await expect(page.getByLabel('Ngày bắt đầu thực tập',{exact:false}).first()).toHaveValue('2027-02-01');
  await expect(page.getByLabel('Ngày kết thúc thực tập',{exact:false}).first()).toHaveValue('2027-05-01');
  expect(state.writes).toEqual([]);
});
test('G3A1 skill badges use catalog names rather than enum codes',async({page})=>{
  await prepare(page);await open(page);await generate(page);
  const region=page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'});
  await expect(region.locator('.demand-ai-skill').filter({hasText:'Spring Boot'})).toBeVisible();
  await expect(region.locator('.demand-ai-skill').filter({hasText:'MySQL'})).toBeVisible();
  await expect(region).not.toContainText('SPRING_BOOT');await expect(region).not.toContainText('skillCode');
});
test('G3A1 apply all collapses only after review and reopens without another provider call',async({page})=>{
  const state=await prepare(page);await open(page);await generate(page);
  await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();
  await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toBeVisible();
  await page.getByRole('button',{name:'Giữ ngày trên biểu mẫu',exact:true}).click();
  await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toBeHidden();
  await expect(page.getByText('Đã áp dụng 7 trường.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Xem lại gợi ý',exact:true}).click();
  await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toBeVisible();
  await page.getByRole('button',{name:'Đến biểu mẫu chính',exact:true}).click();
  await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toBeFocused();
  expect(state.calls).toBe(1);expect(state.writes).toEqual([]);
});
test('G3A1 collapsing the assistant retains the input, proposal and manual edits',async({page})=>{
  const state=await prepare(page);await open(page);await generate(page);
  await page.getByRole('textbox',{name:'Gợi ý Tiêu đề',exact:true}).fill('Đề xuất đã chỉnh');
  await page.getByRole('button',{name:'Thu gọn trợ lý',exact:true}).click();
  await page.getByLabel('Tên nhu cầu',{exact:false}).fill('Bản nháp của tôi');
  await page.getByRole('button',{name:'Tạo bằng AI',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Gợi ý Tiêu đề',exact:true})).toHaveValue('Đề xuất đã chỉnh');
  await expect(page.getByRole('button',{name:'Áp dụng tiêu đề',exact:true})).toBeDisabled();
  await expect(page.getByRole('row').filter({has:page.getByRole('rowheader',{name:/^Tiêu đề/})})).toContainText('Dữ liệu đang nhập đã đổi');
  await page.getByRole('button',{name:'Sửa mô tả đầu vào',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Mô tả nhu cầu bằng tiếng Việt',exact:true})).toHaveValue(demandAiExample);
  expect(state.calls).toBe(1);expect(state.writes).toEqual([]);
});
test('G3A1 distinct missing and invalid states retain inputs and block apply',async({page})=>{
  const state=await prepare(page);await open(page);await generate(page);
  const title=page.getByRole('row').filter({has:page.getByRole('rowheader',{name:/^Tiêu đề/})});
  await page.getByRole('textbox',{name:'Gợi ý Tiêu đề',exact:true}).fill('');
  await expect(title).toContainText('Thiếu thông tin gợi ý');await expect(title.getByRole('button')).toBeDisabled();
  await page.getByRole('textbox',{name:'Gợi ý Số lượng sinh viên',exact:true}).fill('5001');
  const quantity=page.getByRole('row').filter({has:page.getByRole('rowheader',{name:/^Số lượng sinh viên/})});
  await expect(quantity).toContainText('Cần kiểm tra giá trị');await expect(quantity.getByRole('button')).toBeDisabled();
  await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Bản nháp doanh nghiệp');expect(state.writes).toEqual([]);
});
test('G3A1 missing description facts are distinguished from existing form data',async({page})=>{
  await prepare(page);await open(page);await generate(page);
  await expect(page.getByText(/Chưa nêu trong mô tả, đã có trên biểu mẫu:/)).toContainText('Ngày bắt đầu');
  await expect(page.getByText(/Chưa nêu trong mô tả và chưa có trên biểu mẫu:/)).toHaveCount(0);
});
test('G3A1 empty dates keep the preview open after applying all valid suggestions',async({page})=>{
  const state=await prepare(page,{create:true});await page.getByLabel('Danh mục ngành của trường',{exact:false}).selectOption('academic-v1');await page.getByLabel('Danh mục kỹ năng',{exact:false}).first().selectOption('skills-v1');
  await open(page);await generate(page);await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();
  await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'})).toBeVisible();
  await expect(page.getByText(/Chưa nêu trong mô tả và chưa có trên biểu mẫu:/)).toContainText('Hạn tuyển');
  await expect(page.getByLabel('Ngày bắt đầu thực tập',{exact:false}).first()).toHaveValue('');expect(state.writes).toEqual([]);
});
test('G3A1 date acknowledgement expires when dates change and manual correction clears warning',async({page})=>{
  const state=await prepare(page);await open(page);await generate(page);
  await page.getByRole('button',{name:'Giữ ngày trên biểu mẫu',exact:true}).click();
  await page.getByLabel('Ngày kết thúc thực tập',{exact:false}).first().fill('2027-05-02');
  await expect(page.getByRole('alert').filter({hasText:'Thời lượng chưa khớp'})).toContainText('91 ngày');
  await page.getByRole('button',{name:'Chỉnh ngày thủ công',exact:true}).click();
  await expect(page.getByLabel('Ngày bắt đầu thực tập',{exact:false}).first()).toBeFocused();
  await page.getByLabel('Ngày kết thúc thực tập',{exact:false}).first().fill('2027-04-25');
  await expect(page.getByRole('alert').filter({hasText:'Thời lượng chưa khớp'})).toHaveCount(0);
  expect(state.writes).toEqual([]);
});
test('G3A1 Ollama source is explicit and remains a non-writing preview',async({page})=>{
  const state=await prepare(page,{mode:'ollama'});await open(page);await generate(page);
  await expect(page.getByText('Nguồn: AI UTBridora.',{exact:true})).toBeVisible();
  await expect(page.getByText(/Dữ liệu mô phỏng · Provider giả/)).toBeVisible();expect(state.writes).toEqual([]);
});

for(const viewport of [{width:1440,height:900},{width:1366,height:768}])test('G3A1 desktop UX captures '+viewport.width+'x'+viewport.height,async({page},info)=>{
  const state=await prepare(page,{capture:true,viewport});
  const capture=async(name:string)=>{
    await page.evaluate(()=>window.scrollTo(0,0));
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(viewport.width+'x'+viewport.height+'-'+name+'-viewport.png'),fullPage:false,animations:'disabled'});
    await page.screenshot({path:info.outputPath(viewport.width+'x'+viewport.height+'-'+name+'-full.png'),fullPage:true,animations:'disabled'});
  };
  await open(page);await capture('01-input');
  await page.getByLabel('Ngày kết thúc thực tập',{exact:false}).first().fill('2027-04-25');
  await generate(page);await expect(page.getByRole('textbox',{name:'Gợi ý Tiêu đề',exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'So sánh nhu cầu hiện tại và gợi ý'}).locator('.demand-ai-skill').filter({hasText:'Spring Boot'})).toBeVisible();await capture('02-preview');
  await page.getByLabel('Ngày kết thúc thực tập',{exact:false}).first().fill('2027-05-01');
  await expect(page.getByRole('alert').filter({hasText:'Thời lượng chưa khớp'})).toBeVisible();await capture('03-conflict');
  await page.getByRole('button',{name:'Giữ ngày trên biểu mẫu',exact:true}).click();
  await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();
  await expect(page.getByRole('button',{name:'Xem lại gợi ý',exact:true})).toBeVisible();
  await expect(page.getByLabel('Tên nhu cầu',{exact:false})).toHaveValue('Backend Java');await capture('04-applied');
  await page.route('**/api/v1/enterprise/demands/ai-draft',route=>route.fulfill({json:{...response,mode:'local-java',status:'TIMEOUT'}}));
  await page.getByRole('button',{name:'Tạo lại gợi ý',exact:true}).click();
  await expect(page.locator('.demand-ai-source').filter({hasText:'AI UTBridora'})).toBeVisible();await capture('05-fallback');
  expect(state.writes).toEqual([]);expect([...state.hosts]).toEqual(['127.0.0.1']);
});
