import {createContext,useCallback,useContext,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {canLeaveDemand} from '../modules/cooperation/navigation';
import {readRoute,routeHref,type AppRoute} from './routes';
const key='__utbridora_route_v1';
type Entry={route:AppRoute;href:string;position:number;slot:number};
type Options={replace?:boolean;guard?:boolean;preserveMeeting?:boolean};
type MeetingPage={entry:Entry;float:()=>void};
type Router={route:AppRoute;go:(route:AppRoute,options?:Options)=>boolean;holdMeetingTab:(float:()=>void)=>()=>void;
  pageSlot:number;meetingSlot?:number;returnToMeeting:()=>boolean};
const Context=createContext<Router|null>(null);
const WorkspacePageVisible=createContext(true);
function position(state:unknown):number|null {
  const n=state && typeof state==='object'?(state as Record<string,unknown>)[key]:null;
  return typeof n==='number' && Number.isSafeInteger(n) && n>=0?n:null;
}
const stateAt=(n:number)=>({...((history.state && typeof history.state==='object')?history.state:{}),[key]:n});
function current():Entry {
  const route=readRoute(location.pathname,location.search,location.hash);
  return {route,href:route.kind==='not-found'?location.pathname+location.search:routeHref(route),position:position(history.state) ?? 0,slot:0};
}
/** URL is the navigation source of truth; route state never contains an authentication token. */
export function BrowserRouting({children}:{children:ReactNode}) {
  const [entry,setEntry]=useState(current),active=useRef(entry),restoring=useRef(false);
  const meeting=useRef<MeetingPage|null>(null);
  const [meetingSlot,setMeetingSlot]=useState<number>();
  const holdMeetingTab=useCallback((float:()=>void)=>{
    if(meeting.current || active.current.route.kind!=='workspace')return ()=>{};
    const page={entry:active.current,float};
    meeting.current=page;setMeetingSlot(page.entry.slot);
    return ()=>{if(meeting.current===page){meeting.current=null;setMeetingSlot(undefined);}};
  },[]);
  function nextSlot(previous:Entry,next:Entry){
    const held=meeting.current;
    if(!held || next.route.kind!=='workspace')return previous.slot;
    if(next.href===held.entry.href)return held.entry.slot;
    return 1-held.entry.slot;
  }
  useLayoutEffect(()=>{
    history.replaceState(stateAt(active.current.position),'',active.current.href);
    const pop=()=>{
      const previous=active.current,next=current();
      if(restoring.current){
        const delta=previous.position-next.position;
        if(delta)history.go(delta);else restoring.current=false;
        return;
      }
      if(next.href===previous.href)return;
      const leavingMeeting=meeting.current?.entry.href===previous.href && next.route.kind==='workspace';
      if(!leavingMeeting && !canLeaveDemand()){
        const delta=previous.position-next.position;
        if(delta){restoring.current=true;history.go(delta);}
        else history.replaceState(stateAt(previous.position),'',previous.href);
        return;
      }
      if(leavingMeeting)meeting.current?.float();
      next.slot=nextSlot(previous,next);active.current=next;
      history.replaceState(stateAt(next.position),'',next.href);setEntry(next);
    };
    window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);
  },[]);
  const go=useCallback((route:AppRoute,{replace=false,guard=true,preserveMeeting=false}:Options={})=>{
    if(restoring.current)return false;
    const href=routeHref(route),previous=active.current;
    if(href===previous.href)return true;
    const leavingMeeting=preserveMeeting && meeting.current?.entry.href===previous.href && route.kind==='workspace';
    if(guard && !leavingMeeting && !canLeaveDemand())return false;
    const url=new URL(href,location.origin);
    const next={route:readRoute(url.pathname,url.search,url.hash),href,position:previous.position+(replace?0:1),slot:previous.slot};
    if(leavingMeeting)meeting.current?.float();
    next.slot=nextSlot(previous,next);
    history[replace?'replaceState':'pushState'](stateAt(next.position),'',href);
    active.current=next;setEntry(next);return true;
  },[]);
  useLayoutEffect(()=>{
    const click=(event:MouseEvent)=>{
      if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
      const link=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[href]'):null;
      if(!link || link.hasAttribute('download') || link.target && link.target!=='_self')return;
      const url=new URL(link.href,location.href);
      if(url.origin!==location.origin)return;
      const target=readRoute(url.pathname,url.search,url.hash);
      if(url.hash&&!(target.kind==='workspace'&&target.notificationFocusId))return; // Mail-token fragments and skip links keep native behavior.
      if(target.kind==='not-found')return; // Asset/API/download URLs are not application routes.
      event.preventDefault();go(target,{preserveMeeting:true});
    };
    document.addEventListener('click',click);return()=>document.removeEventListener('click',click);
  },[go]);
  const returnToMeeting=useCallback(()=>meeting.current ? go(meeting.current.entry.route,{preserveMeeting:true}) : false,[go]);
  return <Context.Provider value={{route:entry.route,go,holdMeetingTab,pageSlot:entry.slot,meetingSlot,returnToMeeting}}>{children}</Context.Provider>;
}

/** Keep the meeting's page mounted while the current route renders in the other slot. */
export function WorkspaceRouteContent({children}:{children:ReactNode}) {
  const router=useBrowserRouting();
  const active=router?.pageSlot ?? 0,held=router?.meetingSlot;
  const pages=useRef(new Map<number,ReactNode>());
  useLayoutEffect(()=>{
    pages.current.set(active,children);
    if(held===undefined)pages.current.delete(1-active);
  },[active,children,held]);
  return <>{[0,1].filter(slot=>slot===active || slot===held).map(slot=><WorkspacePageVisible.Provider key={slot} value={slot===active}>
    <div className="workspace-route-content" hidden={slot!==active}>{slot===active?children:pages.current.get(slot)}</div>
  </WorkspacePageVisible.Provider>)}</>;
}
export const useWorkspacePageVisible=()=>useContext(WorkspacePageVisible);
/** Components rendered in isolated test fixtures keep their existing local navigation. */
export const useBrowserRouting=()=>useContext(Context);
export function useViewRouting(screen:string) {
  const router=useBrowserRouting();
  return router?.route.kind==='workspace' && router.route.screen===screen?{route:router.route,go:router.go}:null;
}
