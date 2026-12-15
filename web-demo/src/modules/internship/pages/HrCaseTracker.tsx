import '../../workspace-ui/enterprise-workspace.css';
import './task-workbench.css';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../api';
import { Icon, Notice } from '../../../components';
import type { CaseRef } from '../cases';
import type { InternshipGroup, WorkspaceAssignment } from '../types';
import { caseStateLabel, formatGroupTitle } from '../displayLabels';
import { uuidPattern, validVersion } from '../workflow';
import { workflowRead } from '../workflow-api';

type RosterMember = { caseId: string; studentName?: string | null; studentCode?: string | null; state?: string };
type RosterIdentity = { name: string; studentCode: string; state?: string };

export function HrCaseTracker({ assignment, groups }: { assignment: WorkspaceAssignment; groups: InternshipGroup[] }) {
  const [caseId, setCaseId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [query, setQuery] = useState('');
  const [rosterMap, setRosterMap] = useState<Record<string, RosterIdentity>>({});
  const [rosterFailed, setRosterFailed] = useState(false);

  const groupLabels = new Map(groups.map((g, idx) => [g.groupId, formatGroupTitle(g, idx + 1)]));
  const groupIdsKey = groups.map(g => g.groupId).join(',');

  useEffect(() => {
    setRosterMap({});
    setRosterFailed(false);
    if (!groups.length) return;
    const controller = new AbortController();
    void Promise.allSettled(
      groups.map(g =>
        workflowRead<{ members?: RosterMember[] }>('/t3/groups/' + encodeURIComponent(g.groupId) + '/members', assignment.id, controller.signal),
      ),
    ).then(results => {
      if (controller.signal.aborted) return;
      const next: Record<string, RosterIdentity> = {};
      for (const res of results) {
        if (res.status !== 'fulfilled') continue;
        for (const m of res.value.members || []) {
          if (m.caseId) next[m.caseId] = { name: m.studentName?.trim() || '', studentCode: m.studentCode?.trim() || '', state: m.state };
        }
      }
      setRosterMap(next);
      setRosterFailed(results.some(result => result.status === 'rejected'));
    });
    return () => controller.abort();
  }, [assignment.id, groupIdsKey]);

  const allItems = groups.flatMap((group, gIdx) =>
    group.caseIds
      .filter(id => uuidPattern.test(id))
      .map(id => ({
        id,
        group,
        groupLabel: groupLabels.get(group.groupId) || formatGroupTitle(group, gIdx + 1),
        studentName: rosterMap[id]?.name || rosterMap[id]?.studentCode || `Hồ sơ #${id.slice(-6).toUpperCase()}`,
        state: rosterMap[id]?.state || '',
      })),
  );

  const normalizedQuery = query.trim().toLocaleLowerCase('vi');
  const visibleItems = allItems.filter(item => {
    if (groupId && item.group.groupId !== groupId) return false;
    if (normalizedQuery) {
      return item.studentName.toLocaleLowerCase('vi').includes(normalizedQuery)
        || rosterMap[item.id]?.studentCode.toLocaleLowerCase('vi').includes(normalizedQuery)
        || item.groupLabel.toLocaleLowerCase('vi').includes(normalizedQuery);
    }
    return true;
  });

  const activeItem = allItems.find(item => item.id === caseId);
  const useGroupPills = groups.length > 1 && groups.length <= 6;

  return (
    <section className="panel stack t3-case-tracker enterprise-workspace ct-shell" aria-label="Theo dõi hồ sơ thực tập">
      <header className="ct-header">
        <div className="ct-header__title">
          <div className="ct-header__heading">
            <h3>Trạng thái hồ sơ thực tập</h3>
            <span className="ct-total-badge">{visibleItems.length} sinh viên</span>
          </div>
          <p>Theo dõi trực tiếp trạng thái sinh viên đã được xếp nhóm trong đợt thực tập.</p>
        </div>
        <div className="ct-header__actions">
          <a className="ct-ops-link" href="/workspace/operations">Danh sách đầy đủ và xử lý nhiều hồ sơ</a>
        </div>
      </header>

      {rosterFailed && <p className="ct-privacy-note is-warn" role="status">Chưa tải được thông tin sinh viên của một số nhóm. Hãy tải lại trang để thử lại.</p>}
      {allItems.some(item => rosterMap[item.id] && !rosterMap[item.id].name) && (
        <p className="ct-privacy-note">Tên sinh viên hiển thị khi có lượt chia sẻ còn hiệu lực cho doanh nghiệp. Sinh viên có thể cấp quyền xem họ tên tại Lời mời &amp; nguyện vọng.</p>
      )}

      {activeItem && createPortal(
        <div
          className="ct-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={'Chi tiết hồ sơ ' + activeItem.studentName}
          onClick={e => { if (e.target === e.currentTarget) setCaseId(''); }}
        >
          <div className="ct-modal-card">
            <CaseRead
              key={activeItem.id}
              caseId={activeItem.id}
              studentName={activeItem.studentName}
              groupLabel={activeItem.groupLabel}
              assignment={assignment}
              onClose={() => setCaseId('')}
            />
          </div>
        </div>,
        document.body,
      )}

      {allItems.length > 0 && (
        <div className="ct-toolbar">
          {useGroupPills ? (
            <div className="ct-group-pills" role="tablist" aria-label="Lọc theo nhóm thực tập">
              <button
                type="button"
                role="tab"
                aria-selected={!groupId}
                className="ct-pill"
                data-active={!groupId ? 'true' : 'false'}
                onClick={() => setGroupId('')}
              >
                Tất cả nhóm <span className="ct-pill-count">{allItems.length}</span>
              </button>
              {groups.map((g, idx) => {
                const count = g.caseIds.filter(id => uuidPattern.test(id)).length;
                const active = groupId === g.groupId;
                return (
                  <button
                    key={g.groupId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className="ct-pill"
                    data-active={active ? 'true' : 'false'}
                    onClick={() => setGroupId(g.groupId)}
                  >
                    {groupLabels.get(g.groupId) || formatGroupTitle(g, idx + 1)}
                    <span className="ct-pill-count">{count}</span>
                  </button>
                );
              })}
            </div>
          ) : groups.length > 1 ? (
            <select
              aria-label="Lọc theo nhóm"
              className="ct-group-select"
              value={groupId}
              onChange={e => setGroupId(e.target.value)}
            >
              <option value="">Tất cả nhóm</option>
              {groups.map((g, idx) => (
                <option key={g.groupId} value={g.groupId}>{groupLabels.get(g.groupId) || formatGroupTitle(g, idx + 1)}</option>
              ))}
            </select>
          ) : null}

          <input
            type="search"
            className="ct-search"
            aria-label="Tìm theo tên sinh viên hoặc MSSV"
            placeholder="Tìm theo tên sinh viên hoặc MSSV…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="ct-empty">
          <p>{allItems.length === 0 ? 'Chưa có hồ sơ đã xếp nhóm trong đợt này.' : 'Không tìm thấy sinh viên phù hợp.'}</p>
        </div>
      ) : (
        <div className="ct-table-wrap">
          <table className="ct-table">
            <thead>
              <tr>
                <th>Sinh viên</th>
                <th>Nhóm phụ trách</th>
                <th>Trạng thái</th>
                <th className="ct-col-action">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map(item => {
                const isSelected = activeItem?.id === item.id;
                return (
                  <tr key={item.group.groupId + item.id} className={isSelected ? 'is-selected' : undefined}>
                    <th scope="row" className="ct-student-cell">
                      <strong>{item.studentName}</strong>
                    </th>
                    <td>
                      <span className="ct-group-pill">{item.groupLabel}</span>
                    </td>
                    <td>
                      {item.state ? (
                        <span className="ct-state-pill" data-state={item.state}>
                          {caseStateLabel(item.state)}
                        </span>
                      ) : (
                        <span className="ct-state-muted">—</span>
                      )}
                    </td>
                    <td className="ct-col-action">
                      <button
                        type="button"
                        className={isSelected ? 'ct-view-btn is-active' : 'secondary ct-view-btn'}
                        aria-pressed={isSelected}
                        onClick={() => setCaseId(isSelected ? '' : item.id)}
                      >
                        {isSelected ? 'Đang xem' : 'Xem chi tiết'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CaseRead({ caseId, studentName, groupLabel, assignment, onClose }: {
  caseId: string; studentName: string; groupLabel: string; assignment: WorkspaceAssignment; onClose: () => void;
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
    }).catch(err => {
      if (controller.signal.aborted) return;
      const denied = err instanceof ApiError && [401, 403, 404].includes(err.status);
      setError(denied ? 'Bạn không còn quyền xem hồ sơ này. Hãy kiểm tra lại phân công.'
        : 'Không tải được hồ sơ thực tập. Vui lòng thử lại.');
    });
    return () => controller.abort();
  }, [caseId, assignment.id, schoolOrgId, termId, enterpriseOrgId, revision]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const loading = !value && !error;

  return (
    <section className="ct-detail stack" aria-label="Chi tiết hồ sơ thực tập">
      <header className="ct-detail-head">
        <div className="ct-detail-head__left">
          <span className="ct-detail-eyebrow">HỒ SƠ THỰC TẬP</span>
          <h4>{studentName}</h4>
          <p className="ct-detail-head__sub">{groupLabel}</p>
        </div>
        <div className="ct-detail-head__actions">
          {value && <span className="ct-state-pill" data-state={value.state}>{caseStateLabel(value.state)}</span>}
          <button
            type="button"
            className="secondary ct-action-btn"
            disabled={loading}
            onClick={() => { setValue(null); setError(''); setRevision(n => n + 1); }}
          >
            <Icon name="refresh" size={14} />Tải lại
          </button>
          <button type="button" className="secondary ct-back-btn" onClick={onClose}>
            × Đóng chi tiết
          </button>
        </div>
      </header>

      {loading && <p className="ct-muted" role="status">Đang tải trạng thái hồ sơ…</p>}
      {error && <Notice message={error} tone="error" />}

      {value && (
        <>
          <div className="ct-status-banner" data-state={value.state}>
            {value.state === 'WAITING_START'
              ? 'Hồ sơ đang chờ kích hoạt thực tập. Sinh viên chưa thể nhận hoặc nộp nhiệm vụ trước khi kích hoạt.'
              : value.state === 'IN_PROGRESS'
                ? 'Hồ sơ đã được kích hoạt và đang trong quá trình thực tập theo dõi cùng nhóm phụ trách.'
                : `Trạng thái hiện tại: ${caseStateLabel(value.state)}.`}
          </div>
          <div className="ct-info-grid">
            <div className="ct-info-card" data-tone="teal">
              <span className="ct-info-label">Trạng thái thực tập</span>
              <strong className="ct-info-value">{caseStateLabel(value.state)}</strong>
            </div>
            <div className="ct-info-card" data-tone="sky">
              <span className="ct-info-label">Nhóm phụ trách</span>
              <strong className="ct-info-value">{groupLabel}</strong>
            </div>
            <div className="ct-info-card" data-tone="indigo">
              <span className="ct-info-label">Tình trạng tiếp nhận</span>
              <strong className="ct-info-value">
                {value.state === 'WAITING_START'
                  ? 'Chờ kích hoạt thực tập'
                  : value.state === 'IN_PROGRESS'
                    ? 'Đã kích hoạt và đang theo dõi'
                    : caseStateLabel(value.state)}
              </strong>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
