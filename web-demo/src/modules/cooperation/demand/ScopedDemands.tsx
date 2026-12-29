import { useEffect, useId, useRef, useState } from 'react';
import { EmptyState, Icon, LoadingState, Notice } from '../../../components';
import { PagerNav } from '../../../ui/PagerNav';
import { askConfirm } from '../../../confirm';
import { formatDateDMY } from '../../../ui/dateFormat';
import { listDemands } from '../api';
import type { Demand, DemandPage } from '../types';
import { canLeaveDemand } from '../navigation';
import { DemandEditor } from './DemandEditor';
import { failureMessage } from './errors';
import { DemandSummary } from './DemandSummary';
import { WorkflowDetailDialog } from '../ui/WorkflowDetailDialog';
import { recordRow } from '../ui/recordRow';
import { DemandSkillSummary } from './DemandSkillSummary';
import { useSchoolNames } from '../portal/useSchoolNames';
import { api } from '../../../api';
import { newIdempotencyKey } from '../../student/api';
import { DemandStatus, demandStatus, demandStatusLabels } from './DemandStatus';
import type { Resource } from '../portal/data';
import type { CooperationRecord } from '../workflow/types';
import { demandInScope } from '../portal/scope';
import './demands.css';
import {CooperationNextSteps} from '../CooperationNextSteps';

const demandStatusCards = [
  { key: 'DRAFT', label: 'Bản nháp', tone: 'kpi-draft' },
  { key: 'SENT', label: 'Đã gửi', tone: 'kpi-pending' },
  { key: 'NEEDS_CHANGES', label: 'Cần bổ sung', tone: 'kpi-warning' },
  { key: 'APPROVED', label: 'Đã duyệt', tone: 'kpi-approved' },
  { key: 'REJECTED', label: 'Từ chối', tone: 'kpi-rejected' },
] as const;

