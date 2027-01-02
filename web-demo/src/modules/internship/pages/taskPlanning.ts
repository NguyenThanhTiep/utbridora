export type RoadmapPhase = {name:string; goal:string; fromWeek:number; toWeek:number; deliverable:string; criteria:string};
export type RoadmapFramework = {name:string; goal:string; phases:RoadmapPhase[]};
export type RoadmapResponse = {groupId:string; mode:string; modelUsed:string; notice:string|null; window:{startDate:string;endDate:string}; framework:RoadmapFramework;contextVersion?:string};
export function civilAdd(date:string,days:number):string {
  const value=new Date(date+'T00:00:00Z');
  if(!Number.isFinite(value.getTime()) || value.toISOString().slice(0,10)!==date) return '';
  value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10);
}
export function phaseDates(start:string,phase:RoadmapPhase) {
  return {phaseStart:civilAdd(start,(phase.fromWeek-1)*7),phaseEnd:civilAdd(start,phase.toWeek*7-1)};
}
export function roadmapError(start:string,weeks:number,window?:{startDate:string;endDate:string}) {
  if(!Number.isInteger(weeks)||weeks<2||weeks>12)return 'Chọn thời lượng từ 2 đến 12 tuần.';
  const end=civilAdd(start,weeks*7-1);
  if(!end)return 'Nhập ngày bắt đầu hợp lệ.';
  if(!window || start<window.startDate || end>window.endDate)return 'Lộ trình phải nằm trong kỳ và thời gian thực tập của sinh viên đã chọn.';
  return '';
}
export function vietnamInstant(local:string):string {return new Date(local+'+07:00').toISOString();}
