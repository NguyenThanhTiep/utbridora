import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import type {Grant,Me} from '../../src/api';
import {screens} from '../../src/navigation/catalog';
import {entryScreens,defaultDestination,defaultPortalSide,isInternshipShell} from '../../src/navigation/entryPoints';
import {placements,childDestinations,type Audience} from '../../src/navigation/placements';
import {buildNavigation,navigationContextKey,routeContext,type NavigationContext,type NavigationFact,type EntryStatus} from '../../src/navigation/model';
import {screenDestination,portalDestination,changePortalScope} from '../../src/navigation/transitions';
import {view,routeHref,type ViewRoute} from '../../src/routing/routes';

const a='22222222-2222-4222-8222-222222222222',b='33333333-3333-4333-8333-333333333333';
const context:NavigationContext={audience:'school',orgId:a,termId:'term-a'};
const key=navigationContextKey('viewer',context);
const fact=(status:EntryStatus='entry'):NavigationFact=>({status,contextKey:key,source:'synthetic-scoped-api-fixture'});
const entries=screens.map(s=>s.id);
const nodes=(model:ReturnType<typeof buildNavigation>)=>[...model.groups.flatMap(g=>g.items),...model.personal,...model.supplementary,...model.notifications,...model.contextual];

type Baseline={scenarios:{name:string;grants:Grant[];destination:{screen:string;orgId?:string}|null;expected:{menuIds:string[];portalSide:string|null;internshipShell:boolean;defaultDestination:ViewRoute}}[]};
const baseline:Baseline=JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/navigation-baseline.json',import.meta.url)),'utf8'));
for(const fixture of baseline.scenarios)test('legacy entry/default parity: '+fixture.name,()=>{
  const me:Me={userId:'viewer',displayName:'Synthetic',email:'synthetic@example.test',memberships:fixture.grants.map(({role,organizationId})=>({role,organizationId}))};
  const route=fixture.destination?view(fixture.destination.screen,{orgId:fixture.destination.orgId}):view('account');
  const adminReview=fixture.grants.some(g=>g.role==='ADMIN'&&g.organizationId===null&&g.permissions.includes('organization:admin:review'));
  // The self-service permission hub is the only new universal entry. It does not change any business entry or landing.
  const delivery=fixture.grants.some(g=>g.role==='ADMIN'&&g.organizationId===null&&g.permissions.includes('DELIVERY_OPERATE'));
  const additions=['permission-management','conversation','screening','freelance',...(delivery?['delivery-operations']:[]),...(adminReview?['community-reviews-admin','public-articles-admin']:[])];
  expect(entryScreens(me,fixture.grants,route).map(s=>s.id)).toEqual([...additions,...fixture.expected.menuIds]);
  expect(defaultDestination(me,fixture.grants)).toEqual(fixture.expected.defaultDestination);
  expect(defaultPortalSide(fixture.grants)).toBe(fixture.expected.portalSide);
  expect(isInternshipShell(fixture.grants)).toBe(fixture.expected.internshipShell);
});

