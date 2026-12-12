import type { Resource } from './data';
import { Icon } from '../../../components';

/** A visual distribution of records already loaded by the portal, with no extra reads. */
export function PortalStatusSummary({ cooperations, verifications }: {
  cooperations: Resource<{ state: string }>; verifications: Resource<{ state: string }>;
}) {
  const loading = cooperations.loading || verifications.loading;
  const unavailable = Boolean(cooperations.error || verifications.error);
  const records = [...cooperations.items, ...verifications.items];
  const groups = [
    { label: 'Đã duyệt', state: 'APPROVED', tone: 'success', color: '#079768' },
    { label: 'Chờ xét duyệt', state: 'SUBMITTED', tone: 'info', color: '#2585ed' },
    { label: 'Cần bổ sung', state: 'NEEDS_CHANGES', tone: 'warning', color: '#efa90b' },
    { label: 'Từ chối', state: 'REJECTED', tone: 'danger', color: '#e45461' },
    { label: 'Bản nháp', state: 'DRAFT', tone: 'neutral', color: '#94a3b8' },
  ].map(group => ({ ...group, count: records.filter(record => record.state === group.state).length }));
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const populated = groups.filter(group => group.count > 0);
  let counted = 0;
  const segments = populated.map(group => {
    const start = counted / total * 100;
    counted += group.count;
    const end = counted / total * 100;
    if (populated.length === 1) return `${group.color} ${start}% ${end}%`;
    const halfGap = Math.min(0.25, (end - start) / 8);
    return `#fff ${start}% ${start + halfGap}%, ${group.color} ${start + halfGap}% ${end - halfGap}%, #fff ${end - halfGap}% ${end}%`;
  });
  const percentage = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
  return <section className="panel portal-status-summary overview-status" aria-label="Tình hình hợp tác và xác minh">
    <div className="school-section-head"><div className="school-section-title">
      <span className="school-section-icon" aria-hidden="true"><Icon name="layers" size={18} /></span>
      <div><h2>Tình hình hồ sơ</h2><p>Hợp tác và xác minh</p></div>
    </div>{!loading && !unavailable && <span className="overview-total" title="Hồ sơ trong phạm vi đang xem" aria-label={`${total} hồ sơ trong phạm vi đang xem`}><b>{total}</b><span>hồ sơ</span></span>}</div>
    {loading ? <p className="rc-loading-state" role="status">Đang tải tình hình hồ sơ…</p> : unavailable
      ? <p className="muted">Chưa tải đủ dữ liệu để tổng hợp. Hãy tải lại dữ liệu.</p>
      : <>
        <div className="overview-distribution">
          <div className="overview-donut" role="img" aria-label={groups.map(group => `${group.label}: ${group.count}`).join(', ')}
            style={{ background: total ? `conic-gradient(${segments.join(',')})` : '#edf2f6' }}>
            <span><strong>{total}</strong><small>Hồ sơ</small></span>
          </div>
          <dl className="overview-legend">{groups.filter(group => group.state !== 'DRAFT' || group.count > 0).map(group => <div key={group.state}>
            <dt><span style={{ background: group.color }} />{group.label}</dt><dd><b>{group.count}</b><span>{total ? percentage.format(group.count / total * 100) + '%' : '—'}</span></dd>
          </div>)}</dl>
        </div>
        {total === 0 && <p className="muted">Chưa có hồ sơ trong phạm vi đang xem.</p>}
      </>}
  </section>;
}
