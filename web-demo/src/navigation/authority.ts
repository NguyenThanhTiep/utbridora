import type {Grant,Me} from '../api';
import {studentGrants} from '../modules/student/access';
import {usableAssignments} from '../modules/internship/access';
import type {ContextAssignment} from '../modules/internship/types';
import type {ManagementScope} from '../modules/internship/management/read';
import {view,type ViewRoute} from '../routing/routes';
import {defaultDestination} from './entryPoints';
import {placements,type Audience} from './placements';
import {isScreenId,type ScreenId} from './catalog';
import {navigationContextKey,type NavigationContext,type NavigationFact,type EntryStatus} from './model';

export const audienceLabels:Record<Audience,string>={personal:'Cá nhân',student:'Sinh viên',school:'Nhà trường',enterprise:'Doanh nghiệp',admin:'Quản trị hệ thống'};
export type Source<T>={state:'loading'}|{state:'error';message:string;denied:boolean}|{state:'ready';data:T};
export type Mandate={id:string;organizationId:string;subjectUserId:string;kind:string;state:string;effective:boolean;permissionCeiling:string[];validFrom:string;validUntil:string};
export type SchoolScope={schoolOrgId:string;termId:string;termCode?:string};
export type SchoolCapability=SchoolScope&{permissionCode:string;validFrom:string;validUntil:string};
export type NavigationSources={
  mandates:Source<Mandate[]>;assignments:Source<ContextAssignment[]>;management:Source<ManagementScope[]>;
  preferences:Source<SchoolScope[]>;delegations:Source<SchoolScope[]>;eligibility:Source<{eligible:boolean}>;
  schoolCapabilities:Source<SchoolCapability[]>;
};
export function availableAudiences(me:Me|null,grants:Grant[]):Audience[] {
  if(!me)return [];
  const result:Audience[]=['personal'];
  if(studentGrants(grants).length)result.push('student');
  if(grants.some(g=>g.role==='SCHOOL_STAFF'&&!!g.organizationId))result.push('school');
  if(me.memberships.some(g=>g.role==='ENTERPRISE'&&!!g.organizationId))result.push('enterprise');
  if(grants.some(g=>g.role==='ADMIN'&&g.organizationId===null))result.push('admin');
  return result;
}
/** Only an explicit audience-specific route selects a space on reload/Back. */
export function audienceForRoute(route:ViewRoute):Audience|null {
  if(!isScreenId(route.screen))return null;
  const p=placements[route.screen];
  if(['personal','notifications'].includes(p.surface)||route.screen==='taxonomy')return null;
  return p.audiences.length===1?p.audiences[0]:null;
}
export function chooseAudience(route:ViewRoute,available:readonly Audience[],preferred?:Audience):Audience {
  const explicit=audienceForRoute(route);
  if(explicit&&available.includes(explicit))return explicit;
  if(preferred&&available.includes(preferred))return preferred;
  const business=available.filter(a=>a!=='personal');
  return business.length===1?business[0]:'personal';
}
export function sessionLanding(me:Me,grants:Grant[]):ViewRoute {
  return availableAudiences(me,grants).filter(a=>a!=='personal').length>1?view('account'):defaultDestination(me,grants);
}
export function audienceHome(audience:Audience,canManageDemands:boolean):ViewRoute {
  const screen=audience==='school'?'school':audience==='enterprise'?(canManageDemands?'demands':'internship'):audience==='student'?'student-overview':audience==='admin'?'admin-overview':'account';
  return view(screen,{...(['school','demands'].includes(screen)?{portalPage:'overview' as const}:{}),...(screen==='internship'?{section:'overview' as const}:{})});
}
export function inTime(from:string,until:string,now:number):boolean {
  return Date.parse(from)<=now&&now<Date.parse(until);
}
const scopeMatches=(s:SchoolScope,context:NavigationContext)=>
  (!context.schoolId||s.schoolOrgId===context.schoolId)&&(!context.termId||s.termId===context.termId)
  &&(context.audience!=='school'||!context.orgId||s.schoolOrgId===context.orgId);
