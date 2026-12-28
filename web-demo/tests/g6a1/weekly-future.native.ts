import {test,expect} from '@playwright/test';
import {actor,receipt,screenshot,root} from './native-support';
import fs from 'node:fs';import path from 'node:path';
for(const timezoneId of ['Asia/Ho_Chi_Minh','America/Los_Angeles'])test('G6A1 W03 future-effective linked case409 retains manual input, neartrigger feedback '+timezoneId,async({browser})=>{
const tag=timezoneId.replaceAll('/','-'),sv=await actor(browser,'student@example.test',false,{timezoneId});
const linked=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_CASE_HANDOFF.json'),'utf8')),caseId=linked.handoff.caseId;
const writes:{path:string;method:string}[]=[];sv.page.on('request',r=>{if(r.url().includes('/api/v1/t3/')&&r.method()!=='GET')writes.push({path:new URL(r.url()).pathname,method:r.method()});});
try{
await sv.page.goto('/thuc-tap/bao-cao-danh-gia#case='+caseId+'&weekStart=2027-02-01');
const work=sv.page.getByLabel('Việc đã làm',{exact:true}),plan=sv.page.getByLabel('Kế hoạch tiếp theo',{exact:true});await work.fill('G6A1 ghi chú thủ công cần giữ nguyên.');await plan.fill('Chờ ngày bắt đầu theo hồ sơ được duyệt.');
const button=sv.page.getByRole('button',{name:'Gợi ý báo cáo tuần',exact:true});const response=sv.page.waitForResponse(r=>r.url().includes('/cases/'+caseId+'/ai-weekly-draft?weekStart=2027-02-01'));
await button.click();const result=await response;expect(result.status()).toBe(409);
const alert=sv.page.locator('.student-assist-error');await expect(alert).toBeVisible();await expect(alert).toContainText('chưa đến');await expect(work).toHaveValue('G6A1 ghi chú thủ công cần giữ nguyên.');await expect(plan).toHaveValue('Chờ ngày bắt đầu theo hồ sơ được duyệt.');
const triggerBox=await button.boundingBox(),alertBox=await alert.boundingBox();expect(triggerBox).toBeTruthy();expect(alertBox).toBeTruthy();const gap=alertBox!.y-triggerBox!.y-triggerBox!.height;expect(gap).toBeLessThan(120);expect(gap).toBeGreaterThan(-20);expect(writes).toEqual([]);
receipt('W03-'+tag,{status:result.status(),body:await result.json(),caseState:'WAITING_START',placement:linked.placement,timezoneId,triggerBox,alertBox,gap,writes,manualRetained:true,dom:await sv.page.locator('main').innerText()});await screenshot(sv.page,'W03-future409-'+tag);
}finally{await sv.context.close();}
});
