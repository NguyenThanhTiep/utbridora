import {useBrowserRouting} from '../../../routing/BrowserRouting';
import {readRoute} from '../../../routing/routes';
import {AiDraftPreview, useAiPreview, type AiReviewPreview} from '../AiDraftPreview';
import {caseStateLabel} from '../displayLabels';
import { DateInput } from '../../../ui/DateInput';
import { formatDateDMY, formatDateTimeDMY } from '../../../ui/dateFormat';
import { academicTermScopeLabel } from '../../../ui/academicTerms';
import '../../../ui/guide-toggle.css';

// Case choices must stay distinguishable: keep the term code unless a readable term name exists.
const termChoiceLabel = (code: string) => { const label = academicTermScopeLabel(code); return label === 'Kỳ thực tập' ? code : label; };
import { useEffect, useRef, useState, type Ref } from 'react';
import { api } from '../../../api';
import { Icon } from '../../../components';
import { useReveal } from '../../../useReveal';
import { accessLost, workflowError, workflowPages, workflowRead } from '../workflow-api';
import { mondayDate, textWithin, uuidPattern, validVersion, type InternshipTask, type WeeklyReport, type ReportReview, type ReportFile } from '../workflow';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import { ReportEvidence } from './ReportEvidence';
import { FileDropzone } from '../../../ui/FileDropzone';
import { WeeklyReportShare } from '../../collaboration/WeeklyReportShare';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';
import '../styles.css';
import '../../workspace-ui/enterprise-workspace.css';

const reportStatus = (state: string) => ({DRAFT: 'Bản nháp', SUBMITTED: 'Đã nộp', REVIEWED: 'Đã nhận xét'} as Record<string,string>)[state] || state;
type StudentIdentity = { name?: string; code?: string };
type CaseLabel = { caseId: string; displayName: string | null; studentCode: string | null };
import './task-workbench.css';
import { StudentWeeklyReports } from './StudentWeeklyReports';
import { canLeaveDemand } from '../../cooperation/navigation';

type GroupRosterMeta = {
  members?: Array<{ caseId: string; studentName?: string; studentCode?: string }>;
  userNames?: Record<string, string>;
};

