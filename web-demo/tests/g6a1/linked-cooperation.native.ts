import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

const source=()=>JSON.parse(fs.readFileSync(path.join(root,'E01_LINKED_DEMAND.json'),'utf8'));
test('G6A1 E01 saved demand from R2 reloads through the documented list API and real UI',async({browser})=>{
  const saved=source(),a=await actor(browser,'hr@example.test');
  try{
    await openWorkspacePage(a.page,'Nhu cầu thực tập');
    const read=await a.context.request.get('/api/v1/enterprise/demands?size=100',{headers:{'X-Organization-Id':id(12)}});
    expect(read.status()).toBe(200);const actual=(await read.json()).content.find((d:{demandId:string})=>d.demandId===saved.demandId);
    expect(actual.data).toEqual(saved.data);expect(actual.state).toBe('DRAFT');
    const row=a.page.getByRole('row').filter({hasText:saved.data.title});await expect(row).toHaveCount(1);
    await row.getByRole('button',{name:'Sửa bản nháp '+saved.data.title,exact:true}).click();
    await expect(a.page.getByLabel(/^Số lượng vị trí/)).toHaveValue('20');
    await expect(a.page.getByLabel(/^Ngày bắt đầu thực tập/)).toHaveValue('2027-01-11');
    await expect(a.page.getByLabel(/^Ngày kết thúc thực tập/)).toHaveValue('2027-04-04');
    await expect(a.page.getByLabel(/^Hạn tuyển/)).toHaveValue('2027-01-05T17:00');
    await expect(a.page.getByLabel(/^Quyền lợi/)).toHaveValue(saved.data.benefits);
    for(const name of ['Chuẩn độ','Python','Giao tiếp tiếng Anh','Lập kế hoạch sản xuất'])await expect(a.page.locator('.demand-skill-name-tag').filter({hasText:new RegExp('^'+name+'$')})).toBeVisible();
    await screenshot(a.page,'E01-saved-reloaded');receipt('E01-readback',{classification:'BROWSER_FULL_STACK',savedBy:'NATIVE_E01_R2 explicit UI save',seeded:false,demandId:saved.demandId,actual});
  }finally{await a.context.close();}
});
