import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E04 HR reviews and explicitly intakes primary linked case plus19 declared inputs into actual cohort',async({browser})=>{
  test.setTimeout(180000);const hr=await actor(browser,'hr@example.test');
  const cohort=JSON.parse(fs.readFileSync(path.join(root,'E04_LINKED_COHORT.json'),'utf8'));
  const primary=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_CASE_HANDOFF.json'),'utf8'));
  const addon=JSON.parse(fs.readFileSync(path.join(root,'E04_ADDON_PREREQUISITES.json'),'utf8'));
  const expected=[primary.placement.placementId,...addon.students.map((s:{placementId:string})=>s.placementId)].sort();
  try{
    await openWorkspacePage(hr.page,'Không gian thực tập');await hr.page.getByLabel('Phân công đang làm việc',{exact:true}).selectOption(id(72));
    await openWorkspacePage(hr.page,'Đợt thực tập');await hr.page.getByLabel('Đợt thực tập',{exact:true}).selectOption(cohort.cohortId);
    const picker=hr.page.locator('.placement-candidates');await picker.getByRole('button',{name:'Chọn hợp lệ',exact:true}).click();
    await expect(picker.locator('input[type=checkbox]:checked')).toHaveCount(20);
    await picker.getByRole('button',{name:'Tiếp nhận 20 sinh viên đã chọn',exact:true}).click();
    await expect(hr.page.getByText('Xác nhận tiếp nhận vào '+cohort.name+' (20 sinh viên)',{exact:true})).toBeVisible();
    await screenshot(hr.page,'E04-intake-review20');
    const intake=hr.page.waitForResponse(r=>r.url().endsWith('/cohorts/'+cohort.cohortId+'/members:batch')&&r.request().method()==='POST');
    await hr.page.getByRole('button',{name:'Xác nhận tiếp nhận 20 sinh viên',exact:true}).click();
    const accepted=await intake,result=await accepted.json();receipt('E04-intake20',{status:accepted.status(),result});expect(accepted.status()).toBe(200);expect(result.items).toHaveLength(20);expect(result.items.every((i:{outcome:string})=>i.outcome==='ADDED')).toBe(true);expect(result.items.map((i:{placementId:string})=>i.placementId).sort()).toEqual(expected);
    fs.writeFileSync(path.join(root,'E04_LINKED_INTAKE.json'),JSON.stringify(result,null,2),{flag:'wx'});await screenshot(hr.page,'E04-intake20-completed');
  }finally{receipt('E04-intake-final-dom',{hr:await hr.page.locator('body').innerText()});await hr.context.close();}
});
