import {routeHref,view} from '../../routing/routes';

const links = [
  ['partner-discovery','Khám phá đối tác'],
  ['partner-full','Danh bạ đầy đủ'],
  ['partner-manage','Hồ sơ tổ chức của tôi'],
  ['network-connections','Đề nghị kết nối'],
  ['network-cases','Yêu cầu xem xét'],
  ['network-notifications','Thông báo mạng lưới'],
] as const;

export function PartnerNavigation({screen,workspace}:{screen:string;workspace?:string}) {
  return <nav className="partner-top-nav" aria-label="Mạng lưới đối tác">
    {links.map(([target,label]) => <a key={target}
      href={routeHref(view(target,['partner-full','partner-manage','network-connections'].includes(target)&&workspace?{orgId:workspace}:{}))}
      aria-current={screen===target?'page':undefined}>{label}</a>)}
    {screen==='network-case-admin'&&<a href="/admin/review-cases" aria-current="page">Hàng đợi xử lý</a>}
  </nav>;
}
