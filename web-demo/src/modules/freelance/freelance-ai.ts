import {formatDateTimeDMY} from '../../ui/dateFormat';
import type {Milestone} from './types';
export type AiKind='PROJECT'|'REVIEW'|'APPLICATION'|'CHECKLIST'|'DELIVERY';
export type AiContext={kind:AiKind;objectId:string|null;cooperationId:string|null;expectedVersion:number|null;revision:number|null};
export type AiRequest=AiContext&{description:string;fields:Record<string,string>;selectedSkills:string[];milestoneWeeks:number[]};
export type AiDraft={source:string;model:string|null;status:string;sourceVersion:string;fields:Record<string,string>;proposals:Record<string,string>;notices:string[];checklist:string[];missingSkills:string[];summary:string};
export const aiLabels:Record<string,string>={title:'Tên dự án',scope:'Phạm vi công việc',deliverables:'Sản phẩm bàn giao',acceptanceCriteria:'Tiêu chí nghiệm thu',skills:'Kỹ năng cần có',capacity:'Số chỗ',referenceFee:'Thù lao tham khảo (VND)',applyFrom:'Mở đơn',applyUntil:'Đóng đơn',workStart:'Bắt đầu công việc',dueAt:'Hạn bàn giao',milestones:'Mốc bàn giao',message:'Lời giới thiệu',note:'Ghi chú bàn giao'};
export const feeValid=(s:string)=>/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,2})?$/.test(s);
export const zeroFee=(s:string)=>feeValid(s)&&/^0(?:\.0{1,2})?$/.test(s);
/** Format a decimal string without IEEE-754 rounding large VND amounts. */
export const formatVnd=(s:string)=>feeValid(s)?s.split('.').map((part,i)=>i?part:part.replace(/\B(?=(\d{3})+(?!\d))/g,'.')).join(','):'Chưa xác định';
export function validAiField(key:string,value:string,fields:Record<string,string>){
 if(!value.trim()||value.includes('\0')||value.length>10000)return false;
 if(key==='title')return value.length<=160;
 if(key==='note'||key==='message')return value.length<=2000;
 if(key==='capacity')return /^\d+$/.test(value)&&+value>=1&&+value<=20;
 if(key==='referenceFee')return feeValid(value);
 if(key==='skills'){const skills=value.split(',').map(s=>s.trim());return skills.length<=20&&skills.every(s=>s&&s.length<=100)&&new Set(skills).size===skills.length;}
 if(key==='milestones')try{const ms:Milestone[]=JSON.parse(value);if(!Array.isArray(ms)||!ms.length||ms.length>5)return false;let before=Date.parse(fields.workStart);for(const m of ms){if(!m||Object.keys(m).sort().join(',')!=='acceptanceCriteria,dueAt,title'||!m.title?.trim()||m.title.length>160||!m.acceptanceCriteria?.trim()||m.acceptanceCriteria.length>2000||!(before<Date.parse(m.dueAt)&&Date.parse(m.dueAt)<=Date.parse(fields.dueAt)))return false;before=Date.parse(m.dueAt);}return before===Date.parse(fields.dueAt);}catch{return false;}
 return Object.hasOwn(aiLabels,key);
}
export function fieldText(key:string,value:string){if(key==='referenceFee')return formatVnd(value);if(key!=='milestones')return value;if(!value.trim())return 'Chưa chia mốc · mặc định bàn giao một lần';try{return (JSON.parse(value) as Milestone[]).map((m,i)=>`${i+1}. ${m.title} — ${m.acceptanceCriteria} — ${formatDateTimeDMY(m.dueAt,'Asia/Ho_Chi_Minh')}`).join('\n');}catch{return 'Mốc chưa hợp lệ';}}
