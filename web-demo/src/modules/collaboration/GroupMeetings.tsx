import { shiftedLocalDate } from '../../ui/localDate';
import '../workspace-ui/lumen-seven-day.css';
import { useEffect, useRef, useState } from 'react';
import { api, apiGetWithHeaders, ApiError } from '../../api';
import {Badge,ConfirmAction,DateFacts,Empty,Icon,Loading,Notice,SectionTitle} from '../workspace-ui';
import {meetingStateLabel} from './meeting-labels';
import './meetings.css';
import { MeetingRoom } from './MeetingRoom';
import {useNoticeFocus} from '../notifications/useNoticeFocus';

type Member = { userId: string; displayLabel: string | null };
type Meeting = { id: string; title: string; startsAt: string; endsAt: string; state: string; scheduleVersion: number; version: number; hostUserId: string; capabilities: string[] };
type Invitation = { userId: string; role: string; response: string | null; scheduleVersion: number; suggestedStartsAt: string | null; note: string | null };
type Page = { content: Meeting[]; nextCursor: string | null };
type Intent = { path: string; method: string; key: string; body: string };
function localInput(iso: string) { const date = new Date(iso); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
const responseLabel: Record<string, string> = { ACCEPT: 'Tham dự', DECLINE: 'Không tham dự', PROPOSE_TIME: 'Đề nghị giờ khác' };

/** GROUP calendar; media/admission controls are added only when their backend is ready. */
export function GroupMeetings({ userId, groupId, ownerType = 'GROUP', members, disabled = false, onBusyChange, embedded = false }: { userId: string; groupId: string; ownerType?: 'GROUP' | 'SCREENING_CASE' | 'FREELANCE_AGREEMENT'; members: Member[]; disabled?: boolean; onBusyChange?: (busy: boolean) => void; embedded?: boolean }) {
  const meetingFocus=useNoticeFocus('meeting');
  const [enabled, setEnabled] = useState(false), [open, setOpen] = useState(embedded), [lost, setLost] = useState(false), [media, setMedia] = useState(false), [mediaBusy, setMediaBusy] = useState(false);
  const [items, setItems] = useState<Meeting[]>([]), [cursor, setCursor] = useState<string | null>(null), [organize, setOrganize] = useState(false);
  const [from, setFrom] = useState(()=>shiftedLocalDate(-1));
  const [until, setUntil] = useState(()=>shiftedLocalDate(30));
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(false), [pending, setPending] = useState<Intent | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Meeting | null>(null), [people, setPeople] = useState<Invitation[]>([]);
  const [editorDirty,setEditorDirty]=useState(false);
  const [editing, setEditing] = useState(false), [title, setTitle] = useState(''), [start, setStart] = useState(''), [end, setEnd] = useState('');
  const [invited, setInvited] = useState<string[]>([userId]), [host, setHost] = useState(userId), [reason, setReason] = useState('');
  const [response, setResponse] = useState('ACCEPT'), [suggested, setSuggested] = useState(''), [note, setNote] = useState('');
  const [cancelReason, setCancelReason] = useState('CHANGE_PLAN'), [decision, setDecision] = useState('');
  const live = useRef(false), epoch = useRef(0), reads = useRef(0), locked = useRef(false);
  const busyChanged = useRef(onBusyChange); busyChanged.current = onBusyChange;
  useEffect(() => { busyChanged.current?.(busy || !!pending || mediaBusy || editorDirty); }, [busy, pending, mediaBusy,editorDirty]);
  useEffect(() => () => busyChanged.current?.(false), []);
  useEffect(() => {
    live.current = true; const generation = ++epoch.current, controller = new AbortController();
    setEnabled(false); setOpen(embedded); setLost(false); setItems([]); setSelected(null); setPeople([]); setCursor(null); setOrganize(false); setPending(null); setError(''); setNotice(''); setBusy(false); setLoading(false); locked.current = false; setEditing(false); setTitle(''); setStart(''); setEnd(''); setInvited([userId]); setHost(userId); setReason(''); setNote(''); setSuggested(''); setDecision('');
    setMedia(false);setMediaBusy(false);setEditorDirty(false);
    void api<{ enabled: boolean; features?: string[] }>('/meetings/status', { signal: controller.signal }).then(value => { if (!controller.signal.aborted && generation === epoch.current) {setEnabled(value.enabled);setMedia(value.features?.includes('MEDIA') || false);} }).catch(() => {});
    return () => { live.current = false; epoch.current++; reads.current++; controller.abort(); };
  }, [userId, groupId, ownerType, embedded]);
  function current(generation: number) { return live.current && generation === epoch.current; }
  function denied(e: unknown) {
    if (!(e instanceof ApiError) || ![401, 403, 404].includes(e.status) || e.errorCode === 'CSRF_INVALID') return false;
    epoch.current++; reads.current++; locked.current = false; setBusy(false); setLoading(false); setLost(true); setItems([]); setPeople([]); setSelected(null); setCursor(null); setOrganize(false); setPending(null); setEditing(false); setTitle(''); setStart(''); setEnd(''); setReason(''); setNote(''); setSuggested(''); setInvited([]); setDecision('');setEditorDirty(false); setError('Bạn không còn quyền truy cập lịch họp này.'); return true;
  }
  async function load(before?: string) {
    if (!from || !until || from >= until || Date.parse(until) - Date.parse(from) > 90 * 86400000) { setError('Chọn khoảng thời gian hợp lệ, tối đa 90 ngày.'); return; }
    const generation = epoch.current, request = ++reads.current; setLoading(true);
    try {
      const result = await apiGetWithHeaders<Page>('/meetings?' + new URLSearchParams({ ownerType, ownerId: groupId, from: new Date(from + 'T00:00:00').toISOString(), until: new Date(until + 'T00:00:00').toISOString(), ...(before ? { cursor: before } : {}) }));
      if (!current(generation) || request !== reads.current) return;
      setItems(old => before ? [...new Map([...old, ...result.data.content].map(item => [item.id, item])).values()] : result.data.content); setCursor(result.data.nextCursor); setOrganize(result.headers.get('X-Meeting-Organize') === 'true'); setError('');
    } catch (e) { if (!current(generation) || request !== reads.current) return; if (e instanceof ApiError && e.status === 410 && before) { setItems([]); setCursor(null); await load(); } else if (!denied(e)) setError('Chưa tải được lịch họp. Bạn có thể tải lại.'); }
    finally { if (current(generation) && request === reads.current) setLoading(false); }
  }
  useEffect(() => { if (open && enabled) void load(); }, [open, enabled]);
  const latestRefresh=useRef(()=>{});latestRefresh.current=()=>{if(open&&enabled&&!busy&&!pending&&!mediaBusy&&!editorDirty){void load();if(selected)void choose(selected);}};
  useEffect(()=>{const refresh=()=>latestRefresh.current();window.addEventListener('collaboration-updated',refresh);return()=>window.removeEventListener('collaboration-updated',refresh);},[]);
  function rangeChange(value: string, field: 'from' | 'until') { reads.current++; setLoading(false); setItems([]); setCursor(null); setSelected(null); setPeople([]); setEditing(false); setError(''); if (field === 'from') setFrom(value); else setUntil(value); }
  useEffect(()=>{if(enabled&&meetingFocus){setOpen(true);void choose({id:meetingFocus});}},[enabled,meetingFocus]);
  async function choose(item: Pick<Meeting,'id'>) {
    if (disabled || locked.current || pending) return; const generation = epoch.current; locked.current = true; setBusy(true); setSelected(null); setPeople([]); setEditing(false); setError(''); setNotice('');
    try {
      const [meeting, invitations] = await Promise.all([api<Meeting>('/meetings/' + item.id), api<Invitation[]>('/meetings/' + item.id + '/participants')]);
      if (!current(generation)) return; setSelected(meeting); setPeople(invitations); const own = invitations.find(p => p.userId === userId);
      setResponse(own?.response || 'ACCEPT'); setSuggested(own?.suggestedStartsAt ? localInput(own.suggestedStartsAt) : ''); setNote(own?.note || '');
    } catch (e) { if (current(generation) && !denied(e)) setError('Chưa tải được chi tiết cuộc họp. Hãy chọn lại lịch.'); }
    finally { if (current(generation)) { locked.current = false; setBusy(false); } }
  }
  async function run(intent: Intent) {
    if (disabled || locked.current) return; const generation = epoch.current; locked.current = true; setBusy(true); setPending(intent); setError(''); setNotice('');
    try {
      await api(intent.path, { method: intent.method, headers: { 'Idempotency-Key': intent.key }, body: intent.body });
      if (!current(generation)) return; setPending(null); setSelected(null); setPeople([]); setEditing(false); setTitle(''); setStart(''); setEnd(''); setReason('');setEditorDirty(false); setNotice('Đã lưu thao tác lịch họp.'); await load();
    } catch (e) {
      if (!current(generation) || denied(e)) return;
      if (e instanceof ApiError && [400, 409, 422].includes(e.status)) { setPending(null); setError(e.status === 409 ? 'Lịch đã thay đổi. Tải lại và chọn phiên bản hiện tại; nội dung bạn nhập vẫn được giữ.' : 'Kiểm tra thời gian, người được mời và thông tin vừa nhập.'); }
      else setError('Chưa xác nhận kết quả thao tác. Dùng “Thử lại thao tác lịch” để gửi lại cùng lần cũ.');
    } finally { if (current(generation)) { locked.current = false; setBusy(false); } }
  }
  function command(path: string, body: object, method = 'POST') { void run({ path, method, key: crypto.randomUUID(), body: JSON.stringify(body) }); }
  function edit() { if (!selected) return; setEditing(true); setTitle(selected.title); setStart(localInput(selected.startsAt)); setEnd(localInput(selected.endsAt)); setHost(selected.hostUserId); setInvited(people.map(p => p.userId)); setReason(''); }
  function editMetadata(item: Meeting) { if (frozen) return; setSelected(item); setPeople([]); setEditing(true); setTitle(item.title); setStart(localInput(item.startsAt)); setEnd(localInput(item.endsAt)); setHost(item.hostUserId); setInvited([item.hostUserId]); setReason(''); setNotice('Chọn lại người được mời cho lịch thay thế. Ghi chú phản hồi riêng không được mở.'); }
  const frozen = disabled || busy || !!pending || mediaBusy;
  const duration = (Date.parse(end) - Date.parse(start)) / 60000;
  const valid = title.trim().length > 0 && [...title].length <= 160 && Number.isFinite(duration) && duration >= 10 && duration <= 120 && Date.parse(start) > Date.now() && invited.length >= 2 && invited.length <= 20 && invited.includes(host) && invited.every(id => members.some(m => m.userId === id)) && (!editing || reason.trim().length > 0);
  const label = (id: string) => id === userId ? 'Bạn' : members.find(m => m.userId === id)?.displayLabel || 'Thành viên';
  if (!enabled) return null;
  return <section className="panel stack workspace-meetings ux7-lumen-scope" aria-label="Lịch họp nhóm">
    <SectionTitle title={ownerType === 'SCREENING_CASE' ? 'Lịch phỏng vấn' : 'Lịch họp nhóm'} icon="calendar" description="Xem lịch, phản hồi lời mời và tham gia cuộc họp trong phạm vi được cấp quyền."/><button className="secondary" disabled={frozen} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Đóng lịch họp' : 'Mở lịch họp'}</button>
    {open && <>{editorDirty&&<Notice tone="warning">Bạn còn nội dung lịch họp chưa lưu. <button className="secondary" disabled={busy||!!pending||mediaBusy} onClick={()=>{setEditorDirty(false);setEditing(false);setTitle('');setStart('');setEnd('');setReason('');setDecision('');setNote('');setSuggested('');setSelected(null);setPeople([]);setInvited([userId]);setHost(userId);}}>Bỏ nội dung lịch chưa lưu</button></Notice>}<fieldset className="meeting-range" disabled={frozen || lost}><legend>Khoảng lịch cần xem</legend><label>Từ ngày<input type="date" value={from} onChange={e => rangeChange(e.target.value, 'from')} /></label><label>Đến ngày<input type="date" value={until} onChange={e => rangeChange(e.target.value, 'until')} /></label><button disabled={loading} onClick={() => { setSelected(null); setPeople([]); void load(); }}>Tải lại lịch họp</button></fieldset>
      {error && <Notice tone="danger">{error}</Notice>}{notice && <Notice tone="success">{notice}</Notice>}{loading && <Loading label="Đang tải lịch họp…"/>}
      {!lost && <>{!loading && items.length === 0 && <Empty title="Chưa có lịch họp trong khoảng đã chọn." icon="calendar">Thử đổi khoảng ngày hoặc tạo lịch mới nếu bạn được phân công tổ chức.</Empty>}
        <ul className="meeting-list">{items.map(item => <li key={item.id}><button className={"secondary meeting-card "+(selected?.id===item.id?"is-selected":"")} aria-label={item.title+' · '+new Date(item.startsAt).toLocaleString('vi-VN')+' · '+meetingStateLabel(item.state)} aria-pressed={selected?.id===item.id} disabled={frozen || !item.capabilities.includes('READ')} onClick={() => void choose(item)}><span className="meeting-card-icon"><Icon name="calendar" size={22}/></span><span className="meeting-card-copy"><strong>{item.title}</strong><span>{new Date(item.startsAt).toLocaleString('vi-VN')}</span></span><Badge tone={item.state==='OPEN'?'success':item.state==='CANCELLED'?'neutral':'info'}>{meetingStateLabel(item.state)}</Badge></button>{!item.capabilities.includes('READ') && item.capabilities.includes('RESCHEDULE') && <button disabled={frozen} onClick={() => editMetadata(item)}>Đổi lịch: {item.title}</button>}</li>)}</ul>
        {cursor && <button className="secondary" disabled={frozen || loading} onClick={() => void load(cursor)}>Xem thêm lịch họp</button>}
        {selected && <section className="stack meeting-detail" aria-label="Chi tiết lịch họp"><h5>{selected.title}</h5><DateFacts items={[{label:"Bắt đầu",value:selected.startsAt},{label:"Kết thúc",value:selected.endsAt}]}/>
          <ul className="meeting-people">{people.map(p => <li key={p.userId}>{label(p.userId)} · {p.role === 'HOST' ? 'Chủ trì' : 'Người dự'} · {p.response ? responseLabel[p.response] : 'Chưa phản hồi'}</li>)}</ul>
          {media && selected.capabilities.includes('READ') && <MeetingRoom key={selected.id} initial={selected} userId={userId} members={members.filter(m => people.some(p => p.userId === m.userId))} disabled={disabled || busy || !!pending} onBusyChange={setMediaBusy} onDenied={denied} onMeetingChange={value => {setSelected(old => old?.id === value.id && value.version >= old.version ? { ...old, ...value, capabilities: value.capabilities || old.capabilities } : old);setItems(old=>old.map(item=>item.id===value.id&&value.version>=item.version?{...item,...value,capabilities:value.capabilities||item.capabilities}:item));}} />}
          {selected.capabilities.includes('RSVP') && <form onChange={()=>setEditorDirty(true)} onSubmit={e => { e.preventDefault(); if (!frozen) command('/meetings/' + selected.id + '/rsvp', { expectedVersion: selected.version, response, suggestedStartsAt: response === 'PROPOSE_TIME' ? new Date(suggested).toISOString() : null, note: note.trim() || null }); }}><fieldset disabled={frozen}><legend>Phản hồi tham dự</legend><label>Phản hồi<select aria-label="Phản hồi" value={response} onChange={e => setResponse(e.target.value)}><option value="ACCEPT">Tham dự</option><option value="DECLINE">Không tham dự</option><option value="PROPOSE_TIME">Đề nghị giờ khác</option></select></label>
            {response === 'PROPOSE_TIME' && <label>Giờ đề nghị<input type="datetime-local" required value={suggested} onChange={e => setSuggested(e.target.value)} /></label>}<label>Ghi chú phản hồi<textarea aria-label="Ghi chú phản hồi" maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label><p>Đề nghị giờ khác chưa thay đổi lịch chính thức.</p><button disabled={response === 'PROPOSE_TIME' && (!suggested || Date.parse(suggested) <= Date.now())}>Gửi phản hồi tham dự</button></fieldset></form>}
          {selected.capabilities.includes('RESCHEDULE') && <button disabled={frozen} onClick={edit}>Đổi lịch cuộc họp</button>}
          {selected.capabilities.includes('CANCEL') && <details className="meeting-cancel"><summary aria-disabled={frozen} onClick={e=>{if(frozen)e.preventDefault();}}>Hủy cuộc họp</summary><form onChange={()=>setEditorDirty(true)} onSubmit={e => { e.preventDefault(); }}><fieldset disabled={frozen}><legend>Hủy cuộc họp</legend><label>Lý do hủy<select value={cancelReason} onChange={e=>setCancelReason(e.target.value)}><option value="CHANGE_PLAN">Thay đổi kế hoạch</option><option value="PARTICIPANT_UNAVAILABLE">Người tham dự không thể tham gia</option><option value="OTHER">Lý do khác theo căn cứ</option></select></label><label>Căn cứ hủy<input value={decision} maxLength={120} required onChange={e => setDecision(e.target.value)} /></label><ConfirmAction disabled={frozen||!/^[A-Z0-9_]{3,64}$/.test(cancelReason)||!decision.trim()} danger title="Hủy lịch họp này?" description="Lời mời của lịch này sẽ không còn hiệu lực. Người được mời sẽ nhận thông báo thay đổi." confirmText="Xác nhận hủy lịch" onConfirm={()=>command('/meetings/'+selected.id+'/cancel',{expectedVersion:selected.version,reasonCode:cancelReason,decisionRef:decision})}>Hủy lịch họp</ConfirmAction></fieldset></form></details>}
        </section>}
        {organize && <details className="meeting-create" open={editing||items.length===0||undefined}><summary aria-disabled={frozen} onClick={e=>{if(frozen)e.preventDefault();}}><Icon name="plus" size={17}/>{editing?'Thông tin lịch thay thế':ownerType==='SCREENING_CASE'?'Đặt lịch phỏng vấn':'Tạo cuộc họp nhóm'}</summary><form className="meeting-editor" onChange={()=>setEditorDirty(true)} onSubmit={e => { e.preventDefault(); if (!valid || frozen) return; const data = { title, startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), participants: invited.map(id => ({ userId: id, role: id === host ? 'HOST' : 'ATTENDEE' })) }; if (editing && selected) command('/meetings/' + selected.id + '/schedule', { ...data, expectedVersion: selected.version, reason }, 'PUT'); else command('/meetings', { ...data, owner: { ownerType, ownerId: groupId } }); }}><fieldset disabled={frozen}><legend>{editing ? 'Thông tin lịch thay thế' : ownerType==='SCREENING_CASE'?'Đặt lịch phỏng vấn':'Tạo cuộc họp nhóm'}</legend>
          <label>Tiêu đề cuộc họp<input value={title} maxLength={160} required onChange={e => setTitle(e.target.value)} /></label><label>Bắt đầu<input type="datetime-local" required value={start} onChange={e => setStart(e.target.value)} /></label><label>Kết thúc<input type="datetime-local" required value={end} onChange={e => setEnd(e.target.value)} /></label><p className="meeting-field-note">Cuộc họp kéo dài 10–120 phút, mời 2–20 người và nằm trong thời hạn của hồ sơ nguồn. Giờ hiển thị theo múi giờ thiết bị ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
          <fieldset className="meeting-members"><legend>Người được mời ({invited.length}/20)</legend>{members.map(m => <label key={m.userId}><input type="checkbox" checked={invited.includes(m.userId)} onChange={e => setInvited(old => e.target.checked ? [...old, m.userId] : old.filter(id => id !== m.userId))} />{label(m.userId)}</label>)}</fieldset>
          <label>Chủ trì<select value={host} onChange={e => setHost(e.target.value)}>{members.filter(m => invited.includes(m.userId)).map(m => <option key={m.userId} value={m.userId}>{label(m.userId)}</option>)}</select></label>
          {editing && <label>Lý do đổi lịch<textarea required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>}<button disabled={!valid || loading}>{editing ? 'Lưu lịch thay thế' : 'Đặt lịch họp'}</button>{editing && <button type="button" className="secondary" onClick={() => {setEditing(false);setEditorDirty(false);setTitle('');setStart('');setEnd('');setReason('');}}>Bỏ đổi lịch</button>}
        </fieldset></form></details>}
      </>}{pending && <button disabled={busy} onClick={() => void run(pending)}>Thử lại thao tác lịch</button>}
    </>}
  </section>;
}
