import { formatDateTimeDMY } from '../../../ui/dateFormat';
import { useState } from 'react';
import { Icon } from '../../../components';
import { canLeaveDemand } from '../navigation';
import '../portal/features.css';
import { SchoolPlacementFollowUp } from './SchoolPlacementFollowUp';

export function WorkspaceHandoff({ link, placementId, effectiveAt, locked, schoolOrgId, termId, placementState }: {
  link: { state: 'WAITING_HANDOFF' | 'AVAILABLE'; route: string | null; caseId?: string | null }; placementId: string; effectiveAt: string; locked: boolean;
  schoolOrgId?: string; termId?: string; placementState?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const caseId = link.caseId ?? link.route?.split('/').pop();
  const available = link.state === 'AVAILABLE' && !!link.route && /^\/workspace\/cases\/[0-9a-f-]{36}$/i.test(link.route)
    && link.route === `/workspace/cases/${caseId}`;
  return <div className={'portal-handoff ' + (available ? 'is-ready' : 'is-waiting')}>
    {!available && <p className="handoff-waiting">Đang chờ bàn giao sang không gian thực tập.</p>}
    {available && <p className="portal-handoff-ready"><Icon name="check-circle" size={18} />Không gian thực tập đã sẵn sàng.</p>}
    <p className="portal-handoff-access-note">
      {available
        ? <><strong>Phân biệt trạng thái bàn giao và quyền truy cập:</strong> Hồ sơ tiếp nhận đã được chuyển sang Không gian thực tập. Để mở hồ sơ thành công, tài khoản cần được phân công vai trò <strong>HR thực tập</strong> đúng trường/kỳ hoặc <strong>Mentor</strong> phụ trách nhóm của sinh viên.</>
        : 'Hồ sơ tiếp nhận đã được duyệt nhưng chưa hoàn tất đồng bộ sang Không gian thực tập. Vui lòng kiểm tra lại sau khi hệ thống hoàn tất bàn giao.'}
    </p>
    <div className="button-row"><button type="button" className="secondary" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>Chi tiết bàn giao</button>
      {available && <a className="button t5-btn-teal" href={link.route!} aria-disabled={locked} onClick={event => { if (locked || !canLeaveDemand()) event.preventDefault(); }}>Mở hồ sơ thực tập<Icon name="arrow-right" size={15} /></a>}
    </div>
    {expanded && <section className="portal-handoff-details" aria-label="Chi tiết bàn giao không gian thực tập">
      <h4>Bàn giao sang không gian thực tập</h4>
      <dl className="portal-key-values"><div><dt>Nguồn</dt><dd>Hồ sơ tiếp nhận thực tập</dd></div>
        <div><dt>Điểm đến</dt><dd>Không gian thực tập</dd></div>
        <div><dt>Trạng thái bàn giao</dt><dd>{available ? 'Đã bàn giao' : 'Đang chờ bàn giao'}</dd></div>
        <div><dt>Hiệu lực từ</dt><dd>{formatDateTimeDMY(effectiveAt)}</dd></div>
        <div><dt>Quyền mở hồ sơ</dt><dd>Kiểm tra theo phân công HR (đúng trường/kỳ) hoặc Mentor (đúng nhóm) khi mở hồ sơ</dd></div>
      </dl><p>Quyền giao việc và nộp bài được kiểm tra khi mở hồ sơ thực tập.</p>
      {available && schoolOrgId && termId && caseId && <SchoolPlacementFollowUp org={schoolOrgId} termId={termId} caseId={caseId} placementId={placementId} placementState={placementState} />}
    </section>}
  </div>;
}
