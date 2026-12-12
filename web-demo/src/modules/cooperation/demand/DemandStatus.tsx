import type { Demand } from '../types';

export const demandStatusLabels = {
  DRAFT: 'Bản nháp', READY: 'Đã sẵn sàng', SENT: 'Đã gửi hợp tác', APPROVED: 'Đã duyệt hợp tác',
  NEEDS_CHANGES: 'Cần bổ sung', REJECTED: 'Hợp tác bị từ chối',
} as const;

export function demandStatus(demand: Demand, cooperationState?: string): keyof typeof demandStatusLabels {
  if (cooperationState === 'APPROVED' || cooperationState === 'NEEDS_CHANGES' || cooperationState === 'REJECTED') return cooperationState;
  if (cooperationState === 'SUBMITTED') return 'SENT';
  return demand.state === 'DRAFT' ? 'DRAFT' : demand.cooperationId ? 'SENT' : 'READY';
}

export function DemandStatus({ demand, cooperationState }: { demand: Demand; cooperationState?: string }) {
  if (demand.softDeletedAt) {
    return <span className="cooperation-state demand-status is-deleted">
      <span className="demand-status-dot" aria-hidden="true" />Đã xóa
    </span>;
  }
  const status = demandStatus(demand, cooperationState);
  return <span className={'cooperation-state demand-status is-' + status.toLowerCase()}>
    <span className="demand-status-dot" aria-hidden="true" />{demandStatusLabels[status]}
  </span>;
}
