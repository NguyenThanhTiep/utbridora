import {mondayDate} from './workflow';
export function weeklyDraftPath(caseId: string, weekStart?: string): string {
  if (weekStart && !mondayDate(weekStart)) throw new Error('Chọn thứ Hai hợp lệ cho tuần báo cáo.');
  return '/t3/cases/' + encodeURIComponent(caseId) + '/ai-weekly-draft'
    + (weekStart ? '?weekStart=' + encodeURIComponent(weekStart) : '');
}
