import { useCallback, useEffect, useRef, useState } from 'react';
import { api, apiGetWithHeaders, ApiError, SessionPausedError } from '../../api';
import { Icon } from '../../components';
import { NotificationPreferences } from './NotificationPreferences';

export type WorkspaceInboxItem = {
  id: string;
  safeTitle: string;
  createdAt: string;
  readAt: string | null;
  version: number;
};

type Page<T> = { content: T[]; nextCursor: string | null };
const updateEvent = 'collaboration-updated';
const isMeetingInvite = (item: WorkspaceInboxItem) =>
  item.safeTitle.toLocaleLowerCase('vi').includes('lời mời họp');

export function useWorkspaceNotifications(enabled: boolean) {
  const [items, setItems] = useState<WorkspaceInboxItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(true);
  const cursorInitialized = useRef(false);
  const accessEpoch = useRef(0);

  const resetOnDenied = useCallback((e: unknown) => {
    if (!(e instanceof SessionPausedError) && (!(e instanceof ApiError) || ![401, 403].includes(e.status))) return false;
    accessEpoch.current++;
    setItems([]);
    setCursor(null);
    setError('');
    cursorInitialized.current = false;
    return true;
  }, []);

  const load = useCallback(async (before?: string, replace = false) => {
    if (!enabled) return;
    const epoch = accessEpoch.current;
    try {
      const result = await apiGetWithHeaders<Page<WorkspaceInboxItem>>(
        '/notifications' + (before ? '?' + new URLSearchParams({ cursor: before }) : ''),
      );
      if (!live.current || epoch !== accessEpoch.current) return;
      const page = result.data;
      setItems(old =>
        [...new Map([...(replace ? [] : old), ...page.content].map(item => [item.id, item])).values()].sort(
          (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
        ),
      );
      if (before || !cursorInitialized.current) {
        setCursor(page.nextCursor);
        cursorInitialized.current = true;
      }
      setError('');
    } catch (e) {
      if (!live.current || epoch !== accessEpoch.current) return;
      if (e instanceof ApiError && e.status === 410 && before) {
        accessEpoch.current++;
        cursorInitialized.current = false;
        setItems([]);
        setCursor(null);
        await load(undefined, true);
      } else if (!resetOnDenied(e)) {
        setError('Chưa tải được thông báo.');
      }
    }
  }, [enabled, resetOnDenied]);

  useEffect(() => {
    live.current = true;
    if (!enabled) {
      setItems([]);
      setCursor(null);
      setError('');
      return () => { live.current = false; };
    }
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener(updateEvent, refresh);
    return () => {
      live.current = false;
      accessEpoch.current++;
      window.clearInterval(timer);
      window.removeEventListener(updateEvent, refresh);
    };
  }, [enabled, load]);

  const older = useCallback(async () => {
    if (!cursor || busy) return;
    setBusy(true);
    try {
      await load(cursor);
    } finally {
      if (live.current) setBusy(false);
    }
  }, [cursor, busy, load]);

  const markRead = useCallback(async (item: WorkspaceInboxItem) => {
    const epoch = accessEpoch.current;
    try {
      const next = await api<WorkspaceInboxItem>(`/notifications/${item.id}/read`, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ expectedVersion: item.version }),
      });
      if (live.current && epoch === accessEpoch.current) {
        setItems(old => old.map(value => (value.id === next.id ? next : value)));
        await load();
        window.dispatchEvent(new Event(updateEvent));
      }
    } catch (e) {
      if (live.current && epoch === accessEpoch.current && !resetOnDenied(e)) {
        setError('Chưa cập nhật được trạng thái thông báo.');
      }
    }
  }, [load, resetOnDenied]);

  const meetingItems = items.filter(isMeetingInvite);
  const unread = meetingItems.filter(n => !n.readAt).length;

  return { items: meetingItems, unread, cursor, busy, error, load, older, markRead };
}

export function WorkspaceNotificationInbox({
  items,
  unread,
  cursor,
  busy,
  error,
  onReload,
  onOlder,
  onMarkRead,
  onOpenItem,
}: {
  items: WorkspaceInboxItem[];
  unread: number;
  cursor: string | null;
  busy: boolean;
  error: string;
  onReload: () => void;
  onOlder: () => void;
  onMarkRead: (item: WorkspaceInboxItem) => void;
  onOpenItem: (item: WorkspaceInboxItem) => void;
}) {
  return (
    <div className="nav-inbox">
      <div className="nav-inbox-head">
        <div className="nav-inbox-title">
          <strong>Lời mời họp</strong>
          {unread > 0 && <span className="nav-inbox-unread-pill">{unread} chưa đọc</span>}
        </div>
        <button type="button" className="nav-inbox-refresh" onClick={onReload} aria-label="Tải lại lời mời họp" title="Tải lại lời mời họp">
          <Icon name="refresh" size={14} />
        </button>
      </div>
      {error && <p className="nav-inbox-error" role="alert">{error}</p>}
      {items.length === 0 && !error ? (
        <p className="nav-inbox-empty">Chưa có lời mời họp mới.</p>
      ) : (
        <ul className="nav-inbox-list">
          {items.map(item => (
            <li key={item.id} className={'nav-inbox-item is-clickable' + (item.readAt ? '' : ' is-unread')}>
              <button type="button" className="nav-inbox-item-btn" onClick={() => onOpenItem(item)}>
                <span className="nav-inbox-item-title">{item.safeTitle}</span>
                <span className="nav-inbox-item-sub">
                  <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('vi-VN')}</time>
                  <span>· Xem lịch họp</span>
                </span>
              </button>
              {!item.readAt && (
                <button type="button" className="nav-inbox-read-btn" onClick={e => { e.stopPropagation(); onMarkRead(item); }}>
                  Đã đọc
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <button type="button" className="nav-inbox-more" disabled={busy} onClick={onOlder}>
          {busy ? 'Đang tải…' : 'Xem lời mời cũ hơn'}
        </button>
      )}
      <div className="nav-inbox-prefs">
        <NotificationPreferences onBusyChange={() => {}} />
      </div>
    </div>
  );
}
