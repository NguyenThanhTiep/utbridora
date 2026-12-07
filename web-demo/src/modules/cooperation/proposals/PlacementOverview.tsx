import { useEffect, useState } from 'react';
import { academicTermLabel, academicTermName, academicTermScopeLabel } from '../../../ui/academicTerms';
import { useSchoolTermNames } from '../workflow/useSchoolTermNames';
import { ApiError } from '../../../api';
import { Icon, Notice } from '../../../components';
import { PagerNav } from '../../../ui/PagerNav';
import { canLeaveDemand } from '../navigation';
import { scopedRead, workflowError } from './api';
import { progressLabels, validProgress, type PlacementProgress, type ProgressPage, type ProgressCounters } from './placementProgress';
import './styles.css';
import { recordRow } from '../ui/recordRow';

const readableTerm = (code: string) => /^utb-synth-|^demo(?:[-_\s]|$)/i.test(code)
  ? academicTermScopeLabel(code)
  : academicTermName(code) || code;

export function PlacementOverview({ org, school, select, selectedDemandId, selectedCooperationId, termId, onTermChange, schoolOrgId, onSchoolChange }: {
  org: string; school: boolean; select: (row: PlacementProgress) => void; selectedDemandId?: string; selectedCooperationId?: string; termId?: string; onTermChange?: (termId: string) => void; schoolOrgId?: string; onSchoolChange?: (schoolOrgId: string) => void;
}) {
  const [result, setResult] = useState<ProgressPage | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [draft, setDraft] = useState(''), [query, setQuery] = useState(''), [schoolId, setSchool] = useState(''), [term, setTerm] = useState(''), [status, setStatus] = useState('');
  const [page, setPage] = useState(0), [revision, setRevision] = useState(0);
  const selectedTerm = termId ?? term;
  const selectedSchool = schoolOrgId ?? schoolId;
  const side = school ? 'school' : 'enterprise';
  const schoolTermNames = useSchoolTermNames(org, school);
  useEffect(() => {
    const refresh = () => {if (!document.hidden && canLeaveDemand()) setRevision(value => value + 1);};
    window.addEventListener('focus', refresh);document.addEventListener('visibilitychange', refresh);
    window.addEventListener('placement-updated', refresh);
    return () => {window.removeEventListener('focus', refresh);document.removeEventListener('visibilitychange', refresh);window.removeEventListener('placement-updated', refresh);};
  }, []);
  useEffect(() => {
    const controller = new AbortController();setLoading(true);setError('');
    const filters = new URLSearchParams({ page: String(page), size: '10', ...(query ? { q: query } : {}), ...(selectedSchool ? { schoolOrgId: selectedSchool } : {}), ...(selectedTerm ? { termId: selectedTerm } : {}), ...(status ? { status } : {}) });
    void scopedRead<ProgressPage>(org, `/${side}/placements/progress?${filters}`, controller.signal).then(value => {
      if (controller.signal.aborted) return;
      if (!validProgress(value, org, school) || (selectedTerm && value.content.some(row => row.termId !== selectedTerm))
        || (selectedSchool && value.content.some(row => row.schoolOrgId !== selectedSchool))) throw new Error('Invalid scoped progress response');
      if (page > 0 && page >= value.totalPages) {setPage(Math.max(0, value.totalPages - 1));return;}
      setResult(value);
    }).catch(reason => {if (!controller.signal.aborted) {
      setResult(null);setError(reason instanceof ApiError && [404, 503].includes(reason.status)
        ? 'Chưa tải được tổng hợp tiếp nhận. Kiểm tra quyền theo trường/kỳ hoặc chức năng đã được cập nhật trên máy chủ.' : workflowError(reason));
    }}).finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [org, school, side, query, selectedSchool, selectedTerm, status, page, revision]);
  const resetPage = (action: () => void) => {if (canLeaveDemand()) {action();setPage(0);}};
  const progress = result && result.totals && Array.isArray(result.content) && validProgress(result, org, school) ? result : null;
  const tiles: [keyof ProgressCounters, string][] = [['target', 'Chỉ tiêu đã duyệt'], ['placed', 'Đã tiếp nhận'],
    ['pending', school ? 'Chờ tạo Placement' : 'Chờ tiếp nhận'], ['remaining', 'Còn thiếu']];
  if (school) tiles.push(['reservations', 'Đang giữ chỗ'], ['declined', 'Đã từ chối'], ['enterpriseAccepted', 'DN chấp thuận'],
    ['pendingCreation', 'Đủ điều kiện tạo tiếp nhận'], ['pendingApproval', 'Chờ phê duyệt'], ['openForNomination', 'Còn có thể đề cử']);
  return <section className={'panel placement-overview' + (school ? '' : ' enterprise-placement-overview')} aria-label="Tổng hợp tiếp nhận theo phạm vi">
    <div className="placement-header-bar"><div className="school-section-title"><span className="school-section-icon is-placements" aria-hidden="true"><Icon name="graduation" size={18} /></span><h3>Tiến độ tiếp nhận theo nhu cầu</h3></div><button className="secondary" disabled={loading} onClick={() => {if (canLeaveDemand()) setRevision(value => value + 1);}}>Tải lại tổng hợp</button></div>
    <form className="placement-overview-filters" onSubmit={event => {event.preventDefault();resetPage(() => setQuery(draft.trim()));}}>
      <label>{school ? 'Tìm nhu cầu và tiếp nhận' : 'Tìm vị trí tuyển'}<input type="search" maxLength={150} value={draft} onChange={event => setDraft(event.target.value)} placeholder={school ? 'Vị trí tuyển, doanh nghiệp, trường hoặc MSSV…' : 'Nhập tên vị trí tuyển'} /></label>
      {!school && !onSchoolChange && <label>Trường tiếp nhận<select value={selectedSchool} onChange={event => resetPage(() => {setSchool(event.target.value);setTerm('');})}><option value="">Tất cả trường</option>{selectedSchool && !progress?.schools.some(choice => choice.id === selectedSchool) && <option value={selectedSchool}>Trường đang theo dõi</option>}{progress?.schools.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}</select></label>}
      {(school || !onTermChange) && <label>Kỳ tiếp nhận<select value={selectedTerm} onChange={event => resetPage(() => onTermChange ? onTermChange(event.target.value) : setTerm(event.target.value))}><option value="">Tất cả kỳ</option>{progress?.terms.map(choice => <option key={choice.id} value={choice.id}>{school ? choice.name : readableTerm(choice.name)}</option>)}</select></label>}
      <label>Tình trạng chỉ tiêu<select value={status} onChange={event => resetPage(() => setStatus(event.target.value))}><option value="">Tất cả tình trạng</option>{Object.entries(progressLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
      <button className="placement-overview-search-btn" disabled={loading}>{school ? 'Tìm theo phạm vi' : 'Tìm kiếm'}</button>
      {(query || status || (school || !onSchoolChange) && selectedSchool || (school || !onTermChange) && selectedTerm) && <button type="button" className="secondary" onClick={() => resetPage(() => {setDraft('');setQuery('');setSchool('');setTerm('');setStatus('');if (school) onTermChange?.('');})}>Xóa lọc tổng hợp</button>}
    </form>
    <Notice tone="error" message={error} />{loading && <p className="rc-loading-state" role="status">Đang cập nhật tổng hợp…</p>}
    {progress && <>
      <ul className="placement-progress-counters" aria-label="Chỉ tiêu của toàn bộ kết quả lọc">
        {tiles.map(([key, label]) => <li key={key} data-counter={key}><span title={label}>{school && key === 'pendingCreation' ? 'Chờ tạo tiếp nhận' : label}</span><strong>{progress.totals[key]}</strong></li>)}
      </ul>
      {school && <p className="placement-overview-help">Chỉ tiêu tính trên các hợp tác đã duyệt. Chỉ tạo tiếp nhận khi doanh nghiệp đã đồng ý, sinh viên xác nhận lời mời và hồ sơ đang được chia sẻ hợp lệ.</p>}
      {progress.totalElements === 0 ? <p>Không có nhu cầu trong phạm vi và bộ lọc đã chọn.</p> : <div className={'proposal-table ' + (school ? 'school-placement-progress-scroll' : 'enterprise-placement-scroll')}
        role="region" aria-label="Danh sách tiến độ tiếp nhận" tabIndex={0}><table>{school && <caption title="Tiến độ theo nhu cầu trong phạm vi được cấp">Tiến độ theo nhu cầu</caption>}
        {!school && <colgroup><col /><col /><col className="placement-term-column" /><col className="placement-status-column" />
          <col span={3} className="placement-count-column" /><col className="placement-action-column" /></colgroup>}
        <thead><tr><th>Vị trí tuyển</th><th>{school ? 'Doanh nghiệp' : 'Trường'}</th><th>{school ? 'Kỳ' : 'Kỳ thực tập'}</th><th>Tình trạng</th><th>Chỉ tiêu</th><th>Đã nhận</th><th>Còn thiếu</th><th aria-label="Chi tiết">{school ? 'Chi tiết' : ''}</th></tr></thead>
        <tbody>{progress.content.map(row => {
          const isSelected = Boolean(selectedDemandId === row.demandId || (selectedCooperationId && row.cooperationId === selectedCooperationId));
          const termLabel = readableTerm(row.termCode);
          const [termName, termYear] = academicTermName(row.termCode) ? termLabel.split(' · ') : [termLabel];
          return <tr key={row.demandId} className={isSelected ? 'table-row-selected' : undefined}
            {...recordRow(() => { if (canLeaveDemand()) select(row); }, loading)}><th scope="row">{row.title}</th><td>{school ? row.enterpriseName : row.schoolName}</td>
            <td>{school ? schoolTermNames[row.termId] || academicTermLabel({ termCode: row.termCode }) : <>
              <span className={termYear || /^Kỳ thực tập \d{4}–\d{4}$/.test(termName) ? 'placement-term-name' : undefined}>{termName}</span>{termYear && <small className="placement-term-year">{termYear}</small>}
            </>}</td>
            <td><span className={'placement-progress-pill progress-' + row.status.toLowerCase()}>{progressLabels[row.status]}</span></td><td>{row.counters.target}</td><td>{row.counters.placed}</td><td>{row.counters.remaining}</td>
            <td><button type="button" className={isSelected ? 'placement-progress-open primary-subtle secondary' : 'placement-progress-open secondary'} disabled={loading} aria-label="Xem tiếp nhận" title="Xem tiếp nhận" aria-pressed={isSelected} onClick={() => {if (canLeaveDemand()) select(row);}}>{school ? 'Xem' : <Icon name="chevron-right" size={18} />}</button></td></tr>;
        })}</tbody>
      </table></div>}
      {progress.totalPages > 1 && <PagerNav page={page} totalPages={progress.totalPages} busy={loading} prevLabel="Tổng hợp trước" nextLabel="Tổng hợp sau" ariaLabel="Phân trang tổng hợp" onChange={next => { if (canLeaveDemand()) setPage(next); }} />}
    </>}
  </section>;
}
