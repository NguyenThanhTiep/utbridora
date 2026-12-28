import type {Placement} from './placements';

type Kind='HR'|'MENTOR'|undefined;
/** Layout only. Call with assignments already filtered by current-user authority. */
export function uniformEnterpriseKind(assignments:readonly {kind:string}[]):Kind {
  const kinds=new Set(assignments.map(a=>a.kind));
  return kinds.size===1&&(kinds.has('MENTOR')||kinds.has('HR')) ? assignments[0].kind as Kind : undefined;
}
/** Route hints can narrow the displayed working profile; they never establish authority. */
export function enterpriseScopeMatches(scope:{enterpriseOrgId?:string|null;schoolOrgId?:string|null;termId?:string|null},route:{orgId?:string;schoolId?:string;termId?:string}){
  return (!route.orgId||scope.enterpriseOrgId===route.orgId)&&(!route.schoolId||scope.schoolOrgId===route.schoolId)&&(!route.termId||scope.termId===route.termId);
}
export const enterpriseAccountSections=[
  {id:'enterprise-organization',label:'Tổ chức và phân quyền',ids:['permission-management','partner-manage','organization-operations','assignment-management']},
  {id:'enterprise-invitations',label:'Lời mời và đăng ký',ids:['organization-nominations','organization-invitations','onboarding','mentor-invitations']},
  {id:'enterprise-utilities',label:'Tiện ích và hỗ trợ',ids:['taxonomy','network-cases']},
] as const;
const supplementary=new Set<string>(enterpriseAccountSections.filter(section=>section.id!=='enterprise-invitations').flatMap(section=>[...section.ids]));

/** Presentation of a validated working assignment, never an authority or a new role. */
export function enterpriseSidebarOrder(kind?:Kind):Readonly<Record<string,readonly string[]>> {
  if(kind==='MENTOR')return {overview:['internship:overview'],opportunities:['freelance'],tracking:['internship-operations'],evaluation:['evaluations']};
  if(kind==='HR')return {overview:['internship:overview'],opportunities:['screening','freelance'],internship:['enterprise:proposals','enterprise:placements','internship-operations','evaluations','sent-mentor-invitations']};
  return {overview:['enterprise:overview'],partners:['partner-discovery','partner-full','network-connections','enterprise:verifications','enterprise:cooperations'],opportunities:['enterprise:demands','screening','freelance'],internship:['enterprise:proposals','enterprise:placements','internship','internship-operations','evaluations','sent-mentor-invitations']};
}
export function enterprisePlacement(id:string,base:Placement,kind?:Kind,workspaceStatus?:string):Placement {
  if(supplementary.has(id)||id==='internship'&&workspaceStatus==='no-scope')return {...base,surface:'supplementary'};
  for(const [group,ids]of Object.entries(enterpriseSidebarOrder(kind)))if(ids.includes(id))return {...base,group,surface:'sidebar'};
  return base.surface==='sidebar'?{...base,surface:'supplementary'}:base;
}
export function enterpriseEntryTitle(id:string,kind?:Kind):string|undefined {
  if(id==='enterprise:statistics')return 'Thống kê ứng viên';
  if(id==='internship:overview')return kind==='MENTOR'?'Nhóm được giao':'Tổng quan HR';
  if(id==='internship-operations'&&kind==='MENTOR')return 'Theo dõi thực tập';
  if(id==='evaluations'&&kind==='HR')return 'Quyền hiển thị kết quả';
}
export function enterpriseGroupTitle(id:string,kind?:Kind):string|undefined {
  if(id==='opportunities')return kind==='MENTOR'?'Freelance':kind==='HR'?'Tuyển chọn':'Nhu cầu và tuyển chọn';
  if(id==='tracking')return 'Theo dõi thực tập';
  if(id==='evaluation')return 'Đánh giá thực tập';
}
