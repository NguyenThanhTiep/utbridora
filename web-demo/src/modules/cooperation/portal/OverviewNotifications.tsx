import { Icon } from '../../../components';
import type { NotificationStore } from '../notifications/useNotifications';
import type { PortalNotification } from '../notifications/notificationService';

export function OverviewNotifications({ store, viewAll, open }: {
  store?: NotificationStore; viewAll: () => void; open: (notification: PortalNotification) => void;
}) {
  const items = store?.items.slice(0, 3) || [];
  return <section className="panel overview-notifications" aria-label="Thông báo gần đây">
    <div className="school-section-head"><div className="school-section-title">
      <span className="school-section-icon" aria-hidden="true"><Icon name="bell" size={18} /></span><h2>Thông báo gần đây</h2>
    </div><button type="button" className="overview-text-link" onClick={viewAll}>Xem tất cả<Icon name="arrow-right" size={14} /></button></div>
    {!store || store.loading ? <p role="status" className="rc-loading-state">Đang tải thông báo…</p>
      : store.errors.length ? <p className="overview-empty">Chưa tải đủ thông báo. Bạn có thể mở danh sách để thử lại.</p>
      : items.length ? <ul className="overview-notification-list">{items.map(item => <li key={item.id}>
        <button type="button" onClick={() => open(item)} aria-label={'Mở thông báo: ' + item.title}>
          <span className={'overview-notification-icon is-' + item.category} aria-hidden="true"><Icon name={item.category === 'verification' ? 'shield' : item.category === 'proposal' ? 'users' : item.category === 'placement' ? 'graduation' : 'briefcase'} size={17} /></span>
          <span className="overview-notification-copy"><strong>{item.title}</strong><small>{item.related}</small>
            {item.occurredAt && <time dateTime={item.occurredAt}>{new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(item.occurredAt))}</time>}</span>
          <span className={'overview-read-dot' + (store.read.has(item.id) ? ' is-read' : '')} aria-label={store.read.has(item.id) ? 'Đã đọc' : 'Chưa đọc'} />
        </button>
      </li>)}</ul> : <p className="overview-empty">Chưa có thông báo trong phạm vi này.</p>}
  </section>;
}
