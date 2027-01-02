import {test,expect} from '@playwright/test';
import {actor,id,receipt,command,screenshot,root} from './native-support';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 invite actual second round schedule and open minimum ten-minute interview; accessible round matches source',async({browser})=>{
  test.setTimeout(180000);const manager=await actor(browser,'coordinator@example.test'),student=await actor(browser,'student@example.test'),assessor=await actor(browser,'hr@example.test');
  const linked=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_SCREENING_PLAN.json'),'utf8'));
  try{
    const meta=await manager.context.request.get('/api/v1/screening/__g6a1/meta',{headers:{'X-G6A1-Control':'G6A1-SYNTHETIC-CONTROL'}});expect(meta.status()).toBe(200);const metadata=await meta.json();expect(metadata.flyway).toBe('75');expect(metadata.connections).toBe(1);expect(metadata.providerCalls).toBe(0);expect(metadata.meetingProviderBeans).toEqual(['liveKitMeetingProvider']);receipt('E03-B6-runtime',metadata);
    await manager.page.goto('/tuyen-chon');await manager.page.getByRole('button',{name:'Kế hoạch tuyển chọn',exact:true}).click();
    await manager.page.getByRole('button').filter({hasText:/· 2 vòng bắt buộc/}).click();
    await manager.page.getByLabel('Hồ sơ đủ quyền chia sẻ',{exact:true}).selectOption(linked.linked.proposalItemId);
    const invite=manager.page.waitForResponse(r=>r.url().endsWith('/plans/'+linked.plan.id+'/cases')&&r.request().method()==='POST');
    await manager.page.getByRole('button',{name:'Gửi lời mời tuyển chọn',exact:true}).click();
    const invited=await invite,screenCase=await invited.json();receipt('E03-round2-invited',{status:invited.status(),screenCase});expect(invited.status()).toBe(201);expect(screenCase.method).toBe('INTERVIEW');expect(screenCase.planRoundNo).toBe(2);
    fs.writeFileSync(path.join(root,'E03_LINKED_SCREENING_CASE2.json'),JSON.stringify(screenCase,null,2),{flag:'wx'});
    await student.page.goto('/tuyen-chon');const card=student.page.getByRole('button',{name:/· Phỏng vấn · Vòng/});await card.click();
    const confirm=student.page.waitForResponse(r=>r.url().endsWith('/cases/'+screenCase.id+'/respond')&&r.request().method()==='POST');
    await student.page.getByRole('button',{name:'Xác nhận tham gia tuyển chọn',exact:true}).click();expect((await confirm).status()).toBe(200);
    const start=new Date(Math.ceil((Date.now()+60000)/1000)*1000),end=new Date(start.getTime()+600000);
    const created=await command(manager.context,'POST','/meetings',{owner:{ownerType:'SCREENING_CASE',ownerId:screenCase.id},title:'G6A1 vòng 2 — trao đổi phương pháp phân tích mẫu',startsAt:start.toISOString(),endsAt:end.toISOString(),participants:[{userId:id(4),role:'HOST'},{userId:id(6),role:'ATTENDEE'}]});
    const meeting=await created.json();receipt('E03-interview-meeting-created',{status:created.status(),meeting});expect(created.status()).toBe(201);
    const rsvp=await command(student.context,'POST','/meetings/'+meeting.id+'/rsvp',{expectedVersion:meeting.version,response:'ACCEPT',suggestedStartsAt:null,note:'Tham gia lịch phỏng vấn giả lập trong môi trường cách ly.'});expect(rsvp.status()).toBe(200);
    const current=await assessor.context.request.get('/api/v1/meetings/'+meeting.id);expect(current.status()).toBe(200);const latest=await current.json();
    const opened=await command(assessor.context,'POST','/meetings/'+meeting.id+'/open',{expectedVersion:latest.version});const active=await opened.json();receipt('E03-interview-opened',{status:opened.status(),active});expect(opened.status()).toBe(200);
    fs.writeFileSync(path.join(root,'E03_LINKED_INTERVIEW_MEETING.json'),JSON.stringify({id:meeting.id,screeningCaseId:screenCase.id,startsAt:start.toISOString(),endsAt:end.toISOString(),createdAt:new Date().toISOString(),transport:'test-only in-memory MeetingProvider; no real media',requiredDurationMinutes:10},null,2),{flag:'wx'});
    await student.page.reload();await student.page.getByRole('button',{name:/· Phỏng vấn · Vòng/}).click();
    await screenshot(student.page,'E03-round2-active');
    const label=await student.page.getByRole('button',{name:/· Phỏng vấn · Vòng/}).getAttribute('aria-label');
    receipt('E03-round2-accessible-label',{expectedPlanRound:2,label});expect(label).toContain('· Vòng 2 ·');
  }finally{receipt('E03-interview-final-dom',{student:await student.page.locator('body').innerText()});await Promise.all([manager.context.close(),student.context.close(),assessor.context.close()]);}
});
