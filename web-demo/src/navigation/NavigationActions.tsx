import {useEffect,useRef,useState} from 'react';
import {RoleAccountMenu} from '../RoleAccountMenu';
import {Icon} from '../components';
import type {Me} from '../api';
import type {ViewRoute} from '../routing/routes';
import {audienceLabels} from './authority';
import type {useNavigation} from './useNavigation';
import {NotificationHub,useNotificationCenter} from '../modules/notifications/NotificationHub';

export function NavigationActions({navigation,me,go,logout,busy,changePassword}:{navigation:ReturnType<typeof useNavigation>;me:Me;go:(route:ViewRoute)=>void;logout:()=>void;busy:boolean;changePassword?:()=>void}){
  const center=useNotificationCenter(me.userId);
  const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const pointer=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&open){setOpen(false);trigger.current?.focus();}};
    document.addEventListener('pointerdown',pointer);document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',pointer);document.removeEventListener('keydown',key);};
  },[open]);
  useEffect(()=>setOpen(false),[navigation.model.contextKey]);
  const label=audienceLabels[navigation.audience],kind=navigation.context.internshipKind;
  const badge=kind==='MENTOR'?'MT':kind==='HR'?'HR':({personal:'CN',student:'SV',school:'NT',enterprise:'DN',admin:'QT'})[navigation.audience];
  const personal=navigation.model.personal.filter(n=>n.screen!=='account'&&n.route);
  const business=navigation.available.filter(a=>a!=='personal');
  return <div className="navigation-actions">
    {center?.enabled?<NotificationHub key={me.userId} userId={me.userId} disabled={busy}/>:<div className="navigation-channels" ref={root}>
      <button type="button" className="navigation-notifications" ref={trigger} aria-label="Mở các kênh thông báo" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Icon name="bell" size={18}/><span>Thông báo</span></button>
      {open&&<div className="navigation-channel-panel" role="region" aria-label="Các kênh thông báo"><strong>Thông báo theo kênh</strong>
        {navigation.model.notifications.map(n=><button type="button" key={n.id} disabled={!n.route||['loading','error'].includes(n.status)} onClick={()=>{if(n.route){setOpen(false);go(n.route);}}}>{n.title}<small>{n.screen==='network-notifications'?'Mạng lưới · trạng thái đọc riêng':'Theo không gian và phạm vi nghiệp vụ'}</small></button>)}
        <p>Giao nhận hồ sơ đăng ký được theo dõi tại hồ sơ tương ứng.</p>
      </div>}
    </div>}
    <RoleAccountMenu badge={badge} label={kind?label+' · '+(kind==='MENTOR'?'Mentor':'HR'):label} kicker="KHÔNG GIAN CÁ NHÂN" title={me.displayName} email={me.email} variant="topbar"
      onAccount={()=>go({kind:'workspace',screen:'account'})} onChangePassword={changePassword} onLogout={logout} logoutDisabled={busy}
      workspaces={business.length>1?business.map(a=>({id:a,label:audienceLabels[a],current:a===navigation.audience,onClick:()=>navigation.selectAudience(a)})):[]}
      items={personal.map(n=>({id:n.id,label:n.title,disabled:['loading','error'].includes(n.status),onClick:()=>{if(n.route)go(n.route);}}))}/>
  </div>;
}
