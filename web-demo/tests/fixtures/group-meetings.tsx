import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { LocalParticipant, LocalVideoTrack, RemoteParticipant, Room, RoomEvent, Track } from 'livekit-client';
import { GroupMeetings } from '../../src/modules/collaboration/GroupMeetings';
import { BrowserRouting, useBrowserRouting, WorkspaceRouteContent } from '../../src/routing/BrowserRouting';
import { MeetingCall } from '../../src/modules/collaboration/MeetingCall';
import { OperationToasts } from '../../src/ui/OperationToasts';
import { mutationSucceeded } from '../../src/ui/operationFeedback';
import '../../src/style.css';
import '../../src/ui/internship-shell.css';
import '../../src/modules/internship/redesign-t3-content.css';
import './group-meetings.css';
const input = new URLSearchParams(location.search);
const self = input.get('self') || '11111111-1111-4111-8111-111111111111';
const other = input.get('other') || '22222222-2222-4222-8222-222222222222';
if (input.has('mockMedia')) {
  const subscribe = Room.prototype.on;
  Room.prototype.on = function (this: Room, event, listener) {
    if (event === RoomEvent.TrackSubscribed) {
      this.connect = async () => {
        if (input.has('mockPeer')) {
          this.localParticipant.identity = 'p-' + self;
          const identity = 'p-' + other;
          this.remoteParticipants.set(identity, new RemoteParticipant(undefined!, 'fixture-peer', identity));
        }
      };
      this.disconnect = async () => {};
    }
    return subscribe.call(this, event, listener);
  };
  LocalParticipant.prototype.setMicrophoneEnabled = async function (enabled) {
    if (enabled && input.has('blockedMic')) throw new DOMException('Blocked in fixture', 'NotAllowedError');
    Object.defineProperty(this, 'isMicrophoneEnabled', { value: enabled, configurable: true });
    return undefined;
  };
}
function CallPreview() {
  const [visible, setVisible] = useState(true);
  const [microphone, setMicrophone] = useState(false);
  const [sharedPin, setSharedPin] = useState<string | null>(null);
  const [sharedTrack] = useState(() => {
    if (!input.has('share')) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const media = canvas.captureStream().getVideoTracks()[0];
    canvas.getContext('2d')?.fillRect(0, 0, canvas.width, canvas.height);
    return new LocalVideoTrack(media);
  });
  useEffect(() => () => sharedTrack?.stop(), [sharedTrack]);
  return <>
    <button type="button" onClick={() => setVisible(old => !old)}>{visible ? 'Mở tab nhiệm vụ' : 'Mở tab lịch họp'}</button>
    <div hidden={!visible}><MeetingCall title="Họp nhóm demo" connection="Đã kết nối" visible={visible} microphone={microphone}
      camera={false} sharing={input.has('localShare')} audioBlocked={false} disabled={false} error="" onAudio={() => {}}
      sharedPinIdentity={sharedPin} onSharedPin={input.has('host') ? setSharedPin : undefined}
      onDevice={() => {
        setMicrophone(old => !old);
        if (input.has('toast')) {
          mutationSucceeded({ key: 'fixture-pending', title: 'Đã tiếp nhận', description: '' }, 202);
          mutationSucceeded({ key: 'fixture', title: 'Đã lưu thay đổi', description: 'Kiểm thử thông báo trong phòng họp.' }, 200);
        }
      }} onLeave={() => {}}
      participants={[
        { identity: self, label: 'Bạn', own: true, microphone, camera: false, tracks: [] },
        { identity: other, label: 'Nguyễn Minh An', own: false, microphone: false, camera: false,
          tracks: sharedTrack ? [{ id: 'demo-share', source: Track.Source.ScreenShare, track: sharedTrack }] : [] },
        ...(input.has('localShare') && sharedTrack ? [{
          identity: 'camera-preview', label: 'Người tham gia thử', own: false, microphone: false, camera: true,
          tracks: [{ id: 'demo-camera', source: Track.Source.Camera, track: sharedTrack }],
        }] : []),
        ...(input.has('crowd') ? Array.from({ length: 3 }, (_, index) => ({
          identity: 'guest-' + index, label: 'Khách ' + (index + 1), own: false, microphone: false, camera: false, tracks: [],
        })) : []),
      ]} /></div>
    {input.has('toast') && <OperationToasts />}
  </>;
}
const meetings = <GroupMeetings embedded={input.has('mockMedia')} ownerType={input.get('owner')==='SCREENING_CASE'?'SCREENING_CASE':'GROUP'} userId={self} groupId={input.get('group') || '33333333-3333-4333-8333-333333333333'} members={[{ userId: self, displayLabel: null }, { userId: other, displayLabel: null }]} />;
function WorkspacePreview() {
  const router = useBrowserRouting()!;
  return <>
    <button type="button" onClick={() => router.go({ kind: 'workspace', screen: 'student-reports' }, { preserveMeeting: true })}>Báo cáo và đánh giá</button>
    <WorkspaceRouteContent>{router.route.kind === 'workspace' && router.route.screen === 'student-reports' ? <h1>Báo cáo</h1> : meetings}</WorkspaceRouteContent>
  </>;
}
if (input.has('mockNav')) history.replaceState(null, '', input.get('mockNav') === 'student' ? '/thuc-tap/nhiem-vu' : '/workspace/internship/groups');
createRoot(document.getElementById('root')!).render(<main className="meeting-fixture-page">{input.get('preview') === 'call'
  ? <div className="workspace-native-t3"><div className="content"><CallPreview /></div></div>
  : input.has('mockNav') ? <BrowserRouting><WorkspacePreview /></BrowserRouting> : meetings}</main>);
