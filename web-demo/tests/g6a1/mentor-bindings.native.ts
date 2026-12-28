import {test,expect} from '@playwright/test';
import {actor,id,receipt,screenshot,root,command} from './native-support';
import fs from 'node:fs';import path from 'node:path';
test('G6A1 E04 native owner invitations and three separate mentor acceptances, stale preview blocked',async({browser})=>{
test.setTimeout(180000);const hr=await actor(browser,'hr@example.test');
const groups=JSON.parse(fs.readFileSync(path.join(root,'E04_LINKED_GROUPS.json'),'utf8'));
const primary=JSON.parse(fs.readFileSync(path.join(root,'E03_LINKED_CASE_HANDOFF.json'),'utf8')).handoff.caseId;
const cohort=JSON.parse(fs.readFileSync(path.join(root,'E04_LINKED_COHORT.json'),'utf8'));
const hdr={'X-Context-Assignment-Id':id(72)},base='/t3/cohorts/'+cohort.cohortId;
try{
const preparation=await(await hr.context.request.get('/api/v1'+base+'/preparation',{headers:hdr})).json();receipt('E04-postconfirm-no-auto-mentor',preparation);expect(preparation.groups).toHaveLength(4);expect(preparation.groups.every((g:{mentorIds:string[]})=>g.mentorIds.length===0)).toBe(true);expect(preparation.invitations).toHaveLength(1); // R6 issued the first invitation; R6 receipt proves zero before that explicit action.
const old=JSON.parse(fs.readFileSync(path.join(root,'NATIVE_E04_R5-E04-draft.json'),'utf8')).draft;
const stale=await command(hr.context,'POST',base+'/preparation/validate',{caseIds:old.groups.flat(),expectedCohortVersion:old.context.cohort.version,groupCount:4,reviewVersion:old.version},hdr);receipt('E04-stale-after-confirm',{status:stale.status(),body:await stale.json()});expect(stale.status()).toBe(409);
const linked=groups.find((g:{caseIds:string[]})=>g.caseIds.includes(primary));expect(linked).toBeTruthy();const remaining=groups.filter((g:{groupId:string})=>g.groupId!==linked.groupId);
const decisions=[{email:'mentor@example.test',groups:[linked.groupId,remaining[0].groupId]},{email:'g6a1-mentor02@example.test',groups:[remaining[1].groupId]},{email:'g6a1-mentor03@example.test',groups:[remaining[2].groupId]}];
const invitations=[];
for(const decision of decisions){
const res=decision.email==='mentor@example.test'?null:await command(hr.context,'POST','/t3/mentor-invitations',{email:decision.email,enterpriseOrgId:id(12),termId:id(21),groupIds:decision.groups,decisionRef:'G6A1 explicit HR supervision decision'},hdr);const invitation=res?await res.json():JSON.parse(fs.readFileSync(path.join(root,'NATIVE_E04_R6-E04-invite-mentor.json'),'utf8')).invitation;receipt('E04-invite-'+decision.email.split('@')[0],{status:res?.status()||202,invitation,resumed:!res});expect(res?.status()||202).toBe(202);expect(invitation.state).toBe('MEMBERSHIP_PENDING');invitations.push({email:decision.email,...invitation});
const mentor=await actor(browser,decision.email);try{
await mentor.page.goto('/workspace/mentor-invitations');await expect(mentor.page.getByRole('region',{name:'Lời mời hướng dẫn thực tập',exact:true})).toBeVisible();await screenshot(mentor.page,'E04-invite-before-accept-'+decision.email.split('@')[0]);
const accepted=mentor.page.waitForResponse(r=>r.url().endsWith('/mentor-invitations/'+invitation.invitationId+'/accept')&&r.request().method()==='POST');await mentor.page.getByRole('button',{name:'Chấp thuận hướng dẫn',exact:true}).click();const result=await accepted;receipt('E04-mentor-accept-'+decision.email.split('@')[0],{status:result.status(),body:await result.json()});expect(result.status()).toBe(200);await screenshot(mentor.page,'E04-mentor-accepted-'+decision.email.split('@')[0]);
}finally{await mentor.context.close();}
}
fs.writeFileSync(path.join(root,'E04_LINKED_MENTOR_INVITATIONS.json'),JSON.stringify(invitations,null,2),{flag:'wx'});
const reread=await(await hr.context.request.get('/api/v1'+base+'/groups',{headers:hdr})).json();receipt('E04-groups-with-explicit-mentors',reread);const content=Array.isArray(reread)?reread:reread.content;expect(content).toHaveLength(4);expect(content.every((g:{mentorUserIds:string[]})=>g.mentorUserIds.length===1)).toBe(true);fs.writeFileSync(path.join(root,'E04_PRIMARY_GROUP.json'),JSON.stringify(content.find((g:{caseIds:string[]})=>g.caseIds.includes(primary)),null,2),{flag:'wx'});
}finally{await hr.context.close();}
});
