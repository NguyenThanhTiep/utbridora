/* global LivekitClient */
const $ = id => document.getElementById(id);
const csrf = document.querySelector('meta[name="probe-csrf"]').content;
let room;
async function post(path, body = {}) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Probe-CSRF': csrf }, body: JSON.stringify(body), cache: 'no-store' });
  const data = await r.json(); if (!r.ok) throw new Error(data.code); return data;
}
function error() { $('notice').textContent = 'Thao tác chưa thành công. Kiểm tra cấu hình, quyền thiết bị và kết nối; trạng thái provider có thể còn pending.'; }
function controls(connected) { for (const id of ['leave', 'camera', 'microphone', 'screen']) $(id).disabled = !connected; $('join').disabled = connected; $('role').disabled = connected; }
function attach(track, local = false) {
  const element = track.attach(); element.dataset.sid = track.sid ?? track.mediaStreamTrack?.id ?? '';
  if (track.kind === 'video') { element.autoplay = true; element.playsInline = true; element.muted = local; $('videos').append(element); }
  else if (!local) { element.autoplay = true; $('audio').append(element); element.play().catch(() => { $('notice').textContent = 'Trình duyệt cần bạn tương tác để phát âm thanh.'; }); }
}
function detach(track) { for (const e of track.detach()) e.remove(); }
$('join').onclick = async () => {
  $('notice').textContent = ''; $('join').disabled = true;
  try {
    const credentials = await post('/join', { role: $('role').value });
    room = new LivekitClient.Room({ adaptiveStream: true, dynacast: true });
    room.on(LivekitClient.RoomEvent.TrackSubscribed, track => attach(track));
    room.on(LivekitClient.RoomEvent.TrackUnsubscribed, detach);
    room.on(LivekitClient.RoomEvent.LocalTrackPublished, p => { if (p.track) attach(p.track, true); });
    room.on(LivekitClient.RoomEvent.LocalTrackUnpublished, p => { if (p.track) detach(p.track); });
    room.on(LivekitClient.RoomEvent.Disconnected, () => { controls(false); $('connection').textContent = 'Đã ngắt kết nối'; $('videos').replaceChildren(); $('audio').replaceChildren(); });
    room.on(LivekitClient.RoomEvent.Reconnecting, () => { $('connection').textContent = 'Đang thử kết nối lại…'; });
    room.on(LivekitClient.RoomEvent.Reconnected, () => { $('connection').textContent = 'Đã kết nối lại'; });
    await room.connect(credentials.url, credentials.token);
    credentials.token = ''; // No URL/log/storage persistence.
    controls(true); $('connection').textContent = 'Đã kết nối. Bật camera/micro khi sẵn sàng.';
  } catch { controls(false); if (room) await room.disconnect(); error(); }
};
$('leave').onclick = () => room?.disconnect();
for (const [id, enabled, method] of [['camera', 'isCameraEnabled', 'setCameraEnabled'], ['microphone', 'isMicrophoneEnabled', 'setMicrophoneEnabled'], ['screen', 'isScreenShareEnabled', 'setScreenShareEnabled']]) {
  $(id).onclick = async () => { try { await room.localParticipant[method](!room.localParticipant[enabled]); } catch { error(); } };
}
const labels = { providerConnected: 'Cloud đã phản hồi', twoParticipantsObserved: 'Provider thấy đồng thời 2 kết nối', microphoneTrackObserved: 'Có track micro', cameraTrackObserved: 'Có track camera', screenShareTrackObserved: 'Có track màn hình', attendeeRemovalAcknowledged: 'Provider xác nhận loại người dự', cleanupConfirmed: 'Đã xác nhận dọn phòng', applicationIntegrationVerified: 'Tích hợp nghiệp vụ UTBridora', realTwoHumanCallVerified: 'Đã xác minh hai người thật' };
function show(data) { $('status').textContent = Object.entries(data.observations).map(([k, v]) => `${labels[k] ?? k}: ${v ? 'Có' : 'Chưa'}`).join('\n'); }
$('refresh').onclick = async () => { try { show(await post('/status')); } catch { error(); } };
$('remove').onclick = async () => { if ($('role').value !== 'HOST') return; try { show(await post('/remove-attendee')); } catch { error(); } };
$('end').onclick = async () => { if ($('role').value !== 'HOST') return; try { show(await post('/end')); await room?.disconnect(); } catch { error(); } };
function hostButtons() { for (const id of ['remove', 'end']) $(id).disabled = $('role').value !== 'HOST'; }
$('role').onchange = hostButtons; hostButtons();
