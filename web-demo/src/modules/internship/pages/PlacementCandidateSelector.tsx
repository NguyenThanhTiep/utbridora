import { useEffect, useState } from 'react';
import { Pagination } from '../../../components';
import { Badge, Empty, Loading, Notice } from '../../workspace-ui';
import './placement-candidates.css';
import type { Cohort, WorkspaceAssignment } from '../types';
import { accessLost, workflowError, workflowRead } from '../workflow-api';
import { CommandFeedback, useWorkflowCommand } from '../useWorkflowCommand';

type Candidate = {
  placementId: string; placementState: string; caseState: string | null; selectable: boolean; reasonCode: string;
  allowedIdentityFields: string[]; displayName: string | null; studentCode: string | null;
};
type CandidatePage = {
  cohortVersion: number; content: Candidate[]; page: number; size: number; totalElements: number; totalPages: number;
};
type BatchResult = { cohortId: string; version: number; items: { placementId: string; outcome: string; reasonCode: string }[] };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reason(code: string) {
  return code === 'NONE'
    ? 'Có thể tiếp nhận'
    : code === 'WAITING_HANDOFF'
      ? 'Chờ bàn giao hồ sơ từ nhà trường'
      : code === 'ALREADY_PRESENT'
        ? 'Đã có trong đợt này'
        : 'Chưa đủ điều kiện tiếp nhận';
}

function identity(row: Candidate) {
  return [
    row.allowedIdentityFields.includes('displayName') && row.displayName,
    row.allowedIdentityFields.includes('studentCode') && row.studentCode,
  ].filter(Boolean).join(' · ') || 'Chưa cấp quyền hiển thị tên';
}

function valid(value: CandidatePage, page: number) {
  return value && value.page === page && value.size === 25 && Number.isSafeInteger(value.cohortVersion) && value.cohortVersion > 0
    && Number.isSafeInteger(value.totalElements) && value.totalElements >= 0 && Number.isSafeInteger(value.totalPages)
    && value.totalPages === Math.ceil(value.totalElements / 25) && Array.isArray(value.content) && value.content.length <= 25
    && new Set(value.content.map(row => row.placementId)).size === value.content.length
    && value.content.every(row => uuid.test(row.placementId) && ['APPROVED', 'ACTIVE'].includes(row.placementState)
      && typeof row.selectable === 'boolean' && ['NONE', 'WAITING_HANDOFF', 'ALREADY_PRESENT', 'PLACEMENT_UNAVAILABLE'].includes(row.reasonCode)
      && row.selectable === (row.reasonCode === 'NONE') && (!row.selectable || ['WAITING_START', 'IN_PROGRESS'].includes(row.caseState || ''))
      && Array.isArray(row.allowedIdentityFields) && row.allowedIdentityFields.every(field => ['displayName', 'studentCode'].includes(field))
      && (row.displayName === null || typeof row.displayName === 'string') && (row.studentCode === null || typeof row.studentCode === 'string'));
}

