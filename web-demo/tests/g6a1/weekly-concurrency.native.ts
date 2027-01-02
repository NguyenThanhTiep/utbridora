import {test,expect} from '@playwright/test';
import {actor,receipt,screenshot,root,run} from './native-support';
import fs from 'node:fs';import path from 'node:path';
test('G6A1 two sessions protect stale weekly edits and previews; network failure retains text',async({browser})=>{
test.setTimeout(180000);
const a=await actor(browser,'student@example.test',false,{now:'2027-01-18T03:01:00Z'}),b=await actor(browser,'student@example.test',false,{now:'2027-01-18T03:01:00Z'}),link=JSON.parse(fs.readFileSync(path.join(root,'E07_LINKED_WEEKLY_REPORT.json'),'utf8')),reportId=link.saved.reportId,href='/thuc-tap/bao-cao-danh-gia#case='+link.caseId+'&weekStart='+link.week,url='/api/v1/t3/reports/'+reportId;
const get=async()=>{const r=await a.context.request.get(url);expect(r.status()).toBe(200);return r.json();};
try{
await Promise.all([a.page.goto(href),b.page.goto(href)]);
const wa=a.page.getByRole('textbox',{name:'Việc đã làm',exact:true}),wb=b.page.getByRole('textbox',{name:'Việc đã làm',exact:true});
await expect(wa).toBeVisible();await expect(wb).toBeVisible();const before=await get();expect(before.state).toBe('DRAFT');
await wa.fill('G6A1 TAB A '+run+' đã lưu hoạt động có đối chiếu.');await wb.fill('G6A1 TAB B '+run+' nội dung nhập tay cần giữ khi xung đột.');
const saved=a.page.waitForResponse(r=>r.url().endsWith('/t3/reports/'+reportId)&&r.request().method()==='PATCH');await a.page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();const sr=await saved;expect(sr.status()).toBe(200);const afterA=await get();expect(afterA.completedWork).toContain('TAB A');
const stale=b.page.waitForResponse(r=>r.url().endsWith('/t3/reports/'+reportId)&&r.request().method()==='PATCH');await b.page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();const br=await stale;expect(br.status()).toBe(409);await expect(wb).toHaveValue('G6A1 TAB B '+run+' nội dung nhập tay cần giữ khi xung đột.');expect(await get()).toEqual(afterA);
receipt('W22-P14-C09-two-tabs',{before,afterA,staleStatus:br.status(),staleBody:await br.json(),afterB:await get(),bManual:await wb.inputValue(),independentContexts:true});await screenshot(b.page,'W22-stale-preserves-manual');
b.page.on('dialog',d=>d.accept());await b.page.reload();await expect(wb).toHaveValue(afterA.completedWork);
const generated=b.page.waitForResponse(r=>r.url().includes('/ai-weekly-draft?'));await b.page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();const draft=await(await generated).json();await expect(b.page.getByRole('textbox',{name:'Gợi ý · Việc đã làm',exact:true})).toBeVisible();
await wa.fill('G6A1 TAB A '+run+' sửa nguồn bản nháp sau khi TAB B xem gợi ý.');const second=a.page.waitForResponse(r=>r.url().endsWith('/t3/reports/'+reportId)&&r.request().method()==='PATCH');await a.page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();expect((await second).status()).toBe(200);const afterSecond=await get();
await b.page.getByRole('button',{name:'Áp dụng việc đã làm',exact:true}).click();await expect(b.page.getByRole('alert').filter({hasText:/đổi|quyền|tải lại|tạo lại/i}).first()).toBeVisible();await expect(wb).toHaveValue(afterA.completedWork);expect(await get()).toEqual(afterSecond);
receipt('W23-P12-C10-stale-preview',{draft,afterSecond,bPreserved:await wb.inputValue(),afterApply:await get()});await screenshot(b.page,'W23-stale-preview-no-overwrite');
await b.page.reload();await expect(wb).toHaveValue(afterSecond.completedWork);const manual='G6A1 API lỗi vẫn giữ bản nhập tay '+run;await wb.fill(manual);const faults:unknown[]=[];
await b.page.route('**/ai-weekly-draft?*',async route=>{const upstream=await route.fetch();faults.push({upstreamStatus:upstream.status(),upstreamBody:await upstream.json(),fault:'DROP_RESPONSE_AFTER_REAL_BACKEND'});await route.abort('failed');});
await b.page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();await expect(b.page.getByRole('alert').first()).toBeVisible();await expect(wb).toHaveValue(manual);expect(await get()).toEqual(afterSecond);expect(faults).toHaveLength(1);
receipt('W24-network-fault',{faults,manual:await wb.inputValue(),databaseUnchanged:true,evidenceLevel:'BROWSER_FULL_STACK_WITH_NETWORK_RESPONSE_DROP'});await screenshot(b.page,'W24-api-error-manual-retained');
await b.page.unroute('**/ai-weekly-draft?*');const recovery=b.page.waitForResponse(r=>r.url().includes('/ai-weekly-draft?'));await b.page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true}).click();expect((await recovery).status()).toBe(200);await expect(b.page.getByRole('textbox',{name:'Gợi ý · Việc đã làm',exact:true})).toBeVisible();await expect(wb).toHaveValue(manual);receipt('C15-recovered',{providerCalls:0,manual:await wb.inputValue(),report:await get()});
}finally{receipt('final-dom',{a:await a.page.locator('main').innerText(),b:await b.page.locator('main').innerText()});await a.context.close();await b.context.close();}
});
