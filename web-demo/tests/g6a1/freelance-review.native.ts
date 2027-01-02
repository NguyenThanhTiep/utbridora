import {test,expect} from '@playwright/test';
import {actor,receipt,screenshot,root} from './native-support';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 FRE01 readback continuation and FRE02 school grounded AI summary explicit approval company publication',async({browser})=>{
  test.setTimeout(180000);const project=JSON.parse(fs.readFileSync(path.join(root,'FRE01_LINKED_PROJECT.json'),'utf8'));
  const manager=await actor(browser,'coordinator@example.test');
  try{
    await manager.page.goto('/freelance?recordId='+project.id+'&resourceType=PROJECT');
    const detail=manager.page.locator('.fl-detail');await expect(detail.getByRole('heading',{name:project.terms.title,exact:true})).toBeVisible();
    const read=await manager.context.request.get('/api/v1/freelance/projects/'+project.id+'/draft');expect(read.status()).toBe(200);expect((await read.json()).terms).toEqual(project.terms);
    await expect(manager.page.getByText('Phiên bản 1',{exact:true}).first()).toBeVisible();
    await detail.getByRole('button',{name:'Gửi trường duyệt',exact:true}).click();
    const submit=manager.page.waitForResponse(r=>r.url().endsWith('/projects/'+project.id+'/submit')&&r.request().method()==='POST');
    await manager.page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();
    const submitted=await submit;expect(submitted.status()).toBe(200);receipt('FRE01-submitted',await submitted.json());await screenshot(manager.page,'FRE01-submitted');
    const school=await actor(browser,'school@example.test');
    try{
      const writes:string[]=[];school.page.on('request',r=>{const p=new URL(r.url()).pathname;if(r.method()!=='GET'&&p.startsWith('/api/v1/freelance/')&&!p.startsWith('/api/v1/freelance/ai/'))writes.push(p);});
      await school.page.goto('/freelance?recordId='+project.id+'&resourceType=PROJECT');
      const view=school.page.locator('.fl-detail');await expect(view.getByRole('heading',{name:project.terms.title,exact:true})).toBeVisible();
      const ai=school.page.getByRole('region',{name:'Tóm tắt bản gửi duyệt',exact:true});
      await ai.getByRole('button',{name:'Tóm tắt bản gửi duyệt',exact:true}).click();
      const generated=school.page.waitForResponse(r=>r.url().endsWith('/freelance/ai/draft')&&r.request().method()==='POST');
      await ai.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();
      const response=await generated,draft=await response.json();receipt('FRE02-AI-summary',{status:response.status(),draft});expect(response.status()).toBe(200);expect(draft.source).toBe('java');
      const facts=draft.checklist.join('\n');expect(facts).toContain('DEMO - Enterprise A');expect(facts).toContain(project.terms.applyUntil);expect(facts).toContain('12000000.25');
      for(const m of project.terms.milestones){expect(facts).toContain(m.acceptanceCriteria);expect(facts).toContain(m.dueAt);}
      await expect(ai).toContainText('05/01/2027');expect(writes).toEqual([]);await screenshot(school.page,'FRE02-school-summary');
      await school.page.getByLabel('Nhận xét',{exact:true}).fill('Điều khoản 4 sinh viên, 6 tuần, ba mốc và thù lao đã rõ; phê duyệt dự án, không đánh giá năng lực sinh viên.');
      await school.page.getByLabel('Căn cứ quyết định',{exact:true}).fill('DEMO-G6A1-FREELANCE-APPROVE');
      await school.page.getByRole('button',{name:'Duyệt dự án',exact:true}).click();
      const approve=school.page.waitForResponse(r=>r.url().endsWith('/projects/'+project.id+'/review')&&r.request().method()==='POST');
      await school.page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();
      const approved=await approve;expect(approved.status()).toBe(200);receipt('FRE02-approved',await approved.json());await screenshot(school.page,'FRE02-school-approved');
    }finally{await school.context.close();}
    await manager.page.reload();await manager.page.locator('.fl-detail').getByRole('button',{name:'Công bố tuyển',exact:true}).click();
    const publish=manager.page.waitForResponse(r=>r.url().endsWith('/projects/'+project.id+'/publish')&&r.request().method()==='POST');
    await manager.page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();
    const published=await publish;expect(published.status()).toBe(200);receipt('FRE02-published',await published.json());await screenshot(manager.page,'FRE02-published');
  }finally{receipt('FRE02-final-dom',{manager:await manager.page.locator('body').innerText()});await manager.context.close();}
});
