import type {FormData} from './form';
import {skillRow} from './form';
import type {SkillCriterion} from '../types';

export type DraftScope = {schoolOrgId:string;termId:string;academicCatalogVersion:string;taxonomyVersion:string;demandId:string|null;expectedVersion:number|null};
export type CatalogSuggestion={kind:'SKILL'|'MAJOR';code:string;name:string;reason:string};
export type DemandDraft = {mode:string;status:string;contextVersion:string;fields:Record<string,string>;required:SkillCriterion[];preferred:SkillCriterion[];majorCodes:string[];durationWeeks:number|null;supportVndPerMonth:number|null;missing:string[];conflicts:string[];notices:string[];suggestions?:CatalogSuggestion[]};
export const draftLabels:Record<string,string> = {title:'Tiêu đề',description:'Mô tả / vị trí / công việc / yêu cầu',quantity:'Số lượng sinh viên',location:'Địa điểm',benefits:'Quyền lợi và mức hỗ trợ',startDate:'Ngày bắt đầu',endDate:'Ngày kết thúc',deadline:'Hạn tuyển',majorCodes:'Ngành phù hợp',required:'Kỹ năng bắt buộc',preferred:'Kỹ năng ưu tiên'};
const fields=Object.keys(draftLabels);
export function formValues(form:FormData):Record<string,string> {
  return Object.fromEntries(fields.map(k=>[k,k==='required'||k==='preferred'?JSON.stringify(form[k].map(({skillCode,minLevel,minYearsPractice})=>({skillCode,minLevel:minLevel===''?null:Number(minLevel),minYearsPractice:minYearsPractice===''?null:Number(minYearsPractice)}))):String(form[k as keyof FormData])]));
}
export function draftFields(draft:DemandDraft,current?:FormData):Record<string,string> {
  const value=Object.fromEntries(Object.entries(draft.fields).filter(([k])=>fields.includes(k)&&!['required','preferred','majorCodes'].includes(k)));
  if(draft.required.length)value.required=JSON.stringify(draft.required);
  if(draft.preferred.length)value.preferred=JSON.stringify(draft.preferred);
  if(draft.majorCodes.length)value.majorCodes=draft.majorCodes.join(', ');
  if(current){
    const existing=formValues(current);
    for(const group of ['required','preferred'] as const)if(value[group]){
      const other=group==='required'?'preferred':'required',opposite=new Set(current[other].map(s=>s.skillCode));
      const merged=JSON.parse(existing[group]) as SkillCriterion[];
      for(const row of draft[group])if(!opposite.has(row.skillCode)&&!merged.some(s=>s.skillCode===row.skillCode))merged.push(row);
      value[group]=JSON.stringify(merged);
    }
    if(value.majorCodes)value.majorCodes=[...new Set([...current.majorCodes.split(/[,;]+/).map(s=>s.trim()).filter(Boolean),...draft.majorCodes])].join(', ');
  }
  return value;
}
export function validDraftField(field:string,value:string):boolean {
  if(field==='quantity')return /^\d+$/.test(value)&&Number(value)>=1&&Number(value)<=5000;
  if(field==='required'||field==='preferred'){try{const rows=JSON.parse(value) as unknown;return Array.isArray(rows)&&rows.every((s:SkillCriterion)=>s&&typeof s.skillCode==='string'&&!!s.skillCode.trim()&&s.skillCode.length<=64&&(s.minLevel==null||Number.isInteger(s.minLevel)&&s.minLevel>=1&&s.minLevel<=5)&&(s.minYearsPractice==null||typeof s.minYearsPractice==='number'&&Number.isFinite(s.minYearsPractice)&&s.minYearsPractice>=0));}catch{return false;}}
  if(field==='startDate'||field==='endDate')return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  if(field==='deadline')return /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)&&validDraftField('startDate',value.slice(0,10));
  const max:Record<string,number>={title:200,description:10000,location:500,benefits:2000,majorCodes:10000,deadline:30};
  return Object.hasOwn(max,field)&&!!value.trim()&&value.length<=max[field];
}
export function setDraftFields(form:FormData,values:Record<string,string>):FormData {
  const next={...form};
  for(const [k,v]of Object.entries(values))if(validDraftField(k,v)){
    if(k==='required'||k==='preferred')next[k]=(JSON.parse(v) as SkillCriterion[]).map(skillRow);
    else if(k in next)Object.assign(next,{[k]:v});
  }
  return next;
}
export function compatibleDraft(form:FormData,values:Record<string,string>) {
  const next=setDraftFields(form,values),codes=[...next.required,...next.preferred].map(x=>x.skillCode);
  return new Set(codes).size===codes.length && (!next.startDate||!next.endDate||next.startDate<=next.endDate);
}
export function draftSkills(value:string,names:Record<string,string>) {
  if(!validDraftField('required',value))return null;
  return (JSON.parse(value) as SkillCriterion[]).map(s=>({
    code:s.skillCode,name:names[s.skillCode]||'Chưa tải được tên kỹ năng',
    detail:[s.minLevel==null?'':`Mức ${s.minLevel}`,s.minYearsPractice==null?'':`${s.minYearsPractice} năm`].filter(Boolean).join(' · '),
  }));
}
export function draftSkillText(value:string,names:Record<string,string>={}) {
  const rows=draftSkills(value,names);
  return rows===null?'Cần kiểm tra dữ liệu kỹ năng':rows.map(s=>s.name+(s.detail?' · '+s.detail:'')).join('\n')||'Chưa chọn';
}

