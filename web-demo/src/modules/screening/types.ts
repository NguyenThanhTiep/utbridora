export type Page<T>={content:T[];nextCursor:string|null};
export type Scope={cooperationId:string;enterpriseOrgId:string;schoolOrgId:string;label:string;canManage:boolean;canTemplate:boolean;canDelegate:boolean};
export type PlanRound={roundNo:number;title:string;method:'INTERVIEW'|'WRITTEN';templateId:string|null;rubric:string[]};
export type ProgressionMode='EACH_ROUND'|'AUTO'|'MANAGER';
export type Plan={progressionMode?:ProgressionMode;id:string;cooperationId:string;method:'INTERVIEW'|'WRITTEN';state:string;version:number;opensAt:string;closesAt:string;templateId:string|null;rubric:string[];activityClosesAt:string;decisionDueAt:string;rounds?:PlanRound[]};
export type PlanOption={plan:Plan;capabilities:string[];label?:string};
export type CaseCard={case:Case;label:string};
export type Template={id:string;title:string;instructions:string;state:string;version:number;durationMinutes:number|null;answerMode:'TEXT'|'URL'|'FILES';criteria:string[];enterpriseOrgId:string;schoolOrgId:string};
export type TemplateOption=Pick<Template,'id'|'title'|'state'|'version'|'durationMinutes'|'answerMode'>;
export type Case={activityAllowed?:boolean;progressionMode?:ProgressionMode;progressionState?:string;planVersion?:number;id:string;planId:string;proposalItemId:string;roundNo:number;studentUserId:string;method:'INTERVIEW'|'WRITTEN';state:string;latestAllowedAt:string;version:number;capabilities:string[];planRoundNo?:number;roundCount?:number;roundProgress?:{caseId?:string|null;roundNo:number;title:string;method:'INTERVIEW'|'WRITTEN';state:string;passed:boolean}[]};
export type Answer={kind:'TEXT';text:string}|{kind:'URL';url:string;note:string|null}|{kind:'FILES';fileIds:string[];note:string|null};
export type Attempt={id:string;screeningCaseId:string;templateId:string;templateVersion:number;state:string;version:number;startedAt:string;submitBy:string;answer:Answer|null;submittedAt:string|null;latestSubmissionVersion:number;supplementDueAt:string|null};
export type Final={id:string;attemptId:string;versionNo:number;answer:Answer;submittedAt:string};
export type Result={id:string;screeningCaseId:string;outcome:'PASS'|'FAIL';feedback:string;revision:number;publishedAt:string|null;version:number;caseVersion:number;supersedesResultId:string|null;correctionPending:boolean;effectiveForDecision:boolean;internalNote?:string|null};
export const stateLabel:Record<string,string>={DRAFT:'Bản nháp',PUBLISHED:'Đã công bố',CLOSED:'Đã đóng',CANCELLED:'Đã hủy',INVITED:'Đang mời',CONFIRMED:'Đã xác nhận',IN_PROGRESS:'Đang thực hiện',SUBMITTED:'Đã nộp/hoàn tất',RESULT_DRAFT:'Đang chấm',RESULT_PUBLISHED:'Đã công bố kết quả',DECLINED:'Đã từ chối',EXPIRED:'Hết hiệu lực',WITHDRAWN:'Đã rút',REVISION_REQUIRED:'Cần bổ sung',SUPPLEMENT_IN_PROGRESS:'Đang bổ sung',RESULT_CORRECTION_PENDING:'Đang xem xét lại kết quả'};
export function localTime(iso:string){const d=new Date(iso);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}

export function localTimeSecond(iso:string){const d=new Date(iso);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);}

/** Native local datetime binding; unchanged fields retain the original Instant in the command. */
export function localTimePrecise(iso:string){const d=new Date(iso);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,-1);}
