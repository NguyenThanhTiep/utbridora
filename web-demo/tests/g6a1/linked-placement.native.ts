import {test,expect} from '@playwright/test';
import {actor,id,receipt,command,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 completed two-round candidate enters actual school placement approval and asynchronous T3 handoff',async({browser})=>{
  test.setTimeout(180000);const admin=await actor(browser,'admin@example.test',true);
  try{
    const grant=await command(admin.context,'POST','/admin/school-delegations',{userId:id(2),schoolOrgId:id(11),termId:id(21),permissionCodes:['placement:school:write'],profileReadFields:[],validFrom:'2026-12-22T00:00:00Z',validUntil:'2027-04-22T00:00:00Z',decisionRef:'DEMO-G6A1-PLACEMENT-PREREQUISITE'});
    const data=await grant.json();receipt('placement-authorization-prerequisite',{classification:'AUTHORIZATION_PREREQUISITE',status:grant.status(),data});expect(grant.status()).toBe(201);
  }finally{await admin.context.close();}
  const hr=await actor(browser,'hr@example.test'),school=await actor(browser,'school@example.test');
  const linked=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_CANDIDATE.json'),'utf8'));
  const demand=JSON.parse(fs.readFileSync(path.join(root,'E01_LINKED_DEMAND.json'),'utf8'));
  try{
    await openWorkspacePage(hr.page,'Ứng viên đề xuất');
    await hr.page.getByLabel('Hợp tác đang xem',{exact:true}).selectOption(linked.cooperationId);
    await hr.page.getByRole('button',{name:'Xem hồ sơ',exact:true}).click();
    const accept=hr.page.waitForResponse(r=>r.url().endsWith('/enterprise/proposals/'+linked.proposalItemId+'/decision')&&r.request().method()==='PATCH');
    await expect(hr.page.getByRole('button',{name:'Tiếp nhận thực tập',exact:true})).toBeEnabled();
    await hr.page.getByRole('button',{name:'Tiếp nhận thực tập',exact:true}).click();
    const accepted=await accept,result=await accepted.json();receipt('E03-enterprise-accepted',{status:accepted.status(),result});expect(accepted.status()).toBe(200);expect(result.state).toBe('ENTERPRISE_ACCEPTED');await screenshot(hr.page,'E03-enterprise-accepted');
    await openWorkspacePage(school.page,'Tiếp nhận thực tập');
    await school.page.getByRole('row').filter({hasText:demand.data.title}).getByRole('button',{name:'Xem tiếp nhận',exact:true}).click();
    await school.page.getByLabel('Ứng viên đã được doanh nghiệp đồng ý',{exact:false}).selectOption(linked.proposalItemId);
    await school.page.getByLabel('Thời điểm có hiệu lực',{exact:true}).fill('2027-01-11T09:00');
    const create=school.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/school/placements'&&r.request().method()==='POST');
    await school.page.getByRole('button',{name:'Tạo hồ sơ chờ phê duyệt',exact:true}).click();
    const created=await create,placement=await created.json();receipt('E03-placement-created',{status:created.status(),placement});expect(created.status()).toBe(201);expect(placement.state).toBe('PENDING_APPROVAL');
    fs.writeFileSync(path.join(root,'E03_LINKED_PLACEMENT.json'),JSON.stringify(placement,null,2),{flag:'wx'});
    await school.page.getByRole('button',{name:'Phê duyệt tiếp nhận',exact:true}).click();
    await school.page.getByLabel('Căn cứ thao tác tiếp nhận',{exact:true}).fill('DEMO-G6A1-PLACEMENT-APPROVE');
    const approve=school.page.waitForResponse(r=>r.url().endsWith('/placements/'+placement.placementId+'/approve')&&r.request().method()==='POST');
    await school.page.getByRole('button',{name:'Xác nhận phê duyệt',exact:true}).click();
    const approved=await approve,approvedPlacement=await approved.json();receipt('E03-placement-approved',{status:approved.status(),placement:approvedPlacement});expect(approved.status()).toBe(200);expect(approvedPlacement.state).toBe('APPROVED');
    await expect(school.page.getByRole('button',{name:'Kích hoạt thực tập',exact:true})).toBeDisabled();
    let handoff:Record<string,unknown>={};
    await expect.poll(async()=>{const r=await school.context.request.get('/api/v1/school/placements/'+placement.placementId+'/internship-link',{headers:{'X-Organization-Id':id(11)}});expect(r.status()).toBe(200);handoff=await r.json();return handoff.state;}).toBe('AVAILABLE');
    expect(handoff.caseId).toMatch(/^[a-f0-9-]{36}$/);
    fs.writeFileSync(path.join(root,'E03_LINKED_CASE_HANDOFF.json'),JSON.stringify({placement:approvedPlacement,handoff},null,2),{flag:'wx'});
    receipt('E03-placement-handoff',{classification:'BROWSER_FULL_STACK',placement:approvedPlacement,handoff,futureActivationDisabled:true,sourceWorkflowSeeded:false});await screenshot(school.page,'E03-school-approved-future');
  }finally{receipt('E03-placement-final-dom',{school:await school.page.locator('body').innerText(),hr:await hr.page.locator('body').innerText()});await Promise.all([hr.context.close(),school.context.close()]);}
});
