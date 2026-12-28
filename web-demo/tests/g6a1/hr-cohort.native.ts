import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E04 HR creates actual cohort in selected enterprise school term scope',async({browser})=>{
  test.setTimeout(180000);const hr=await actor(browser,'hr@example.test');
  try{
    await openWorkspacePage(hr.page,'Không gian thực tập');
    await hr.page.getByLabel('Phân công đang làm việc',{exact:true}).selectOption(id(72));
    await openWorkspacePage(hr.page,'Đợt thực tập');
    await hr.page.getByRole('button',{name:'+ Tạo đợt thực tập',exact:true}).click();
    await hr.page.getByLabel('Mã đợt',{exact:true}).fill('G6A1-D01-12W');
    await hr.page.getByLabel('Tên đợt',{exact:true}).fill('G6A1 — 20 sinh viên, hóa chất và môi trường, 12 tuần');
    const create=hr.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/t3/cohorts'&&r.request().method()==='POST');
    await hr.page.getByRole('button',{name:'Tạo đợt',exact:true}).click();
    const created=await create,cohort=await created.json();receipt('E04-cohort-created',{status:created.status(),cohort});expect(created.status()).toBe(201);expect(cohort.schoolOrgId).toBe(id(11));expect(cohort.enterpriseOrgId).toBe(id(12));expect(cohort.termId).toBe(id(21));
    fs.writeFileSync(path.join(root,'E04_LINKED_COHORT.json'),JSON.stringify(cohort,null,2),{flag:'wx'});await screenshot(hr.page,'E04-cohort-created');
  }finally{receipt('E04-cohort-final-dom',{hr:await hr.page.locator('body').innerText()});await hr.context.close();}
});
