import { expect, test, type Page } from '@playwright/test';
const proposal='11111111-1111-4111-8111-1111AAAABBBB',other='22222222-2222-4222-8222-2222CCCCDDDD';
const pass={status:'PASSED',required:true,satisfied:true,reasonCode:null,requiredRounds:1,passedRounds:1,rounds:[{roundNo:1,method:'INTERVIEW',state:'RESULT_PUBLISHED',outcome:'PASS',publishedAt:'2026-12-13T01:00:00Z'}]};
async function fixture(page:Page,summary:unknown=pass,two=false){
 let current=summary;const writes:string[]=[];
 await page.route('**/api/v1/**',r=>{
  const req=r.request(),url=new URL(req.url()),p=url.pathname;
  if(req.method()!=='GET')writes.push(req.method()+' '+p);
  if(p.endsWith('/proposals')){const content=[{proposalItemId:proposal,cooperationId:'coop-1',state:'SHARED',version:4,shareId:'share-1',reservationUntil:'2099-01-01T00:00:00Z',screening:current},...(two?[{proposalItemId:other,cooperationId:'coop-1',state:'SHARED',version:4,shareId:'share-2',reservationUntil:'2099-01-01T00:00:00Z',screening:{...pass,status:'FAILED',satisfied:false,passedRounds:0,rounds:[{...pass.rounds[0],outcome:'FAIL'}]}}]:[])];return r.fulfill({json:{content,page:0,size:10,totalElements:content.length,totalPages:1}});}
  if(p.endsWith('/profile'))return r.fulfill({json:{profileVersion:1,validUntil:'2099-01-01T00:00:00Z',allowedFields:['majorCode'],data:{majorCode:'7580201',displayName:'PRIVATE-NAME',studentCode:'PRIVATE-CODE'}}});
  return r.fulfill({json:{content:[],page:0,totalPages:0,totalElements:0,size:10}});
 });
 await page.goto('/tests/fixtures/proposals.html');
 return {writes,replace:(value:unknown)=>{current=value;}};
}
test('one pass and one fail are distinguishable without shared names and only pass can proceed',async({page})=>{
 const f=await fixture(page,pass,true);const cards=page.locator('.enterprise-candidate-card');
 await expect(cards).toHaveCount(2);await expect(cards.nth(0)).toContainText('Hồ sơ #AAAABBBB');await expect(cards.nth(1)).toContainText('Hồ sơ #CCCCDDDD');
 await expect(cards.nth(0)).toContainText('Đạt đủ các vòng tuyển chọn');await expect(cards.nth(1)).toContainText('Chưa đạt tuyển chọn');
 await cards.nth(1).getByRole('button',{name:'Xem hồ sơ',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeDisabled();
 await expect(page.getByRole('dialog')).toContainText('Chưa đạt · Đã công bố');await expect(page.getByText('PRIVATE-NAME',{exact:true})).toHaveCount(0);await expect(page.getByText('PRIVATE-CODE',{exact:true})).toHaveCount(0);
 await page.getByRole('dialog').getByRole('button',{name:'Thu gọn hồ sơ',exact:true}).click();await cards.nth(0).getByRole('button',{name:'Xem hồ sơ',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeEnabled();expect(f.writes).toEqual([]);
});
for(const status of ['PENDING','REVIEWING','INVALID','UNAVAILABLE','RESTRICTED','missing'])test(`acceptance stays blocked for ${status}`,async({page})=>{
 const summary=status==='missing'?null:{...pass,status,satisfied:false,requiredRounds:2,passedRounds:1,rounds:[pass.rounds[0],{...pass.rounds[0],roundNo:2,state:'NOT_INVITED',outcome:null,publishedAt:null}]};
 const f=await fixture(page,summary);await page.getByRole('button',{name:'Xem hồ sơ',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeDisabled();
 if(status!=='missing')await expect(page.getByRole('dialog')).toContainText('1/2 vòng Đạt');expect(f.writes).toEqual([]);
});
test('refresh replaces ready status even when proposal version is unchanged',async({page})=>{
 const f=await fixture(page);await page.getByRole('button',{name:'Xem hồ sơ',exact:true}).click();await expect(page.getByRole('dialog').getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeEnabled();
 await page.getByRole('dialog').getByRole('button',{name:'Thu gọn hồ sơ',exact:true}).click();f.replace({...pass,status:'REVIEWING',satisfied:false});
 await page.getByRole('button',{name:'Tải lại ứng viên',exact:true}).click();await expect(page.locator('.enterprise-candidate-card')).toContainText('Đang xem xét lại kết quả');
 await page.getByRole('button',{name:'Xem hồ sơ',exact:true}).click();await expect(page.getByRole('dialog').getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeDisabled();expect(f.writes).toEqual([]);
});
test('screening cards use the same proposal reference and published pass or fail',async({page})=>{
 await page.route('**/api/v1/**',r=>{const p=new URL(r.request().url()).pathname;
  if(p.endsWith('/screening/status'))return r.fulfill({json:{enabled:true,available:true}});
  if(p.endsWith('/case-cards'))return r.fulfill({json:{content:[true,false].map((passed,i)=>({label:'DEMO C14',case:{id:String(i),planId:'plan-1',proposalItemId:i?other:proposal,studentUserId:'student-'+i,roundNo:1,planRoundNo:1,roundCount:1,state:'RESULT_PUBLISHED',method:'INTERVIEW',capabilities:['READ'],version:2,latestAllowedAt:'2099-01-01T00:00:00Z',roundProgress:[{roundNo:1,title:'Phỏng vấn',method:'INTERVIEW',state:'RESULT_PUBLISHED',passed}]}})),nextCursor:null}});
  return r.fulfill({json:{content:[],nextCursor:null}});
 });
 await page.goto('/tests/fixtures/screening.html');const cards=page.locator('.screening-record');
 await expect(cards.nth(0)).toContainText('Hồ sơ #AAAABBBB');await expect(cards.nth(1)).toContainText('Hồ sơ #CCCCDDDD');
 await expect(cards.nth(0)).toContainText('Đạt · Kết quả đã công bố');await expect(cards.nth(1)).toContainText('Chưa đạt · Kết quả đã công bố');
});
