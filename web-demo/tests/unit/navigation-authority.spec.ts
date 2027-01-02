import {test,expect} from '@playwright/test';
import type {Me,Grant} from '../../src/api';
import {availableAudiences,chooseAudience,navigationFacts,inTime,sessionLanding,audienceHome,type Mandate,type NavigationSources} from '../../src/navigation/authority';
import {buildNavigation,type NavigationContext} from '../../src/navigation/model';
import {entryScreens} from '../../src/navigation/entryPoints';
import {view} from '../../src/routing/routes';
import {readNavigationPages} from '../../src/navigation/useNavigation';
const a='22222222-2222-4222-8222-222222222222',b='33333333-3333-4333-8333-333333333333',now=Date.parse('2026-11-30T10:00:00Z');
const grant=(role:string,permissions:string[]=[],org=a):Grant=>({role,organizationId:org,permissions});
const me=(grants:Grant[]):Me=>({userId:'viewer',email:'synthetic@example.test',displayName:'Synthetic Viewer',memberships:grants.map(g=>({role:g.role,organizationId:g.organizationId}))});
const sources=():NavigationSources=>({mandates:{state:'ready',data:[]},assignments:{state:'ready',data:[]},management:{state:'ready',data:[]},preferences:{state:'ready',data:[]},delegations:{state:'ready',data:[]},eligibility:{state:'ready',data:{eligible:true}},schoolCapabilities:{state:'ready',data:[]}});
const mandate=(change:Partial<Mandate>={}):Mandate=>({id:'mandate',organizationId:a,subjectUserId:'viewer',kind:'SCHOOL_PRIMARY',state:'ACTIVE',effective:true,permissionCeiling:['partner:directory:read','partner:profile:manage','partner:connection:manage'],validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z',...change});
const facts=(s:NavigationSources,context:NavigationContext={audience:'school',orgId:a},grants=[grant('SCHOOL_STAFF')])=>navigationFacts(me(grants),grants,context,s,now);

test('student self case entry needs workspace permission and keeps its evaluation entry',()=>{
  const minimal=[grant('STUDENT',['student_profile:self:read'])],full=[grant('STUDENT',['student_profile:self:read','t3:workspace:read'])];
  expect(entryScreens(me(minimal),minimal,view('student-overview')).some(s=>s.id==='student-internship')).toBe(false);
  const context:NavigationContext={audience:'student'},f=facts(sources(),context,full);
  const model=buildNavigation({viewerId:'viewer',context,entryIds:entryScreens(me(full),full,view('student-overview')).map(s=>s.id),facts:f});
  const ids=model.groups.flatMap(g=>g.items.map(n=>n.id));expect(ids).toContain('student-internship');expect(ids).toContain('evaluations');
  expect(model.groups.flatMap(g=>g.items).some(n=>n.screen==='partner-discovery')).toBe(false);
});
test('multiple roles require a space choice and do not create global HR or Mentor roles',()=>{
  const grants=[grant('SCHOOL_STAFF'),grant('ENTERPRISE',[],b),grant('STUDENT',['student_profile:self:read'])];
  expect(availableAudiences(me(grants),grants)).toEqual(['personal','student','school','enterprise']);
  expect(chooseAudience(view('account'),availableAudiences(me(grants),grants))).toBe('personal');
  expect(chooseAudience(view('school'),['personal','school','enterprise'],'enterprise')).toBe('school');
  expect(chooseAudience(view('account'),['personal','school','enterprise'],'enterprise')).toBe('enterprise');
  expect(sessionLanding(me(grants),grants)).toEqual(view('account'));
  expect(audienceHome('school',true)).toEqual(view('school',{portalPage:'overview'}));
  expect(audienceHome('enterprise',false)).toEqual(view('internship',{section:'overview'}));
});
test('a mandate from another viewer, organization or audience cannot expose scoped entries',()=>{
  for(const change of [{subjectUserId:'other'},{organizationId:b},{kind:'ENTERPRISE_PRIMARY'}]){
    const s=sources();s.mandates={state:'ready',data:[mandate(change)]};expect(facts(s)['partner-full'].status).toBe('unavailable');
  }
});
test('directory/profile entries need their own ceiling, current effective mandate and time window',()=>{
  for(const change of [{permissionCeiling:[]},{effective:false},{state:'REVOKED'},{validUntil:'2026-11-30T10:00:00Z'},{validFrom:'2026-12-01T00:00:00Z'}]){
    const s=sources();s.mandates={state:'ready',data:[mandate(change)]};expect(facts(s)['partner-full'].status).toBe('unavailable');
  }
});
test('historical connection entry remains distinct from send or directory authority',()=>{
  const s=sources();s.mandates={state:'ready',data:[mandate({effective:false,validUntil:'2026-01-01T00:00:00Z'})]};
  expect(facts(s)['network-connections'].status).toBe('entry');expect(facts(s)['partner-full'].status).toBe('unavailable');
  expect(facts(s)['network-connections'].source).toContain('NOT_SEND_AUTHORITY');
});
test('technical failure remains error while denied/revoked scope is unavailable',()=>{
  const s=sources();s.mandates={state:'error',message:'failure',denied:false};expect(facts(s)['partner-full'].status).toBe('error');
  s.mandates={state:'error',message:'denied',denied:true};expect(facts(s)['partner-full'].status).toBe('unavailable');
});
test('no assignments retains the direct workspace explanation but hides the empty HR menu',()=>{
  const grants=[grant('ENTERPRISE',['t3:workspace:read'])],s=sources(),f=facts(s,{audience:'enterprise'},grants);
  expect(f.internship.status).toBe('no-scope');expect(f['internship:cohorts'].status).toBe('unavailable');
  expect(f['internship:overview'].status).toBe('unavailable');
  expect(f.evaluations.status).toBe('unavailable');expect(f['internship-operations'].status).toBe('unavailable');
});

test('enterprise directory, reports and related cases remain reachable after menu simplification',()=>{
  const grants=[grant('ENTERPRISE',['cooperation:enterprise:create'])],context:NavigationContext={audience:'enterprise',orgId:a},s=sources();
  const build=()=>buildNavigation({viewerId:'viewer',context,entryIds:entryScreens(me(grants),grants,view('demands')).map(n=>n.id),facts:facts(s,context,grants)});
  s.mandates={state:'ready',data:[mandate({kind:'ENTERPRISE_PRIMARY'})]};
  const model=build(),sidebar=model.groups.flatMap(g=>g.items).map(n=>n.id);
  expect(sidebar).not.toContain('internship:overview');expect(sidebar).toContain('partner-discovery');expect(sidebar).not.toContain('internship');expect(model.supplementary.map(n=>n.id)).toEqual(expect.arrayContaining(['internship','network-cases']));
  expect(sidebar).toContain('freelance');expect(sidebar).not.toContain('enterprise:statistics');
  expect(model.personal.map(n=>n.id)).not.toContain('network-cases');
  expect(model.groups.find(g=>g.id==='opportunities')?.title).toBe('Nhu cầu và tuyển chọn');
  expect(model.groups.flatMap(g=>g.items).find(n=>n.id==='enterprise:verifications')?.title).toBe('Xác minh theo trường');
  s.mandates={state:'error',message:'offline',denied:false};expect(build().groups.flatMap(g=>g.items).map(n=>n.id)).toContain('partner-discovery');
  s.mandates={state:'ready',data:[mandate({kind:'ENTERPRISE_PRIMARY',organizationId:b})]};
  expect(build().groups.flatMap(g=>g.items).map(n=>n.id)).not.toContain('organization-operations');
});

test('an HR assignment from another enterprise never opens the selected enterprise HR menu',()=>{
  const grants=[grant('ENTERPRISE',['t3:workspace:read']),grant('ENTERPRISE',['t3:workspace:read'],b)],s=sources();
  s.assignments={state:'ready',data:[{id:'hr-b',kind:'HR',userId:'viewer',active:true,validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z',scope:{enterpriseOrgId:b,schoolOrgId:a,termId:'term',groupId:null,caseId:null},version:1,grantedBy:'other',decisionRef:'FIXTURE'}]};
  expect(facts(s,{audience:'enterprise',orgId:a,assignmentId:'hr-b'},grants)['internship:overview'].status).toBe('unavailable');
  expect(facts(s,{audience:'enterprise',orgId:b,assignmentId:'hr-b'},grants)['internship:overview'].status).toBe('entry');
  s.assignments={state:'error',message:'offline',denied:false};
  expect(facts(s,{audience:'enterprise',orgId:a},grants)['internship:overview'].status).toBe('error');
});
test('selected Mentor assignment never shows HR sections or invitations',()=>{
  const grants=[grant('ENTERPRISE',['t3:workspace:read','t3:mentor:invite'])],s=sources();
  s.assignments={state:'ready',data:[{id:'mentor',kind:'MENTOR',userId:'viewer',active:true,validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z',scope:{enterpriseOrgId:a,schoolOrgId:b,termId:'term',groupId:'group',caseId:null},version:1,grantedBy:'other',decisionRef:'FIXTURE'}]};
  const f=facts(s,{audience:'enterprise',assignmentId:'mentor',internshipKind:'MENTOR'},grants);
  expect(f['internship:overview'].status).toBe('entry');expect(f['internship:mentors'].status).toBe('unavailable');expect(f['sent-mentor-invitations'].status).toBe('unavailable');
});
test('scoped management API entries are separated by the selected school or enterprise mode',()=>{
  const s=sources();s.management={state:'ready',data:[{id:'hr',mode:'HR',schoolOrgId:a,enterpriseOrgId:b,termId:'term',termCode:'TEST',contextId:'hr',validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}]};
  expect(facts(s)['assignment-management'].status).toBe('unavailable');
  expect(facts(s,{audience:'enterprise',orgId:b})['assignment-management'].status).toBe('entry');
});
test('preference/delegation scope from another term cannot supply current navigation facts',()=>{
  const s=sources();s.preferences={state:'ready',data:[{schoolOrgId:a,termId:'old'}]};s.delegations=s.preferences;
  const f=facts(s,{audience:'school',orgId:a,termId:'new'});expect(f['school-preferences'].status).toBe('unavailable');expect(f.delegations.status).toBe('unavailable');
});
test('failed email eligibility does not lose the explanatory discovery route',()=>{
  const s=sources();s.eligibility={state:'ready',data:{eligible:false}};expect(facts(s)['partner-discovery'].status).toBe('no-scope');
});
test('related case history remains discoverable for a personal account without business memberships',()=>{
  const user=me([]),context:NavigationContext={audience:'personal'},s=sources();
  const model=buildNavigation({viewerId:user.userId,context,entryIds:entryScreens(user,[],view('account')).map(n=>n.id),facts:navigationFacts(user,[],context,s,now)});
  expect(model.personal.some(n=>n.screen==='network-cases')).toBe(true);expect(model.personal.some(n=>n.screen==='onboarding')).toBe(true);
  expect(model.groups.flatMap(g=>g.items).some(n=>n.screen==='organization-operations')).toBe(false);
});
test('validity boundaries include start and exclude end',()=>{
  expect(inTime(new Date(now).toISOString(),new Date(now+1).toISOString(),now)).toBe(true);
  expect(inTime(new Date(now-1).toISOString(),new Date(now).toISOString(),now)).toBe(false);
});

test('school menu uses school-scoped permission ceilings instead of unrelated roles',()=>{
  const grants=[grant('SCHOOL_STAFF',['t3:workspace:read']),grant('ENTERPRISE',['t3:grades:publish','schoolRosterImport:manage'],b)];
  const s=sources(),context:NavigationContext={audience:'school',orgId:a},f=facts(s,context,grants);
  s.schoolCapabilities={state:'ready',data:[{schoolOrgId:a,termId:'term',permissionCode:'t3:workspace:read',validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}]};
  const scoped=facts(s,context,grants);Object.assign(f,scoped);
  for(const id of ['school:students','school:verifications','school:cooperations','school:matching','school:proposals','school:reports','evaluations','school:placements:approve'])expect(f[id].status,id).toBe('unavailable');
  expect(f['internship-operations'].status).toBe('entry');expect(f['school:placements'].status).toBe('entry');
  const model=buildNavigation({viewerId:'viewer',context,entryIds:entryScreens(me(grants),grants,view('school')).map(n=>n.id),facts:f});
  expect(model.groups.flatMap(g=>g.items).find(n=>n.id==='school:placements')?.title).toBe('Tiếp nhận thực tập');
  const own=[grant('SCHOOL_STAFF',['placement:school:write','t3:grades:publish','schoolRosterImport:manage'])];
  s.schoolCapabilities={state:'ready',data:own[0].permissions.map(permissionCode=>({schoolOrgId:a,termId:'term',permissionCode,validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}))};
  const authorized=facts(s,context,own);
  for(const id of ['school:students','evaluations','school:placements:approve'])expect(authorized[id].status).toBe('entry');
});

test('school discovery stays available until directory authority is confirmed in the same context',()=>{
  const grants=[grant('SCHOOL_STAFF')],context:NavigationContext={audience:'school',orgId:a},s=sources();
  const build=(f:ReturnType<typeof facts>)=>buildNavigation({viewerId:'viewer',context,entryIds:['partner-discovery','partner-full','network-cases','school-internship-cases'],facts:f});
  const visible=(model:ReturnType<typeof build>)=>model.groups.flatMap(g=>g.items).map(n=>n.id);
  s.mandates={state:'ready',data:[mandate()]};expect(visible(build(facts(s,context,grants)))).toContain('partner-discovery');
  expect(build(facts(s,context,grants)).supplementary.map(n=>n.id)).toContain('network-cases');
  s.mandates={state:'loading'};expect(visible(build(facts(s,context,grants)))).toContain('partner-discovery');
  s.mandates={state:'error',message:'offline',denied:false};expect(visible(build(facts(s,context,grants)))).toContain('partner-discovery');
  s.mandates={state:'ready',data:[mandate({organizationId:b})]};expect(visible(build(facts(s,context,grants)))).toContain('partner-discovery');
});

test('enterprise Coordinator scope is not presented as school confirmation authority',()=>{
  const s=sources();s.management={state:'ready',data:[{id:'coordinator',mode:'COORDINATOR',schoolOrgId:a,enterpriseOrgId:b,termId:'term',termCode:'TEST',contextId:'coordinator',validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}]};
  expect(facts(s,{audience:'school',orgId:a})['assignment-management'].status).toBe('unavailable');
  expect(facts(s,{audience:'enterprise',orgId:b})['assignment-management'].status).toBe('entry');
});
test('scope pagination consumes every page and rejects malformed totals',async()=>{
  const original=globalThis.fetch,calls:string[]=[];
  try{
    globalThis.fetch=async input=>{const url=String(input);calls.push(url);const page=new URL(url,'https://fixture.invalid').searchParams.get('page');return new Response(JSON.stringify({content:[page],totalPages:3}),{status:200,headers:{'Content-Type':'application/json'}});};
    expect(await readNavigationPages('/fixture-scopes',new AbortController().signal)).toEqual(['0','1','2']);expect(calls).toHaveLength(3);
    globalThis.fetch=async()=>new Response(JSON.stringify({content:[],totalPages:1001}),{status:200});
    await expect(readNavigationPages('/fixture-scopes',new AbortController().signal)).rejects.toThrow('Invalid navigation scope response');
  }finally{globalThis.fetch=original;}
});

test('role catalogue cannot stand in for an absent or revoked delegated permission',()=>{
  const grants=[grant('SCHOOL_STAFF',['schoolRosterImport:manage','t3:workspace:read'])],s=sources();
  expect(facts(s,{audience:'school',orgId:a},grants)['school:students'].status).toBe('unavailable');
  s.schoolCapabilities={state:'ready',data:[{schoolOrgId:a,termId:'term',permissionCode:'t3:workspace:read',validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}]};
  expect(facts(s,{audience:'school',orgId:a},grants)['internship-operations'].status).toBe('entry');
  expect(facts(s,{audience:'school',orgId:a},grants)['school:students'].status).toBe('unavailable');
  s.schoolCapabilities={state:'ready',data:[]};
  expect(facts(s,{audience:'school',orgId:a},grants)['internship-operations'].status).toBe('unavailable');
});
test('delegated permission cannot cross school, term or expiry boundaries',()=>{
  const grants=[grant('SCHOOL_STAFF',['schoolRosterImport:manage'])];
  const capability={schoolOrgId:a,termId:'term',permissionCode:'schoolRosterImport:manage',validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'};
  for(const change of [{schoolOrgId:b},{termId:'other'},{validUntil:new Date(now).toISOString()},{validFrom:new Date(now+1).toISOString()}]){
    const s=sources();s.schoolCapabilities={state:'ready',data:[{...capability,...change}]};
    expect(facts(s,{audience:'school',orgId:a,termId:'term'},grants)['school:students'].status).toBe('unavailable');
  }
});
test('failed delegated-scope lookup never falls back to the role catalogue',()=>{
  const grants=[grant('SCHOOL_STAFF',['schoolRosterImport:manage'])],s=sources();
  s.schoolCapabilities={state:'loading'};expect(facts(s,{audience:'school',orgId:a},grants)['school:students'].status).toBe('loading');
  s.schoolCapabilities={state:'error',denied:false,message:'offline'};expect(facts(s,{audience:'school',orgId:a},grants)['school:students'].status).toBe('error');
  s.schoolCapabilities={state:'error',denied:true,message:'revoked'};expect(facts(s,{audience:'school',orgId:a},grants)['school:students'].status).toBe('unavailable');
});
