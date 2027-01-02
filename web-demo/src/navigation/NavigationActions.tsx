import {NotificationHub,useNotificationCenter} from '../modules/notifications/NotificationHub';
import {useEffect,useRef,useState} from 'react';
import {RoleAccountMenu} from '../RoleAccountMenu';
import {Icon} from '../components';
import type {Me} from '../api';
import type {AcademicIdentity} from '../modules/student/api';
import type {ViewRoute} from '../routing/routes';
import {useBrowserRouting} from '../routing/BrowserRouting';
import {audienceLabels} from './authority';
import type {useNavigation} from './useNavigation';
import {enterpriseAccountSections} from './enterpriseMenu';
import {nodeActive} from './WorkspaceNavigation';
import {schoolAccountSections} from './schoolMenu';
import {useWorkspaceNotifications,WorkspaceNotificationInbox} from '../modules/collaboration/WorkspaceNotificationInbox';

export function NavigationActions({navigation,me,studentIdentity,go,logout,busy,changePassword,workflowUnread}:{navigation:ReturnType<typeof useNavigation>;me:Me;studentIdentity?:AcademicIdentity|null;go:(route:ViewRoute)=>void;logout:()=>void;busy:boolean;changePassword?:()=>void;workflowUnread?:number}){
  const center=useNotificationCenter(me.userId);
  const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const route=useBrowserRouting()?.route;
  const showWorkspaceInbox = center !== null && !center.enabled && (navigation.audience === 'student' || navigation.audience === 'enterprise');
  const inbox = useWorkspaceNotifications(showWorkspaceInbox);
  const unread = (showWorkspaceInbox ? inbox.unread : 0) + (workflowUnread ?? 0);
  useEffect(()=>{
    const pointer=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&open){setOpen(false);trigger.current?.focus();}};
    document.addEventListener('pointerdown',pointer);document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',pointer);document.removeEventListener('keydown',key);};
  },[open]);
  useEffect(()=>setOpen(false),[navigation.model.contextKey,route]);
  const label=audienceLabels[navigation.audience],kind=navigation.displayKind;
  const badge=kind==='MENTOR'?'MT':kind==='HR'?'HR':({personal:'CN',student:'SV',school:'NT',enterprise:'DN',admin:'QT'})[navigation.audience];
  const personal=navigation.model.personal.filter(n=>n.screen!=='account'&&n.route);
  const extra=navigation.model.supplementary.filter(n=>n.route);
  // Organization workflows remain in Account's existing personal links, without duplicate student shortcuts.
  const menuPersonal=navigation.audience==='student'?personal.filter(n=>n.id==='permission-management'):personal;
  const extraItem=(n:typeof extra[number])=>({id:n.id,label:navigation.audience==='enterprise'&&kind&&n.id==='enterprise:overview'?'Khu vực doanh nghiệp':n.title,
    hint:n.status==='no-scope'&&n.screen==='partner-discovery'?'Cần xác thực email':n.status==='no-scope'?'Chưa có phân công':n.status==='choose-scope'?'Chọn phạm vi':n.status==='loading'?'Đang kiểm tra quyền…':n.status==='error'?'Chưa tải được phạm vi':undefined,
    disabled:['loading','error'].includes(n.status),current:route?.kind==='workspace'&&nodeActive(n,route),onClick:()=>{if(navigation.audience==='enterprise'&&kind&&n.id==='enterprise:overview')navigation.openEnterprisePortal();else if(n.route)go(n.route);}});
  const accountSections=navigation.audience==='school'?schoolAccountSections:navigation.audience==='enterprise'?enterpriseAccountSections:null;
  const sections=(navigation.audience==='student'?[{id:'student-help',label:'Trợ giúp',items:personal.filter(n=>n.id==='network-cases').map(extraItem)}]:accountSections?accountSections.map(section=>({
    id:section.id,label:section.label,items:section.ids.flatMap(id=>{
      const node=[...extra,...personal].find(n=>n.id===id);
      return node?[extraItem(node)]:[];
    }),
  })):[
    {id:'admin-extra',label:'Quản trị bổ sung',items:extra.filter(n=>n.screen!=='partner-discovery').map(extraItem)},
    {id:'discovery-shortcuts',label:'Lối tắt',items:extra.filter(n=>n.screen==='partner-discovery').map(extraItem)},
  ]).filter(section=>section.items.length>0);
  if(navigation.audience==='enterprise'){
    const mapped=new Set<string>(enterpriseAccountSections.flatMap(section=>[...section.ids]));
    const others=extra.filter(n=>!mapped.has(n.id)&&n.id!=='internship');
    if(others.length)sections.push({id:'enterprise-other',label:'Chức năng khác được cấp quyền',items:others.map(extraItem)});
    const scope=extra.find(n=>n.id==='internship');
    if(scope)sections.push({id:'enterprise-scope',label:'Phân công và phạm vi',items:[extraItem({...scope,title:scope.status==='no-scope'?'Kiểm tra phân công':'Chọn phân công HR / Mentor'})]});
    else if(navigation.assignments.length)sections.push({id:'enterprise-scope',label:'Phân công và phạm vi',items:[{id:'enterprise-change-assignment',label:'Chọn phân công HR / Mentor',hint:undefined,disabled:false,current:false,onClick:()=>go({kind:'workspace',screen:'internship',section:'overview'})}]});
  }
  const business=navigation.available.filter(a=>a!=='personal');
  const identity=navigation.audience==='student' && studentIdentity?.studentUserId===me.userId?studentIdentity:null;
  return <div className="navigation-actions">
    {center?.enabled?<NotificationHub key={me.userId} userId={me.userId} disabled={busy}/>:<div className="navigation-channels" ref={root}>
      <button type="button" className="navigation-notifications" ref={trigger} aria-label="Mở thông báo" aria-expanded={open} onClick={()=>{
        const next=!open;setOpen(next);
        if(next&&showWorkspaceInbox)void inbox.load();
        if(next&&workflowUnread!==undefined)window.dispatchEvent(new Event('cooperation-data-updated'));
      }}>
        <Icon name="bell" size={18}/><span className="navigation-notifications-label">Thông báo</span>
        {unread > 0 && <span className="nav-notif-badge" aria-label={`${unread} thông báo chưa đọc`}>{unread > 99 ? '99+' : unread}</span>}
      </button>
      <div className="navigation-channel-panel" role="region" aria-label="Trung tâm thông báo" hidden={!open}>
        {workflowUnread!==undefined && <div className="nav-workflow-notifications" />}
        {open && showWorkspaceInbox && <WorkspaceNotificationInbox items={inbox.items} unread={inbox.unread} cursor={inbox.cursor} busy={inbox.busy} error={inbox.error}
          onReload={()=>void inbox.load(undefined,true)} onOlder={()=>void inbox.older()} onMarkRead={item=>void inbox.markRead(item)}
          onOpenItem={item=>{
            if(!item.readAt) void inbox.markRead(item);
            setOpen(false);
            try { sessionStorage.setItem('utbridora:open-meetings', '1'); } catch {}
            window.dispatchEvent(new Event('utbridora:open-meetings'));
            if (navigation.audience === 'student') go({ kind: 'workspace', screen: 'student-tasks' });
            else if (navigation.audience === 'enterprise') go({ kind: 'workspace', screen: 'internship', section: 'groups' });
          }} />}
        {open && navigation.model.notifications.length > 0 && <div className="nav-channel-links">
          <strong className="nav-channel-section-title">{showWorkspaceInbox ? 'Kênh thông báo khác' : 'Thông báo theo kênh'}</strong>
          {navigation.model.notifications.map(n=><button type="button" className="nav-channel-link-btn" key={n.id} disabled={!n.route||['loading','error'].includes(n.status)} onClick={()=>{if(n.route){setOpen(false);go(n.route);}}}>{n.title}<small>{n.screen==='network-notifications'?'Mạng lưới · trạng thái đọc riêng':'Theo không gian và phạm vi nghiệp vụ'}</small></button>)}
        </div>}
      </div>
    </div>}
    <RoleAccountMenu badge={badge} label={kind?label+' · '+(kind==='MENTOR'?'Mentor':'HR'):label} kicker="KHÔNG GIAN CÁ NHÂN" title={identity?.fullName || me.displayName} subtitle={identity?'MSSV: '+identity.studentCode:undefined} email={me.email} variant="topbar"
      onAccount={()=>go({kind:'workspace',screen:'account'})} onChangePassword={changePassword} onLogout={logout} logoutDisabled={busy}
      workspaces={business.length>1?business.map(a=>({id:a,label:audienceLabels[a],current:a===navigation.audience,onClick:()=>navigation.selectAudience(a)})):[]}
      sections={sections}
      items={['school','enterprise'].includes(navigation.audience)?[]:menuPersonal.map(n=>({id:n.id,label:n.title,disabled:['loading','error'].includes(n.status),onClick:()=>{if(n.route)go(n.route);}}))}/>
  </div>;
}