export function WeeklyReports({ contextId, groupId, caseIds, student, mentor, denied }: {
  contextId?: string; groupId?: string; caseIds?: string[]; student: boolean; mentor: boolean; denied: () => void;
}) {
  const focusedCase=useNoticeFocus('case');
  const browserRoute=useBrowserRouting()?.route||readRoute(location.pathname,location.search,location.hash);
  const focusedWeek=browserRoute.kind==='workspace'?browserRoute.weekStart:undefined;
  const [caseLabels,setCaseLabels]=useState<Record<string,string>>({});
  const [caseIdentities,setCaseIdentities]=useState<Record<string,StudentIdentity>>({});
  const guided = !student && !!groupId;
  const [choices, setChoices] = useState(caseIds || []), [caseId, setCaseId] = useState(guided ? '' : caseIds?.[0] || ''), [lookup, setLookup] = useState('');
  const reveal = useReveal();
  const shellRef = useRef<HTMLElement>(null);
  const [rosterIdentities, setRosterIdentities] = useState<Record<string, StudentIdentity>>({});
  const [rosterBusy, setRosterBusy] = useState(guided);
  const [userNames, setUserNames] = useState<Record<string, string>>({});
  const [message, setMessage] = useState(''), [attempt, setAttempt] = useState(0), [lookupId, setLookupId] = useState('');
  const [sharing, setSharing] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false), [choicesBusy, setChoicesBusy] = useState(false);

  useEffect(() => {
    setRosterIdentities({}); setUserNames({});
    if (!groupId || student) return;
    const c = new AbortController(); setRosterBusy(true);
    void workflowRead<GroupRosterMeta>('/t3/groups/' + encodeURIComponent(groupId) + '/members', contextId, c.signal)
      .then(roster => {
        if (c.signal.aborted) return;
        const map: Record<string, StudentIdentity> = {};
        for (const m of roster.members || []) {
          if (m.caseId) map[m.caseId] = { name:m.studentName?.trim(), code:m.studentCode?.trim() };
        }
        setRosterIdentities(map);
        setUserNames(roster.userNames || {});
      })
      .catch(() => { /* fallback to the student label if roster unavailable */ })
      .finally(() => { if (!c.signal.aborted) setRosterBusy(false); });
    return () => c.abort();
  }, [groupId, contextId, student]);

  useEffect(()=>{if(!focusedCase)return;if(student)setLookupId(focusedCase);else if(caseIds?.includes(focusedCase))setCaseId(focusedCase);},[focusedCase,student,caseIds]);
  useEffect(() => {
    if (caseIds&&!student) { setChoices(caseIds); setChoicesBusy(false); return; }
    const c = new AbortController(); setMessage(''); setChoicesBusy(true);
    // All pages, independent of board filters. Canonical API still enforces student ownership.
    const read=student?workflowPages<{caseId:string;enterpriseName?:string;schoolName?:string;termCode?:string;state?:string}>('/t3/me/cases',undefined,c.signal).then(rows=>{
        if(!c.signal.aborted)setCaseLabels(Object.fromEntries(rows.map(row=>[row.caseId,[row.enterpriseName,row.termCode?termChoiceLabel(row.termCode):null,row.state?caseStateLabel(row.state):null].filter(Boolean).join(' · ')])));
        return rows.filter(row=>!caseIds||caseIds.includes(row.caseId)).map(row=>row.caseId);
      })
      :workflowPages<InternshipTask>('/t3/tasks',undefined,c.signal).then(tasks=>tasks.flatMap(task=>task.assignments.map(a=>a.caseId)));
    void read.then(ids=>{if(!c.signal.aborted)setChoices([...new Set(ids)]);})
      .catch(error=>{if(!c.signal.aborted){if(accessLost(error))denied();else setMessage(workflowError(error));}})
      .finally(()=>{if(!c.signal.aborted)setChoicesBusy(false);});
    return()=>c.abort();
  }, [caseIds, attempt,student,contextId]);
  useEffect(()=>{
    if(student)return;
    const c=new AbortController();setCaseIdentities({});
    const ids=choices.filter(id=>uuidPattern.test(id));
    void(async()=>{try{
      const identities:Record<string,StudentIdentity>={};
      for(let start=0;start<ids.length;start+=50){
        const batch=ids.slice(start,start+50),rows=await workflowRead<CaseLabel[]>('/t3/case-labels?caseIds='+batch.join(','),contextId,c.signal);
        if(c.signal.aborted)return;
        if(rows.some(row=>!batch.includes(row.caseId))){denied();return;}
        for(const row of rows)identities[row.caseId]={name:row.displayName?.trim(),code:row.studentCode?.trim()};
      }
      if(!c.signal.aborted)setCaseIdentities(identities);
    }catch(error){if(!c.signal.aborted&&accessLost(error))denied();}})();
    return()=>c.abort();
  },[student,contextId,choices.join('|')]);
  useEffect(() => {
    if (guided) {
      if (caseId && !choices.includes(caseId)) setCaseId('');
    } else if (choices.length > 0 && (!caseId || !choices.includes(caseId))) {
      setCaseId(choices[0]);
    }
  }, [choices, caseId, guided]);

  useEffect(() => {
    if (!lookupId || !student) { setLookupBusy(false); return; }
    const c = new AbortController(); setMessage(''); setLookupBusy(true);
    void workflowRead<{ caseId: string }>('/t3/cases/' + lookupId, undefined, c.signal).then(value => {
      if (c.signal.aborted) return;
      if (value.caseId !== lookupId) { denied(); return; }
      setChoices(previous => [...new Set([...previous, value.caseId])]); setCaseId(value.caseId);
    }).catch(error => { if (!c.signal.aborted) { if (accessLost(error)) denied(); else setMessage(workflowError(error)); } })
      .finally(() => { if (!c.signal.aborted) setLookupBusy(false); });
    return () => c.abort();
  }, [lookupId, attempt, student]);

  const studentName = (id: string) => caseIdentities[id]?.name || rosterIdentities[id]?.name;
  const studentCode = (id: string) => caseIdentities[id]?.code || rosterIdentities[id]?.code;
  const studentLabel = (id: string) => (student ? caseLabels[id] : studentName(id) || studentCode(id))
    || (guided ? `Sinh viên ${choices.indexOf(id) + 1}` : 'Hồ sơ #' + id.slice(-6).toUpperCase());
  const reviewerLabel = (id: string) => userNames[id] || ('Mentor #' + id.slice(-6).toUpperCase());
  const usePills = !guided && !student && choices.length > 0 && choices.length <= 8;
  const activeCase = choices.includes(caseId) ? caseId : '';
  function revealStep() {
    reveal.request();
    requestAnimationFrame(() => shellRef.current?.querySelector<HTMLElement>('[data-report-step-heading]')?.focus({ preventScroll: true }));
  }
  function selectCase(id: string) {
    setCaseId(id);
    if (guided) revealStep();
  }

  return <section className={'panel stack t3-workflow enterprise-workspace wr-shell'+(student?' wr-student-shell':'')} ref={shellRef}>
    {(!guided || !activeCase) && (
      <header className="wr-topbar" ref={reveal.ref}>
        <div className="wr-topbar__title">
          <h3 data-report-step-heading={guided && !activeCase ? true : undefined} tabIndex={guided && !activeCase ? -1 : undefined}>Báo cáo tuần</h3>
          <p className="wr-topbar__sub">
            {student
              ? 'Tạo, cập nhật và nộp báo cáo tiến độ thực tập theo từng tuần.'
              : choices.length > 0
                ? (guided ? `Chọn sinh viên để xem báo cáo (${choices.length} sinh viên).` : `Theo dõi báo cáo thực tập của ${choices.length} sinh viên trong nhóm.`)
                : 'Chưa có sinh viên nào trong phạm vi báo cáo.'}
          </p>
        </div>
        {mentor && <a className="wr-bulk-link" href="/workspace/operations" onClick={e=>{if(!canLeaveDemand())e.preventDefault();}}>
          Nhận xét báo cáo của nhiều sinh viên <Icon name="arrow-right" size={16}/>
        </a>}
        {!guided && !usePills && choices.length > 0 && (
          <label className="wr-select-wrap">
            <span>{student ? 'Hồ sơ thực tập' : 'Sinh viên'}</span>
            <select disabled={sharing} value={caseId} onChange={event => {if(!student||canLeaveDemand())setCaseId(event.target.value);}}>
              <option value="">Chọn sinh viên…</option>
              {choices.map(id => <option key={id} value={id}>{studentLabel(id)}</option>)}
            </select>
          </label>
        )}
      </header>
    )}

    {message && <p role="alert">{message}</p>}

    {guided && !activeCase && (
      <section className="wr-step wr-student-picker" aria-label="Chọn sinh viên">
        {(choicesBusy || rosterBusy) && <p role="status" className="wr-muted">Đang tải sinh viên…</p>}
        {!choicesBusy && !rosterBusy && !message && choices.length === 0 && <p className="wr-muted">Nhóm chưa có sinh viên để xem báo cáo.</p>}
        {!rosterBusy && choices.length > 0 && <div className="wr-step-list">
          {choices.map(id => (
            <button key={id} type="button" className="secondary wr-step-choice" disabled={sharing} onClick={() => selectCase(id)}>
              <span className="wr-step-choice__icon"><Icon name="user" size={18}/></span>
              <span className="wr-step-choice__label">
                <strong>{studentLabel(id)}</strong>
                {studentName(id) && studentCode(id) && <small className="wr-student-code">MSSV {studentCode(id)}</small>}
              </span>
              <Icon name="chevron-right" size={17}/>
            </button>
          ))}
        </div>}
      </section>
    )}

    {usePills && (
      <div className="wr-student-strip" role="tablist" aria-label="Chọn sinh viên xem báo cáo">
        {choices.map(id => {
          const active = id === caseId;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              className="wr-student-pill"
              data-active={active ? 'true' : 'false'}
              disabled={sharing}
              onClick={() => setCaseId(id)}
            >
              {studentLabel(id)}
            </button>
          );
        })}
      </div>
    )}

    {student && (
      <details className="wr-lookup guide-toggle">
        <summary>
          <span className="guide-summary-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
          <span className="guide-summary-text"><strong>Tìm hồ sơ chưa có nhiệm vụ</strong><small>Nhập mã hồ sơ được cấp để mở báo cáo tuần</small></span>
          <span className="guide-summary-chevron" aria-hidden="true"><Icon name="chevron-down" size={16} /></span>
        </summary>
        <form onSubmit={event => {
          event.preventDefault();
          if (!sharing && uuidPattern.test(lookup) && canLeaveDemand()) { setLookupId(lookup); setAttempt(n => n + 1); }
        }}>
          <label>Mã hồ sơ thực tập<input required disabled={sharing} value={lookup} onChange={event => setLookup(event.target.value)} /></label>
          <button disabled={sharing || !uuidPattern.test(lookup)}>Xác nhận hồ sơ</button>
        </form>
      </details>
    )}

    {activeCase && (student ? <StudentWeeklyReports key={activeCase} caseId={activeCase} initialWeek={focusedCase===activeCase?focusedWeek:undefined} contextId={contextId} denied={denied} reviewerLabel={reviewerLabel} onSharingChange={setSharing} scopeBlocked={lookupBusy||choicesBusy}/> :
      <ReportList
        key={activeCase}
        caseId={activeCase}
        studentName={studentLabel(activeCase)}
        reviewerLabel={reviewerLabel}
        contextId={contextId}
        student={student}
        mentor={mentor}
        denied={denied}
        sharing={sharing}
        onSharingChange={setSharing}
        scopeBlocked={lookupBusy || choicesBusy}
        backToStudents={guided ? () => selectCase('') : undefined}
        revealStep={guided ? revealStep : undefined}
      />
    )}
  </section>;
}