export function ScopedDemands({ organizationId, cooperations, onLoaded, schoolOrgId = '', termId = '', initialStatus = '' }: {
  organizationId: string; cooperations: Resource<CooperationRecord>; onLoaded?: (items: Demand[]) => void; schoolOrgId?: string; termId?: string;
  initialStatus?: '' | 'DRAFT';
}) {
  const [pageIndex, setPageIndex] = useState(0), [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState<DemandPage | null>(null), [loading, setLoading] = useState(true);
  const [listError, setListError] = useState(''), [success, setSuccess] = useState('');
  const [editor, setEditor] = useState<{ record: Demand | null; key: number } | null>(null);
  const [saving, setSaving] = useState(false), [unconfirmed, setUnconfirmed] = useState(false);
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [deletedTotal, setDeletedTotal] = useState<{ scope: string; count: number } | null>(null);
  const scopeKey = `${organizationId}:${schoolOrgId}:${termId}`;
  const deletedCount = deletedTotal?.scope === scopeKey ? deletedTotal.count : 0;
  const [search, setSearch] = useState(''), [status, setStatus] = useState<string>(initialStatus), [previewId, setPreviewId] = useState('');
  const prefix = useId();
  const nextEditor = useRef(0);
  const editorOpener = useRef<HTMLElement | null>(null);
  const previewOpener = useRef<HTMLElement | null>(null);
  const restoreEditorFocus = useRef(false);
  const loadedRef = useRef(onLoaded);
  loadedRef.current = onLoaded;
  const submitKeys = useRef(new Map<string, string>());
  const cooperationFor = (record: Demand) => cooperations.items.find(item => item.cooperationId === record.cooperationId
      && item.demandId === record.demandId && item.termId === record.data.termId
      && (!item.enterpriseOrgId || item.enterpriseOrgId === organizationId)
      && (!item.schoolOrgId || item.schoolOrgId === record.data.schoolOrgId));
  const cooperationState = (record: Demand) => cooperationFor(record)?.state;
  const permits = (record: Demand, allowedStates: string[]) => {
    if (!record.cooperationId) return true;
    if (cooperations.loading || cooperations.error) return false;
    return allowedStates.includes(cooperationState(record) || '');
  };
  const lifecycleConfig = {
    reopen: {
      confirm: 'Mở lại nhu cầu để chỉnh sửa? Khi gửi hợp tác phải xác nhận phiên bản mới.',
      reasonCode: 'ENTERPRISE_REOPENED',
      success: 'Đã mở lại bản nháp.',
    },
    'soft-delete': {
      confirm: 'Nhu cầu này sẽ rời danh sách chính. Bạn có thể bật “Chỉ xem nhu cầu đã xóa” để khôi phục.',
      reasonCode: 'ENTERPRISE_DELETED',
      success: 'Đã xóa nhu cầu.',
    },
    restore: {
      confirm: 'Khôi phục nhu cầu này về bản nháp?',
      reasonCode: 'ENTERPRISE_RESTORED',
      success: 'Đã khôi phục nhu cầu.',
    },
  } as const;
  const lifecycleAllowed = (record: Demand) => permits(record, ['DRAFT', 'REJECTED']);
  const lifecycle = async (record: Demand, operation: keyof typeof lifecycleConfig) => {
    if (saving || unconfirmed || !lifecycleAllowed(record)) return;
    const config = lifecycleConfig[operation];
    if (!canLeaveDemand() || !await askConfirm({
      title: operation === 'restore' ? 'Khôi phục nhu cầu?' : operation === 'soft-delete' ? 'Xóa nhu cầu?' : 'Mở lại nhu cầu?',
      message: config.confirm,
      confirmLabel: operation === 'restore' ? 'Khôi phục nhu cầu' : operation === 'soft-delete' ? 'Xóa nhu cầu' : 'Mở lại để chỉnh sửa',
      tone: operation === 'soft-delete' ? 'danger' : 'primary',
    })) return;
    const ref = operation + ':' + record.demandId + ':' + record.version;
    if (!submitKeys.current.has(ref)) submitKeys.current.set(ref, newIdempotencyKey());
    setSaving(true); setListError(''); setSuccess('');
    try {
      await api('/enterprise/demands/' + record.demandId + '/' + operation, { method: 'PATCH',
        headers: { 'X-Organization-Id': organizationId, 'Idempotency-Key': submitKeys.current.get(ref)! },
        body: JSON.stringify({ expectedVersion: record.version, reasonCode: config.reasonCode }) });
      submitKeys.current.delete(ref); setEditor(null);
      if (operation === 'soft-delete' && !includeDeleted && page && page.content.length === 1 && pageIndex > 0) setPageIndex(pageIndex - 1);
      else setRefresh(n => n + 1);
      setSuccess(config.success);
      window.dispatchEvent(new Event('cooperation-data-updated'));
    } catch (error) { setListError(failureMessage(error)); } finally { setSaving(false); }
  };
  const canSubmitCooperation = (record: Demand) => record.state === 'DRAFT' && !record.softDeletedAt
    && permits(record, ['DRAFT', 'NEEDS_CHANGES'])
    && (!record.cooperationId || Number.isSafeInteger(cooperationFor(record)?.version));
  const submitCooperation = async (record: Demand) => {
    if (saving || unconfirmed || !canSubmitCooperation(record)) return;
    const cooperation = record.cooperationId ? cooperationFor(record) : undefined;
    const ref = `${record.demandId}:${record.version}:${cooperation?.version ?? 'new'}`;
    if (!submitKeys.current.has(ref)) submitKeys.current.set(ref, newIdempotencyKey());
    setSaving(true); setListError(''); setSuccess('');
    try {
      await api(cooperation ? '/enterprise/cooperations/' + cooperation.cooperationId + '/submit' : '/enterprise/demands/submit-with-cooperation', {
        method: cooperation ? 'PATCH' : 'POST',
        headers: { 'X-Organization-Id': organizationId, 'Idempotency-Key': submitKeys.current.get(ref)! },
        body: JSON.stringify(cooperation
          ? { expectedVersion: cooperation.version, expectedDemandVersion: record.version }
          : { demandId: record.demandId, expectedDemandVersion: record.version }),
      });
      submitKeys.current.delete(ref);
      setSuccess(cooperation?.state === 'NEEDS_CHANGES' ? 'Đã gửi lại đề nghị hợp tác để nhà trường xét duyệt.' : 'Đã gửi đề nghị hợp tác.');
      setRefresh(n => n + 1); window.dispatchEvent(new Event('cooperation-updated'));
    } catch (error) { setListError(failureMessage(error)); } finally { setSaving(false); }
  };
  useEffect(() => {
    if (editor || !restoreEditorFocus.current) return;
    restoreEditorFocus.current = false;
    const opener = editorOpener.current;
    (opener?.isConnected ? opener : document.getElementById(opener?.id || prefix + '-create'))?.focus();
  }, [editor, prefix]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true); setListError(''); setPage(null); setPreviewId('');
    const scope = { schoolOrgId, termId };
    const list = listDemands(organizationId, pageIndex, controller.signal, includeDeleted, scope).then(result => {
      if (active) {
        if (result.content.some(row => row.enterpriseOrgId !== organizationId || !demandInScope(row, { schoolOrgId, termId }))) throw new Error('Nhu cầu không thuộc phạm vi đang chọn.');
        setPage(result);
        loadedRef.current?.(result.content);
      }
      return result;
    });
    void list.catch(error => {
      if (active) setListError(failureMessage(error));
    }).finally(() => { if (active) setLoading(false); });
    void Promise.all([list, listDemands(organizationId, 0, controller.signal, !includeDeleted, scope, 1)]).then(([current, comparison]) => {
      if (!active) return;
      const count = Math.max(0, includeDeleted ? current.totalElements - comparison.totalElements : comparison.totalElements - current.totalElements);
      setDeletedTotal({ scope: scopeKey, count });
      if (includeDeleted && count === 0) { setIncludeDeleted(false); setPageIndex(0); }
    }).catch(() => {});
    return () => { active = false; controller.abort(); };
  }, [organizationId, schoolOrgId, termId, scopeKey, pageIndex, refresh, includeDeleted]);

  const open = (record: Demand | null) => {
    if (!canLeaveDemand()) return;
    editorOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSuccess(''); setUnconfirmed(false); setPreviewId('');
    setEditor({ record, key: ++nextEditor.current });
  };
  const blocked = saving || unconfirmed;
  const openPreview = (record: Demand, opener: HTMLElement, toggle = false) => {
    if (blocked || !canLeaveDemand()) return;
    previewOpener.current = opener;
    setEditor(null);
    setPreviewId(current => toggle && current === record.demandId ? '' : record.demandId);
  };
  const schools = useSchoolNames(organizationId, true);
  const query = search.trim().toLocaleLowerCase('vi');
  const rows = page?.content || [];
  const rowStatus = (record: Demand) => demandStatus(record, cooperationState(record));
  const counts = new Map<keyof typeof demandStatusLabels, number>();
  rows.forEach(record => {
    if (record.softDeletedAt) return;
    const key = rowStatus(record);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  const countsUnavailable = rows.some(record => !record.softDeletedAt && record.cooperationId)
    && (cooperations.loading || !!cooperations.error);
  const visible = rows.filter(record => (includeDeleted
    ? Boolean(record.softDeletedAt)
    : (!status || (!record.softDeletedAt && rowStatus(record) === status)))
    && (!query || [record.data.title, schools[record.data.schoolOrgId], record.data.location].filter(Boolean).join(' ').toLocaleLowerCase('vi').includes(query)));
  const preview = visible.find(record => record.demandId === previewId);
  return <>
    {editor ? <DemandEditor key={editor.key} organizationId={organizationId} existing={editor.record} schoolOrgId={schoolOrgId} termId={termId}
      onBusy={setSaving} onUnconfirmed={setUnconfirmed} onClose={() => { if (canLeaveDemand()) {restoreEditorFocus.current = true;setEditor(null);} }} onSaved={record => {
        setEditor(null); setUnconfirmed(false);
        setSuccess(`Đã lưu bản nháp “${record.data.title}”, phiên bản ${record.version}. Bước tiếp theo: kiểm tra lại nội dung rồi bấm «Gửi yêu cầu hợp tác» trên dòng nhu cầu để gửi sang nhà trường.`);
        setPageIndex(0); setRefresh(value => value + 1);
        window.dispatchEvent(new Event('cooperation-data-updated'));
      }} /> : <section className="panel demand-list-panel">
      <div className="section-heading cooperation-heading"><div>
        <div className="workflow-section-heading">
          <h3 className="workflow-subtoolbar-title">Danh sách nhu cầu</h3>
          {page && page.totalElements > 0 && <span className="workflow-count-pill">{page.totalElements} nhu cầu</span>}
        </div>
        <p className="demand-scope-note">
          <strong>{schoolOrgId ? schools[schoolOrgId] || 'Trường đang chọn' : 'Tất cả trường'}</strong>
          <span>Lưu bản nháp trước, sau đó gửi yêu cầu hợp tác sang nhà trường.</span>
        </p>
      </div>
        <div className="button-row demand-list-actions">
          <button className="secondary" disabled={loading || blocked} onClick={() => {
            setRefresh(value => value + 1); window.dispatchEvent(new Event('cooperation-data-updated'));
          }}><Icon name="refresh" size={16} />Tải lại</button>
          <button id={prefix + '-create'} className="t5-btn-teal" disabled={blocked} onClick={() => open(null)}><Icon name="plus" size={16} />Tạo nhu cầu</button>
        </div>
      </div>
      <Notice message={success} tone="success" />
      <Notice message={listError} tone="error" />
      {!loading && page && <div className="workflow-kpi-grid demand-status-cards" role="group" aria-label="Thống kê trạng thái nhu cầu">
        {demandStatusCards.map(item => <button key={item.key} type="button"
          className={`kpi-card ${item.tone}${status === item.key ? ' is-active' : ''}`}
          disabled={blocked || countsUnavailable} aria-pressed={status === item.key}
          onClick={() => { setIncludeDeleted(false); setStatus(current => current === item.key ? '' : item.key); setPreviewId(''); }}>
          <span className="kpi-card-label">{item.label}</span>
          <strong className="kpi-card-value">{countsUnavailable ? '—' : counts.get(item.key) || 0}</strong>
          <span className="kpi-card-hint">Trong trang hiện tại</span>
        </button>)}
      </div>}
      <div className="demand-filter-toolbar">
        {!loading && page && page.content.length > 0 && <div className="demand-list-filters">
          <div className="demand-search">
            <label className="cooperation-sr-only" htmlFor={prefix + '-search'}>Tìm trong trang</label>
            <span><Icon name="search" size={16} /><input id={prefix + '-search'} type="search" value={search}
              placeholder="Tìm tên nhu cầu, trường hoặc địa điểm…" onChange={event => {setSearch(event.target.value);setPreviewId('');}} /></span>
          </div>
          <div className="demand-filter-status">
            <label className="cooperation-sr-only" htmlFor={prefix + '-status'}>Trạng thái nhu cầu</label>
            <select id={prefix + '-status'} value={status} onChange={event => {setIncludeDeleted(false);setStatus(event.target.value);setPreviewId('');}}>
              <option value="">Tất cả trạng thái</option>{Object.entries(demandStatusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          {(search || status) && <button type="button" className="secondary" onClick={() => {setSearch('');setStatus('');setPreviewId('');}}>Xóa bộ lọc</button>}
        </div>}
        {(deletedCount > 0 || includeDeleted) && <label className="demand-deleted-filter" htmlFor={prefix + '-include-deleted'}>
          <input id={prefix + '-include-deleted'} type="checkbox" checked={includeDeleted} disabled={blocked}
            onChange={event => { if (canLeaveDemand()) {const checked = event.target.checked; setIncludeDeleted(checked); if (checked) setStatus(''); setPreviewId(''); setPageIndex(0);} }} />
          <span>Chỉ xem nhu cầu đã xóa</span>{deletedCount > 0 && <span className="demand-deleted-count" aria-hidden="true">{deletedCount}</span>}
        </label>}
      </div>
      {loading ? <LoadingState /> : page && page.content.length === 0 ? <EmptyState icon="briefcase" title="Chưa có nhu cầu"
        description="Tạo bản nháp đầu tiên cho doanh nghiệp này." /> : page && <>
        {(search || status) && <p className="demand-filter-result" role="status">{visible.length}/{page.content.length} nhu cầu trong trang hiện tại</p>}
        {!visible.length ? <EmptyState icon="search" title="Không tìm thấy nhu cầu phù hợp" description="Thử tên khác hoặc xóa bộ lọc để xem lại danh sách." /> :
        <div className="proposal-table portal-demands-table enterprise-mobile-list">
          <table>
            <colgroup><col className="demand-col-identity" /><col className="demand-col-status" />
              <col className="demand-col-period" /><col className="demand-col-quantity" /><col className="demand-col-actions" /></colgroup>
            <thead><tr><th>Vị trí / nhu cầu</th><th>Trạng thái</th><th>Thời gian thực tập</th><th>Chỉ tiêu</th><th>Thao tác</th></tr></thead>
            <tbody>{visible.map(record => <tr key={record.demandId}
              className={'demand-clickable-row' + (previewId === record.demandId ? ' table-row-selected' : '')}
              {...recordRow(row => openPreview(record, row), blocked)} aria-expanded={previewId === record.demandId}
              aria-controls={previewId === record.demandId ? prefix + '-preview' : undefined}
              >
              <th scope="row" data-label="Vị trí / nhu cầu"><div className="demand-list-identity"><span className="demand-position-icon"><Icon name="briefcase" size={19} /></span><div>
                <h3>{record.data.title}</h3><p className="demand-school-name">{schools[record.data.schoolOrgId] || 'Trường đối tác'}</p>
                <DemandSkillSummary required={record.data.required.skills.length} preferred={record.data.preferred.length} />
              </div></div></th>
              <td data-label="Trạng thái"><DemandStatus demand={record} cooperationState={cooperationState(record)} />
                {record.validationState !== 'VALID' && <p className="field-hint">Tiêu chí cần kiểm tra</p>}</td>
              <td data-label="Thời gian thực tập"><div className="demand-period"><span><Icon name="calendar" size={15} />{formatDateDMY(record.data.required.dateRange.startDate)}</span><span>đến {formatDateDMY(record.data.required.dateRange.endDate)}</span></div></td>
              <td data-label="Chỉ tiêu"><span className="demand-quantity"><b>{record.data.quantity}</b> vị trí</span></td>
              <td data-label="Thao tác" className="demand-actions-cell"><div className="demand-row-actions-stack">
                <div className="button-row demand-row-actions">
                  <button className="secondary demand-icon-btn" id={prefix + '-view-' + record.demandId} aria-expanded={previewId === record.demandId}
                    aria-controls={prefix + '-preview'} aria-label={'Xem chi tiết ' + record.data.title} title="Xem chi tiết"
                    disabled={blocked} onClick={event => openPreview(record, event.currentTarget, true)}><Icon name="eye" size={15} /></button>
                  {record.softDeletedAt ? lifecycleAllowed(record) && <button className="secondary demand-icon-btn" aria-label={'Khôi phục nhu cầu ' + record.data.title} title="Khôi phục nhu cầu" disabled={blocked} onClick={() => void lifecycle(record, 'restore')}><Icon name="refresh" size={15} /></button>
                    : record.state === 'READY' && lifecycleAllowed(record) && <button className="secondary demand-icon-btn" aria-label={'Mở lại bản nháp ' + record.data.title} title="Mở lại bản nháp" disabled={blocked} onClick={() => void lifecycle(record, 'reopen')}><Icon name="refresh" size={15} /></button>}
                  {record.state === 'DRAFT' && !record.softDeletedAt && permits(record, ['DRAFT', 'REJECTED', 'NEEDS_CHANGES']) && <button id={prefix + '-edit-' + record.demandId} className="secondary demand-icon-btn" aria-label={'Sửa bản nháp ' + record.data.title} title="Sửa bản nháp" disabled={blocked}
                    onClick={() => open(record)}><Icon name="edit" size={15} /></button>}
                  {!record.softDeletedAt && lifecycleAllowed(record) && <button className="danger demand-icon-btn" aria-label={'Xóa nhu cầu ' + record.data.title} title="Xóa nhu cầu" disabled={blocked}
                    onClick={() => void lifecycle(record, 'soft-delete')}><Icon name="trash" size={15} /></button>}
                </div>
                {canSubmitCooperation(record) && <button className="t5-btn-teal demand-action-send" disabled={blocked}
                  aria-label={(cooperationState(record) === 'NEEDS_CHANGES' ? 'Gửi lại hợp tác ' : 'Gửi yêu cầu hợp tác ') + record.data.title}
                  onClick={() => void submitCooperation(record)}>{cooperationState(record) === 'NEEDS_CHANGES' ? 'Gửi lại hợp tác' : 'Gửi hợp tác'}</button>}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {page.totalPages > 1 && <PagerNav page={page.page} totalPages={page.totalPages} totalElements={page.totalElements} busy={blocked} onChange={setPageIndex} ariaLabel="Phân trang nhu cầu" />}
      </>}
    </section>}
    {preview && <WorkflowDetailDialog key={preview.demandId} className="demand-view-dialog" label="Chi tiết nhu cầu thực tập" onClose={() => setPreviewId('')}>
      <CooperationNextSteps organizationId={organizationId} id={preview.demandId} version={preview.version} kind="demands" onEdit={()=>open(preview)}/>
      <DemandSummary key={preview.demandId + ':' + preview.version} id={prefix + '-preview'} demand={preview} cooperationState={cooperationState(preview)} schoolName={schools[preview.data.schoolOrgId]}
      onClose={() => {
        setPreviewId('');
        if (previewOpener.current?.isConnected) previewOpener.current.focus();
        else document.getElementById(prefix + '-view-' + preview.demandId)?.focus();
      }} /></WorkflowDetailDialog>}
  </>;
}
