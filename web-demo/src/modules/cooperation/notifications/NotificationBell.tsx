import { Icon } from '../../../components';
import type { NotificationStore } from './useNotifications';
import {useNotificationCenter} from '../../notifications/NotificationHub';
export function NotificationBell({ store, open }: { store: NotificationStore; open: () => void }) {
  const center=useNotificationCenter('portal');if(center?.enabled)return null;
  return <button type="button" className="secondary portal-notification-shortcut" aria-label="Mở trung tâm thông báo" title="Thông báo" onClick={open}>
    <Icon name="bell" size={20} />
    {store.loading ? <span className="notification-count is-loading" aria-label="Đang tải số thông báo">…</span>
      : store.errors.length ? <span className="notification-count is-loading" title="Chưa tải đầy đủ thông báo">—</span>
      : store.unread > 0 && <span className="notification-count" aria-label={`${store.unread} thông báo chưa đọc`}>{store.unread > 99 ? '99+' : store.unread}</span>}
  </button>;
}
