import type {TemplateOption} from './types';
import {draftLabel,validDraftValue,type AiSpec,type AiWindow,type DraftFields} from './aiDraft';
export function storageLabel(field:string){
  const m=/^r(\d+)\.(.+)$/.exec(field);
  if(m?.[2]==='objective')return 'Chỉ tham khảo trong phiên · không lưu mục tiêu vào kế hoạch';
  if(m?.[2]==='title'&&m[1]==='1')return 'Chỉ tham khảo trong phiên · tên được lưu là “Vòng 1”';
  if(field==='questions'||field==='scoring')return 'Chỉ tham khảo trong phiên · không có bản lưu trên máy chủ';
  return field==='instructions'||field==='title'?'Được lưu vào đề khi bạn bấm Lưu đề nháp':'Được lưu khi bạn bấm Lưu kế hoạch nháp';
}
export function planErrors(count:number,specs:AiSpec[],window:AiWindow,fields:DraftFields,templates:TemplateOption[]=[]){
  const errors:Record<string,string>={};
  if(!Number.isInteger(count)||count<1||count>5)errors.count='Chọn số nguyên từ 1 đến 5 vòng.';
  for(const r of specs.slice(0,Math.max(0,Math.min(count,5)))){
    const prefix='r'+r.roundNo+'.';
    if(!Number.isInteger(r.durationMinutes)||r.durationMinutes<15||r.durationMinutes>480)errors[prefix+'duration']='Thời lượng phải là số nguyên từ 15 đến 480 phút.';
    if(!r.focus.trim()||r.focus.length>300)errors[prefix+'focus']='Nhập trọng tâm từ 1 đến 300 ký tự.';
    if(r.method==='WRITTEN'&&!r.templateId)errors[prefix+'template']='Chọn mẫu đề đã phát hành cho vòng bài kiểm tra.';
    const template=templates.find(t=>t.id===r.templateId);
    if(r.method==='WRITTEN'&&template?.durationMinutes!=null&&Number.isInteger(r.durationMinutes)&&r.durationMinutes!==template.durationMinutes)errors[prefix+'duration']='Mẫu đề đã phát hành có thời lượng '+template.durationMinutes+' phút. Giữ đúng thời lượng hoặc chọn mẫu khác.';
    for(const name of ['title','objective','criteria']){const key=prefix+name;if(!validDraftValue(key,fields[key]||''))errors[key]=name==='criteria'?'Nhập 1–10 tiêu chí, mỗi dòng tối đa 500 ký tự.':name==='objective'?'Nhập mục tiêu 1–300 ký tự theo contract nháp hiện hành; trường này chỉ tham khảo.':'Nhập tên vòng 1–160 ký tự.';}
  }
  const a=Date.parse(window.opensAt),b=Date.parse(window.activityClosesAt),c=Date.parse(window.decisionDueAt),d=Date.parse(window.closesAt);
  if(!Number.isFinite(a))errors.opensAt='Nhập thời điểm mở hợp lệ.';
  if(!Number.isFinite(b)||b<=Date.now())errors.activityClosesAt='Hạn hoàn tất phải ở tương lai.';
  else if(a>=b)errors.activityClosesAt='Hạn hoàn tất phải sau thời điểm mở.';
  if(!Number.isFinite(c)||c-b<1800000)errors.decisionDueAt='Hạn quyết định phải cách hạn hoàn tất ít nhất 30 phút.';
  if(!Number.isFinite(d)||d<c)errors.closesAt='Đóng kế hoạch phải bằng hoặc sau hạn quyết định.';
  return errors;
}
export function saveReasons(errors:Record<string,string>,saved:boolean,disabled:boolean){return disabled?['Đang xử lý hoặc đối chiếu một thao tác; giữ nguyên nội dung để tránh gửi trùng.']:saved?['Nháp theo các trường chuẩn đã được lưu; chưa phát hành.']:Object.entries(errors).map(([key,message])=>(key==='count'?'Số vòng':draftLabel(key))+': '+message);}
