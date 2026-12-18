import { useId, useState } from 'react';
import { Icon, Notice } from '../../../components';
import { NetworkNotifications } from '../../partners/NetworkNotifications';
import { WorkflowTabs } from '../ui/WorkflowTabs';
import type { PortalNotification } from './notificationService';
import type { NotificationStore } from './useNotifications';
import { NotificationList } from './NotificationList';
import './notification-center.css';
import {NotificationHub,useNotificationCenter} from '../../notifications/NotificationHub';

const tabs = [{ value: 'all', label: 'Tất cả' }, { value: 'unread', label: 'Chưa đọc' }, { value: 'read', label: 'Đã đọc' }] as const;
const sources = [{ value: 'workflow', label: 'Nghiệp vụ' }, { value: 'network', label: 'Mạng lưới' }] as const;
type NotificationSource = typeof sources[number]['value'];

export function NotificationCenter(props: Parameters<typeof LegacyNotificationCenter>[0]&{viewerId?:string}){
  const center=useNotificationCenter(props.viewerId||'session');
  return center?.enabled?<NotificationHub userId={props.viewerId||'session'} embedded/>:<LegacyNotificationCenter {...props}/>;
}
function LegacyNotificationCenter({ store, open, refresh, org, revision, source: routedSource, changeSource }: {
  store: NotificationStore; open: (notification: PortalNotification) => void;
  refresh?: () => void; org: string; revision: number;
  source?: NotificationSource; changeSource?: (source: NotificationSource) => void;
}) {
  const [localSource, setSource] = useState<NotificationSource>('workflow');
  const source = routedSource ?? localSource;
  const [networkOpened, setNetworkOpened] = useState(source === 'network');

  return <section className="panel notification-center" aria-label="Danh sách thông báo">
    <div className="notification-source-tabs">
      <WorkflowTabs label="Nguồn thông báo" value={source} options={sources} change={next => {
        if (changeSource) changeSource(next); else setSource(next);
        if (next === 'network') setNetworkOpened(true);
      }}>
        <div hidden={source !== 'workflow'}><WorkflowNotifications store={store} open={open} refresh={refresh} /></div>
        {(networkOpened || source === 'network') && <div hidden={source !== 'network'}>
          <div className="partner-page notification-network-inbox">
            <NetworkNotifications embedded preferredWorkspace={org} revision={revision} />
          </div>
        </div>}
      </WorkflowTabs>
    </div>
  </section>;
}

function WorkflowNotifications({ store, open, refresh }: {
  store: NotificationStore; open: (notification: PortalNotification) => void; refresh?: () => void;
}) {
  const id = useId();
  const [tab, setTab] = useState<typeof tabs[number]['value']>('all');
  const [search, setSearch] = useState(''), [category, setCategory] = useState('');
  const rows = store.items.filter(row => (tab === 'all' || (tab === 'read') === store.read.has(row.id))
    && (!category || row.category === category)
    && (!search.trim() || `${row.title} ${row.description} ${row.related}`.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))));
  const complete = !store.loading && !store.errors.length;
  return <WorkflowTabs label="Trạng thái thông báo" value={tab} options={tabs} change={setTab}>
      <div className="notification-filters"><div className="notification-search"><label htmlFor={id + '-search'}>Tìm thông báo</label>
        <div className="notification-search-input"><Icon name="search" size={18} /><input id={id + '-search'} type="search" placeholder="Tên hồ sơ hoặc nội dung…" value={search} onChange={event => setSearch(event.target.value)} /></div></div>
        <div><label htmlFor={id + '-category'}>Loại thông báo</label><select id={id + '-category'} value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">Tất cả loại</option><option value="verification">Xác minh</option><option value="cooperation">Hợp tác</option>
          <option value="proposal">Ứng viên</option><option value="placement">Tiếp nhận thực tập</option>
        </select></div>
        {refresh && <button type="button" className="secondary" disabled={store.loading} onClick={refresh}><Icon name="refresh" size={16} />Làm mới</button>}
      </div>
      {store.errors.map(error => <Notice key={error} tone="error" message={error} />)}
      {store.loading && <p className="notification-loading" role="status"><span className="spinner" />Đang tải thông báo…</p>}
      <div className="notification-results-toolbar">
        {complete && <p className="notification-filter-summary" aria-live="polite" aria-atomic="true">
          <span><strong>{rows.length}</strong> đang hiển thị</span>
          <span className={store.unread ? 'has-unread' : undefined}><strong>{store.unread}</strong> chưa đọc</span>
        </p>}
        <div className="notification-result-actions">
          {(search || category) && <button type="button" className="text-button" onClick={() => { setSearch(''); setCategory(''); }}><Icon name="close" size={15} />Xóa bộ lọc</button>}
          <button type="button" className="text-button notification-mark-all" disabled={!complete || !store.unread} onClick={store.markAllRead}><Icon name="check-circle" size={17} />Đánh dấu tất cả đã đọc</button>
        </div>
      </div>
      <NotificationList items={rows} read={store.read} loading={store.loading} hasErrors={!!store.errors.length} hasItems={!!store.items.length} open={open} markRead={store.markRead} />
      {!!store.items.length && <p className="notification-storage-note">Trạng thái đã đọc được lưu trên trình duyệt này.</p>}
  </WorkflowTabs>;
}
