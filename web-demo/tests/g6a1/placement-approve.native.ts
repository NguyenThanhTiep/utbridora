import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 continue actual pending placement through expanded native detail approval and asynchronous handoff',async({browser})=>{
  test.setTimeout(180000);const school=await actor(browser,'school@example.test');
  const placement=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_PLACEMENT.json'),'utf8'));
  const demand=JSON.parse(fs.readFileSync(path.join(root,'E01_LINKED_DEMAND.json'),'utf8'));
  try{
    await openWorkspacePage(school.page,'Tiếp nhận thực tập');
    await school.page.getByRole('row').filter({hasText:demand.data.title}).getByRole('button',{name:'Xem tiếp nhận',exact:true}).click();
    const details=school.page.getByRole('button',{name:/^Xem hồ sơ tiếp nhận /});await expect(details).toHaveCount(1);await details.click();
    await school.page.getByRole('button',{name:'Phê duyệt tiếp nhận',exact:true}).click();
    await school.page.getByLabel('Căn cứ thao tác tiếp nhận',{exact:true}).fill('DEMO-G6A1-PLACEMENT-APPROVE');
    const approve=school.page.waitForResponse(r=>r.url().endsWith('/placements/'+placement.placementId+'/approve')&&r.request().method()==='POST');
    await school.page.getByRole('button',{name:'Xác nhận phê duyệt',exact:true}).click();
    const approved=await approve,approvedPlacement=await approved.json();receipt('E03-placement-approved',{status:approved.status(),placement:approvedPlacement});expect(approved.status()).toBe(200);expect(approvedPlacement.state).toBe('APPROVED');
    // The create/approval refresh can collapse the row; open it through the same visible detail action.
    const activate=school.page.getByRole('button',{name:'Kích hoạt thực tập',exact:true});
    if(!await activate.isVisible())await school.page.getByRole('button',{name:/^Xem hồ sơ tiếp nhận /}).click();
    await expect(activate).toBeDisabled();
    let handoff:Record<string,unknown>={};
    await expect.poll(async()=>{const result=await school.context.request.get('/api/v1/school/placements/'+placement.placementId+'/internship-link',{headers:{'X-Organization-Id':id(11)}});expect(result.status()).toBe(200);handoff=await result.json();return handoff.state;}).toBe('AVAILABLE');
    expect(handoff.caseId).toMatch(/^[a-f0-9-]{36}$/);
    fs.writeFileSync(path.join(root,'E03_LINKED_CASE_HANDOFF.json'),JSON.stringify({placement:approvedPlacement,handoff},null,2),{flag:'wx'});
    receipt('E03-placement-handoff',{classification:'BROWSER_FULL_STACK',placement:approvedPlacement,handoff,futureActivationDisabled:true,sourceWorkflowSeeded:false});await screenshot(school.page,'E03-school-approved-future');
  }finally{receipt('E03-approve-final-dom',{school:await school.page.locator('body').innerText()});await school.context.close();}
});
