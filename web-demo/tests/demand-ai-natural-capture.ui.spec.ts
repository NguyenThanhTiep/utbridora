import {test,expect,type Locator,type Page} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {prepare,open,natural} from './fixtures/g3a3-helper';
import type {DemandDraft} from '../src/modules/cooperation/demand/aiDraft';
const directory=process.env.G3A3_CAPTURE_DIR;
if(directory){
 const samples=JSON.parse(fs.readFileSync(process.env.G3A3_FIXTURE!,'utf8')) as Record<string,DemandDraft>;
 const cases=['input','preview-85-days','catalog-missing','supplement-confirmed','applied','manual-retained','invalid-date','java-internal','network-error'];
 for(const width of [1366,1440])for(const state of cases)test(`G3A3 capture ${width} ${state}`,async({page})=>{
   await page.setViewportSize({width,height:width===1366?768:900});const data=state==='invalid-date'?samples.invalid:state==='java-internal'?samples.empty:samples.natural;
   const s=await prepare(page,data,{hold:state==='manual-retained',failure:state==='network-error'});await open(page,state==='java-internal'?'Tuyển thực tập sinh':state==='invalid-date'?natural.replace('10/1/2027','31/2/2027'):natural);
   if(state==='manual-retained')await page.getByLabel('Tên nhu cầu',{exact:false}).fill('Tiêu đề người dùng giữ nguyên');
   if(state!=='input'){
     await page.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();
     if(state==='manual-retained'){await page.getByLabel('Tên nhu cầu',{exact:false}).fill('Người dùng sửa trong lúc chờ');s.release();}
     if(state!=='network-error')await expect(page.getByRole('table')).toBeVisible();else await expect(page.locator('.demand-ai .notice')).toBeVisible();
   }
   if(['supplement-confirmed','applied'].includes(state)){await page.getByLabel('Phân loại Java',{exact:true}).selectOption('preferred');await page.getByRole('button',{name:'Thêm Java vào gợi ý'}).click();}
   if(['applied','manual-retained'].includes(state)){await page.getByRole('button',{name:'Áp dụng tất cả trường hợp lệ'}).click();await expect(page.locator('.demand-ai-summary')).toContainText('Đã áp dụng');}
   let target:Locator=page.locator('.demand-ai');
   if(state==='preview-85-days')target=page.locator('.demand-ai-summary');
   if(state==='catalog-missing')target=page.locator('.demand-ai-warning').filter({hasText:'Cần đối chiếu danh mục'});
   if(state==='supplement-confirmed')target=page.getByRole('region',{name:'Đề xuất bổ sung'});
   if(state==='applied')target=page.locator('.demand-ai-summary');
   if(state==='manual-retained')target=page.getByRole('row').filter({has:page.getByRole('rowheader',{name:/^Tiêu đề/})});
   if(state==='invalid-date')target=page.locator('.demand-ai-warning').filter({hasText:'Cần lựa chọn trước khi áp dụng'});
   await frame(page,target);
   if(state==='preview-85-days')await expect(page.getByText(/hai ngày là 85 ngày/)).toBeInViewport();
   if(state==='manual-retained')await expect(target).toContainText('Dữ liệu đang nhập đã đổi');
   await page.evaluate(()=>{const label=document.createElement('div');label.textContent='DỮ LIỆU MÔ PHỎNG · PROVIDER GIẢ · G3A.3';Object.assign(label.style,{position:'fixed',right:'8px',bottom:'2px',fontSize:'10px',padding:'3px 7px',background:'#e7f4ee',color:'#175b49',zIndex:'10000'});document.body.append(label);});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(s.writes).toEqual([]);
   fs.mkdirSync(directory,{recursive:true});await page.screenshot({path:path.join(directory,`${width}-${state}-viewport.png`)});
   if(['preview-85-days','applied','manual-retained'].includes(state)&&await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight+10))await page.screenshot({path:path.join(directory,`${width}-${state}-full.png`),fullPage:true});
 });
}
async function frame(page:Page,target:Locator){await target.evaluate(e=>e.scrollIntoView({behavior:'instant',block:'start'}));await expect(target).toBeInViewport();}
