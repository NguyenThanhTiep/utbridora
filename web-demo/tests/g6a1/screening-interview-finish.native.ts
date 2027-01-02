import {test,expect} from '@playwright/test';
import {actor,receipt,command,screenshot,root} from './native-support';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 after actual scheduled duration assessor explicitly records interview and publishes round2 result',async({browser})=>{
  test.setTimeout(180000);const meeting=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_INTERVIEW_MEETING.json'),'utf8'));
  expect(Date.now()).toBeGreaterThanOrEqual(Date.parse(meeting.endsAt));
  const assessor=await actor(browser,'hr@example.test'),student=await actor(browser,'student@example.test');
  try{
    const current=await assessor.context.request.get('/api/v1/meetings/'+meeting.id);expect(current.status()).toBe(200);const before=await current.json();
    if(before.state!=='ENDED'){
      const end=await command(assessor.context,'POST','/meetings/'+meeting.id+'/end',{expectedVersion:before.version,reasonCode:'INTERVIEW_FINISHED',decisionRef:'DEMO-G6A1-INTERVIEW-END'});
      const result=await end.json();receipt('E03-interview-end',{status:end.status(),result});expect(end.status()).toBe(202);
    }
    await expect.poll(async()=>{const result=await assessor.context.request.get('/api/v1/meetings/'+meeting.id);expect(result.status()).toBe(200);return(await result.json()).state;}).toBe('ENDED');
    await assessor.page.goto('/tuyen-chon');await assessor.page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();
    await assessor.page.getByRole('button').filter({hasText:/· 2 vòng bắt buộc/}).click();
    await assessor.page.getByRole('button',{name:/· Phỏng vấn · Vòng 2/}).click();
    await expect(assessor.page.getByRole('heading',{name:/Hồ sơ phỏng vấn · Vòng 2/})).toBeVisible();
    await assessor.page.getByRole('button',{name:'Tải lại lịch đã kết thúc',exact:true}).click();
    await assessor.page.getByLabel('Cuộc phỏng vấn đã kết thúc',{exact:true}).selectOption(meeting.id);
    await assessor.page.getByLabel('Tình hình thực tế',{exact:true}).selectOption('HELD');
    await assessor.page.getByLabel('Ghi nhận phỏng vấn',{exact:true}).fill('Ghi nhận giả lập: đã đối chiếu cách phân tích mẫu, giới hạn phép đo và an toàn phòng thí nghiệm. Transport media giả; không dùng cuộc gọi hoặc dữ liệu người thật.');
    const completion=assessor.page.waitForResponse(r=>r.url().endsWith('/cases/'+meeting.screeningCaseId+'/interview-completion')&&r.request().method()==='POST');
    await assessor.page.getByRole('button',{name:'Lưu ghi nhận phỏng vấn',exact:true}).click();
    const completed=await completion;expect(completed.status()).toBe(200);receipt('E03-interview-human-attestation',await completed.json());
    await assessor.page.getByLabel('Đánh giá',{exact:true}).selectOption('PASS');
    await assessor.page.getByLabel('Phản hồi cho ứng viên',{exact:true}).fill('Đạt vòng phỏng vấn theo ghi nhận giả lập: giải thích được phương pháp, giới hạn và nguyên tắc an toàn.');
    const privateNote='G6A1 PRIVATE INTERVIEW ASSESSOR NOTE';await assessor.page.getByLabel('Ghi chú riêng của người chấm',{exact:true}).fill(privateNote);
    const grade=assessor.page.waitForResponse(r=>r.url().endsWith('/cases/'+meeting.screeningCaseId+'/result-draft')&&r.request().method()==='PUT');
    await assessor.page.getByRole('button',{name:'Lưu kết quả nháp',exact:true}).click();const graded=await grade;expect(graded.status()).toBe(200);receipt('E03-interview-human-grade',await graded.json());
    await assessor.page.getByLabel('Căn cứ công bố',{exact:true}).fill('DEMO-G6A1-INTERVIEW-RESULT');
    await assessor.page.getByRole('button',{name:'Công bố kết quả tuyển chọn',exact:true}).click();
    const publish=assessor.page.waitForResponse(r=>r.url().endsWith('/cases/'+meeting.screeningCaseId+'/result:publish')&&r.request().method()==='POST');
    await assessor.page.getByRole('dialog').getByRole('button',{name:'Xác nhận công bố',exact:true}).click();
    const published=await publish;expect(published.status()).toBe(200);receipt('E03-interview-published',await published.json());await screenshot(assessor.page,'E03-round2-result');
    await student.page.goto('/tuyen-chon');await student.page.getByRole('button',{name:/· Phỏng vấn · Vòng 2/}).click();
    await expect(student.page.getByText('Kết quả đã công bố · Lần 1: Đạt',{exact:true})).toBeVisible();
    await expect(student.page.getByText(privateNote,{exact:true})).toHaveCount(0);
    const safe=await student.context.request.get('/api/v1/screening/cases/'+meeting.screeningCaseId+'/result');expect(safe.status()).toBe(200);expect(await safe.text()).not.toContain(privateNote);expect(await safe.text()).not.toContain('internalNote');
    const result=await safe.json();expect(result.effectiveForDecision).toBe(true);receipt('E03-both-rounds-effective',{result,classification:'BROWSER_FULL_STACK_WORKFLOW_WITH_FAKE_MEDIA_TRANSPORT',actualClockAtFinish:new Date().toISOString(),scheduledEnd:meeting.endsAt,meetingTimesChangedBySql:false,resultsSeeded:false});await screenshot(student.page,'E03-student-both-rounds');
  }finally{receipt('E03-interview-finish-final-dom',{assessor:await assessor.page.locator('body').innerText()});await Promise.all([assessor.context.close(),student.context.close()]);}
});
