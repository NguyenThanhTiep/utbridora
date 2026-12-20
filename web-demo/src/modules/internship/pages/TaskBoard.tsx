import {localCalendarDate} from '../../../ui/localDate';
import { formatDateTimeDMY } from '../../../ui/dateFormat';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon, Notice } from '../../../components';
import { DateInput } from '../../../ui/DateInput';
import { PagerNav } from '../../../ui/PagerNav';
import { useReveal } from '../../../useReveal';
import type { WorkspaceAssignment, InternshipGroup, WorkspacePage } from '../types';
import { formatEntityShort, formatGroupCode } from '../displayLabels';
import type { InternshipTask as Task } from '../workflow';
import { accessLost, workflowError, workflowRead } from '../workflow-api';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { SubmissionWorkspace } from './SubmissionWorkspace';
import { WeeklyReports } from './WeeklyReports';
import { AiTaskPlanner } from './AiTaskPlanner';
import {api} from '../../../api';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';
import {ReminderPolicy} from '../../notifications/ReminderPolicy';
import {WorkflowDetailDialog} from '../../cooperation/ui/WorkflowDetailDialog';
import {canLeaveDemand} from '../../cooperation/navigation';
import '../styles.css';
import './task-workbench.css';
import './student-task-drawer.css';
import {
  TASK_CREATE_PRESETS,
  consumeAutofill,
  peekAutofill,
  presetTaskCreateDraft,
  subscribeAutofill,
  suggestTaskCreateDraft,
  type TaskCreateDraft,
} from '../../../ui/formAutofill';
import '../../../ui/form-autofill.css';
type CalendarEvent = { taskId: string; assignmentId: string | null; title: string; dueAt: string; state: string | null };
const stateIcons: Record<string, string> = { NEW: 'calendar', IN_PROGRESS: 'clock', SUBMITTED: 'mail', REVISION_REQUIRED: 'edit', COMPLETED: 'check' };
const states = ['NEW', 'IN_PROGRESS', 'SUBMITTED', 'REVISION_REQUIRED', 'COMPLETED'];
const names: Record<string, string> = { NEW: 'Chưa bắt đầu', IN_PROGRESS: 'Đang làm', SUBMITTED: 'Đã nộp', REVISION_REQUIRED: 'Cần sửa', COMPLETED: 'Hoàn thành' };
const priorities = { LOW: 'Thấp', NORMAL: 'Bình thường', HIGH: 'Cao' };
const deadlineFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const deadline = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? deadlineFormat.format(date) : 'chưa xác định';
};
const taskTitle = (title: string) => title.replace(/^DEMO-[\w-]+\s+[-–—]\s+/i, '').trim() || title;

function forwardTaskListWheel(element: HTMLDivElement | null) {
  if (!element) return;
  const onWheel = (event: WheelEvent) => {
    const scrollRange = element.scrollHeight - element.clientHeight;
    if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.shiftKey
      || event.deltaY <= Math.abs(event.deltaX) || scrollRange <= 1 || scrollRange - element.scrollTop > 1) return;
    // Rounded scroll metrics can leave the browser holding the wheel at the last pixel.
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
    event.preventDefault();
    window.scrollBy({ top: event.deltaY * unit, behavior: 'instant' });
  };
  element.addEventListener('wheel', onWheel, { passive: false });
  return () => element.removeEventListener('wheel', onWheel);
}

