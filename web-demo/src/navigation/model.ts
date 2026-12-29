import {readRoute,view,type ViewRoute} from '../routing/routes';
import {screens,type ScreenId} from './catalog';
import {childDestinations,groupTitles,placements,type Audience,type Placement} from './placements';
import {portalDestination} from './transitions';
import {schoolSidebarOrder,schoolSupplementaryIds} from './schoolMenu';
import {enterpriseSidebarOrder,enterprisePlacement,enterpriseEntryTitle,enterpriseGroupTitle} from './enterpriseMenu';

export type NavigationContext={
  audience:Audience;orgId?:string;schoolId?:string;termId?:string;assignmentId?:string;
  /** Presentation of an already validated assignment; never inferred from ENTERPRISE. */
  internshipKind?:'HR'|'MENTOR';
};
export type EntryStatus='loading'|'error'|'choose-scope'|'no-scope'|'unavailable'|'entry';
export type NavigationFact={
  status:EntryStatus;contextKey:string;source:string;
};
export type NavigationNode={
  id:string;screen:ScreenId;title:string;route:ViewRoute|null;placement:Placement;
  status:EntryStatus;source:string|null;
};
export type NavigationGroup={id:string;title:string;items:NavigationNode[]};

/** In-memory identity for a single viewer + selected scope. Never persist tokens. */
export function navigationContextKey(viewerId:string,context:NavigationContext):string {
  return JSON.stringify([viewerId,context.audience,context.orgId??null,context.schoolId??null,
    context.termId??null,context.assignmentId??null,context.internshipKind??null]);
}

/** A route only supplies scope hints. It cannot establish assignment or membership. */
export function routeContext(route:ViewRoute,audience:Audience):NavigationContext {
  if((audience==='school'&&route.screen==='school')||(audience==='enterprise'&&route.screen==='demands'))
    return {audience,orgId:route.orgId,schoolId:route.schoolId,termId:route.termId};
  return {audience};
}

const personalScreens=new Set<ScreenId>(['account','onboarding','organization-nominations','organization-invitations','mentor-invitations']);
const schoolGroupTitles:Readonly<Record<string,string>>={
  partners:'Doanh nghiệp đối tác',
  internship:'Đợt thực tập',
  opportunities:'Tuyển chọn',
};
const groupOrder:Record<Audience,readonly string[]>={
  personal:['opportunities','partners','organization'],student:['overview','profile','opportunities','internship','partners','organization','catalogue'],
  school:Object.keys(schoolSidebarOrder),
  enterprise:['overview','partners','opportunities','internship'],
  admin:['overview','accounts','organization','review','opportunities','audit','catalogue','partners'],
};

/**
 * Phase-4 renderers consume this model. Entry hints only bound the candidates;
 * workspace API adapters must provide current-scope facts for business entries.
 * A visible `entry` is NOT permission to mutate. Existing action/backend guards stay.
 */
