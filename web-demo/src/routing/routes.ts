import type { PortalPage } from '../modules/cooperation/portal/navigation';
import { pagesFor } from '../modules/cooperation/portal/navigation';
import {compactId,expandId,compactKeys} from './compactScope';
import type { HrSection } from '../modules/internship/pages/InternshipWorkspace';
import type { CapabilityTab } from '../modules/student/pages/CapabilityPage';
import type { StudentResponseTab } from '../modules/student/pages/InvitationsPreferencesPage';

export type AuthScreen = 'login' | 'forgot' | 'reset' | 'activate';
export type ViewRoute = {
  kind: 'workspace'; screen: string; portalPage?: PortalPage; section?: HrSection;
  studentTab?: StudentResponseTab; capabilityTab?: CapabilityTab; detailId?: string; caseId?: string;
  dataflowPreview?: true;
  followup?: 'policy' | 'quality' | 'close';
  notificationFocus?: 'assignment' | 'meeting' | 'case' | 'result'; notificationFocusId?: string;
  notificationTab?: 'network'; weekStart?: string;
  ownerType?:'GROUP'|'SCREENING_CASE'|'FREELANCE_AGREEMENT'|'FREELANCE_APPLICATION';ownerId?:string;
  networkContext?:'CONNECTION'|'ORGANIZATION'|'APPLICATION';
  orgId?:string; schoolId?:string; termId?:string; recordId?:string; cooperationId?:string; planId?:string; proposalId?:string; resourceType?:'PROJECT'|'APPLICATION'|'OFFER'|'AGREEMENT';
  permissionArea?:'general'|'organization'|'school'|'internship'|'screening'|'freelance'|'admin';
};
export type AppRoute = ViewRoute | {kind:'organization-member';id:string} | {kind:'organization-auth';verify:boolean} | {kind:'home'} | {kind:'auth';auth:AuthScreen;communityReview?:true} | {kind:'not-found'};
const screenPaths:Record<string,string> = {
  freelance:'/freelance', screening:'/tuyen-chon', onboarding:'/onboarding', account:'/tai-khoan', 'admin-overview':'/admin/overview', users:'/admin/users', organizations:'/admin/organizations',
  audit:'/admin/audit', 'matching-statistics':'/admin/matching-statistics', 'delivery-operations':'/admin/mail-deliveries', delegations:'/workspace/delegations',
  'community-reviews-admin':'/admin/community-reviews',
  'public-articles-admin':'/admin/articles',
  'assignment-management':'/workspace/assignments', 'school-preferences':'/school/preferences',
  'permission-management':'/workspace/permissions',
  'sent-mentor-invitations':'/enterprise/mentor-invitations', evaluations:'/workspace/evaluations',
  'internship-operations':'/workspace/operations', 'school-internship-cases':'/school/internship-cases',
  'mentor-invitations':'/workspace/mentor-invitations', taxonomy:'/danh-muc/ky-nang',
  'student-overview':'/tong-quan', 'student-profile':'/ho-so', 'student-opportunities':'/co-hoi',
  'student-internship':'/thuc-tap/cua-toi', 'student-tasks':'/thuc-tap/nhiem-vu', 'student-reports':'/thuc-tap/bao-cao-danh-gia',
};
const authPaths:Record<AuthScreen,string>={login:'/dang-nhap',forgot:'/quen-mat-khau',reset:'/reset-password',activate:'/accept-invitation'};
const capabilityNames:Record<CapabilityTab,string>={projects:'du-an',certificates:'chung-chi',cv:'cv',evidence:'minh-chung'};
const sections:HrSection[]=['overview','cohorts','groups','mentors','cases'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const scopeKeys=['orgId','schoolId','termId','recordId','cooperationId','proposalId'] as const;
const opaqueId=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/;
export const view = (screen:string, options:Omit<ViewRoute,'kind'|'screen'> = {}):ViewRoute => ({kind:'workspace',screen,...options});
export function routeHref(route:AppRoute):string {
  const base=routeBaseHref(route);
  return route.kind==='workspace'&&route.notificationFocus&&route.notificationFocusId&&uuid.test(route.notificationFocusId)?base+'#'+route.notificationFocus+'='+route.notificationFocusId+(route.screen==='student-reports'&&route.notificationFocus==='case'&&validReportWeek(route.weekStart)?'&weekStart='+route.weekStart:''):base;
}
function routeBaseHref(route:AppRoute):string {
  if (route.kind === 'workspace' && route.screen === 'student-internship' && route.dataflowPreview) return '/thuc-tap/dataflow';
  if(route.kind==='organization-member')return '/onboarding/member-invitations/'+route.id;
  if(route.kind==='workspace'&&route.screen==='organization-review')return '/admin/organization-applications'+(route.recordId?'/'+route.recordId:'');
  if(route.kind==='workspace'&&route.screen==='organization-governance')return '/admin/sensitive-decisions'+(route.recordId?'/'+route.recordId:'');
  if(route.kind==='workspace'&&route.screen==='organization-operations')return route.detailId==='members'&&route.orgId?'/organizations/'+route.orgId+'/members':route.recordId?'/school/setup/terms/'+route.recordId+(route.detailId==='delegations'?'/delegations':''):'/school/setup';
  if(route.kind==='workspace'&&route.screen==='organization-nominations')return '/onboarding/nominations';
  if(route.kind==='workspace'&&route.screen==='organization-invitations')return '/onboarding/member-invitations';
  if(route.kind==='workspace'&&route.screen==='organization-lifecycle')return route.orgId?'/admin/organizations/'+route.orgId+'/lifecycle':'/admin/organizations';
  if(route.kind==='organization-auth')return route.verify?'/xac-thuc-email-to-chuc':'/dang-ky-to-chuc';
  if(route.kind==='home')return '/';
  if(route.kind==='auth')return authPaths[route.auth]+(route.auth==='login'&&route.communityReview?'?tiep-tuc=danh-gia':'');
  if(route.kind==='not-found')return '/404';
  if(route.screen==='network-connections'){const q=new URLSearchParams();if(route.orgId)q.set('workspace',route.orgId);if(route.recordId)q.set('target',route.recordId);return '/partners/connections'+(route.detailId?'/'+route.detailId:'')+(q.size?'?'+q:'');}
  if(route.screen==='network-notifications')return '/partners/notifications';
  if(['network-cases','network-case-admin'].includes(route.screen)){const q=new URLSearchParams();if(route.recordId&&route.networkContext)q.set(route.networkContext.toLowerCase(),route.recordId);return (route.screen==='network-case-admin'?'/admin/review-cases':'/partners/review-cases')+(route.detailId?'/'+route.detailId:'')+(q.size?'?'+q:'');}
  if(['partner-discovery','partner-full','partner-manage','partner-campaigns'].includes(route.screen)){
    if(route.screen==='partner-campaigns')return '/admin/partner-publication-campaigns'+(route.recordId?'/'+encodeURIComponent(route.recordId):'');
    const base=route.screen==='partner-discovery'?'/partners/discovery':route.screen==='partner-full'?'/partners/directory':'/partners/manage';
    const q=new URLSearchParams();if(route.orgId)q.set('workspace',route.orgId);if(route.screen==='partner-manage'&&route.recordId)q.set('invitation',route.recordId);
    return base+(route.detailId?'/'+encodeURIComponent(route.detailId):'')+(q.size?'?'+q:'');
  }
  if(route.screen==='onboarding')return '/onboarding'+(route.recordId?'/applications/'+encodeURIComponent(route.recordId)+(route.detailId==='history'?'/history':''):'');
  if(route.screen==='internship-case')return '/workspace/cases/'+encodeURIComponent(route.caseId || '')+(route.followup?'?followup='+route.followup:'');
  if(route.screen==='demands' || route.screen==='school'){
    const q=new URLSearchParams();for(const k of scopeKeys)if(route[k]){
      const short=k in compactKeys?compactId(route[k]!):null;
      q.set(short?compactKeys[k as keyof typeof compactKeys]:k,short||route[k]!);
    }
    if (route.portalPage === 'notifications' && route.notificationTab) q.set('tab', route.notificationTab);
    return '/'+(route.screen==='school'?'school':'enterprise')+'/'+(route.portalPage || 'overview')+(q.size?'?'+q:'');
  }
  if(route.screen==='internship')return '/workspace/internship/'+(route.section || 'overview');
  if(route.screen==='student-capability')return '/ho-so/nang-luc?tab='+capabilityNames[route.capabilityTab || 'projects'];
  if(route.screen==='student-invitations')return (route.studentTab==='preferences'?'/nguyen-vong':'/loi-moi')+(route.detailId?'/'+encodeURIComponent(route.detailId):'');
  if(route.screen==='freelance'){const q=new URLSearchParams();if(route.recordId){q.set('recordId',route.recordId);q.set('resourceType',route.resourceType||'PROJECT');}return '/freelance'+(q.size?'?'+q:'');}
  if(route.screen==='conversation')return '/trao-doi?'+new URLSearchParams({ownerType:route.ownerType||'GROUP',ownerId:route.ownerId||''});
  if(route.screen==='screening')return '/tuyen-chon'+(route.cooperationId?'?cooperationId='+encodeURIComponent(route.cooperationId)+(route.planId?'&planId='+encodeURIComponent(route.planId):''):route.recordId?'?recordId='+encodeURIComponent(route.recordId):'');
  if(route.screen==='permission-management')return '/workspace/permissions'+(route.permissionArea?'?area='+route.permissionArea:'');
  const path=Object.hasOwn(screenPaths,route.screen)?screenPaths[route.screen]:undefined;
  return path ? path+(route.screen==='student-opportunities' && route.detailId?'/'+encodeURIComponent(route.detailId):'') : '/404';
}
/** Only known internal destinations are accepted. No redirect URL or token is read from query parameters. */
export function readRoute(pathname:string, search='', hash=''):AppRoute {
  const route=readBaseRoute(pathname,search),focus=new URLSearchParams(hash.replace(/^#/,''));
  if(route.kind==='workspace'&&route.screen==='student-reports'&&focus.size===2&&focus.has('case')&&uuid.test(focus.get('case')||'')&&validReportWeek(focus.get('weekStart')||''))return {...route,notificationFocus:'case',notificationFocusId:focus.get('case')!,weekStart:focus.get('weekStart')!};
  if(route.kind==='workspace'&&focus.size===1){const [key,id]=[...focus.entries()][0];if(['assignment','meeting','case','result'].includes(key)&&uuid.test(id))return {...route,notificationFocus:key as ViewRoute['notificationFocus'],notificationFocusId:id};}
  return route;
}
function validReportWeek(value?:string){if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.getUTCDay()===1&&d.toISOString().slice(0,10)===value;}
function readBaseRoute(pathname:string, search=''):AppRoute {
  const path=pathname.length>1?pathname.replace(/\/+$/,''):pathname,q=new URLSearchParams(search);
  if (path === '/thuc-tap/dataflow') return q.size ? { kind: 'not-found' } : view('student-internship', { dataflowPreview: true });
  if(path==='/workspace/permissions'){
    const area=q.get('area');
    return [...q.keys()].some(key=>key!=='area')||q.getAll('area').length>1||area!==null&&!['general','organization','school','internship','screening','freelance','admin'].includes(area)
      ?{kind:'not-found'}:view('permission-management',area?{permissionArea:area as ViewRoute['permissionArea']}:{});
  }
  const partner=/^\/partners\/(discovery|directory|manage)(?:\/([0-9a-f-]{36}))?$/.exec(path);
  if(partner){const workspace=q.get('workspace'),invitation=q.get('invitation');if(partner[2]&&!uuid.test(partner[2])||q.getAll('workspace').length>1||q.getAll('invitation').length>1||workspace&&!uuid.test(workspace)||invitation&&!uuid.test(invitation)||partner[1]==='discovery'&&workspace||partner[1]==='manage'&&partner[2]||partner[1]!=='manage'&&invitation||[...q.keys()].some(k=>!['workspace','invitation'].includes(k)))return {kind:'not-found'};return view(partner[1]==='discovery'?'partner-discovery':partner[1]==='directory'?'partner-full':'partner-manage',{...(workspace?{orgId:workspace}:{}),...(partner[2]?{detailId:partner[2]}:{}),...(invitation?{recordId:invitation}:{})});}
  const network=/^\/partners\/connections(?:\/(new|[0-9a-f-]{36}))?$/.exec(path);if(network){const workspace=q.get('workspace'),target=q.get('target');if(network[1]&&network[1]!=='new'&&!uuid.test(network[1])||workspace&&!uuid.test(workspace)||target&&!uuid.test(target)||[...q.keys()].some(k=>!['workspace','target'].includes(k)||q.getAll(k).length!==1))return {kind:'not-found'};return view('network-connections',{detailId:network[1],...workspace?{orgId:workspace}:{},...target?{recordId:target}:{}});}
  const concern=/^\/(partners|admin)\/review-cases(?:\/(new|[0-9a-f-]{36}))?$/.exec(path);if(concern){const keys=[...q.keys()];if(concern[2]&&concern[2]!=='new'&&!uuid.test(concern[2])||concern[1]==='admin'&&(q.size>0||concern[2]==='new')||q.size>0&&(concern[2]!=='new'||keys.length!==1||!['connection','organization','application'].includes(keys[0])||q.getAll(keys[0]).length!==1||!uuid.test(q.get(keys[0])||'')))return {kind:'not-found'};return view(concern[1]==='admin'?'network-case-admin':'network-cases',{detailId:concern[2],...q.size?{recordId:q.get(keys[0])!,networkContext:keys[0].toUpperCase() as ViewRoute['networkContext']}:{}});}
  if(path==='/partners/notifications')return q.size?{kind:'not-found'}:view('network-notifications');
  const campaign=/^\/admin\/partner-publication-campaigns(?:\/([0-9a-f-]{36}))?$/.exec(path);if(campaign)return q.size===0&&(!campaign[1]||uuid.test(campaign[1]))?view('partner-campaigns',{recordId:campaign[1]}):{kind:'not-found'};
  if(path==='/school/setup'||path==='/school/setup/terms')return view('organization-operations');
  const setupTerm=/^\/school\/setup\/terms\/([0-9a-f-]{36})(\/delegations)?$/.exec(path);
  if(setupTerm)return uuid.test(setupTerm[1])?view('organization-operations',{recordId:setupTerm[1],...(setupTerm[2]?{detailId:'delegations'}:{})}):{kind:'not-found'};
  const memberScope=/^\/organizations\/([0-9a-f-]{36})\/members$/.exec(path);
  if(memberScope)return uuid.test(memberScope[1])?view('organization-operations',{orgId:memberScope[1],detailId:'members'}):{kind:'not-found'};
  if(path==='/onboarding/nominations')return view('organization-nominations');
  if(path==='/onboarding/member-invitations')return view('organization-invitations');
  const member=/^\/onboarding\/member-invitations\/([0-9a-f-]{36})$/.exec(path);
  if(member)return uuid.test(member[1])?{kind:'organization-member',id:member[1]}:{kind:'not-found'};
  const review=/^\/admin\/organization-applications(?:\/([0-9a-f-]{36}))?$/.exec(path);
  if(review)return !review[1]||uuid.test(review[1])?view('organization-review',{recordId:review[1]}):{kind:'not-found'};
  const decision=/^\/admin\/sensitive-decisions(?:\/([0-9a-f-]{36}))?$/.exec(path);
  if(decision)return !decision[1]||uuid.test(decision[1])?view('organization-governance',{recordId:decision[1]}):{kind:'not-found'};
  const lifecycle=/^\/admin\/organizations\/([0-9a-f-]{36})\/lifecycle$/.exec(path);
  if(lifecycle)return uuid.test(lifecycle[1])?view('organization-lifecycle',{orgId:lifecycle[1]}):{kind:'not-found'};
  if(path==='/dang-ky-to-chuc'||path==='/xac-thuc-email-to-chuc')return {kind:'organization-auth',verify:path==='/xac-thuc-email-to-chuc'};
  const application=/^\/onboarding\/applications\/(new|[0-9a-f-]{36})(\/history)?$/.exec(path);
  if(application){if(application[1]!=='new'&&!uuid.test(application[1])||application[1]==='new'&&application[2])return {kind:'not-found'};return view('onboarding',{recordId:application[1],...(application[2]?{detailId:'history'}:{})});}
  if(path==='/')return {kind:'home'};
  if(path==='/dang-nhap' && q.size===1 && q.get('tiep-tuc')==='danh-gia')return {kind:'auth',auth:'login',communityReview:true};
  for(const [auth,p] of Object.entries(authPaths))if(path===p)return {kind:'auth',auth:auth as AuthScreen};
  if(path==='/login')return {kind:'auth',auth:'login'};
  if(path==='/forgot-password')return {kind:'auth',auth:'forgot'};
  if(path==='/ho-so/ky-nang')return view('student-profile'); // The existing profile screen owns skills as well.
  if(path==='/ho-so/nang-luc'){
    if(q.getAll('tab').length>1)return {kind:'not-found'};
    const tab=q.get('tab') || 'du-an',entry=Object.entries(capabilityNames).find(([k,v])=>v===tab || k===tab);
    return entry?view('student-capability',{capabilityTab:entry[0] as CapabilityTab}):{kind:'not-found'};
  }
  const caseMatch=/^\/workspace\/cases\/([^/]+)$/.exec(path);
  if(caseMatch){
    const followup=q.get('followup');
    return uuid.test(caseMatch[1]) && q.getAll('followup').length<=1 && (!followup || ['policy','quality','close'].includes(followup))
      ?view('internship-case',{caseId:caseMatch[1].toLowerCase(),...(followup?{followup:followup as ViewRoute['followup']}:{})}):{kind:'not-found'};
  }
  const portal=/^\/(enterprise|school)\/([^/]+)$/.exec(path);
  if(portal && pagesFor(portal[1] as 'enterprise'|'school').some(p=>p.id===portal[2])){
    const options:Omit<ViewRoute,'kind'|'screen'>={};
    for(const k of scopeKeys){
      const alias=k in compactKeys?compactKeys[k as keyof typeof compactKeys]:null;
      if(q.getAll(k).length+(alias?q.getAll(alias).length:0)>1)return {kind:'not-found'};
      const encoded=alias?q.get(alias):null,value=encoded!==null?expandId(encoded):q.get(k);
      if(encoded!==null&&!value||value!==null&&!opaqueId.test(value))return {kind:'not-found'};
      if(value)options[k]=value;
    }
    if (portal[2] === 'notifications' && q.has('tab')) {
      if (q.getAll('tab').length !== 1 || q.get('tab') !== 'network') return {kind:'not-found'};
      options.notificationTab = 'network';
    }
    return view(portal[1]==='school'?'school':'demands',{...options,portalPage:portal[2] as PortalPage});
  }
  const internship=/^\/workspace\/internship\/([^/]+)$/.exec(path);
  if(internship && sections.includes(internship[1] as HrSection))return view('internship',{section:internship[1] as HrSection});
  const detail=/^\/(co-hoi|loi-moi|nguyen-vong)(?:\/([^/]+))?$/.exec(path);
  if(detail){
    if(detail[2] && !uuid.test(detail[2]))return {kind:'not-found'};
    return view(detail[1]==='co-hoi'?'student-opportunities':'student-invitations',{
      ...(detail[2]?{detailId:detail[2].toLowerCase()}:{}),...(detail[1]!=='co-hoi'?{studentTab:detail[1]==='nguyen-vong'?'preferences':'invitations'}:{}),
    });
  }
  if(path==='/freelance'){const id=q.get('recordId'),type=q.get('resourceType');return [...q.keys()].some(k=>!['recordId','resourceType'].includes(k)||q.getAll(k).length!==1)||id&&!uuid.test(id)||type&&!['PROJECT','APPLICATION','OFFER','AGREEMENT'].includes(type)||type&&!id?{kind:'not-found'}:view('freelance',{...(id?{recordId:id}:{}),...(type?{resourceType:type as ViewRoute['resourceType']}:{})});}
  if(path==='/trao-doi'){const type=q.get('ownerType'),id=q.get('ownerId');return q.size!==2||[...q.keys()].some(k=>!['ownerType','ownerId'].includes(k)||q.getAll(k).length!==1)||!type||!['GROUP','SCREENING_CASE','FREELANCE_AGREEMENT','FREELANCE_APPLICATION'].includes(type)||!id||!uuid.test(id)?{kind:'not-found'}:view('conversation',{ownerType:type as ViewRoute['ownerType'],ownerId:id});}
  if(path==='/tuyen-chon'){
    const id=q.get('recordId'),cooperation=q.get('cooperationId'),plan=q.get('planId');
    return [...q.keys()].some(k=>!['recordId','cooperationId','planId'].includes(k)||q.getAll(k).length!==1)
      ||id!==null&&!uuid.test(id)||cooperation!==null&&!uuid.test(cooperation)||plan!==null&&!uuid.test(plan)||id&&cooperation||plan&&!cooperation?{kind:'not-found'}
      :view('screening',cooperation?{cooperationId:cooperation,...(plan?{planId:plan}:{})}:id?{recordId:id}:{});
  }
  const entry=Object.entries(screenPaths).find(([,p])=>p===path);
  return entry?view(entry[0]):{kind:'not-found'};
}
