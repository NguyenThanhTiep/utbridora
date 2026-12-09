import { formatDateTimeDMY } from '../../../ui/dateFormat';
import { useEffect, useState } from 'react';
import { ApiError } from '../../../api';
import { Notice } from '../../../components';
import { scopedRead, workflowError } from './api';
import { canLeaveDemand } from '../navigation';
import { SchoolFollowUpPanels } from './SchoolFollowUpPanels';
import { evaluationLabels, schoolEvaluation, type SchoolEvaluation } from './schoolEvaluation';

/** Read-only view of scoped internship evaluations for a handed-off placement. */
export function SchoolPlacementFollowUp({ org, termId, caseId, placementId, placementState }: {
  org: string; termId: string; caseId: string; placementId?: string; placementState?: string;
}) {
  const [revision, setRevision] = useState(0);
  const scopeKey = [org, termId, caseId, placementId].join(':');
  const [loaded, setLoaded] = useState<{ key: string; rows: SchoolEvaluation[] } | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const rows = loaded?.key === scopeKey ? loaded.rows : null;

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && canLeaveDemand()) setRevision(value => value + 1);
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setMessage('');
    setLoading(true);
    void (async () => {
      const values = new Map<string, SchoolEvaluation>();
      for (let page = 0; ; page++) {
        const query = new URLSearchParams({ caseId, termId, ...(placementId ? { placementId } : {}), page: String(page), size: '100' });
        const result = await scopedRead<{ content: unknown[]; totalPages: number }>(org, '/t3/school/evaluations?' + query, controller.signal);
        if (!result || !Array.isArray(result.content) || !Number.isSafeInteger(result.totalPages) || result.totalPages < 0) {
          throw new Error('Invalid evaluation page');
        }
        for (const value of result.content) {
          const row = schoolEvaluation(value, { caseId, termId, placementId });
          if (row) values.set(row.evaluationId + ':' + row.revisionNo, row);
        }
        if (page + 1 >= result.totalPages) break;
        if (page >= 10000) throw new Error('Incomplete evaluation results');
      }
      if (!controller.signal.aborted) {
        setLoaded({
          key: scopeKey,
          rows: [...values.values()].sort((a, b) => (b.revisionNo || 0) - (a.revisionNo || 0)),
        });
      }
    })().catch(error => {
      if (controller.signal.aborted) return;
      setLoaded(null);
      setMessage(
        error instanceof ApiError && [404, 503].includes(error.status)
          ? 'Chức năng tra cứu đánh giá theo trường và học kỳ hiện chưa sẵn sàng trong môi trường này.'
          : error instanceof ApiError && [401, 403].includes(error.status)
            ? 'Bạn chưa được cấp quyền xem đánh giá của hồ sơ này.'
            : workflowError(error),
      );
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [org, termId, caseId, placementId, scopeKey, revision]);

  const published = Boolean(rows?.some(row => row.state === 'PUBLISHED'));
  const statusBadge = loading && !rows
    ? { cls: 't5-badge-neutral', text: 'Đang tải…' }
    : published
      ? { cls: 't5-badge-success', text: 'Đã công bố' }
      : rows && rows.length > 0
        ? { cls: 't5-badge-warning', text: 'Chưa công bố' }
        : rows
          ? { cls: 't5-badge-neutral', text: 'Chưa có đánh giá' }
          : { cls: 't5-badge-warning', text: 'Chưa đọc được' };

  return (
    <section className="school-placement-followup" aria-label="Theo dõi đánh giá và lịch sử">
      <h4>Theo dõi sau bàn giao</h4>
      <p>Tổng hợp kết quả đánh giá, chính sách hiển thị điểm và tình trạng hoàn tất thực tập trong phạm vi trường và học kỳ.</p>
      <div className="t5-detail-grid">
        <section className="t5-detail-card" aria-label="Giám sát đánh giá và công bố điểm">
          <div className="t5-card-heading">
            <h5>Theo dõi đánh giá</h5>
            <span className={`t5-badge ${statusBadge.cls}`}>{statusBadge.text}</span>
          </div>
          <div className="followup-actions-row">
            <button
              type="button"
              className="secondary"
              disabled={loading}
              onClick={() => {
                if (canLeaveDemand()) setRevision(value => value + 1);
              }}
            >
              Tải lại đánh giá
            </button>
          </div>
          {loading && <p className="rc-loading-state" role="status">Đang tải đánh giá…</p>}
          <Notice message={message} tone="info" />
          {rows && (rows.length === 0
            ? <p>Chưa có bản đánh giá nào được ghi nhận cho hồ sơ thực tập này.</p>
            : (
              <ul className="school-evaluation-list">
                {rows.map(row => (
                  <li key={row.evaluationId + ':' + row.revisionNo}>
                    <span className={'t5-badge ' + (row.state === 'PUBLISHED' ? 't5-badge-success' : 't5-badge-warning')}>
                      {evaluationLabels[row.state]}
                    </span>
                    <p>
                      {evaluationLabels[row.state]}
                      {row.revisionNo !== null && ` · Lần ${row.revisionNo}`}
                      {' · '}
                      {row.total100 === null ? 'Chưa có điểm tổng kết' : `Điểm: ${row.total100}/100`}
                      {row.publishedAt && ` · Công bố: ${new Date(row.publishedAt).toLocaleString('vi-VN')}`}
                    </p>
                    {row.comments.length > 0 && (
                      <div>
                        <strong>Nhận xét người hướng dẫn</strong>
                        {row.comments.map((comment, index) => <p key={index}>{comment}</p>)}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ))}
          {rows && rows.length > 0 && !published && (
            <p>Đơn vị hướng dẫn đã lập đánh giá nhưng chưa công bố chính thức.</p>
          )}
          <ul className="t5-checklist" aria-label="Điều kiện công bố điểm">
            <li>
              <span>Kết quả đánh giá</span>
              <span className={'t5-badge ' + (published ? 't5-badge-success' : rows?.length ? 't5-badge-warning' : 't5-badge-neutral')}>
                {published ? 'Đã công bố' : rows?.length ? 'Chờ công bố' : 'Chưa có đánh giá'}
              </span>
            </li>
            <li>
              <span>Quyền công bố theo trường và kỳ</span>
              <span className={'t5-badge ' + (message ? 't5-badge-warning' : 't5-badge-success')}>
                {message ? 'Chưa kiểm tra được' : 'Đang áp dụng'}
              </span>
            </li>
          </ul>
          <p className="field-hint">
            Việc chấm, chỉnh sửa hoặc công bố điểm chính thức được thực hiện trong trang chi tiết hồ sơ thực tập.
          </p>
        </section>
        <SchoolFollowUpPanels evaluations={rows} placementState={placementState} caseId={caseId} />
      </div>
    </section>
  );
}