// showReports=false: S07 sinh viên (T2-10) mở báo cáo tuần ở S08; Mentor/HR vẫn mở báo cáo ngay trong bảng việc.
type View = 'all' | 'overview' | 'board' | 'list' | 'calendar' | 'reports' | 'create' | 'ai';
type BoardProps = { initialView?: View; assignment?: WorkspaceAssignment; group?: InternshipGroup; student?: boolean; showReports?: boolean; viewerUserId?: string; onTaskChange?: () => void };
export function TaskBoard(props: BoardProps) {
  return <ScopedTaskBoard key={(props.assignment?.id || 'student') + ':' + (props.assignment?.version || '') + ':' + (props.group?.groupId || '')} {...props} />;
}
function ScopedTaskBoard(props: BoardProps) {
  const [denied, setDenied] = useState(false);
  const invalidate = useCallback(() => setDenied(true), []);
  useEffect(() => { window.addEventListener('session-expired', invalidate); return () => window.removeEventListener('session-expired', invalidate); }, [invalidate]);
  return denied ? <section className="panel"><p role="alert">Phiên hoặc quyền truy cập đã thay đổi. Dữ liệu của phạm vi này đã được đóng.</p>
    <button onClick={() => setDenied(false)}>Xác nhận lại quyền truy cập</button></section> : <TaskBoardContent {...props} denied={invalidate} />;
}
function TaskBoardContent({ assignment, group, student = false, showReports = true, initialView = 'all', viewerUserId, onTaskChange, denied }: BoardProps & { denied: () => void }) {
  const focusedAssignment=useNoticeFocus('assignment');
  const [view,setView]=useState<View>(initialView),[query,setQuery]=useState(''),[loading,setLoading]=useState(true),[calendarError,setCalendarError]=useState('');
  const visible=(name:View)=>view==='all' || view===name;
  const [tasks, setTasks] = useState<Task[]>([]), [refresh, setRefresh] = useState(0), [page, setPage] = useState(0), [total, setTotal] = useState(0);
  const [state, setState] = useState(''), [person, setPerson] = useState(''), [until, setUntil] = useState(''), [selected, setSelected] = useState('');
  const [message, setMessage] = useState(''), [events, setEvents] = useState<CalendarEvent[]>([]);
  const [artifactAssignment, setArtifactAssignment] = useState(''), [reports, setReports] = useState(false), [calendarTask, setCalendarTask] = useState('');
  const [month, setMonth] = useState(()=>{const now=new Date();return now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');});
  const [created,setCreated]=useState(0);
  const [calendarLoading,setCalendarLoading]=useState(true),[calendarCase,setCalendarCase]=useState('');
  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  const [caseNames, setCaseNames] = useState<Record<string, string>>({});
  const [userNames, setUserNames] = useState<Record<string, string>>({});
  const [recentTaskIds, setRecentTaskIds] = useState<string[]>([]);
  useEffect(() => { setExpandedDay(null); }, [month, calendarCase]);
  useEffect(() => {
    if (student || assignment?.kind !== 'MENTOR' || !group) return;
    if (peekAutofill('task-create')) setView('create');
    return subscribeAutofill('task-create', () => setView('create'), { consume: false });
  }, [student, assignment?.kind, group?.groupId]);
  useEffect(() => {
    const onTasksUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ groupId?: string; taskIds?: string[] }>).detail;
      const targetGroupId = detail?.groupId;
      if (!targetGroupId || !group || targetGroupId === group.groupId) {
        if (detail?.taskIds?.length) {
          setRecentTaskIds(prev => [...new Set([...detail.taskIds!, ...prev])]);
        }
        setQuery('');
        setState('');
        setPerson('');
        setUntil('');
        setPage(0);
        setRefresh(n => n + 1);
        onTaskChange?.();
      }
    };
    window.addEventListener('utbridora:tasks-updated', onTasksUpdated);
    return () => window.removeEventListener('utbridora:tasks-updated', onTasksUpdated);
  }, [group?.groupId, onTaskChange]);
  useEffect(() => {
    if (!group || !assignment || student) { setCaseNames({}); setUserNames({}); return; }
    const c = new AbortController();
    void workflowRead<{ members?: { caseId: string; studentName: string; studentCode?: string }[]; userNames?: Record<string, string> }>(
      '/t3/groups/' + encodeURIComponent(group.groupId) + '/members', assignment.id, c.signal
    ).then(roster => {
      if (c.signal.aborted || !roster) return;
      const nextCases: Record<string, string> = {};
      for (const m of roster.members || []) {
        if (m.caseId && (m.studentName?.trim() || m.studentCode?.trim())) nextCases[m.caseId] = m.studentName?.trim() || m.studentCode!.trim();
      }
      setCaseNames(nextCases);
      setUserNames(roster.userNames || {});
    }).catch(() => undefined);
    return () => c.abort();
  }, [group?.groupId, assignment?.id, student]);
  const caseLabel = (id: string) => caseNames[id] || 'Hồ sơ ' + formatEntityShort(id);
  const mutation = useWorkflowCommand(assignment?.id, denied), busy = mutation.busy || mutation.pending;
  const reveal = useReveal();
  const calendarRequest = useRef<AbortController | null>(null);
  const listTrigger = useRef<HTMLButtonElement | null>(null);
  const closeDetail = () => {
    calendarRequest.current?.abort();
    setSelected('');
    setArtifactAssignment('');
    setCalendarTask('');
  };
  const changeView = (next: View) => {
    if (next !== view) closeDetail();
    setView(next);
  };
  const returnToList = () => {
    closeDetail();
    requestAnimationFrame(() => listTrigger.current?.focus());
  };
  const openTask = (taskId: string, assignmentId: string) => {
    calendarRequest.current?.abort();
    if(student&&initialView!=='all')setView('board');
    setSelected(taskId); setArtifactAssignment(assignmentId); setCalendarTask(''); if(!student)reveal.request();
  };
  useEffect(()=>{if(!focusedAssignment)return;const c=new AbortController();
    void api<{taskId:string;assignmentId:string}>('/notification-center/task-assignments/'+focusedAssignment,{signal:c.signal}).then(target=>{
      if(!c.signal.aborted&&target.assignmentId===focusedAssignment)openTask(target.taskId,target.assignmentId);
    }).catch(error=>{if(!c.signal.aborted){if(accessLost(error))denied();else setMessage(workflowError(error));}});
    return()=>c.abort();
  },[focusedAssignment,assignment?.id,group?.groupId]);
  const openCalendarTask = (event: CalendarEvent) => {
    if(student&&initialView!=='all')setView('board');
    setSelected(''); setArtifactAssignment(event.assignmentId || ''); setCalendarTask(event.taskId); if(!student)reveal.request();
  };
  useEffect(() => {
    const c = new AbortController(); setMessage(''); setTasks([]); setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: '100' });
    if (person) params.set('caseId',person);
    if (group) params.set('groupId', group.groupId); if (state) params.set('state', state); if (until) params.set('dueUntil', new Date(until + 'T23:59:59').toISOString());
    void workflowRead<WorkspacePage<Task>>('/t3/tasks?' + params, assignment?.id, c.signal).then(p => { if (!c.signal.aborted) { setTasks(p.content); setTotal(p.totalPages); } }).catch(error => { if (!c.signal.aborted) { if (accessLost(error)) denied(); else setMessage(workflowError(error)); } }).finally(()=>{if(!c.signal.aborted)setLoading(false);});
    return () => c.abort();
  }, [assignment?.id, group?.groupId, refresh, page, state, until, person]);
  useEffect(() => {
    const c = new AbortController(); setEvents([]); setCalendarError(''); setCalendarLoading(true); const from = new Date(month + '-01T00:00:00'); if (!Number.isFinite(from.getTime())) {setCalendarLoading(false);return;}
    const end = new Date(from); end.setMonth(end.getMonth() + 1);
    void (async () => { const all: CalendarEvent[] = []; let index = 0, pages = 1; while (index < pages) {
      const params = new URLSearchParams({ from: from.toISOString(), until: end.toISOString(), page: String(index), size: '100' });
      if(calendarCase)params.set('caseId',calendarCase);
      const p = await workflowRead<WorkspacePage<CalendarEvent>>('/t3/calendar?' + params, assignment?.id, c.signal); all.push(...p.content); index++; pages = p.totalPages;
    } if (!c.signal.aborted) setEvents(all); })().catch(error => { if (!c.signal.aborted) { if (accessLost(error)) denied(); else setCalendarError(workflowError(error)); } }).finally(()=>{if(!c.signal.aborted)setCalendarLoading(false);});
    return () => c.abort();
  }, [assignment?.id, month, refresh, calendarCase]);
  useEffect(() => {
    if (!calendarTask) return;
    const c = new AbortController();
    calendarRequest.current = c;
    void workflowRead<Task>('/t3/tasks/' + calendarTask, assignment?.id, c.signal).then(task => {
      if (!c.signal.aborted) { setTasks(current => [...current.filter(t => t.taskId !== task.taskId), task]); setSelected(task.taskId);if(student)setArtifactAssignment(current=>current || task.assignments[0]?.assignmentId || ''); }
    }).catch(error => { if (!c.signal.aborted) { if (accessLost(error)) denied(); else setMessage(workflowError(error)); } });
    return () => {
      c.abort();
      if (calendarRequest.current === c) calendarRequest.current = null;
    };
  }, [calendarTask, assignment?.id]);
  const command = async (path: string, method: string, data: unknown) => { mutation.run(path, data, () => {if(path==='/t3/tasks' && method==='POST')setCreated(n=>n+1);setRefresh(n => n + 1);onTaskChange?.();}, method); };
  const detail = tasks.find(t => t.taskId === selected), people = [...new Set(tasks.flatMap(t => t.assignments.map(a => a.caseId)))];
  const date = new Date(month + '-01T00:00:00'), days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const today=localCalendarDate();
  const isToday=(day:number)=>month+'-'+String(day).padStart(2,'0')===today;
  const monthControl = <label>Tháng<input type="month" value={month} onChange={e => setMonth(e.target.value)} /></label>;
  const calendarGrid = <div role="grid" aria-label="Lịch hạn công việc" className={student ? 'student-task-calendar-grid' : 't3-calendar-grid'}>
    {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'].map(day => <strong role="columnheader" key={day}>{day}</strong>)}
    {Array.from({ length: Number.isFinite(date.getTime()) ? (date.getDay() + 6) % 7 : 0 }, (_, n) => <span className={student ? undefined : 't3-calendar-blank'} aria-hidden="true" key={'blank-' + n} />)}
    {Array.from({ length: Number.isFinite(days) ? days : 0 }, (_, n) => {
      const day = n + 1, dayEvents = events.filter(e => new Date(e.dueAt).getDate() === day);
      return <div role="gridcell" aria-current={isToday(day)?'date':undefined} className={student ? 'panel' : 'panel t3-calendar-cell' + (dayEvents.length ? ' has-events' : '')} key={day}><strong>{day}</strong>
        {dayEvents.map(e => <button key={e.taskId + e.assignmentId} className="text-button" onClick={() => openCalendarTask(e)}>{e.title}{e.state ? ': ' + names[e.state] : ''}</button>)}
      </div>;
    })}
  </div>;
  const recentSet = new Set(recentTaskIds);
  const filtered=tasks
    .filter(t=>t.title.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')))
    .sort((a, b) => {
      const aRecent = recentSet.has(a.taskId) ? 1 : 0;
      const bRecent = recentSet.has(b.taskId) ? 1 : 0;
      return bRecent - aRecent;
    });
  const entries=filtered.flatMap(task=>task.assignments.filter(a=>(!state || a.state===state) && (!person || a.caseId===person)).map(assignment=>({task,assignment})));
  if (student) {
  const columns = states.map(status => ({ status, cards: entries.filter(entry => entry.assignment.state === status) }));
  const dueSoon = entries.filter(({task, assignment}) => !['COMPLETED', 'SUBMITTED'].includes(assignment.state) && Date.parse(task.dueAt) <= Date.now() + 3 * 86400000)
    .sort((a, b) => Date.parse(a.task.dueAt) - Date.parse(b.task.dueAt)).slice(0, 4);
  return <div className="stack workflow-surface student-task-workbench"><h3>Bảng công việc</h3>
    {initialView!=='all'&&<nav className="t3-view-nav" aria-label="Cách xem công việc của tôi"><button type="button" className="secondary" aria-pressed={view!=='calendar'} onClick={()=>setView('board')}>Bảng nhiệm vụ</button><button type="button" className="secondary" aria-pressed={view==='calendar'} onClick={()=>setView('calendar')}>Lịch công việc</button></nav>}
    <div className="student-board-body" hidden={initialView!=='all'&&view==='calendar'}>
    <div className="ws-summary-grid" aria-label="Tiến độ nhiệm vụ đã tải">{columns.map(({status, cards}) => <div className="ws-summary-item" data-state={status} key={status}>
      <span className="student-board-icon"><Icon name={stateIcons[status]} size={18} /></span><div><span>{names[status]}</span><strong>{cards.length}</strong></div>
    </div>)}</div>
    <p className="ws-loaded-count">Số liệu theo bộ lọc và trang hiện tại.</p>
    {dueSoon.length > 0 && <section className="student-board-priorities" aria-label="Nhiệm vụ cần chú ý">
      <h4><Icon name="clock" size={18} /> Sắp hạn hoặc cần xử lý</h4>
      <ul>{dueSoon.map(({task, assignment: a}) => <li key={a.assignmentId}><button type="button" className="text-button"
        aria-label={'Mở nhiệm vụ cần chú ý: ' + taskTitle(task.title)} onClick={() => openTask(task.taskId, a.assignmentId)}>
        <span>{taskTitle(task.title)}</span><time dateTime={task.dueAt}>{new Date(task.dueAt).toLocaleDateString('vi-VN')}</time>
      </button></li>)}</ul>
    </section>}<Notice message={message || calendarError} tone="error" />
    <CommandFeedback command={mutation} />
    {showReports && <button className="secondary" onClick={() => setReports(value => !value)}>{reports ? 'Đóng báo cáo tuần' : 'Mở báo cáo tuần'}</button>}
    {showReports && reports && <WeeklyReports contextId={assignment?.id} groupId={group?.groupId} caseIds={group?.caseIds} student={student} mentor={assignment?.kind === 'MENTOR'} denied={denied} />}
    <div className="button-row student-board-filters"><label>Trạng thái<select value={state} onChange={e => { setState(e.target.value); setPage(0); }}><option value="">Tất cả</option>{states.map(s => <option value={s} key={s}>{names[s]}</option>)}</select></label>
      <label>Hồ sơ được giao<select value={person} onChange={e => setPerson(e.target.value)}><option value="">Tất cả</option>{people.map(p => <option key={p} value={p}>{student && people.length === 1 ? 'Hồ sơ của tôi' : caseLabel(p)}</option>)}</select></label>
      <label>Hạn đến ngày<DateInput aria-label="Hạn đến ngày" type="date" value={until} onChange={e => { setUntil(e.target.value); setPage(0); }} /></label>
      <button className="secondary" disabled={busy} onClick={() => {setRefresh(n => n + 1);onTaskChange?.();}}>Tải lại bảng việc</button></div>
    <div className="student-task-columns">{columns.map(({status, cards}) => <section className="panel" data-state={status} key={status}>
      <h4><Icon name={stateIcons[status]} size={16} />{names[status]}</h4>
      <div className="student-column-cards">
      {cards.map(({task, assignment: a}) => <article key={a.assignmentId} className={selected===task.taskId?'is-selected':''}>
        <button type="button" className="text-button" aria-pressed={selected===task.taskId && artifactAssignment===a.assignmentId} onClick={() => openTask(task.taskId, a.assignmentId)}>{taskTitle(task.title)}</button>
        <p><Icon name="clock" size={14} /> <time dateTime={task.dueAt}>{deadline(task.dueAt)}</time></p>
        {['NEW', 'REVISION_REQUIRED'].includes(a.state) && <button disabled={busy} onClick={() => void command('/t3/assignments/' + a.assignmentId + '/status', 'PATCH', { expectedVersion: a.version, state: 'IN_PROGRESS' })}>Bắt đầu làm</button>}
      </article>)}
      {!cards.length && <p className="student-column-empty">{loading ? 'Đang tải…' : 'Chưa có nhiệm vụ'}</p>}
      </div>
    </section>)}</div>
    <PagerNav page={page} totalPages={total} onChange={setPage} ariaLabel="Phân trang nhiệm vụ" />
    {detail && <WorkflowDetailDialog label={'Chi tiết nhiệm vụ: '+taskTitle(detail.title)} className="student-task-drawer" onClose={closeDetail}>
      <header className="student-drawer-heading"><div><span className="student-drawer-eyebrow">NHIỆM VỤ CỦA TÔI</span><h3>{taskTitle(detail.title)}</h3></div>
        <button type="button" className="secondary" aria-label="Đóng chi tiết" onClick={()=>{if(canLeaveDemand())closeDetail();}}><Icon name="close" size={18}/></button></header>
      <section className="student-task-detail"><p className="student-task-description">{detail.description}</p>
      <p className="student-task-detail-meta"><span>Ưu tiên {priorities[detail.priority].toLowerCase()}</span><span>Hạn {deadline(detail.dueAt)}</span></p>
      {detail.assignments.length>1 && <ul>{detail.assignments.map((a, index) => <li key={a.assignmentId}>
      <button type="button" className="text-button" onClick={() => setArtifactAssignment(a.assignmentId)}>
        Bài nộp và trao đổi · {detail.assignments.length > 1 ? `Hồ sơ ${index + 1} · ` : ''}{names[a.state]}
      </button></li>)}</ul>}
      {detail.assignments.filter(a => a.assignmentId === artifactAssignment).map(a => <SubmissionWorkspace key={a.assignmentId} taskId={detail.taskId} assignment={a}
        contextId={assignment?.id} student={student} mentor={assignment?.kind === 'MENTOR'} denied={denied} viewerUserId={viewerUserId} onChanged={onTaskChange}
        updated={value => {
          setTasks(current => current.map(task => task.taskId === detail.taskId ? { ...task, assignments: task.assignments.map(item => item.assignmentId === value.assignmentId ? value : item) } : task));
          setEvents(current => current.map(event => event.assignmentId === value.assignmentId ? { ...event, state: value.state } : event));
        }} />)}
      </section></WorkflowDetailDialog>}
    {assignment?.kind === 'MENTOR' && group && <CreateTask key={group.groupId + ':' + refresh} group={group} busy={busy} command={command} />}
    </div><section hidden={initialView!=='all'&&view!=='calendar'} className="panel student-board-calendar">
      {student ? <><h3>Lịch công việc</h3>{monthControl}</> : <div className="t3-calendar-toolbar"><h3>Lịch công việc</h3>{monthControl}</div>}
      <div className={student ? undefined : 't3-calendar-scroll'} style={student ? { overflowX: 'auto' } : undefined}>{calendarGrid}</div>
    </section>
  </div>;
  }
  const taskSummary = detail && <div className="stack t3-task-summary">
    <p className="t3-preserve-text">{detail.description}</p>
    <div className="t3-task-facts"><span className="t3-priority" data-priority={detail.priority}>Ưu tiên {priorities[detail.priority].toLowerCase()}</span><span><Icon name="clock" size={14} /> Hạn {deadline(detail.dueAt)}</span></div>
  </div>;
  return <div className={'stack workflow-surface t3-workbench' + (detail ? ' is-detail-open' : '')}><h3>Bảng công việc</h3>
    {assignment&&group&&!assignment.scope.caseId&&<ReminderPolicy groupId={group.groupId} contextId={assignment.id}/>}
    <nav className="t3-view-nav" aria-label="Màn công việc thực tập">{([['overview','Tổng quan nhiệm vụ'],['board','Bảng tiến độ'],['list','Danh sách nhiệm vụ'],['calendar','Lịch công việc'],...(showReports?[['reports','Báo cáo tuần']]:[]),...(assignment?.kind==='MENTOR'&&group?[['create','Giao nhiệm vụ mới']]:[]),...(group&&assignment&&['MENTOR','HR'].includes(assignment.kind)?[['ai','AI chia việc']]:[])] as [View,string][]).map(([id,label])=><button key={id} type="button" className="secondary" aria-pressed={view===id} onClick={()=>changeView(id)}>{label}</button>)}</nav>
    <Notice message={message} tone="error" />
    {detail && <section className="panel stack t3-task-detail" aria-label="Chi tiết nhiệm vụ" ref={reveal.ref}><header className="t3-card-heading"><h3>{taskTitle(detail.title)}</h3>
      {view === 'list' ? <button className="secondary" onClick={returnToList}>Về danh sách</button> : <button className="secondary" onClick={closeDetail}>Đóng chi tiết</button>}</header>
      {(detail.assignments.length > 1 || detail.assignments.length === 1 && !artifactAssignment) &&
        <label className="t3-task-assignee">Sinh viên thực hiện<select value={artifactAssignment} onChange={e => setArtifactAssignment(e.target.value)}>
          <option value="" disabled>Chọn sinh viên…</option>
          {detail.assignments.map(a => <option key={a.assignmentId} value={a.assignmentId}>{caseLabel(a.caseId)} · {names[a.state]}</option>)}
        </select></label>}
      {!detail.assignments.some(a => a.assignmentId === artifactAssignment) && taskSummary}
      {detail.assignments.filter(a => a.assignmentId === artifactAssignment).map(a => <SubmissionWorkspace taskSummary={taskSummary} key={a.assignmentId} taskId={detail.taskId} assignment={a}
        contextId={assignment?.id} student={student} mentor={assignment?.kind === 'MENTOR'} denied={denied}
        caseNames={caseNames} userNames={userNames}
        updated={value => {
          setTasks(current => current.map(task => task.taskId === detail.taskId ? { ...task, assignments: task.assignments.map(item => item.assignmentId === value.assignmentId ? value : item) } : task));
          setEvents(current => current.map(event => event.assignmentId === value.assignmentId ? { ...event, state: value.state } : event));
        }} />)}
      </section>}
    {visible('overview') && <section className="panel stack t3-task-overview" aria-label="Tổng quan nhiệm vụ">
      <header className="t3-card-heading"><div><h3>Theo dõi tiến độ</h3><p className="muted">Số liệu trên trang hiện tại</p></div>
        <button className="secondary" onClick={()=>{setState('SUBMITTED');setPage(0);changeView('board');}}>Xem bài chờ nhận xét</button></header>
      {loading?<p role="status">Đang tải tiến độ…</p>:!message && <dl className="t3-metrics">{states.map(s=><div key={s}><dt><Icon name={stateIcons[s]} size={16} />{names[s]}</dt><dd>{entries.filter(e=>e.assignment.state===s).length}</dd></div>)}</dl>}
    </section>}
    <CommandFeedback command={mutation} />
    <div hidden={(!visible('board') && !visible('list')) || (view === 'list' && !!detail)} className="stack t3-task-results">
    <div className="button-row t3-task-filters">
    <label className="t3-work-search">Tìm nhiệm vụ trên trang<span><Icon name="search" size={16} /><input type="search" placeholder="Nhập tên nhiệm vụ" value={query} onChange={e=>setQuery(e.target.value)}/></span></label>
    <label>Trạng thái<select value={state} onChange={e => { setState(e.target.value); setPage(0); }}><option value="">Tất cả</option>{states.map(s => <option value={s} key={s}>{names[s]}</option>)}</select></label>
      <label>Sinh viên được giao<select value={person} onChange={e => {setPerson(e.target.value);setPage(0);}}><option value="">Tất cả</option>{[...new Set([...(group?.caseIds || []),...people,...(person?[person]:[])])].map(p => <option key={p} value={p}>{caseLabel(p)}</option>)}</select></label>
      <label>Hạn đến ngày<DateInput type="date" aria-label="Hạn đến ngày" value={until} onChange={e => { setUntil(e.target.value); setPage(0); }} /></label>
      <button className="secondary" disabled={busy} onClick={() => setRefresh(n => n + 1)}>Tải lại bảng việc</button></div>
    {loading && <p role="status">Đang tải nhiệm vụ…</p>}
    {!loading && !message && entries.length===0 && <p className="t3-empty">Chưa có nhiệm vụ phù hợp với bộ lọc.</p>}
    {visible('list') && <section aria-label="Danh sách nhiệm vụ" className="panel stack t3-task-list">
      <header className="t3-card-heading"><h3>Danh sách nhiệm vụ</h3><span className="muted">{entries.length} trên trang</span></header>
      {entries.length > 0 && <div ref={forwardTaskListWheel} className="t3-task-list-scroll" role="group" aria-label="Các nhiệm vụ trên trang" tabIndex={0}>
        {entries.map(({task,assignment:a})=><article className={'t3-task-card' + (recentSet.has(task.taskId) ? ' is-recent' : '')} key={a.assignmentId}>
          <div><button className="text-button" onClick={event => {
            listTrigger.current = event.currentTarget;
            openTask(task.taskId,a.assignmentId);
          }}>{taskTitle(task.title)}</button><p>{caseLabel(a.caseId)} · Hạn {deadline(task.dueAt)}</p></div>
          <div className="t3-task-facts">{recentSet.has(task.taskId) && <span className="t3-new-badge">Mới giao</span>}<span className={'t3-state t3-state-'+a.state}>{names[a.state]}</span><span className="t3-priority" data-priority={task.priority}>Ưu tiên {priorities[task.priority].toLowerCase()}</span></div>
        </article>)}
      </div>}
    </section>}
    {visible('board') && <section className="panel stack t3-task-board" aria-label="Bảng tiến độ"><h3>Bảng tiến độ</h3>
    <div hidden={!visible('board')} className="t3-kanban">{states.map(s => <section className="t3-kanban-column" key={s}><h4><span className={'t3-state t3-state-'+s}>{names[s]}</span> <span className="muted">{entries.filter(e=>e.assignment.state===s).length}</span></h4>
      {filtered.flatMap(t => t.assignments.filter(a => a.state === s && (!state || state === s) && (!person || person === a.caseId)).map(a => <article className={'t3-task-card' + (recentSet.has(t.taskId) ? ' is-recent' : '')} key={a.assignmentId}>
        <button type="button" className="text-button" onClick={() => openTask(t.taskId,a.assignmentId)}>{taskTitle(t.title)}</button>
        <div className="t3-task-facts">{recentSet.has(t.taskId) && <span className="t3-new-badge">Mới giao</span>}<span className="t3-priority" data-priority={t.priority}>Ưu tiên {priorities[t.priority].toLowerCase()}</span></div>
        {!student && <p className="t3-kanban-assignee"><Icon name="users" size={14} /> {caseLabel(a.caseId)}</p>}
        <p><Icon name="clock" size={14} /> Hạn {deadline(t.dueAt)}</p>
        {student && ['NEW', 'REVISION_REQUIRED'].includes(a.state) && <button disabled={busy} onClick={() => void command('/t3/assignments/' + a.assignmentId + '/status', 'PATCH', { expectedVersion: a.version, state: 'IN_PROGRESS' })}>Bắt đầu làm</button>}
      </article>))}</section>)}</div></section>}
    <PagerNav page={page} totalPages={total} onChange={setPage} ariaLabel="Phân trang nhiệm vụ" />
    </div>
    <section hidden={!visible('calendar')} className="panel t3-calendar">
      <div className="t3-calendar-layout">
        <div className="t3-calendar-aside">
          <div className="t3-calendar-head">
            <h3>Lịch công việc</h3>
          </div>
          {calendarError && <p role="alert">{calendarError}</p>}
          <div className="t3-calendar-controls">
            <label>Tháng<DateInput type="month" aria-label="Tháng" value={month} onChange={e => setMonth(e.target.value)} /></label>
            <label>Sinh viên trên lịch<select value={calendarCase} onChange={e=>setCalendarCase(e.target.value)}><option value="">Tất cả sinh viên</option>{[...new Set([...(group?.caseIds || []),...people,...(calendarCase?[calendarCase]:[])])].map(id=><option key={id} value={id}>{caseLabel(id)}</option>)}</select></label>
          </div>
          {calendarLoading?<p role="status">Đang tải lịch…</p>:!calendarError && events.length===0 && <p className="t3-empty">Chưa có hạn công việc trong tháng và phạm vi đã chọn.</p>}
        </div>
        {expandedDay !== null && (() => {
          const list = events.filter(e => new Date(e.dueAt).getDate() === expandedDay);
          if (!list.length) return null;
          return <div className="t3-calendar-day-drawer" role="region" aria-label={`Danh sách công việc ngày ${expandedDay}`}>
            <div className="t3-day-drawer-head">
              <strong>Ngày {expandedDay}/{month.split('-')[1]}/{month.split('-')[0]} ({list.length} công việc)</strong>
              <button type="button" className="secondary" onClick={() => setExpandedDay(null)}>Đóng</button>
            </div>
            <div className="t3-day-drawer-list">
              {list.map(e => <button key={e.taskId + e.assignmentId} type="button" className="t3-day-drawer-item" onClick={() => { setExpandedDay(null); openCalendarTask(e); }}>
                <span>{taskTitle(e.title)}</span>
                {e.state && <small>{names[e.state]}</small>}
              </button>)}
            </div>
          </div>;
        })()}
        <div className="t3-month-scroll"><div role="grid" aria-label="Lịch hạn công việc" className="t3-month-grid">
          {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'].map(day => <strong role="columnheader" key={day}>{day}</strong>)}
          {Array.from({ length: Number.isFinite(date.getTime()) ? (date.getDay() + 6) % 7 : 0 }, (_, n) => <span aria-hidden="true" key={'blank-' + n} />)}
          {Array.from({ length: Number.isFinite(days) ? days : 0 }, (_, n) => {
            const day = n + 1;
            const today = new Date();
            const isToday = Number.isFinite(date.getTime()) && today.getFullYear() === date.getFullYear() && today.getMonth() === date.getMonth() && today.getDate() === day;
            const dayEvents = events.filter(e => new Date(e.dueAt).getDate() === day);
            const shown = dayEvents.slice(0, 2);
            const extra = dayEvents.length - shown.length;
            return <div role="gridcell" key={day} className={isToday ? 'is-today' : undefined}>
              <div className="t3-day-top"><strong>{day}</strong>{dayEvents.length > 2 && <span className="t3-day-badge">{dayEvents.length}</span>}</div>
              {shown.map(e => <button key={e.taskId + e.assignmentId} className="text-button" title={taskTitle(e.title)} onClick={() => openCalendarTask(e)}><span>{taskTitle(e.title)}</span>{e.state && <small>{names[e.state]}</small>}</button>)}
              {extra > 0 && <button type="button" className="t3-day-more" onClick={() => setExpandedDay(day)}>+{extra} công việc khác</button>}
            </div>;
          })}
          {Array.from({ length: Number.isFinite(date.getTime()) && Number.isFinite(days) ? (7 - ((((date.getDay() + 6) % 7) + days) % 7)) % 7 : 0 }, (_, n) => <span aria-hidden="true" key={'trail-' + n} />)}
        </div></div>
      </div>
    </section>
    {showReports && <section hidden={!visible('reports')} className="panel stack t3-task-reports" aria-label="Báo cáo tuần">
      <header className="t3-card-heading"><h3>Báo cáo tuần</h3><button className="secondary" aria-expanded={reports} onClick={() => setReports(value => !value)}>{reports ? 'Đóng báo cáo tuần' : 'Mở báo cáo tuần'}</button></header>
      {reports && <WeeklyReports contextId={assignment?.id} groupId={group?.groupId} caseIds={group?.caseIds} student={student} mentor={assignment?.kind === 'MENTOR'} denied={denied} />}
    </section>}
    {assignment?.kind === 'MENTOR' && group && <div hidden={!visible('create')}><CreateTask key={group.groupId+':'+created} group={group} busy={busy} command={command} caseNames={caseNames} /></div>}
    {group && assignment && ['MENTOR', 'HR'].includes(assignment.kind) && <div hidden={!visible('ai')}><AiTaskPlanner key={group.groupId + ':ai'} groupId={group.groupId} contextId={assignment.id} onCommitted={res => { setRecentTaskIds(prev => [...new Set([...res.tasks.map(t => t.taskId), ...prev])]); setQuery(''); setState(''); setPerson(''); setUntil(''); setPage(0); setCreated(n => n + 1); setRefresh(n => n + 1); onTaskChange?.(); }} onViewBoard={() => changeView('board')} /></div>}
  </div>;
}
function CreateTask({ group, busy, command, caseNames }: { group: InternshipGroup; busy: boolean; command: (path: string, method: string, data: unknown) => Promise<void>; caseNames?: Record<string, string> }) {
  const [title, setTitle] = useState(''), [description, setDescription] = useState(''), [due, setDue] = useState(''), [priority, setPriority] = useState('NORMAL'), [cases, setCases] = useState<string[]>([]);
  const [assistOpen, setAssistOpen] = useState(false), [assistPrompt, setAssistPrompt] = useState(''), [assistStatus, setAssistStatus] = useState('');
  const applyTaskDraft = (draft: TaskCreateDraft, statusText: string) => {
    setTitle(draft.title);
    setDescription(draft.description);
    setPriority(draft.priority);
    if (draft.due) setDue(draft.due);
    setAssistStatus(statusText);
  };
  useEffect(() => {
    const pending = consumeAutofill('task-create');
    if (pending) applyTaskDraft(pending, 'Đã nhận mẫu nhiệm vụ từ Trợ lý UTBridora — hãy chọn sinh viên và kiểm tra lại hạn nộp.');
    return subscribeAutofill('task-create', incoming => applyTaskDraft(incoming, 'Đã nhận mẫu nhiệm vụ từ Trợ lý UTBridora — hãy chọn sinh viên và kiểm tra lại hạn nộp.'));
  }, [group.groupId]);
  const submit = (event: FormEvent) => { event.preventDefault(); if (cases.length) void command('/t3/tasks', 'POST', { groupId: group.groupId, title, description, dueAt: new Date(due).toISOString(), priority, caseIds: cases, lateAllowed: true }); };
  return <form className="panel" onSubmit={submit}><h3>Giao nhiệm vụ cho nhóm {formatGroupCode(group.code)}</h3>
    <section className="utb-autofill-box" aria-label="Điền mẫu nhiệm vụ nhanh">
      <div className="utb-autofill-head">
        <strong>Điền mẫu nhiệm vụ nhanh <span className="utb-autofill-badge">Tự điền nhanh</span></strong>
        <button type="button" className="secondary" disabled={busy} aria-expanded={assistOpen} onClick={() => setAssistOpen(v => !v)}>{assistOpen ? 'Thu gọn' : 'Chọn mẫu nhanh'}</button>
      </div>
      {assistStatus && <p className="utb-autofill-status" role="status">{assistStatus}</p>}
      {assistOpen && <>
        <div className="utb-autofill-chips">
          {TASK_CREATE_PRESETS.map(p => <button key={p.id} type="button" className="secondary" disabled={busy} onClick={() => applyTaskDraft(presetTaskCreateDraft(p), `Đã điền mẫu "${p.label}". Chọn sinh viên bên dưới để giao.`)}>{p.label}</button>)}
        </div>
        <div className="utb-autofill-input-row">
          <input type="text" maxLength={240} disabled={busy} aria-label="Mô tả ngắn nhiệm vụ cần điền mẫu" placeholder="Ví dụ: Kiểm thử luồng đăng nhập ưu tiên cao" value={assistPrompt} onChange={e => setAssistPrompt(e.target.value)} />
          <button type="button" className="secondary" disabled={busy || assistPrompt.trim().length < 4} onClick={() => applyTaskDraft(suggestTaskCreateDraft(assistPrompt), 'Đã tự điền tiêu đề, mô tả tiêu chí và hạn mặc định (+5 ngày).')}>Điền mẫu</button>
        </div>
      </>}
    </section>
    <fieldset disabled={busy}>
    <label>Tiêu đề<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label><label>Mô tả<textarea required maxLength={10000} value={description} onChange={e => setDescription(e.target.value)} /></label>
    <label>Hạn hoàn thành<DateInput type="datetime-local" aria-label="Hạn hoàn thành" required value={due} onChange={e => setDue(e.target.value)} /></label><label>Ưu tiên<select value={priority} onChange={e => setPriority(e.target.value)}><option value="LOW">Thấp</option><option value="NORMAL">Bình thường</option><option value="HIGH">Cao</option></select></label>
    <fieldset><legend>Sinh viên được giao · đã chọn {cases.length}/{group.caseIds.length}</legend><div className="button-row"><button type="button" className="secondary" onClick={()=>setCases([...group.caseIds])}>Chọn tất cả sinh viên trong nhóm</button><button type="button" className="secondary" onClick={()=>setCases([])}>Bỏ chọn sinh viên</button></div><div style={{maxHeight:280,overflow:'auto'}}>{group.caseIds.map(id => <label key={id}><input type="checkbox" checked={cases.includes(id)} onChange={e => setCases(e.target.checked ? [...cases, id] : cases.filter(v => v !== id))} />{caseNames?.[id] || 'Hồ sơ ' + formatEntityShort(id)}</label>)}</div></fieldset>
    <button disabled={!cases.length}>Giao nhiệm vụ</button></fieldset></form>;
}
