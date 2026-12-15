import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Track} from 'livekit-client';
import {Icon} from '../workspace-ui';

export type StageParticipant = {
  identity: string; label: string; own: boolean; microphone: boolean; camera: boolean;
  tracks: {id: string; source: Track.Source; track: Track}[];
};
function Media({track, own}: {track: Track; own: boolean}) {
  const element = useRef<HTMLMediaElement>(null);
  useEffect(() => {
    const node = element.current; if (!node) return;
    track.attach(node); return () => {track.detach(node);};
  }, [track]);
  return track.kind === Track.Kind.Video
    ? <video className="meeting-media-track" ref={element as React.RefObject<HTMLVideoElement>} autoPlay playsInline muted={own}/>
    : <audio ref={element as React.RefObject<HTMLAudioElement>} autoPlay/>;
}

function SharedScreen({ track, person, compact, expanded, onExpand }: {
  track: Track; person: StageParticipant; compact: boolean; expanded: boolean; onExpand: () => void;
}) {
  const [zoom, setZoom] = useState(100);
  const [fill, setFill] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const zoomed = zoom > 100 && !compact;
  useLayoutEffect(() => {
    const frame = viewport.current;
    if (frame) frame.scrollTo((frame.scrollWidth - frame.clientWidth) / 2, (frame.scrollHeight - frame.clientHeight) / 2);
  }, [zoom, expanded, compact]);
  const fullLabel = expanded ? 'Thu khung chia sẻ' : 'Phóng to khung chia sẻ trong tab';
  return <figure aria-label={person.label + ' đang chia sẻ màn hình'} data-fill={fill}>
    <div ref={viewport} className="meeting-share-frame" data-zoomed={zoomed}
      tabIndex={zoomed ? 0 : undefined} aria-label={zoomed ? 'Vùng xem màn hình đã zoom' : undefined}
      onPointerDown={event => {
        if (!zoomed || event.button !== 0 || event.pointerType === 'touch') return;
        const frame = event.currentTarget;
        frame.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (start) event.currentTarget.scrollTo(start.left + start.x - event.clientX, start.top + start.y - event.clientY);
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <div className="meeting-share-surface" style={zoomed ? { width: zoom + '%', height: zoom + '%' } : undefined}>
        <Media track={track} own={person.own} />
      </div>
    </div>
    {!compact && <div className="meeting-share-tools" role="group" aria-label="Điều khiển màn hình chia sẻ">
      <button type="button" className="meeting-share-tool" aria-label="Thu nhỏ nội dung chia sẻ" title="Thu nhỏ" disabled={zoom === 100}
        onClick={() => setZoom(value => value - 25)}><Icon name="minimize" size={16} /></button>
      <button type="button" className="meeting-share-tool" aria-label={`Đặt lại mức zoom, hiện tại ${zoom}%`} title="Đặt lại mức zoom"
        onClick={() => setZoom(100)}>{zoom}%</button>
      <button type="button" className="meeting-share-tool" aria-label="Zoom nội dung chia sẻ" title="Zoom vào" disabled={zoom === 200}
        onClick={() => setZoom(value => value + 25)}><Icon name="plus" size={16} /></button>
      <button type="button" className="meeting-share-tool" aria-label={fill ? 'Vừa khung' : 'Lấp đầy'} title={fill ? 'Vừa khung' : 'Lấp đầy'}
        aria-pressed={fill} onClick={() => setFill(value => !value)}><Icon name="screen" size={16} /></button>
      <button type="button" className="meeting-share-tool" aria-label={fullLabel} title={fullLabel}
        onClick={onExpand}><Icon name={expanded ? 'arrow-left' : 'maximize'} size={16} /></button>
    </div>}
  </figure>;
}

function participantInitials(label: string) {
  const words = label.replace(/\s*\(Bạn\)$/, '').trim().split(/\s+/);
  return words.slice(-2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('vi');
}

function PinButton({ person, active, shared = false, showScope, disabled, onClick }: {
  person: StageParticipant; active: boolean; shared?: boolean; showScope?: boolean; disabled?: boolean; onClick: () => void;
}) {
  const action = active ? 'Bỏ ghim' : 'Ghim';
  return <button type="button" className="meeting-participant-pin" aria-pressed={active} disabled={disabled}
    aria-label={`Ghim ${person.label}${shared ? ' cho mọi người' : ''}`}
    title={`${action} ${person.label} ${shared ? 'cho mọi người' : 'trên máy tôi'}`} onClick={onClick}>
    <Icon name={active ? 'unpin' : 'pin'} size={16} />
    {showScope && <span>Cả phòng</span>}
  </button>;
}

/** Labels arrive from an authorized projection or a neutral fallback, never decoded from identity. */
export function MeetingStage({ participants, compact, pinnedIdentity, sharedPinIdentity, onSharedPin, pinBusy, focusedShare, onFocusShare, rosterId, rosterOpen, onOpenRoster, onCloseRoster, onPin }: {
  participants: StageParticipant[]; compact: boolean; pinnedIdentity: string | null; onPin: (identity: string) => void;
  sharedPinIdentity?: string | null; onSharedPin?: (identity: string | null) => void; pinBusy: boolean;
  focusedShare: string | null; onFocusShare: (id: string | null) => void;
  rosterId: string; rosterOpen: boolean; onOpenRoster: () => void; onCloseRoster: () => void;
}) {
  const [activeTile, setActiveTile] = useState<string | null>(null);
  const shares = participants.flatMap(p => p.tracks.filter(t => t.source === Track.Source.ScreenShare).map(t => ({...t, participant: p})));
  const sharedPin = participants.find(person => person.identity === sharedPinIdentity);
  const pinned = sharedPin || participants.find(person => person.identity === pinnedIdentity);
  const featured = pinned || participants.find(p => !p.own && p.camera) || participants.find(p => !p.own) || participants[0];
  const showShare = shares.length > 0 && !(compact && pinned);
  const focusLayout = !compact && (showShare || !!pinned);
  const tiles = participants.map((p, index) => <div className="meeting-participant" key={p.identity} data-pinned={p === pinned}
    data-tone={p.own ? 'self' : index % 2 ? 'slate' : 'teal'} data-actions-open={activeTile === p.identity}
    hidden={compact && p !== featured}
    onClick={event => {
      if (!(event.target as HTMLElement).closest('button')) setActiveTile(current => current === p.identity ? null : p.identity);
    }}>
    <div className="meeting-participant-video">
      {p.camera && p.tracks.some(t => t.source === Track.Source.Camera)
        ? p.tracks.filter(t => t.source === Track.Source.Camera).map(t => <Media key={t.id} track={t.track} own={p.own}/>)
        : <div className="meeting-camera-off">
          <span className="meeting-participant-avatar" aria-hidden="true">{participantInitials(p.label)}</span>
          <span className={p.camera ? undefined : 'meeting-camera-status'}>{p.camera ? 'Đang tải camera' : 'Camera đang tắt'}</span>
        </div>}
    </div>
    <span className="meeting-participant-mic" data-on={p.microphone} role="img" title={p.microphone ? 'Micro bật' : 'Micro tắt'}
      aria-label={p.microphone ? 'Micro bật' : 'Micro tắt'}><Icon name={p.microphone ? 'microphone' : 'microphone-off'} size={15} /></span>
    <div className="meeting-participant-label">
      <div className="meeting-participant-name"><strong>{p.label}</strong></div>
      <div className="meeting-participant-actions">
        {p === sharedPin && <small className="meeting-shared-pin-label">Ghim chung</small>}
        {onSharedPin
          ? <PinButton person={p} shared active={p === sharedPin} disabled={pinBusy} onClick={() => onSharedPin(p === sharedPin ? null : p.identity)} />
          : <PinButton person={p} active={p.identity === pinnedIdentity} onClick={() => onPin(p.identity)} />}
      </div>
    </div>
  </div>);
  const pinnedTile = pinned && tiles.find(tile => tile.key === pinned.identity);
  const otherTiles = pinned ? tiles.filter(tile => tile.key !== pinned.identity) : tiles;
  const sideTiles = showShare && pinnedTile ? [pinnedTile, ...otherTiles] : otherTiles;
  const visibleTiles = sideTiles.slice(0, 3);
  const remainingTiles = sideTiles.length - visibleTiles.length;
  return <div className={'meeting-stage' + (rosterOpen ? ' has-roster' : '')}>
    <div className={'meeting-stage-visual' + (showShare ? ' has-share' : '') + (pinned ? ' has-pin' : '') + (focusLayout ? ' has-focus' : '') + (focusLayout && sideTiles.length && !focusedShare ? ' has-video-strip' : '')}>
      {shares.length > 0 && <section className="meeting-presentation" aria-label="Màn hình đang chia sẻ" hidden={!showShare}>
        {(compact ? shares.slice(0, 1) : shares).map(share => <div key={share.id} className="meeting-share-panel" hidden={!!focusedShare && share.id !== focusedShare}>
          <SharedScreen track={share.track} person={share.participant} compact={compact} expanded={share.id === focusedShare}
            onExpand={() => onFocusShare(focusedShare ? null : share.id)} />
        </div>)}
      </section>}
      <div className={'meeting-media-grid' + (focusLayout ? ' is-focused' : '')} aria-label="Video người tham gia" hidden={showShare && (compact || !!focusedShare)}>
        {focusLayout ? <>
          {!showShare && pinnedTile}
          {visibleTiles.length > 0 && <div className="meeting-participant-strip">
            <div className="meeting-participant-thumbnails">{visibleTiles}</div>
            {remainingTiles > 0 && <button type="button" className="meeting-participant-more"
              aria-controls={rosterId} aria-expanded={rosterOpen} onClick={onOpenRoster}>
              <Icon name="users" size={15} />Thêm {remainingTiles} người
            </button>}
          </div>}
        </> : tiles}
      </div>
    </div>
    <aside className="meeting-roster" id={rosterId} aria-label="Danh sách người tham gia" hidden={!rosterOpen}>
      <header><h5>Người tham gia <span>{participants.length}</span></h5>
        <button type="button" className="meeting-participant-pin" aria-label="Đóng danh sách người tham gia" title="Đóng danh sách" onClick={onCloseRoster}><Icon name="close" size={16} /></button>
      </header>
      <ul>
        {participants.map(person => <li key={person.identity}>
          <span className="meeting-roster-avatar" aria-hidden="true"><Icon name="user" size={17} /></span>
          <div className="meeting-roster-person"><strong>{person.label}</strong>
            <span>{person.tracks.some(track => track.source === Track.Source.ScreenShare) ? 'Đang chia sẻ màn hình' : person.own ? 'Bạn đang trong phòng' : 'Đang trong phòng'}</span>
          </div>
          <div className="meeting-participant-actions meeting-roster-actions">
            <span data-on={person.microphone} aria-label={person.microphone ? 'Micro bật' : 'Micro tắt'} title={person.microphone ? 'Micro bật' : 'Micro tắt'}>
              <Icon name={person.microphone ? 'microphone' : 'microphone-off'} size={15} />
            </span>
            <span data-on={person.camera} aria-label={person.camera ? 'Camera bật' : 'Camera tắt'} title={person.camera ? 'Camera bật' : 'Camera tắt'}>
              <Icon name={person.camera ? 'camera' : 'camera-off'} size={15} />
            </span>
            <PinButton person={person} active={person.identity === pinnedIdentity} onClick={() => onPin(person.identity)} />
            {onSharedPin && <PinButton person={person} shared showScope active={person === sharedPin} disabled={pinBusy}
              onClick={() => onSharedPin(person === sharedPin ? null : person.identity)} />}
          </div>
        </li>)}
      </ul>
    </aside>
    {participants.flatMap(p => p.tracks.filter(t => t.track.kind === Track.Kind.Audio && !p.own)
      .map(t => <Media key={t.id} track={t.track} own={false}/>))}
  </div>;
}
