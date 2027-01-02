import {test,expect,type Page} from '@playwright/test';
import {actor,id,receipt,screenshot,root} from './native-support';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 retained plan reopens compares canonical fields grants HR and previews private questions scoring without writes',async({browser})=>{
  test.setTimeout(180000);const manager=await actor(browser,'coordinator@example.test');
  const linked=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_SCREENING_PLAN.json'),'utf8'));
  const plan=linked.plan;
  async function open(page:Page){await page.goto('/tuyen-chon');await page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();await page.getByRole('button').filter({hasText:/· 2 vòng bắt buộc · Bản nháp/}).click();}
  try{
    await open(manager.page);
    const read=await manager.context.request.get('/api/v1/screening/plans/'+plan.id);expect(read.status()).toBe(200);const canonical=await read.json();
    expect(canonical.rounds).toEqual(plan.rounds);expect(canonical.rubric).toEqual(plan.rubric);expect(canonical.rounds[0].title).toBe('Vòng 1');
    expect(canonical.rounds[0]).not.toHaveProperty('objective');expect(canonical.rounds[1]).not.toHaveProperty('objective');
    await manager.page.getByLabel('Thành viên nhận phân công',{exact:true}).selectOption(id(4));
    await expect(manager.page.getByRole('checkbox',{name:/^Quản lý kế hoạch/})).not.toBeChecked();
    await expect(manager.page.getByRole('checkbox',{name:/^Tham gia phỏng vấn/})).toBeChecked();
    await expect(manager.page.getByRole('checkbox',{name:/^Chấm và công bố kết quả/})).toBeChecked();
    await manager.page.getByLabel('Căn cứ phân công/thu hồi',{exact:true}).fill('DEMO-G6A1-ASSESS-INTERVIEW-ONLY');
    const assigned=manager.page.waitForResponse(r=>r.url().endsWith('/plans/'+plan.id+'/assignments')&&r.request().method()==='POST');
    await manager.page.getByRole('button',{name:'Cấp phân công',exact:true}).click();
    const assignmentResponse=await assigned,assignment=await assignmentResponse.json();receipt('E03-HR-delegation',{status:assignmentResponse.status(),assignment});expect(assignmentResponse.status()).toBe(201);
    const staff=await actor(browser,'hr@example.test');
    try{
      await open(staff.page);
      await expect(staff.page.getByRole('button',{name:'Phát hành kế hoạch',exact:true})).toHaveCount(0);
      const writes:string[]=[];
      staff.page.on('request',r=>{const u=new URL(r.url());if(r.method()!=='GET'&&u.pathname.startsWith('/api/v1/screening/')&&!u.pathname.startsWith('/api/v1/screening/ai/'))writes.push(u.pathname);});
      for(const kind of ['QUESTIONS','SCORING']){
        if(kind==='QUESTIONS')await staff.page.getByRole('button',{name:'Tạo câu hỏi phỏng vấn bằng AI',exact:true}).click();
        else await staff.page.getByLabel('Loại nội dung AI',{exact:true}).selectOption(kind);
        await staff.page.getByLabel('Yêu cầu nội dung AI',{exact:true}).fill(kind==='QUESTIONS'?'Đặt câu hỏi về giới hạn phép đo và an toàn hóa chất, không dùng dữ liệu ứng viên.':'Chia tiêu chí thành thang điểm 100, chỉ làm hướng dẫn tham khảo, không chấm ứng viên.');
        const preview=staff.page.waitForResponse(r=>r.url().endsWith('/screening/ai/content-draft')&&r.request().method()==='POST');
        await staff.page.getByRole('button',{name:'Xem trước nội dung',exact:true}).click();
        const draftResponse=await preview,draft=await draftResponse.json();receipt('E03-private-'+kind,{status:draftResponse.status(),draft});expect(draftResponse.status()).toBe(200);
        await staff.page.getByRole('button',{name:'Áp dụng tất cả phần hợp lệ',exact:true}).click();
        const field=kind==='QUESTIONS'?'Câu hỏi riêng':'Thang điểm gợi ý riêng';
        await expect(staff.page.getByLabel(field,{exact:true})).not.toHaveValue('');await screenshot(staff.page,'E03-private-'+kind);
      }
      expect(writes).toEqual([]);receipt('E03-private-write-check',{writes,scope:'native questions/scoring preview and apply only',candidateGraded:false});
    }finally{await staff.context.close();}
    await manager.page.reload();await manager.page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();await manager.page.getByRole('button').filter({hasText:/· 2 vòng bắt buộc · Bản nháp/}).click();
    await manager.page.getByLabel('Căn cứ phát hành/đóng',{exact:true}).fill('DEMO-G6A1-PLAN-PUBLISH');
    const publish=manager.page.waitForResponse(r=>r.url().endsWith('/plans/'+plan.id+'/publish')&&r.request().method()==='POST');
    await manager.page.getByRole('button',{name:'Phát hành kế hoạch',exact:true}).click();
    const publishedResponse=await publish,published=await publishedResponse.json();receipt('E03-plan-published',{status:publishedResponse.status(),published});expect(publishedResponse.status()).toBe(200);
    await manager.page.getByLabel('Hồ sơ đủ quyền chia sẻ',{exact:true}).selectOption(linked.linked.proposalItemId);
    const invite=manager.page.waitForResponse(r=>r.url().endsWith('/plans/'+plan.id+'/cases')&&r.request().method()==='POST');
    await manager.page.getByRole('button',{name:'Gửi lời mời tuyển chọn',exact:true}).click();
    const invitedResponse=await invite,screenCase=await invitedResponse.json();receipt('E03-screening-invite',{status:invitedResponse.status(),screenCase});expect(invitedResponse.status()).toBe(201);
    fs.writeFileSync(path.join(root,'E03_LINKED_SCREENING_CASE1.json'),JSON.stringify(screenCase,null,2),{flag:'wx'});
    await screenshot(manager.page,'E03-published-invited');
  }finally{receipt('E03-publish-final-dom',{manager:await manager.page.locator('body').innerText()});await manager.context.close();}
});