test('mapping covers every screen and child including student self cases',()=>{
  expect(screens).toHaveLength(49);expect(childDestinations).toHaveLength(29);
  const dataflow=childDestinations.filter(child=>child.id==='student-internship:dataflow');
  expect(dataflow).toEqual([{id:'student-internship:dataflow',screen:'student-internship',title:'DataFlow',href:'/thuc-tap/dataflow',placement:{group:'internship',audiences:['student'],surface:'sidebar'}}]);
  const nativeMain=JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/navigation-native-main-c357.json',import.meta.url)),'utf8'));
  expect(childDestinations.filter(child=>child.id!=='student-internship:dataflow')).toEqual(nativeMain);
  expect(Object.keys(placements).sort()).toEqual([...entries].sort());
  expect(new Set([...entries,...childDestinations.map(c=>c.id)]).size).toBe(78);
});
test('self permission hub is discoverable in each audience without adding any mutation authority',()=>{
  for(const audience of ['personal','student','school','enterprise','admin'] as const){
    const context:NavigationContext={audience},contextKey=navigationContextKey('viewer',context);
    const model=buildNavigation({viewerId:'viewer',context,entryIds:['permission-management'],facts:{'permission-management':{status:'entry',contextKey,source:'self-overview-api'}}});
    const entries=[...model.groups.flatMap(group=>group.items),...model.supplementary,...model.personal];
    expect(entries.map(entry=>entry.id)).toEqual(['permission-management']);
    expect(entries[0].route).toEqual(view('permission-management'));
    expect(entries.every(entry=>!('canMutate' in entry))).toBe(true);
  }
});
test('combined modules remain discoverable in every audience without changing owner authority',()=>{
  for(const audience of ['personal','student','school','enterprise','admin'] as const){
    const model=buildNavigation({viewerId:'viewer',context:{audience},entryIds:['screening','freelance','conversation']});
    expect(model.groups.flatMap(g=>g.items).map(n=>n.id)).toEqual(audience==='admin'?[]:['screening','freelance']);
    if(['school','enterprise'].includes(audience))expect(model.supplementary.map(n=>n.id)).toEqual([]);
    expect(model.contextual.find(n=>n.id==='conversation')?.route).toBeNull();
  }
});
test('changing workspace does not merge school and enterprise entries',()=>{
  const school=buildNavigation({viewerId:'viewer',context,entryIds:entries});
  expect(nodes(school).some(n=>n.id==='enterprise:demands')).toBe(false);
  expect(school.personal.some(n=>n.screen==='account')).toBe(true);
  const enterprise=buildNavigation({viewerId:'viewer',context:{audience:'enterprise'},entryIds:entries});
  expect(nodes(enterprise).some(n=>n.id==='school:students')).toBe(false);
  expect(enterprise.groups.some(g=>g.id==='catalogue')).toBe(false);expect(enterprise.supplementary.some(n=>n.id==='taxonomy')).toBe(true);
});
test('hints alone leave business entries loading and do not become authority',()=>{
  const model=buildNavigation({viewerId:'viewer',context,entryIds:['school','account']});
  expect(nodes(model).find(n=>n.id==='school:students')?.status).toBe('loading');
  expect(model.personal.find(n=>n.id==='account')?.status).toBe('entry');
  expect(nodes(model).every(n=>!('canMutate' in n))).toBe(true);
});
test('scope/viewer/assignment changes discard facts from previous async responses',()=>{
  for(const change of [{orgId:b},{termId:'other'},{assignmentId:'other'},{audience:'enterprise' as Audience}]){
    const ctx={...context,...change},model=buildNavigation({viewerId:'viewer',context:ctx,entryIds:['school','demands'],facts:{school:fact(),demands:fact()}});
    expect(nodes(model).filter(n=>n.status==='entry')).toHaveLength(0);
  }
  const other=buildNavigation({viewerId:'other-viewer',context,entryIds:['school'],facts:{school:fact()}});
  expect(nodes(other).every(n=>n.status==='loading')).toBe(true);
});
test('loading, error, missing scope and revoked entries remain distinct',()=>{
  for(const status of ['loading','error','choose-scope','no-scope'] as const){
    const model=buildNavigation({viewerId:'viewer',context,entryIds:['school'],facts:{school:fact(status)}});
    expect(nodes(model).find(n=>n.id==='school:students')?.status).toBe(status);
  }
  const revoked=buildNavigation({viewerId:'viewer',context,entryIds:['school'],facts:{school:fact('unavailable')}});
  expect(revoked.groups).toEqual([]);
});
test('history entry can remain while organization operation entry is unavailable',()=>{
  const model=buildNavigation({viewerId:'viewer',context,entryIds:['network-connections','organization-operations'],facts:{'network-connections':fact(),'organization-operations':fact('unavailable')}});
  expect(model.groups.flatMap(g=>g.items).map(n=>n.id)).toEqual(['network-connections']);
});
test('personal access survives an account without business memberships',()=>{
  const model=buildNavigation({viewerId:'viewer',context:{audience:'personal'},entryIds:['account','onboarding','organization-nominations','organization-invitations','mentor-invitations']});
  expect(model.groups).toEqual([]);expect(model.personal).toHaveLength(5);
  expect(model.personal.every(n=>n.status==='entry')).toBe(true);
});
test('Mentor gets assigned groups without inferring HR sections',()=>{
  const model=buildNavigation({viewerId:'viewer',context:{audience:'enterprise',internshipKind:'MENTOR',assignmentId:'validated-fixture'},entryIds:['internship']});
  expect(model.groups.flatMap(g=>g.items).map(n=>n.id)).toEqual(['internship:overview']);
  expect(model.groups[0].items[0].title).toBe('Nhóm được giao');
});

