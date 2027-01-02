import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 actual approved future placement reads back and links to the worker-created WAITING_START case',async({browser})=>{
  const school=await actor(browser,'school@example.test');
  const approvedPlacement=JSON.parse(fs.readFileSync(path.join(root,'NATIVE_E03_R12-E03-placement-approved.json'),'utf8')).placement;
  const demand=JSON.parse(fs.readFileSync(path.join(root,'E01_LINKED_DEMAND.json'),'utf8'));
  try{
    const link=await school.context.request.get('/api/v1/school/placements/'+approvedPlacement.placementId+'/internship-link',{headers:{'X-Organization-Id':id(11)}});expect(link.status()).toBe(200);const handoff=await link.json();expect(handoff.state).toBe('AVAILABLE');expect(handoff.caseId).toMatch(/^[a-f0-9-]{36}$/);
    await openWorkspacePage(school.page,'Tiếp nhận thực tập');
    await school.page.getByRole('row').filter({hasText:demand.data.title}).getByRole('button',{name:'Xem tiếp nhận',exact:true}).click();
    await school.page.getByRole('button',{name:/^Xem hồ sơ tiếp nhận /}).click();
    const activate=school.page.getByRole('button',{name:'Kích hoạt thực tập',exact:true});await expect(activate).toBeVisible();await expect(activate).toBeDisabled();
    await expect(school.page.getByText('Chưa đến thời điểm kích hoạt. Hồ sơ chưa cho phép giao hoặc nộp nhiệm vụ thực tập.',{exact:true})).toBeVisible();
    fs.writeFileSync(path.join(root,'E03_LINKED_CASE_HANDOFF.json'),JSON.stringify({placement:approvedPlacement,handoff},null,2),{flag:'wx'});
    receipt('E03-placement-handoff',{classification:'BROWSER_FULL_STACK',placement:approvedPlacement,handoff,futureActivationDisabled:true,sourceWorkflowSeeded:false});await screenshot(school.page,'E03-school-approved-future');
  }finally{await school.context.close();}
});