export function buildNavigation({viewerId,context,entryIds,facts={},currentRoute,enterpriseDisplayKind}:{
  viewerId:string;context:NavigationContext;entryIds:readonly string[];
  facts?:Readonly<Record<string,NavigationFact|undefined>>;currentRoute?:ViewRoute;enterpriseDisplayKind?:'HR'|'MENTOR';
}) {
  const allowed=new Set(entryIds),key=navigationContextKey(viewerId,context),kind=enterpriseDisplayKind??context.internshipKind;
  const workspace=facts.internship?.contextKey===key?facts.internship:undefined;
  const candidates=[
    ...screens.filter(s=>allowed.has(s.id)).map(s=>({id:s.id,screen:s.id,title:s.title,
      route:placements[s.id].surface==='detail'?null:view(s.id),placement:s.id==='network-cases'&&context.audience==='personal'
        ?{...placements[s.id],audiences:['personal'] as const,surface:'personal' as const}:placements[s.id]})),
    ...childDestinations.filter(c=>allowed.has(c.screen)).flatMap(c=>{
      const url=new URL(c.href,'https://navigation.invalid'),route=readRoute(url.pathname,url.search);
      if(route.kind!=='workspace')return [];
      const target=route.screen==='school'||route.screen==='demands'
        ?portalDestination(currentRoute??view(route.screen,{orgId:context.orgId,schoolId:context.schoolId,termId:context.termId}),route.screen,route.portalPage??'overview'):route;
      return [{id:c.id,screen:c.screen,title:c.title,route:target,placement:c.placement}];
    }),
  ];
  const nodes:NavigationNode[]=candidates.filter(c=>c.placement.audiences.includes(context.audience))
    // Remove the secondary standalone aggregate menu; keep its protected route/API.
    .filter(c=>c.id!=='enterprise:statistics')
    // Student sidebar focuses on profile, opportunities and internship. Direct routes remain guarded by their modules.
    .filter(c=>context.audience!=='student'||!['partner-discovery','taxonomy'].includes(c.screen))
    // Presentation only: business workspaces retain their direct routes and server guards.
    .filter(c=>context.audience!=='admin'||!['screening','freelance'].includes(c.screen))
    // Keep a route to the workspace selector/explanation before an assignment is selected.
    .filter(c=>c.id!=='internship:overview'||!workspace||(workspace.status==='entry'||!!kind&&workspace.status==='choose-scope'))
    .filter(c=>kind!=='MENTOR'||!c.id.startsWith('internship:')||c.id==='internship:overview').map(c=>{
    const fact=facts[c.id]??facts[c.screen],current=fact?.contextKey===key?fact:undefined;
    // Personal access is not contingent on holding an organization mandate.
    const personal=personalScreens.has(c.screen);
    let placement:Placement=context.audience==='student'&&c.id==='permission-management'?{...c.placement,surface:'personal'}
      :context.audience==='school'&&schoolSupplementaryIds.has(c.id)?{...c.placement,surface:'supplementary'}
      :context.audience==='admin'&&['taxonomy','partner-discovery'].includes(c.screen)?{...c.placement,surface:'supplementary'}
      :context.audience==='admin'&&c.screen==='matching-statistics'?{...c.placement,surface:'tab'}
      :['school','enterprise'].includes(context.audience)&&c.screen==='network-cases'?{...c.placement,surface:'sidebar'}
      :c.id==='internship'&&workspace&&workspace.status!=='entry'?{...c.placement,surface:'sidebar'}:c.placement;
    if(context.audience==='enterprise')placement=enterprisePlacement(c.id,placement,kind,workspace?.status);
    const title=context.audience==='student'&&c.id==='permission-management'?'Quyền truy cập của tôi':context.audience==='enterprise'?(enterpriseEntryTitle(c.id,kind)??c.title):c.title;
    return {...c,title,placement,status:current?.status??(personal?'entry':'loading'),source:current?.source??null};
  });
  const sidebar=nodes.filter(n=>n.placement.surface==='sidebar'&&n.status!=='unavailable');
  const enterpriseOrder=enterpriseSidebarOrder(kind);
  const groups:NavigationGroup[]=(context.audience==='enterprise'?Object.keys(enterpriseOrder):groupOrder[context.audience]).flatMap(id=>{
    const items=sidebar.filter(n=>n.placement.group===id)
      .sort((a,b)=>{
        if(context.audience==='school'||context.audience==='enterprise'){
          const order=(context.audience==='school'?schoolSidebarOrder:enterpriseOrder)[id]??[];
          const rank=(node:NavigationNode)=>{const index=order.indexOf(node.id);return index<0?order.length:index;};
          return rank(a)-rank(b);
        }
        // Students follow their own internship flow first; the evaluation page closes the group.
        if(context.audience==='student'&&id==='internship')return Number(a.id==='evaluations')-Number(b.id==='evaluations');
        return Number(b.id.startsWith('internship:'))-Number(a.id.startsWith('internship:'));
      });
    return items.length?[{id,title:id==='overview'?items[0].title:context.audience==='admin'&&id==='audit'?'Nhật ký hệ thống':context.audience==='school'?(schoolGroupTitles[id]??groupTitles[id]??id):context.audience==='enterprise'?(enterpriseGroupTitle(id,kind)??groupTitles[id]??id):groupTitles[id]??id,items}]:[];
  });
  return {
    contextKey:key,groups,
    personal:nodes.filter(n=>n.placement.surface==='personal'&&n.status!=='unavailable'),
    supplementary:nodes.filter(n=>n.placement.surface==='supplementary'&&n.status!=='unavailable'),
    notifications:nodes.filter(n=>n.placement.surface==='notifications'&&n.status!=='unavailable'),
    // Tabs and detail routes remain module-owned; they are never a generic sidebar dump.
    contextual:nodes.filter(n=>['detail','tab','container'].includes(n.placement.surface)),
  };
}
