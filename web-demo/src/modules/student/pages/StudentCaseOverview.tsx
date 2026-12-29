import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '../../../components';
import { useBrowserRouting } from '../../../routing/BrowserRouting';
import { view } from '../../../routing/routes';
import { academicTermScopeLabel } from '../../../ui/academicTerms';
import type { CaseRef } from '../../internship/cases';
import { workflowPages } from '../../internship/workflow-api';
import { useMyInternshipCases } from '../my-cases';
import '../styles.css';

type TaskRow = { taskId: string; assignments: { studentUserId: string; caseId: string; state: string }[] };
type ReportRow = { reportId: string; caseId: string; state: string };

/** Student view of /workspace/cases/{id}: who, where and when, progress from the student's own tasks and reports, and the next pages to open. */
export function StudentCaseOverview({ caseId, userId, caseRef, status, error, refresh }: { caseId: string; userId: string; caseRef: CaseRef | null; status: ReactNode; error: ReactNode; refresh: ReactNode }) {
  const router = useBrowserRouting();
  const { items } = useMyInternshipCases(userId);
  const item = items?.find(row => row.caseId === caseId);
  const [tasks, setTasks] = useState<string[] | null>(null), [reports, setReports] = useState<string[] | null>(null);
  useEffect(() => {
    if (!caseRef) { setTasks(null); setReports(null); return; }
    const c = new AbortController();
    void workflowPages<TaskRow>('/t3/tasks?caseId=' + encodeURIComponent(caseId), undefined, c.signal)
      .then(rows => { if (!c.signal.aborted) setTasks(rows.flatMap(t => t.assignments.filter(a => a.caseId === caseId && a.studentUserId === userId).map(a => a.state))); })
      .catch(() => { if (!c.signal.aborted) setTasks(null); });
    void workflowPages<ReportRow>('/t3/reports?caseId=' + encodeURIComponent(caseId), undefined, c.signal)
      .then(rows => { if (!c.signal.aborted) setReports(rows.filter(r => r.caseId === caseId).map(r => r.state)); })
      .catch(() => { if (!c.signal.aborted) setReports(null); });
    return () => c.abort();
  }, [caseId, userId, caseRef]);
  const done = tasks?.filter(s => s === 'COMPLETED').length ?? 0, open = tasks?.filter(s => ['NEW', 'IN_PROGRESS', 'REVISION_REQUIRED'].includes(s)).length ?? 0;
  const reviewed = reports?.filter(s => s === 'REVIEWED').length ?? 0, sent = reports?.filter(s => s !== 'DRAFT').length ?? 0;
  const go = (screen: string) => router?.go(view(screen));
  return <div className="student-page student-case-overview">
    <section className="panel student-case-hero">
      <header className="student-case-hero-head">
        <div><span className="myi-card-kicker">Doanh nghiệp tiếp nhận</span><h2>{item?.enterpriseName || 'Hồ sơ thực tập'}</h2></div>
        {refresh}
      </header>
      {error}
      {!caseRef && !error && <p role="status">Đang kiểm tra quyền truy cập hồ sơ…</p>}
      {caseRef && <>
        <div className="student-case-status">{status}</div>
        <dl className="myi-facts student-case-facts">
          <div className="myi-fact"><dt>Nhà trường</dt><dd>{item?.schoolName || '—'}</dd></div>
          <div className="myi-fact is-term"><dt>Kỳ thực tập</dt><dd>{item ? (academicTermScopeLabel(item.termCode) === 'Kỳ thực tập' ? item.termCode : academicTermScopeLabel(item.termCode)) : '—'}</dd></div>
        </dl>
      </>}
    </section>
    {caseRef && <>
      <section className="student-case-progress" aria-label="Tiến độ hồ sơ thực tập">
        <div className="student-case-tile is-tasks"><span className="student-case-tile-icon"><Icon name="check" size={18} /></span><div><span>Nhiệm vụ hoàn thành</span>
          <strong>{tasks ? done + ' / ' + tasks.length : '—'}</strong>{tasks && tasks.length > 0 && <progress className="student-case-bar" max={tasks.length} value={done} aria-label="Tỉ lệ nhiệm vụ hoàn thành" />}</div></div>
        <div className="student-case-tile is-open"><span className="student-case-tile-icon"><Icon name="clock" size={18} /></span><div><span>Việc cần xử lý</span><strong>{tasks ? open : '—'}</strong><small>Chưa bắt đầu, đang làm hoặc cần sửa</small></div></div>
        <div className="student-case-tile is-reports"><span className="student-case-tile-icon"><Icon name="file" size={18} /></span><div><span>Báo cáo tuần đã nộp</span><strong>{reports ? sent : '—'}</strong><small>{reports ? reviewed + ' báo cáo đã có nhận xét' : 'Chưa tải được'}</small></div></div>
      </section>
      <section className="panel student-case-links" aria-label="Đi tới">
        <button type="button" onClick={() => go('student-tasks')}><Icon name="layers" size={18} /><span>Nhiệm vụ và sản phẩm<small>Làm, nộp bài và xem nhận xét của Mentor</small></span><Icon name="chevron-right" size={16} /></button>
        <button type="button" onClick={() => go('student-reports')}><Icon name="file" size={18} /><span>Báo cáo và đánh giá<small>Viết báo cáo tuần, xem kết quả được công bố</small></span><Icon name="chevron-right" size={16} /></button>
        <button type="button" onClick={() => go('student-internship')}><Icon name="briefcase" size={18} /><span>Thực tập của tôi<small>Tất cả hồ sơ thực tập của bạn</small></span><Icon name="chevron-right" size={16} /></button>
      </section>
    </>}
  </div>;
}
