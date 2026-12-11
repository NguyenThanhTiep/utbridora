import {expect,test} from '@playwright/test';
import {localCalendarDate,shiftedLocalDate,numberedLabels} from '../../src/ui/localDate';
import {withRequestDeadline} from '../../src/requestDeadline';
test('calendar dates use local midnight and calendar day arithmetic',()=>{
 const date=new Date(2026,11,11,0,5);
 expect(localCalendarDate(date)).toBe('2026-12-11');expect(shiftedLocalDate(-1,date)).toBe('2026-12-10');expect(shiftedLocalDate(30,date)).toBe('2027-01-10');
});
test('participants keep their labels after departures and reordered arrivals',()=>{
 const label=numberedLabels('Người tham dự');expect(label('a')).toBe('Người tham dự 1');expect(label('b')).toBe('Người tham dự 2');expect(label('b')).toBe('Người tham dự 2');expect(label('c')).toBe('Người tham dự 3');expect(label('a')).toBe('Người tham dự 1');
});
test('caller cancellation is preserved and no retry is performed',async()=>{
 const controller=new AbortController();let calls=0;const reason=new DOMException('Caller cancelled','AbortError');
 const request=withRequestDeadline({method:'POST',signal:controller.signal},async init=>{calls++;return new Promise((_resolve,reject)=>init.signal?.addEventListener('abort',()=>reject(init.signal?.reason)));});
 controller.abort(reason);await expect(request).rejects.toBe(reason);expect(calls).toBe(1);
});
