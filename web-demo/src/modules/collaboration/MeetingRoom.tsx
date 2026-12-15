import { numberedLabels } from '../../ui/localDate';
import '../workspace-ui/lumen-seven-day.css';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Room } from 'livekit-client';
import { api, ApiError } from '../../api';
import './meetings.css';
import {Badge,ConfirmAction,Icon,Notice,SectionTitle} from '../workspace-ui';
const MeetingCall=lazy(()=>import('./MeetingCall').then(module=>({default:module.MeetingCall})));
import {admissionLabel,meetingStateLabel} from './meeting-labels';
import { forgetMeeting, rememberMeeting } from './meetingResume';

type Meeting = { id: string; state: string; scheduleVersion: number; version: number; hostUserId: string; capabilities?: string[]; mediaEnforcement?: string; mediaDesiredState?: string; presentationPinIdentity?: string | null };
type Admission = { id: string; userId: string; state: string; version: number; expiresAt: string };
type Credential = { serverUrl: string; accessToken: string; expiresAt: string; participantIdentity: string };
type Operation = { id: string; state: string };
const emptyParticipantNames: Record<string, string> = {};
type Intent = { kind: string; path: string; key: string; body: string };
class MediaConnectionError extends Error {}
async function microphoneErrorMessage(error: unknown) {
  if (typeof error !== 'object' || error === null) return 'Chưa bật được micro. Hãy thử lại hoặc chọn một micro khác.';
  const {MediaDeviceFailure}=await import('livekit-client');
  switch (MediaDeviceFailure.getFailure(error)) {
    case MediaDeviceFailure.PermissionDenied:
      return navigator.platform.startsWith('Win')
        ? 'Chưa có quyền dùng micro. Trong Cài đặt Windows > Quyền riêng tư > Micro, bật quyền truy cập micro cho ứng dụng máy tính. Sau đó cho phép Micro cạnh địa chỉ web và thử lại.'
        : 'Chưa có quyền dùng micro. Cho phép Micro cạnh địa chỉ web và kiểm tra quyền micro của trình duyệt trong cài đặt hệ thống.';
    case MediaDeviceFailure.NotFound: return 'Không tìm thấy micro. Hãy kết nối micro hoặc chọn thiết bị khác trong cài đặt micro.';
    case MediaDeviceFailure.DeviceInUse: return 'Micro chưa sẵn sàng. Kiểm tra ứng dụng khác đang dùng micro hoặc chọn thiết bị khác.';
    default: return 'Chưa bật được micro. Hãy thử lại hoặc chọn một micro khác.';
  }
}
/** Tokens exist only in memory during connect, and are never put into URLs/storage/logs. */
export function MeetingRoom({ initial, title, visible, showParticipantNames, groupId, autoResume, userId, members, disabled, onBusyChange, onDenied, onMeetingChange, onConfirmAttendance }: {
  initial: Meeting; title: string; visible: boolean; showParticipantNames: boolean; groupId?: string; autoResume?: boolean; userId: string;
  members: {userId: string; displayLabel: string | null}[]; disabled: boolean; onBusyChange: (busy: boolean) => void;
  onDenied?: (error: unknown) => void; onMeetingChange?: (meeting: Meeting) => void; onConfirmAttendance?: () => void;
}) {
  const [meeting, setMeeting] = useState(initial), [admission, setAdmission] = useState<Admission | null>(null), [queue, setQueue] = useState<Admission[]>([]);
  const [pending, setPending] = useState<Intent | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [lost, setLost] = useState(false);
  const [connection, setConnection] = useState('Chưa vào cuộc họp'), [revision, redraw] = useState(0), [operation, setOperation] = useState<Operation | null>(null);
  const [reason, setReason] = useState(''), [removeUser, setRemoveUser] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [needsRecovery, setNeedsRecovery] = useState(false), [leaving, setLeaving] = useState(false);
  const [resumeAfterCleanup, setResumeAfterCleanup] = useState(false);
  const [participantNames, setParticipantNames] = useState<Record<string, string>>(emptyParticipantNames);
  const [microphoneId, setMicrophoneId] = useState('');
  const [microphoneInputs, setMicrophoneInputs] = useState<MediaDeviceInfo[]>([]);
  const resumed = useRef(false);
  const autoJoinedAdmission = useRef<string | null>(null);
  const room = useRef<Room | null>(null), live = useRef(true), epoch = useRef(0), reads = useRef(0), locked = useRef(false), admissionRef = useRef<Admission | null>(null), opRef = useRef<Operation | null>(null), refreshing=useRef(false), refreshAgain=useRef(false);
  const callback = useRef(onBusyChange); callback.current = onBusyChange;
  const parentDenied = useRef(onDenied), parentChanged = useRef(onMeetingChange);parentDenied.current=onDenied;parentChanged.current=onMeetingChange;
  admissionRef.current = admission; opRef.current = operation;
  const labels=useRef({scope:'',label:numberedLabels('Người tham dự')});
  const labelScope=initial.id+':'+userId;
  if(labels.current.scope!==labelScope)labels.current={scope:labelScope,label:numberedLabels('Người tham dự')};
  const host = meeting.hostUserId === userId, terminal = ['ENDING', 'ENDED', 'CANCELLED'].includes(meeting.state);
  useEffect(() => { callback.current(busy || !!pending || !!room.current); }, [busy, pending, connection]);
  async function disconnect() { const old = room.current; room.current = null; setParticipantNames(emptyParticipantNames); if (old) await old.disconnect(true); redraw(value => value + 1); }
  function denied(e: unknown) { if (!(e instanceof ApiError) || ![401, 403, 404].includes(e.status) || e.errorCode === 'CSRF_INVALID') return false; epoch.current++; locked.current = false; forgetMeeting(userId, initial.id); setBusy(false); setLost(true); setPending(null); setQueue([]); setAdmission(null); setOperation(null); setError('Quyền vào cuộc họp đã thay đổi.'); void disconnect();parentDenied.current?.(e); return true; }
  async function refresh(generation = epoch.current, force=false) {
    if(!live.current||generation!==epoch.current)return;
    if(refreshing.current){if(force)refreshAgain.current=true;return;}
    refreshing.current=true;refreshAgain.current=false;
    const request = ++reads.current;
    try {
      const value = await api<Meeting>('/meetings/' + initial.id);
      if (!live.current || generation !== epoch.current || request !== reads.current) return; setMeeting(old => value.version >= old.version ? value : old);parentChanged.current?.(value);
      if(room.current && value.capabilities && !value.capabilities.includes('MEDIA_ACTIVE')){await disconnect();setConnection('Quyền hoặc thời gian tham dự đã kết thúc.');}
      if (['ENDING', 'ENDED', 'CANCELLED'].includes(value.state)) { forgetMeeting(userId, initial.id); await disconnect(); setConnection(value.state === 'ENDING' ? 'Đang kết thúc và thu hồi phiên' : 'Cuộc họp đã kết thúc hoặc bị hủy'); setQueue([]); }
      const activeRoom = room.current;
      if (activeRoom && showParticipantNames && value.capabilities?.includes('MEDIA_ACTIVE')) {
        const names = await api<Record<string, string>>('/meetings/' + initial.id + '/media-participants').catch(error =>
          error instanceof ApiError && [401, 403, 404].includes(error.status) ? emptyParticipantNames : null);
        if (names && live.current && generation === epoch.current && request === reads.current && activeRoom === room.current) setParticipantNames(names);
      }
      if (!live.current || generation !== epoch.current || request !== reads.current) return;
      if (opRef.current && !['CONFIRMED'].includes(opRef.current.state)) { const op = await api<Operation>('/meetings/' + initial.id + '/media-operations/' + opRef.current.id); if (live.current && generation === epoch.current && request === reads.current) { setOperation(op); if (op.state === 'CONFIRMED') setNotice('Đã xác nhận thu hồi trên máy chủ cuộc gọi.'); } }
      if (host && value.state === 'OPEN') { const q = await api<{ content: Admission[] }>('/meetings/' + initial.id + '/admissions'); if (live.current && generation === epoch.current && request === reads.current) setQueue(q.content); }
      if (admissionRef.current && ['WAITING', 'APPROVED'].includes(admissionRef.current.state)) { const own = await api<Admission>('/meetings/' + initial.id + '/admissions/' + admissionRef.current.id); if (live.current && generation === epoch.current && request === reads.current) setAdmission(own); }
      if (live.current && generation === epoch.current && request === reads.current) setSyncing(false);
    } catch (e) { if (live.current && generation === epoch.current && request === reads.current && !denied(e)) setSyncing(true); }
    finally{refreshing.current=false;if(refreshAgain.current&&live.current&&generation===epoch.current&&!locked.current){refreshAgain.current=false;void refresh(generation);}}
  }
  useEffect(() => { live.current = true; const generation = ++epoch.current; const timer = window.setInterval(() => { if (!locked.current) void refresh(generation); }, 3000); return () => { live.current = false; epoch.current++; window.clearInterval(timer); void disconnect(); callback.current(false); }; }, [initial.id, userId]);
  useEffect(() => { const offline = () => { if (room.current) setConnection('Mất kết nối mạng, đang chờ khôi phục…'); }; const online = () => { if (room.current) setConnection(room.current.state === 'connected' ? 'Đã kết nối' : 'Đang kết nối lại…'); void refresh(epoch.current,true); }; window.addEventListener('offline', offline); window.addEventListener('online', online); return () => { window.removeEventListener('offline', offline); window.removeEventListener('online', online); }; }, [initial.id, userId]);
  async function connect(value: Credential, generation: number) {
    if (Date.parse(value.expiresAt) <= Date.now()) throw new MediaConnectionError();
    await disconnect();
    const {Room,RoomEvent,ConnectionState}=await import('livekit-client');
    if(!live.current||generation!==epoch.current)return;
    const current = new Room({ adaptiveStream: true, dynacast: true, disconnectOnPageLeave: true }); room.current = current;
    const update = () => { if (live.current && generation === epoch.current) redraw(v => v + 1); };
    current.on(RoomEvent.TrackSubscribed, update).on(RoomEvent.TrackUnsubscribed, update).on(RoomEvent.LocalTrackPublished, update).on(RoomEvent.LocalTrackUnpublished, update).on(RoomEvent.ParticipantConnected, update).on(RoomEvent.ParticipantDisconnected, update).on(RoomEvent.TrackMuted, update).on(RoomEvent.TrackUnmuted, update).on(RoomEvent.AudioPlaybackStatusChanged, update);
    current.on(RoomEvent.ConnectionStateChanged, state => { if (live.current && generation === epoch.current) { setConnection(!navigator.onLine ? 'Mất kết nối mạng, đang chờ khôi phục…' : state === ConnectionState.Connected ? 'Đã kết nối' : state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting ? 'Mất kết nối, đang kết nối lại…' : 'Chưa kết nối'); update(); } });
    current.on(RoomEvent.Disconnected, () => {
      if (room.current !== current || !live.current || generation !== epoch.current) return;
      room.current = null;
      update();
      setConnection('Đã ngắt kết nối');
      setNeedsRecovery(true);
    });
    try {
      await current.connect(value.serverUrl, value.accessToken);
      if (!live.current || generation !== epoch.current) { await current.disconnect(true); return; }
      if (groupId) rememberMeeting(userId, groupId, initial.id, meeting.scheduleVersion);
      setConnection('Đã kết nối');
      update();
    }
    catch {
      if (room.current === current) room.current = null;
      await current.disconnect(true).catch(() => {});
      throw new MediaConnectionError();
    }
  }
  async function run(intent: Intent) {
    if (locked.current || disabled || lost) return; locked.current = true; reads.current++; setBusy(true); setPending(intent); setError(''); setNotice(''); const generation = epoch.current;
    let action = intent;
    const isCurrent = () => live.current && generation === epoch.current;
    const send = (command: Intent) => api<Meeting | Admission | Credential | Operation>(command.path, {
      method: 'POST', headers: { 'Idempotency-Key': command.key }, body: command.body,
    });
    try {
      let result = await send(action);
      if (!isCurrent()) return;
      if (action.kind === 'rejoin-admission' && 'state' in result && result.state === 'APPROVED') {
        action = createIntent('join', '/join', { admissionId: result.id, scheduleVersion: meeting.scheduleVersion });
        setPending(action);
        result = await send(action);
        if (!isCurrent()) return;
      }
      if (action.kind === 'join') {
        setPending(null);
        setAdmission(null);
        admissionRef.current = null;
        setNeedsRecovery(false);
        setLeaving(false);
        setOperation(null);
        opRef.current = null;
        try { await connect(result as Credential, generation); }
        catch { throw new MediaConnectionError(); }
      }
      else if (action.kind === 'admission' || action.kind === 'rejoin-admission') setAdmission(result as Admission);
      else if (action.kind === 'decision') {
        const admitted = result as Admission;
        setQueue(current => current.filter(request => request.id !== admitted.id));
      }
      else if (action.kind === 'open') {setMeeting(result as Meeting);parentChanged.current?.(result as Meeting);}
      else if (['end', 'remove', 'leave', 'rejoin'].includes(action.kind)) {
        if (action.kind === 'end') forgetMeeting(userId, initial.id);
        setOperation(result as Operation);
        if (action.kind !== 'rejoin') setNotice('Đã ghi nhận, đang chờ máy chủ xác nhận thu hồi.');
        if (action.kind !== 'remove') {
          await disconnect();
          setConnection('Đã rời cuộc họp');
          setAdmission(null);
          admissionRef.current = null;
        }
        if (action.kind === 'leave' || action.kind === 'rejoin') {
          setLeaving(true);
          setNeedsRecovery(false);
          setResumeAfterCleanup(action.kind === 'rejoin');
        }
      }
      setPending(null); await refresh(generation,true);
    } catch (e) {
      if (!live.current || generation !== epoch.current || denied(e)) return;
      if (e instanceof MediaConnectionError) {
        setPending(null);
        setNeedsRecovery(true);
        setError(canRejoin ? 'Kết nối chưa thành công. Bấm “Vào lại cuộc họp” để thử lại.' : 'Máy chủ đã cấp quyền nhưng trình duyệt chưa kết nối được. Hãy đóng lượt kết nối trước để thử vào lại.');
      } else if (e instanceof ApiError && [400, 409, 422].includes(e.status)) {
        setPending(null);
        if (e.errorCode === 'RSVP_REQUIRED') setError('Bạn cần xác nhận tham dự trước khi xin vào phòng chờ.');
        else if (e.errorCode === 'JOIN_WINDOW_CLOSED') setError('Hiện chưa đến giờ vào phòng hoặc thời gian tham dự đã kết thúc.');
        else if (['ADMISSION_EXPIRED', 'JOIN_CREDENTIAL_EXPIRED'].includes(e.errorCode ?? '')) {
          admissionRef.current = null;
          setAdmission(null);
          setError(host ? 'Quyền vào phòng đã hết hạn. Bấm “Chuẩn bị vào phòng” để lấy quyền vào mới.' : 'Quyền vào phòng đã hết hạn. Bấm “Xin vào phòng chờ” để gửi yêu cầu mới.');
        } else if (e.errorCode === 'MEDIA_SESSION_ACTIVE') {
          setNeedsRecovery(true);
          setError(canRejoin ? 'Máy chủ còn giữ lượt kết nối trước. Bấm “Vào lại cuộc họp” để chuyển sang lượt mới.' : 'Máy chủ còn giữ lượt kết nối trước. Nếu bạn chưa vào được phòng, hãy đóng lượt đó để thử lại.');
        } else if (e.errorCode === 'MEDIA_NOT_READY') {
          setError('Phòng họp đang kết nối với máy chủ. Vui lòng thử vào lại sau vài giây.');
        }
        else setError(e.status === 409 ? 'Trạng thái cuộc họp vừa thay đổi. Hãy kiểm tra trạng thái mới trước khi thực hiện lại.' : 'Chưa thể thực hiện. Kiểm tra quyền, thời hạn và thông tin vừa nhập.');
        await refresh(generation, true);
      }
      else if (action.kind === 'join') {
        setNeedsRecovery(true);
        setError('Chưa nhận được kết quả vào phòng. Bạn có thể thử lại hoặc đóng lượt kết nối trước để xin vào lại.');
      } else setError(action.kind === 'decision' ? 'Chưa xác nhận được kết quả duyệt. Hãy thử lại.'
        : 'Chưa xác nhận xong thao tác. Thử lại dùng cùng mã và nội dung; thời hạn cũ được giữ.');
    } finally { if (live.current && generation === epoch.current) { locked.current = false; setBusy(false);if(refreshAgain.current&&!refreshing.current){refreshAgain.current=false;void refresh(generation);} } }
  }
  function createIntent(kind: string, suffix: string, body: object): Intent {
    return { kind, path: '/meetings/' + initial.id + suffix, key: crypto.randomUUID(), body: JSON.stringify(body) };
  }
  function command(kind: string, suffix: string, body: object) {
    if (kind === 'leave') forgetMeeting(userId, initial.id);
    void run(createIntent(kind, suffix, body));
  }
  const waitingName = (request: Admission) => members.find(member => member.userId === request.userId)?.displayLabel || 'Thành viên';
  const endMeeting = (decisionRef: string) => command('end', '/end', { expectedVersion: meeting.version, reasonCode: 'HOST_DECISION', decisionRef });
  function decideAdmission(request: Admission, decision: 'APPROVE' | 'DENY') {
    command('decision', '/admissions/' + request.id + '/decision', { expectedVersion: request.version, decision });
  }
  async function readMicrophones() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const {Room}=await import('livekit-client');
    const inputs = await Room.getLocalDevices('audioinput', false).catch(() => null);
    if (inputs && live.current) setMicrophoneInputs(inputs.filter(input => input.deviceId && input.deviceId !== 'default'));
  }
  async function useMicrophone(input: string) {
    const current = room.current;
    if (!current || busy) return;
    setError('');
    if (!current.localParticipant.isMicrophoneEnabled) { setMicrophoneId(input); return; }
    setBusy(true);
    try {
      if (await current.switchActiveDevice('audioinput', input || 'default')) setMicrophoneId(input);
    } catch (error) { setError(await microphoneErrorMessage(error)); }
    finally { setBusy(false); }
  }
  async function setPresentationPin(identity: string | null) {
    if (!host || !groupId || !room.current || disabled || busy || locked.current) return;
    const generation = epoch.current;
    locked.current = true;
    reads.current++;
    setBusy(true);
    setError('');
    try {
      const path = '/meetings/' + initial.id + '/presentation-pin';
      await api<void>(identity ? path + '/' + encodeURIComponent(identity) : path, { method: identity ? 'PUT' : 'DELETE' });
      if (!live.current || epoch.current !== generation) return;
      setMeeting(current => ({ ...current, presentationPinIdentity: identity }));
    } catch {
      if (live.current && epoch.current === generation) setError('Chưa cập nhật được ghim cho cả phòng. Hãy kiểm tra người đó còn trong phòng rồi thử lại.');
    } finally {
      if (live.current && epoch.current === generation) {
        locked.current = false;
        setBusy(false);
        void refresh(generation, true);
      }
    }
  }
  async function device(kind: 'microphone' | 'camera' | 'share') {
    if (!room.current || busy) return;
    setBusy(true);
    setError('');
    try {
      const participant = room.current.localParticipant;
      if (kind === 'microphone') {
        await participant.setMicrophoneEnabled(!participant.isMicrophoneEnabled, microphoneId ? { deviceId: { exact: microphoneId } } : undefined);
        void readMicrophones();
      } else if (kind === 'camera') await participant.setCameraEnabled(!participant.isCameraEnabled);
      else await participant.setScreenShareEnabled(!participant.isScreenShareEnabled, { audio: true });
      redraw(value => value + 1);
    } catch (error) {
      setError(kind === 'microphone' ? await microphoneErrorMessage(error)
        : kind === 'camera' ? 'Chưa bật được camera. Kiểm tra quyền camera và thử lại.' : 'Chưa chia sẻ được màn hình. Hãy chọn cửa sổ hoặc màn hình cần chia sẻ.');
      if (kind === 'microphone') void readMicrophones();
    } finally { setBusy(false); }
  }
  const frozen = disabled || busy || !!pending || lost;
  const clearingSession = leaving && operation?.state !== 'CONFIRMED';
  const local = room.current?.localParticipant;
  const participants = room.current ? [room.current.localParticipant, ...room.current.remoteParticipants.values()] : [];
  const opening = meeting.state === 'SCHEDULED' && meeting.mediaDesiredState === 'PRESENT';
  const admissionState = admission && ['APPROVED', 'WAITING'].includes(admission.state) && Date.parse(admission.expiresAt) <= Date.now()
    ? 'EXPIRED' : admission?.state;
  const hasAdmission = admissionState === 'APPROVED' || admissionState === 'WAITING';
  const canJoin = hasAdmission && admission?.state === 'APPROVED' && meeting.state === 'OPEN';
  const canRejoin = meeting.capabilities?.includes('MEDIA_REJOIN') && meeting.state === 'OPEN';
  const approvedAdmissionId = canJoin ? admission?.id : undefined;
  useEffect(() => {
    if (host || !approvedAdmissionId || onConfirmAttendance || frozen || locked.current || room.current
      || clearingSession || needsRecovery || autoJoinedAdmission.current === approvedAdmissionId) return;
    autoJoinedAdmission.current = approvedAdmissionId;
    command('join', '/join', { admissionId: approvedAdmissionId, scheduleVersion: meeting.scheduleVersion });
  }, [host, approvedAdmissionId, onConfirmAttendance, frozen, clearingSession, needsRecovery, meeting.scheduleVersion]);
  useEffect(() => {
    if (!autoResume || resumed.current || !canRejoin || frozen) return;
    resumed.current = true;
    command('rejoin', '/leave', {});
  }, [autoResume, canRejoin, frozen]);
  useEffect(() => {
    if (!resumeAfterCleanup || operation?.state !== 'CONFIRMED' || frozen) return;
    setResumeAfterCleanup(false);
    if (canRejoin) command('rejoin-admission', '/admissions', { scheduleVersion: meeting.scheduleVersion });
  }, [resumeAfterCleanup, operation?.state, frozen, canRejoin, meeting.scheduleVersion]);
  void revision;
  return <section className="panel stack meeting-room ux7-lumen-scope" aria-label="Phòng họp trực tuyến">
    {!room.current && <div className="meeting-room-header">
      <SectionTitle title="Phòng họp trực tuyến" icon="camera" />
      <div className="meeting-room-status">
        <div className="meeting-connection" role="status">
          <Badge tone={meeting.state === 'OPEN' ? 'success' : 'neutral'}>{opening ? 'Đang mở phòng' : meetingStateLabel(meeting.state)}</Badge>
          {connection !== 'Chưa vào cuộc họp' && <Badge tone={connection === 'Đã kết nối' ? 'success' : 'neutral'}>{connection}</Badge>}
          {meeting.mediaEnforcement === 'DEGRADED' && <span>Đang thử kết nối lại máy chủ</span>}
        </div>
      </div>
    </div>}
    {error && !room.current && <Notice tone="danger">{error}</Notice>}{notice && <Notice tone="success">{notice}</Notice>}
    {syncing && !error && !room.current && !lost && <p role="status">Đang đồng bộ lại trạng thái cuộc họp…</p>}
    {!lost && <>
      {!terminal && !room.current && <div className="meeting-entry">
        <div className="meeting-entry-copy">
          <strong>{host ? 'Chủ trì cuộc họp' : 'Tham gia cuộc họp'}</strong>
          <p>{onConfirmAttendance ? 'Xác nhận tham dự trước khi gửi yêu cầu cho chủ trì.' : canRejoin ? 'Quyền tham dự của bạn vẫn còn hiệu lực trong cuộc họp này.' : admission?.state === 'WAITING' ? 'Bạn sẽ tự vào phòng khi chủ trì cho phép.' : 'Bạn có thể bật camera và micro sau khi vào phòng.'}</p>
          {admission && <p role="status">Yêu cầu vào phòng: {admissionLabel(admissionState ?? admission.state)}{hasAdmission && <> · Hạn {new Date(admission.expiresAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</>}</p>}
        </div>
        {clearingSession
          ? <p role="status">{resumeAfterCleanup ? 'Đang chuẩn bị vào lại cuộc họp…' : 'Đang đóng lượt kết nối trước…'}</p>
          : busy && pending?.kind === 'join'
          ? <p role="status">Đang vào cuộc họp…</p>
          : canRejoin && (!hasAdmission || needsRecovery)
          ? <button type="button" disabled={disabled || busy || lost || (!!pending && pending.kind !== 'join')} onClick={() => command('rejoin', '/leave', {})}>Vào lại cuộc họp</button>
          : needsRecovery
          ? <button type="button" disabled={disabled || busy || lost || (!!pending && pending.kind !== 'join')} onClick={() => command('leave', '/leave', {})}>Đóng lượt kết nối trước</button>
          : onConfirmAttendance
          ? <button type="button" disabled={frozen} onClick={onConfirmAttendance}>Xác nhận tham dự</button>
          : host && meeting.state === 'SCHEDULED'
          ? <button type="button" disabled={frozen || opening} onClick={() => command('open', '/open', { expectedVersion: meeting.version })}>{opening ? 'Đang mở phòng…' : 'Mở phòng họp'}</button>
          : canJoin
            ? <button type="button" disabled={frozen} onClick={() => command('join', '/join', { admissionId: admission.id, scheduleVersion: meeting.scheduleVersion })}>Vào cuộc họp</button>
            : !hasAdmission && <button type="button" disabled={frozen} onClick={() => command('admission', '/admissions', { scheduleVersion: meeting.scheduleVersion })}>{host ? 'Chuẩn bị vào phòng' : 'Xin vào phòng chờ'}</button>}
      </div>}
      {room.current && <Suspense fallback={<p role="status">Đang tải giao diện cuộc họp…</p>}><MeetingCall title={title} connection={connection} visible={visible} keepWorkspace={!!groupId} error={error} syncing={syncing} disabled={frozen}
        endMeeting={host && meeting.state === 'OPEN' ? {
          confirm: () => endMeeting('Chủ trì xác nhận kết thúc cuộc họp'),
          retry: pending?.kind === 'end' ? () => void run(pending) : undefined,
          retryBusy: busy || disabled,
        } : undefined}
        waitingRoom={host && meeting.state === 'OPEN' ? {
          requests: queue.map(request => ({ id: request.id, name: waitingName(request) })),
          onDecision: (id, decision) => {
            const request = queue.find(item => item.id === id);
            if (request) decideAdmission(request, decision);
          },
          onRetry: pending?.kind === 'decision' && !busy ? () => void run(pending) : undefined,
        } : undefined}
        microphone={!!local?.isMicrophoneEnabled} camera={!!local?.isCameraEnabled} sharing={!!local?.isScreenShareEnabled}
        sharedPinIdentity={meeting.presentationPinIdentity}
        onSharedPin={host && groupId ? identity => void setPresentationPin(identity) : undefined}
        microphoneSettings={{ selected: microphoneId, inputs: microphoneInputs, onOpen: () => void readMicrophones(), onSelect: input => void useMicrophone(input) }}
        audioBlocked={!room.current.canPlaybackAudio} onAudio={() => { void room.current?.startAudio().catch(() => setError('Chưa phát được âm thanh. Hãy thử lại.')); }}
        onDevice={kind => void device(kind)} onLeave={() => command('leave', '/leave', {})}
        participants={participants.map(p => ({ identity: p.identity || 'local', own: p === local,
          label: p === local ? (participantNames[p.identity] ? `${participantNames[p.identity]} (Bạn)` : 'Bạn')
            : participantNames[p.identity] || labels.current.label(p.identity), microphone: p.isMicrophoneEnabled, camera: p.isCameraEnabled,
          tracks: [...p.trackPublications.values()].flatMap(pub => pub.track && !pub.isMuted ? [{ id: pub.trackSid, source: pub.source, track: pub.track }] : []),
        }))} /></Suspense>}
      {host && meeting.state === 'OPEN' && <>
        {!room.current && <section className="meeting-waiting" aria-label="Danh sách phòng chờ">
          <header><h4><Icon name="users" size={18} />Phòng chờ</h4><span>{queue.length ? `${queue.length} yêu cầu` : 'Chưa có yêu cầu'}</span></header>
          {queue.map(request => <div key={request.id} className="meeting-waiting-row">
            <span>{waitingName(request)}</span>
            <button type="button" className="secondary" disabled={frozen} onClick={() => decideAdmission(request, 'DENY')}>Từ chối vào</button>
            <button type="button" disabled={frozen} onClick={() => decideAdmission(request, 'APPROVE')}>Cho phép vào</button>
          </div>)}
        </section>}
        <details className="meeting-management">
          <summary><Icon name="shield" size={17} /> <span>Quản lý phiên họp</span> <small>{room.current ? 'Loại người dự' : 'Loại người dự hoặc kết thúc cuộc họp'}</small></summary>
          <fieldset disabled={frozen} aria-label="Thao tác của chủ trì">
            <label>Lý do thao tác<input value={reason} maxLength={120} onChange={event => setReason(event.target.value)} /></label>
            <label>Người dự cần loại<select value={removeUser} onChange={event => setRemoveUser(event.target.value)}>
              <option value="">Chọn người dự</option>
              {members.filter(member => member.userId !== userId).map(member => <option key={member.userId} value={member.userId}>{member.displayLabel || 'Thành viên'}</option>)}
            </select></label>
            <div className="meeting-management-actions">
              <ConfirmAction danger disabled={frozen || !reason.trim() || !removeUser || removeUser === userId} title="Loại người dự khỏi cuộc họp?"
                description="Người được chọn sẽ rời phòng và quyền tham dự của họ sẽ bị thu hồi." confirmText="Xác nhận loại người dự"
                onConfirm={() => command('remove', '/participants/' + removeUser + '/remove', { expectedVersion: meeting.version, reasonCode: 'HOST_DECISION', decisionRef: reason })}>Loại người dự</ConfirmAction>
              {!room.current && <ConfirmAction danger disabled={frozen || !reason.trim()} title="Kết thúc cuộc họp cho tất cả?"
                description="Tất cả người tham dự sẽ rời phòng. Bạn sẽ cần đặt lịch mới nếu muốn họp tiếp." confirmText="Kết thúc cho tất cả"
                onConfirm={() => endMeeting(reason)}>Kết thúc cuộc họp</ConfirmAction>}
            </div>
          </fieldset>
        </details>
      </>}
      {meeting.state === 'OPEN' && !room.current && !needsRecovery && !clearingSession && <details className="meeting-recovery">
        <summary>Gặp lỗi khi vào lại phòng?</summary>
        <p>Nếu phiên cũ còn mở, hãy đóng phiên rồi xin vào lại.</p>
        <button type="button" className="secondary" disabled={frozen || !!operation && operation.state !== 'CONFIRMED'} onClick={() => command('leave', '/leave', {})}>Đóng phiên trước để xin vào lại</button>
      </details>}
      {operation && <p role="status">Xử lý thu hồi: {operation.state === 'CONFIRMED' ? 'Đã xác nhận' : operation.state === 'FAILED' ? 'Chưa xác nhận, máy chủ sẽ thử lại' : 'Đang chờ xác nhận'}</p>}
    </>}{pending && !lost && !(room.current && ['decision', 'end'].includes(pending.kind)) && <button disabled={busy} onClick={() => void run(pending)}>Thử lại thao tác phòng họp</button>}
  </section>;
}
