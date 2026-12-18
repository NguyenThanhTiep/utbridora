import { EmptyState, Icon } from '../../../components';
import type { PortalNotification } from './notificationService';
import { recordRow } from '../ui/recordRow';

const categories: Record<PortalNotification['category'], { label: string; icon: string }> = {
  verification: { label: 'Xác minh', icon: 'shield' },
  cooperation: { label: 'Hợp tác', icon: 'briefcase' },
  proposal: { label: 'Ứng viên', icon: 'users' },
  placement: { label: 'Tiếp nhận thực tập', icon: 'graduation' },
};

export function NotificationList({ items, read, loading, hasErrors, hasItems, open, markRead }: {
  items: PortalNotification[]; read: Set<string>; loading: boolean; hasErrors: boolean; hasItems: boolean;
  open: (item: PortalNotification) => void; markRead: (ids: string[]) => void;
}) {
  return <div className="notification-table"><table>
    <caption className="notification-sr-only">Danh sách thông báo trong phạm vi đang xem</caption>
    <thead className="notification-sr-only"><tr><th scope="col">Thông báo</th><th scope="col">Thao tác</th></tr></thead>
    <tbody>{items.map(item => {
      const isRead = read.has(item.id), category = categories[item.category];
      return <tr key={item.id} className={isRead ? 'notification-read' : 'notification-unread'} {...recordRow(() => open(item), loading)}>
        <th scope="row"><div className="notification-message">
          <span className={'notification-message-icon tone-' + item.tone} aria-hidden="true"><Icon name={category.icon} size={19} /></span>
          <div className="notification-message-content">
            <div className="notification-headline">
              <span className="notification-kind">{item.title}</span>
              <span className="notification-category">{category.label}</span>
              <span className={'notification-state ' + (isRead ? 'is-read' : 'is-unread')}>{isRead ? 'Đã đọc' : 'Chưa đọc'}</span>
            </div>
            <div className="notification-subline">
              <p className="notification-description">{item.description}</p>
              {item.related && <><span className="notification-sep" aria-hidden="true">·</span><span className="notification-related">{item.related}</span></>}
            </div>
          </div>
        </div></th>
        <td><div className="notification-row-actions">
          {item.occurredAt ? <time className="notification-time" dateTime={item.occurredAt}>
            {new Date(item.occurredAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })}
            {' · '}{new Date(item.occurredAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}
          </time> : <span className="notification-time notification-time-unknown" title="Chưa có thời gian phát sinh trong hồ sơ">Chưa ghi nhận</span>}
          {!isRead && <button type="button" className="text-button notification-mark-read" aria-label={'Đánh dấu đã đọc ' + item.title} onClick={() => markRead([item.id])}><Icon name="check" size={14} />Đánh dấu đã đọc</button>}
          <button type="button" className="secondary notification-open" aria-label={'Mở hồ sơ ' + item.title} onClick={() => open(item)}>Mở hồ sơ<Icon name="arrow-right" size={14} /></button>
        </div></td>
      </tr>;
    })}{!loading && !items.length && !hasErrors && <tr className="notification-empty"><td colSpan={2}><EmptyState icon="bell"
      title={hasItems ? 'Không có thông báo phù hợp' : 'Chưa có thông báo nào.'}
      description={hasItems ? 'Thử thay đổi bộ lọc hoặc từ khóa.' : 'Khi có hồ sơ cần xử lý, thông báo sẽ hiển thị tại đây.'} /></td></tr>}</tbody>
  </table></div>;
}