function ReportList({ caseId, studentName, reviewerLabel, contextId, student, mentor, denied, sharing, onSharingChange, scopeBlocked, backToStudents, revealStep }: {
  caseId: string; studentName: string; reviewerLabel: (id: string) => string; contextId?: string; student: boolean; mentor: boolean;
  denied: () => void; sharing: boolean; onSharingChange: (busy: boolean) => void; scopeBlocked: boolean;
  backToStudents?: () => void; revealStep?: () => void;
}) {
  const [items, setItems] = useState<WeeklyReport[]>([]), [message, setMessage] = useState(''), [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0), [selected, setSelected] = useState(''), [week, setWeek] = useState('');
  const reveal = useReveal();
  const [completedWork, setCompletedWork] = useState(''), [difficulties, setDifficulties] = useState(''), [nextPlan, setNextPlan] = useState('');
  const command = useWorkflowCommand(contextId, denied);
  const guided = !!backToStudents;

  useEffect(() => {
    const c = new AbortController(); setLoading(true); setMessage('');
    void workflowPages<WeeklyReport>('/t3/reports?caseId=' + caseId, contextId, c.signal).then(value => {
      if (c.signal.aborted) return;
      if (value.some(item => item.caseId !== caseId)) { denied(); return; }
      setItems(value);
      setSelected(prev => (prev && value.some(item => item.reportId === prev) ? prev : (guided ? '' : value[0]?.reportId || '')));
    }).catch(error => { if (!c.signal.aborted) { setItems([]); setSelected(''); if (accessLost(error)) denied(); else setMessage(workflowError(error)); } })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [caseId, contextId, refresh, guided]);

  const valid = mondayDate(week) && reportTextValid(completedWork, difficulties, nextPlan);
  function openWeek(id: string) {
    setSelected(id);
    if (student) reveal.request();
    revealStep?.();
  }

  return <div className={guided ? 'wr-step' : 't3-report-layout wr-layout'}>
    {(!guided || !selected) && <aside className={guided ? 'wr-step-weeks' : 't3-report-directory wr-sidebar'} aria-label={guided ? 'Chọn tuần báo cáo' : undefined}>
      {guided ? (
        <header className="wr-compact-bar">
          <div className="wr-compact-bar__title">
            <h4 data-report-step-heading tabIndex={-1}>{studentName}</h4>
            <span>Báo cáo tuần ({items.length})</span>
          </div>
          <div className="wr-compact-bar__actions">
            <button type="button" className="secondary wr-refresh-btn" disabled={loading || command.busy || sharing} onClick={() => setRefresh(n => n + 1)}>
              Tải lại
            </button>
            <button type="button" className="secondary wr-back-right" disabled={sharing} onClick={backToStudents}>
              <Icon name="arrow-left" size={15}/>Danh sách sinh viên
            </button>
          </div>
        </header>
      ) : (
        <div className="wr-sidebar__head">
          <strong>Danh sách tuần ({items.length})</strong>
          <button type="button" className="secondary wr-refresh-btn" disabled={loading || command.busy || sharing} onClick={() => setRefresh(n => n + 1)}>
            Tải lại
          </button>
        </div>
      )}
      {loading && <p className="wr-muted" role="status">Đang tải báo cáo…</p>}
      {message && <p role="alert">{message}</p>}
      {!loading && !message && items.length === 0 && (
        <div className="wr-empty-list">
          <p>Chưa có báo cáo tuần nào cho {student ? 'hồ sơ này' : studentName}.</p>
        </div>
      )}
      <div className="wr-week-list">
        {items.map(item => {
          const isActive = item.reportId === selected;
          return (
            <button
              type="button"
              className={guided ? 'secondary wr-step-choice' : student ? 'secondary student-report-card wr-week-item' : 'secondary t3-week-choice wr-week-item'}
              data-active={isActive ? 'true' : 'false'}
              key={item.reportId}
              disabled={sharing}
              onClick={() => openWeek(item.reportId)}
            >
              {guided ? <>
                <span className="wr-step-choice__icon"><Icon name="calendar" size={18}/></span>
                <span className="wr-step-choice__label"><strong>Tuần {formatDateDMY(item.weekStart)}</strong>{item.lateFlag && <small>Nộp trễ</small>}</span>
                <span className="t3-grade-status wr-status-pill" data-state={item.state}>{reportStatus(item.state)}</span>
                <Icon name="chevron-right" size={17}/>
              </> : <>
              <div className="wr-week-item__top">
                <span className="wr-week-item__date">Tuần {formatDateDMY(item.weekStart)}</span>
                <span className="t3-grade-status wr-status-pill" data-state={item.state}>{reportStatus(item.state)}</span>
              </div>
              <div className="wr-week-item__meta">
                <span>Bản {item.revisionNo}</span>
                {item.lateFlag && <span className="wr-late-tag">Nộp trễ</span>}
              </div>
              </>}
            </button>
          );
        })}
      </div>
    </aside>}

    {(!guided || selected) && <div className={guided ? 'wr-step-detail' : 't3-report-content wr-main'}>
      {selected ? (
        <ReportEditor
          key={selected}
          reportId={selected}
          listedVersion={items.find(item => item.reportId === selected)?.version}
          caseId={caseId}
          studentName={studentName}
          reviewerLabel={reviewerLabel}
          contextId={contextId}
          student={student}
          mentor={mentor}
          denied={denied}
          changed={() => setRefresh(n => n + 1)}
          revealRef={student ? reveal.ref : undefined}
          sharing={sharing}
          onSharingChange={onSharingChange}
          listBlocked={scopeBlocked || loading || command.busy || command.pending}
          backToWeeks={guided ? () => openWeek('') : undefined}
        />
      ) : !loading && !student && (
        <div className="wr-empty-detail">
          <strong>{studentName}</strong>
          <p>{items.length === 0 ? 'Sinh viên này chưa tạo báo cáo tuần nào.' : 'Chọn một tuần ở danh sách bên trái để xem nội dung chi tiết.'}</p>
        </div>
      )}

      {student && (
        <form className="wr-create-form" onSubmit={event => {
          event.preventDefault(); if (!valid || sharing) return;
          command.run<WeeklyReport>('/t3/reports', {
            caseId, weekStart: week, completedWork: completedWork.trim(),
            difficulties: difficulties.trim(), nextPlan: nextPlan.trim(), evidenceFileIds: [],
          }, value => {
            if (value.caseId !== caseId) { denied(); return; }
            setSelected(value.reportId); reveal.request(); setRefresh(n => n + 1); setCompletedWork(''); setDifficulties(''); setNextPlan('');
          });
        }}>
          <fieldset disabled={command.busy || command.pending || sharing}>
            <legend>Tạo báo cáo tuần mới</legend>
            <label>Thứ Hai bắt đầu tuần<DateInput aria-label="Thứ Hai bắt đầu tuần" type="date" required value={week} onChange={event => setWeek(event.target.value)} /></label>
            {week && !mondayDate(week) && <p role="alert">Chọn ngày thứ Hai. Tuần phải giao với thời gian thực tập.</p>}
            <ReportFields completedWork={completedWork} difficulties={difficulties} nextPlan={nextPlan}
              completed={setCompletedWork} difficulty={setDifficulties} plan={setNextPlan} />
            <button disabled={!valid}>Tạo bản nháp báo cáo</button>
          </fieldset>
        </form>
      )}
      <CommandFeedback command={command} />
    </div>}
  </div>;
}

function ReportEditor({ reportId, listedVersion, caseId, studentName, reviewerLabel, contextId, student, mentor, denied, changed, revealRef, sharing, onSharingChange, listBlocked, backToWeeks }: {
  reportId: string; listedVersion?: number; caseId: string; studentName: string; reviewerLabel: (id: string) => string; contextId?: string; student: boolean; mentor: boolean;
  denied: () => void; changed: () => void; revealRef?: Ref<HTMLElement>; sharing: boolean; onSharingChange: (busy: boolean) => void; listBlocked: boolean;
  backToWeeks?: () => void;
}) {
  const [current, setCurrent] = useState<WeeklyReport | null>(null), [view, setView] = useState<WeeklyReport | null>(null);
  const [revision, setRevision] = useState(''), [refresh, setRefresh] = useState(0), [message, setMessage] = useState(''), [loading, setLoading] = useState(true);
  const [completedWork, setCompletedWork] = useState(''), [difficulties, setDifficulties] = useState(''), [nextPlan, setNextPlan] = useState('');
  const [dirty, setDirty] = useState(false), [comment, setComment] = useState(''), [reason, setReason] = useState('');
  const [review, setReview] = useState<ReportReview | null>(null), [reviewError, setReviewError] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]), [upload, setUpload] = useState<File | null>(null), [uploadReset, setUploadReset] = useState(0);
  const command = useWorkflowCommand(contextId, denied);

  useEffect(() => {
    const c = new AbortController(); setLoading(true); setMessage(''); setView(null); setReview(null); setReviewError('');
    void (async () => {
      const latest = await workflowRead<WeeklyReport>('/t3/reports/' + reportId, contextId, c.signal);
      const selected = revision ? await workflowRead<WeeklyReport>('/t3/reports/' + reportId + '?revisionNo=' + revision, contextId, c.signal) : latest;
      if (c.signal.aborted) return;
      if ([latest, selected].some(item => item.caseId !== caseId || item.reportId !== reportId)
        || (revision && selected.revisionNo !== Number(revision))) { denied(); return; }
      if (listedVersion !== undefined && latest.version < listedVersion) {
        setCurrent(null);
        setMessage('Chưa đồng bộ được phiên bản báo cáo hiện tại. Vui lòng tải lại.');
        return;
      }
      setCurrent(latest); setView(selected);
      if (!dirty) { setCompletedWork(latest.completedWork); setDifficulties(latest.difficulties); setNextPlan(latest.nextPlan); setEvidence(latest.evidenceFileIds); }
      if (selected.state === 'REVIEWED') {
        try {
          const feedback = await workflowRead<ReportReview>('/t3/reports/' + reportId + '/reviews?revisionNo=' + selected.revisionNo, contextId, c.signal);
          if (c.signal.aborted) return;
          if (feedback.reportId !== reportId || feedback.revisionNo !== selected.revisionNo) { denied(); return; }
          setReview(feedback);
        } catch (error) { if (!c.signal.aborted) { if (accessLost(error)) denied(); else setReviewError(workflowError(error)); } }
      }
    })().catch(error => { if (!c.signal.aborted) { setCurrent(null); if (accessLost(error)) denied(); else setMessage(workflowError(error)); } })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [reportId, listedVersion, caseId, contextId, revision, refresh]);

  const done = () => { setDirty(false); setRefresh(n => n + 1); changed(); };
  const sourceBlocked = loading || listBlocked || command.busy || command.pending || !current ||
    !validVersion(current.version) || (listedVersion !== undefined && current.version < listedVersion);
  const blocked = sourceBlocked || sharing;
  const isCurrent = !!view && !!current && !revision && view.revisionNo === current.revisionNo;
  const ai = useAiPreview<AiReviewPreview>([reportId, caseId, contextId, mentor, blocked, revision, refresh, current?.version, view?.revisionNo, view?.weekStart, view?.state], denied);
  const generateReview = () => {
    if (blocked || !mentor || !isCurrent || view?.state !== 'SUBMITTED') return;
    void ai.generate({comment}, async signal => {
      const result = await api<AiReviewPreview>('/t3/reports/' + encodeURIComponent(reportId) + '/ai-review-draft?revisionNo=' + view.revisionNo,
        {method: 'POST', signal, headers: contextId ? {'X-Context-Assignment-Id': contextId} : {}});
      if (result.sourceRef !== undefined && (result.sourceRef !== 'report:' + reportId || result.sourceVersion !== view.revisionNo)) throw new Error('Phiên bản gợi ý không còn phù hợp. Hãy tạo lại.');
      return result;
    }, result => ({comment:result.comment}));
  };
  const uploadValid = !!upload && upload.size > 0 && upload.size <= 10 * 1024 * 1024
    && ['application/pdf', 'image/png', 'image/jpeg'].includes(upload.type);

  const reportText = view && (
    <div className="wr-content-cards">
      <div className="wr-section-card" data-tone="work">
        <span className="wr-section-card__label">Việc đã làm</span>
        <p className="t3-preserve-text">{view.completedWork}</p>
      </div>
      <div className="wr-section-card" data-tone="issue">
        <span className="wr-section-card__label">Khó khăn</span>
        <p className="t3-preserve-text">{view.difficulties || 'Không có khó khăn phát sinh.'}</p>
      </div>
      <div className="wr-section-card" data-tone="plan">
        <span className="wr-section-card__label">Kế hoạch tiếp theo</span>
        <p className="t3-preserve-text">{view.nextPlan}</p>
      </div>
    </div>
  );

  const evidencePanel = view && (
    <ReportEvidence
      key={view.revisionNo}
      reportId={reportId}
      contextId={contextId}
      fileIds={student && isCurrent && view.state === 'DRAFT' ? evidence : view.evidenceFileIds}
      editable={student && isCurrent && view.state === 'DRAFT'}
      disabled={!!blocked}
      changed={ids => { setDirty(true); setEvidence(ids); }}
      denied={denied}
    />
  );

  return <section className="panel stack wr-detail-card" aria-label="Chi tiết báo cáo" ref={revealRef}>
    <header className="wr-detail-head">
      <div className="wr-detail-head__left">
        <div className="wr-detail-head__row">
          <h4 data-report-step-heading={backToWeeks ? true : undefined} tabIndex={backToWeeks ? -1 : undefined}>{student ? 'Chi tiết báo cáo tuần' : studentName}</h4>
          {view && <span className="t3-grade-status wr-status-pill" data-state={view.state}>{reportStatus(view.state)}</span>}
        </div>
        {view && (
          <p className="wr-detail-head__sub">
            Tuần từ {formatDateDMY(view.weekStart)} · Bản {view.revisionNo}
          </p>
        )}
      </div>
      <div className="wr-detail-head__actions">
        <select
          aria-label="Phiên bản báo cáo"
          className="wr-rev-select"
          disabled={command.busy || command.pending || sharing}
          value={revision}
          onChange={event => setRevision(event.target.value)}
        >
          <option value="">Bản hiện tại</option>
          {Array.from({ length: current?.revisionNo || 0 }, (_, i) => i + 1)
            .map(value => <option key={value} value={value}>Bản {value} (chỉ đọc)</option>)}
        </select>
        <button type="button" className="secondary wr-refresh-btn" disabled={command.busy || sharing} onClick={() => setRefresh(n => n + 1)}>
          Tải lại
        </button>
        {backToWeeks && (
          <button type="button" className="secondary wr-back-right" disabled={sharing || command.busy || command.pending} onClick={backToWeeks}>
            <Icon name="arrow-left" size={15}/>Danh sách tuần
          </button>
        )}
      </div>
    </header>

    {loading && <p className="wr-muted" role="status">Đang tải phiên bản báo cáo…</p>}
    {message && <p role="alert">{message}</p>}
    <CommandFeedback command={command} />

    {view && <>
      <div className="wr-meta-strip">
        <span className="wr-meta-chip">Hạn nộp: <strong>{formatDateTimeDMY(view.dueAt)}</strong></span>
        <span className="wr-meta-chip" data-tone={view.lateFlag ? 'late' : 'ontime'}>
          {view.lateFlag ? 'Nộp trễ' : 'Đúng hạn'}
        </span>
        {view.submittedAt && <span className="wr-meta-chip">Đã nộp: <strong>{formatDateTimeDMY(view.submittedAt)}</strong></span>}
        {view.reviewedAt && <span className="wr-meta-chip">Đã nhận xét: <strong>{formatDateTimeDMY(view.reviewedAt)}</strong></span>}
      </div>

      {!loading && isCurrent && (
        <WeeklyReportShare
          key={reportId + ':' + (contextId || '')}
          reportId={reportId}
          caseId={caseId}
          weekStart={view.weekStart}
          contextId={contextId}
          disabled={!!sourceBlocked || dirty}
          onBusyChange={onSharingChange}
          onAccessLost={() => { setCurrent(null); setView(null); denied(); }}
        />
      )}

      {student && evidencePanel}
      {reviewError && <p role="alert">Không tải được nhận xét đã lưu. {reviewError}</p>}
      {review && (
        <section className="wr-review-box" aria-label="Nhận xét báo cáo đã lưu">
          <div className="wr-review-box__head">
            <h5>Nhận xét của Mentor · Bản {review.revisionNo}</h5>
            <span className="wr-review-box__meta">
              <strong>{reviewerLabel(review.reviewerUserId)}</strong> · {formatDateTimeDMY(review.reviewedAt)}
            </span>
          </div>
          <p className="t3-preserve-text wr-review-box__body">{review.comment}</p>
        </section>
      )}

      {student && isCurrent && view.state === 'DRAFT' ? <>
        <form onSubmit={event => {
          event.preventDefault(); if (!current || !reportTextValid(completedWork, difficulties, nextPlan)) return;
          command.run('/t3/reports/' + reportId, {
            expectedVersion: current.version, completedWork: completedWork.trim(),
            difficulties: difficulties.trim(), nextPlan: nextPlan.trim(), evidenceFileIds: evidence,
          }, done, 'PATCH');
        }}>
          <fieldset disabled={blocked}><legend>Sửa bản nháp hiện tại</legend>
            <ReportFields completedWork={completedWork} difficulties={difficulties} nextPlan={nextPlan}
              completed={v => { setDirty(true); setCompletedWork(v); }} difficulty={v => { setDirty(true); setDifficulties(v); }} plan={v => { setDirty(true); setNextPlan(v); }} />
            <button disabled={!dirty || !reportTextValid(completedWork, difficulties, nextPlan)}>Lưu bản nháp</button>
          </fieldset>
        </form>
        <form onSubmit={event => {
          event.preventDefault(); if (!uploadValid || !upload || evidence.length >= 20) return;
          command.upload<ReportFile>(reportId, upload, file => {
            if (file.resource.resourceId !== reportId || file.resource.resourceType !== 'WEEKLY_REPORT' || file.purpose !== 'WEEKLY_REPORT') { denied(); return; }
            setEvidence(ids => [...new Set([...ids, file.fileId])]); setDirty(true); setUpload(null); setUploadReset(n => n + 1);
          });
        }}>
          <fieldset disabled={!!blocked || evidence.length >= 20}><legend>Thêm minh chứng vào bản nháp</legend>
            <FileDropzone key={uploadReset} label="Chọn tệp minh chứng" hint="PDF, PNG hoặc JPEG · Tối đa 10 MiB"
              maxBytes={10 * 1024 * 1024} accept=".pdf,.png,.jpg,.jpeg" file={upload} disabled={!!blocked || evidence.length >= 20}
              state={command.busy ? 'processing' : 'selected'} onChange={event => setUpload(event.target.files?.[0] || null)} />
            <p>PDF, PNG hoặc JPEG; tối đa 10 MiB/tệp, 20 tệp/báo cáo. Sau khi tải lên, lưu bản nháp để gắn minh chứng.</p>
            {upload && !uploadValid && <p role="alert">Tệp phải đúng định dạng, không rỗng và không vượt quá 10 MiB.</p>}
            <button disabled={!uploadValid}>Tải lên minh chứng</button>
          </fieldset>
        </form>
        <button disabled={blocked || dirty} onClick={() => current && command.run('/t3/reports/' + reportId + '/submit', { expectedVersion: current.version }, done)}>Nộp báo cáo tuần</button>
        {dirty && <p>Lưu nội dung vừa sửa trước khi nộp báo cáo.</p>}
      </> : student ? reportText : <div className="stack">{reportText}{evidencePanel}</div>}

      {student && isCurrent && ['SUBMITTED', 'REVIEWED'].includes(view.state) && (
        <form onSubmit={event => {
          event.preventDefault(); if (current && /^[A-Z0-9_]{3,64}$/.test(reason)) command.run('/t3/reports/' + reportId + '/revisions', { expectedVersion: current.version, reasonCode: reason }, done);
        }}>
          <fieldset disabled={blocked}>
            <label>Mã lý do sửa báo cáo<input required value={reason} onChange={event => setReason(event.target.value)} /></label>
            <p>Dùng 3–64 ký tự A–Z, 0–9 hoặc dấu gạch dưới, ví dụ UPDATE_PROGRESS.</p>
            <button disabled={!/^[A-Z0-9_]{3,64}$/.test(reason)}>Tạo bản sửa báo cáo</button>
          </fieldset>
        </form>
      )}

      {mentor && isCurrent && view.state === 'SUBMITTED' && (
        <form className="t3-mentor-review wr-mentor-form" onSubmit={event => {
          event.preventDefault(); if (current && textWithin(comment, 1, 2000)) command.run('/t3/reports/' + reportId + '/reviews',
            { expectedVersion: current.version, comment: comment.trim() }, () => { setComment(''); ai.cancel(); done(); });
        }}>
          <fieldset disabled={blocked}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
              <button type="button" className="secondary" disabled={blocked || ai.session.busy} onClick={generateReview}>{ai.session.busy ? 'Đang soạn gợi ý…' : 'Gợi ý nhận xét'}</button>
            </div>
            <label>Nhận xét báo cáo<textarea required placeholder="Nhập nhận xét chi tiết cho sinh viên…" value={comment} onChange={event => setComment(event.target.value)} /></label>
            <AiDraftPreview draft={ai} values={{comment}} labels={{comment:'Nhận xét'}} apply={(_,value)=>setComment(value)} regenerate={generateReview} note={ai.session.preview?.result.privacySummary}/>
            <button disabled={!textWithin(comment, 1, 2000)}>Gửi nhận xét báo cáo</button>
          </fieldset>
        </form>
      )}
    </>}
  </section>;
}

function reportTextValid(completed: string, difficulty: string, plan: string) {
  return textWithin(completed, 1, 10000) && textWithin(difficulty, 0, 5000) && textWithin(plan, 1, 5000);
}
function ReportFields({ completedWork, difficulties, nextPlan, completed, difficulty, plan }: {
  completedWork: string; difficulties: string; nextPlan: string; completed: (v: string) => void; difficulty: (v: string) => void; plan: (v: string) => void;
}) {
  return <><label>Việc đã làm<textarea required value={completedWork} onChange={e => completed(e.target.value)} /></label>
    <label>Khó khăn<textarea value={difficulties} onChange={e => difficulty(e.target.value)} /></label>
    <label>Kế hoạch tiếp theo<textarea required value={nextPlan} onChange={e => plan(e.target.value)} /></label>
    <p className="muted">Giới hạn: việc đã làm 10.000 ký tự; khó khăn và kế hoạch 5.000 ký tự mỗi mục.</p></>;
}
