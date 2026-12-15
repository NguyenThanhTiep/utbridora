import {expect,test,type Page} from '@playwright/test';
const entry='/tests/fixtures/desktop-audit.html';
const pageOf=(content:unknown[])=>({content,page:0,size:100,totalElements:content.length,totalPages:content.length?1:0});
async function base(page:Page){
 await page.route('**/api/v1/**',r=>r.fulfill({status:404,json:{errorCode:'RESOURCE_NOT_FOUND'}}));
 await page.route('**/api/v1/auth/csrf',r=>r.fulfill({json:{headerName:'X-CSRF-TOKEN',token:'fixture-only'}}));
}
const profile=(termId:string,phone:string|null=null)=>({studentUserId:'student-1',schoolOrgId:'school-1',profileVersion:1,
 profile:{termId,majorCode:null,skillsDeclared:false,skills:[],customSkills:[],availabilityDeclared:false,availablePeriods:[],orientationCodes:[],subjectCodes:[],projects:[],certificates:[],cvFileId:null,phone},
 completeness:{policyVersion:'test',complete:false,checks:[]}});

test('profile draft belongs to its term; cancel navigation preserves it and successful save clears it',async({page})=>{
 await base(page);let saved=false;
 await page.route('**/api/v1/terms?**',r=>r.fulfill({json:pageOf(['term-a','term-b'].map(termId=>({termId,schoolOrgId:'school-1',termCode:termId,status:'ACTIVE',version:1,startDate:'2026-01-01',endDate:'2027-01-01'})))}));
 await page.route('**/api/v1/students/me/catalogs?**',r=>r.fulfill({json:{catalogVersion:'v1',entries:pageOf([])}}));
 await page.route('**/api/v1/students/me/profile**',r=>{const termId=r.request().method()==='PUT'?r.request().postDataJSON().termId:new URL(r.request().url()).searchParams.get('termId')!;if(r.request().method()==='PUT')saved=true;return r.fulfill({json:profile(termId,saved?'0901234567':null)});});
 await page.goto(entry+'?mode=profile');
 const term=page.getByRole('combobox',{name:'Học kỳ'}),phone=page.getByRole('textbox',{name:'Số điện thoại'});
 await term.selectOption('term-a');await phone.fill('0901234567');
 page.once('dialog',dialog=>dialog.dismiss());await term.selectOption('term-b');await expect(term).toHaveValue('term-a');await expect(phone).toHaveValue('0901234567');
 page.once('dialog',dialog=>dialog.dismiss());await page.getByRole('button',{name:'Rời hồ sơ'}).click();await expect(phone).toHaveValue('0901234567');
 page.once('dialog',dialog=>dialog.accept());await term.selectOption('term-b');await expect(phone).toHaveValue('');await expect(page.getByRole('button',{name:'Khôi phục nội dung'})).toHaveCount(0);
 await term.selectOption('term-a');await page.getByRole('button',{name:'Khôi phục nội dung'}).click();await expect(phone).toHaveValue('0901234567');
 await page.getByRole('button',{name:'Lưu thông tin chung'}).click();await expect(page.getByText('Đã lưu thông tin chung.',{exact:true})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('utbridora:form-draft:')).length)).toBe(0);
});

for(const inFlight of [false,true])test(`successful save clears submitted disabled values but preserves newer edits: ${inFlight}`,async({page})=>{
 await base(page);let release:()=>void=()=>{};const gate=new Promise<void>(resolve=>release=resolve);
 await page.route('**/api/v1/students/me/profile',async r=>{await gate;await r.fulfill({json:{ok:true}});});
 await page.goto(entry+(inFlight?'?mode=inflight':''));await page.getByLabel('Nội dung').fill('submitted');
 const request=page.waitForRequest('**/api/v1/students/me/profile');await page.getByRole('button',{name:'Lưu',exact:true}).click();await request;
 if(inFlight)await page.getByLabel('Nội dung').fill('newer edit');else await expect(page.getByLabel('Nội dung')).toBeDisabled();
 release();await expect(page.getByRole('status')).toHaveText('saved');await page.reload();
 if(inFlight){await page.getByRole('button',{name:'Khôi phục nội dung'}).click();await expect(page.getByLabel('Nội dung')).toHaveValue('newer edit');}
 else await expect(page.getByRole('button',{name:'Khôi phục nội dung'})).toHaveCount(0);
});

