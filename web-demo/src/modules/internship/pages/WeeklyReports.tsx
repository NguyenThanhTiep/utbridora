import {caseStateLabel} from '../displayLabels';
import {DateInput} from '../../../ui/DateInput';
import {formatDateDMY,formatDateTimeDMY} from '../../../ui/dateFormat';
import { useEffect, useState, type Ref } from 'react';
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
type CaseLabel={caseId:string;displayName:string|null;studentCode:string|null;enterpriseName:string;termCode:string;state:string};
const caseLabel=(row:CaseLabel)=>[row.displayName,row.studentCode?'MSSV '+row.studentCode:null,row.enterpriseName,row.termCode,caseStateLabel(row.state)].filter(Boolean).join(' · ');

export function WeeklyReports({ contextId, caseIds, student, mentor, denied }: {
  contextId?: string; caseIds?: string[]; student: boolean; mentor: boolean; denied: () => void;
}) {
  const focusedCase=useNoticeFocus('case');
  const [caseLabels,setCaseLabels]=useState<Record<string,string>>({});
  const [choices, setChoices] = useState(caseIds || []), [caseId, setCaseId] = useState(''), [lookup, setLookup] = useState('');
  const [message, setMessage] = useState(''), [attempt, setAttempt] = useState(0), [lookupId, setLookupId] = useState('');
  const [sharing, setSharing] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false), [choicesBusy, setChoicesBusy] = useState(false);
  useEffect(()=>{if(!focusedCase)return;if(student)setLookupId(focusedCase);else if(caseIds?.includes(focusedCase))setCaseId(focusedCase);},[focusedCase,student,caseIds]);
  useEffect(() => {
    if (caseIds&&!student) { setChoices(caseIds); setChoicesBusy(false); return; }
    const c = new AbortController(); setMessage(''); setChoicesBusy(true);
    // All pages, independent of board filters. Canonical API still enforces student ownership.
    const read=student?workflowPages<{caseId:string;enterpriseName?:string;schoolName?:string;termCode?:string;state?:string}>('/t3/me/cases',undefined,c.signal).then(rows=>{
        if(!c.signal.aborted)setCaseLabels(Object.fromEntries(rows.map(row=>[row.caseId,[row.enterpriseName,row.termCode,row.state?caseStateLabel(row.state):null].filter(Boolean).join(' · ')])));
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
    const c=new AbortController();setCaseLabels({});
    const ids=choices.filter(id=>uuidPattern.test(id));
    void(async()=>{try{
      const labels:Record<string,string>={};
      for(let start=0;start<ids.length;start+=50){
        const batch=ids.slice(start,start+50),rows=await workflowRead<CaseLabel[]>('/t3/case-labels?caseIds='+batch.join(','),contextId,c.signal);
        if(c.signal.aborted)return;
        if(rows.some(row=>!batch.includes(row.caseId))){denied();return;}
        for(const row of rows)labels[row.caseId]=caseLabel(row);
      }
      if(!c.signal.aborted)setCaseLabels(labels);
    }catch(error){if(!c.signal.aborted&&accessLost(error))denied();}})();
    return()=>c.abort();
  },[student,contextId,choices.join('|')]);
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
  return <section className="panel stack t3-workflow enterprise-workspace" data-draft-scope={JSON.stringify([contextId,caseId])}><h3>Báo cáo tuần</h3>
    {message && <p role="alert">{message}</p>}
    <label>Hồ sơ cho báo cáo<select disabled={sharing||choicesBusy} value={caseId} onChange={event => setCaseId(event.target.value)}>
      <option value="">Chọn hồ sơ thực tập…</option>{choices.map(id => <option key={id} value={id}>{caseLabels[id]||'Hồ sơ thực tập'} · #{id.slice(-8).toUpperCase()}</option>)}
    </select></label>
    {student && <details><summary>Tìm hồ sơ chưa có nhiệm vụ</summary><form onSubmit={event => { event.preventDefault();
      if (!sharing && uuidPattern.test(lookup)) { setLookupId(lookup); setAttempt(n => n + 1); }
    }}><label>Mã hồ sơ thực tập<input required disabled={sharing} value={lookup} onChange={event => setLookup(event.target.value)} /></label>
      <button disabled={sharing || !uuidPattern.test(lookup)}>Xác nhận hồ sơ</button></form></details>}
    {caseId && choices.includes(caseId) && <ReportList key={caseId} caseId={caseId} contextId={contextId} student={student} mentor={mentor} denied={denied} sharing={sharing} onSharingChange={setSharing} scopeBlocked={lookupBusy || choicesBusy} />}
  </section>;
}

function ReportList({ caseId, contextId, student, mentor, denied, sharing, onSharingChange, scopeBlocked }: {
  caseId: string; contextId?: string; student: boolean; mentor: boolean; denied: () => void; sharing: boolean; onSharingChange: (busy: boolean) => void; scopeBlocked: boolean;
}) {
  const [items, setItems] = useState<WeeklyReport[]>([]), [message, setMessage] = useState(''), [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0), [selected, setSelected] = useState(''), [week, setWeek] = useState('');
  const reveal = useReveal();
  const [completedWork, setCompletedWork] = useState(''), [difficulties, setDifficulties] = useState(''), [nextPlan, setNextPlan] = useState('');
  const command = useWorkflowCommand(contextId, denied);
  useEffect(() => {
    const c = new AbortController(); setLoading(true); setMessage('');
    void workflowPages<WeeklyReport>('/t3/reports?caseId=' + caseId, contextId, c.signal).then(value => {
      if (c.signal.aborted) return;
      if (value.some(item => item.caseId !== caseId)) { denied(); return; }
      setItems(value);
    }).catch(error => { if (!c.signal.aborted) { setItems([]); setSelected(''); if (accessLost(error)) denied(); else setMessage(workflowError(error)); } })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [caseId, contextId, refresh]);
  const valid = mondayDate(week) && reportTextValid(completedWork, difficulties, nextPlan);
  return <div className="t3-report-layout"><aside className="t3-report-directory"><button className="secondary" disabled={loading || command.busy || sharing} onClick={() => setRefresh(n => n + 1)}>Tải danh sách báo cáo</button>
    {loading && <p role="status">Đang tải báo cáo…</p>}{message && <p role="alert">{message}</p>}
    {!loading && !message && items.length === 0 && <p>Chưa có báo cáo cho hồ sơ này.</p>}
    {items.map(item => <button className={student ? 'secondary student-report-card' : 'secondary t3-week-choice'} key={item.reportId} disabled={sharing} onClick={() => { setSelected(item.reportId); if (student) reveal.request(); }}>
      Tuần từ {formatDateDMY(item.weekStart)} · Bản {item.revisionNo} · {student ? reportStatus(item.state) : <span className="t3-grade-status" data-state={item.state}>{reportStatus(item.state)}</span>}</button>)}
    </aside><div className="t3-report-content">{selected && <ReportEditor key={selected} reportId={selected} caseId={caseId} contextId={contextId} student={student} mentor={mentor}
      denied={denied} changed={() => setRefresh(n => n + 1)} revealRef={student ? reveal.ref : undefined}
      sharing={sharing} onSharingChange={onSharingChange} listBlocked={scopeBlocked || loading || command.busy || command.pending} />}
    {student && <form onSubmit={event => { event.preventDefault(); if (!valid || sharing) return;
      command.run<WeeklyReport>('/t3/reports', { caseId, weekStart: week, completedWork: completedWork.trim(),
        difficulties: difficulties.trim(), nextPlan: nextPlan.trim(), evidenceFileIds: [] }, value => {
        if (value.caseId !== caseId) { denied(); return; }
        setSelected(value.reportId); reveal.request(); setRefresh(n => n + 1); setCompletedWork(''); setDifficulties(''); setNextPlan('');
      });
    }}><fieldset disabled={command.busy || command.pending || sharing}><legend>Tạo báo cáo tuần</legend>
      <label>Thứ Hai bắt đầu tuần<DateInput aria-label="Thứ Hai bắt đầu tuần" type="date" required value={week} onChange={event => setWeek(event.target.value)} /></label>
      {week && !mondayDate(week) && <p role="alert">Chọn ngày thứ Hai. Tuần phải giao với thời gian thực tập.</p>}
      <ReportFields completedWork={completedWork} difficulties={difficulties} nextPlan={nextPlan}
        completed={setCompletedWork} difficulty={setDifficulties} plan={setNextPlan} />
      <button disabled={!valid}>Tạo bản nháp báo cáo</button></fieldset></form>}
    <CommandFeedback command={command} />
    </div></div>;
}

function ReportEditor({ reportId, caseId, contextId, student, mentor, denied, changed, revealRef, sharing, onSharingChange, listBlocked }: {
  reportId: string; caseId: string; contextId?: string; student: boolean; mentor: boolean; denied: () => void; changed: () => void; revealRef?: Ref<HTMLElement>;
  sharing: boolean; onSharingChange: (busy: boolean) => void; listBlocked: boolean;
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
        || revision && selected.revisionNo !== Number(revision)) { denied(); return; }
      setCurrent(latest); setView(selected);
      // Explicit refresh after 409 updates expectedVersion but preserves unsaved text.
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
  }, [reportId, caseId, contextId, revision, refresh]);
  const done = () => { setDirty(false); setRefresh(n => n + 1); changed(); };
  const sourceBlocked = loading || listBlocked || command.busy || command.pending || !current || !validVersion(current.version);
  const blocked = sourceBlocked || sharing;
  const isCurrent = !!view && !!current && !revision && view.revisionNo === current.revisionNo;
  const uploadValid = !!upload && upload.size > 0 && upload.size <= 10 * 1024 * 1024
    && ['application/pdf', 'image/png', 'image/jpeg'].includes(upload.type);
  const reportText = view && <dl className="t3-preserve-text"><dt>Việc đã làm</dt><dd>{view.completedWork}</dd><dt>Khó khăn</dt><dd>{view.difficulties || 'Không có'}</dd><dt>Kế hoạch tiếp theo</dt><dd>{view.nextPlan}</dd></dl>;
  const evidencePanel = view && <ReportEvidence key={view.revisionNo} reportId={reportId} contextId={contextId}
        fileIds={student && isCurrent && view.state === 'DRAFT' ? evidence : view.evidenceFileIds}
        editable={student && isCurrent && view.state === 'DRAFT'} disabled={!!blocked}
        changed={ids => { setDirty(true); setEvidence(ids); }} denied={denied} />;
  return <section className="panel stack" aria-label="Chi tiết báo cáo" ref={revealRef}>
    <h4>Chi tiết báo cáo tuần</h4>
    <button className="secondary" disabled={command.busy || sharing} onClick={() => setRefresh(n => n + 1)}>Tải phiên bản báo cáo hiện tại</button>
    <label>Phiên bản báo cáo<select disabled={command.busy || command.pending || sharing} value={revision} onChange={event => setRevision(event.target.value)}>
      <option value="">Bản hiện tại</option>{Array.from({ length: current?.revisionNo || 0 }, (_, i) => i + 1)
        .map(value => <option key={value} value={value}>Bản {value} (chỉ đọc)</option>)}
    </select></label>
    {loading && <p role="status">Đang tải phiên bản báo cáo…</p>}{message && <p role="alert">{message}</p>}
    <CommandFeedback command={command} />
    {view && <><p>Tuần từ {formatDateDMY(view.weekStart)} · Bản {view.revisionNo} · {reportStatus(view.state)} · Phiên bản cập nhật {view.version}</p>
      {!loading && isCurrent && <WeeklyReportShare key={reportId + ':' + (contextId || '')} reportId={reportId} caseId={caseId} weekStart={view.weekStart}
        contextId={contextId} disabled={!!sourceBlocked || dirty} onBusyChange={onSharingChange} onAccessLost={() => { setCurrent(null); setView(null); denied(); }} />}
      <p>Hạn nộp: {formatDateTimeDMY(view.dueAt)} · {view.lateFlag ? 'Nộp trễ' : 'Chưa trễ'}</p>
      {view.submittedAt && <p>Đã nộp: {formatDateTimeDMY(view.submittedAt)}</p>}
      {view.reviewedAt && <p>Đã nhận xét: {formatDateTimeDMY(view.reviewedAt)}</p>}
      {student && evidencePanel}
      {reviewError && <p role="alert">Không tải được nhận xét đã lưu. {reviewError}</p>}
      {review && <section aria-label="Nhận xét báo cáo đã lưu"><h5>Nhận xét của Mentor · Bản {review.revisionNo}</h5>
        <p>Người nhận xét: {review.reviewerUserId} · {formatDateTimeDMY(review.reviewedAt)}</p>
        <p className="t3-preserve-text">{review.comment}</p></section>}
      {student && isCurrent && view.state === 'DRAFT' ? <>
        <form onSubmit={event => { event.preventDefault(); if (!current || !reportTextValid(completedWork, difficulties, nextPlan)) return;
          command.run('/t3/reports/' + reportId, { expectedVersion: current.version, completedWork: completedWork.trim(),
            difficulties: difficulties.trim(), nextPlan: nextPlan.trim(), evidenceFileIds: evidence }, done, 'PATCH');
        }}><fieldset disabled={blocked}><legend>Sửa bản nháp hiện tại</legend>
          <ReportFields completedWork={completedWork} difficulties={difficulties} nextPlan={nextPlan}
            completed={v => { setDirty(true); setCompletedWork(v); }} difficulty={v => { setDirty(true); setDifficulties(v); }} plan={v => { setDirty(true); setNextPlan(v); }} />
          <button disabled={!dirty || !reportTextValid(completedWork, difficulties, nextPlan)}>Lưu bản nháp</button></fieldset></form>
        <form onSubmit={event => { event.preventDefault(); if (!uploadValid || !upload || evidence.length >= 20) return;
          command.upload<ReportFile>(reportId, upload, file => {
            if (file.resource.resourceId !== reportId || file.resource.resourceType !== 'WEEKLY_REPORT' || file.purpose !== 'WEEKLY_REPORT') { denied(); return; }
            setEvidence(ids => [...new Set([...ids, file.fileId])]); setDirty(true); setUpload(null); setUploadReset(n => n + 1);
          });
        }}><fieldset disabled={!!blocked || evidence.length >= 20}><legend>Thêm minh chứng vào bản nháp</legend>
          <FileDropzone key={uploadReset} label="Chọn tệp minh chứng" hint="PDF, PNG hoặc JPEG · Tối đa 10 MiB"
            maxBytes={10 * 1024 * 1024} accept=".pdf,.png,.jpg,.jpeg" file={upload} disabled={!!blocked || evidence.length >= 20}
            state={command.busy ? 'processing' : 'selected'} onChange={event => setUpload(event.target.files?.[0] || null)} />
          <p>PDF, PNG hoặc JPEG; tối đa 10 MiB/tệp, 20 tệp/báo cáo. Sau khi tải lên, lưu bản nháp để gắn minh chứng.</p>
          {upload && !uploadValid && <p role="alert">Tệp phải đúng định dạng, không rỗng và không vượt quá 10 MiB.</p>}
          <button disabled={!uploadValid}>Tải lên minh chứng</button></fieldset></form>
        <button disabled={blocked || dirty} onClick={() => current && command.run('/t3/reports/' + reportId + '/submit', { expectedVersion: current.version }, done)}>Nộp báo cáo tuần</button>
        {dirty && <p>Lưu nội dung vừa sửa trước khi nộp báo cáo.</p>}
      </> : student ? reportText : <div className="t3-report-content stack">{reportText}{evidencePanel}</div>}
      {student && isCurrent && ['SUBMITTED', 'REVIEWED'].includes(view.state) && <form onSubmit={event => {
        event.preventDefault(); if (current && /^[A-Z0-9_]{3,64}$/.test(reason)) command.run('/t3/reports/' + reportId + '/revisions', { expectedVersion: current.version, reasonCode: reason }, done);
      }}><fieldset disabled={blocked}><label>Mã lý do sửa báo cáo<input required value={reason} onChange={event => setReason(event.target.value)} /></label>
        <p>Dùng 3–64 ký tự A–Z, 0–9 hoặc dấu gạch dưới, ví dụ UPDATE_PROGRESS.</p>
        <button disabled={!/^[A-Z0-9_]{3,64}$/.test(reason)}>Tạo bản sửa báo cáo</button></fieldset></form>}
      {mentor && isCurrent && view.state === 'SUBMITTED' && <form className="t3-mentor-review" onSubmit={event => {
        event.preventDefault(); if (current && textWithin(comment, 1, 2000)) command.run('/t3/reports/' + reportId + '/reviews',
          { expectedVersion: current.version, comment: comment.trim() }, () => { setComment(''); done(); });
      }}><fieldset disabled={blocked}><label>Nhận xét báo cáo<textarea required value={comment} onChange={event => setComment(event.target.value)} /></label>
        <button disabled={!textWithin(comment, 1, 2000)}>Gửi nhận xét báo cáo</button></fieldset></form>}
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
