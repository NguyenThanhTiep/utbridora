import type { Cohort, InternshipGroup, WorkspaceAssignment } from '../types';

type Section = 'members' | 'tasks' | 'reports' | 'chat' | 'meetings';

type CardAction = {
  id: Section | 'evaluations';
  href?: string;
  tone: 'teal' | 'sky' | 'indigo' | 'amber';
  label: string;
  detail: string;
};

type Props = {
  assignment: WorkspaceAssignment;
  cohort: Cohort;
  group: InternshipGroup;
  live: boolean;
  onOpen: (section: Section) => void;
};

export function LumenGroupOverview({ assignment, group, live, onOpen }: Props) {
  const isMentor = assignment.kind === 'MENTOR';
  const count = group.caseIds.length;
  const mentors = new Set(group.mentorUserIds).size;

  const primaryActions: CardAction[] = [
    ...(live ? [
      {
        id: 'tasks' as Section,
        tone: 'teal' as const,
        label: 'Bảng nhiệm vụ',
        detail: isMentor ? 'Giao việc, theo dõi tiến độ và bài nộp.' : 'Theo dõi tiến độ nhiệm vụ và hạn nộp.',
      },
      {
        id: 'reports' as Section,
        tone: 'sky' as const,
        label: 'Báo cáo tuần',
        detail: isMentor ? 'Xem bản nộp và ghi nhận xét hàng tuần.' : 'Kiểm tra lịch sử và trạng thái báo cáo.',
      },
    ] : []),
    {
      id: 'members',
      tone: 'indigo',
      label: 'Thành viên và mentor',
      detail: isMentor ? 'Danh sách sinh viên trong nhóm phụ trách.' : 'Quản lý danh sách sinh viên và phân công mentor.',
    },
    ...(live ? [
      {
        id: 'evaluations' as const,
        href: '/workspace/evaluations',
        tone: 'amber' as const,
        label: 'Đánh giá thực tập',
        detail: 'Chấm theo mẫu đánh giá và quản lý công bố kết quả.',
      },
    ] : []),
  ];

  return (
    <div className="gd-overview">
      <div className="gd-kpi-row" aria-label="Tổng quan nhanh của nhóm">
        <button type="button" className="gd-kpi-card is-teal" onClick={() => onOpen('members')}>
          <div className="gd-kpi-body">
            <span className="gd-kpi-label">Sinh viên trong nhóm</span>
            <strong className="gd-kpi-value">{count}</strong>
          </div>
          <span className="gd-kpi-link">Xem danh sách</span>
        </button>

        <button type="button" className="gd-kpi-card is-sky" onClick={() => onOpen('members')}>
          <div className="gd-kpi-body">
            <span className="gd-kpi-label">Mentor hướng dẫn</span>
            <strong className="gd-kpi-value">{mentors}</strong>
          </div>
          <span className="gd-kpi-link">{mentors > 0 ? 'Đã phân công' : 'Chưa phân công'}</span>
        </button>

        <div className="gd-kpi-card is-static is-amber">
          <div className="gd-kpi-body">
            <span className="gd-kpi-label">Vai trò của bạn</span>
            <strong className="gd-kpi-value is-text">{isMentor ? 'Mentor' : 'Nhân sự (HR)'}</strong>
          </div>
          <span className="gd-kpi-status">Đang hoạt động</span>
        </div>
      </div>

      <div className="gd-hub-grid">
        <section className="gd-hub-panel" aria-label="Công việc chính">
          <div className="gd-panel-head">
            <h4>Công việc chính</h4>
          </div>
          <div className="gd-action-grid">
            {primaryActions.map(item => (
              item.href ? (
                <a key={item.id} href={item.href} className={'gd-action-card is-' + item.tone}>
                  <div className="gd-action-copy">
                    <strong>{item.label}</strong>
                    <small>{item.detail}</small>
                  </div>
                </a>
              ) : (
                <button key={item.id} type="button" className={'gd-action-card is-' + item.tone} onClick={() => onOpen(item.id as Section)}>
                  <div className="gd-action-copy">
                    <strong>{item.label}</strong>
                    <small>{item.detail}</small>
                  </div>
                </button>
              )
            ))}
          </div>
        </section>

        <aside className="gd-hub-panel gd-collab-panel" aria-label="Cộng tác nhóm">
          <div className="gd-panel-head">
            <h4>Cộng tác nhóm</h4>
          </div>
          {live ? (
            <div className="gd-collab-list">
              <button type="button" className="gd-collab-btn is-primary" onClick={() => onOpen('chat')}>
                <span>Mở trao đổi nhóm</span>
              </button>
              <button type="button" className="gd-collab-btn is-sky" onClick={() => onOpen('meetings')}>
                <span>Lịch và phòng họp</span>
              </button>
            </div>
          ) : (
            <p className="gd-collab-empty">Các tính năng trao đổi và lịch họp sẽ mở khi nhóm bắt đầu hoạt động.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
