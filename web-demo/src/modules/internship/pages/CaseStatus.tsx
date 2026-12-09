import type { CaseRef } from '../cases';
import { formatEntityShort } from '../displayLabels';

const states: Record<string, string> = {
  WAITING_START: 'Chờ bắt đầu', IN_PROGRESS: 'Đang thực tập', COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy', TERMINATED: 'Đã dừng'
};

export function CaseStatus({ value }: { value: CaseRef }) {
  return <>
    <p className="t3-case-reference">Hồ sơ {formatEntityShort(value.caseId)}</p>
    <p className="t3-case-state" data-state={value.state}>Trạng thái: {states[value.state] || value.state}</p>
    {value.state === 'WAITING_START' && <p className="t3-case-waiting-note">Chưa được giao hoặc nộp nhiệm vụ trước khi tiếp nhận thực tập được kích hoạt.</p>}
  </>;
}
