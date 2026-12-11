/** Date-only input in the viewer's calendar, without a UTC date shift. */
export function localCalendarDate(date:Date=new Date()):string {
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function shiftedLocalDate(days:number,from:Date=new Date()):string {
  const date=new Date(from);date.setDate(date.getDate()+days);return localCalendarDate(date);
}
/** Stable within a room; numbers are never reassigned after a participant leaves. */
export function numberedLabels(prefix:string) {
  const labels=new Map<string,string>();
  return (identity:string)=>{if(!labels.has(identity))labels.set(identity,prefix+' '+(labels.size+1));return labels.get(identity)!;};
}
