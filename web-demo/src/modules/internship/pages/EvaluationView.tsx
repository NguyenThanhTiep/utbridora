import { formatDateDMY } from '../../../ui/dateFormat';
import type { Evaluation } from '../evaluation';
import { evaluationStateLabel } from '../displayLabels';
import { ReportEvidence } from './ReportEvidence';

const demoEvaluationDecision = /^utb-synth-\d{8}-v\d+\/EVALUATION\/\d+\/\d+\/\d+$/;

export function EvaluationView({ value, contextId, denied, compactSchool = false, mentorView = false, hideEvidence = false }: { value: Evaluation; contextId?: string; denied: () => void; compactSchool?: boolean; mentorView?: boolean; hideEvidence?: boolean }) {
  return <section className={compactSchool ? 'school-grade-result' : mentorView?'mew-readonly':'panel stack'} aria-label="Nội dung đánh giá">
    {mentorView ? <header><span className={'mew-status state-'+value.state}>{evaluationStateLabel(value.state)}</span><p>Lần đánh giá {value.revisionNo} · Bản lưu {value.version} · Mẫu phiên bản {value.template.templateVersion}</p><strong>Điểm tổng: {value.total100.toFixed(2)} / 100</strong></header> : compactSchool ? <div className="school-grade-score">
      <div><p><span className={'school-grade-state state-' + value.state}>{evaluationStateLabel(value.state)}</span></p>
        <p>Lần đánh giá {value.revisionNo}</p></div>
      <div className="school-grade-score-value">
        <span>Điểm tổng</span><strong>{value.total100.toFixed(2)}</strong><span>/ 100</span>
      </div>
    </div> : <>
      <p><span className={'t3-grade-status state-' + value.state}>{evaluationStateLabel(value.state)}</span> · Lần đánh giá {value.revisionNo} · Mẫu đánh giá · Phiên bản {value.template.templateVersion}</p>
      <p className="t3-tech-meta">Trạng thái: {value.state} · Revision {value.revisionNo} · Version {value.version}</p>
    <h3>Điểm tổng: {value.total100.toFixed(2)} / 100</h3></>}
    {value.publishedAt && (compactSchool ? <dl className="school-grade-publication">
      <div><dt>Ngày công bố</dt><dd><time dateTime={value.publishedAt} title={new Date(value.publishedAt).toLocaleString('vi-VN')}>{formatDateDMY(value.publishedAt)}</time></dd></div>
      {value.decisionRef && <div><dt>Căn cứ công bố</dt><dd>{demoEvaluationDecision.test(value.decisionRef) ? 'Đánh giá mẫu' : value.decisionRef}</dd></div>}
    </dl> : <p>Công bố: {new Date(value.publishedAt).toLocaleString('vi-VN')} · Căn cứ: {value.decisionRef}</p>)}
    {value.template.criteria.map(c => { const s=value.scores.find(v => v.criterionCode === c.criterionCode); return <article key={c.criterionCode}>
      {compactSchool ? <header className="school-grade-criterion">
        <h4>{c.label} <span>{c.weight}%</span></h4><p>{s?.score ?? '—'} <span>/ 5</span></p>
      </header> : <><h4>{c.label} · {c.weight}%</h4><p>Điểm: {s?.score} / 5</p></>}
      <p className="t3-preserve-text">{s?.comment || 'Không có nhận xét'}</p>
      {!hideEvidence && !!s?.evidenceFileIds.length && <ReportEvidence evaluation reportId={value.evaluationId} fileIds={s.evidenceFileIds}
        contextId={contextId} editable={false} disabled={false} changed={() => {}} denied={denied} />}
    </article>; })}
  </section>;
}
