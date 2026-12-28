import {test,expect,type BrowserContext} from '@playwright/test';
import {actor,id,receipt,command,screenshot,root} from './native-support';
import {openWorkspacePage} from '../helpers/workspace';
import fs from 'node:fs';
import path from 'node:path';

test('G6A1 E03 linked student profile eligibility matching nomination and real invitation',async({browser})=>{
  test.setTimeout(180000);
  const student=await actor(browser,'student@example.test'),school=await actor(browser,'school@example.test');
  const log:unknown[]=[];
  async function call(context:BrowserContext,name:string,method:string,url:string,body:unknown,status:number,headers:Record<string,string>={}){
    const response=await command(context,method,url,body,headers),data=await response.json();
    receipt(name,{status:response.status(),data,classification:'AUTHENTICATED_HTTP_FULL_STACK'});log.push({name,status:response.status()});expect(response.status(),JSON.stringify(data)).toBe(status);return data;
  }
  try{
    const linked=JSON.parse(fs.readFileSync(path.join(root,'E02_LINKED_COOPERATION.json'),'utf8'));
    const response=await school.context.request.get('/api/v1/school/cooperations/'+linked.cooperationId,{headers:{'X-Organization-Id':id(11)}});
    expect(response.status()).toBe(200);const detail=await response.json();expect(detail.cooperation.state).toBe('APPROVED');
    const own=await student.context.request.get('/api/v1/students/me/profile?termId='+id(21));expect(own.status()).toBe(200);let before=await own.json();
    let data={...before.profile,expectedProfileVersion:before.profileVersion,skills:before.profile.skills.map(({source,...s}:{source:string})=>s)};
    // Separate same-major edit deliberately removes the old SE-only preferences before changing major.
    before=await call(student.context,'E03-profile-prerequisite-clear-SE-codes','PUT','/students/me/profile',{...data,orientationCodes:[],subjectCodes:[]},200);
    data={...before.profile,expectedProfileVersion:before.profileVersion,skills:before.profile.skills.map(({source,...s}:{source:string})=>s)};
    const codes=new Set(data.skills.map((s:{skillCode:string})=>s.skillCode));
    const profile=await call(student.context,'E03-profile-BIO','PUT','/students/me/profile',{...data,majorCode:'BIO',skillsDeclared:true,skills:[...data.skills,...['CHEM_2','SEC_4'].filter(c=>!codes.has(c)).map(skillCode=>({skillCode,level:2,yearsPractice:0,note:'Tự khai trong fixture G6A.1; không phải xác minh của trường.'}))],availabilityDeclared:true,availablePeriods:[{startDate:'2027-01-11',endDate:'2027-04-04'}]},200);
    expect(profile.completeness.complete).toBe(true);
    await openWorkspacePage(student.page,'Thông tin và kỹ năng');await screenshot(student.page,'E03-SV01-own-profile');
    const academic=await school.context.request.get('/api/v1/school/student-eligibilities/'+id(6)+'?termId='+id(21),{headers:{'X-Organization-Id':id(11)}});expect(academic.status()).toBe(200);const academicData=await academic.json();
    await call(school.context,'E03-eligibility','POST','/school/student-eligibilities/decisions',{studentUserId:id(6),termId:id(21),expectedVersion:academicData.eligibility.version,schoolApproved:true,reasonCode:'SYNTHETIC_ELIGIBLE',decisionRef:'DEMO-G6A1-ELIGIBILITY'},200);
    const evaluated=await call(school.context,'E03-matching','POST','/matching/evaluate',{demandId:detail.demand.demandId,expectedDemandVersion:detail.demand.version,expectedCriteriaVersion:detail.demand.criteriaVersion},200);
    expect(evaluated.summary.matched).toBeGreaterThan(0);
    const nomination=await call(school.context,'E03-nominate','POST','/matching/runs/'+evaluated.summary.run.matchRunId+'/nominate',{studentUserIds:[id(6)],expectedDemandVersion:detail.demand.version,expectedCriteriaVersion:detail.demand.criteriaVersion,expectedCooperationVersion:detail.cooperation.version,expectedBatchVersion:null},201);
    const item=nomination.items.find((i:{studentUserId:string})=>i.studentUserId===id(6));expect(item).toBeTruthy();
    const currentItems=await(await school.context.request.get('/api/v1/school/cooperations/'+linked.cooperationId+'/proposals')).json();
    const currentItem=currentItems.content.find((i:{proposalItemId:string})=>i.proposalItemId===item.proposalItemId);
    const invitation=await call(school.context,'E03-invite','POST','/school/proposals/'+item.proposalItemId+'/invite',{expectedVersion:currentItem.version,expiresAt:null},202);
    fs.writeFileSync(path.join(root,'E03_LINKED_CANDIDATE.json'),JSON.stringify({cooperationId:linked.cooperationId,demandId:linked.demandId,studentUserId:id(6),proposalItemId:item.proposalItemId,invitationId:invitation.invitationId,matchRunId:evaluated.summary.run.matchRunId},null,2),{flag:'wx'});
    receipt('E03-candidate-chain',{log,setupProfile:true,outcomesSeeded:false,classification:'AUTHENTICATED_HTTP_FULL_STACK_WITH_NATIVE_PORTAL'});
  }finally{receipt('E03-chain-log',log);await Promise.all([student.context.close(),school.context.close()]);}
});
