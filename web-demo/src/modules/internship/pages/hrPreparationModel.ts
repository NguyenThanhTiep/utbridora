export type PreparationStudent={position:number;caseId:string|null;label:string;status:string;reason:string;version:number;startDate:string|null;endDate:string|null};
export type PreparationMentor={userId:string;label:string;currentGroups:number;pending:number;note:string};
export type PreparationAction={key:string;label:string;reason:string;owner:string;missing:string[];allowed:boolean;target:string|null;targetId:string|null};
export type PreparationContext={source:string;version:string;cohort:{cohortId:string;version:number};students:PreparationStudent[];totalStudents:number;complete:boolean;mentors:PreparationMentor[];groups:{groupId:string;label:string;version:number;members:number;mentorIds:string[]}[];invitations:{id:string;state:string;groupIds:string[];expiresAt:string|null}[];actions:PreparationAction[];warnings:string[]};
export type PreparationDraft={context:PreparationContext;version:string;summary:{selected:number;valid:number;excluded:number;duplicate:number;alreadyGrouped:number;groups:number};students:PreparationStudent[];groups:string[][];mentorIds:string[];schedule:{label:string;date:string;note:string}[];warnings:string[]};
export type PreparationPlan={planId:string;cohortVersion:number;expiresAt:string;groups:{ordinal:number;caseIds:string[];defaultName?:string}[]};
export function groupingError(value:string,eligible:number,mode:'count'|'size'){
  const number=Number(value);
  if(!value.trim()||!Number.isInteger(number)||number<1||number>1000)return 'Nhập số nguyên từ 1 đến 1.000.';
  if(!eligible)return 'Chọn ít nhất một hồ sơ hợp lệ.';
  if(mode==='count'&&number>eligible)return 'Số nhóm không được lớn hơn số hồ sơ hợp lệ.';
  return '';
}
export function matchesPreparation(plan:PreparationPlan,draft:PreparationDraft){
  return plan.cohortVersion===draft.context.cohort.version&&Number.isFinite(Date.parse(plan.expiresAt))&&Date.parse(plan.expiresAt)>Date.now()&&plan.groups.length===draft.groups.length&&
    plan.groups.every((group,i)=>group.ordinal===i+1&&JSON.stringify(group.caseIds)===JSON.stringify(draft.groups[i]));
}
export const preparationDate=(date:string)=>new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(date.length===10?date+'T12:00:00+07:00':date));
// Keep shared command/reconciliation behavior; hide its technical suffix only in this business UI.
export const preparationMessage=(message:string)=>message.replace(/\s*\[[A-Z][A-Z0-9_]*\]/g,'').trim();
