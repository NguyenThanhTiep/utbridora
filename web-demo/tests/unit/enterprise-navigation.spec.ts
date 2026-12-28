import {test,expect} from '@playwright/test';
import {screens} from '../../src/navigation/catalog';
import {childDestinations} from '../../src/navigation/placements';
import {buildNavigation,navigationContextKey,type NavigationContext,type NavigationFact} from '../../src/navigation/model';
import {enterpriseSidebarOrder,enterpriseAccountSections,enterpriseScopeMatches} from '../../src/navigation/enterpriseMenu';
import {readRoute,routeHref,view} from '../../src/routing/routes';
const ids=screens.map(s=>s.id);
test('working profile cannot cross route company, school or term hints',()=>{
 const scope={enterpriseOrgId:'enterprise-a',schoolOrgId:'school-a',termId:'term-a'};
 expect(enterpriseScopeMatches(scope,{})).toBe(true);expect(enterpriseScopeMatches(scope,{orgId:'enterprise-a',schoolId:'school-a',termId:'term-a'})).toBe(true);
 for(const mismatch of [{orgId:'enterprise-b'},{schoolId:'school-b'},{termId:'term-b'}])expect(enterpriseScopeMatches(scope,mismatch)).toBe(false);
});
function build(kind?:'HR'|'MENTOR',status='entry',allowed=ids as readonly string[],viewer='viewer'){
 const context:NavigationContext={audience:'enterprise',...(kind?{internshipKind:kind,assignmentId:'assignment'}:{})},contextKey=navigationContextKey(viewer,context);
 const facts=Object.fromEntries([...ids,...childDestinations.map(c=>c.id)].map(id=>[id,{contextKey,status:'entry',source:'fixture'} as NavigationFact]));
 facts.internship={contextKey,status:status as NavigationFact['status'],source:'validated-assignment'};
 return buildNavigation({viewerId:viewer,context,entryIds:allowed,facts,currentRoute:view('demands',{portalPage:'demands',orgId:'org',termId:'term'})});
}
for(const kind of [undefined,'HR','MENTOR'] as const)test('enterprise layout matches approved profile '+kind,()=>{
 const model=build(kind);expect(model.groups.map(g=>g.id)).toEqual(Object.keys(enterpriseSidebarOrder(kind)));
 for(const group of model.groups)expect(group.items.map(n=>n.id)).toEqual(enterpriseSidebarOrder(kind)[group.id]);
 expect(model.groups.flatMap(g=>g.items).some(n=>['taxonomy','network-cases','assignment-management'].includes(n.id))).toBe(false);
});
test('moved organization, utility and personal entries each retain one route',()=>{
 for(const kind of [undefined,'HR','MENTOR'] as const){const model=build(kind),all=[...model.supplementary,...model.personal];
  for(const section of enterpriseAccountSections)for(const id of section.ids)expect(all.filter(n=>n.id===id&&n.route)).toHaveLength(1);
 }
});
test('confirmed no assignment moves explanation while loading and errors stay distinct',()=>{
 for(const status of ['no-scope','loading','error','choose-scope'] as const){const model=build(undefined,status,['internship']);
  const visible=status==='no-scope'?model.supplementary:model.groups.flatMap(g=>g.items);expect(visible.map(n=>n.id)).toEqual(['internship']);expect(visible[0].status).toBe(status);
  if(status==='no-scope')expect(model.groups).toEqual([]);
 }
});
test('presentation never creates candidates or reuses another viewer fact',()=>{
 const model=build('MENTOR','entry',['internship','evaluations']);expect(model.supplementary).toEqual([]);expect(model.groups.flatMap(g=>g.items).map(n=>n.id)).toEqual(['internship:overview','evaluations']);
 const context:NavigationContext={audience:'enterprise'},contextKey=navigationContextKey('other',context);
 const stale=buildNavigation({viewerId:'viewer',context,entryIds:['taxonomy','internship'],facts:{internship:{contextKey,status:'no-scope',source:'stale'}}});
 expect(stale.groups.flatMap(g=>g.items).find(n=>n.id==='internship')?.status).toBe('loading');
 expect(stale.supplementary.find(n=>n.id==='taxonomy')?.status).toBe('loading');
});
test('Mentor has no HR tabs while existing evaluation and operations routes remain usable',()=>{
 const model=build('MENTOR');expect(model.contextual.some(n=>n.id.startsWith('internship:'))).toBe(false);
 const menu=model.groups.flatMap(g=>g.items);expect(menu.map(n=>n.title)).toEqual(['Nhóm được giao','Freelance','Theo dõi thực tập','Đánh giá thực tập']);
 for(const n of menu){expect(n.route).not.toBeNull();expect(readRoute(routeHref(n.route!))).toEqual(n.route);}
 expect(model.supplementary.some(n=>n.id==='screening')).toBe(true);
});
test('HR result visibility alias and protected candidate statistics retain original URLs and scope',()=>{
 const hr=build('HR');expect(hr.groups.flatMap(g=>g.items).find(n=>n.id==='evaluations')?.title).toBe('Quyền hiển thị kết quả');
 const rep=build(),stat=rep.groups.flatMap(g=>g.items).find(n=>n.id==='enterprise:statistics');expect(stat).toBeUndefined();
 expect(readRoute('/enterprise/statistics')).toMatchObject({kind:'workspace',screen:'demands'});expect(rep.groups.some(g=>g.id==='reports')).toBe(false);
});
