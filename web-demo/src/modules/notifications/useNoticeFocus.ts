import {useBrowserRouting} from '../../routing/BrowserRouting';
import {readRoute,type ViewRoute} from '../../routing/routes';

/** Fragments select content only. The existing resource APIs still authorize every read. */
export function useNoticeFocus(kind:NonNullable<ViewRoute['notificationFocus']>){
  const router=useBrowserRouting(),route=router?.route||readRoute(location.pathname,location.search,location.hash);
  return route.kind==='workspace'&&route.notificationFocus===kind?route.notificationFocusId||'':'';
}
