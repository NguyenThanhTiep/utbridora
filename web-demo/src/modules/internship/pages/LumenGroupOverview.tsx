import type {Cohort, InternshipGroup, WorkspaceAssignment} from '../types';
import {formatGroupCode} from '../displayLabels';

type Section = 'members' | 'tasks' | 'reports' | 'chat' | 'meetings';

type Action = {
  id: Section;
  label: string;
  detail: string;
  number: string;
  hint: string;
};

type Props = {
  assignment: WorkspaceAssignment;
  cohort: Cohort;
  group: InternshipGroup;
  live: boolean;
  onOpen: (section: Section) => void;
};

export function LumenGroupOverview({assignment, cohort, group, live, onOpen}: Props) {
  const isMentor = assignment.kind === 'MENTOR';
  const count = group.caseIds.length;
  const mentors = new Set(group.mentorUserIds).size;
  const actions: Action[] = [
    {
      id: 'members',
      number: '01',
      label: 'Thành viên và phân công',
      detail: isMentor ? 'Xem hồ sơ trong nhóm được giao.' : 'Kiểm tra danh sách và phân nhóm sinh viên.',
      hint: 'Danh sách nhóm',
    },
    ...(live ? [
      {
        id: 'tasks' as Section,
        number: '02',
        label: isMentor ? 'Nhiệm vụ được phân công' : 'Theo dõi nhiệm vụ nhóm',
        detail: 'Xem Kanban, hạn công việc và bản nộp theo quyền hiện hành.',
        hint: 'Bảng công việc',
      },
      {
        id: 'reports' as Section,
        number: '03',
        label: isMentor ? 'Nhận xét báo cáo tuần' : 'Theo dõi báo cáo tuần',
        detail: 'Mở lịch sử, bản nộp và thao tác duyệt theo phân công.',
        hint: 'Báo cáo',
      },
      {
        id: 'chat' as Section,
        number: '04',
        label: 'Trao đổi với nhóm',
        detail: 'Tin nhắn và tài liệu trong đúng phạm vi được cấp quyền.',
        hint: 'Hội thoại',
      },
    ] : []),
  ];

  return <div className="ux7-lumen-overview">
    <section className="ux7-lumen-hero" aria-label="Tổng quan nhóm thực tập">
      <div className="ux7-lumen-hero__copy">
        <p className="ux7-lumen-eyebrow"><span className="ux7-lumen-live-dot" aria-hidden="true"/> KHÔNG GIAN THỰC TẬP · {cohort.code}</p>
        <h3>Tập trung vào <em>việc quan trọng.</em></h3>
        <p>{isMentor
          ? 'Quản lý nhiệm vụ, theo dõi báo cáo và trao đổi với sinh viên tại một nơi.'
          : 'Theo dõi thành viên, nhiệm vụ và tiến độ nhóm mà không cần mở nhiều khung liên tiếp.'}</p>
        <div className="ux7-lumen-hero__actions">
          {live && <button type="button" className="ux7-lumen-primary" onClick={() => onOpen('tasks')}>
            Mở bảng công việc <span aria-hidden="true">↗</span>
          </button>}
          <button type="button" className="ux7-lumen-quiet" onClick={() => onOpen('members')}>
            Xem thành viên
          </button>
        </div>
      </div>
      <div className="ux7-lumen-hero__aside" aria-hidden="true">
        <span>NHÓM THỰC TẬP</span>
        <strong>{formatGroupCode(group.code)}</strong>
        <small>{cohort.name}</small>
      </div>
    </section>

    <div className="ux7-lumen-stats" aria-label="Số liệu trong nhóm đang chọn">
      <article className="ux7-lumen-stat"><span>Hồ sơ trong nhóm</span><strong>{count}</strong><small>Chỉ tính nhóm hiện tại</small></article>
      <article className="ux7-lumen-stat"><span>Mentor được phân công</span><strong>{mentors}</strong><small>Không suy từ lời mời chờ duyệt</small></article>
      <article className="ux7-lumen-stat"><span>Vai trò đang sử dụng</span><strong className="ux7-lumen-stat__role">{isMentor ? 'Mentor' : 'HR'}</strong><small>Quyền thao tác được kiểm ở nghiệp vụ</small></article>
    </div>

    <div className="ux7-lumen-grid">
      <section className="ux7-lumen-queue" aria-label="Lối vào công việc">
        <div className="ux7-lumen-section-head">
          <div><span className="ux7-lumen-eyebrow">WORKSPACE</span><h4>Bắt đầu từ đây</h4></div>
          <span className="ux7-lumen-caption">Đúng nhóm · Đúng quyền</span>
        </div>
        <div className="ux7-lumen-action-list">
          {actions.map(action => <button key={action.id} type="button" className="ux7-lumen-action" onClick={() => onOpen(action.id)}>
            <span className="ux7-lumen-action__index">{action.number}</span>
            <span className="ux7-lumen-action__body"><strong>{action.label}</strong><small>{action.detail}</small></span>
            <span className="ux7-lumen-action__hint">{action.hint}</span>
            <span className="ux7-lumen-action__arrow" aria-hidden="true">↗</span>
          </button>)}
        </div>
      </section>
      <aside className="ux7-lumen-context" aria-label="Ngữ cảnh và cộng tác">
        <div className="ux7-lumen-section-head"><div><span className="ux7-lumen-eyebrow">NHÓM ĐANG CHỌN</span><h4>Không gian cộng tác</h4></div></div>
        <p>{live ? 'Trao đổi, họp và thông báo được tách thành các khu vực riêng.' : 'Các tính năng cộng tác sẽ xuất hiện khi module được bật trong phạm vi này.'}</p>
        {live && <div className="ux7-lumen-context__actions">
          <button type="button" onClick={() => onOpen('chat')}>Mở trao đổi <span aria-hidden="true">↗</span></button>
          <button type="button" onClick={() => onOpen('meetings')}>Lịch và phòng họp <span aria-hidden="true">↗</span></button>
        </div>}
        <div className="ux7-lumen-context__note">Số liệu chỉ phản ánh nhóm đang chọn. {assignment.kind === 'HR' && 'Hồ sơ chưa phân nhóm được tiếp nhận tại mục Đợt thực tập.'}</div>
      </aside>
    </div>
  </div>;
}
