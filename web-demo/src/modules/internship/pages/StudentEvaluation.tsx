import { useEffect, useState } from 'react';
import { GuideSummary } from '../../../ui/GuideSummary';
import { EmptyState, Icon, LoadingState } from '../../../components';
import { getMyCase, listMyInvitations } from '../../student/api';
import { useMyInternshipCases,myInternshipCaseLabel } from '../../student/my-cases';
import { gradeAccessLost, studentEvaluation, type Evaluation, type StudentResult } from '../evaluation';
import { workflowRead } from '../workflow-api';
import { uuidPattern } from '../workflow';
import { ReportEvidence } from './ReportEvidence';
import './student-evaluation.css';
import {useNoticeFocus} from '../../notifications/useNoticeFocus';

type PlacementLabel = { title: string; company: string };
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const publishedDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
});

export function StudentEvaluationWorkspace({ userId, denied }: { userId: string; denied: () => void }) {
  const focusedCase=useNoticeFocus('result');
  const { items: cases, error, retry } = useMyInternshipCases(userId);
  const [selected, setSelected] = useState('');
  const [lookup, setLookup] = useState('');
  const [openedCase, setOpenedCase] = useState('');
  useEffect(()=>{if(focusedCase&&uuidPattern.test(focusedCase)){setOpenedCase(focusedCase);setSelected(focusedCase);}},[focusedCase]);
  const [labels, setLabels] = useState<Record<string, PlacementLabel>>({});
  const choices = [...new Set([...(cases ?? []).map(item => item.caseId), ...(openedCase ? [openedCase] : [])])];
  const caseId = choices.includes(selected) ? selected : choices.length === 1 ? choices[0] : '';
  const labelOf = (id: string, _index: number) => labels[id]?.title || myInternshipCaseLabel(cases?.find(item=>item.caseId===id),id);
  const companyOf = (id: string) => labels[id]?.title ? labels[id].company : undefined;

  useEffect(() => {
    const ids = [...new Set([...(cases ?? []).map(item => item.caseId), ...(openedCase ? [openedCase] : [])])];
    if (ids.length === 0) return;
    const controller = new AbortController();
    void Promise.all([
      listMyInvitations(controller.signal),
      Promise.allSettled(ids.map(id => getMyCase(id, controller.signal))),
    ]).then(([invitations, cases]) => {
      if (controller.signal.aborted) return;
      const accepted = new Map(invitations.filter(item => item.state === 'ACCEPTED' && item.placementId)
        .map(item => [item.placementId, item]));
      const next: Record<string, PlacementLabel> = {};
      for (const [index, result] of cases.entries()) {
        if (result.status !== 'fulfilled' || result.value.caseId !== ids[index]) continue;
        const invitation = accepted.get(result.value.placementId);
        if (!invitation) continue;
        const title = invitation.title.replace(/^DEMO-[\w-]+\s+[-–—]\s+/i, '').trim();
        next[result.value.caseId] = { title, company: invitation.enterpriseName.trim() };
      }
      setLabels(next);
    }).catch(() => {
      if (!controller.signal.aborted) setLabels({});
    });
    return () => controller.abort();
  }, [cases, openedCase]);

  return <div className="student-evaluation-page">
    <section className="panel student-evaluation-header" aria-labelledby="student-evaluation-title">
      <div className="student-evaluation-heading">
        <span className="student-evaluation-icon"><Icon name="graduation" size={24} /></span>
        <div><h1 id="student-evaluation-title">Đánh giá thực tập</h1>
          <p>Xem điểm và nhận xét theo từng tiêu chí.</p></div>
      </div>
      {choices.length > 1
        ? <label className="student-evaluation-field">Hồ sơ thực tập
          <select value={caseId} onChange={event => setSelected(event.target.value)}>
            <option value="" disabled>Chọn hồ sơ thực tập…</option>
            {choices.map((id, index) => <option key={id} value={id}>{[labelOf(id, index), companyOf(id)].filter(Boolean).join(' · ')}</option>)}
          </select>
        </label>
        : caseId && <div className="student-evaluation-placement">
          <Icon name="briefcase" size={18} /><div><strong>{labelOf(caseId, 0)}</strong>
            {companyOf(caseId) && <p>{companyOf(caseId)}</p>}</div>
        </div>}
    </section>

    {caseId ? <StudentEvaluation key={caseId} caseId={caseId} denied={denied} />
      : <section className="panel student-evaluation-result">
        {error ? <EmptyState icon="alert" title="Chưa tải được hồ sơ thực tập">
          <button type="button" className="secondary" onClick={retry}>Thử lại</button>
        </EmptyState> : cases === null ? <LoadingState label="Đang tải hồ sơ thực tập…" />
          : choices.length > 1 ? <EmptyState icon="briefcase" title="Chọn một hồ sơ để xem kết quả" />
          : <EmptyState icon="briefcase" title="Chưa có hồ sơ trong danh sách"
            description="Nếu đã được cấp hồ sơ, bạn có thể mở hồ sơ đó ở bên dưới." />}
      </section>}

    {(cases !== null || !!error) && <details className="student-evaluation-lookup guide-toggle">
      <summary><GuideSummary icon="search" title="Mở hồ sơ khác" hint="Nhập mã hồ sơ để xem đánh giá của hồ sơ khác" /></summary>
      <form className="t3-inline-form" onSubmit={event => {
        event.preventDefault();
        const id = lookup.trim().toLowerCase();
        if (!uuidPattern.test(id)) return;
        setOpenedCase(id);
        setSelected(id);
        setLookup('');
        event.currentTarget.parentElement?.removeAttribute('open');
      }}>
        <label className="student-evaluation-field">Mã hồ sơ thực tập
          <input value={lookup} onChange={event => setLookup(event.target.value)} placeholder="Nhập mã hồ sơ được cấp" />
        </label>
        <button type="submit" className="secondary" disabled={!uuidPattern.test(lookup.trim())}>Mở đánh giá hồ sơ</button>
      </form>
    </details>}
  </div>;
}

