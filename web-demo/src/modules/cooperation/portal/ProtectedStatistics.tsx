import { useId, useState } from 'react';
import { EmptyState, Icon, Notice } from '../../../components';
import { formatDateDMY } from '../../../ui/dateFormat';
import type { Demand } from '../types';
import type { Resource } from '../portal/data';
import type { PortalPage } from '../portal/navigation';
import { EnterpriseMatchingSummary } from '../proposals/EnterpriseMatchingSummary';
import { CooperationSkillCriteria } from '../workflow/CooperationSkillCriteria';
import { useMajorNames, useTaxonomySkillNames } from '../referenceNames';
import '../workflow/cooperation-review.css';

// Reuse T4 protected-release API; backend gate and ledger remain authoritative.

export function ProtectedStatistics({ org, demands, navigate }: { org: string; demands: Resource<Demand>; navigate: (page: PortalPage) => void }) {
  const id = useId();
  const [selected, setSelected] = useState('');
  const [search, setSearch] = useState(''), [state, setState] = useState('ALL');
  const rows = demands.items.filter(demand => !demand.softDeletedAt)
    .filter(demand => state === 'ALL' || demand.state === state)
    .filter(demand => demand.data.title.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')))
    .sort((a, b) => a.data.title.localeCompare(b.data.title, 'vi'));
  const demand = rows.find(row => row.demandId === selected) || rows[0];
  const skillNames = useTaxonomySkillNames();
  const { majorNames } = useMajorNames({ side: 'enterprise', org, schoolOrgId: demand?.data.schoolOrgId, termId: demand?.data.termId });
  const demandContext = <section className="panel enterprise-applied-demand"><div className="statistics-demand-heading"><h3>Nhu cầu đang áp dụng</h3>
      {demand && <button type="button" className="secondary" onClick={() => navigate('demands')}>Xem nhu cầu<Icon name="arrow-right" size={15} /></button>}
    </div>
      {demands.loading ? <p className="rc-loading-state" role="status">Đang tải nhu cầu…</p> : demand ? <>
        <div className="statistics-demand-context"><span className="statistics-demand-icon" aria-hidden="true"><Icon name="briefcase" size={22} /></span><div>
          <h4>{demand.data.title}</h4><p><Icon name="calendar" size={15} />{formatDateDMY(demand.data.required.dateRange.startDate)} – {formatDateDMY(demand.data.required.dateRange.endDate)}<span aria-hidden="true">·</span>{demand.data.quantity} vị trí</p>
        </div></div>
        <div className="statistics-demand-criteria"><CooperationSkillCriteria key={demand.demandId + ':required'} label="Kỹ năng bắt buộc" skills={demand.data.required.skills} majorCodes={demand.data.required.majorCodes} majorNames={majorNames} skillNames={skillNames} />
          {demand.data.preferred.length > 0 && <CooperationSkillCriteria key={demand.demandId + ':preferred'} label="Kỹ năng ưu tiên" skills={demand.data.preferred} majorNames={majorNames} skillNames={skillNames} />}
        </div>
        <div className="button-row statistics-demand-actions"><button className="secondary" onClick={() => navigate('cooperations')}>{demand.cooperationId ? 'Theo dõi hợp tác' : 'Gửi yêu cầu hợp tác'}<Icon name="arrow-right" size={15} /></button></div>
      </> : !demands.error && <>
        <EmptyState icon="briefcase" title={search || state !== 'ALL' ? 'Không tìm thấy nhu cầu phù hợp' : 'Chưa có nhu cầu để đối chiếu'} description={search || state !== 'ALL' ? 'Thử đổi từ khóa hoặc trạng thái.' : 'Tạo nhu cầu thực tập để xác định tiêu chí tuyển dụng.'} />
        <div className="button-row">{search || state !== 'ALL' ? <button type="button" className="secondary" onClick={() => { setSearch(''); setState('ALL'); }}>Xóa bộ lọc</button> : <button type="button" className="t5-btn-teal" onClick={() => navigate('demands')}>Tạo nhu cầu thực tập</button>}</div>
      </>}
    </section>;
  return <>
    <section className="panel portal-record-picker">
      <div className="statistics-demand-search"><label>Tìm trong danh sách nhu cầu đã tải<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tên nhu cầu" /></label>
        <label>Trạng thái nhu cầu<select value={state} onChange={event => setState(event.target.value)}><option value="ALL">Tất cả trạng thái</option><option value="DRAFT">Bản nháp</option><option value="READY">Đã gửi hợp tác</option></select></label></div>
      <label htmlFor={id}>Nhu cầu xem thống kê</label>
      <select id={id} value={demand?.demandId || ''} disabled={demands.loading || !rows.length} onChange={event => setSelected(event.target.value)}>
        {!rows.length && <option value="">{demands.loading ? 'Đang tải nhu cầu…' : 'Chưa có nhu cầu'}</option>}
        {rows.map(row => <option key={row.demandId} value={row.demandId}>{row.data.title}</option>)}
      </select><Notice tone="error" message={demands.error} />
    </section>
    {demand ? <EnterpriseMatchingSummary key={[org, demand.demandId, demand.version, demand.criteriaVersion].join(':')}
      org={org} demand={demand} showDemandContext={false} asideContent={demandContext} /> : demandContext}
  </>;
}
