import {test,expect,type Page} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E02 continue R1 UI submission through revision amend resubmit snapshot approve and AI06',async({browser})=>{
  test.setTimeout(180000);
  const d=JSON.parse(fs.readFileSync(path.join(root,'E01_LINKED_DEMAND.json'),'utf8'));
  const hr=await actor(browser,'hr@example.test'),school=await actor(browser,'school@example.test');
  const close=async(page:Page)=>{await page.getByRole('dialog',{name:'Chi tiết đề nghị hợp tác',exact:true}).getByRole('button',{name:'Đóng chi tiết',exact:true}).click();};
  try{
    // Continue the actual UI submission retained by R1; do not create or seed another cooperation.
    const linked=JSON.parse(fs.readFileSync(path.join(root,'E02_LINKED_COOPERATION.json'),'utf8'));
    const coop=linked.cooperationId;
    const current=await school.context.request.get('/api/v1/school/cooperations/'+coop,{headers:{'X-Organization-Id':id(11)}});
    expect(current.status()).toBe(200);expect((await current.json()).cooperation.state).toBe('SUBMITTED');
    await openWorkspacePage(school.page,'Duyệt hợp tác');
    const row=school.page.getByRole('row').filter({hasText:d.data.title});await expect(row).toHaveCount(1);
    await row.getByRole('button',{name:/Xem nội dung đề nghị/}).click();
    await school.page.getByRole('combobox',{name:/^Kết quả xét duyệt/}).selectOption('REQUEST_INFO');
    await school.page.getByLabel('Căn cứ quyết định',{exact:true}).fill('DEMO-G6A1-REQUEST-DESCRIPTION');
    await school.page.getByRole('group',{name:'Thông tin cần bổ sung',exact:true}).getByLabel('Mô tả',{exact:true}).check();
    const revise=school.page.waitForResponse(r=>r.url().endsWith('/'+coop+'/decision')&&r.request().method()==='PATCH');
    await school.page.getByRole('button',{name:'Lưu kết quả xét duyệt',exact:true}).click();
    const reviseResponse=await revise,revision=await reviseResponse.json();receipt('E02-request-info',{status:reviseResponse.status(),revision});expect(revision.state).toBe('NEEDS_CHANGES');
    await screenshot(school.page,'E02-school-request-info');
    await hr.page.reload();await openWorkspacePage(hr.page,'Nhu cầu thực tập');
    await hr.page.getByRole('button',{name:'Sửa bản nháp '+d.data.title,exact:true}).click();
    const description=d.data.description+'\n- Ghi nhận kết quả và bàn giao mẫu theo hướng dẫn của Mentor.';
    await hr.page.getByLabel('Mô tả công việc',{exact:true}).fill(description);
    const amend=hr.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/enterprise/demands/'+d.demandId&&r.request().method()==='PATCH');
    await hr.page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
    const amended=await amend;expect(amended.ok()).toBe(true);const amendedDemand=await amended.json();receipt('E02-amended-demand',amendedDemand);
    await openWorkspacePage(hr.page,'Hợp tác');
    await hr.page.getByRole('row').filter({hasText:d.data.title}).getByRole('button',{name:/Xem nội dung đề nghị/}).click();
    const resubmit=hr.page.waitForResponse(r=>r.url().endsWith('/'+coop+'/submit')&&r.request().method()==='PATCH');
    await hr.page.getByRole('button',{name:'Gửi lại đề nghị hợp tác',exact:true}).click();
    const resent=await resubmit;expect(resent.ok()).toBe(true);const submitted=await resent.json();receipt('E02-resubmitted',submitted);expect(submitted.submissionNo).toBe(2);
    await school.page.reload();await openWorkspacePage(school.page,'Duyệt hợp tác');
    await school.page.getByRole('row').filter({hasText:d.data.title}).getByRole('button',{name:/Xem nội dung đề nghị/}).click();
    await expect(school.page.locator('.school-coop-summary')).toContainText('Ghi nhận kết quả và bàn giao mẫu');
    await school.page.getByLabel('Căn cứ quyết định',{exact:true}).fill('DEMO-G6A1-APPROVE-REV2');
    const approve=school.page.waitForResponse(r=>r.url().endsWith('/'+coop+'/decision')&&r.request().method()==='PATCH');
    await school.page.getByRole('button',{name:'Lưu kết quả xét duyệt',exact:true}).click();
    const approvedResponse=await approve,approved=await approvedResponse.json();receipt('E02-approved',{status:approvedResponse.status(),approved});expect(approved.state).toBe('APPROVED');
    await screenshot(school.page,'E02-approved');
    const advice=await school.context.request.get('/api/v1/school/cooperations/'+coop+'/next-steps?version='+approved.version,{headers:{'X-Organization-Id':id(11)}});
    expect(advice.status()).toBe(200);receipt('E02-AI06',{status:advice.status(),advice:await advice.json(),externalProviderEnabled:false,businessCommandIssued:false});
  }finally{receipt('E02-final-urls',{hr:hr.page.url(),school:school.page.url()});await Promise.all([hr.context.close(),school.context.close()]);}
});
