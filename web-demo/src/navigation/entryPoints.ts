import type {Grant,Me} from '../api';
import {studentGrants} from '../modules/student/access';
import {canDiscoverWorkspace} from '../modules/internship/access';
import {canAuthorDemands} from '../modules/cooperation/access';
import {view,type ViewRoute} from '../routing/routes';
import {screens} from './catalog';

// Migration compatibility only: /auth/me/permissions is an entry hint.
// Existing workspaces and backend endpoints still enforce scoped authority.
export function isMixedRestricted(grants: Grant[]): boolean {
  return grants.some(grant =>
    (grant.role === 'ADMIN' && grant.organizationId === null)
    || (grant.role === 'STUDENT' && !!grant.organizationId));
}

export function defaultPortalSide(grants: Grant[]): 'enterprise' | 'school' | null {
  if (isMixedRestricted(grants)) return null;
  const enterprise = grants.some(canAuthorDemands);
  const school = grants.some(grant => grant.role === 'SCHOOL_STAFF' && !!grant.organizationId);
  return enterprise === school ? null : enterprise ? 'enterprise' : 'school';
}

export function isInternshipShell(grants: Grant[]): boolean {
  if (defaultPortalSide(grants) || isMixedRestricted(grants)) return false;
  return grants.some(grant => grant.role === 'ENTERPRISE' && !!grant.organizationId);
}

export function defaultDestination(user:Me, grants:Grant[]):ViewRoute {
  const side=defaultPortalSide(grants);
  return side ? view(side==='school'?'school':'demands',{portalPage:'overview'})
    : isInternshipShell(grants) && canDiscoverWorkspace(user) ? view('internship',{section:'overview'})
    : studentGrants(grants).length ? view('student-overview') : view(grants.length?'account':'partner-discovery');
}

export function entryScreens(me:Me|null,grants:Grant[],destination:ViewRoute){
  const permissions=new Set(grants.filter(g=>g.role==='ADMIN'&&g.organizationId===null).flatMap(g=>g.permissions));
  const isAdmin=grants.some(g=>g.role==='ADMIN'&&g.organizationId===null);
  const caseId=destination.caseId;
  const schools=studentGrants(grants);
  const enterpriseInternship=!!me&&canDiscoverWorkspace(me);
  const schoolCaseAccess=grants.some(g=>g.role==='SCHOOL_STAFF'&&!!g.organizationId&&g.permissions.includes('t3:workspace:read'));
  return screens.filter(item => item.id === 'organization-lifecycle' ? !!destination.orgId && isAdmin : item.id === 'admin-overview' ? isAdmin : item.id === 'internship-case' ? !!caseId
    : item.id === 'school-preferences' ? grants.some(g => g.role === 'SCHOOL_STAFF' && !!g.organizationId && g.permissions.includes('student:preference:school:review'))
    : item.id === 'sent-mentor-invitations' ? grants.some(g => g.role === 'ENTERPRISE' && !!g.organizationId && g.permissions.includes('t3:mentor:invite'))
    : item.id === 'assignment-management' ? grants.some(g => !!g.organizationId && (g.role === 'SCHOOL_STAFF' && g.permissions.includes('t3:coordinator:confirm') || g.role === 'ENTERPRISE' && (g.permissions.includes('t3:hr:manage') || g.permissions.includes('t3:mentors:manage'))))
    : item.id === 'student-internship' ? schools.some(g=>g.permissions.includes('t3:workspace:read'))
    : item.id === 'school-internship-cases' ? schoolCaseAccess
    : item.id === 'internship' ? enterpriseInternship
    : item.id === 'internship-operations' ? grants.some(grant => ['SCHOOL_STAFF','ENTERPRISE'].includes(grant.role) && !!grant.organizationId && grant.permissions.includes('t3:workspace:read'))
    : item.id === 'evaluations' ? grants.some(grant => ['SCHOOL_STAFF','ENTERPRISE','STUDENT'].includes(grant.role) && !!grant.organizationId)
    : item.id === 'school' ? grants.some(grant => grant.role === 'SCHOOL_STAFF' && !!grant.organizationId)
    : item.id === 'demands' ? grants.some(canAuthorDemands)
    : item.id === 'delegations' ? permissions.has('membership:admin:write') || grants.some(g => g.role === 'SCHOOL_STAFF' && !!g.organizationId && g.permissions.includes('school:delegation:manage'))
    : item.permission === null || (item.id === 'taxonomy' ? grants.some(grant => grant.permissions.includes('taxonomy:skills:read')) : (item.group === 'student' ? schools.length > 0 : permissions.has(item.permission))));
}
