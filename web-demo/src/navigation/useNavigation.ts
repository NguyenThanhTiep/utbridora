import {useCallback,useEffect,useMemo,useState} from 'react';
import {api,ApiError,SessionPausedError,type Grant,type Me} from '../api';
import type {ContextAssignment} from '../modules/internship/types';
import type {ManagementScope} from '../modules/internship/management/read';
import {usableAssignments} from '../modules/internship/access';
import type {ViewRoute} from '../routing/routes';
import {entryScreens} from './entryPoints';
import {buildNavigation,routeContext} from './model';
import {availableAudiences,chooseAudience,navigationFacts,audienceHome,type Mandate,type Source,type SchoolScope,type SchoolCapability} from './authority';
import type {Audience} from './placements';
import {enterpriseScopeMatches,uniformEnterpriseKind} from './enterpriseMenu';
import {readWorkingAssignment,rememberWorkingAssignment} from '../modules/internship/workingAssignment';

export async function readNavigationPages<T>(url:string,signal:AbortSignal):Promise<T[]> {
  const read=(page:number)=>api<{content:T[];totalPages:number}>(url+(url.includes('?')?'&':'?')+new URLSearchParams({page:String(page),size:'100'}),{signal});
  const first=await read(0);
  if(!Array.isArray(first.content)||!Number.isSafeInteger(first.totalPages)||first.totalPages<0||first.totalPages>1000)throw Error('Invalid navigation scope response');
  const rows=[...first.content];
  for(let page=1;page<first.totalPages;page++){
    if(signal.aborted)throw new DOMException('Aborted','AbortError');
    const next=await read(page);if(!Array.isArray(next.content))throw Error('Invalid navigation scope page');rows.push(...next.content);
  }
  return rows;
}
function useSource<T>(url:string|null,viewer:string,revision:number,paged:boolean,empty:T):Source<T> {
  const key=JSON.stringify([viewer,url]),[state,setState]=useState<{key:string;value:Source<T>}>({key:'',value:{state:'loading'}});
  useEffect(()=>{
    const c=new AbortController();setState(old=>old.key===key?old:{key,value:{state:'loading'}});
    if(url&&viewer)void(paged?readNavigationPages<unknown>(url,c.signal):api<T>(url,{signal:c.signal})).then(data=>{
      if(Array.isArray(empty)&&!Array.isArray(data))throw Error('Invalid navigation scope response');
      if(!c.signal.aborted)setState(old=>old.key===key&&old.value.state==='ready'&&JSON.stringify(old.value.data)===JSON.stringify(data)?old:{key,value:{state:'ready',data:data as T}});
    }).catch(error=>{if(!c.signal.aborted&&!(error instanceof SessionPausedError))setState({key,value:{state:'error',denied:error instanceof ApiError&&[401,403,404].includes(error.status),message:error instanceof ApiError?error.message:'Không tải được phạm vi điều hướng. Hãy thử lại.'}});});
    return()=>c.abort();
  },[key,revision]);
  if(!url||!viewer)return {state:'ready',data:empty};
  return state.key===key?state.value:{state:'loading'};
}
/** No persisted role/scope, cookies or tokens; every viewer/space/refresh invalidates requests. */
export function useNavigation(me:Me|null,grants:Grant[],route:ViewRoute,go:(route:ViewRoute)=>boolean){
  const viewer=me?.userId??'',available=availableAudiences(me,grants);
  const [choice,setChoice]=useState<{viewer:string;audience:Audience}|null>(null);
  const audience=chooseAudience(route,available,choice?.viewer===viewer?choice.audience:undefined);
  useEffect(()=>{if(viewer)setChoice({viewer,audience});else setChoice(null);},[viewer,audience]);
  const [revision,setRevision]=useState(0),[now,setNow]=useState(Date.now),[assignmentChoice,setAssignmentChoice]=useState<{viewer:string;id:string}|null>(null);
  const has=(p:string)=>grants.some(g=>g.permissions.includes(p));
  const mandates=useSource<Mandate[]>('/organization-mandates',viewer,revision,true,[]);
  const eligibility=useSource<{eligible:boolean}>('/partner-discovery/eligibility',viewer,revision,false,{eligible:false});
  const assignments=useSource<ContextAssignment[]>(available.includes('enterprise')?'/t3/context-assignments/me':null,viewer,revision,false,[]);
  const management=useSource<ManagementScope[]>(has('t3:coordinator:confirm')||has('t3:hr:manage')||has('t3:mentors:manage')?'/t3/assignment-management/scopes':null,viewer,revision,true,[]);
  const preferences=useSource<SchoolScope[]>(has('student:preference:school:review')?'/school/preferences/scopes':null,viewer,revision,true,[]);
  const delegationUrl=audience==='admin'&&has('membership:admin:write')?'/admin/school-delegations/scopes':audience==='school'&&has('school:delegation:manage')?'/school/school-delegations/scopes':null;
  const delegations=useSource<SchoolScope[]>(delegationUrl,viewer,revision,true,[]);
  const schoolCapabilities=useSource<SchoolCapability[]>(available.includes('school')?'/auth/me/navigation-school-scopes':null,viewer,revision,false,[]);
  const sources={mandates,eligibility,assignments,management,preferences,delegations,schoolCapabilities};
  useEffect(()=>{
    const dates=[...(assignments.state==='ready'?assignments.data:[]),...(mandates.state==='ready'?mandates.data:[]),...(management.state==='ready'?management.data:[]),...(schoolCapabilities.state==='ready'?schoolCapabilities.data:[])];
    const next=dates.flatMap(d=>[Date.parse(d.validFrom),Date.parse(d.validUntil)]).filter(t=>Number.isFinite(t)&&t>now).sort((a,b)=>a-b)[0];
    if(!next)return;const timer=window.setTimeout(()=>setNow(Date.now()),Math.min(Math.max(0,next-Date.now()+1),2_147_483_647));return()=>clearTimeout(timer);
  },[assignments,mandates,management,schoolCapabilities,now]);
  useEffect(()=>{const focus=()=>{setNow(Date.now());setRevision(n=>n+1);};window.addEventListener('focus',focus);window.addEventListener('session-restored',focus);return()=>{window.removeEventListener('focus',focus);window.removeEventListener('session-restored',focus);};},[]);
  const usable=me&&assignments.state==='ready'?usableAssignments(assignments.data,me,grants,now):[];
  const remembered=useMemo(()=>readWorkingAssignment(viewer),[viewer]);
  // A per-tab presentation preference, never a role, assignment or authority.
  const portalKey='utbridora-enterprise-home:'+viewer;
  const rememberedPortal=useMemo(()=>{try{return !!viewer&&sessionStorage.getItem('utbridora-enterprise-home:'+viewer)==='portal';}catch{return false;}},[viewer]);
  const [portalChoice,setPortalChoice]=useState<{viewer:string;enabled:boolean}|null>(null);
  const explicitPortal=portalChoice?.viewer===viewer?portalChoice.enabled:rememberedPortal;
  const selectedId=assignmentChoice?.viewer===viewer?assignmentChoice.id:remembered;
  const chosen=usable.find(a=>a.id===selectedId)||(selectedId===undefined&&usable.length===1?usable[0]:undefined);
  const routeScope=routeContext(route,audience);
  // School/term filters belong to portal statistics, not the user's working assignment.
  // A different company still cannot inherit this working profile.
  const selected=chosen&&(audience!=='enterprise'||enterpriseScopeMatches(chosen.scope,{orgId:routeScope.orgId}))?chosen:undefined;
  const context={...routeScope,...(audience==='enterprise'&&selected?{assignmentId:selected.id,internshipKind:selected.kind}:{})};
  const profileSourcesReady=[assignments,mandates,management].every(source=>source.state==='ready');
  const scoped=usable.filter(a=>enterpriseScopeMatches(a.scope,{orgId:routeScope.orgId}));
  const primary=mandates.state==='ready'&&mandates.data.some(m=>m.subjectUserId===viewer&&m.kind==='ENTERPRISE_PRIMARY'&&m.state==='ACTIVE'&&m.effective
    &&Date.parse(m.validFrom)<=now&&now<Date.parse(m.validUntil)&&(!routeScope.orgId||m.organizationId===routeScope.orgId));
  const coordinator=management.state==='ready'&&management.data.some(m=>m.mode==='COORDINATOR'&&Date.parse(m.validFrom)<=now&&now<Date.parse(m.validUntil)
    &&(!routeScope.orgId||m.enterpriseOrgId===routeScope.orgId));
  const defaultWorkspace=profileSourcesReady&&!explicitPortal&&!primary&&!coordinator&&scoped.length>0;
  const displayKind=audience==='enterprise'?(selected?.kind??(defaultWorkspace?uniformEnterpriseKind(scoped):undefined)):undefined;
  const enterpriseEntry=explicitPortal?'portal' as const:[assignments,mandates,management].some(source=>source.state==='loading')?'loading' as const
    :[assignments,mandates,management].some(source=>source.state==='error')?'error' as const:defaultWorkspace?'workspace' as const:'portal' as const;
  const facts=me?navigationFacts(me,grants,context,sources,now):{};
  const entryIds=entryScreens(me,grants,route).map(s=>s.id);
  const model=buildNavigation({viewerId:viewer,context,entryIds,facts,currentRoute:route,enterpriseDisplayKind:displayKind});
  const selectAudience=(next:Audience)=>{
    if(!available.includes(next))return;
    if(go(audienceHome(next,entryIds.includes('demands')))){setChoice({viewer,audience:next});setAssignmentChoice(null);}
  };
  const selectAssignment=useCallback((id:string)=>{
    const current=me&&assignments.state==='ready'?usableAssignments(assignments.data,me,grants,Date.now()):[];
    if(!viewer||id&&!current.some(item=>item.id===id))return false;
    setAssignmentChoice(previous=>previous?.viewer===viewer&&previous.id===id?previous:{viewer,id});
    rememberWorkingAssignment(viewer,id);
    if(id){setPortalChoice({viewer,enabled:false});try{sessionStorage.removeItem('utbridora-enterprise-home:'+viewer);}catch{}}
    return true;
  },[viewer,me,grants,assignments]);
  return {model,audience,available,context,sources,displayKind,enterpriseEntry,assignments:usable,selectedAssignmentId:selected?.id??'',
    openEnterprisePortal:()=>{if(audience==='enterprise'&&entryIds.includes('demands')&&go(audienceHome('enterprise',true))){
      setAssignmentChoice({viewer,id:''});rememberWorkingAssignment(viewer,'');setPortalChoice({viewer,enabled:true});
      try{sessionStorage.setItem(portalKey,'portal');}catch{}
    }},
    selectAssignment,
    refresh:()=>{setNow(Date.now());setRevision(n=>n+1);},selectAudience,
    errors:Object.entries(sources).flatMap(([source,value])=>value.state==='error'?[{source,message:value.message,denied:value.denied}]:[])};
}
