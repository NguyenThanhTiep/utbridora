import {Icon} from '../workspace-ui';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../api';
import { contextHeaders } from '../internship/workflow-api';
import './chat.css';
import { formatGroupTitle } from '../internship/displayLabels';

type Group = { id: string; label: string };
type Page = { content: Group[]; nextCursor: string | null };
type Room = { id: string; capabilities: string[] };
type Intent = { path: string; key: string; body: string };

/** Shares only a reference to the current report; report content remains behind the T3 owner API. */
export function WeeklyReportShare({ reportId, caseId, weekStart, contextId, disabled, onAccessLost, onBusyChange }: {
  reportId: string; caseId: string; weekStart: string; contextId?: string; disabled: boolean; onAccessLost: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(false), [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]), [selected, setSelected] = useState(''), [cursor, setCursor] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null), [groupBusy, setGroupBusy] = useState(false), [roomBusy, setRoomBusy] = useState(false);
  const [roomGeneration, setRoomGeneration] = useState(0);
  const [text, setText] = useState(`Báo cáo tuần ${weekStart}`), [pending, setPending] = useState<Intent | null>(null), [sending, setSending] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const epoch = useRef(0), groupRequest = useRef(0), live = useRef(false), lost = useRef(onAccessLost), sendingRef = useRef(false);
  const busyChanged = useRef(onBusyChange); busyChanged.current = onBusyChange;
  lost.current = onAccessLost;
  useEffect(() => { busyChanged.current(sending || !!pending); }, [sending, pending]);
  useEffect(() => () => busyChanged.current(false), []);
  useEffect(() => {
    live.current = true; const generation = ++epoch.current, controller = new AbortController();
    setEnabled(false); setOpen(false); setGroups([]); setSelected(''); setCursor(null); setRoom(null); setPending(null); setError(''); setNotice(''); setText(`Báo cáo tuần ${weekStart}`);
    void api<{ enabled: boolean }>('/collaboration/status', { signal: controller.signal }).then(value => { if (!controller.signal.aborted && epoch.current === generation) setEnabled(value.enabled); }).catch(() => {});
    return () => { live.current = false; epoch.current++; groupRequest.current++; controller.abort(); };
  }, [reportId, caseId, weekStart, contextId]);
  function current(generation: number) { return live.current && epoch.current === generation; }
  function deniedOwner(e: unknown) {
    if (!(e instanceof ApiError) || ![401, 403, 404].includes(e.status)) return false;
    epoch.current++; setEnabled(false); setOpen(false); setGroups([]); setSelected(''); setRoom(null); setPending(null); lost.current(); return true;
  }
  async function loadGroups(before?: string) {
    const generation = epoch.current, request = ++groupRequest.current; setGroupBusy(true); setError(''); if (!before) setRoom(null);
    try {
      const page = await api<Page>('/collaboration/groups' + (before ? '?' + new URLSearchParams({ cursor: before }) : ''));
      if (!current(generation) || request !== groupRequest.current) return;
      setGroups(old => before ? [...new Map([...old, ...page.content].map(group => [group.id, group])).values()] : page.content);
      setCursor(page.nextCursor); setSelected(old => before ? old || page.content[0]?.id || '' : page.content[0]?.id || '');
      if (!before) { setRoom(null); setRoomGeneration(value => value + 1); }
    } catch (e) {
      if (!current(generation) || request !== groupRequest.current) return;
      if (e instanceof ApiError && e.status === 410 && before) { setGroups([]); setSelected(''); setRoom(null); setCursor(null); await loadGroups(); }
      else if (!deniedOwner(e)) setError('Chưa tải được nhóm trao đổi. Bạn có thể tải lại danh sách.');
    } finally { if (current(generation) && request === groupRequest.current) setGroupBusy(false); }
  }
  useEffect(() => {
    if (open && enabled) void loadGroups();
  }, [open, enabled]);
  useEffect(() => {
    setRoom(null); if (!open || !selected) return;
    const controller = new AbortController(), generation = epoch.current; setRoomBusy(true);
    void api<Room>('/collaboration/conversations?' + new URLSearchParams({ ownerType: 'GROUP', ownerId: selected }), { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted && current(generation)) setRoom(value);
    }).catch(e => { if (!controller.signal.aborted && current(generation)) { if (e instanceof ApiError && e.status === 401) deniedOwner(e); else setError('Nhóm không còn truy cập được. Hãy tải lại danh sách nhóm.'); } })
      .finally(() => { if (!controller.signal.aborted && current(generation)) setRoomBusy(false); });
    return () => controller.abort();
  }, [open, selected, roomGeneration]);
  function selectGroup(groupId: string) {
    if (groupId === selected) return;
    setRoom(null); setSelected(groupId); setError('');
  }
  async function share() {
    if (!room || disabled || groupBusy || roomBusy || sendingRef.current || !pending && (!room.capabilities.includes('SEND_TEXT') || !text.trim() || [...text].length > 4000)) return;
    const generation = epoch.current; sendingRef.current = true; setSending(true); setError(''); setNotice('');
    let stage: 'OWNER' | 'SEND' = pending ? 'SEND' : 'OWNER';
    try {
      let intent = pending;
      if (!intent) {
        const report = await api<{ reportId: string; caseId: string; weekStart: string }>(`/t3/reports/${reportId}`, { headers: contextHeaders(contextId) });
        if (!current(generation)) return;
        if (report.reportId !== reportId || report.caseId !== caseId || report.weekStart !== weekStart) { deniedOwner(new ApiError(404, 'Report scope changed', null)); return; }
        intent = { path: `/collaboration/conversations/${room.id}/messages`, key: crypto.randomUUID(), body: JSON.stringify({ clientMessageId: crypto.randomUUID(), text, fileIds: [], resourceRef: { resourceType: 'WEEKLY_REPORT', resourceId: reportId }, replyToMessageId: null, mentionUserIds: [] }) };
        setPending(intent);
      }
      stage = 'SEND';
      await api(intent.path, { method: 'POST', headers: { 'Idempotency-Key': intent.key }, body: intent.body });
      if (!current(generation)) return;
      setPending(null); setText(''); setNotice('Đã chia sẻ liên kết báo cáo vào nhóm. Người nhận vẫn cần quyền xem báo cáo.'); window.dispatchEvent(new Event('collaboration-updated'));
    } catch (e) {
      if (!current(generation)) return;
      if (stage === 'OWNER') { if (!deniedOwner(e)) setError('Chưa kiểm tra được quyền xem báo cáo. Bạn có thể thử lại.'); }
      else if (e instanceof ApiError && e.status === 401) deniedOwner(e);
      else if (e instanceof ApiError && [400, 403, 404, 422].includes(e.status) && e.errorCode !== 'CSRF_INVALID') {
        setPending(null); setRoom(null); setError('Nhóm không chứa hồ sơ của báo cáo hoặc quyền đã thay đổi. Hãy tải lại nhóm và chọn lại.');
      } else setError('Chưa xác nhận kết quả chia sẻ. Bấm “Thử chia sẻ lại” để kiểm lại cùng lần gửi.');
    } finally { sendingRef.current = false; if (current(generation)) setSending(false); }
  }
  if (!enabled) return null;
  return <section aria-label="Chia sẻ báo cáo vào nhóm" className="stack weekly-report-share">
    <button type="button" className="secondary" disabled={disabled || sending || !!pending} aria-expanded={open} onClick={() => { setOpen(value => !value); setError(''); setNotice(''); }}><Icon name="file" size={16}/>{open ? 'Đóng chia sẻ báo cáo' : 'Chia sẻ báo cáo vào nhóm'}</button>
    {open && <form onSubmit={event => { event.preventDefault(); void share(); }}>
      <p>Chia sẻ liên kết đến bản báo cáo hiện tại. Nội dung và minh chứng vẫn được kiểm quyền khi người nhận mở.</p>
      <fieldset disabled={disabled || sending || !!pending}>
        <label>Nhóm nhận báo cáo<select aria-label="Nhóm nhận báo cáo" value={selected} onChange={event => selectGroup(event.target.value)}>{groups.map(group => <option key={group.id} value={group.id}>{formatGroupTitle({code:group.label})}</option>)}</select></label>
        <button type="button" className="secondary" disabled={groupBusy} onClick={() => void loadGroups()}>Tải lại nhóm nhận báo cáo</button>
        {cursor && <button type="button" className="secondary" disabled={groupBusy} onClick={() => void loadGroups(cursor)}>Xem thêm nhóm nhận báo cáo</button>}
        {!groupBusy && !groups.length && !cursor && <p>Bạn chưa có nhóm trao đổi có quyền truy cập.</p>}
        <label>Lời nhắn kèm báo cáo<textarea value={text} rows={2} onChange={event => setText(event.target.value)} /></label>
        <small>{[...text].length}/4.000 ký tự</small>
      </fieldset>
      {groupBusy || roomBusy ? <p role="status">Đang kiểm tra nhóm trao đổi…</p> : room && !room.capabilities.includes('SEND_TEXT') && !pending ? <p>Nhóm đang ở chế độ chỉ đọc.</p> : null}
      {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
      <button type="submit" disabled={disabled || sending || groupBusy || roomBusy || !room || !pending && (!room.capabilities.includes('SEND_TEXT') || !text.trim() || [...text].length > 4000)}>{sending ? 'Đang chia sẻ…' : pending ? 'Thử chia sẻ lại' : 'Gửi liên kết báo cáo'}</button>
    </form>}
  </section>;
}
