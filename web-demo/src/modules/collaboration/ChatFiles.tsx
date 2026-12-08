import {Icon} from '../workspace-ui';
import { useEffect, useRef, useState } from 'react';
import { api, apiBlob, ApiError } from '../../api';
import './files.css';

type FileInfo = { fileId: string; originalName: string; scanStatus: 'PENDING' | 'CLEAN' | 'REJECTED'; sizeBytes: number };
type Upload = { key: string; file: File; info?: FileInfo; busy: boolean; failed: boolean };
export type ChatFileSelection = { ids: string[]; ready: boolean };

export function ChatFilePicker({ roomId, locked, changed, denied }: { roomId: string; locked: boolean; changed: (value: ChatFileSelection) => void; denied: (e: unknown) => boolean }) {
  const [items, setItems] = useState<Upload[]>([]), [error, setError] = useState('');
  const live = useRef(true), checking = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { changed({ ids: items.flatMap(item => item.info ? [item.info.fileId] : []), ready: items.every(item => !item.busy && !item.failed && item.info?.scanStatus === 'CLEAN') }); }, [items, changed]);
  async function upload(item: Upload) {
    setItems(old => old.map(value => value.key === item.key ? { ...value, busy: true, failed: false } : value));
    const body = new FormData(); body.append('file', item.file); body.append('resourceType', 'CONVERSATION'); body.append('resourceId', roomId); body.append('purpose', 'CHAT_ATTACHMENT');
    try {
      const info = await api<FileInfo>('/files', { method: 'POST', headers: { 'Idempotency-Key': item.key }, body });
      if (live.current) setItems(old => old.map(value => value.key === item.key ? { ...value, info, busy: false } : value));
    } catch (e) {
      if (!live.current || denied(e)) return;
      setItems(old => old.map(value => value.key === item.key ? { ...value, busy: false, failed: true } : value)); setError('Chưa tải được tệp. Thử lại hoặc bỏ tệp khỏi tin nhắn.');
    }
  }
  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (checking.current || locked) return;
      checking.current = true;
      try {
        for (const item of items.filter(value => value.info?.scanStatus === 'PENDING')) {
          const info = await api<FileInfo>(`/files/${item.info!.fileId}/metadata`);
          if (live.current) setItems(old => old.map(value => value.key === item.key ? { ...value, info } : value));
        }
      } catch (e) { if (live.current && !denied(e)) setError('Chưa kiểm tra được tệp. Đang chờ kết quả quét.'); }
      finally { checking.current = false; }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [items, locked]);
  function select(files: FileList | null) {
    if (!files || locked) return;
    const selected = Array.from(files);
    if (items.length + selected.length > 5 || selected.some(file => !file.size || file.size > 10 * 1024 * 1024 || !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type))) {
      setError('Chọn tối đa 5 tệp PDF, PNG hoặc JPG, mỗi tệp không quá 10 MiB.'); return;
    }
    setError(''); const next = selected.map(file => ({ file, key: crypto.randomUUID(), busy: true, failed: false }));
    setItems(old => [...old, ...next]); next.forEach(item => void upload(item));
  }
  return <div className="chat-files">
    <label className="ws-upload"><span><Icon name="plus" size={18}/>Đính kèm tệp</span><small>Chọn tệp từ máy tính</small><input aria-label="Đính kèm tệp" type="file" multiple accept="application/pdf,image/png,image/jpeg" disabled={locked || items.length >= 5} onChange={e => { select(e.target.files); e.target.value = ''; }} /></label>
    <small>Tối đa 5 tệp PDF/PNG/JPG, 10 MiB mỗi tệp. Chờ quét an toàn trước khi gửi.</small>
    {error && <p role="alert">{error}</p>}
    <ul>{items.map(item => <li key={item.key}><span><Icon name="file" size={16}/>{item.file.name} — {item.busy ? 'Đang tải…' : item.failed ? 'Tải chưa thành công' : item.info?.scanStatus === 'CLEAN' ? 'Sẵn sàng' : item.info?.scanStatus === 'REJECTED' ? 'Tệp bị từ chối' : 'Đang quét…'}</span><small className="chat-file-size">{item.file.size<1024*1024?Math.ceil(item.file.size/1024)+' KiB':(item.file.size/1024/1024).toLocaleString('vi-VN',{maximumFractionDigits:1})+' MiB'}</small>
      {item.failed && <button type="button" className="secondary" disabled={locked} onClick={() => void upload(item)}>Thử tải lại</button>}
      <button type="button" className="secondary" disabled={locked || item.busy} onClick={() => setItems(old => old.filter(value => value.key !== item.key))}>Bỏ tệp {item.file.name}</button>
    </li>)}</ul>
  </div>;
}

export function ChatAttachment({ fileId, refresh }: { fileId: string; refresh: () => void }) {
  const [info, setInfo] = useState<FileInfo | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true; const controller = new AbortController();
    void api<FileInfo>(`/files/${fileId}/metadata`, { signal: controller.signal }).then(value => { if (!controller.signal.aborted) setInfo(value); }).catch(() => { if (!controller.signal.aborted) setError('Tệp không còn khả dụng.'); });
    return () => { live.current = false; controller.abort(); };
  }, [fileId]);
  async function download() {
    setBusy(true); setError('');
    try {
      const blob = await apiBlob(`/files/${fileId}/content`);
      if (!live.current) return;
      const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = info?.originalName || 'tep-dinh-kem'; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { if (live.current) { setError('Chưa tải được tệp hoặc quyền truy cập đã thay đổi.'); if (e instanceof ApiError && [401, 403, 404].includes(e.status)) refresh(); } }
    finally { if (live.current) setBusy(false); }
  }
  return <div className="chat-attachment"><button type="button" className="secondary" disabled={!info || info.scanStatus !== 'CLEAN' || busy} onClick={() => void download()}><Icon name="download" size={16}/>{busy ? 'Đang tải…' : `Tải tệp ${info?.originalName || fileId.slice(0, 8)}`}</button>{error && <small role="alert">{error}</small>}</div>;
}
