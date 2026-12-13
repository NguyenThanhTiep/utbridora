import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Track } from 'livekit-client';
import { useBrowserRouting, useWorkspacePageVisible } from '../../routing/BrowserRouting';
import { ConfirmAction, Icon } from '../workspace-ui';
import { MeetingStage, type StageParticipant } from './MeetingStage';
import './meeting-call.css';

type Device = 'microphone' | 'camera' | 'share';
type PictureInPicture = { requestWindow(options: { width: number; height: number }): Promise<Window> };
type Props = {
  title: string;
  connection: string;
  participants: StageParticipant[];
  microphone: boolean;
  microphoneSettings?: { selected: string; inputs: MediaDeviceInfo[]; onOpen: () => void; onSelect: (input: string) => void };
  camera: boolean;
  sharing: boolean;
  audioBlocked: boolean;
  disabled: boolean;
  visible: boolean;
  keepWorkspace?: boolean;
  error: string;
  syncing?: boolean;
  waitingRoom?: {
    requests: { id: string; name: string }[];
    onDecision: (id: string, decision: 'APPROVE' | 'DENY') => void;
    onRetry?: () => void;
  };
  sharedPinIdentity?: string | null;
  onSharedPin?: (identity: string | null) => void;
  onDevice: (device: Device) => void;
  onAudio: () => void;
  onLeave: () => void;
  endMeeting?: { confirm: () => void; retry?: () => void; retryBusy: boolean };
};

