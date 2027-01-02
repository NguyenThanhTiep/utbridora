import {test,expect} from '@playwright/test';
import {weeklyDraftPath} from '../../src/modules/internship/aiWeeklyDraft';
for(const week of ['2026-12-14','2026-12-21','2026-12-28','2027-01-04','2026-11-30']) {
  test('passes the selected Monday '+week,()=>expect(weeklyDraftPath('synthetic-case',week)).toBe('/t3/cases/synthetic-case/ai-weekly-draft?weekStart='+week));
}
test('legacy caller omits weekStart',()=>expect(weeklyDraftPath('synthetic-case')).toBe('/t3/cases/synthetic-case/ai-weekly-draft'));
for(const invalid of ['2026-12-15','2026-02-30','invalid'])test('rejects invalid week '+invalid,()=>expect(()=>weeklyDraftPath('synthetic-case',invalid)).toThrow());

import {weeklyDraftError} from '../../src/modules/internship/aiWeeklyDraft';
import {ApiError} from '../../src/api';
test('weekly conflict has actionable message without exposing generic technical error',()=>{
 const message=weeklyDraftError(new ApiError(409,'Không thể thực hiện thao tác (STATE_CONFLICT).',null,'STATE_CONFLICT'));
 expect(message).toContain('Kiểm tra ngày bắt đầu');expect(message).not.toContain('STATE_CONFLICT');
});
test('invalid weekly range keeps 422 guidance',()=>expect(weeklyDraftError(new ApiError(422,'invalid',null,'REPORT_WEEK_INVALID'))).toContain('thứ Hai'));
