import {ApiError} from '../../api';
import {workflowError} from './workflow-api';
import {mondayDate} from './workflow';
export function weeklyDraftPath(caseId: string, weekStart?: string): string {
  if (weekStart && !mondayDate(weekStart)) throw new Error('Chọn thứ Hai hợp lệ cho tuần báo cáo.');
  return '/t3/cases/' + encodeURIComponent(caseId) + '/ai-weekly-draft'
    + (weekStart ? '?weekStart=' + encodeURIComponent(weekStart) : '');
}

export function weeklyDraftError(error: unknown): string {
  if(error instanceof ApiError) {
    if(error.status===409 && error.errorCode==='STATE_CONFLICT')
      return 'Hồ sơ thực tập chưa đến thời điểm bắt đầu hoặc trạng thái hiện tại chưa cho phép tạo gợi ý. Kiểm tra ngày bắt đầu và trạng thái hồ sơ, sau đó tải lại. Nội dung đang nhập được giữ.';
    if(error.status===422 && error.errorCode==='REPORT_WEEK_INVALID')
      return 'Tuần đã chọn nằm ngoài thời gian thực tập của hồ sơ này hoặc chưa bắt đầu vào thứ Hai. Chọn thứ Hai thuộc thời gian thực tập.';
  }
  return workflowError(error);
}