export function MeetingCall({ title, connection, participants, microphone, microphoneSettings, camera, sharing, audioBlocked, disabled, visible: meetingVisible, keepWorkspace,
  error, syncing, waitingRoom, sharedPinIdentity, onSharedPin, onDevice, onAudio, onLeave, endMeeting }: Props) {
  const router = useBrowserRouting();
  const pageVisible = useWorkspacePageVisible();
  const visible = meetingVisible && pageVisible;
  const holdMeetingTab = router?.holdMeetingTab;
  const float = useRef(() => {});
  const inline = useRef<HTMLDivElement>(null);
  const exitExpanded = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const rosterId = useId();
  const [host] = useState(() => document.createElement('div'));
  const [layout, setLayout] = useState<'inline' | 'mini' | 'expanded'>('inline');
  const [focusedShareId, setFocusedShareId] = useState<string | null>(null);
  const [pinnedIdentity, setPinnedIdentity] = useState<string | null>(null);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState('');
  const rosterButton = useRef<HTMLButtonElement>(null);
  const [picture, setPicture] = useState<Window | null>(null);
  const [openingPicture, setOpeningPicture] = useState(false);
  const [controlsAwake, setControlsAwake] = useState(true);
  const controlsTimer = useRef<number | undefined>(undefined);
  const mounted = useRef(false);
  const wasVisible = useRef(visible);
  const focusedShare = focusedShareId && participants.some(person => person.tracks.some(track => track.id === focusedShareId && track.source === Track.Source.ScreenShare))
    ? focusedShareId : null;
  const mode = picture ? 'picture' : focusedShare ? 'expanded' : layout === 'inline' && !visible ? 'mini' : layout;
  const compact = mode === 'mini' || mode === 'picture';
  const presenter = participants.find(person => person.tracks.some(track => track.source === Track.Source.ScreenShare));
  const presentationLayout = !compact && !!presenter;
  const api = (window as Window & { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture;
  float.current = () => { if (api && !picture) void openPicture(); };
  useLayoutEffect(() => keepWorkspace ? holdMeetingTab?.(() => float.current()) : undefined, [keepWorkspace, holdMeetingTab]);
  const autoHideControls = (mode === 'expanded' || presentationLayout) && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function wakeControls() {
    if (!autoHideControls) return;
    setControlsAwake(true);
    window.clearTimeout(controlsTimer.current);
    controlsTimer.current = window.setTimeout(() => setControlsAwake(false), 2500);
  }

  useEffect(() => {
    if (!autoHideControls) return;
    wakeControls();
    return () => window.clearTimeout(controlsTimer.current);
  }, [autoHideControls]);

  useLayoutEffect(() => {
    const target = picture?.document.body || (mode === 'inline' ? inline.current : document.body);
    if (target && host.parentNode !== target) target.append(host);
  }, [host, mode, picture]);
  useLayoutEffect(() => {
    const leavingMeetingView = wasVisible.current && !visible;
    wasVisible.current = visible;
    if (leavingMeetingView) {
      setFocusedShareId(null);
      setLayout(previous => previous === 'expanded' ? 'inline' : previous);
    }
  }, [visible]);
  useEffect(() => {
    if (pinnedIdentity && !participants.some(person => person.identity === pinnedIdentity)) setPinnedIdentity(null);
  }, [participants, pinnedIdentity]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; host.remove(); };
  }, [host]);
  useEffect(() => {
    if (!picture) return;
    const closed = () => setPicture(null);
    picture.addEventListener('pagehide', closed);
    return () => { picture.removeEventListener('pagehide', closed); if (!picture.closed) picture.close(); };
  }, [picture]);
  useLayoutEffect(() => {
    if (mode !== 'expanded') return;
    const workspace = document.getElementById('root');
    const wasInert = workspace?.inert ?? false;
    if (workspace) workspace.inert = true;
    if (!focusedShare) exitExpanded.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || (event.target instanceof Element && event.target.closest('dialog[open]'))) return;
      if (focusedShare) setFocusedShareId(null);
      else setLayout('inline');
    };
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('keydown', escape);
      if (workspace) workspace.inert = wasInert;
    };
  }, [mode, focusedShare]);

  async function openPicture() {
    if (!api || openingPicture) return;
    setOpeningPicture(true);
    try {
      const next = await api.requestWindow({ width: 396, height: 346 });
      if (!mounted.current) { next.close(); return; }
      next.document.title = 'UTBridora · Cuộc họp';
      next.document.body.classList.add('meeting-picture-body');
      for (const css of document.querySelectorAll('link[rel="stylesheet"], style')) {
        const copy = css.cloneNode(true);
        if (copy instanceof HTMLLinkElement && css instanceof HTMLLinkElement) copy.href = css.href;
        next.document.head.append(copy);
      }
      setPicture(next);
    } catch { setLayout('mini'); }
    finally { if (mounted.current) setOpeningPicture(false); }
  }

  function restore() {
    if (!pageVisible && router?.returnToMeeting()) { setPicture(null); setLayout('inline'); return; }
    if (!pageVisible) return;
    if (picture) { setPicture(null); setLayout(visible ? 'inline' : 'expanded'); return; }
    setLayout(mode === 'mini' && !visible ? 'expanded' : 'inline');
  }

  const iconControls = mode === 'picture' || presentationLayout;
  const requests = waitingRoom?.requests ?? [];
  const waiting = requests.find(request => request.id === selectedRequest) ?? requests[0];
  const controls = [
    { key: 'microphone', icon: microphone ? 'microphone' : 'microphone-off', label: microphone ? 'Tắt micro' : 'Bật micro', short: 'Micro', active: microphone },
    { key: 'camera', icon: camera ? 'camera' : 'camera-off', label: camera ? 'Tắt camera' : 'Bật camera', short: 'Camera', active: camera },
    { key: 'share', icon: sharing ? 'screen-stop' : 'screen', label: sharing ? 'Dừng chia sẻ' : 'Chia sẻ màn hình', short: sharing ? 'Dừng chia sẻ' : 'Chia sẻ', active: sharing },
  ] as const;
  return <>
    <div ref={inline} />
    {compact && visible && <p className="meeting-call-placeholder">Cuộc họp đang mở ở chế độ thu gọn. <button type="button" className="secondary" onClick={restore}>Về khung họp</button></p>}
    {createPortal(<section className={'meeting-call meeting-call--' + mode + (focusedShare ? ' meeting-call--share-focus' : '') + (presentationLayout ? ' meeting-call--presenting' : '')}
      aria-labelledby={heading} onPointerMove={wakeControls} onPointerDown={wakeControls}>
      <header className="meeting-call-header">
        <span className="meeting-call-avatar"><Icon name="camera" size={19} /></span>
        <div className="meeting-call-heading">
          <h4 id={heading}>{title || 'Cuộc họp nhóm'}</h4>
          <div className="meeting-call-meta" role="status"><span data-connected={connection === 'Đã kết nối'}>{connection}</span><span>{participants.length} người trong phòng</span></div>
        </div>
        {presentationLayout && presenter && <div className="meeting-call-presenter">
          <Icon name="screen" size={16} /><span><strong>{presenter.label}</strong> đang trình bày</span>
        </div>}
        <div className="meeting-call-layout">
          {mode === 'inline' && <button type="button" className="meeting-call-button" aria-label="Thu gọn cuộc họp" title="Thu gọn cuộc họp" onClick={() => setLayout('mini')}>
            <Icon name="minimize" size={18} />
          </button>}
          {mode === 'expanded' || mode === 'picture'
            ? <button ref={exitExpanded} type="button" className="meeting-call-button" aria-label={mode === 'picture' ? 'Quay về trang họp' : 'Thoát phóng to trong tab'} title={mode === 'picture' ? 'Quay về trang họp' : 'Thoát phóng to trong tab'} onClick={restore}><Icon name="arrow-left" size={18} /></button>
            : <button type="button" className="meeting-call-button" aria-label="Phóng to trong tab" title="Phóng to trong tab" onClick={() => setLayout('expanded')}><Icon name="maximize" size={18} /></button>}
          {mode === 'mini' && (visible || !pageVisible) && <button type="button" className="meeting-call-button" aria-label="Về khung họp" title="Về khung họp" onClick={restore}><Icon name="arrow-left" size={18} /></button>}
          {api && !picture && <button type="button" className="meeting-call-button" aria-label="Mở cửa sổ nổi của trình duyệt" title="Mở cửa sổ nổi của trình duyệt" disabled={openingPicture} onClick={() => void openPicture()}><Icon name="picture-in-picture" size={18} /></button>}
          {!compact && <button ref={rosterButton} type="button" className="meeting-call-button" aria-label={`Người tham gia (${participants.length})`}
            title="Người tham gia" aria-expanded={rosterOpen} aria-controls={rosterId} onClick={() => setRosterOpen(open => !open)}>
            <Icon name="users" size={18} /><span>{participants.length}</span>
          </button>}
        </div>
      </header>
      {(error || syncing || waiting || waitingRoom?.onRetry || endMeeting?.retry) && <div className="meeting-call-feedback">
        {error && <p role="alert" className="meeting-call-error">{error}</p>}
        {!error && syncing && <div role="status" className="meeting-call-sync">Đang đồng bộ lại trạng thái cuộc họp…</div>}
        {waiting && <section className="meeting-call-waiting" aria-label="Phòng chờ">
          <div className="meeting-call-waiting-copy">
            <strong role="status"><Icon name="users" size={17} />{requests.length} người đang chờ</strong>
            {requests.length > 1 ? <select aria-label="Người đang chờ" value={waiting.id} disabled={disabled}
              onChange={event => setSelectedRequest(event.target.value)}>
              {requests.map(request => <option key={request.id} value={request.id}>{request.name}</option>)}
            </select> : <span>{waiting.name}</span>}
          </div>
          <div className="meeting-call-waiting-actions">
            <button type="button" className="meeting-call-button" disabled={disabled}
              onClick={() => waitingRoom?.onDecision(waiting.id, 'DENY')}>Từ chối vào</button>
            <button type="button" className="meeting-call-button meeting-call-admit" disabled={disabled}
              onClick={() => waitingRoom?.onDecision(waiting.id, 'APPROVE')}>Cho phép vào</button>
          </div>
        </section>}
        {waitingRoom?.onRetry && <button type="button" className="meeting-call-button meeting-call-retry"
          onClick={waitingRoom.onRetry}>Thử lại duyệt vào phòng</button>}
        {endMeeting?.retry && <button type="button" className="meeting-call-button meeting-call-retry"
          disabled={endMeeting.retryBusy} onClick={endMeeting.retry}>Thử lại kết thúc cuộc họp</button>}
      </div>}
      <MeetingStage participants={participants} compact={compact} pinnedIdentity={pinnedIdentity} rosterId={rosterId} rosterOpen={!compact && !focusedShare && rosterOpen}
        focusedShare={focusedShare} onFocusShare={setFocusedShareId}
        sharedPinIdentity={sharedPinIdentity} onSharedPin={onSharedPin} pinBusy={disabled}
        onOpenRoster={() => { setRosterOpen(true); rosterButton.current?.focus(); }}
        onCloseRoster={() => { setRosterOpen(false); rosterButton.current?.focus(); }}
        onPin={identity => setPinnedIdentity(previous => previous === identity ? null : identity)} />
      <div className="meeting-call-controls" data-idle={autoHideControls && !controlsAwake} role="group" aria-label="Điều khiển cuộc họp">
        {controls.map(({ key, icon, label, short, active }) => <button type="button" className="meeting-call-button" key={key} aria-label={label} title={label} aria-pressed={active}
          data-device={key} disabled={disabled} onClick={() => onDevice(key)}>
          <Icon name={icon} size={19} />{!iconControls && <span>{short}</span>}
        </button>)}
        {audioBlocked && <button type="button" className="meeting-call-button" aria-label="Cho phép phát âm thanh" title="Cho phép phát âm thanh" disabled={disabled} onClick={onAudio}>
          <Icon name="speaker" size={19} />{!iconControls && <span>Cho phép phát âm thanh</span>}
        </button>}
        {microphoneSettings && !compact && <details className="meeting-mic-settings" onToggle={event => {
          if (event.currentTarget.open) microphoneSettings.onOpen();
        }}>
          <summary aria-label="Cài đặt micro" title="Cài đặt micro"><Icon name={iconControls ? 'filter' : 'chevron-down'} size={17} />{!iconControls && <span>Cài đặt micro</span>}</summary>
          <div className="meeting-mic-options">
            <label htmlFor={heading + '-microphone'}>Thiết bị đầu vào</label>
            <select id={heading + '-microphone'} disabled={disabled} value={microphoneSettings.selected}
              onChange={event => microphoneSettings.onSelect(event.target.value)}>
              <option value="">Micro mặc định</option>
              {microphoneSettings.inputs.map((input, index) => <option key={input.deviceId} value={input.deviceId}>{input.label || `Micro ${index + 1}`}</option>)}
            </select>
          </div>
        </details>}
        <button type="button" className="meeting-call-button meeting-call-leave" aria-label="Rời cuộc họp" title="Rời cuộc họp" disabled={disabled} onClick={onLeave}><Icon name="phone-off" size={20} />{!iconControls && <span>Rời cuộc họp</span>}</button>
        {endMeeting && <ConfirmAction danger portalTarget={host} className="meeting-call-button meeting-call-end" disabled={disabled}
          triggerLabel="Kết thúc cuộc họp" title="Kết thúc cuộc họp cho tất cả?" confirmText="Kết thúc cho tất cả"
          description="Tất cả người tham dự sẽ rời phòng. Bạn sẽ cần đặt lịch mới nếu muốn họp tiếp." onConfirm={endMeeting.confirm}>
          <Icon name="stop-circle" size={20} />{!iconControls && <span>Kết thúc</span>}
        </ConfirmAction>}
      </div>
    </section>, host)}
  </>;
}
