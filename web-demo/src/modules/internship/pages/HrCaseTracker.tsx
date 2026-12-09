import '../../workspace-ui/enterprise-workspace.css';
import { useEffect, useState } from 'react';
import { ApiError } from '../../../api';
import { Icon, Notice } from '../../../components';
import type { CaseRef } from '../cases';
import type { InternshipGroup, WorkspaceAssignment } from '../types';
import { caseStateLabel, formatEntityShort, formatGroupCode } from '../displayLabels';
import { uuidPattern, validVersion } from '../workflow';
import { workflowRead } from '../workflow-api';

export function HrCaseTracker({ assignment, groups }: { assignment: WorkspaceAssignment; groups: InternshipGroup[] }) {
  const [caseId, setCaseId] = useState('');
  const [groupId, setGroupId] = useState('');
  const choices = groups.map(group => ({ ...group, caseIds: group.caseIds.filter(id => uuidPattern.test(id)) }))
    .filter(group => group.caseIds.length > 0 && (!groupId || group.groupId === groupId));
  const flatItems = choices.flatMap(group => group.caseIds.map(id => ({ id, group })));
  const activeItem = flatItems.find(item => item.id === caseId);
  const selected = activeItem ? activeItem.id : '';

  return <section className="panel stack t3-case-tracker enterprise-workspace" aria-label="Theo dõi Case cho HR">
    <div className="t3-card-heading">
      <div><h3>Trạng thái hồ sơ thực tập</h3><p className="muted">Theo dõi trực tiếp trạng thái các hồ sơ đã được xếp nhóm trong đợt thực tập đang chọn.</p></div>
      <span className="t3-case-total-pill">{flatItems.length} hồ sơ</span>
    </div>
    <div className="t3-filter-pair">{groups.length > 1 && <label>Nhóm thực tập<select value={groupId} onChange={event => {
      setGroupId(event.target.value); setCaseId('');
    }}><option value="">Tất cả nhóm</option>{groups.map(group =>
      <option key={group.groupId} value={group.groupId}>{formatGroupCode(group.code)}</option>)}</select></label>}
    {choices.length === 0 ? <p className="muted">{groupId ? 'Nhóm đang chọn chưa có hồ sơ.' : 'Chưa có hồ sơ đã xếp nhóm trong đợt này.'}</p> : <label>Hồ sơ theo dõi<select
      value={selected} onChange={event => setCaseId(event.target.value)}>
      <option value="">Chọn hồ sơ…</option>
      {choices.map(group => <optgroup key={group.groupId} label={'Nhóm ' + formatGroupCode(group.code)}>
        {group.caseIds.map((id, idx) => <option key={id} value={id}>Hồ sơ {idx + 1} · {formatEntityShort(id)}</option>)}
      </optgroup>)}
    </select></label>}</div>
    {flatItems.length > 0 && <div className="t3-table-scroll"><table><thead><tr><th>Hồ sơ thực tập</th><th>Nhóm phụ trách</th><th className="t3-case-col-action">Thao tác</th></tr></thead>
      <tbody>{flatItems.map((item, idx) => <tr key={item.group.groupId + item.id} className={selected === item.id ? 'is-active-row' : undefined}>
        <th scope="row"><div className="t3-case-row-name"><strong>Hồ sơ thực tập {idx + 1}</strong><span className="t3-code-pill">{formatEntityShort(item.id)}</span></div></th>
        <td title={item.group.code}><span className="t3-group-tag">{formatGroupCode(item.group.code)}</span></td>
        <td className="t3-case-col-action"><button type="button" className={selected === item.id ? 't3-case-view-btn is-active' : 'secondary t3-case-view-btn'} aria-pressed={selected === item.id} onClick={() => { setCaseId(item.id); window.requestAnimationFrame(() => document.getElementById('hr-case-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); }}>{selected === item.id ? 'Đang xem' : 'Xem hồ sơ'}</button></td>
      </tr>)}</tbody></table></div>}
    {activeItem && <div id="hr-case-detail"><CaseRead key={activeItem.id} caseId={activeItem.id} index={flatItems.indexOf(activeItem) + 1} groupCode={formatGroupCode(activeItem.group.code)} assignment={assignment} onClose={() => setCaseId('')} /></div>}
  </section>;
}

function CaseRead({ caseId, index, groupCode, assignment, onClose }: {
  caseId: string; index: number; groupCode: string; assignment: WorkspaceAssignment; onClose: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const [value, setValue] = useState<CaseRef | null>(null);
  const [error, setError] = useState('');
  const { schoolOrgId, termId, enterpriseOrgId } = assignment.scope;
  useEffect(() => {
    const controller = new AbortController();
    void workflowRead<CaseRef>('/t3/cases/' + caseId, assignment.id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result?.caseId !== caseId || result.schoolOrgId !== schoolOrgId || result.termId !== termId
        || result.enterpriseOrgId !== enterpriseOrgId || !validVersion(result.version)) {
        setError('Không thể xác nhận hồ sơ thuộc phạm vi phân công HR.');
        return;
      }
      setValue(result);
    }).catch(error => {
      if (controller.signal.aborted) return;
      const denied = error instanceof ApiError && [401, 403, 404].includes(error.status);
      setError(denied ? 'Bạn không còn quyền xem hồ sơ này. Hãy kiểm tra lại phân công.'
        : 'Không tải được hồ sơ thực tập. Vui lòng thử lại.');
    });
    return () => controller.abort();
  }, [caseId, assignment.id, schoolOrgId, termId, enterpriseOrgId, revision]);

  const loading = !value && !error;
  const reloadBtn = <button type="button" className="secondary t3-case-reload-btn" disabled={loading} onClick={() => {
    setValue(null); setError(''); setRevision(n => n + 1);
  }}><Icon name="refresh" size={14} />Tải lại trạng thái</button>;
  return <div className="stack">
    {loading && <div className="t3-case-loading-row"><p role="status">Đang tải trạng thái hồ sơ…</p>{reloadBtn}</div>}
    {error && <div className="stack"><Notice message={error} tone="error" /><div>{reloadBtn}</div></div>}
    {value && <section className="t3-case-detail-card stack" aria-label="Chi tiết Case">
      <div className="t3-case-detail-head">
        <div>
          <span className="t3-case-detail-eyebrow">Chi tiết hồ sơ</span>
          <h4>Hồ sơ thực tập {index} <span className="t3-code-pill">{formatEntityShort(value.caseId)}</span></h4>
        </div>
        <div className="t3-case-detail-actions">
          {reloadBtn}
          <button type="button" className="secondary t3-case-close-btn" onClick={onClose}>Đóng</button>
        </div>
      </div>
      <dl className="t3-case-detail-grid">
        <div>
          <dt>Trạng thái thực tập</dt>
          <dd><span className="t3-case-state" data-state={value.state}>Trạng thái: {caseStateLabel(value.state)}</span></dd>
        </div>
        <div>
          <dt>Nhóm phụ trách</dt>
          <dd>{groupCode}</dd>
        </div>
        <div>
          <dt>Tình trạng tiếp nhận</dt>
          <dd>{value.state === 'WAITING_START' ? 'Chờ kích hoạt thực tập' : value.state === 'IN_PROGRESS' ? 'Đã kích hoạt & đang theo dõi' : caseStateLabel(value.state)}</dd>
        </div>
      </dl>
      {value.state === 'WAITING_START' && <p className="t3-case-waiting-note">Chưa được giao hoặc nộp nhiệm vụ trước khi tiếp nhận thực tập được kích hoạt.</p>}
    </section>}
  </div>;
}
