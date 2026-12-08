import { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, ConnectionState } from 'livekit-client';
import { api, ApiError } from '../../api';
import './meetings.css';
import {Badge,ConfirmAction,Icon,Notice,SectionTitle} from '../workspace-ui';
import {admissionLabel,meetingStateLabel} from './meeting-labels';

type Meeting = { id: string; state: string; scheduleVersion: number; version: number; hostUserId: string; capabilities?: string[]; mediaEnforcement?: string; mediaDesiredState?: string };
type Admission = { id: string; userId: string; state: string; version: number; expiresAt: string };
type Credential = { serverUrl: string; accessToken: string; expiresAt: string; participantIdentity: string };
type Operation = { id: string; state: string };
type Intent = { kind: string; path: string; key: string; body: string };
function MediaTrack({ track, own }: { track: Track; own: boolean }) {
  const element = useRef<HTMLMediaElement>(null);
  useEffect(() => { const node = element.current; if (!node) return; track.attach(node); return () => { track.detach(node); }; }, [track]);
  return track.kind === Track.Kind.Video ? <video className="meeting-media-track" ref={element as React.RefObject<HTMLVideoElement>} autoPlay playsInline muted={own} /> : <audio ref={element as React.RefObject<HTMLAudioElement>} autoPlay />;
}

