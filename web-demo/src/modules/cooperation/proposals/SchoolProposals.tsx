import { useCallback, useEffect, useMemo, useState } from 'react';
import { Notice } from '../../../components';
import { PagerNav } from '../../../ui/PagerNav';
import type { ContractPage } from '../../student/types';
import { scopedRead, workflowError } from './api';
import { proposalStates, type SchoolProposal, type Capacity } from './types';
import { PublicationEditor } from './PublicationEditor';
import { ShareEditor } from './ShareEditor';
import { SchoolSharingPolicyPanel } from './SchoolSharingPolicyPanel';
import { InvitationAction } from './InvitationAction';
import type { Demand } from '../types';
import { PlacementWorkspace } from './PlacementWorkspace';
import { ConsentStatus } from './ConsentStatus';
import { ProposalStateFilter } from './ProposalStateFilter';
import { useStudentIdentities } from './useStudentIdentities';
import { resolveMajorLabel, useMajorNames } from '../referenceNames';
import { canLeaveDemand } from '../navigation';
import './styles.css';

function invitationLabel(item: SchoolProposal) {
  if (!item.invitationId) return 'Chưa gửi';
  if (item.state === 'INVITED') return 'Đang chờ sinh viên';
  if (item.state === 'DECLINED' && !item.shareId) return 'Sinh viên đã từ chối';
  if (item.state === 'REVOKED') return 'Đã rút lời đồng ý';
  if (item.state === 'EXPIRED') return 'Hết hạn';
  return 'Sinh viên đã đồng ý';
}
export function SchoolProposals({ org, cooperationId, demand, includePlacement = true }: { org: string; cooperationId: string; demand?: Demand; includePlacement?: boolean }) {
  const [page, setPage] = useState(0), [revision, setRevision] = useState(0), [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const [result, setResult] = useState<ContractPage<SchoolProposal> | null>(null), [capacity, setCapacity] = useState<Capacity | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set()), [notice, setNotice] = useState('');
  const [state, setState] = useState('');
  const studentIds = useMemo(() => result?.content.map(item => item.studentUserId) ?? [], [result]);
  const identities = useStudentIdentities(studentIds, demand?.data.termId);
  const { majorNames } = useMajorNames({ side: 'school', schoolOrgId: org, termId: demand?.data.termId });
  const markPending = useCallback((id: string, active: boolean) => setPending(old => {
    if (old.has(id) === active) return old;
    const next = new Set(old); if (active) next.add(id); else next.delete(id); return next;
  }), []);
  useEffect(() => {
    const revalidate = () => {if (!document.hidden && pending.size === 0) setRevision(n => n + 1);};
    window.addEventListener('focus', revalidate);document.addEventListener('visibilitychange', revalidate);
    return () => {window.removeEventListener('focus', revalidate);document.removeEventListener('visibilitychange', revalidate);};
  }, [pending]);
  useEffect(()=>{setResult(null);setCapacity(null);},[org,cooperationId,page,state]);
  useEffect(() => {
    const c = new AbortController(); setLoading(true); setError('');
    const query = new URLSearchParams({page: String(page), size: '25', ...(state ? {state} : {})});
    void Promise.all([
      scopedRead<ContractPage<SchoolProposal>>(org, `/school/cooperations/${cooperationId}/proposals?${query}`, c.signal),
      scopedRead<Capacity>(org, `/school/cooperations/${cooperationId}/capacity`, c.signal),
    ]).then(([list, summary]) => { if (!c.signal.aborted) {
      if (page > 0 && page >= list.totalPages) setPage(Math.max(0, list.totalPages - 1));
      else {setResult(list); setCapacity(summary);}
    } })
      .catch(reason => { if (!c.signal.aborted) {setResult(null);setCapacity(null);setError(workflowError(reason));} })
      .finally(() => { if (!c.signal.aborted) setLoading(false); });
    return () => c.abort();
  }, [org, cooperationId, page, revision, state]);
  return <section className="proposal-workspace school-proposal-workspace" aria-label="Tiến trình đề xuất">
    {demand?.data.termId && <SchoolSharingPolicyPanel key={org + ':' + demand.data.termId} org={org} termId={demand.data.termId} />}
    <PublicationEditor key={org + cooperationId} org={org} cooperationId={cooperationId} />
    <div className="placement-header-bar">
      <h3 aria-label="Tiến trình đề xuất và chỉ tiêu">Tiến trình đề xuất</h3>
      <button className="secondary" disabled={loading || pending.size > 0} onClick={() => setRevision(n => n + 1)}>Tải lại tiến trình</button>
    </div>
    <Notice message={error} tone="error" /><p className="school-proposal-notice" role="status">{notice}</p>
    {loading && <p className="rc-loading-state" role="status">Đang tải tiến trình…</p>}
    {capacity && <dl className="proposal-capacity"><div className="kpi-pending"><dt>Chỉ tiêu tuyển</dt><dd>{capacity.quantity}</dd></div>
      <div className="kpi-warning"><dt>Đang giữ chỗ</dt><dd>{capacity.activeReservations}</dd></div><div className="kpi-approved"><dt>Đã chốt thực tập</dt><dd>{capacity.placedCount}</dd></div>
      <div className="kpi-open"><dt>Còn lại</dt><dd>{capacity.openForNomination}</dd></div></dl>}
    <div className="school-proposal-progress"><div className="proposal-filter-toolbar">
      <ProposalStateFilter school value={state} disabled={loading || pending.size > 0} changed={value => {if(canLeaveDemand()){setState(value);setPage(0);}}} />
      {result && <span className="workflow-count-pill">{result.totalElements} ứng viên</span>}
    </div>
    {result && <div className="proposal-table" role="region" aria-label="Bảng tiến trình ứng viên" tabIndex={0}><table><caption>Tiến trình của từng ứng viên</caption>
      <thead><tr><th>Ứng viên</th><th>Lời mời</th><th>Sinh viên đồng ý chia sẻ</th><th>Chia sẻ hồ sơ</th><th>Doanh nghiệp phản hồi</th><th>Trạng thái</th></tr></thead>
      <tbody>{result.content.map((item, n) => {
        const identity = identities[item.studentUserId];
        return <tr key={item.proposalItemId}>
          <th scope="row">
            {identity?.displayName ? (
              <div className="proposal-student-ident">
                <strong>{identity.displayName}</strong>
                {identity.studentCode && <small>MSSV {identity.studentCode}</small>}
                {identity.majorCode && <small>Ngành {resolveMajorLabel(majorNames, identity.majorCode)}</small>}
              </div>
            ) : identity?.studentCode ? (
              <div className="proposal-student-ident">
                <strong>MSSV {identity.studentCode}</strong>
                {identity.majorCode && <small>Ngành {resolveMajorLabel(majorNames, identity.majorCode)}</small>}
              </div>
            ) : (
              <span>Ứng viên {page * 25 + n + 1}</span>
            )}
          </th>
          <td><span className="school-proposal-response">{invitationLabel(item)}</span><InvitationAction key={item.proposalItemId + ':invite:' + revision} org={org} item={item}
            locked={pending.size > 0 && !pending.has(item.proposalItemId)} pendingChanged={active => markPending(item.proposalItemId, active)}
            changed={message => { setNotice(message); setRevision(n => n + 1); }} /></td>
          <td><ConsentStatus item={item} /></td><td><ShareEditor key={org + ':' + item.proposalItemId} org={org} item={item}
            locked={pending.size > 0 && !pending.has(item.proposalItemId)}
            changed={message => { setNotice(message); setRevision(n => n + 1); }}
            pendingChanged={active => markPending(item.proposalItemId, active)} /></td>
          <td><span className="school-proposal-response">{['ENTERPRISE_ACCEPTED', 'PLACED'].includes(item.state) ? 'Đã đồng ý' : item.state === 'DECLINED' && item.shareId ? 'Đã từ chối' : 'Chưa phản hồi'}</span></td>
          <td><span className="school-proposal-state" data-state={item.state}>{proposalStates[item.state] || item.state}</span></td>
        </tr>;
      })}{!result.content.length && <tr><td colSpan={6}>{state ? 'Không có đề xuất trong trạng thái đã chọn.' : 'Chưa có ứng viên được đề xuất.'}</td></tr>}</tbody></table></div>}
    {result && result.totalPages > 1 && <PagerNav page={page} totalPages={result.totalPages} busy={loading || pending.size > 0} prevLabel="Trang tiến trình trước" nextLabel="Trang tiến trình sau" ariaLabel="Phân trang tiến trình" onChange={value=>{if(canLeaveDemand())setPage(value);}} />}
    </div>
    {demand && includePlacement && <PlacementWorkspace org={org} school cooperationId={cooperationId} demand={demand} candidates={result?.content || []}
      locked={pending.size > 0 && !pending.has('placement')} pendingChanged={active => markPending('placement', active)} changed={() => setRevision(n => n + 1)} />}
  </section>;
}
