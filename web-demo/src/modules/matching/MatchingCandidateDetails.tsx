import { useId, useLayoutEffect, useRef, useState } from 'react';
import { formatCriterionDisplay } from '../cooperation/referenceNames';

export type MatchingCriterion = { criterionCode: string; type: string; kind: string; status: 'PASS' | 'FAIL' | 'UNKNOWN'; reasonCode: string };
const reasonLabels: Record<string, string> = {
  SATISFIED: 'Đạt tiêu chí', REQUIRED_NOT_SATISFIED: 'Chưa đạt tiêu chí bắt buộc', DATA_NOT_DECLARED: 'Chưa có thông tin để đánh giá',
};

export function MatchingSkills({ text }: { text: string }) {
  const id = useId(), ref = useRef<HTMLSpanElement>(null);
  const [expanded, setExpanded] = useState(false), [overflowed, setOverflowed] = useState(false);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || expanded) return;
    const measure = () => setOverflowed(node.scrollHeight > node.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text, expanded]);
  return <div className="matching-skill-copy">
    <span ref={ref} id={id} className={'matching-skills-text' + (expanded ? ' is-expanded' : '')}>{text}</span>
    {(overflowed || expanded) && <button type="button" className="matching-row-link" aria-controls={id} aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}>{expanded ? 'Thu gọn' : 'Xem thêm'}</button>}
  </div>;
}

export function MatchingCriteria({ items, studentName, skillNames, majorNames, requiredMajorCodes }: {
  items: MatchingCriterion[]; studentName: string; skillNames: Record<string, string>; majorNames: Record<string, string>; requiredMajorCodes: string[];
}) {
  const required = items.filter(item => item.type === 'REQUIRED'), preferred = items.filter(item => item.type !== 'REQUIRED');
  const failed = required.filter(item => item.status === 'FAIL'), unknown = required.filter(item => item.status === 'UNKNOWN');
  const state = failed.length ? 'fail' : unknown.length ? 'unknown' : 'pass';
  const label = (item: MatchingCriterion) => item.kind === 'STUDY_YEAR' ? 'Năm thứ đang học' : item.kind === 'ACCUMULATED_CREDITS' ? 'Tín chỉ tích lũy'
    : formatCriterionDisplay(item.criterionCode, skillNames, majorNames, requiredMajorCodes, item.kind);
  const summary = failed.length ? `${failed.length} chưa đạt${unknown.length ? ` · ${unknown.length} chưa rõ` : ''}`
    : unknown.length ? `${unknown.length} chưa rõ` : required.length ? `Đạt ${required.length}/${required.length} tiêu chí` : `${preferred.length} tiêu chí ưu tiên`;
  const renderItems = (rows: MatchingCriterion[]) => <ul className="matching-criteria-list">{rows.map((item, index) =>
    <li key={`${item.criterionCode}-${index}`} title={reasonLabels[item.reasonCode] || item.reasonCode}>
      <span className={'matching-criterion-state ' + item.status.toLowerCase()}>{item.status === 'PASS' ? 'Đạt' : item.status === 'FAIL' ? 'Không đạt' : 'Chưa rõ'}</span>
      <span>{label(item)}</span>
    </li>)}</ul>;
  if (!items.length) return <span className="muted">Chưa có tiêu chí đối chiếu</span>;
  return <div className="matching-criteria-copy">
    <details className="matching-criteria-disclosure" data-state={state}>
      <summary aria-label={`Tiêu chí đối chiếu của ${studentName}`}><span className="matching-criteria-overview">{summary}</span></summary>
      {required.length > 0 && <>{preferred.length > 0 && <p className="matching-criteria-group">Bắt buộc</p>}{renderItems(required)}</>}
      {preferred.length > 0 && <><p className="matching-criteria-group">Ưu tiên</p>{renderItems(preferred)}</>}
    </details>
    {(failed.length > 0 || unknown.length > 0) && <p className="matching-criteria-issues">{[...failed, ...unknown].slice(0, 2).map(label).join(' · ')}</p>}
  </div>;
}
