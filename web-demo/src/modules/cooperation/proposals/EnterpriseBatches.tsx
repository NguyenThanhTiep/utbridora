import { useEffect, useState } from 'react';
import { EmptyState, Icon, Notice } from '../../../components';
import { PagerNav } from '../../../ui/PagerNav';
import type { ContractPage } from '../../student/types';
import { canLeaveDemand } from '../navigation';
import { scopedRead, workflowError } from './api';
import type { EnterpriseProposalBatch } from './types';
import './styles.css';
import { recordRow } from '../ui/recordRow';

function validPage(value: ContractPage<EnterpriseProposalBatch>, cooperationId: string) {
  return !!value && Array.isArray(value.content)
    && [value.page, value.totalElements, value.totalPages].every(number => Number.isSafeInteger(number) && number >= 0)
    && Number.isSafeInteger(value.size) && value.size > 0 && value.size <= 100
    && value.content.length <= value.size && value.content.length <= value.totalElements
    && value.content.every(row => row && typeof row.batchId === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(row.batchId)
      && row.cooperationId === cooperationId && Number.isSafeInteger(row.visibleProposalCount) && row.visibleProposalCount > 0
      && Object.keys(row).every(key => ['batchId', 'cooperationId', 'visibleProposalCount'].includes(key)));
}

export function EnterpriseBatches({ org, cooperationId, openCandidates }: { org: string; cooperationId: string; openCandidates: () => void }) {
  const [response, setResponse] = useState<{ org: string; cooperationId: string; data: ContractPage<EnterpriseProposalBatch> } | null>(null);
  const [page, setPage] = useState(0), [revision, setRevision] = useState(0), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const result = response?.org === org && response.cooperationId === cooperationId ? response.data : null;
  useEffect(() => {
    const refresh = () => {if (!document.hidden && canLeaveDemand()) setRevision(value => value + 1);};
    window.addEventListener('focus', refresh);document.addEventListener('visibilitychange', refresh);
    return () => {window.removeEventListener('focus', refresh);document.removeEventListener('visibilitychange', refresh);};
  }, []);
  useEffect(() => {
    const controller = new AbortController();setLoading(true);setError('');setResponse(null);
    const query = new URLSearchParams({ page: String(page), size: '10' });
    void scopedRead<ContractPage<EnterpriseProposalBatch>>(org, `/enterprise/cooperations/${cooperationId}/proposal-batches?${query}`, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        if (!validPage(value, cooperationId)) {setError('Chưa nhận được danh sách lô hợp lệ trong phạm vi hợp tác đang xem. Hãy tải lại.');return;}
        if (page > 0 && page >= value.totalPages) {setPage(Math.max(0, value.totalPages - 1));return;}
        setResponse({ org, cooperationId, data: value });
      }).catch(reason => {if (!controller.signal.aborted) setError(workflowError(reason));})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [org, cooperationId, page, revision]);
  return <section className="portal-batches" aria-label="Lô đề xuất được chia sẻ">
    <div className="placement-header-bar candidate-batches-toolbar"><div className="workflow-section-heading"><h3>Lô đề xuất</h3>
      {result && result.totalElements > 0 && <span className="workflow-count-pill">{result.totalElements} lô</span>}</div><button type="button" className="secondary" disabled={loading}
      onClick={() => {if (canLeaveDemand()) setRevision(value => value + 1);}}><Icon name="refresh" size={15} />Tải lại lô đề xuất</button></div>
    <p className="candidate-batches-hint">Mỗi lô tương ứng một đợt nhà trường gửi danh sách sinh viên cho hợp tác này.</p>
    <Notice tone="error" message={error} />{loading && <p className="rc-loading-state" role="status">Đang tải lô đề xuất…</p>}
    {result && (result.totalElements === 0 ? <div className="candidate-batches-empty-wrap"><EmptyState icon="users" title="Chưa có dữ liệu lô đề xuất"
      description="Lô sẽ xuất hiện khi nhà trường chia sẻ ít nhất một hồ sơ hợp lệ cho hợp tác này." /><button type="button" className="secondary" onClick={() => {if (canLeaveDemand()) openCandidates();}}>Xem ứng viên được chia sẻ</button></div>
      : <div className="proposal-table candidate-batches-table"><table><caption>Lô đề xuất của hợp tác đang xem</caption>
        <thead><tr><th>Đợt đề xuất</th><th>Ứng viên trong đợt</th><th>Thao tác</th></tr></thead>
        <tbody>{result.content.map((batch, index) => <tr key={batch.batchId} {...recordRow(() => { if (canLeaveDemand()) openCandidates(); }, loading)}><th scope="row" data-label="Đợt đề xuất"><div className="candidate-batch-name"><span className="candidate-batch-icon" aria-hidden="true"><Icon name="users" size={18} /></span><div><strong>Đợt đề xuất số {page * 10 + index + 1}</strong>
          <small className="proposal-batch-reference" title="Mã đối chiếu đợt đề xuất với nhà trường"><span>Mã tra cứu:</span><code>{batch.batchId}</code></small></div></div></th><td data-label="Ứng viên trong đợt"><span className="candidate-batch-pill"><strong className="candidate-batch-count">{batch.visibleProposalCount}</strong>{' '}<span>ứng viên sẵn sàng xem hồ sơ</span></span></td>
          <td data-label="Thao tác"><button type="button" className="secondary" disabled={loading} onClick={() => {if (canLeaveDemand()) openCandidates();}}>Xem ứng viên trong lô<Icon name="arrow-right" size={15} /></button></td></tr>)}</tbody>
      </table></div>)}
    {result && result.totalPages > 1 && <PagerNav page={page} totalPages={result.totalPages} busy={loading} prevLabel="Trang lô trước" nextLabel="Trang lô sau" ariaLabel="Phân trang lô ứng viên" onChange={next => { if (canLeaveDemand()) setPage(next); }} />}
  </section>;
}
