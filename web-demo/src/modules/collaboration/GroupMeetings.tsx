import { shiftedLocalDate } from '../../ui/localDate';
import '../workspace-ui/lumen-seven-day.css';
import { useEffect, useId, useRef, useState } from 'react';
import { api, apiGetWithHeaders, ApiError } from '../../api';
import { Badge, ConfirmAction, Empty, Icon, Loading, Notice } from '../workspace-ui';
import { meetingStateLabel } from './meeting-labels';
import './meetings.css';
import { MeetingRoom } from './MeetingRoom';
import {useNoticeFocus} from '../notifications/useNoticeFocus';
import { forgetMeeting, takeMeetingResume } from './meetingResume';

type Member = { userId: string; displayLabel: string | null };
type Meeting = { id: string; title: string; startsAt: string; endsAt: string; state: string; scheduleVersion: number; version: number; hostUserId: string; capabilities: string[]; owner?: { ownerType: string; ownerId: string } };
type Invitation = { userId: string; role: string; response: string | null; scheduleVersion: number; suggestedStartsAt: string | null; note: string | null };
type Page = { content: Meeting[]; nextCursor: string | null };
type Intent = { path: string; method: string; key: string; body: string; confirmAttendance?: boolean };

function localInput(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function formatMeetingTimeRange(startsAt: string, endsAt: string) {
  const s = new Date(startsAt), e = new Date(endsAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${pad(s.getDate())}/${pad(s.getMonth() + 1)}/${s.getFullYear()}`;
  const t1 = `${pad(s.getHours())}:${pad(s.getMinutes())}`;
  const t2 = `${pad(e.getHours())}:${pad(e.getMinutes())}`;
  return `${t1} – ${t2} · ${day}`;
}
function dateBadgeParts(iso: string) {
  const d = new Date(iso);
  return { day: String(d.getDate()).padStart(2, '0'), month: `Th${d.getMonth() + 1}` };
}

const MAX_DURATION_MINUTES = 480;
const MAX_PARTICIPANTS = 50;
const DURATION_PRESETS = [
  { minutes: 30, label: '30 phút' },
  { minutes: 45, label: '45 phút' },
  { minutes: 60, label: '1 giờ' },
  { minutes: 90, label: '1,5 giờ' },
  { minutes: 120, label: '2 giờ' },
  { minutes: 180, label: '3 giờ' },
  { minutes: 240, label: '4 giờ' },
];
function datePart(localDateTime: string) { return localDateTime.includes('T') ? localDateTime.slice(0, 10) : ''; }
function timePart(localDateTime: string) { return localDateTime.includes('T') ? localDateTime.slice(11, 16) : ''; }
function todayDateStr(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addMinutesLocal(localDateTime: string, minutes: number) {
  const ms = Date.parse(localDateTime);
  if (!Number.isFinite(ms)) return '';
  return localInput(new Date(ms + minutes * 60000).toISOString());
}

function MeetingTimePicker({ start, end, onStartChange, onEndChange }: {
  start: string; end: string; onStartChange: (v: string) => void; onEndChange: (v: string) => void;
}) {
  const day = datePart(start) || todayDateStr(0);
  const startTime = timePart(start) || '09:00';
  const endTime = timePart(end) || '10:00';
  const currentDuration = Math.round((Date.parse(end) - Date.parse(start)) / 60000);
  const safeDuration = Number.isFinite(currentDuration) && currentDuration >= 10 && currentDuration <= MAX_DURATION_MINUTES ? currentDuration : 60;

  const updateStart = (nextDay: string, nextTime: string) => {
    if (!nextDay || !nextTime) return;
    const nextStart = `${nextDay}T${nextTime}`;
    onStartChange(nextStart);
    onEndChange(addMinutesLocal(nextStart, safeDuration));
  };
  const updateEndTime = (nextTime: string) => {
    if (!nextTime) return;
    let nextEnd = `${day}T${nextTime}`;
    if (Date.parse(nextEnd) <= Date.parse(`${day}T${startTime}`)) {
      nextEnd = addMinutesLocal(nextEnd, 24 * 60);
    }
    onEndChange(nextEnd);
  };
  const applyDuration = (minutes: number) => {
    const base = start || `${day}T${startTime}`;
    if (!start) onStartChange(base);
    onEndChange(addMinutesLocal(base, minutes));
  };

  return (
    <div className="mt-schedule-picker">
      <div className="mt-schedule-row">
        <div className="mt-schedule-field">
          <div className="mt-schedule-label-row">
            <label htmlFor="mt-date-input">Ngày họp</label>
            <div className="mt-quick-days">
              <button type="button" className="secondary mt-mini-chip" data-active={day === todayDateStr(0) ? 'true' : 'false'} onClick={() => updateStart(todayDateStr(0), startTime)}>Hôm nay</button>
              <button type="button" className="secondary mt-mini-chip" data-active={day === todayDateStr(1) ? 'true' : 'false'} onClick={() => updateStart(todayDateStr(1), startTime)}>Ngày mai</button>
            </div>
          </div>
          <input id="mt-date-input" type="date" required value={day} onChange={e => updateStart(e.target.value, startTime)} />
        </div>
        <label className="mt-schedule-field">
          <span>Giờ bắt đầu</span>
          <input type="time" required value={startTime} onChange={e => updateStart(day, e.target.value)} />
        </label>
        <label className="mt-schedule-field">
          <span>Giờ kết thúc</span>
          <input type="time" required value={endTime} onChange={e => updateEndTime(e.target.value)} />
        </label>
      </div>
      <div className="mt-duration-bar">
        <span className="mt-duration-label">Thời lượng nhanh:</span>
        <div className="mt-duration-pills">
          {DURATION_PRESETS.map(p => (
            <button
              key={p.minutes}
              type="button"
              className="secondary mt-duration-pill"
              data-active={currentDuration === p.minutes ? 'true' : 'false'}
              onClick={() => applyDuration(p.minutes)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const responseLabel: Record<string, string> = { ACCEPT: 'Tham dự', DECLINE: 'Không tham dự', PROPOSE_TIME: 'Đề nghị giờ khác' };

/** GROUP calendar; media/admission controls are added only when their backend is ready. */
export function GroupMeetings({ userId, groupId, groupTitle, contextId, ownerType = 'GROUP', members, disabled = false, onBusyChange, embedded = false, visible = true }: {
  userId: string; groupId: string; groupTitle?: string; contextId?: string; ownerType?: 'GROUP' | 'SCREENING_CASE' | 'FREELANCE_AGREEMENT' | 'FREELANCE_APPLICATION';
  members: Member[]; disabled?: boolean; onBusyChange?: (busy: boolean) => void; embedded?: boolean; visible?: boolean;
}) {
  const [enabled, setEnabled] = useState<boolean | null>(null), [open, setOpen] = useState(embedded), [lost, setLost] = useState(false), [media, setMedia] = useState(false), [mediaBusy, setMediaBusy] = useState(false);
  const meetingFocus=useNoticeFocus('meeting');
  const [items, setItems] = useState<Meeting[]>([]), [cursor, setCursor] = useState<string | null>(null), [organize, setOrganize] = useState(false);
  const [from, setFrom] = useState(()=>shiftedLocalDate(-1));
  const [until, setUntil] = useState(()=>shiftedLocalDate(30));
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(false), [pending, setPending] = useState<Intent | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Meeting | null>(null), [people, setPeople] = useState<Invitation[]>([]);
  const [resumeMeetingId, setResumeMeetingId] = useState<string | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(false), [title, setTitle] = useState(''), [start, setStart] = useState(''), [end, setEnd] = useState('');
  const [invited, setInvited] = useState<string[]>([userId]), [host, setHost] = useState(userId), [reason, setReason] = useState('');
  const [response, setResponse] = useState('ACCEPT'), [suggested, setSuggested] = useState(''), [note, setNote] = useState('');
  const [cancelReason, setCancelReason] = useState('CHANGE_PLAN'), [decision, setDecision] = useState('');
  const [showCancel, setShowCancel] = useState(false);
  const [showAllPeople, setShowAllPeople] = useState(false);
  const [expandedRosterId, setExpandedRosterId] = useState<string | null>(null);
  const rosterId = useId();
  const rosterCollapsed = expandedRosterId !== selected?.id;
  const [listTab, setListTab] = useState<'active' | 'cancelled'>('active');
  const [rosterNames, setRosterNames] = useState<Record<string, string>>({});
  const [studentNames, setStudentNames] = useState<string[]>([]);
  const live = useRef(false), epoch = useRef(0), reads = useRef(0), locked = useRef(false);
  const busyChanged = useRef(onBusyChange); busyChanged.current = onBusyChange;

  useEffect(() => { busyChanged.current?.(busy || !!pending || mediaBusy || editorDirty); }, [busy, pending, mediaBusy, editorDirty]);
  useEffect(() => () => busyChanged.current?.(false), []);

  useEffect(() => {
    if (ownerType !== 'GROUP' || !groupId) { setRosterNames({}); setStudentNames([]); return; }
    const controller = new AbortController();
    const headers = contextId ? { 'X-Context-Assignment-Id': contextId } : undefined;
    void api<{ members?: Array<{ studentName?: string }>; userNames?: Record<string, string> }>('/t3/groups/' + encodeURIComponent(groupId) + '/members', { headers, signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        if (data?.userNames) setRosterNames(data.userNames);
        setStudentNames((data?.members || []).map(m => m.studentName?.trim() || '').filter(Boolean));
      })
      .catch(() => { /* fallback to displayLabel */ });
    return () => controller.abort();
  }, [groupId, contextId, ownerType]);

  useEffect(() => {
    live.current = true; const generation = ++epoch.current, controller = new AbortController();
    setEnabled(null); setOpen(embedded); setLost(false); setItems([]); setSelected(null); setPeople([]); setCursor(null); setOrganize(false); setPending(null); setError(''); setNotice(''); setBusy(false); setLoading(false); locked.current = false; setEditing(false); setShowCreate(false); setTitle(''); setStart(''); setEnd(''); setInvited([userId]); setHost(userId); setReason(''); setNote(''); setSuggested(''); setDecision('');
    setMedia(false); setMediaBusy(false); setEditorDirty(false); setResumeMeetingId(null);
    void api<{ enabled: boolean; features?: string[] }>('/meetings/status', { signal: controller.signal }).then(value => { if (!controller.signal.aborted && generation === epoch.current) { setEnabled(value.enabled); setMedia(value.features?.includes('MEDIA') || false); } }).catch(() => {
      if (!controller.signal.aborted && generation === epoch.current) setEnabled(false);
    });
    return () => { live.current = false; epoch.current++; reads.current++; controller.abort(); };
  }, [userId, groupId, ownerType, embedded]);

  function current(generation: number) { return live.current && generation === epoch.current; }
  function denied(e: unknown) {
    if (!(e instanceof ApiError) || ![401, 403, 404].includes(e.status) || e.errorCode === 'CSRF_INVALID') return false;
    epoch.current++; reads.current++; locked.current = false; setBusy(false); setLoading(false); setLost(true); setItems([]); setPeople([]); setSelected(null); setCursor(null); setOrganize(false); setPending(null); setEditing(false); setShowCreate(false); setTitle(''); setStart(''); setEnd(''); setReason(''); setNote(''); setSuggested(''); setInvited([]); setDecision(''); setEditorDirty(false); setError('Bạn không còn quyền truy cập lịch họp này.'); return true;
  }
  async function load(before?: string) {
    if (!from || !until || from >= until || Date.parse(until) - Date.parse(from) > 90 * 86400000) { setError('Chọn khoảng thời gian hợp lệ, tối đa 90 ngày.'); return; }
    const generation = epoch.current, request = ++reads.current; setLoading(true);
    try {
      const result = await apiGetWithHeaders<Page>('/meetings?' + new URLSearchParams({ ownerType, ownerId: groupId, from: new Date(from + 'T00:00:00').toISOString(), until: new Date(until + 'T00:00:00').toISOString(), ...(before ? { cursor: before } : {}) }));
      if (!current(generation) || request !== reads.current) return;
      setItems(old => before ? [...new Map([...old, ...result.data.content].map(item => [item.id, item])).values()] : result.data.content);
      setCursor(result.data.nextCursor); setOrganize(result.headers.get('X-Meeting-Organize') === 'true'); setError('');
    } catch (e) { if (!current(generation) || request !== reads.current) return; if (e instanceof ApiError && e.status === 410 && before) { setItems([]); setCursor(null); await load(); } else if (!denied(e)) setError('Chưa tải được lịch họp. Bạn có thể tải lại.'); }
    finally { if (current(generation) && request === reads.current) setLoading(false); }
  }
  useEffect(() => { if (open && enabled) void load(); }, [open, enabled]);
  useEffect(() => {
    if (ownerType !== 'GROUP' || !open || !media || !visible || disabled || busy) return;
    const saved = takeMeetingResume(userId, groupId);
    if (saved) void choose({ id: saved.meetingId }, saved.scheduleVersion);
  }, [ownerType, open, media, visible, disabled, busy, userId, groupId]);
  const latestRefresh = useRef(() => {}); latestRefresh.current = () => { if (open && enabled && !busy && !pending && !mediaBusy && !editorDirty) { void load(); if (selected && selected.id !== resumeMeetingId) void choose(selected); } };
  useEffect(() => { const refresh = () => latestRefresh.current(); window.addEventListener('collaboration-updated', refresh); return () => window.removeEventListener('collaboration-updated', refresh); }, []);

  function rangeChange(value: string, field: 'from' | 'until') { reads.current++; setLoading(false); setItems([]); setCursor(null); setSelected(null); setPeople([]); setEditing(false); setError(''); if (field === 'from') setFrom(value); else setUntil(value); }
  useEffect(()=>{if(enabled&&meetingFocus){setOpen(true);void choose({id:meetingFocus});}},[enabled,meetingFocus]);
  async function choose(item: Pick<Meeting, 'id'>, resumeVersion?: number) {
    if (disabled || locked.current || pending) return; const generation = epoch.current; locked.current = true; setBusy(true); setSelected(null); setPeople([]); setEditing(false); setShowCancel(false); setShowAllPeople(false); setError(''); setNotice('');
    try {
      const [meeting, invitations] = await Promise.all([api<Meeting>('/meetings/' + item.id), api<Invitation[]>('/meetings/' + item.id + '/participants')]);
      if (!current(generation)) return;
      if (resumeVersion !== undefined) {
        if (meeting.owner?.ownerType !== 'GROUP' || meeting.owner.ownerId !== groupId) {
          forgetMeeting(userId, item.id);
          return;
        }
        if (meeting.state === 'OPEN' && meeting.scheduleVersion === resumeVersion && meeting.capabilities.includes('MEDIA_REJOIN')) {
          setResumeMeetingId(meeting.id);
        } else forgetMeeting(userId, item.id);
      } else setResumeMeetingId(null);
      setSelected(meeting); setPeople(invitations); const own = invitations.find(p => p.userId === userId);
      setResponse(own?.response || 'ACCEPT'); setSuggested(own?.suggestedStartsAt ? localInput(own.suggestedStartsAt) : ''); setNote(own?.note || '');
    } catch (e) {
      if (!current(generation)) return;
      if (resumeVersion !== undefined && e instanceof ApiError && [403, 404].includes(e.status)) {
        forgetMeeting(userId, item.id);
        setError('Cuộc họp trước không còn khả dụng. Bạn có thể chọn lịch khác.');
      } else if (!denied(e)) setError('Chưa tải được chi tiết cuộc họp. Hãy chọn lại lịch.');
    }
    finally { if (current(generation)) { locked.current = false; setBusy(false); } }
  }
  async function run(intent: Intent) {
    if (disabled || locked.current) return; const generation = epoch.current; locked.current = true; setBusy(true); setPending(intent); setError(''); setNotice('');
    try {
      const meeting = await api<Meeting>(intent.path, { method: intent.method, headers: { 'Idempotency-Key': intent.key }, body: intent.body });
      if (intent.confirmAttendance) {
        if (!current(generation)) return;
        setPending(null);
        setSelected(old => old?.id === meeting.id && meeting.version >= old.version ? meeting : old);
        setItems(old => old.map(item => item.id === meeting.id && meeting.version >= item.version ? meeting : item));
        setPeople(old => old.map(person => person.userId === userId && person.scheduleVersion === meeting.scheduleVersion
          ? { ...person, response: 'ACCEPT' } : person));
        return;
      }
      if (!current(generation)) return; setPending(null); setSelected(null); setPeople([]); setEditing(false); setShowCreate(false); setTitle(''); setStart(''); setEnd(''); setReason(''); setEditorDirty(false); setNotice('Đã lưu thao tác lịch họp.'); await load();
    } catch (e) {
      if (!current(generation) || denied(e)) return;
      if (e instanceof ApiError && [400, 409, 422].includes(e.status)) {
        setPending(null);
        const detail = intent.confirmAttendance
          ? e.status === 409
            ? 'Cuộc họp vừa thay đổi hoặc đã kết thúc. Kiểm tra trạng thái rồi thử xác nhận lại.'
            : 'Chưa xác nhận được tham dự. Vui lòng thử lại.'
          : e.status === 409
          ? 'Lịch đã thay đổi. Tải lại và chọn phiên bản hiện tại; nội dung bạn nhập vẫn được giữ.'
          : e.errorCode === 'SOURCE_WINDOW_INVALID'
            ? 'Thời gian cuộc họp nằm ngoài khoảng thời gian của học kỳ / đợt thực tập.'
            : e.errorCode === 'INVALID_PERIOD'
              ? 'Thời gian không hợp lệ: giờ bắt đầu phải ở tương lai và thời lượng từ 10 phút đến 8 giờ.'
              : e.errorCode === 'PARTICIPANT_OUT_OF_SCOPE'
                ? 'Có người được mời không thuộc phạm vi nhóm hiện tại.'
                : 'Kiểm tra thời gian, người được mời và thông tin vừa nhập.';
        setError(detail);
      }
      else setError('Chưa xác nhận kết quả thao tác. Dùng “Thử lại thao tác lịch” để gửi lại cùng lần cũ.');
    } finally { if (current(generation)) { locked.current = false; setBusy(false); } }
  }
  function command(path: string, body: object, method = 'POST') { void run({ path, method, key: crypto.randomUUID(), body: JSON.stringify(body) }); }
  function edit() { if (!selected) return; setEditing(true); setShowCreate(true); setTitle(selected.title); setStart(localInput(selected.startsAt)); setEnd(localInput(selected.endsAt)); setHost(selected.hostUserId); setInvited(people.map(p => p.userId)); setReason(''); }
  function editMetadata(item: Meeting) { if (frozen) return; setSelected(item); setPeople([]); setEditing(true); setShowCreate(true); setTitle(item.title); setStart(localInput(item.startsAt)); setEnd(localInput(item.endsAt)); setHost(item.hostUserId); setInvited([item.hostUserId]); setReason(''); setNotice('Chọn lại người được mời cho lịch thay thế. Ghi chú phản hồi riêng không được mở.'); }
  function closeEditor() { setEditing(false); setShowCreate(false); setEditorDirty(false); setTitle(''); setStart(''); setEnd(''); setReason(''); setInvited([userId]); setHost(userId); }

  const frozen = disabled || busy || !!pending || mediaBusy;
  const duration = (Date.parse(end) - Date.parse(start)) / 60000;
  const valid = title.trim().length > 0 && [...title].length <= 160 && Number.isFinite(duration) && duration >= 10 && duration <= MAX_DURATION_MINUTES && Date.parse(start) > Date.now() && invited.length >= 2 && invited.length <= MAX_PARTICIPANTS && invited.includes(host) && invited.every(id => members.some(m => m.userId === id)) && (!editing || reason.trim().length > 0);
  const invalidReason = !title.trim()
    ? 'Nhập tiêu đề cuộc họp.'
    : !start || !end
      ? 'Chọn thời gian bắt đầu và kết thúc.'
      : !(Date.parse(start) > Date.now())
        ? 'Giờ bắt đầu phải ở tương lai (sau thời điểm hiện tại).'
        : !Number.isFinite(duration) || duration < 10 || duration > MAX_DURATION_MINUTES
          ? 'Thời lượng cuộc họp phải từ 10 phút đến 8 giờ.'
          : invited.length < 2
            ? 'Chọn ít nhất 2 người được mời.'
            : invited.length > MAX_PARTICIPANTS
              ? `Tối đa ${MAX_PARTICIPANTS} người được mời.`
              : editing && !reason.trim()
                ? 'Nhập lý do đổi lịch.'
                : '';
  function openCreateForm() {
    setSelected(null);
    setPeople([]);
    setEditing(false);
    setShowCancel(false);
    const defaultStart = new Date(Date.now() + 30 * 60000);
    defaultStart.setSeconds(0, 0);
    const defaultEnd = new Date(defaultStart.getTime() + 60 * 60000);
    setStart(localInput(defaultStart.toISOString()));
    setEnd(localInput(defaultEnd.toISOString()));
    if (allMemberIds.length >= 2) {
      setInvited(allMemberIds);
      if (!allMemberIds.includes(host)) setHost(userId);
    }
    setShowCreate(true);
  }
  const realName = (id: string) => rosterNames[id]?.trim() || members.find(m => m.userId === id)?.displayLabel?.trim() || '';
  const ownInvitation = people.find(person => person.userId === userId);
  const hostName = selected ? realName(selected.hostUserId) : '';
  const showRoster = selected && (selected.hostUserId === userId || selected.capabilities.includes('VIEW_PARTICIPANTS'));
  const showOrganizeActions = organize && (!selected || ownerType !== 'GROUP' || showRoster || editing);
  const isStudentMember = (id: string) => id !== userId && studentNames.length > 0 && studentNames.includes(realName(id));
  const label = (id: string) => {
    const name = realName(id);
    if (id === userId) return name ? `${name} (Bạn)` : 'Bạn';
    return name || `Thành viên #${id.slice(-4).toUpperCase()}`;
  };
  const invitedMembers = members.filter(m => invited.includes(m.userId));
  const nonStudentInvited = invitedMembers.filter(m => !isStudentMember(m.userId));
  const hostCandidates = nonStudentInvited.length > 0 ? nonStudentInvited : invitedMembers;
  useEffect(() => {
    if (hostCandidates.length > 0 && !hostCandidates.some(m => m.userId === host)) {
      setHost(hostCandidates[0].userId);
    }
  }, [invited, studentNames, host]);
  const allMemberIds = members.map(m => m.userId).slice(0, MAX_PARTICIPANTS);
  const allSelected = allMemberIds.length > 0 && allMemberIds.every(id => invited.includes(id));

  const activeItems = items.filter(item => item.state !== 'CANCELLED');
  const cancelledItems = items.filter(item => item.state === 'CANCELLED');
  const visibleItems = listTab === 'cancelled' ? cancelledItems : activeItems;
  const renderMeetingCard = (item: Meeting) => {
    const badge = dateBadgeParts(item.startsAt);
    const isSel = selected?.id === item.id;
    const isCancelled = item.state === 'CANCELLED';
    return (
      <li key={item.id}>
        <button
          type="button"
          className={'secondary meeting-card mt-card ' + (isSel ? 'is-selected ' : '') + (isCancelled ? 'is-cancelled' : '')}
          aria-label={item.title + ' · ' + new Date(item.startsAt).toLocaleString('vi-VN') + ' · ' + meetingStateLabel(item.state)}
          aria-pressed={isSel}
          disabled={frozen || !item.capabilities.includes('READ')}
          onClick={() => { setExpandedRosterId(null); void choose(item); }}
        >
          <span className="mt-date-badge" aria-hidden="true">
            <strong>{badge.day}</strong>
            <small>{badge.month}</small>
          </span>
          <span className="meeting-card-copy mt-card-copy">
            <strong>{item.title}</strong>
            <span>{formatMeetingTimeRange(item.startsAt, item.endsAt)}</span>
          </span>
          <Badge tone={item.state === 'OPEN' ? 'success' : isCancelled ? 'neutral' : 'info'}>
            {meetingStateLabel(item.state)}
          </Badge>
        </button>
        {!item.capabilities.includes('READ') && item.capabilities.includes('RESCHEDULE') && (
          <button type="button" disabled={frozen} onClick={() => editMetadata(item)}>Đổi lịch: {item.title}</button>
        )}
      </li>
    );
  };

  if (!enabled) {
    if (!embedded) return null;
    return enabled === null ? <Loading label="Đang kiểm tra lịch họp…" /> : <Empty title="Lịch họp chưa khả dụng" icon="calendar" />;
  }

  return <section className="panel stack workspace-meetings ux7-lumen-scope mt-shell" aria-label="Lịch họp nhóm">
    <header className="mt-header">
      <div className="mt-header__title">
        <h3>{['SCREENING_CASE','FREELANCE_APPLICATION'].includes(ownerType) ? 'Lịch phỏng vấn' : 'Lịch họp nhóm'}</h3>
        <p>{groupTitle && <><strong>{groupTitle}</strong> · </>}{showOrganizeActions ? 'Xem lịch và tổ chức cuộc họp.' : 'Xem lịch và phản hồi lời mời.'}</p>
      </div>
      <div className="mt-header__actions">
        {showOrganizeActions && open && !lost && (
          <button
            type="button"
            className={showCreate && !editing ? 'secondary mt-create-btn' : 'mt-create-btn'}
            disabled={frozen}
            onClick={() => {
              if (showCreate && !editing) { closeEditor(); }
              else { openCreateForm(); }
            }}
          >
            {showCreate && !editing ? 'Đóng biểu mẫu' : '+ Tạo cuộc họp'}
          </button>
        )}
        {!embedded && (
          <button type="button" className="secondary" disabled={frozen} aria-expanded={open} onClick={() => setOpen(value => !value)}>
            {open ? 'Đóng lịch họp' : 'Mở lịch họp'}
          </button>
        )}
      </div>
    </header>

    {open && <>
      {editorDirty && (
        <Notice tone="warning">
          Bạn còn nội dung lịch họp chưa lưu.{' '}
          <button type="button" className="secondary" disabled={busy || !!pending || mediaBusy} onClick={() => { closeEditor(); setDecision(''); setNote(''); setSuggested(''); setSelected(null); setPeople([]); }}>
            Bỏ nội dung chưa lưu
          </button>
        </Notice>
      )}

      {!showCreate && !selected && (
        <fieldset className="meeting-range mt-toolbar" disabled={frozen || lost}>
          <legend className="mt-sr-only">Khoảng lịch cần xem</legend>
          <label className="mt-date-field">
            <span>Từ ngày</span>
            <input type="date" value={from} onChange={e => rangeChange(e.target.value, 'from')} />
          </label>
          <label className="mt-date-field">
            <span>Đến ngày</span>
            <input type="date" value={until} onChange={e => rangeChange(e.target.value, 'until')} />
          </label>
          <button type="button" className="mt-reload-btn" disabled={loading} onClick={() => { setSelected(null); setPeople([]); void load(); }}>
            Tải lại lịch
          </button>
        </fieldset>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}
      {loading && <Loading label="Đang tải lịch họp…" />}

      {!lost && <>
        {organize && showCreate && !editing && (
          <form
            className="meeting-editor mt-editor-card"
            onChange={() => setEditorDirty(true)}
            onSubmit={e => {
              e.preventDefault(); if (!valid || frozen) return;
              const data = { title, startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), participants: invited.map(id => ({ userId: id, role: id === host ? 'HOST' : 'ATTENDEE' })) };
              command('/meetings', { ...data, owner: { ownerType, ownerId: groupId } });
            }}
          >
            <fieldset disabled={frozen} className="mt-editor-fieldset">
              <div className="mt-editor-head">
                <h4>{['SCREENING_CASE','FREELANCE_APPLICATION'].includes(ownerType) ? 'Đặt lịch phỏng vấn' : 'Tạo cuộc họp nhóm'}</h4>
                <button type="button" className="secondary mt-close-btn" onClick={closeEditor}>Hủy</button>
              </div>

              <label className="mt-field-full">
                <span>Tiêu đề cuộc họp</span>
                <input placeholder="VD: Họp rà soát tiến độ tuần 2" value={title} maxLength={160} required onChange={e => setTitle(e.target.value)} />
              </label>

              <MeetingTimePicker start={start} end={end} onStartChange={setStart} onEndChange={setEnd} />

              <p className="meeting-field-note mt-hint">
                Thời lượng 10 phút – 8 giờ, mời 2–{MAX_PARTICIPANTS} người trong thời hạn học kỳ · Múi giờ {Intl.DateTimeFormat().resolvedOptions().timeZone}.
              </p>

              <div className="mt-invite-block">
                <div className="mt-invite-head">
                  <strong>Người được mời ({invited.length}/{MAX_PARTICIPANTS})</strong>
                  {allMemberIds.length > 1 && (
                    <button
                      type="button"
                      className="secondary mt-select-all"
                      onClick={() => {
                        setEditorDirty(true);
                        if (allSelected) { setInvited([userId]); setHost(userId); }
                        else { setInvited(allMemberIds); if (!allMemberIds.includes(host)) setHost(userId); }
                      }}
                    >
                      {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                  )}
                </div>
                <div className="meeting-members mt-member-grid">
                  {members.map(m => {
                    const checked = invited.includes(m.userId);
                    return (
                      <label key={m.userId} className="mt-member-chip" data-checked={checked ? 'true' : 'false'}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => {
                            const next = e.target.checked ? [...invited, m.userId] : invited.filter(id => id !== m.userId);
                            setInvited(next);
                            if (!next.includes(host) && next.length > 0) setHost(next[0]);
                          }}
                        />
                        <span>{label(m.userId)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="mt-editor-foot">
                <label className="mt-host-field">
                  <span>Người chủ trì</span>
                  <select value={host} onChange={e => setHost(e.target.value)}>
                    {hostCandidates.map(m => (
                      <option key={m.userId} value={m.userId}>{label(m.userId)}</option>
                    ))}
                  </select>
                </label>
                <div className="mt-editor-submit">
                  {invalidReason && <span className="mt-validation-hint">{invalidReason}</span>}
                  <button type="submit" disabled={!valid || loading}>Đặt lịch họp</button>
                  <button type="button" className="secondary" onClick={closeEditor}>Hủy</button>
                </div>
              </div>
            </fieldset>
          </form>
        )}

        {!loading && items.length === 0 && !showCreate && (
          <Empty title="Chưa có lịch họp trong khoảng đã chọn.">
            {organize ? 'Thử đổi khoảng ngày hoặc tạo cuộc họp mới.' : 'Bạn có thể chọn khoảng ngày khác để xem thêm lịch.'}
          </Empty>
        )}

        {items.length > 0 && !selected && !showCreate && (
          <div className="mt-list-col">
            <div className="mt-list-tabs" role="tablist" aria-label="Phân loại lịch họp">
              <button
                type="button"
                role="tab"
                aria-selected={listTab === 'active'}
                className="mt-list-tab"
                data-active={listTab === 'active' ? 'true' : 'false'}
                onClick={() => setListTab('active')}
              >
                Sắp tới và đang hoạt động
                <span className="mt-tab-count">{activeItems.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={listTab === 'cancelled'}
                className="mt-list-tab"
                data-active={listTab === 'cancelled' ? 'true' : 'false'}
                onClick={() => setListTab('cancelled')}
              >
                Đã hủy
                <span className="mt-tab-count">{cancelledItems.length}</span>
              </button>
            </div>

            {visibleItems.length > 0 ? (
              <ul className="meeting-list mt-list">{visibleItems.map(renderMeetingCard)}</ul>
            ) : (
              <p className="mt-empty-sub">
                {listTab === 'cancelled'
                  ? 'Không có cuộc họp nào đã hủy trong khoảng thời gian này.'
                  : 'Không có cuộc họp nào sắp tới hoặc đang diễn ra.'}
              </p>
            )}

            {cursor && <button type="button" className="secondary" disabled={frozen || loading} onClick={() => void load(cursor)}>Xem thêm lịch họp</button>}
          </div>
        )}

        {selected && (
          <section className="stack meeting-detail mt-detail" aria-label="Chi tiết lịch họp">
                {editing ? (
                  <form
                    className="meeting-editor mt-editor-inline"
                    onChange={() => setEditorDirty(true)}
                    onSubmit={e => {
                      e.preventDefault(); if (!valid || frozen) return;
                      const data = { title, startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), participants: invited.map(id => ({ userId: id, role: id === host ? 'HOST' : 'ATTENDEE' })) };
                      command('/meetings/' + selected.id + '/schedule', { ...data, expectedVersion: selected.version, reason }, 'PUT');
                    }}
                  >
                    <fieldset disabled={frozen} className="mt-editor-fieldset mt-editor-fieldset--inline">
                      <div className="mt-editor-head">
                        <h4>Đổi lịch cuộc họp</h4>
                        <button type="button" className="secondary mt-close-btn" onClick={closeEditor}>Quay lại chi tiết</button>
                      </div>

                      <label className="mt-field-full">
                        <span>Tiêu đề cuộc họp</span>
                        <input value={title} maxLength={160} required onChange={e => setTitle(e.target.value)} />
                      </label>

                      <MeetingTimePicker start={start} end={end} onStartChange={setStart} onEndChange={setEnd} />

                      <p className="meeting-field-note mt-hint">
                        Thời lượng 10 phút – 8 giờ, mời 2–{MAX_PARTICIPANTS} người trong thời hạn học kỳ · Múi giờ {Intl.DateTimeFormat().resolvedOptions().timeZone}.
                      </p>

                      <div className="mt-invite-block">
                        <div className="mt-invite-head">
                          <strong>Người được mời ({invited.length}/{MAX_PARTICIPANTS})</strong>
                          {allMemberIds.length > 1 && (
                            <button
                              type="button"
                              className="secondary mt-select-all"
                              onClick={() => {
                                setEditorDirty(true);
                                if (allSelected) { setInvited([userId]); setHost(userId); }
                                else { setInvited(allMemberIds); if (!allMemberIds.includes(host)) setHost(userId); }
                              }}
                            >
                              {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                            </button>
                          )}
                        </div>
                        <div className="meeting-members mt-member-grid">
                          {members.map(m => {
                            const checked = invited.includes(m.userId);
                            return (
                              <label key={m.userId} className="mt-member-chip" data-checked={checked ? 'true' : 'false'}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={e => {
                                    const next = e.target.checked ? [...invited, m.userId] : invited.filter(id => id !== m.userId);
                                    setInvited(next);
                                    if (!next.includes(host) && next.length > 0) setHost(next[0]);
                                  }}
                                />
                                <span>{label(m.userId)}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <label className="mt-field-full">
                        <span>Lý do đổi lịch</span>
                        <textarea required maxLength={500} placeholder="Nhập lý do thay đổi lịch họp…" value={reason} onChange={e => setReason(e.target.value)} />
                      </label>

                      <div className="mt-editor-foot">
                        <label className="mt-host-field">
                          <span>Người chủ trì</span>
                          <select value={host} onChange={e => setHost(e.target.value)}>
                            {hostCandidates.map(m => (
                              <option key={m.userId} value={m.userId}>{label(m.userId)}</option>
                            ))}
                          </select>
                        </label>
                        <div className="mt-editor-submit">
                          {invalidReason && <span className="mt-validation-hint">{invalidReason}</span>}
                          <button type="submit" disabled={!valid || loading}>Lưu lịch thay thế</button>
                          <button type="button" className="secondary" onClick={closeEditor}>Hủy</button>
                        </div>
                      </div>
                    </fieldset>
                  </form>
                ) : (
                  <>
                <div className="mt-detail-head">
                  <div className="mt-detail-head__left">
                    <button
                      type="button"
                      className="secondary mt-back-btn"
                      disabled={frozen}
                      onClick={() => { setSelected(null); setPeople([]); setEditing(false); setShowCancel(false); }}
                    >
                      Quay lại danh sách
                    </button>
                    <div>
                      <h5>{selected.title}</h5>
                      <p className="mt-detail-time">
                        {formatMeetingTimeRange(selected.startsAt, selected.endsAt)} · {Math.round((Date.parse(selected.endsAt) - Date.parse(selected.startsAt)) / 60000)} phút
                      </p>
                    </div>
                  </div>
                  {(!media || !selected.capabilities.includes('READ')) && <div className="mt-detail-head__right">
                    <Badge tone={selected.state === 'OPEN' ? 'success' : selected.state === 'CANCELLED' ? 'neutral' : 'info'}>
                      {meetingStateLabel(selected.state)}
                    </Badge>
                  </div>}
                </div>

                {(selected.capabilities.includes('RESCHEDULE') || selected.capabilities.includes('CANCEL')) && (
                  <div className="mt-detail-actions">
                    {selected.capabilities.includes('RESCHEDULE') && (
                      <button type="button" className="secondary" disabled={frozen} onClick={() => { setShowCancel(false); edit(); }}>Đổi lịch cuộc họp</button>
                    )}
                    {selected.capabilities.includes('CANCEL') && (
                      <button type="button" className="secondary mt-cancel-toggle" disabled={frozen} onClick={() => setShowCancel(v => !v)}>
                        {showCancel ? 'Đóng hủy lịch' : 'Hủy cuộc họp'}
                      </button>
                    )}
                  </div>
                )}

                {selected.capabilities.includes('CANCEL') && showCancel && (
                  <form className="mt-cancel-panel" onChange={() => setEditorDirty(true)} onSubmit={e => { e.preventDefault(); }}>
                    <fieldset disabled={frozen}>
                      <legend>Hủy cuộc họp</legend>
                      <div className="mt-time-grid">
                        <label>Lý do hủy
                          <select value={cancelReason} onChange={e => setCancelReason(e.target.value)}>
                            <option value="CHANGE_PLAN">Thay đổi kế hoạch</option>
                            <option value="PARTICIPANT_UNAVAILABLE">Người tham dự không thể tham gia</option>
                            <option value="OTHER">Lý do khác theo căn cứ</option>
                          </select>
                        </label>
                        <label>Căn cứ hủy<input placeholder="VD: Đổi sang tuần sau" value={decision} maxLength={120} required onChange={e => setDecision(e.target.value)} /></label>
                      </div>
                      <div className="mt-detail-actions">
                        <ConfirmAction
                          disabled={frozen || !/^[A-Z0-9_]{3,64}$/.test(cancelReason) || !decision.trim()}
                          danger
                          title="Hủy lịch họp này?"
                          description="Lời mời của lịch này sẽ không còn hiệu lực. Người được mời sẽ nhận thông báo thay đổi."
                          confirmText="Xác nhận hủy lịch"
                          onConfirm={() => command('/meetings/' + selected.id + '/cancel', { expectedVersion: selected.version, reasonCode: cancelReason, decisionRef: decision })}
                        >
                          Xác nhận hủy lịch
                        </ConfirmAction>
                        <button type="button" className="secondary" onClick={() => setShowCancel(false)}>Thôi</button>
                      </div>
                    </fieldset>
                  </form>
                )}
                {!media && selected.state === 'OPEN' && selected.capabilities.includes('READ') && (
                  <Notice tone="warning">Phòng đang mở nhưng kết nối gọi video chưa khả dụng. Hãy tải lại trang để kiểm tra lại.</Notice>
                )}
                {media && selected.capabilities.includes('READ') && (
                  <MeetingRoom
                    key={selected.id}
                    initial={selected}
                    title={selected.title}
                    visible={visible}
                    showParticipantNames={ownerType === 'GROUP' || ownerType === 'SCREENING_CASE'}
                    groupId={ownerType === 'GROUP' ? groupId : undefined}
                    autoResume={selected.id === resumeMeetingId}
                    userId={userId}
                    members={members.filter(m => people.some(p => p.userId === m.userId)).map(m => ({ ...m, displayLabel: realName(m.userId) || m.displayLabel }))}
                    disabled={disabled || busy || !!pending}
                    onBusyChange={setMediaBusy}
                    onDenied={denied}
                    onConfirmAttendance={selected.capabilities.includes('CONFIRM_ATTENDANCE') ? () => {
                      void run({
                        path: '/meetings/' + selected.id + '/rsvp', method: 'POST',
                        key: crypto.randomUUID(), confirmAttendance: true,
                        body: JSON.stringify({ expectedVersion: selected.version, response: 'ACCEPT', suggestedStartsAt: null, note: null }),
                      });
                    } : undefined}
                    onMeetingChange={value => {
                      setSelected(old => old?.id === value.id && value.version >= old.version ? { ...old, ...value, capabilities: value.capabilities || old.capabilities } : old);
                      setItems(old => old.map(item => item.id === value.id && value.version >= item.version ? { ...item, ...value, capabilities: value.capabilities || item.capabilities } : item));
                    }}
                  />
                )}

                {showRoster ? <div className="mt-people-block">
                  <div className="mt-people-head">
                    <strong>Người tham dự ({people.length})</strong>
                    <div className="mt-people-head-actions">
                      {people.length > 4 && (() => {
                        const accepted = people.filter(p => p.role === 'HOST' || p.response === 'ACCEPT').length;
                        const declined = people.filter(p => p.role !== 'HOST' && p.response === 'DECLINE').length;
                        const waiting = people.length - accepted - declined;
                        return (
                          <div className="mt-people-summary">
                            <span data-tone="accept">Tham dự: {accepted}</span>
                            {waiting > 0 && <span data-tone="pending">Chưa phản hồi: {waiting}</span>}
                            {declined > 0 && <span data-tone="decline">Không tham dự: {declined}</span>}
                          </div>
                        );
                      })()}
                      <button type="button" className="secondary mt-people-collapse" aria-expanded={!rosterCollapsed} aria-controls={rosterId}
                        aria-label={rosterCollapsed ? 'Mở rộng danh sách người tham dự' : 'Thu gọn danh sách người tham dự'}
                        onClick={() => setExpandedRosterId(rosterCollapsed ? selected.id : null)}>
                        {rosterCollapsed ? 'Mở rộng' : 'Thu gọn'}
                        <Icon name="chevron-down" size={15} />
                      </button>
                    </div>
                  </div>
                  <div id={rosterId} className="mt-people-content" hidden={rosterCollapsed}>
                    <ul className={'meeting-people mt-people-list' + (showAllPeople ? ' is-expanded' : '')}>
                      {(showAllPeople ? people : people.slice(0, 8)).map(p => (
                        <li key={p.userId} data-response={p.role === 'HOST' ? 'ACCEPT' : (p.response || 'PENDING')}>
                          <span className="mt-person-name">{label(p.userId)}</span>
                          <span className="mt-person-meta">
                            {p.role === 'HOST'
                              ? 'Chủ trì'
                              : `Người dự · ${p.response ? responseLabel[p.response] : 'Chưa phản hồi'}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {people.length > 8 && (
                      <button type="button" className="secondary mt-people-toggle" onClick={() => setShowAllPeople(v => !v)}>
                        {showAllPeople ? 'Hiện 8 người đầu' : `Xem tất cả ${people.length} người tham dự`}
                      </button>
                    )}
                  </div>
                </div> : <dl className="mt-invitation-summary" aria-label="Thông tin lời mời">
                  {hostName && <div><dt>Chủ trì</dt><dd>{hostName}</dd></div>}
                  {ownInvitation && <div><dt>Phản hồi của bạn</dt><dd>{ownInvitation.response ? responseLabel[ownInvitation.response] : 'Chưa phản hồi'}</dd></div>}
                </dl>}

                {selected.capabilities.includes('RSVP') && selected.hostUserId !== userId && (
                  <form className="mt-rsvp-form" onChange={() => setEditorDirty(true)} onSubmit={e => {
                    e.preventDefault();
                    if (!frozen) command('/meetings/' + selected.id + '/rsvp', { expectedVersion: selected.version, response, suggestedStartsAt: response === 'PROPOSE_TIME' ? new Date(suggested).toISOString() : null, note: note.trim() || null });
                  }}>
                    <fieldset disabled={frozen}>
                      <legend>Phản hồi tham dự</legend>
                      <label>Phản hồi
                        <select aria-label="Phản hồi" value={response} onChange={e => setResponse(e.target.value)}>
                          <option value="ACCEPT">Tham dự</option>
                          <option value="DECLINE">Không tham dự</option>
                          <option value="PROPOSE_TIME">Đề nghị giờ khác</option>
                        </select>
                      </label>
                      {response === 'PROPOSE_TIME' && <label>Giờ đề nghị<input type="datetime-local" required value={suggested} onChange={e => setSuggested(e.target.value)} /></label>}
                      <label>Ghi chú phản hồi<textarea aria-label="Ghi chú phản hồi" maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>
                      <p className="mt-hint">Đề nghị giờ khác chưa thay đổi lịch chính thức.</p>
                      <button type="submit" disabled={response === 'PROPOSE_TIME' && (!suggested || Date.parse(suggested) <= Date.now())}>Gửi phản hồi tham dự</button>
                    </fieldset>
                  </form>
                )}

                  </>
                )}
          </section>
        )}
      </>}
      {pending && <button type="button" disabled={busy} onClick={() => void run(pending)}>Thử lại thao tác lịch</button>}
    </>}
  </section>;
}