/** Tokens exist only in memory during connect, and are never put into URLs/storage/logs. */
export function MeetingRoom({ initial, userId, members, disabled, onBusyChange, onDenied, onMeetingChange }: { initial: Meeting; userId: string; members: {userId: string; displayLabel: string | null}[]; disabled: boolean; onBusyChange: (busy: boolean) => void; onDenied?: (error: unknown) => void; onMeetingChange?: (meeting: Meeting) => void }) {
  const [meeting, setMeeting] = useState(initial), [admission, setAdmission] = useState<Admission | null>(null), [queue, setQueue] = useState<Admission[]>([]);
  const [pending, setPending] = useState<Intent | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [lost, setLost] = useState(false);
  const [connection, setConnection] = useState('Chưa vào cuộc họp'), [revision, redraw] = useState(0), [operation, setOperation] = useState<Operation | null>(null);
  const [reason, setReason] = useState(''), [removeUser, setRemoveUser] = useState('');
  const room = useRef<Room | null>(null), live = useRef(true), epoch = useRef(0), reads = useRef(0), locked = useRef(false), admissionRef = useRef<Admission | null>(null), opRef = useRef<Operation | null>(null), refreshing=useRef(false), refreshAgain=useRef(false);
  const callback = useRef(onBusyChange); callback.current = onBusyChange;
  const parentDenied = useRef(onDenied), parentChanged = useRef(onMeetingChange);parentDenied.current=onDenied;parentChanged.current=onMeetingChange;
  admissionRef.current = admission; opRef.current = operation;
  const host = meeting.hostUserId === userId, terminal = ['ENDING', 'ENDED', 'CANCELLED'].includes(meeting.state);
  useEffect(() => { callback.current(busy || !!pending || !!room.current); }, [busy, pending, connection]);
  async function disconnect() { const old = room.current; room.current = null; if (old) await old.disconnect(true); redraw(value => value + 1); }
  function denied(e: unknown) { if (!(e instanceof ApiError) || ![401, 403, 404].includes(e.status) || e.errorCode === 'CSRF_INVALID') return false; epoch.current++; locked.current = false; setBusy(false); setLost(true); setPending(null); setQueue([]); setAdmission(null); setOperation(null); setError('Quyền vào cuộc họp đã thay đổi.'); void disconnect();parentDenied.current?.(e); return true; }
  async function refresh(generation = epoch.current, force=false) {
    if(!live.current||generation!==epoch.current)return;
    if(refreshing.current){if(force)refreshAgain.current=true;return;}
    refreshing.current=true;refreshAgain.current=false;
    const request = ++reads.current;
    try {
      const value = await api<Meeting>('/meetings/' + initial.id);
      if (!live.current || generation !== epoch.current || request !== reads.current) return; setMeeting(old => value.version >= old.version ? value : old);parentChanged.current?.(value);
      if(room.current && value.capabilities && !value.capabilities.includes('MEDIA_ACTIVE')){await disconnect();setConnection('Quyền hoặc thời gian tham dự đã kết thúc.');}
      if (['ENDING', 'ENDED', 'CANCELLED'].includes(value.state)) { await disconnect(); setConnection(value.state === 'ENDING' ? 'Đang kết thúc và thu hồi phiên' : 'Cuộc họp đã kết thúc hoặc bị hủy'); setQueue([]); }
      if (opRef.current && !['CONFIRMED'].includes(opRef.current.state)) { const op = await api<Operation>('/meetings/' + initial.id + '/media-operations/' + opRef.current.id); if (live.current && generation === epoch.current && request === reads.current) { setOperation(op); if (op.state === 'CONFIRMED') setNotice('Đã xác nhận thu hồi trên máy chủ cuộc gọi.'); } }
      if (host && value.state === 'OPEN') { const q = await api<{ content: Admission[] }>('/meetings/' + initial.id + '/admissions'); if (live.current && generation === epoch.current && request === reads.current) setQueue(q.content); }
      if (admissionRef.current && ['WAITING', 'APPROVED'].includes(admissionRef.current.state)) { const own = await api<Admission>('/meetings/' + initial.id + '/admissions/' + admissionRef.current.id); if (live.current && generation === epoch.current && request === reads.current) setAdmission(own); }
    } catch (e) { if (live.current && generation === epoch.current && request === reads.current && !denied(e)) setError('Chưa tải được trạng thái mới. Đang thử lại.'); }
    finally{refreshing.current=false;if(refreshAgain.current&&live.current&&generation===epoch.current&&!locked.current){refreshAgain.current=false;void refresh(generation);}}
  }
  useEffect(() => { live.current = true; const generation = ++epoch.current; const timer = window.setInterval(() => { if (!locked.current) void refresh(generation); }, 3000); return () => { live.current = false; epoch.current++; window.clearInterval(timer); void disconnect(); callback.current(false); }; }, [initial.id, userId]);
  useEffect(() => { const offline = () => { if (room.current) setConnection('Mất kết nối mạng, đang chờ khôi phục…'); }; const online = () => { if (room.current) setConnection(room.current.state === ConnectionState.Connected ? 'Đã kết nối' : 'Đang kết nối lại…'); void refresh(epoch.current,true); }; window.addEventListener('offline', offline); window.addEventListener('online', online); return () => { window.removeEventListener('offline', offline); window.removeEventListener('online', online); }; }, [initial.id, userId]);
  async function connect(value: Credential, generation: number) {
    if (Date.parse(value.expiresAt) <= Date.now()) throw new Error('Expired credential');
    await disconnect(); const current = new Room({ adaptiveStream: true, dynacast: true, disconnectOnPageLeave: true }); room.current = current;
    const update = () => { if (live.current && generation === epoch.current) redraw(v => v + 1); };
    current.on(RoomEvent.TrackSubscribed, update).on(RoomEvent.TrackUnsubscribed, update).on(RoomEvent.LocalTrackPublished, update).on(RoomEvent.LocalTrackUnpublished, update).on(RoomEvent.ParticipantConnected, update).on(RoomEvent.ParticipantDisconnected, update).on(RoomEvent.TrackMuted, update).on(RoomEvent.TrackUnmuted, update);
    current.on(RoomEvent.ConnectionStateChanged, state => { if (live.current && generation === epoch.current) { setConnection(!navigator.onLine ? 'Mất kết nối mạng, đang chờ khôi phục…' : state === ConnectionState.Connected ? 'Đã kết nối' : state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting ? 'Mất kết nối, đang kết nối lại…' : 'Chưa kết nối'); update(); } });
    current.on(RoomEvent.Disconnected, () => { if (room.current === current) { room.current = null; update(); setConnection('Đã ngắt kết nối. Cần xin vào lại nếu phiên đã bị thu hồi.'); callback.current(false); } });
    try { await current.connect(value.serverUrl, value.accessToken); if (!live.current || generation !== epoch.current) { await current.disconnect(true); return; } setConnection('Đã kết nối'); update(); }
    catch { if (room.current === current) room.current = null; await current.disconnect(true); throw new Error('Media connection failed'); }
  }
  async function run(intent: Intent) {
    if (locked.current || disabled || lost) return; locked.current = true; reads.current++; setBusy(true); setPending(intent); setError(''); setNotice(''); const generation = epoch.current;
    try {
      const result = await api<Meeting | Admission | Credential | Operation>(intent.path, { method: 'POST', headers: { 'Idempotency-Key': intent.key }, body: intent.body });
      if (!live.current || generation !== epoch.current) return;
      if (intent.kind === 'join') await connect(result as Credential, generation);
      else if (intent.kind === 'admission') setAdmission(result as Admission);
      else if (intent.kind === 'open') {setMeeting(result as Meeting);parentChanged.current?.(result as Meeting);}
      else if (['end', 'remove', 'leave'].includes(intent.kind)) { setOperation(result as Operation); setNotice('Đã ghi nhận, đang chờ máy chủ xác nhận thu hồi.'); if (intent.kind !== 'remove') { await disconnect(); setConnection('Đã rời cuộc họp'); setAdmission(null); admissionRef.current = null; } }
      setPending(null); await refresh(generation,true);
    } catch (e) {
      if (!live.current || generation !== epoch.current || denied(e)) return;
      if (e instanceof ApiError && [400, 409, 422].includes(e.status)) { setPending(null); setError(e.status===409?'Trạng thái cuộc họp vừa thay đổi. Hãy kiểm tra trạng thái mới trước khi thực hiện lại.':'Chưa thể thực hiện. Kiểm tra quyền, thời hạn và thông tin vừa nhập.'); await refresh(generation,true); }
      else setError('Chưa xác nhận xong thao tác. Thử lại dùng cùng mã và nội dung; thời hạn cũ được giữ.');
    } finally { if (live.current && generation === epoch.current) { locked.current = false; setBusy(false);if(refreshAgain.current&&!refreshing.current){refreshAgain.current=false;void refresh(generation);} } }
  }
  function command(kind: string, suffix: string, body: object) { void run({ kind, path: '/meetings/' + initial.id + suffix, key: crypto.randomUUID(), body: JSON.stringify(body) }); }
  async function device(kind: 'microphone' | 'camera' | 'share') { if (!room.current || busy) return; setBusy(true); setError(''); try { const p = room.current.localParticipant; if (kind === 'microphone') await p.setMicrophoneEnabled(!p.isMicrophoneEnabled); else if (kind === 'camera') await p.setCameraEnabled(!p.isCameraEnabled); else await p.setScreenShareEnabled(!p.isScreenShareEnabled, { audio: true }); redraw(v => v + 1); } catch { setError('Chưa bật được thiết bị. Kiểm tra quyền camera/micro hoặc chọn cửa sổ chia sẻ rồi thử lại.'); } finally { setBusy(false); } }
  const frozen = disabled || busy || !!pending || lost;
  const local = room.current?.localParticipant;
  const participants = room.current ? [room.current.localParticipant, ...room.current.remoteParticipants.values()] : [];
  void revision;
  return <section className="panel stack meeting-room" aria-label="Phòng họp trực tuyến"><SectionTitle title="Phòng họp trực tuyến" icon="camera" description="Bạn chủ động bật camera, micro và chọn cửa sổ khi chia sẻ màn hình."/>
    <div className="meeting-connection" role="status"><Badge tone={connection==='Đã kết nối'?'success':'neutral'}>{connection}</Badge><Badge tone={meeting.state==='OPEN'?'success':'neutral'}>{meetingStateLabel(meeting.state)}</Badge>{meeting.mediaEnforcement==='DEGRADED'&&<span>Máy chủ chưa xác nhận, đang khôi phục</span>}</div>
    {error && <Notice tone="danger">{error}</Notice>}{notice && <Notice tone="success">{notice}</Notice>}
    {!lost && <><button className="secondary" disabled={frozen} onClick={() => void refresh(epoch.current,true)}>Tải lại trạng thái họp</button>
      {host && meeting.state === 'SCHEDULED' && <button disabled={frozen} onClick={() => command('open', '/open', { expectedVersion: meeting.version })}>Mở phòng họp</button>}
      {!terminal && !room.current && <button disabled={frozen || !!admission && ['WAITING', 'APPROVED'].includes(admission.state)} onClick={() => command('admission', '/admissions', { scheduleVersion: meeting.scheduleVersion })}>{host ? 'Chuẩn bị vào phòng' : 'Xin vào phòng chờ'}</button>}
      {admission && <p role="status">Yêu cầu vào phòng: {admissionLabel(admission.state)}{['WAITING','APPROVED'].includes(admission.state)&&<> · Hạn {new Date(admission.expiresAt).toLocaleTimeString('vi-VN')}</>}</p>}
      {admission?.state === 'APPROVED' && meeting.state === 'OPEN' && !room.current && <button disabled={frozen || Date.parse(admission.expiresAt) <= Date.now()} onClick={() => command('join', '/join', { admissionId: admission.id, scheduleVersion: meeting.scheduleVersion })}>Vào cuộc họp</button>}
      {meeting.state === 'OPEN' && !room.current && <details className="meeting-recovery"><summary>Gặp lỗi khi vào lại phòng?</summary><p>Đóng phiên trước nếu kết nối cũ chưa được thu hồi, sau đó xin vào lại theo quyền hiện hành.</p><button className="secondary" disabled={frozen || !!operation && operation.state !== 'CONFIRMED'} onClick={() => command('leave', '/leave', {})}>Đóng phiên trước để xin vào lại</button></details>}
      {host && meeting.state === 'OPEN' && <section className="meeting-waiting" aria-label="Danh sách phòng chờ"><h6>Phòng chờ</h6>{queue.length === 0 && <p>Không có yêu cầu đang chờ.</p>}{queue.map(q => <div key={q.id}><span>{members.find(m=>m.userId===q.userId)?.displayLabel||'Thành viên '+q.userId.slice(0,8)}</span><button disabled={frozen} onClick={() => command('decision', '/admissions/' + q.id + '/decision', { expectedVersion: q.version, decision: 'APPROVE' })}>Cho phép vào</button><button disabled={frozen} onClick={() => command('decision', '/admissions/' + q.id + '/decision', { expectedVersion: q.version, decision: 'DENY' })}>Từ chối vào</button></div>)}</section>}
      {room.current && <><div className="meeting-media-grid">{participants.map(p => <div className="meeting-participant" key={p.identity}><p>{p === local ? 'Bạn' : 'Người dự ' + p.identity.slice(-8)} · {p.isMicrophoneEnabled ? 'Micro bật' : 'Micro tắt'} · {p.isCameraEnabled ? 'Camera bật' : 'Camera tắt'}</p>{!p.isCameraEnabled&&<div className="meeting-camera-off"><Icon name="user" size={44}/><span>Camera đang tắt</span></div>}{[...p.trackPublications.values()].filter(pub => pub.track && !pub.isMuted && !(p === local && pub.kind === Track.Kind.Audio)).map(pub => <MediaTrack key={pub.trackSid} track={pub.track!} own={p === local} />)}</div>)}</div>
        <div className="meeting-controls"><button aria-pressed={!!local?.isMicrophoneEnabled} disabled={frozen} onClick={() => void device('microphone')}><Icon name="microphone" size={19}/>{local?.isMicrophoneEnabled ? 'Tắt micro' : 'Bật micro'}</button><button aria-pressed={!!local?.isCameraEnabled} disabled={frozen} onClick={() => void device('camera')}><Icon name="camera" size={19}/>{local?.isCameraEnabled ? 'Tắt camera' : 'Bật camera'}</button><button aria-pressed={!!local?.isScreenShareEnabled} disabled={frozen} onClick={() => void device('share')}><Icon name="screen" size={19}/>{local?.isScreenShareEnabled ? 'Dừng chia sẻ' : 'Chia sẻ màn hình'}</button><button disabled={frozen} onClick={() => void room.current?.startAudio()}>Cho phép phát âm thanh</button><button className="meeting-leave" disabled={frozen} onClick={() => command('leave', '/leave', {})}>Rời cuộc họp</button></div></>}
      {host && meeting.state === 'OPEN' && <fieldset disabled={frozen}><legend>Quản lý phiên họp</legend><label>Lý do thao tác<input value={reason} maxLength={120} onChange={e => setReason(e.target.value)} /></label><label>Người dự cần loại<select aria-label="Người dự cần loại" value={removeUser} onChange={e => setRemoveUser(e.target.value)}><option value="">Chọn người dự</option>{members.filter(m => m.userId !== userId).map(m => <option key={m.userId} value={m.userId}>{m.displayLabel || 'Thành viên ' + m.userId.slice(0, 8)}</option>)}</select></label><ConfirmAction danger disabled={frozen||!reason.trim()||!removeUser||removeUser===userId} title="Loại người dự khỏi cuộc họp?" description="Người được chọn sẽ bị ngắt phiên và không thể dùng lại quyền tham dự đã bị thu hồi. Hệ thống sẽ chờ máy chủ cuộc gọi xác nhận." confirmText="Xác nhận loại người dự" onConfirm={()=>command('remove','/participants/'+removeUser+'/remove',{expectedVersion:meeting.version,reasonCode:'HOST_DECISION',decisionRef:reason})}>Loại người dự</ConfirmAction><ConfirmAction danger disabled={frozen||!reason.trim()} title="Kết thúc cuộc họp cho tất cả?" description="Tất cả người tham dự sẽ rời phòng. Cuộc họp này không thể mở lại sau khi máy chủ xác nhận kết thúc." confirmText="Kết thúc cho tất cả" onConfirm={()=>command('end','/end',{expectedVersion:meeting.version,reasonCode:'HOST_DECISION',decisionRef:reason})}>Kết thúc cuộc họp</ConfirmAction></fieldset>}
      {operation && <p role="status">Xử lý thu hồi: {operation.state === 'CONFIRMED' ? 'Đã xác nhận' : operation.state === 'FAILED' ? 'Chưa xác nhận, máy chủ sẽ thử lại' : 'Đang chờ xác nhận'}</p>}
    </>}{pending && !lost && <button disabled={busy} onClick={() => void run(pending)}>Thử lại thao tác phòng họp</button>}
  </section>;
}
