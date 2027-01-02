import {StudentChecklist} from './StudentChecklist';
import {AiDraftPreview, useAiPreview, type AiReviewPreview} from '../AiDraftPreview';
import { formatDateTimeDMY } from '../../../ui/dateFormat';
import { useEffect, useState } from 'react';
import { ApiError, api } from '../../../api';
import type { InternshipTask, Review, Submission, TaskAssignment, TaskComment } from '../workflow';
import { httpsArtifact, textWithin, validVersion } from '../workflow';
import { assignmentStateLabel, formatEntityShort, formatUserLabel } from '../displayLabels';
import { accessLost, workflowError, workflowPages, workflowRead } from '../workflow-api';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';
import {BoundFiles,BoundDownload} from '../../files/BoundFiles';

export function SubmissionWorkspace({ taskId, assignment, contextId, student, mentor, denied, updated, taskSummary, caseNames, userNames, viewerUserId, onChanged }: {
  taskSummary?: React.ReactNode; taskId: string; assignment: TaskAssignment; contextId?: string; student: boolean; mentor: boolean;
  denied: () => void; updated: (value: TaskAssignment) => void;
  caseNames?: Record<string, string>; userNames?: Record<string, string>;
  viewerUserId?: string; onChanged?: () => void;
}) {
  const [taskVersion,setTaskVersion]=useState(0),[taskTitle,setTaskTitle]=useState('');
  const [current, setCurrent] = useState(assignment), [refresh, setRefresh] = useState(0);
  const [history, setHistory] = useState<Submission[]>([]), [comments, setComments] = useState<TaskComment[]>([]);
  const [historyError, setHistoryError] = useState(''), [commentError, setCommentError] = useState(''), [currentError, setCurrentError] = useState('');
  const [loading, setLoading] = useState(true), [currentReady, setCurrentReady] = useState(false);
  const [url, setUrl] = useState(''), [note, setNote] = useState(''), [comment, setComment] = useState('');
  const [artifactMode,setArtifactMode]=useState<'url'|'files'>('url'),[fileIds,setFileIds]=useState<string[]>([]),[filesReady,setFilesReady]=useState(false);
  const [verdict, setVerdict] = useState<Review['verdict']>('REQUEST_REVISION'), [reviewText, setReviewText] = useState('');
  const [selectedReview, setSelectedReview] = useState('');
  const [tab,setTab]=useState<'submission'|'comments'|'history'>('submission');
  const command = useWorkflowCommand(contextId, denied);
  const dirty=!!(url || note || comment || fileIds.length);
  useEffect(()=>{
    if(!student || (!dirty && !command.busy && !command.pending))return;
    const leave=(event:Event)=>{
      if(command.busy || command.pending || !window.confirm('Bạn có nội dung chưa gửi. Đóng chi tiết và bỏ nội dung đang nhập?'))event.preventDefault();
    };
    const unload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('demand-before-leave',leave);window.addEventListener('beforeunload',unload);
    return()=>{window.removeEventListener('demand-before-leave',leave);window.removeEventListener('beforeunload',unload);};
  },[student,dirty,command.busy,command.pending]);
  useEffect(() => {
    const c = new AbortController(); setLoading(true); setCurrentReady(false); setCurrentError(''); setHistoryError(''); setCommentError('');
    // Read assignment from its canonical task, not from a remembered optimistic status.
    void workflowRead<InternshipTask>('/t3/tasks/' + taskId, contextId, c.signal).then(task => {
      if (c.signal.aborted) return;
      const value = task.assignments.find(a => a.assignmentId === assignment.assignmentId && a.caseId === assignment.caseId);
      if (!value) { denied(); return; }
      setCurrent(value); setTaskVersion(task.version); setTaskTitle(task.title); updated(value); setCurrentReady(true);
    }).catch(error => { if (!c.signal.aborted) { if (accessLost(error)) denied(); else setCurrentError(workflowError(error)); } });
    void workflowPages<Submission>('/t3/assignments/' + assignment.assignmentId + '/submissions', contextId, c.signal).then(items => {
      if (c.signal.aborted) return;
      if (items.some(item => item.assignmentId !== assignment.assignmentId)) { denied(); return; }
      setHistory(items);
    }).catch(error => { if (!c.signal.aborted) { setHistory([]); if (accessLost(error)) denied(); else setHistoryError(workflowError(error)); } })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    void workflowPages<TaskComment>('/t3/assignments/' + assignment.assignmentId + '/comments', contextId, c.signal).then(items => {
      if (c.signal.aborted) return;
      if (items.some(item => item.assignmentId !== assignment.assignmentId)) { denied(); return; }
      setComments(items);
    }).catch(error => { if (!c.signal.aborted) { setComments([]); if (accessLost(error)) denied(); else setCommentError(workflowError(error)); } });
    return () => c.abort();
    // This component is keyed by scope/assignment. Reload retains user-entered text.
  }, [taskId, assignment.assignmentId, contextId, refresh]);
  const reload = () => setRefresh(n => n + 1), blocked = command.busy || command.pending || !currentReady || !validVersion(current.version);
  const reviewedSubmission = history.find(item => item.submissionId === selectedReview)
    || history.reduce<Submission | undefined>((latest, item) => !latest || item.versionNo > latest.versionNo ? item : latest, undefined);
  const Column = 'div', Layout = 'div';
  const latest = history.find(item => item.submissionId === current.currentSubmissionId);
  const ai = useAiPreview<AiReviewPreview>([taskId, assignment.assignmentId, assignment.caseId, contextId, mentor, blocked, refresh,
    current.version, current.state, current.currentSubmissionId, latest?.versionNo, selectedReview, verdict], denied);
  const generateReview = () => {
    if (blocked || !mentor || !latest || current.state !== 'SUBMITTED') return;
    void ai.generate({comment: reviewText}, async signal => {
      const result = await api<AiReviewPreview>('/t3/submissions/' + encodeURIComponent(latest.submissionId) + '/ai-review-draft', {
        method: 'POST', signal, headers: contextId ? {'X-Context-Assignment-Id': contextId} : {},
        body: JSON.stringify({verdict, expectedSubmissionVersion: latest.versionNo}),
      });
      if (result.sourceRef !== undefined && (result.sourceRef !== 'submission:' + latest.submissionId || result.sourceVersion !== latest.versionNo)) throw new Error('Phiên bản gợi ý không còn phù hợp. Hãy tạo lại.');
      return result;
    }, result => ({comment: result.comment}));
  };
  return <section className="panel stack t3-workflow" aria-label="Bài nộp và trao đổi">
    {student ? <header className="student-submission-header"><span className={'t3-state t3-state-' + current.state}>{assignmentStateLabel(current.state)}</span>
      <button type="button" className="secondary" disabled={command.busy || command.pending} onClick={reload}>Tải lại bài nộp</button></header> : <>
    <header className="t3-card-heading t3-submission-heading"><div><h4>Bài nộp <small>{caseNames?.[current.caseId] || 'Hồ sơ ' + formatEntityShort(current.caseId)}</small></h4>
      <span className={'t3-state t3-state-' + current.state}>{assignmentStateLabel(current.state)}</span></div>
      <button type="button" className="secondary" disabled={command.busy} onClick={reload}>Tải lại bài nộp</button></header></>}
    {student && currentReady && <StudentChecklist key={current.assignmentId} taskId={taskId} taskVersion={taskVersion} taskTitle={taskTitle} assignment={current} userId={viewerUserId} denied={denied} onPrepare={!blocked&&current.state==='IN_PROGRESS'?()=>{setTab('submission');requestAnimationFrame(()=>document.querySelector<HTMLElement>('.student-submit-form')?.focus());}:undefined}/>}
    {student && <nav className="student-submission-tabs" aria-label="Chi tiết bài nộp">{([
      ['submission','Bài nộp'],['comments','Trao đổi'],['history','Lịch sử']
    ] as const).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}{id==='comments' && comments.length>0 ? ` (${comments.length})` : ''}</button>)}</nav>}
    {currentError && <p role="alert">{currentError}</p>}
    <CommandFeedback command={command} />
    <div hidden={student && tab!=='submission'}>
    {student && ['NEW', 'REVISION_REQUIRED'].includes(current.state) && <button disabled={blocked}
      onClick={() => command.run('/t3/assignments/' + current.assignmentId + '/status',
        { expectedVersion: current.version, state: 'IN_PROGRESS' }, () => {reload();onChanged?.();}, 'PATCH')}>{current.state==='NEW'?'Bắt đầu làm':'Bắt đầu bản sửa'}</button>}
    {student && current.state === 'IN_PROGRESS' && <form className="student-submit-form" aria-label="Chuẩn bị bài nộp" tabIndex={-1} onSubmit={event => {
      event.preventDefault(); if (!(artifactMode==='url'?httpsArtifact(url):fileIds.length>0&&filesReady) || !textWithin(note, 0, 2000)) return;
      command.run('/t3/assignments/' + current.assignmentId + '/submissions',
        { expectedAssignmentVersion: current.version, fileIds:artifactMode==='files'?fileIds:[], url:artifactMode==='url'?url:null, note: note.trim() || null }, () => { setUrl('');setFileIds([]);setNote('');setSelectedReview('');reload();onChanged?.(); });
    }}><fieldset className="student-submit-fields" data-artifact-mode={artifactMode} disabled={blocked}><legend>Nộp sản phẩm nhiệm vụ</legend>
      <label className="student-submit-field">Hình thức bài nộp<select value={artifactMode} onChange={e=>setArtifactMode(e.target.value as 'url'|'files')}><option value="url">Đường dẫn HTTPS</option><option value="files">Bộ tệp PDF/ZIP</option></select></label>
      {artifactMode==='url'?<><label className="student-submit-field">Đường dẫn bài nộp HTTPS<input type="url" required value={url} onChange={event => setUrl(event.target.value)} /></label>
      {url && !httpsArtifact(url) && <p role="alert">Dùng URL https:// hợp lệ, không chứa tài khoản hoặc mật khẩu.</p>}</>:<BoundFiles key={current.assignmentId+(contextId||'')} scope={{resourceType:'TASK_ASSIGNMENT',resourceId:current.assignmentId,purpose:'SUBMISSION',contextId}} ids={fileIds} onChange={setFileIds} onReady={setFilesReady} onDenied={denied} disabled={blocked}/>}
      <label>Ghi chú bài nộp<textarea value={note} onChange={event => setNote(event.target.value)} /></label>
      {!textWithin(note, 0, 2000) && <p role="alert">Ghi chú tối đa 2.000 ký tự.</p>}
      <button disabled={!(artifactMode==='url'?httpsArtifact(url):fileIds.length>0&&filesReady) || !textWithin(note, 0, 2000)}>Gửi bài nộp</button>
    </fieldset></form>}
    </div>
    <Layout {...(student ? {} : { className: 't3-submission-layout' })}>
    <Column hidden={student && tab==='comments'} {...(student ? {className:'stack student-submission-history'} : { className: 'stack t3-submission-history' })}>
    {taskSummary}
    <h4>{student && tab==='submission'?'Bản nộp hiện tại':'Lịch sử bài nộp'}</h4>
    {student && tab==='history' && history.length>0 && <label>Phiên bản bài nộp<select aria-label="Phiên bản bài nộp" value={reviewedSubmission?.submissionId || ''} onChange={e=>setSelectedReview(e.target.value)}>{[...history].sort((a,b)=>b.versionNo-a.versionNo).map(item=><option key={item.submissionId} value={item.submissionId}>Bản v{item.versionNo}{item.submissionId===current.currentSubmissionId?' · Hiện tại':''}</option>)}</select></label>}
    {loading ? <p role="status">Đang tải bài nộp…</p> : historyError ? <p role="alert">{historyError}</p>
      : history.length === 0 ? <p>Chưa có bài nộp cho nhiệm vụ này.</p> : history.filter(item=>!student || item.submissionId===(tab==='history'?reviewedSubmission?.submissionId:current.currentSubmissionId)).map(item => <article className="panel t3-submission-record" key={item.submissionId}>
        <div className="t3-sub-head">
          <h5>Bản nộp v{item.versionNo}{item.submissionId === current.currentSubmissionId ? ' · Hiện tại' : ''}</h5>
          <p className="t3-sub-meta"><span>{formatDateTimeDMY(item.submittedAt,'Asia/Ho_Chi_Minh')}</span><span className={'t3-sub-timeliness ' + (item.lateFlag ? 'is-late' : 'is-ontime')}>{item.lateFlag ? 'Nộp trễ' : 'Đúng hạn'}</span></p>
        </div>
        {item.url && (httpsArtifact(item.url) ? <a href={item.url} target="_blank" rel="noopener noreferrer">Mở URL bản v{item.versionNo}</a> : <p>URL không hợp lệ; không mở liên kết.</p>)}
        {item.note && <p className="t3-preserve-text t3-sub-note">{item.note}</p>}
        {item.fileIds.length > 0 && <div className="t3-submission-files"><p className="t3-sub-files-label">{item.fileIds.length} tệp đính kèm</p>
          <div className="t3-sub-files-list">{item.fileIds.map((id,i)=><BoundDownload key={id} id={id} contextId={contextId} onDenied={denied} label={'Tải tệp '+(i+1)+' · bản v'+item.versionNo}/>)}</div>
        </div>}
        {!student && history.length > 1 && <button type="button" className="secondary" aria-pressed={reviewedSubmission?.submissionId === item.submissionId}
          onClick={() => setSelectedReview(item.submissionId)}>Xem nhận xét bản v{item.versionNo}</button>}
        {(student || reviewedSubmission?.submissionId === item.submissionId) && <SubmissionFeedback key={item.submissionId}
          submission={item} contextId={contextId} denied={denied} student={student} userNames={userNames} />}

      </article>)}
    </Column>
    <Column hidden={student && tab!=='comments'} {...(student ? {className:'stack student-submission-thread'} : { className: 'stack t3-submission-thread' })}>
        {mentor && !loading && !historyError && current.state === 'SUBMITTED' && latest && <form className="t3-mentor-review" onSubmit={event => {
          event.preventDefault(); if (!textWithin(reviewText, 1, 2000)) return;
          command.run<Review>('/t3/submissions/' + latest.submissionId + '/reviews',
            { expectedAssignmentVersion: current.version, verdict, comment: reviewText.trim() }, () => { setSelectedReview(latest.submissionId); setReviewText(''); ai.cancel(); reload(); });
        }}><fieldset disabled={blocked}><legend>Nhận xét bản nộp hiện tại</legend>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
            <button type="button" className="secondary" disabled={blocked || ai.session.busy} onClick={generateReview}>{ai.session.busy ? 'Đang soạn gợi ý…' : 'Gợi ý nhận xét'}</button>
          </div>
          <label>Kết quả nhận xét<select value={verdict} onChange={event => setVerdict(event.target.value as Review['verdict'])}>
            <option value="REQUEST_REVISION">Yêu cầu sửa</option><option value="ACCEPT">Chấp nhận</option></select></label>
          <label>Nhận xét bài nộp<textarea required value={reviewText} onChange={event => setReviewText(event.target.value)} /></label>
          <AiDraftPreview draft={ai} values={{comment: reviewText}} labels={{comment:'Nhận xét'}} apply={(_, value) => setReviewText(value)} regenerate={generateReview} note={ai.session.preview?.result.privacySummary}/>
          <button disabled={!textWithin(reviewText, 1, 2000)}>Gửi nhận xét bài nộp</button>
        </fieldset></form>}
    <h4>Trao đổi về nhiệm vụ</h4>
    {commentError && <p role="alert">{commentError}</p>}
    {!student && !loading && !commentError && !comments.length && <p className="muted">Chưa có trao đổi.</p>}
    {student && !comments.length && !commentError && <p className="muted">Chưa có trao đổi về nhiệm vụ này.</p>}
    {comments.map(item => <article className="student-task-comment" key={item.commentId}><p>{student ? (item.authorUserId===viewerUserId?'Bạn':userNames?.[item.authorUserId] || 'Thành viên trong nhiệm vụ') : <strong title={item.authorUserId}>{userNames?.[item.authorUserId] || formatUserLabel(item.authorUserId, undefined, 'Thành viên')}</strong>} · {formatDateTimeDMY(item.createdAt,'Asia/Ho_Chi_Minh')}</p><p className="t3-preserve-text">{item.text}</p></article>)}
    {(student || mentor) && <form onSubmit={event => { event.preventDefault(); if (!textWithin(comment, 1, 2000)) return;
      command.run('/t3/assignments/' + current.assignmentId + '/comments', { text: comment.trim() }, () => { setComment(''); reload(); });
    }}><fieldset disabled={blocked}><label>Nội dung trao đổi<textarea required value={comment} onChange={event => setComment(event.target.value)} /></label>
      <button disabled={!textWithin(comment, 1, 2000)}>Gửi trao đổi</button></fieldset></form>}
    </Column></Layout>
  </section>;
}

function SubmissionFeedback({ submission, contextId, denied, student, userNames }: {
  submission: Submission; contextId?: string; denied: () => void; student: boolean; userNames?: Record<string, string>;
}) {
  const [review, setReview] = useState<Review | null>(null), [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController(); setReview(null); setLoading(true); setMessage('');
    // DEV05 additive GET returns one immutable ReviewDto, or 204 when not reviewed.
    void workflowRead<Review | undefined>('/t3/submissions/' + encodeURIComponent(submission.submissionId) + '/reviews', contextId, c.signal)
      .then(value => {
        if (c.signal.aborted) return;
        if (value === undefined) return;
        if (!value || value.submissionId !== submission.submissionId || value.reviewedVersionNo !== submission.versionNo
          || !['ACCEPT', 'REQUEST_REVISION'].includes(value.verdict)) { denied(); return; }
        setReview(value);
      }).catch(error => {
        if (c.signal.aborted) return;
        if (accessLost(error) || error instanceof ApiError && error.status === 404) denied();
        else setMessage(workflowError(error));
      }).finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [submission.submissionId, submission.versionNo, contextId, retry]);
  if (!student && !loading && !message && !review) {
    return <section className="muted" aria-label="Nhận xét bài nộp đã lưu"><p>Bản nộp này chưa có nhận xét.</p></section>;
  }
  return <section className="t3-submission-feedback" data-verdict={review?.verdict || 'PENDING'} aria-label="Nhận xét bài nộp đã lưu">
    <div className="t3-feedback-head">
      <h5>Nhận xét của người hướng dẫn · Lần nộp {submission.versionNo}</h5>
      {review && <span className={'t3-feedback-verdict ' + (review.verdict === 'ACCEPT' ? 'is-accept' : 'is-revision')}>Kết quả: {review.verdict === 'ACCEPT' ? 'Chấp nhận' : 'Yêu cầu sửa'}</span>}
    </div>
    {loading ? <p role="status">Đang tải nhận xét…</p> : message ? <>
      <p role="alert">{message}</p><button type="button" onClick={() => setRetry(n => n + 1)}>Tải lại nhận xét bài nộp</button>
    </> : review ? <>
      <p className="t3-preserve-text t3-feedback-body">{review.comment}</p>
      <p className="t3-feedback-author">Người nhận xét: <strong title={student ? undefined : review.reviewerUserId}>{userNames?.[review.reviewerUserId] || (student ? 'Người hướng dẫn' : formatUserLabel(review.reviewerUserId, undefined, 'Người hướng dẫn'))}</strong> · {formatDateTimeDMY(review.createdAt,'Asia/Ho_Chi_Minh')}</p>
    </> : <p className="t3-feedback-empty">{student?'Đang chờ Mentor phản hồi.':'Bản nộp này chưa có nhận xét.'}</p>}
  </section>;
}
