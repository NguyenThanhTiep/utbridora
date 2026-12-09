import {useEffect, useState, type ReactNode} from 'react';
import type {Cohort, InternshipGroup, WorkspaceAssignment} from '../types';
import {formatGroupCode} from '../displayLabels';
import {Badge, Notice} from '../../workspace-ui';
import {WorkspaceHeader, WorkspaceViews} from '../../workspace-ui/WorkspaceViews';
import {WeeklyReports} from './WeeklyReports';
import {GroupChat} from '../../collaboration/GroupChat';

export function GroupWorkspaceDetail({assignment, cohort, group, members, tasks, mentors, live, back, denied, initialView, onViewChange}: {
  assignment: WorkspaceAssignment; cohort: Cohort; group: InternshipGroup;
  members: ReactNode; tasks: ReactNode; mentors: ReactNode; live: boolean; back: () => void; denied: () => void;
  initialView?: string; onViewChange?: (view:string)=>void;
}) {
  const [view, setView] = useState(live ? initialView || 'overview' : 'members'), [busy, setBusy] = useState(false);
  useEffect(() => {if (!live) setView('members');}, [live]);
  useEffect(() => {
    if (!busy) return;
    const leave = (event: Event) => event.preventDefault();
    const unload = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = '';};
    window.addEventListener('demand-before-leave', leave); window.addEventListener('beforeunload', unload);
    return () => {window.removeEventListener('demand-before-leave', leave); window.removeEventListener('beforeunload', unload);};
  }, [busy]);
  const communication = ['chat','meetings','notifications'].includes(view);
  return <section className="enterprise-workspace internship-group-detail" aria-label="Không gian nhóm thực tập">
    <WorkspaceHeader eyebrow={'Thực tập / ' + cohort.code + ' / ' + (assignment.kind === 'MENTOR' ? 'Mentor' : 'HR')}
      title={'Nhóm ' + formatGroupCode(group.code)} description={cohort.name}>
      <dl className="internship-facts ws-header-facts"><div><dt>Hồ sơ thực tập</dt><dd>{group.caseIds.length}</dd></div><div><dt>Mentor được phân công</dt><dd>{new Set(group.mentorUserIds).size}</dd></div></dl>
      <Badge tone="success">Phân công hiện hành</Badge>
      <button type="button" className="secondary" disabled={busy} onClick={back}>Về danh sách nhóm</button>
    </WorkspaceHeader>
    {busy && !communication && <Notice>Trao đổi hoặc cuộc họp đang hoạt động. Nội dung và phiên kết nối được giữ khi chuyển tab.</Notice>}
    <WorkspaceViews label="Điều hướng nhóm thực tập" value={view} onChange={next => {
      setView(next); onViewChange?.(next);
    }} items={[
      {id:'overview', label:'Tổng quan', content:<><div className="ws-summary-grid">
        <div className="ws-summary-item"><span>Hồ sơ trong nhóm</span><strong>{group.caseIds.length}</strong></div>
        <div className="ws-summary-item"><span>Mentor được phân công</span><strong>{new Set(group.mentorUserIds).size}</strong></div>
        <div className="ws-summary-item"><span>Vai trò của bạn</span><strong>{assignment.kind === 'MENTOR' ? 'Mentor' : 'HR'}</strong></div>
      </div><div className="ws-next-step"><strong>Làm việc trong đúng phạm vi nhóm</strong><p>Chọn nhiệm vụ, báo cáo hoặc trao đổi. Việc nộp, duyệt và công bố vẫn được thực hiện ở từng nghiệp vụ.</p></div>
        {assignment.kind === 'HR' && <p>Hồ sơ chưa phân nhóm được tiếp nhận tại mục Đợt thực tập; số liệu ở đây chỉ gồm nhóm đang chọn.</p>}</>},
      {id:'members',label:'Thành viên',content:<>{members}{mentors}</>},
      ...(live ? [{id:'tasks',label:'Nhiệm vụ',content:tasks},
        {id:'reports',label:'Báo cáo',content:<WeeklyReports contextId={assignment.id} caseIds={group.caseIds} student={false} mentor={assignment.kind === 'MENTOR'} denied={denied}/>},
        {id:'chat',label:'Trao đổi',content:null},{id:'meetings',label:'Lịch họp',content:null},{id:'notifications',label:'Thông báo',content:null},
        {id:'evaluations',label:'Đánh giá',content:<div className="ws-next-step"><strong>Đánh giá và quyền công bố</strong><p>Mở màn đánh giá theo phân công hiện hành để chấm rubric hoặc quản lý quyền hiển thị. Kết quả không được suy ra từ nhiệm vụ hay cuộc họp.</p><a href="/workspace/evaluations">Mở đánh giá theo phân công →</a></div>}]:[])
    ]} shared={{ids:['chat','meetings','notifications'],content:<GroupChat embedded view={view === 'notifications' ? 'notifications' : view === 'meetings' ? 'meetings' : 'chat'}
      userId={assignment.userId} groupId={group.groupId} contextId={assignment.id} onBusyChange={setBusy}/>}}/>

  </section>;
}