function status<T>(source:Source<T>,has:(value:T)=>boolean):EntryStatus {
  return source.state==='loading'?'loading':source.state==='error'?(source.denied?'unavailable':'error'):has(source.data)?'entry':'unavailable';
}
/** Facts describe entry availability, never action authority or a new backend contract. */
export function navigationFacts(me:Me,grants:Grant[],context:NavigationContext,sources:NavigationSources,now:number):Record<string,NavigationFact> {
  const key=navigationContextKey(me.userId,context),facts:Record<string,NavigationFact>={};
  const put=(id:string,value:EntryStatus,source:string)=>{facts[id]={status:value,contextKey:key,source};};
  const scopedGrants=grants.filter(g=>!context.orgId||g.organizationId===context.orgId);
  const hint=(permission:string,role?:string)=>scopedGrants.some(g=>(!role||g.role===role)&&g.permissions.includes(permission));
  const schoolCapability=(permissions:string[])=>status(sources.schoolCapabilities,rows=>permissions.some(permission=>
    hint(permission,'SCHOOL_STAFF')&&rows.some(s=>s.permissionCode===permission&&scopeMatches(s,context)&&inTime(s.validFrom,s.validUntil,now))));
  // Portal APIs recheck each selected organization/term. This is explicitly a discovery hint.
  const role=context.audience==='school'?'SCHOOL_STAFF':'ENTERPRISE';
  const portal=context.audience==='school'?'school':'demands';
  put(portal,scopedGrants.some(g=>g.role===role&&!!g.organizationId)?'entry':'unavailable','/auth/me/permissions:ENTRY_HINT_ONLY');
  if(context.audience==='school'){
    // The role catalogue is only a ceiling. Require a current, self-owned delegated scope as well.
    const schoolEntries:Record<string,string[]>={
      'school:students':['schoolRosterImport:manage'],
      'school:verifications':['enterprise_verification:school:review'],
      'school:cooperations':['cooperation:school:review'],
      'school:matching':['matching:run:execute','matching:school:detail_read'],
      'school:proposals':['t5:proposal:manage'],
      'school:placements':['placement:school:write','t3:workspace:read'],
      'school:reports':['matching:school:detail_read'],
    };
    for(const [id,permissions] of Object.entries(schoolEntries))
      put(id,schoolCapability(permissions),'/auth/me/navigation-school-scopes:CURRENT_DELEGATION');
    put('school:placements:approve',schoolCapability(['placement:school:write']),'/auth/me/navigation-school-scopes:PLACEMENT_WRITE');
  }
  for(const id of ['student-overview','student-profile','student-capability','student-opportunities','student-invitations','student-tasks','student-reports'])
    put(id,studentGrants(grants).length?'entry':'unavailable','/auth/me/permissions:SELF_ENTRY_HINT_ONLY');
  put('student-internship',studentGrants(grants).some(g=>g.permissions.includes('t3:workspace:read'))?'entry':'unavailable','/auth/me/permissions:SELF_WORKSPACE_HINT_ONLY');
  for(const id of ['community-reviews-admin','public-articles-admin','admin-overview','users','organizations','organization-review','organization-governance','partner-campaigns','network-case-admin','audit','matching-statistics','taxonomy'])
    put(id,'entry','/auth/me/permissions:ENTRY_HINT_ONLY'); // entryScreens remains the candidate boundary.
  for(const id of ['conversation','screening','freelance'])put(id,'entry','SELF_ENTRY_HINT_ONLY:MODULE_STATUS_AND_OWNER_RECHECK');
  put('network-cases','entry','RELATED_PARTICIPANT_DISCOVERY:ENDPOINT_RECHECKS');
  put('permission-management','entry','/permission-management/overview:SELF_AND_AUTHORIZED_MANAGEMENT_SCOPES');
  put('network-notifications','entry','/network-notifications:SELF_ENTRY');
  put('partner-discovery',status(sources.eligibility,v=>v.eligible),'/partner-discovery/eligibility');
  // Keep an explanatory discovery entry when email proof has not yet been established.
  if(sources.eligibility.state==='ready'&&!sources.eligibility.data.eligible)put('partner-discovery','no-scope','/partner-discovery/eligibility');
  const mandateStatus=(permission?:string,history=false)=>status(sources.mandates,rows=>rows.some(m=>
    m.subjectUserId===me.userId&&(!context.orgId||m.organizationId===context.orgId)&&m.state==='ACTIVE'
    &&(context.audience==='school'?m.kind==='SCHOOL_PRIMARY':context.audience==='enterprise'?m.kind==='ENTERPRISE_PRIMARY':false)
    &&(history||m.effective&&inTime(m.validFrom,m.validUntil,now))&&(!permission||m.permissionCeiling.includes(permission))));
  put('partner-full',mandateStatus('partner:directory:read'),'/organization-mandates:CURRENT_DIRECTORY_SCOPE');
  put('partner-manage',mandateStatus('partner:profile:manage'),'/organization-mandates:CURRENT_PROFILE_SCOPE');
  put('organization-operations',mandateStatus(),'/organization-mandates:CURRENT_SCOPE');
  put('network-connections',mandateStatus('partner:connection:manage',true),'/organization-mandates:HISTORY_ENTRY_NOT_SEND_AUTHORITY');
  const usable=sources.assignments.state==='ready'?usableAssignments(sources.assignments.data,me,grants,now)
    .filter(a=>!context.orgId||a.scope.enterpriseOrgId===context.orgId):[];
  const selected=usable.find(a=>a.id===context.assignmentId);
  const workspaceStatus=sources.assignments.state==='loading'?'loading':sources.assignments.state==='error'?(sources.assignments.denied?'unavailable':'error'):selected?'entry':usable.length?'choose-scope':'no-scope';
  put('internship',workspaceStatus,'/t3/context-assignments/me:VALIDATED_ASSIGNMENTS');
  // Keep the direct workspace's explanation, but no empty HR entry in the sidebar.
  put('internship:overview',workspaceStatus==='no-scope'?'unavailable':workspaceStatus,'/t3/context-assignments/me:VALIDATED_ASSIGNMENTS');
  for(const section of ['cohorts','groups','mentors','cases'])put('internship:'+section,selected?.kind==='HR'?'entry':'unavailable','/t3/context-assignments/me:SELECTED_HR');
  const manager=status(sources.management,rows=>rows.some(s=>scopeMatches(s,context)&&inTime(s.validFrom,s.validUntil,now)
    &&(context.audience==='school'?s.mode==='SCHOOL':context.audience==='enterprise'?['HR','COORDINATOR'].includes(s.mode)&&!!s.enterpriseOrgId&&(!context.orgId||s.enterpriseOrgId===context.orgId):false)));
  put('assignment-management',manager,'/t3/assignment-management/scopes');
  put('school-preferences',status(sources.preferences,rows=>rows.some(s=>scopeMatches(s,context))),'/school/preferences/scopes');
  put('delegations',status(sources.delegations,rows=>rows.some(s=>scopeMatches(s,context))),'/'+(context.audience==='admin'?'admin':'school')+'/school-delegations/scopes');
  put('sent-mentor-invitations',status(sources.assignments,rows=>rows.some(a=>a.kind==='HR'&&a.userId===me.userId&&a.active&&!a.scope.groupId&&!a.scope.caseId
    &&inTime(a.validFrom,a.validUntil,now)&&(!context.orgId||a.scope.enterpriseOrgId===context.orgId)
    &&grants.some(g=>g.role==='ENTERPRISE'&&g.organizationId===a.scope.enterpriseOrgId&&g.permissions.includes('t3:mentor:invite')))),'/t3/context-assignments/me:HR_INVITATION_SCOPE');
  for(const id of ['school-internship-cases','internship-operations','evaluations'] as ScreenId[]){
    const schoolEntry=schoolCapability(id==='evaluations'?['t3:grades:publish','t3:result_policy:manage']:['t3:workspace:read']);
    const allowEnterprise=id!=='school-internship-cases';
    put(id,context.audience==='enterprise'?(allowEnterprise?(workspaceStatus==='no-scope'?'unavailable':workspaceStatus):'unavailable')
      :context.audience==='school'?schoolEntry:id==='evaluations'&&context.audience==='student'&&studentGrants(grants).length?'entry':'unavailable',
      context.audience==='enterprise'?'/t3/context-assignments/me:ENTRY_ONLY':'/auth/me/navigation-school-scopes:CURRENT_DELEGATION');
  }
  return facts;
}
