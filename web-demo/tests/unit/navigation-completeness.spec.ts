import {test,expect} from '@playwright/test';
import {screens} from '../../src/navigation/catalog';
import {childDestinations,type Audience} from '../../src/navigation/placements';
import {buildNavigation,navigationContextKey,type NavigationContext,type NavigationFact} from '../../src/navigation/model';

const ids=screens.map(s=>s.id);
const complete=(audience:Audience)=>{
  const context:NavigationContext={audience,...(audience==='enterprise'?{internshipKind:'HR' as const,assignmentId:'validated'}:{})};
  const contextKey=navigationContextKey('viewer',context);
  const facts=Object.fromEntries([...ids,...childDestinations.map(c=>c.id)].map(id=>[id,{contextKey,status:'entry',source:'validated-fixture'} as NavigationFact]));
  return buildNavigation({viewerId:'viewer',context,entryIds:ids,facts});
};
test('authorized specialist functions retain direct menu entries for every business role',()=>{
  const expected:Partial<Record<Audience,string[]>>={
    enterprise:['internship:overview','screening','evaluations'],
    school:['school-internship-cases','partner-discovery','partner-full'],
    student:['evaluations','student-reports','screening','freelance'],
    admin:['audit'],
  };
  for(const [audience,entries] of Object.entries(expected)){
    const model=complete(audience as Audience),visible=model.groups.flatMap(g=>g.items.map(n=>n.id));
    for(const id of entries)expect(visible,id+' for '+audience).toContain(id);
    expect(model.groups.flatMap(g=>g.items).every(n=>n.route!==null)).toBe(true);
  }
});

test('Admin supplementary functions and Matching keep routes without business sidebar duplication',()=>{
  const model=complete('admin'),visible=model.groups.flatMap(g=>g.items.map(n=>n.id));
  expect(visible).not.toEqual(expect.arrayContaining(['screening','freelance']));
  for(const id of ['screening','freelance','matching-statistics','taxonomy','partner-discovery','delivery-operations'])expect(visible).not.toContain(id);
  expect(model.supplementary.map(n=>n.id)).toEqual(expect.arrayContaining(['taxonomy','partner-discovery','delivery-operations']));
  expect(model.contextual.find(n=>n.id==='matching-statistics')?.route?.screen).toBe('matching-statistics');
  expect(model.groups.find(g=>g.id==='audit')?.title).toBe('Nhật ký hệ thống');
});
test('personal workflow entry points remain available to each role without organization mandate',()=>{
  for(const audience of ['student','school','enterprise','admin','personal'] as Audience[]){
    const model=complete(audience),personal=model.personal.map(n=>n.id);
    for(const id of ['account','onboarding','organization-nominations','organization-invitations','mentor-invitations'])expect(personal,id+' for '+audience).toContain(id);
    if(['student','admin','personal'].includes(audience))expect(personal).toContain('network-cases');
  }
});
test('missing or unselected assignment keeps the real workspace entry without exposing HR sections',()=>{
  const context:NavigationContext={audience:'enterprise'},contextKey=navigationContextKey('viewer',context);
  for(const status of ['no-scope','choose-scope','loading','error'] as const){
    const model=buildNavigation({viewerId:'viewer',context,entryIds:['internship'],facts:{internship:{contextKey,status,source:'current-assignment-api'},'internship:overview':{contextKey,status,source:'current-assignment-api'},...Object.fromEntries(['cohorts','groups','mentors','cases'].map(id=>['internship:'+id,{contextKey,status:'unavailable' as const,source:'current-assignment-api'}]))}});
    const entries=(status==='no-scope'?model.supplementary:model.groups.flatMap(g=>g.items)).filter(n=>n.status!=='unavailable');
    expect(entries.map(n=>n.id)).toEqual(['internship']);expect(entries[0].title).toBe('Không gian thực tập');expect(entries[0].status).toBe(status);
  }
});
