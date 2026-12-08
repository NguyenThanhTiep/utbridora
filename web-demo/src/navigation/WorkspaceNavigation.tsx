import {useEffect,useState} from 'react';
import {Icon} from '../components';
import {view,type ViewRoute} from '../routing/routes';
import {placements} from './placements';
import {isScreenId} from './catalog';
import type {NavigationGroup,NavigationNode} from './model';
import type {useNavigation} from './useNavigation';
import './navigation.css';

const icons:Record<string,string>={overview:'grid',profile:'user',opportunities:'briefcase',students:'users',partners:'building',internship:'calendar',reports:'activity',organization:'building',accounts:'users',review:'shield',audit:'activity',catalogue:'layers'};
export function nodeActive(node:NavigationNode,route:ViewRoute):boolean {
  if(node.screen!==route.screen||!node.route)return false;
  if(node.screen==='school'||node.screen==='demands')return (node.route.portalPage??'overview')===(route.portalPage??'overview');
  if(node.screen==='internship')return (node.route.section??'overview')===(route.section??'overview');
  return true;
}
export function WorkspaceNavigation({groups,route,collapsed,expand,go}:{groups:NavigationGroup[];route:ViewRoute;collapsed:boolean;expand:()=>void;go:(route:ViewRoute)=>void}){
  const active=groups.find(g=>g.items.some(n=>nodeActive(n,route)))?.id
    ||(isScreenId(route.screen)?placements[route.screen].group:undefined);
  const [open,setOpen]=useState<string|undefined>(active);
  useEffect(()=>{setOpen(active);},[active,route.screen,route.portalPage,route.section]);
  return <div className="workspace-navigation" data-testid="workspace-navigation">
    {groups.map(group=>{
      const current=group.id===active,node=group.items[0],single=group.items.length===1&&group.title===node.title,id='workspace-group-'+group.id;
      return <div key={group.id} className={'workspace-nav-group'+(current?' has-active-child':'')}>
        <button type="button" className={'nav workspace-nav-toggle'+(current?' active':'')} title={group.title}
          aria-current={single&&nodeActive(node,route)?'page':undefined} aria-expanded={single?undefined:!collapsed&&open===group.id}
          aria-controls={single?undefined:id} onClick={()=>{
            if(single){if(node.route&&!['loading','error'].includes(node.status))go(node.route);return;}
            if(collapsed){expand();setOpen(group.id);}else setOpen(previous=>previous===group.id?undefined:group.id);
          }} disabled={single&&['loading','error'].includes(node.status)}>
          <Icon name={icons[group.id]??'layers'}/><span>{group.title}</span>{!single&&<Icon name="chevron-down" size={14}/>}
        </button>
        {!single&&!collapsed&&open===group.id&&<div id={id} className="workspace-nav-children">
          {group.items.map(item=><button type="button" key={item.id} className={'nav workspace-nav-item'+(nodeActive(item,route)?' active':'')}
            aria-current={nodeActive(item,route)?'page':undefined} disabled={!item.route||['loading','error'].includes(item.status)}
            title={item.status==='error'?'Không tải được phạm vi; dùng nút tải lại':item.title} onClick={()=>item.route&&go(item.route)}>
            <span>{item.title}</span>{item.status==='loading'&&<small>Đang tải…</small>}{item.status==='choose-scope'&&<small>Chọn phạm vi</small>}{item.status==='no-scope'&&<small>{item.screen==='partner-discovery'?'Cần xác thực email':'Chưa có phân công'}</small>}{item.status==='error'&&<small>Chưa tải được</small>}
          </button>)}
        </div>}
      </div>;
    })}
    {groups.length===0&&<p className="navigation-empty">Mở menu tài khoản để chọn vai trò làm việc. Tài khoản và lời mời cũng nằm tại đây.</p>}
  </div>;
}
export function NavigationScopeStatus({navigation}:{navigation:ReturnType<typeof useNavigation>}){
  const loading=Object.values(navigation.sources).some(s=>s.state==='loading');
  return <div className="navigation-scope-status">
    {navigation.errors.length>0?<><p role="alert">{navigation.errors.some(e=>!e.denied)?'Chưa tải được một số phạm vi. Các mục liên quan chưa sẵn sàng.':'Một số quyền đã thay đổi. Hãy tải lại phạm vi.'}</p><button type="button" onClick={navigation.refresh}>Tải lại phạm vi</button></>
      :loading?<p role="status">Đang kiểm tra phạm vi…</p>:<p>Phạm vi tổ chức/kỳ được chọn trong từng nghiệp vụ.</p>}
  </div>;
}
export function ContextualNavigation({items,route,go}:{items:NavigationNode[];route:ViewRoute;go:(route:ViewRoute)=>void}){
  const visible=items.filter(n=>n.status==='entry'&&n.route&&(
    n.screen==='taxonomy'&&route.screen!=='taxonomy'
    ||n.screen==='school-internship-cases'&&route.screen==='internship-operations'
    ||n.screen==='partner-discovery'&&['partner-full','student-opportunities'].includes(route.screen)
    ||n.id==='enterprise:statistics'&&route.screen==='demands'&&route.portalPage==='demands'));
  return visible.length?<div className="navigation-reference-links">{visible.map(n=><button type="button" className="secondary" key={n.id} onClick={()=>go(n.route??view('account'))}><Icon name="layers" size={15}/>{n.title}</button>)}</div>:null;
}
