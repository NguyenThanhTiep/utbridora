import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root,command} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';import path from 'node:path';
test('G6A1 E04 four balanced groups preview0groupwrites, three mentor proposals, explicit confirm, samekey retry',async({browser})=>{
test.setTimeout(180000);const hr=await actor(browser,'hr@example.test');
const cohort=JSON.parse(fs.readFileSync(path.join(root,'E04_LINKED_COHORT.json'),'utf8'));
const headers={'X-Context-Assignment-Id':id(72)},base='/t3/cohorts/'+cohort.cohortId;
const before=await(await hr.context.request.get('/api/v1'+base+'/groups',{headers})).json();
try{
await openWorkspacePage(hr.page,'Không gian thực tập');await hr.page.getByLabel('Phân công đang làm việc',{exact:true}).selectOption(id(72));await openWorkspacePage(hr.page,'Đợt thực tập');await hr.page.getByLabel('Đợt thực tập',{exact:true}).selectOption(cohort.cohortId);
await hr.page.getByRole('button',{name:'Sang Nhóm thực tập để chia nhóm',exact:true}).click();
const ai=hr.page.getByRole('region',{name:'AI hỗ trợ chuẩn bị đợt thực tập',exact:true});
const contextWait=hr.page.waitForResponse(r=>r.url().endsWith(base+'/preparation')&&r.request().method()==='GET');
await ai.getByRole('button',{name:'AI hỗ trợ chuẩn bị đợt thực tập',exact:true}).click();
const initial=await(await contextWait).json();receipt('E04-preparation-context',initial);expect(initial.students).toHaveLength(20);expect(initial.mentors).toHaveLength(3);
await ai.getByLabel('Số nhóm dự kiến',{exact:false}).fill('4');
const checked=hr.page.waitForResponse(r=>r.url().endsWith(base+'/preparation/check')&&r.request().method()==='POST');
await ai.getByRole('button',{name:'Kiểm tra và đề xuất phương án',exact:true}).click();
const checkedResponse=await checked,draft=await checkedResponse.json();receipt('E04-draft',{status:checkedResponse.status(),draft});expect(checkedResponse.status()).toBe(200);expect(draft.groups.map((g:string[])=>g.length)).toEqual([5,5,5,5]);expect(new Set(draft.groups.flat()).size).toBe(20);
await screenshot(hr.page,'E04-AI-fourgroups-three-mentor-preview');
const previewResponse=hr.page.waitForResponse(r=>r.url().endsWith(base+'/groups:auto')&&r.request().method()==='POST'&&r.request().postDataJSON().mode==='PREVIEW');
await ai.getByRole('button',{name:'Áp dụng vào bản xem trước',exact:true}).click();const preview=await previewResponse,plan=await preview.json();receipt('E04-preview',{status:preview.status(),plan});expect(preview.status()).toBe(200);
const afterPreview=await(await hr.context.request.get('/api/v1'+base+'/groups',{headers})).json();expect(afterPreview).toEqual(before);
for(let n=1;n<=4;n++){const section=ai.locator('details.hr-preparation-group').nth(n-1);await section.locator('summary').click();await section.getByLabel('Tên riêng nhóm '+n,{exact:false}).fill('G6A1 — Nhóm '+n);}
await screenshot(hr.page,'E04-explicit-group-names-before-confirm');
const confirmWait=hr.page.waitForResponse(r=>r.url().endsWith(base+'/groups:auto')&&r.request().method()==='POST'&&r.request().postDataJSON().mode==='CONFIRM');
await ai.getByRole('button',{name:'Xác nhận tạo 4 nhóm',exact:true}).click();const confirmed=await confirmWait,groups=await confirmed.json(),request=confirmed.request();
receipt('E04-confirm',{status:confirmed.status(),groups});expect(confirmed.status()).toBe(200);expect(groups).toHaveLength(4);expect(groups.map((g:{caseIds:string[]})=>g.caseIds.length)).toEqual([5,5,5,5]);
fs.writeFileSync(path.join(root,'E04_LINKED_GROUPS.json'),JSON.stringify(groups,null,2),{flag:'wx'});
const reqHeaders=await request.allHeaders(),key=reqHeaders['idempotency-key'];expect(key).toBeTruthy();const retry=await command(hr.context,'POST',base+'/groups:auto',request.postDataJSON(),headers,key);expect(retry.status()).toBe(200);expect(await retry.json()).toEqual(groups);receipt('E04-confirm-same-key-retry',{status:retry.status(),groups:await retry.json()});
await screenshot(hr.page,'E04-fourgroups-created-no-auto-mentor');
}finally{receipt('E04-grouping-final-dom',{hr:await hr.page.locator('body').innerText()});await hr.context.close();}
});