for(const stage of ['csrf','headers','body'])test(`request deadline releases busy state while retaining draft and key: ${stage}`,async({page})=>{
 await base(page);await page.clock.install();
 await page.addInitScript((stage)=>{
  const original=window.fetch;
  window.fetch=(input,init)=>{
   const target=String(input),blocked=stage==='csrf'?target.endsWith('/csrf'):target.endsWith('/students/me/profile');
   if(!blocked)return original(input,init);
   if(stage==='body')return Promise.resolve(new Response(new ReadableStream({start(controller){init?.signal?.addEventListener('abort',()=>controller.error(new DOMException('Aborted','AbortError')));}}),{headers:{'Content-Type':'application/json'}}));
   return new Promise((_resolve,reject)=>init?.signal?.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))));
  };
 },stage);
 await page.goto(entry);await page.getByLabel('Nội dung').fill('kept on timeout');await page.getByRole('button',{name:'Lưu',exact:true}).click();await expect(page.getByRole('status')).toHaveText('busy');
 await page.clock.fastForward(31_000);await expect(page.getByRole('status')).toContainText('phản hồi quá lâu');await expect(page.getByRole('button',{name:'Lưu',exact:true})).toBeEnabled();await expect(page.getByLabel('Nội dung')).toHaveValue('kept on timeout');
});

test('verification retries failed school list without dropping draft and marks server-rejected phone',async({page})=>{
 await base(page);let schools=0;
 await page.route('**/api/v1/enterprise/demand-references/schools?**',r=>r.fulfill(++schools===1?{status:503,json:{errorCode:'UNAVAILABLE'}}:{json:pageOf([{schoolOrgId:'school-1',name:'Trường kiểm thử'}])}));
 await page.route('**/api/v1/enterprise/verifications?**',r=>r.fulfill({json:pageOf([])}));
 await page.route('**/api/v1/enterprise/verifications',r=>r.fulfill({status:422,json:{errorCode:'INVALID_REQUEST',fieldErrors:[{field:'contactPhone',code:'INVALID',message:'Do not echo raw details'}]}}));
 await page.goto(entry+'?mode=verification');await page.getByLabel('Người liên hệ',{exact:true}).fill('Người thử');await page.getByRole('button',{name:'Thử tải lại trường nhận hồ sơ'}).click();await expect(page.getByLabel('Người liên hệ',{exact:true})).toHaveValue('Người thử');
 await page.getByLabel('Trường nhận hồ sơ',{exact:true}).selectOption('school-1');
 await page.getByLabel('Mã đăng ký doanh nghiệp',{exact:true}).fill('0312345678');await page.getByLabel('Tên đăng ký',{exact:true}).fill('Công ty thử');await page.getByLabel('Địa chỉ',{exact:true}).fill('Địa chỉ thử');await page.getByLabel('Email liên hệ',{exact:true}).fill('test@example.test');
 const phone=page.getByLabel('Điện thoại liên hệ',{exact:true});await phone.fill('0901234567');await page.getByRole('button',{name:'Lưu hồ sơ xác minh'}).click();
 await expect(phone).toHaveAttribute('aria-invalid','true');await expect(phone).toBeFocused();await expect(page.locator('body')).not.toContainText('Do not echo raw details');await phone.fill('0907654321');await expect(phone).not.toHaveAttribute('aria-invalid','true');
});

test('ambiguous repeated field labels never restore one row into another',async({page})=>{
 await base(page);await page.goto(entry+'?mode=ambiguous');
 await page.getByLabel('Nội dung',{exact:true}).nth(0).fill('only row one');
 await page.reload();await expect(page.getByRole('button',{name:'Khôi phục nội dung'})).toHaveCount(0);
 await expect(page.getByLabel('Nội dung',{exact:true}).nth(0)).toHaveValue('');await expect(page.getByLabel('Nội dung',{exact:true}).nth(1)).toHaveValue('');
});

test('explicit row identities preserve repeated labels across reordering',async({page})=>{
 await base(page);await page.goto(entry+'?mode=rows');
 await page.getByRole('group',{name:'Hàng a'}).getByLabel('Nội dung').fill('draft a');await page.getByRole('group',{name:'Hàng b'}).getByLabel('Nội dung').fill('draft b');
 await page.goto(entry+'?mode=rows&reverse');await page.getByRole('button',{name:'Khôi phục nội dung'}).click();
 await expect(page.getByRole('group',{name:'Hàng a'}).getByLabel('Nội dung')).toHaveValue('draft a');await expect(page.getByRole('group',{name:'Hàng b'}).getByLabel('Nội dung')).toHaveValue('draft b');
});
test('mentor report labels use authorized projections and clear identity when source changes',async({page})=>{
 await base(page);let hidden=false;
 await page.route('**/api/v1/t3/case-labels?**',route=>route.fulfill({json:[{caseId:'00000000-0000-4000-8000-000000000301',displayName:hidden?null:'Sinh viên được phép',studentCode:hidden?null:'SV001',enterpriseName:'Doanh nghiệp thử',termCode:'HK1-2027',state:'IN_PROGRESS'}]}));
 await page.goto(entry+'?mode=mentor');const select=page.getByRole('tablist',{name:'Chọn sinh viên xem báo cáo',exact:true});await expect(select).toContainText('Sinh viên được phép · MSSV SV001 · Doanh nghiệp thử · HK1-2027');
 hidden=true;await page.reload();await expect(select).toContainText('Doanh nghiệp thử · HK1-2027');await expect(select).not.toContainText('Sinh viên được phép');await expect(select).not.toContainText('SV001');
});
