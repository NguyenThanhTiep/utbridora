import {readRoute,view,type ViewRoute} from '../routing/routes';
import {screens,type ScreenId} from './catalog';
import {childDestinations,groupTitles,placements,type Audience,type Placement} from './placements';
import {portalDestination} from './transitions';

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
  organization:'Tài khoản và tiện ích',
};
const groupOrder:Record<Audience,readonly string[]>={
  personal:['opportunities','partners','organization'],student:['overview','profile','opportunities','internship','partners','organization','catalogue'],
  school:['overview','students','opportunities','partners','internship','reports','organization','catalogue'],
  enterprise:['overview','opportunities','partners','internship','reports','organization','catalogue'],
  admin:['overview','accounts','organization','review','opportunities','audit','catalogue','partners'],
};

/**
 * Phase-4 renderers consume this model. Entry hints only bound the candidates;
 * workspace API adapters must provide current-scope facts for business entries.
 * A visible `entry` is NOT permission to mutate. Existing action/backend guards stay.
 */
export function buildNavigation({viewerId,context,entryIds,facts={},currentRoute}:{
  viewerId:string;context:NavigationContext;entryIds:readonly string[];
  facts?:Readonly<Record<string,NavigationFact|undefined>>;currentRoute?:ViewRoute;
}) {
  const allowed=new Set(entryIds),key=navigationContextKey(viewerId,context);
  const workspace=facts.internship?.contextKey===key?facts.internship:undefined;
  const candidates=[
    ...screens.filter(s=>allowed.has(s.id)).map(s=>({id:s.id,screen:s.id,title:s.title,
      route:placements[s.id].surface==='detail'?null:view(s.id),placement:s.id==='network-cases'&&context.audience==='personal'
        ?{...placements[s.id],audiences:['personal'] as const,surface:'personal' as const}:placements[s.id]})),
    ...childDestinations.filter(c=>allowed.has(c.screen)).flatMap(c=>{
      const url=new URL(c.href,'https://navigation.invalid'),route=readRoute(url.pathname,url.search);
      if(route.kind!=='workspace')return [];
      let target:ViewRoute|null=route;
      if(route.screen==='school'||route.screen==='demands'){
        const source=currentRoute?.screen==='school'||currentRoute?.screen==='demands'
          ?currentRoute:view(route.screen,{orgId:context.orgId,schoolId:context.schoolId,termId:context.termId});
        target=portalDestination(source,route.screen,route.portalPage??'overview');
      }
      return [{id:c.id,screen:c.screen,title:c.title,route:target,placement:c.placement}];
    }),
  ];
  const nodes:NavigationNode[]=candidates.filter(c=>c.placement.audiences.includes(context.audience))
    // Keep a route to the workspace selector/explanation before an assignment is selected.
    .filter(c=>c.id!=='internship:overview'||!workspace||workspace.status==='entry')
    .filter(c=>context.internshipKind!=='MENTOR'||!c.id.startsWith('internship:')||c.id==='internship:overview').map(c=>{
    const fact=facts[c.id]??facts[c.screen],current=fact?.contextKey===key?fact:undefined;
    // Personal access is not contingent on holding an organization mandate.
    const personal=personalScreens.has(c.screen);
    const placement:Placement=['school','enterprise'].includes(context.audience)&&c.screen==='network-cases'?{...c.placement,surface:'sidebar'}
      :c.id==='internship'&&workspace&&workspace.status!=='entry'?{...c.placement,surface:'sidebar'}:c.placement;
    // Preserve the module's function names; authority only controls availability.
    const title=c.id==='internship:overview'&&context.internshipKind==='MENTOR'?'Nhóm được giao':c.title;
    return {...c,title,placement,status:current?.status??(personal?'entry':'loading'),source:current?.source??null};
  });
  const sidebar=nodes.filter(n=>n.placement.surface==='sidebar'&&n.status!=='unavailable');
  const groups:NavigationGroup[]=groupOrder[context.audience].flatMap(id=>{
    const items=sidebar.filter(n=>n.placement.group===id)
      .sort((a,b)=>Number(b.id.startsWith('internship:'))-Number(a.id.startsWith('internship:')));
    return items.length?[{id,title:id==='overview'?items[0].title:context.audience==='school'?(schoolGroupTitles[id]??groupTitles[id]??id):context.audience==='enterprise'&&id==='opportunities'?'Nhu cầu thực tập':groupTitles[id]??id,items}]:[];
  });
  return {
    contextKey:key,groups,
    personal:nodes.filter(n=>n.placement.surface==='personal'&&n.status!=='unavailable'),
    notifications:nodes.filter(n=>n.placement.surface==='notifications'&&n.status!=='unavailable'),
    // Tabs and detail routes remain module-owned; they are never a generic sidebar dump.
    contextual:nodes.filter(n=>['detail','tab','container'].includes(n.placement.surface)),
  };
}