test('HR keeps a single overview in the sidebar and contextual routes for all four actions',()=>{
  const context:NavigationContext={audience:'enterprise',internshipKind:'HR',assignmentId:'validated'};
  const contextKey=navigationContextKey('viewer',context);
  const model=buildNavigation({viewerId:'viewer',context,entryIds:['internship'],facts:{internship:{contextKey,status:'entry',source:'current-assignment-api'}}});
  expect(model.groups.flatMap(g=>g.items).map(n=>n.id)).toEqual(['internship:overview']);
  const actions=model.contextual.filter(n=>n.id.startsWith('internship:'));
  expect(actions.map(n=>n.route?.section)).toEqual(['cohorts','groups','mentors','cases']);
  expect(actions.every(n=>n.status==='entry')).toBe(true);
});
test('notifications keep separate channels and detail routes do not invent IDs',()=>{
  const model=buildNavigation({viewerId:'viewer',context,entryIds:entries});
  expect(model.notifications.map(n=>n.id).sort()).toEqual(['network-notifications','school:notifications']);
  expect(model.notifications.every(n=>!('unreadCount' in n))).toBe(true);
  expect(model.contextual.find(n=>n.id==='internship-case')?.route).toBeNull();
});
test('portal page jumps preserve scope but clear stale record/proposal IDs',()=>{
  const current=view('school',{portalPage:'cooperations',orgId:a,schoolId:b,termId:'term-a',recordId:'old',cooperationId:'coop-a',proposalId:'proposal-old'});
  expect(portalDestination(current,'school','proposals')).toEqual(view('school',{portalPage:'proposals',orgId:a,schoolId:b,termId:'term-a',cooperationId:'coop-a'}));
  expect(portalDestination(current,'school','students')).toEqual(view('school',{portalPage:'students',orgId:a,schoolId:b,termId:'term-a'}));
  expect(portalDestination(current,'demands','proposals')).toEqual(view('demands',{portalPage:'proposals'}));
});
test('rendered portal menu retains the current cooperation only for compatible pages',()=>{
  const currentRoute=view('demands',{portalPage:'placements',orgId:a,schoolId:b,termId:'term-a',cooperationId:'coop-a',recordId:'old',proposalId:'proposal-old'});
  const context:NavigationContext={audience:'enterprise',orgId:a,schoolId:b,termId:'term-a'};
  const menu=nodes(buildNavigation({viewerId:'viewer',context,entryIds:['demands'],currentRoute}));
  expect(menu.find(n=>n.id==='enterprise:proposals')?.route).toEqual(view('demands',{portalPage:'proposals',orgId:a,schoolId:b,termId:'term-a',cooperationId:'coop-a'}));
  expect(menu.find(n=>n.id==='enterprise:demands')?.route).toEqual(view('demands',{portalPage:'demands',orgId:a,schoolId:b,termId:'term-a'}));
});
test('scope change clears old detail state and rejects malformed IDs/pages',()=>{
  const current=view('school',{portalPage:'proposals',orgId:a,termId:'old',cooperationId:'c',proposalId:'p',recordId:'r'});
  expect(changePortalScope(current,{orgId:b,termId:'new'})).toEqual(view('school',{portalPage:'proposals',orgId:b,termId:'new'}));
  expect(changePortalScope(current,{orgId:'https://evil.example'})).toBeNull();
  expect(portalDestination(current,'school','statistics')).toBeNull();
  expect(changePortalScope(view('internship'),{orgId:b})).toBeNull();
});
test('menu jumps do not send portal scope into partner/admin/student audiences',()=>{
  const current=view('school',{portalPage:'proposals',orgId:a,termId:'old',cooperationId:'old'});
  for(const next of ['account','partner-full','users','student-profile']){
    expect(routeHref(screenDestination(current,next)!)).not.toContain(a);
  }
  expect(screenDestination(current,'not-a-screen')).toBeNull();
  expect(screenDestination(current,'internship-case')).toBeNull();
  expect(screenDestination(current,'organization-lifecycle')).toBeNull();
  expect(screenDestination(current,'school')).toEqual(current);
});
test('route scope is only a hint for its own audience; assignment is never inferred',()=>{
  const route=view('school',{orgId:a,schoolId:b,termId:'term'});
  expect(routeContext(route,'school')).toEqual({audience:'school',orgId:a,schoolId:b,termId:'term'});
  expect(routeContext(route,'enterprise')).toEqual({audience:'enterprise'});
  expect(routeContext(view('internship'),'enterprise')).toEqual({audience:'enterprise'});
});