export function PlacementCandidateSelector({ assignment, cohort, changed, denied, lockChanged }: {
  assignment: WorkspaceAssignment; cohort: Cohort; changed: () => void; denied: () => void; lockChanged: (locked: boolean) => void;
}) {
  const [page, setPage] = useState(0), [reload, setReload] = useState(0), [query, setQuery] = useState('');
  const [data, setData] = useState<CandidatePage | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Record<string, Candidate>>({}), [review, setReview] = useState(false);
  const [result, setResult] = useState<BatchResult | null>(null);
  const command = useWorkflowCommand(assignment.id, denied), locked = command.busy || command.pending;
  const path = `/t3/cohorts/${encodeURIComponent(cohort.cohortId)}`;

  useEffect(() => { lockChanged(locked); return () => lockChanged(false); }, [locked, lockChanged]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setData(null);
    workflowRead<CandidatePage>(path + `/placement-candidates?page=${page}&size=25`, assignment.id, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        if (!valid(value, page)) throw new Error('Invalid candidate page');
        if (value.cohortVersion !== cohort.version) {
          setSelected({}); setReview(false); setError('Đợt thực tập đã thay đổi. Bấm tải lại đợt để dùng phiên bản mới.'); return;
        }
        setData(value);
        setSelected(previous => {
          const next = { ...previous };
          value.content.forEach(row => { if (next[row.placementId]) { if (row.selectable) next[row.placementId] = row; else delete next[row.placementId]; } });
          return next;
        });
      }).catch(failure => {
        if (controller.signal.aborted) return;
        setSelected({}); setReview(false); setError(workflowError(failure)); if (accessLost(failure)) denied();
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, assignment.id, cohort.version, page, reload]);

  const rows = data?.content.filter(row => {
    const q = query.trim().toLocaleLowerCase('vi');
    if (!q) return true;
    return identity(row).toLocaleLowerCase('vi').includes(q) || row.placementId.toLowerCase().includes(q);
  }) || [];
  const selections = Object.values(selected).sort((a, b) => a.placementId.localeCompare(b.placementId));

  function toggle(row: Candidate, checked: boolean) {
    if (locked || !row.selectable) return;
    setSelected(previous => {
      const next = { ...previous };
      if (checked && Object.keys(next).length < 1000) next[row.placementId] = row;
      else if (!checked) delete next[row.placementId];
      return next;
    });
    setReview(false); setResult(null);
  }

  return <div className="placement-candidates pcs-shell" aria-label="Chọn sinh viên tiếp nhận">
    <div className="pcs-head">
      <div>
        <h4>Chọn sinh viên tiếp nhận</h4>
        <p>Hồ sơ đã được nhà trường phê duyệt trong đúng doanh nghiệp, trường và kỳ. Tên và MSSV hiển thị khi sinh viên đã cấp quyền chia sẻ.</p>
      </div>
      {data && (
        <div className="pcs-stats">
          <span className="pcs-stat-pill">{data.totalElements} hồ sơ</span>
          <span className="pcs-stat-pill" data-active={selections.length > 0 ? 'true' : 'false'}>Đã chọn {selections.length}/1000</span>
        </div>
      )}
    </div>

    {loading && <Loading label="Đang tải danh sách sinh viên…" />}
    {error && <Notice tone="danger">{error}</Notice>}

    {data && !review && <>
      <div className="pcs-toolbar">
        <input
          type="search"
          className="pcs-search"
          aria-label="Tìm theo tên hoặc MSSV"
          value={query}
          disabled={locked}
          placeholder="Tìm theo tên hoặc MSSV được chia sẻ…"
          onChange={e => setQuery(e.target.value)}
        />
        <div className="pcs-toolbar-actions">
          <button
            type="button"
            className="secondary pcs-btn"
            disabled={locked || !rows.some(row => row.selectable)}
            onClick={() => {
              setSelected(previous => {
                const next = { ...previous };
                rows.filter(row => row.selectable).forEach(row => { if (Object.keys(next).length < 1000) next[row.placementId] = row; });
                return next;
              });
            }}
          >
            Chọn hợp lệ
          </button>
          <button type="button" className="secondary pcs-btn" disabled={locked || !selections.length} onClick={() => setSelected({})}>
            Bỏ chọn
          </button>
          <button type="button" className="secondary pcs-btn" disabled={loading || locked} onClick={() => { setReview(false); setReload(n => n + 1); }}>
            Tải lại
          </button>
          <button type="button" className="secondary pcs-btn" disabled={locked} onClick={changed}>
            Tải lại đợt
          </button>
        </div>
      </div>

      <div className="t3-table-scroll pcs-table-wrap">
        <table className="pcs-table">
          <thead>
            <tr>
              <th className="pcs-col-check">Chọn</th>
              <th>Sinh viên</th>
              <th>Mã tiếp nhận</th>
              <th className="pcs-col-status">Điều kiện</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const hasName = row.allowedIdentityFields.includes('displayName') && !!row.displayName;
              const hasCode = row.allowedIdentityFields.includes('studentCode') && !!row.studentCode;
              return (
                <tr key={row.placementId} className={selected[row.placementId] ? 'is-selected' : undefined}>
                  <td className="pcs-col-check">
                    <input
                      type="checkbox"
                      aria-label={'Chọn ' + identity(row) + ' · ' + row.placementId.slice(-8)}
                      checked={!!selected[row.placementId]}
                      disabled={locked || !row.selectable || (selections.length >= 1000 && !selected[row.placementId])}
                      onChange={e => toggle(row, e.target.checked)}
                    />
                  </td>
                  <td className="pcs-student-cell">
                    {hasName || hasCode ? (
                      <div className="pcs-student-info">
                        {hasName && <strong>{row.displayName}</strong>}
                        {hasCode && <span className="pcs-mssv">MSSV: {row.studentCode}</span>}
                      </div>
                    ) : (
                      <span className="pcs-masked">Sinh viên chưa cấp quyền hiển thị tên</span>
                    )}
                  </td>
                  <td>
                    <span className="pcs-code-pill" title={row.placementId}>#{row.placementId.slice(-8).toUpperCase()}</span>
                  </td>
                  <td className="pcs-col-status">
                    <Badge tone={row.selectable ? 'success' : row.reasonCode === 'WAITING_HANDOFF' ? 'warning' : 'neutral'}>
                      {reason(row.reasonCode)}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!rows.length && <Empty title="Không có sinh viên phù hợp trong trang này.">Thử đổi từ khóa tìm kiếm hoặc chuyển sang trang khác.</Empty>}

      <div className="placement-candidate-pagination pcs-footer">
        <Pagination
          page={{ content: [], number: data.page, totalElements: data.totalElements, totalPages: Math.max(1, data.totalPages) }}
          change={next => { setQuery(''); setPage(next); }}
          busy={locked}
        />
        <button type="button" className="pcs-submit-btn" disabled={locked || !selections.length} onClick={() => setReview(true)}>
          Tiếp nhận {selections.length} sinh viên đã chọn
        </button>
      </div>
    </>}

    {review && (
      <section className="stack placement-candidate-review pcs-review" aria-label="Xác nhận danh sách sinh viên">
        <h4>Xác nhận tiếp nhận vào {cohort.name} ({selections.length} sinh viên)</h4>
        <ul>
          {selections.map(row => (
            <li key={row.placementId}>
              <strong>{identity(row)}</strong> <span className="pcs-code-pill">#{row.placementId.slice(-8).toUpperCase()}</span>
            </li>
          ))}
        </ul>
        <p className="pcs-review-note">Hệ thống sẽ kiểm tra lại trạng thái và phạm vi khi xác nhận. Những hồ sơ không còn hợp lệ sẽ không được thêm vào đợt.</p>
        <div className="pcs-review-actions">
          <button type="button" className="secondary pcs-btn" disabled={locked} onClick={() => setReview(false)}>Quay lại chọn</button>
          <button
            type="button"
            className="pcs-submit-btn"
            disabled={locked || !selections.length}
            onClick={() => command.run<BatchResult>(path + '/members:batch', {
              expectedVersion: cohort.version, placementIds: selections.map(row => row.placementId), previewId: null, fileHash: null,
            }, value => { setResult(value); setSelected({}); setReview(false); setData(null); })}
          >
            Xác nhận tiếp nhận {selections.length} sinh viên
          </button>
        </div>
      </section>
    )}

    <CommandFeedback command={command} />

    {result && (
      <div className="placement-candidate-result" role="status">
        <h4>Đã xử lý danh sách tiếp nhận ({result.items.length} hồ sơ)</h4>
        <ul>
          {result.items.map(item => (
            <li key={item.placementId}>
              Hồ sơ #{item.placementId.slice(-8).toUpperCase()}: {item.outcome === 'ADDED' ? 'Đã nhận vào đợt' : item.outcome === 'ALREADY_PRESENT' ? 'Đã có trong đợt' : 'Không được thêm — cần kiểm tra lại điều kiện'}
            </li>
          ))}
        </ul>
        <button type="button" className="pcs-submit-btn" onClick={changed}>Tải phiên bản đợt mới</button>
      </div>
    )}
  </div>;
}
