import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {prepareG4c} from './fixtures/g4c-helper';
const states=['priorities','overdue','revision','new-assignment','checklist','checklist-partial','checklist-all','weekly-input','weekly-preview','weekly-applied','weekly-empty','weekly-no-evidence','friday-reminder','student-actions','mentor-actions','fallback','denied','history'];
test.describe('G4C desktop evidence — not part of regression totals',()=>{
  test.skip(process.env.G4C_CAPTURE!=='true','Explicit screenshot run only');
  for(const size of [{width:1366,height:768},{width:1440,height:900}])for(const state of states)test(state+' '+size.width,async({page})=>{
    const root=process.env.G4C_CAPTURE_ROOT;if(!root||!path.resolve(root).includes('ai-v3-g4c-'))throw Error('Owned output path required');fs.mkdirSync(root,{recursive:true});
    await page.setViewportSize(size);
    const checklist=state.startsWith('checklist')||state==='fallback'||state==='denied';const weekly=state.startsWith('weekly');
    const p=await prepareG4c(page,{mode:state==='fallback'?'local-fallback':'gemini',empty:state==='weekly-empty',denial:state==='denied',mentor:state==='mentor-actions',history:state==='history'});
    const view=checklist?'checklist':weekly?'weekly':state==='friday-reminder'?'reminder':state==='history'?'history':'priorities';
    await page.goto('/tests/fixtures/g4c-student.html?view='+view+(state==='mentor-actions'?'&role=mentor':''));
    if(checklist){await page.getByRole('button',{name:'Chia nhỏ công việc bằng AI'}).click();if(state==='denied')await expect(page.getByRole('alert')).toContainText('Đã đóng dữ liệu cũ');else{await expect(page.getByRole('checkbox')).toHaveCount(5);if(state==='checklist-partial'){await page.getByRole('checkbox').nth(0).check();await page.getByRole('checkbox').nth(1).check();}if(state==='checklist-all')for(const box of await page.getByRole('checkbox').all())await box.check();}}
    else if(weekly){await expect(page.locator('#swr-input-work')).toBeVisible();if(state!=='weekly-input'){await page.getByRole('button',{name:'Gợi ý báo cáo tuần'}).click();await expect(page.getByRole('table')).toBeVisible();if(state==='weekly-applied'){await page.getByRole('button',{name:'Áp dụng tất cả phần hợp lệ'}).click();await expect(page.getByText('Đã áp dụng 3 trường vào biểu mẫu, chưa lưu.')).toBeVisible();}else await page.getByRole('table').scrollIntoViewIfNeeded();}}
    else if(state==='friday-reminder')await expect(page.getByRole('heading',{name:'Bạn có báo cáo tuần cần hoàn thiện'})).toBeVisible();
    else if(state==='history'){await page.getByRole('button',{name:'Lịch sử',exact:true}).click();await expect(page.getByText('Sản phẩm mô phỏng bản 1',{exact:false})).toBeVisible();}
    else {await expect(page.getByRole('heading',{name:'Việc bạn nên làm tiếp theo'})).toBeVisible();if(state==='new-assignment'){p.assignNow();await page.getByRole('button',{name:'Tải lại gợi ý',exact:true}).click();await expect(page.getByText('Mới giao',{exact:true})).toHaveCount(1);}}
    await page.evaluate(()=>document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width+1);
    const stem=state+'-'+size.width+'x'+size.height;await page.screenshot({path:path.join(root,stem+'-viewport.png')});await page.screenshot({path:path.join(root,stem+'-full.png'),fullPage:true});
    fs.writeFileSync(path.join(root,stem+'.json'),JSON.stringify({state,viewport:size,source:'MOCK',componentSource:'actual G4C working tree',writes:p.writes,llmRequestsToMock:p.llm,realLlmCalls:0},null,2));
  });
});