export type DraftRowState='applied'|'changed'|'missing'|'review'|'same'|'pending';
export function draftRowState(session:{canApply:(field:string,current:string)=>boolean;appliedValue:(field:string)=>string|undefined},form:FormData,field:string,value:string):DraftRowState {
  const current=formValues(form)[field],applied=session.appliedValue(field);
  if(applied!==undefined)return current!==applied?'changed':value===applied?'applied':'review';
  if(!session.canApply(field,current))return 'changed';
  if(!value.trim())return 'missing';
  if(!validDraftField(field,value)||!compatibleDraft(form,{[field]:value}))return 'review';
  return value===current?'same':'pending';
}

/** LocalDate ranges include the end date, as in PlacementService.checkDates. UTC arithmetic avoids DST. */
export function draftDurationConflict(form:Pick<FormData,'startDate'|'endDate'>,weeks:number|null) {
  if(weeks==null||!Number.isInteger(weeks)||weeks<=0||!validDraftField('startDate',form.startDate)||!validDraftField('endDate',form.endDate)||form.startDate>form.endDate)return null;
  const days=(Date.parse(form.endDate)-Date.parse(form.startDate))/86400000+1,expectedDays=weeks*7;
  return days===expectedDays?null:{days,expectedDays,key:JSON.stringify([weeks,form.startDate,form.endDate])};
}

export const demandAiExample='Công ty cần tuyển 20 sinh viên thực tập Backend Java trong 12 tuần tại TP.HCM, yêu cầu Spring Boot, MySQL, ưu tiên Docker, hỗ trợ 3 triệu đồng mỗi tháng.';

/** Preview text stays unambiguous even when the browser uses US native date widgets. */
export function draftDateText(field:string,value:string) {
  if(!/^\d{4}-\d{2}-\d{2}/.test(value))return value;
  const civil=value.slice(0,10).split('-').reverse().join('/');
  return field==='deadline'?civil+' '+value.slice(11,value.endsWith(':00')?16:19):civil;
}
export function draftDateValue(field:string,text:string) {
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text.trim());
  if(!m||field==='deadline'&&!m[4])return text;
  const date=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
  return field==='deadline'?date+'T'+m[4].padStart(2,'0')+':'+m[5]+':'+(m[6]||'00'):date;
}

/** Explicit selection only; add to preview, never directly to the form. Retain manual thresholds/groups. */
export function catalogSelectionFields(form:FormData,preview:Record<string,string>,suggestion:CatalogSuggestion,group:string):Record<string,string>|null {
  if(!suggestion.code.trim())return null;
  if(suggestion.kind==='MAJOR'){
    if(group!=='majorCodes')return null;
    const codes=[...new Set([...form.majorCodes.split(/[,;]+/),...(preview.majorCodes||'').split(/[,;]+/)].map(s=>s.trim()).filter(Boolean))];
    return codes.includes(suggestion.code)?null:{majorCodes:[...codes,suggestion.code].join(', ')};
  }
  if(suggestion.kind!=='SKILL'||!['required','preferred'].includes(group))return null;
  const next=setDraftFields(form,preview);
  if([...form.required,...form.preferred,...next.required,...next.preferred].some(s=>s.skillCode===suggestion.code))return null;
  const key=group as 'required'|'preferred';
  const rows=JSON.parse(formValues(next)[key]) as SkillCriterion[];
  return {[key]:JSON.stringify([...rows,{skillCode:suggestion.code,minLevel:null,minYearsPractice:null}])};
}
