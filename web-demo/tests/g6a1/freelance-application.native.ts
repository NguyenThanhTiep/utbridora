import {test,expect} from '@playwright/test';
import {actor,receipt,screenshot,root} from './native-support';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 FRE03 FRE04 separate student native grounded introduction explicit consent human criteria offer and accept',async({browser})=>{
  test.setTimeout(180000);const student=await actor(browser,'student@example.test'),manager=await actor(browser,'coordinator@example.test');
  const project=JSON.parse(fs.readFileSync(path.join(root,'FRE01_LINKED_PROJECT.json'),'utf8'));
  try{
    await student.page.goto('/freelance?recordId='+project.id+'&resourceType=PROJECT');
    await student.page.locator('.fl-detail').getByRole('button',{name:'Ứng tuyển dự án',exact:true}).click();
    const ai=student.page.getByRole('region',{name:'Gợi ý nội dung ứng tuyển',exact:true});
    const selected=()=>student.page.locator('.fl-checks input[type=checkbox]').evaluateAll(nodes=>nodes.map(n=>({label:n.parentElement?.textContent,checked:(n as HTMLInputElement).checked})));
    const before=await selected(),consent=student.page.getByLabel('Tôi đồng ý chia sẻ các mục đã chọn cho việc tuyển chọn dự án này.',{exact:true});await expect(consent).not.toBeChecked();
    await ai.getByRole('button',{name:'Gợi ý nội dung ứng tuyển',exact:true}).click();
    await ai.getByLabel('Kỹ năng bạn tự chọn để đối chiếu',{exact:true}).fill('Thiết kế web');
    const facts='Tôi đã tự thực hiện một bản mẫu danh mục với dữ liệu thử và có thể giải thích cách kiểm tra dữ liệu đầu vào.';
    await ai.getByLabel('Thông tin muốn đưa vào gợi ý',{exact:true}).fill(facts);
    const generate=student.page.waitForResponse(r=>r.url().endsWith('/freelance/ai/draft')&&r.request().method()==='POST');
    await ai.getByRole('button',{name:'Xem trước gợi ý',exact:true}).click();
    const generated=await generate,draft=await generated.json();receipt('FRE03-introduction',{status:generated.status(),draft});expect(generated.status()).toBe(200);expect(draft.fields.message).toBe('Tôi quan tâm đến dự án. '+facts);expect(draft.fields.message).not.toMatch(/bấm|áp dụng|đồng ý|chia sẻ|tự cung cấp/i);
    await ai.getByRole('button',{name:'Áp dụng Lời giới thiệu',exact:true}).click();
    await expect(student.page.getByLabel('Lời giới thiệu',{exact:true})).toHaveValue(draft.fields.message);expect(await selected()).toEqual(before);await expect(consent).not.toBeChecked();
    const mine=await student.context.request.get('/api/v1/freelance/me/applications');expect(mine.status()).toBe(200);expect((await mine.json()).content.some((a:{projectId:string})=>a.projectId===project.id)).toBe(false);
    await screenshot(student.page,'FRE03-applied-consent-unticked');
    await consent.check();const apply=student.page.waitForResponse(r=>r.url().endsWith('/projects/'+project.id+'/applications')&&r.request().method()==='POST');
    await student.page.getByRole('button',{name:'Gửi đơn ứng tuyển',exact:true}).click();
    const applied=await apply,application=await applied.json();receipt('FRE03-application-created',{status:applied.status(),application});expect(applied.status()).toBe(201);
    fs.writeFileSync(path.join(root,'FRE03_LINKED_APPLICATION.json'),JSON.stringify(application,null,2),{flag:'wx'});
    await manager.page.goto('/freelance?recordId='+project.id+'&resourceType=PROJECT');
    await manager.page.locator('.fl-detail').getByRole('button',{name:'Xem đơn ứng tuyển',exact:true}).click();
    await manager.page.getByRole('button',{name:new RegExp('^Ứng viên · '+application.id.slice(-8))}).click();
    for(const criterion of project.terms.selection.criteria)await manager.page.getByRole('spinbutton',{name:criterion.label+' ('+criterion.weight+'%)',exact:true}).fill('4');
    await manager.page.getByLabel('Nhận xét tuyển chọn',{exact:true}).fill('Đánh giá thủ công theo hồ sơ tự khai và tiêu chí công bố; cần tiếp tục đối chiếu sản phẩm theo từng mốc.');
    await manager.page.getByLabel('Hạn xác nhận nhận việc',{exact:true}).fill('2026-12-24T17:00');
    await manager.page.getByRole('button',{name:'Đạt và gửi lời mời',exact:true}).click();
    const offer=manager.page.waitForResponse(r=>r.url().endsWith('/applications/'+application.id+'/selection/evaluate')&&r.request().method()==='POST');
    await manager.page.getByRole('dialog').getByRole('button',{name:'Xác nhận',exact:true}).click();
    const offered=await offer,result=await offered.json();receipt('FRE04-human-evaluate-and-offer',{status:offered.status(),result});expect(offered.status()).toBe(200);expect(result.results[0].total100).toBe(80);await screenshot(manager.page,'FRE04-human-offer');
    await student.page.goto('/freelance?recordId='+application.id+'&resourceType=APPLICATION');
    await student.page.getByRole('button',{name:'Đồng ý tham gia',exact:true}).click();
    const accept=student.page.waitForResponse(r=>r.url().includes('/api/v1/freelance/offers/')&&r.url().endsWith('/decision')&&r.request().method()==='POST');
    await student.page.getByRole('dialog').getByRole('button',{name:'Đồng ý tham gia',exact:true}).click();
    const accepted=await accept,agreement=await accepted.json();receipt('FRE04-accepted',{status:accepted.status(),agreement});expect(accepted.status()).toBe(201);expect(agreement.terms).toEqual(project.terms);expect(agreement.state).toBe('ACTIVE');
    fs.writeFileSync(path.join(root,'FRE04_LINKED_AGREEMENT.json'),JSON.stringify(agreement,null,2),{flag:'wx'});
    await student.page.goto('/freelance?recordId='+agreement.id+'&resourceType=AGREEMENT');
    await expect(student.page.getByRole('button',{name:'Tải lại thỏa thuận',exact:true})).toBeVisible();await screenshot(student.page,'FRE04-student-agreement');
  }finally{receipt('FRE03-FRE04-final-dom',{student:await student.page.locator('body').innerText(),manager:await manager.page.locator('body').innerText()});await Promise.all([student.context.close(),manager.context.close()]);}
});
