import {readRoute,routeHref,view,type ViewRoute} from '../routing/routes';
import type {PortalPage} from '../modules/cooperation/portal/navigation';
import {isScreenId} from './catalog';

/** URL parsing remains the single validation boundary. No new query parameters. */
function canonical(route:ViewRoute):ViewRoute|null {
  const url=new URL(routeHref(route),'https://navigation.invalid');
  const parsed=readRoute(url.pathname,url.search,url.hash);
  return parsed.kind==='workspace' && parsed.screen===route.screen?parsed:null;
}

/** A menu jump starts a new workflow, except reselecting the current screen. */
export function screenDestination(current:ViewRoute,next:string):ViewRoute|null {
  if(!isScreenId(next))return null;
  if(next===current.screen)return canonical(current);
  // These are detail routes, never generic links with invented/missing IDs.
  if(next==='internship-case'||next==='organization-lifecycle')return null;
  return canonical(view(next,next==='demands'?{portalPage:'demands'}:{}));
}

/** Preserve only compatible scope within the same portal, never across audiences. */
export function portalDestination(current:ViewRoute,screen:'school'|'demands',page:PortalPage):ViewRoute|null {
  const same=current.screen===screen;
  return canonical(view(screen,{
    portalPage:page,
    ...(same?{orgId:current.orgId,schoolId:current.schoolId,termId:current.termId,
      cooperationId:['proposals','placements'].includes(page)?current.cooperationId:undefined}:{}),
  }));
}

export type PortalScope=Pick<ViewRoute,'orgId'|'schoolId'|'termId'>;
/** Explicit scope changes always discard record/cooperation/proposal/case state. */
export function changePortalScope(current:ViewRoute,scope:PortalScope):ViewRoute|null {
  if(current.screen!=='school'&&current.screen!=='demands')return null;
  return canonical(view(current.screen,{portalPage:current.portalPage,
    orgId:scope.orgId,schoolId:scope.schoolId,termId:scope.termId}));
}
