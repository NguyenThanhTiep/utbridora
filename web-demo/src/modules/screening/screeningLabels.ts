import { formatDateDMY,formatDateTimeDMY } from '../../ui/dateFormat';
import type { PlanOption } from './types';

export type ScreeningReference = { title:string; school:string; enterprise:string; period:string };
/** The legacy 'Đợt' suffix is a cooperation reference, never a cohort name. */
export function screeningContext(label?:string) {
  const raw=label?.trim()||'';
  const match=/^(.*?) · (.*?) · Đợt ([0-9a-f]{8})$/i.exec(raw);
  return match ? {title:match[2],enterprise:match[1],school:match[2],reference:match[3].toUpperCase()}
    : {title:raw||'Kế hoạch tuyển chọn',enterprise:'',school:'',reference:''};
}
export function screeningLabel(label?:string,reference?:ScreeningReference) {
  const context=screeningContext(label);
  return reference ? [reference.title,reference.school,reference.enterprise,reference.period&&'Thực tập '+reference.period].filter(Boolean).join(' · ')
    : context.reference ? [context.enterprise,context.school,'Hợp tác #'+context.reference].join(' · ') : context.title;
}
export function screeningPeriod(start?:string,end?:string) {
  return start&&end ? formatDateDMY(start)+' – '+formatDateDMY(end) : '';
}
export function screeningRoundLabel(option:PlanOption) {
  const count=option.plan.rounds?.length||1;
  return count>1 ? count+' vòng bắt buộc' : option.plan.method==='INTERVIEW'?'Phỏng vấn':'Tự luận/thực hành';
}

/** Display only; never alters a deadline, native input value, or command timestamp. */
export function screeningDateTime(value:string|number){return formatDateTimeDMY(value,'Asia/Ho_Chi_Minh')+' (giờ Việt Nam)';}