export function StudentEvaluation({ caseId, denied }: { caseId: string; denied: () => void }) {
  const [value, setValue] = useState<Evaluation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setValue(null);
    setLoading(true);
    setError('');
    void workflowRead<StudentResult>('/t3/me/results?' + new URLSearchParams({ caseId }), undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setValue(studentEvaluation(result, caseId));
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (gradeAccessLost(failure)) denied();
      else setError('Không thể xác nhận kết quả. Vui lòng tải lại.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [caseId, attempt]);

  useEffect(() => {
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  function refresh() {
    setValue(null);
    setLoading(true);
    setError('');
    setAttempt(previous => previous + 1);
  }

  return <section className="panel student-evaluation-result" aria-label="Kết quả của sinh viên">
    <header className="student-evaluation-result-header">
      <h2>Kết quả thực tập của tôi</h2>
      <button type="button" className="secondary" onClick={refresh} disabled={loading}>
        <Icon name="refresh" size={16} />Tải lại kết quả
      </button>
    </header>
    <div aria-live="polite">
      {loading ? <LoadingState label="Đang kiểm tra quyền xem kết quả…" />
        : error ? <p className="student-evaluation-error" role="alert">{error}</p>
        : value ? <StudentScorecard value={value} denied={denied} />
        : <EmptyState icon="lock" title="Kết quả chưa được phép hiển thị."
          description="Bạn có thể xem điểm và nhận xét khi kết quả đã được công bố và được phép hiển thị." />}
    </div>
  </section>;
}

function StudentScorecard({ value, denied }: { value: Evaluation; denied: () => void }) {
  const date = value.publishedAt ? new Date(value.publishedAt) : null;
  const scores = new Map(value.scores.map(score => [score.criterionCode, score]));

  return <section className="student-scorecard" aria-label="Nội dung đánh giá">
    <div className="student-scorecard-summary">
      <h3><span>Điểm tổng</span>{' '}<strong>{number.format(value.total100)}</strong> <small>/ 100</small></h3>
      <div className="student-scorecard-publication">
        <span className="student-scorecard-status"><Icon name="check" size={15} />Đã công bố</span>
        {date && !Number.isNaN(date.getTime()) && <p>Ngày công bố <time dateTime={value.publishedAt!}>{publishedDate.format(date)}</time></p>}
      </div>
    </div>
    <div className="student-scorecard-criteria">
      <h3>Điểm và nhận xét theo tiêu chí</h3>
      <ul>
        {value.template.criteria.map(criterion => {
          const score = scores.get(criterion.criterionCode);
          return <li key={criterion.criterionCode}>
            <div className="student-scorecard-criterion">
              <div><h4>{criterion.label || 'Tiêu chí đánh giá'}</h4><span>Trọng số {number.format(criterion.weight)}%</span></div>
              <p><strong>{score ? number.format(score.score) : '—'}</strong> / 5</p>
            </div>
            <p className="student-scorecard-comment">{score?.comment || 'Chưa có nhận xét.'}</p>
            {!!score?.evidenceFileIds.length && <ReportEvidence evaluation studentView reportId={value.evaluationId}
              fileIds={score.evidenceFileIds} editable={false} disabled={false} changed={() => {}} denied={denied} />}
          </li>;
        })}
      </ul>
    </div>
  </section>;
}
