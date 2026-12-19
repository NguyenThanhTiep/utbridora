import {useEffect, useRef, useState, type ReactNode} from 'react';
import {Icon} from '../../../components';
import type {Cohort, InternshipGroup, WorkspaceAssignment} from '../types';
import {groupInScope} from '../access';
import {formatGroupTitle} from '../displayLabels';
import {Badge, Notice} from '../../workspace-ui';
import {WorkspaceViews} from '../../workspace-ui/WorkspaceViews';
import {useWorkspacePageVisible} from '../../../routing/BrowserRouting';
import {WeeklyReports} from './WeeklyReports';
import {LumenGroupOverview} from './LumenGroupOverview';
import {GroupChat} from '../../collaboration/GroupChat';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';
import {CommandFeedback, useWorkflowCommand} from '../useWorkflowCommand';

export function GroupWorkspaceDetail({assignment, cohort, group, members, tasks, mentors, live, back, denied, initialView, onViewChange, viewerName,
  groupTitle = formatGroupTitle(group), cohortTitle = cohort.name, onGroupRenamed, onReloadGroup, canInviteMentor}: {
  assignment: WorkspaceAssignment; cohort: Cohort; group: InternshipGroup;
  members: ReactNode; tasks: ReactNode; mentors: ReactNode; live: boolean; back: () => void; denied: () => void;
  initialView?: string; onViewChange?: (view:string)=>void; groupTitle?: string; cohortTitle?: string; viewerName?: string;
  onGroupRenamed?: (name: string, version: number) => void; onReloadGroup?: () => void;
  canInviteMentor?: boolean;
}) {
  const focusedTask=useNoticeFocus('assignment'),focusedReport=useNoticeFocus('case');
  const allowedViews = live ? ['overview', 'members', 'tasks', 'reports', 'chat', 'meetings'] : ['members'];
  const [view, setView] = useState(live && initialView && allowedViews.includes(initialView) ? initialView : live ? 'overview' : 'members'), [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pageVisible = useWorkspacePageVisible();
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const rename = useWorkflowCommand(assignment.id, denied);
  const renameLocked = rename.busy || rename.pending;
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {if (!live) setView('members');}, [live]);
  useEffect(()=>{if(live&&focusedTask)setView('tasks');else if(live&&focusedReport&&group.caseIds.includes(focusedReport))setView('reports');},[live,focusedTask,focusedReport,group.caseIds]);
  useEffect(() => {
    if (!busy) return;
    const leave = (event: Event) => { if (pageVisible) event.preventDefault(); };
    const unload = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = '';};
    window.addEventListener('demand-before-leave', leave); window.addEventListener('beforeunload', unload);
    return () => {window.removeEventListener('demand-before-leave', leave); window.removeEventListener('beforeunload', unload);};
  }, [busy, pageVisible]);
  const communication = ['chat','meetings'].includes(view);
  const {enterpriseOrgId, termId} = assignment.scope;
  const mentorInvitationScope = live && canInviteMentor && assignment.kind === 'HR' && assignment.active
    && assignment.id && enterpriseOrgId && termId && groupInScope(group, cohort, assignment)
    ? {contextId: assignment.id, enterpriseOrgId, termId, groupId: group.groupId} : undefined;
  return <section className={'enterprise-workspace internship-group-detail ux7-lumen-scope' + (communication ? ' is-communication-view' : '')} aria-label="Không gian nhóm thực tập">
    <header className="gd-compact-header">
      <div className="gd-compact-header__left">
        <button type="button" className="gd-back-btn" disabled={busy || renameLocked} onClick={back} aria-label="Về danh sách nhóm">
          <Icon name="arrow-left" size={15} className="gd-back-icon" />
          <span>Danh sách nhóm</span>
        </button>
        <span className="gd-header-divider" aria-hidden="true" />
        <div className="gd-compact-header__title">
          <h2 ref={heading} tabIndex={-1}>{groupTitle}</h2>
          <p className="gd-subtitle">{cohortTitle}</p>
        </div>
      </div>
      <div className="gd-compact-header__meta">
        {onGroupRenamed && <button type="button" className="secondary" aria-expanded={nameDraft !== null}
          aria-controls={nameDraft !== null ? 't3-rename-group' : undefined} disabled={busy || renameLocked} onClick={() => {
            rename.setMessage(''); setNameDraft(groupTitle);
          }}><Icon name="edit" size={15} /> Đổi tên nhóm</button>}
        <Badge tone="success">Đang hoạt động</Badge>
      </div>
    </header>
    {onGroupRenamed && nameDraft !== null && <form id="t3-rename-group" className="panel t3-group-rename"
      onSubmit={event => {
        event.preventDefault();
        const name = nameDraft.trim();
        if (!name || renameLocked) return;
        rename.run<{ groupId: string; name: string; version: number }>('/t3/groups/' + encodeURIComponent(group.groupId) + '/name',
          { name, expectedVersion: group.version }, result => {
            if (result.groupId !== group.groupId || result.name !== name || !Number.isSafeInteger(result.version)
              || result.version < group.version) { rename.setMessage('Không thể xác nhận tên nhóm đã lưu. Hãy tải lại nhóm.'); return; }
            onGroupRenamed(name, result.version);
            setNameDraft(null);
            heading.current?.focus({ preventScroll: true });
          });
      }}>
      <label>Tên nhóm<input autoFocus required maxLength={100} value={nameDraft} disabled={renameLocked} onChange={event => setNameDraft(event.target.value)} /></label>
      <div className="button-row"><button disabled={renameLocked || !nameDraft.trim()}>Lưu tên</button>
        <button type="button" className="secondary" disabled={renameLocked} onClick={() => {
          setNameDraft(null); heading.current?.focus({ preventScroll: true });
        }}>Hủy</button>
        {rename.failureStatus === 409 && onReloadGroup && <button type="button" className="secondary" onClick={onReloadGroup}>Tải lại nhóm</button>}
      </div>
      <CommandFeedback command={rename} />
    </form>}
    {busy && !communication && <Notice>Trao đổi hoặc cuộc họp đang hoạt động. Nội dung và phiên kết nối được giữ khi chuyển tab.</Notice>}
    <WorkspaceViews label="Điều hướng nhóm thực tập" value={view} onChange={next => {
      setView(next); onViewChange?.(next);
    }} items={[
      {id:'overview', label:'Tổng quan', content:<LumenGroupOverview
        assignment={assignment} cohort={cohort} group={group} live={live}
        onOpen={next => {setView(next); onViewChange?.(next);}} />},
      {id:'members',label:'Thành viên',content:<div className="gd-members-stack">{members}{mentors}</div>},
      ...(live ? [{id:'tasks',label:'Nhiệm vụ',content:tasks},
        {id:'reports',label:'Báo cáo',content:<WeeklyReports contextId={assignment.id} groupId={group.groupId} caseIds={group.caseIds} student={false} mentor={assignment.kind === 'MENTOR'} denied={denied}/>},
        {id:'chat',label:'Trao đổi',content:null},{id:'meetings',label:'Lịch họp',content:null}]:[])
    ]} shared={{ids:['chat','meetings'],content:<GroupChat embedded visible={view === 'chat'} view={view === 'meetings' ? 'meetings' : 'chat'}
      userId={assignment.userId} viewerName={viewerName} groupId={group.groupId} groupTitle={groupTitle} contextId={assignment.id}
      mentorInvitationScope={mentorInvitationScope} onOpenTasks={() => { setView('tasks'); onViewChange?.('tasks'); }} onBusyChange={setBusy}/>}}/>

  </section>;
}
