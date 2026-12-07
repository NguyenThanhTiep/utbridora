import {routeHref,view} from '../../routing/routes';
import {Icon} from '../../components';

const icons=['search','building','user','mail','shield','bell','shield'];

const links = [
  ['partner-discovery','Khám phá đối tác'],
  ['partner-full','Danh bạ đầy đủ'],
  ['partner-manage','Hồ sơ tổ chức của tôi'],
  ['network-connections','Đề nghị kết nối'],
  ['network-cases','Yêu cầu xem xét'],
  ['network-notifications','Thông báo mạng lưới'],
] as const;

export function PartnerNavigation({screen,workspace,canReviewCases=false}:{screen:string;workspace?:string;canReviewCases?:boolean}) {
  return <nav className="partner-top-nav" aria-label="Mạng lưới đối tác">
    {links.map(([target,label],index) => <a key={target}
      href={routeHref(view(target,['partner-full','partner-manage','network-connections'].includes(target)&&workspace?{orgId:workspace}:{}))}
      aria-current={screen===target?'page':undefined}><Icon name={icons[index]} size={16}/>{label}</a>)}
    {canReviewCases&&<a href="/admin/review-cases" aria-current={screen==='network-case-admin'?'page':undefined}><Icon name={icons[6]} size={16}/>Xử lý vụ việc</a>}
  </nav>;
}
