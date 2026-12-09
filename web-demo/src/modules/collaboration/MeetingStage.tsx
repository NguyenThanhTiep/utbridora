import {useEffect, useRef} from 'react';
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

/** Labels arrive from an authorized projection or a neutral fallback, never decoded from identity. */
export function MeetingStage({participants}: {participants: StageParticipant[]}) {
  const shares = participants.flatMap(p => p.tracks.filter(t => t.source === Track.Source.ScreenShare).map(t => ({...t, participant: p})));
  return <div className={'meeting-stage' + (shares.length ? ' has-share' : '')}>
    {shares.length > 0 && <section className="meeting-presentation" aria-label="Màn hình đang chia sẻ">
      {shares.map(s => <figure key={s.id}><figcaption><Icon name="screen" size={16}/>{s.participant.label} · Chia sẻ màn hình</figcaption>
        <Media track={s.track} own={s.participant.own}/></figure>)}
    </section>}
    <div className="meeting-media-grid" aria-label="Người tham dự">
      {participants.map(p => <div className="meeting-participant" key={p.identity}>
        {p.camera ? p.tracks.filter(t => t.source === Track.Source.Camera).map(t => <Media key={t.id} track={t.track} own={p.own}/>)
          : <div className="meeting-camera-off"><Icon name="user" size={36}/><span>Camera đang tắt</span></div>}
        <p><strong>{p.label}</strong><span>{p.microphone ? 'Micro bật' : 'Micro tắt'} · {p.camera ? 'Camera bật' : 'Camera tắt'}</span></p>
      </div>)}
    </div>
    {participants.flatMap(p => p.tracks.filter(t => t.track.kind === Track.Kind.Audio && !p.own)
      .map(t => <Media key={t.id} track={t.track} own={false}/>))}
  </div>;
}
