import {useLayoutEffect,useState} from 'react';
import {Icon} from '../components';
import {view,type ViewRoute} from '../routing/routes';
import {placements} from './placements';
import {isScreenId} from './catalog';
import type {NavigationGroup,NavigationNode} from './model';
import type {useNavigation} from './useNavigation';
import './navigation.css';
import {enterpriseScopeMatches} from './enterpriseMenu';

const icons:Record<string,string>={overview:'grid',profile:'user',opportunities:'briefcase',students:'users',partners:'building',internship:'calendar',tracking:'activity',evaluation:'graduation',reports:'activity',organization:'building',accounts:'users',review:'shield',audit:'activity',catalogue:'layers'};
const sidebarStyles = {
  school: { className: 'portal-navigation is-school is-grouped', label: 'CỔNG NHÀ TRƯỜNG' },
  enterprise: { className: 'portal-navigation is-enterprise', label: 'CỔNG DOANH NGHIỆP' },
  internship: { className: 'portal-navigation is-internship', label: 'KHÔNG GIAN THỰC TẬP' },
  student: { className: 'student-navigation', label: 'SINH VIÊN' },
  admin: { className: '', label: 'QUẢN TRỊ HỆ THỐNG' },
  personal: { className: '', label: 'KHÔNG GIAN CỦA BẠN' },
};
export function nodeActive(node:NavigationNode,route:ViewRoute):boolean {
  if(node.screen==='audit'&&route.screen==='matching-statistics')return !!node.route;
  if(node.screen!==route.screen||!node.route)return false;
  if(node.screen==='student-internship')return !!node.route.dataflowPreview===!!route.dataflowPreview;
  if(node.screen==='school'||node.screen==='demands')return (node.route.portalPage??'overview')===(route.portalPage??'overview');
  if(node.screen==='internship')return node.id==='internship:overview'||(node.route.section??'overview')===(route.section??'overview');
  return true;
}
export function WorkspaceNavigation({groups,route,collapsed,expand,go,variant}:{groups:NavigationGroup[];route:ViewRoute;collapsed:boolean;expand:()=>void;go:(route:ViewRoute)=>void;variant:keyof typeof sidebarStyles}){
  const { className, label } = sidebarStyles[variant];
  const school = variant === 'school';
  const active=groups.find(g=>g.items.some(n=>nodeActive(n,route)))?.id
    ||(isScreenId(route.screen)&&placements[route.screen].surface==='detail'?placements[route.screen].group:undefined);
  const [open,setOpen]=useState<string|undefined>(active);
  useLayoutEffect(()=>{setOpen(active);},[active,route.screen,route.portalPage,route.section]);
  return <div className={'workspace-navigation ' + className} data-testid="workspace-navigation">
    {groups.length>0 && !collapsed && <p className="nav-group-label workspace-nav-heading">{label}</p>}
    {groups.map(group=>{
      const current=group.id===active,node=group.items[0],single=group.items.length===1&&group.title===node.title,id='workspace-group-'+group.id;
      const expanded=!single&&!collapsed&&open===group.id;
      return <div key={group.id} className={'workspace-nav-group'+(school?' school-nav-group':'')+(current?' has-active-child':'')}>
        <button type="button" className={'nav workspace-nav-toggle'+(school?' school-nav-group-toggle':'')+(current?(single?' active':' is-group-active'):'')} title={group.title}
          aria-current={single&&nodeActive(node,route)?'page':undefined} aria-expanded={single?undefined:expanded}
          aria-controls={single?undefined:id} onClick={()=>{
            if(single){if(node.route&&!['loading','error'].includes(node.status))go(node.route);return;}
            if(collapsed){expand();setOpen(group.id);}else setOpen(previous=>previous===group.id?undefined:group.id);
          }} disabled={single&&['loading','error'].includes(node.status)}>
          <Icon name={icons[group.id]??'layers'}/><span>{group.title}</span>{!single&&<Icon name="chevron-down" size={14}
            className={'school-nav-chevron'+(expanded?' is-open':'')}/>}
        </button>
        {!single&&<div id={id} hidden={!expanded} className={'workspace-nav-collapse'+(school?' school-nav-collapse-wrap':'')+(expanded?' is-open':'')}>
          {expanded&&<div className={'workspace-nav-children'+(school?' school-nav-sublist':'')}>
            {group.items.map(item=><button type="button" key={item.id} className={'nav workspace-nav-item'+(school?' school-nav-subitem':'')+(nodeActive(item,route)?' active':'')}
              aria-current={nodeActive(item,route)?'page':undefined} disabled={!item.route||['loading','error'].includes(item.status)}
              title={item.status==='error'?'Không tải được phạm vi; dùng nút tải lại':item.title} onClick={()=>item.route&&go(item.route)}>
              <span>{item.title}{item.status==='loading'&&<small>Đang tải…</small>}{item.status==='choose-scope'&&<small>Chọn phạm vi</small>}{item.status==='no-scope'&&<small>{item.screen==='partner-discovery'?'Cần xác thực email':'Chưa có phân công'}</small>}{item.status==='error'&&<small>Chưa tải được</small>}</span>
            </button>)}
          </div>}
        </div>}
      </div>;
    })}
    {groups.length===0&&<p className="navigation-empty">Mở menu tài khoản để chọn vai trò làm việc. Tài khoản và lời mời cũng nằm tại đây.</p>}
  </div>;
}
export function NavigationScopeStatus({navigation}:{navigation:ReturnType<typeof useNavigation>}){
  const loading=Object.values(navigation.sources).some(s=>s.state==='loading');
  return <div className="navigation-scope-status" hidden={navigation.errors.length===0&&!loading}>
    {navigation.errors.length>0?<><p role="alert">{navigation.errors.some(e=>!e.denied)?'Chưa tải được một số phạm vi. Các mục liên quan chưa sẵn sàng.':'Một số quyền đã thay đổi. Hãy tải lại phạm vi.'}</p><button type="button" onClick={navigation.refresh}>Tải lại phạm vi</button></>
      :loading&&<p role="status">Đang kiểm tra phạm vi…</p>}
  </div>;
}
export function EnterpriseAssignmentNotice({navigation,route,go}:{navigation:ReturnType<typeof useNavigation>;route:ViewRoute;go:(route:ViewRoute)=>void}){
  const selected=navigation.assignments.find(item=>item.id===navigation.selectedAssignmentId);
  if(navigation.audience==='enterprise'&&route.screen==='demands'&&(route.portalPage??'overview')==='overview'&&selected&&!enterpriseScopeMatches(selected.scope,navigation.context))
    return <section className="panel stack" aria-label="Phân công và bộ lọc tổng quan"><strong>Trường hoặc kỳ đang xem nằm ngoài phân công làm việc đã chọn.</strong>
      <p>Bộ lọc này chỉ thay đổi số liệu tổng quan. Phân công {selected.kind==='MENTOR'?'Mentor':'HR'} của bạn vẫn được giữ nguyên.</p>
      <div><button type="button" className="secondary" onClick={()=>go(view('internship',{section:'overview'}))}>Về {selected.kind==='MENTOR'?'Nhóm được giao':'Tổng quan HR'}</button></div></section>;
  const noScope=navigation.audience==='enterprise'&&navigation.model.supplementary.some(n=>n.id==='internship'&&n.status==='no-scope');
  if(!noScope||route.screen!=='demands'||(route.portalPage??'overview')!=='overview')return null;
  return <section className="panel stack" aria-label="Phân công thực tập"><strong>Chưa có phân công HR hoặc Mentor phù hợp trong phạm vi đang xem.</strong>
    <p>Quyền cấp phân công và phân công làm việc là hai phạm vi riêng. Bạn vẫn có thể dùng các chức năng doanh nghiệp được cấp quyền; để làm việc với đợt hoặc nhóm, hãy kiểm tra phân công hiện hành.</p>
    <div><button type="button" className="secondary" onClick={()=>go(view('internship',{section:'overview'}))}>Kiểm tra phân công</button></div></section>;
}
export function ContextualNavigation({items,route,go}:{items:NavigationNode[];route:ViewRoute;go:(route:ViewRoute)=>void}){
  const visible=items.filter(n=>n.status==='entry'&&n.route&&(
    n.screen==='taxonomy'&&route.screen!=='taxonomy'
    ||n.screen==='school-internship-cases'&&route.screen==='internship-operations'
    ||n.screen==='partner-discovery'&&['partner-full','student-opportunities'].includes(route.screen)
    ||n.id==='enterprise:statistics'&&route.screen==='demands'&&route.portalPage==='demands'));
  return visible.length?<div className="navigation-reference-links">{visible.map(n=><button type="button" className="secondary" key={n.id} onClick={()=>go(n.route??view('account'))}><Icon name="layers" size={15}/>{n.title}</button>)}</div>:null;
}
