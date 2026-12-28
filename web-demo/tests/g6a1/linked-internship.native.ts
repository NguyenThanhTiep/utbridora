import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root,run} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import {d01} from '../fixtures/demand-ai-structured-data';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E01 D01 native preview apply explicit save and reload',async({browser})=>{
  test.setTimeout(180000);
  const a=await actor(browser,'hr@example.test');
  const errors:string[]=[],writes:{path:string;method:string}[]=[],apiErrors:unknown[]=[];
  a.page.on('pageerror',e=>errors.push(e.message));
  a.page.on('request',r=>{const url=new URL(r.url());if(url.pathname==='/api/v1/enterprise/demands'&&r.method()==='POST')writes.push({path:url.pathname,method:r.method()});});
  a.page.on('response',r=>{if(r.url().includes('/api/v1/')&&r.status()>=400)apiErrors.push({path:new URL(r.url()).pathname,status:r.status()});});
  try{
    await openWorkspacePage(a.page,'Nhu cầu thực tập');
    await a.page.getByRole('button',{name:'Tạo nhu cầu',exact:true}).click();
    await a.page.getByLabel('Trường nhận nhu cầu',{exact:true}).selectOption(id(11));
    await a.page.getByLabel('Kỳ thực tập',{exact:true}).selectOption(id(21));
    await a.page.getByLabel('Danh mục ngành của trường',{exact:true}).selectOption('school-demo-v1');
    const skills=a.page.getByLabel('Danh mục kỹ năng',{exact:true});
    await expect.poll(async()=>await skills.locator('option').count()).toBeGreaterThan(1);
    await skills.selectOption({index:1});
    await a.page.getByRole('button',{name:'Tạo bằng AI',exact:true}).click();
    await a.page.getByLabel('Mô tả nhu cầu bằng tiếng Việt',{exact:true}).fill(d01);
    const generated=a.page.waitForResponse(r=>r.url().endsWith('/enterprise/demands/ai-draft')&&r.request().method()==='POST');
    await a.page.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();
    const response=await generated;expect(response.status()).toBe(200);const draft=await response.json();
    expect(draft.mode).toBe('local-java');expect(draft.majorCodes).toEqual(['BIO','ENV']);expect(draft.durationWeeks).toBe(12);expect(draft.supportVndPerMonth).toBe(3000000);
    expect(draft.required.map((s:{skillCode:string})=>s.skillCode)).toEqual(['CHEM_2','SEC_4']);
    expect(draft.preferred.map((s:{skillCode:string})=>s.skillCode)).toEqual(['ENG_4','IND_2']);
    for(const skill of [...draft.required,...draft.preferred]){expect(skill.minLevel).toBeNull();expect(skill.minYearsPractice).toBeNull();}
    await expect(a.page.getByLabel('Gợi ý Ngày bắt đầu',{exact:true})).toHaveValue('11/01/2027');
    expect(writes).toHaveLength(0);await screenshot(a.page,'E01-preview');
    await a.page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ',exact:true}).click();
    await expect(a.page.getByLabel('Số lượng vị trí',{exact:false})).toHaveValue('20');
    await expect(a.page.getByLabel(/^Ngày bắt đầu thực tập/)).toHaveValue('2027-01-11');
    await expect(a.page.getByLabel(/^Ngày kết thúc thực tập/)).toHaveValue('2027-04-04');
    await expect(a.page.getByLabel(/^Hạn tuyển/)).toHaveValue('2027-01-05T17:00');
    expect(writes).toHaveLength(0);await screenshot(a.page,'E01-applied-not-saved');
    const saved=a.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/enterprise/demands'&&r.request().method()==='POST');
    await a.page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
    const saveResponse=await saved;const record=await saveResponse.json();receipt('E01-save-response',{status:saveResponse.status(),record});expect(saveResponse.status()).toBe(201);
    expect(writes).toHaveLength(1);expect(record.state).toBe('DRAFT');expect(record.data.quantity).toBe(20);
    expect(record.data.deadline).toBe('2027-01-05T10:00:00Z');expect(record.data.required.majorCodes).toEqual(['BIO','ENV']);
    fs.writeFileSync(path.join(root,'E01_LINKED_DEMAND.json'),JSON.stringify(record,null,2),{flag:'wx'});
    await a.page.reload();await openWorkspacePage(a.page,'Nhu cầu thực tập');
    const read=await a.context.request.get('/api/v1/enterprise/demands?size=100',{headers:{'X-Organization-Id':id(12)}});
    expect(read.status()).toBe(200);expect((await read.json()).content.find((d:{demandId:string})=>d.demandId===record.demandId).data).toEqual(record.data);
    await expect(a.page.getByText(record.data.title,{exact:true}).first()).toBeVisible();
    await screenshot(a.page,'E01-saved-reloaded');expect(errors).toEqual([]);
    receipt('E01-result',{classification:'BROWSER_FULL_STACK',draft,savedDemandId:record.demandId,fields:11,previewWrites:0,applyWrites:0,explicitSaveWrites:writes.length,errors,apiErrors});
  }finally{
    receipt('E01-diagnostics',{errors,apiErrors,writes});
    fs.writeFileSync(path.join(root,run+'-E01-final-dom.txt'),await a.page.locator('body').innerText());
    await a.context.close();
  }
});
