import {test,expect} from '@playwright/test';
import {weeklyDraftPath} from '../../src/modules/internship/aiWeeklyDraft';
for(const week of ['2026-12-14','2026-12-21','2026-12-28','2027-01-04','2026-11-30']) {
  test('passes the selected Monday '+week,()=>expect(weeklyDraftPath('synthetic-case',week)).toBe('/t3/cases/synthetic-case/ai-weekly-draft?weekStart='+week));
}
test('legacy caller omits weekStart',()=>expect(weeklyDraftPath('synthetic-case')).toBe('/t3/cases/synthetic-case/ai-weekly-draft'));
for(const invalid of ['2026-12-15','2026-02-30','invalid'])test('rejects invalid week '+invalid,()=>expect(()=>weeklyDraftPath('synthetic-case',invalid)).toThrow());
