import {test,expect} from '@playwright/test';
import {actor,command,id,receipt} from './native-support';

test('G6A1 setup proper school delegation through existing administrative owner API',async({browser})=>{
  const admin=await actor(browser,'admin@example.test',true);
  try{
    const input={userId:id(2),schoolOrgId:id(11),termId:id(21),permissionCodes:['school:delegation:manage','matching:run:execute','matching:school:detail_read','matching:school:nominate','cooperation:school:review','t5:proposal:manage','student:eligibility:school:approve','student_profile:share:school:manage'],profileReadFields:[],validFrom:'2026-12-22T00:00:00Z',validUntil:'2027-04-22T00:00:00Z',decisionRef:'DEMO-G6A1-PREREQUISITE'};
    const response=await command(admin.context,'POST','/admin/school-delegations',input);
    const result=await response.json();receipt('school-delegation-prerequisite',{classification:'SYNTHETIC_AUTHORIZATION_PREREQUISITE',status:response.status(),input,result,businessOutcomeAcceptance:false});
    expect(response.status()).toBe(201);expect(result.permissionCodes).toEqual(expect.arrayContaining(input.permissionCodes));
  }finally{await admin.context.close();}
});
