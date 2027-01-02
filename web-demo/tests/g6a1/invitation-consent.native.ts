import {test,expect} from '@playwright/test';
import {actor,id,receipt,command,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 continue existing nomination with versioned invitation and explicit native student consent',async({browser})=>{
  test.setTimeout(180000);const school=await actor(browser,'school@example.test'),student=await actor(browser,'student@example.test');
  try{
    const linked=JSON.parse(fs.readFileSync(path.join(root,'E02_LINKED_COOPERATION.json'),'utf8'));
    const list=await school.context.request.get('/api/v1/school/cooperations/'+linked.cooperationId+'/proposals');expect(list.status()).toBe(200);
    let item=(await list.json()).content.find((i:{studentUserId:string})=>i.studentUserId===id(6));expect(item).toBeTruthy();expect(item.state).toBe('RESERVED');
    const invited=await command(school.context,'POST','/school/proposals/'+item.proposalItemId+'/invite',{expectedVersion:item.version,expiresAt:null});
    const invitation=await invited.json();receipt('E03-invitation',{status:invited.status(),invitation});expect(invited.status()).toBe(202);
    fs.writeFileSync(path.join(root,'E03_LINKED_CANDIDATE.json'),JSON.stringify({...linked,studentUserId:id(6),proposalItemId:item.proposalItemId,invitationId:invitation.invitationId},null,2),{flag:'wx'});
    await openWorkspacePage(student.page,'Lời mời và nguyện vọng');
    await student.page.getByRole('tab',{name:/Lời mời/}).click();
    const decision=student.page.waitForResponse(r=>r.url().endsWith('/'+invitation.invitationId+'/decision')&&r.request().method()==='POST');
    await student.page.getByRole('button',{name:'Nhận lời mời',exact:true}).click();
    const accepted=await decision;expect(accepted.status()).toBe(200);receipt('E03-native-accepted',await accepted.json());
    const form=student.page.locator('.student-consent-form');
    await expect(form.getByRole('checkbox',{name:'Kỹ năng',exact:true})).not.toBeChecked();
    await form.getByRole('checkbox',{name:'Kỹ năng',exact:true}).check();
    await form.getByRole('checkbox',{name:'Ngành',exact:true}).check();
    const granted=student.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/students/me/consents'&&r.request().method()==='POST');
    await form.getByRole('button',{name:'Đồng ý chia sẻ các mục đã chọn',exact:true}).click();
    const grant=await granted,consent=await grant.json();receipt('E03-native-consent',{status:grant.status(),consent});expect(grant.status()).toBe(201);
    expect(consent.fieldWhitelist.sort()).toEqual(['majorCode','skills']);
    await screenshot(student.page,'E03-native-consent');
    const fresh=await school.context.request.get('/api/v1/school/cooperations/'+linked.cooperationId+'/proposals');expect(fresh.status()).toBe(200);
    item=(await fresh.json()).content.find((i:{proposalItemId:string})=>i.proposalItemId===item.proposalItemId);
    const shared=await command(school.context,'POST','/school/proposals/'+item.proposalItemId+'/shares',{proposalItemId:item.proposalItemId,consentId:consent.consentId,expectedConsentVersion:consent.consentVersion,expectedProposalVersion:item.version,fieldWhitelist:['majorCode','skills'],expiresAt:consent.expiresAt});
    const share=await shared.json();receipt('E03-profile-share',{status:shared.status(),share});expect(shared.status()).toBe(201);
  }finally{receipt('E03-consent-final-dom',{student:await student.page.locator('body').innerText()});await Promise.all([student.context.close(),school.context.close()]);}
});
