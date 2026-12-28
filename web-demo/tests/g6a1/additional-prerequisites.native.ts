import {test,expect} from '@playwright/test';
import {actor,id,receipt,command,screenshot} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';

test('G6A1 explicit prerequisite school project-review delegation and second student own profile',async({browser})=>{
  test.setTimeout(180000);const admin=await actor(browser,'admin@example.test',true);
  try{
    const input={userId:id(2),schoolOrgId:id(11),termId:id(21),permissionCodes:['PROJECT_REVIEW'],profileReadFields:[],validFrom:'2026-12-22T00:00:00Z',validUntil:'2027-04-22T00:00:00Z',decisionRef:'DEMO-G6A1-PROJECT-REVIEW-PREREQUISITE'};
    const response=await command(admin.context,'POST','/admin/school-delegations',input);const data=await response.json();receipt('school-project-review-prerequisite',{classification:'AUTHORIZATION_PREREQUISITE_NOT_REVIEW_ACCEPTANCE',status:response.status(),data});expect(response.status()).toBe(201);
  }finally{await admin.context.close();}
  const student=await actor(browser,'intern@example.test');
  try{
    const input={expectedProfileVersion:0,termId:id(21),majorCode:'SE',skillsDeclared:true,skills:[{skillCode:'JAVA',level:2,yearsPractice:0,note:'Tự khai trong fixture SV02.'}],customSkills:[],availabilityDeclared:true,availablePeriods:[{startDate:'2027-01-11',endDate:'2027-04-04'}],orientationCodes:[],subjectCodes:[],projects:[],certificates:[],cvFileId:null,phone:null};
    const response=await command(student.context,'PUT','/students/me/profile',input);const data=await response.json();receipt('SV02-own-profile-prerequisite',{classification:'SYNTHETIC_PROFILE_PREREQUISITE',status:response.status(),data});expect(response.status()).toBe(200);
    await openWorkspacePage(student.page,'Thông tin và kỹ năng');
    await expect(student.page.getByText('Chưa tải được một số phạm vi.',{exact:false})).toHaveCount(0);
    const identity=await student.context.request.get('/api/v1/students/me/profile/academic-identity?termId='+id(21));expect(identity.status()).toBe(200);
    receipt('SV02-academic-identity',await identity.json());await screenshot(student.page,'SV02-own-profile');
  }finally{await student.context.close();}
});
