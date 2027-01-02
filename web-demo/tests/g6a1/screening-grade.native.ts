import {test,expect} from '@playwright/test';
import {actor,receipt,screenshot,root} from './native-support';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 continue native submitted written round through actual assigned-plan assessor UI',async({browser})=>{
  test.setTimeout(180000);const student=await actor(browser,'student@example.test');
  const screenCase=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_SCREENING_CASE1.json'),'utf8'));
  try{
    // Continue the actual version1 submitted through UI by R6; do not start/resubmit the assessment.
    await student.page.goto('/tuyen-chon');
    const assessor=await actor(browser,'hr@example.test');
    try{
      await assessor.page.goto('/tuyen-chon');
      await assessor.page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();
      await assessor.page.getByRole('button').filter({hasText:/· 2 vòng bắt buộc/}).click();
      await assessor.page.getByRole('button',{name:/Bài tự luận\/thực hành · Vòng 1/}).click();
      await expect(assessor.page.getByRole('heading',{name:/Hồ sơ tự luận\/thực hành · Vòng 1/})).toBeVisible();
      await expect(assessor.page.getByLabel('Nội dung bài làm',{exact:true})).toHaveCount(0);
      await assessor.page.getByLabel('Đánh giá',{exact:true}).selectOption('PASS');
      await assessor.page.getByLabel('Phản hồi cho ứng viên',{exact:true}).fill('Đạt vòng bài viết: đã nêu phương pháp, kiểm soát chất lượng và giới hạn phép đo theo bằng chứng đã nộp.');
      const privateNote='G6A1 PRIVATE ASSESSOR NOTE, never visible to student';
      await assessor.page.getByLabel('Ghi chú riêng của người chấm',{exact:true}).fill(privateNote);
      const grade=assessor.page.waitForResponse(r=>r.url().endsWith('/cases/'+screenCase.id+'/result-draft')&&r.request().method()==='PUT');
      await assessor.page.getByRole('button',{name:'Lưu kết quả nháp',exact:true}).click();
      const graded=await grade;expect(graded.status()).toBe(200);receipt('E03-written-human-grade',await graded.json());
      await assessor.page.getByLabel('Căn cứ công bố',{exact:true}).fill('DEMO-G6A1-WRITTEN-REVIEW');
      await assessor.page.getByRole('button',{name:'Công bố kết quả tuyển chọn',exact:true}).click();
      const publish=assessor.page.waitForResponse(r=>r.url().endsWith('/cases/'+screenCase.id+'/result:publish')&&r.request().method()==='POST');
      await assessor.page.getByRole('dialog').getByRole('button',{name:'Xác nhận công bố',exact:true}).click();
      const publishedResponse=await publish,published=await publishedResponse.json();receipt('E03-written-published',{status:publishedResponse.status(),published});expect(publishedResponse.status()).toBe(200);
      await screenshot(assessor.page,'E03-written-published');
      await student.page.reload();
      await expect(student.page.getByText('Kết quả đã công bố · Lần 1: Đạt',{exact:true})).toBeVisible();
      await expect(student.page.getByText(privateNote,{exact:true})).toHaveCount(0);
      await expect(student.page.getByText(/Đã đạt vòng này. Chưa đủ điều kiện tiếp nhận/)).toBeVisible();
      const safe=await student.context.request.get('/api/v1/screening/cases/'+screenCase.id+'/result');expect(safe.status()).toBe(200);expect(await safe.text()).not.toContain(privateNote);expect(await safe.text()).not.toContain('internalNote');
      receipt('E03-written-result-student',{classification:'BROWSER_FULL_STACK',result:await safe.json(),humanGraded:true});await screenshot(student.page,'E03-written-student-result');
    }finally{await assessor.context.close();}
  }finally{receipt('E03-written-final-dom',{student:await student.page.locator('body').innerText()});await student.context.close();}
});
