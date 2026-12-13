import { Icon } from '../workspace-ui';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { api, apiBlob, ApiError } from '../../api';
import './files.css';

type FileInfo = { fileId: string; originalName: string; scanStatus: 'PENDING' | 'CLEAN' | 'REJECTED'; sizeBytes: number };
type Upload = { key: string; file: File; previewUrl?: string; info?: FileInfo; busy: boolean; failed: boolean };
export type ChatFileSelection = { ids: string[]; ready: boolean };
export type ChatFilePickerHandle = {
  addFiles: (files: File[]) => Promise<void>;
  addFromDataTransfer: (dt: DataTransfer) => Promise<boolean>;
};

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
]);
const EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.zip': 'application/zip',
};
const ACCEPT_FILES = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xlsx,.pptx,.txt,.csv,.zip';
const MAX_FILES = 20;
const MAX_BYTES = 20 * 1024 * 1024;

function inferAllowedMime(file: File): string | null {
  if (ALLOWED_TYPES.has(file.type)) return file.type;
  const lower = (file.name || '').toLowerCase();
  for (const [ext, mime] of Object.entries(EXT_TO_MIME)) {
    if (lower.endsWith(ext)) return mime;
  }
  return null;
}

function timestampedImageName(ext: 'png' | 'jpg'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `anh-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.${ext}`;
}

async function convertImageBlobToPng(blob: Blob, baseName?: string): Promise<File> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được ảnh.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ chuyển đổi ảnh.');
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Không chuyển được ảnh sang PNG.'))), 'image/png');
    });
    const cleanBase = baseName ? baseName.replace(/\.[^.]+$/, '') : '';
    const fileName = cleanBase ? `${cleanBase}.png` : timestampedImageName('png');
    return new File([pngBlob], fileName, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function normalizeIncomingFile(file: File): Promise<File | null> {
  if (!file.size) return null;
  const matchedMime = inferAllowedMime(file);
  if (matchedMime) {
    const needsName = !file.name || file.name === 'image.png' || file.name === 'blob';
    if (needsName && matchedMime.startsWith('image/')) {
      const ext = matchedMime === 'image/jpeg' ? 'jpg' : 'png';
      return new File([file], timestampedImageName(ext), { type: matchedMime });
    }
    if (file.type !== matchedMime) {
      return new File([file], file.name, { type: matchedMime });
    }
    return file;
  }
  if (file.type.startsWith('image/')) {
    return convertImageBlobToPng(file, file.name);
  }
  return null;
}

function extractImageUrlFromDataTransfer(dt: DataTransfer): string | null {
  const html = dt.getData('text/html');
  if (html) {
    const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match?.[1]) {
      const decoded = match[1].replace(/&amp;/g, '&').trim();
      if (/^(https?:|data:image\/|blob:)/i.test(decoded)) return decoded;
    }
  }
  const uriList = dt.getData('text/uri-list') || dt.getData('text/plain') || '';
  for (const rawLine of uriList.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (/^data:image\//i.test(line) || /^blob:/i.test(line)) return line;
    if (/^https?:\/\/.+\.(png|jpe?g|webp|gif|bmp|avif)(\?.*)?$/i.test(line)) return line;
  }
  return null;
}

function isImageName(name?: string): boolean {
  return !!name && /\.(png|jpe?g)$/i.test(name);
}

export const ChatFilePicker = forwardRef<
  ChatFilePickerHandle,
  { roomId: string; locked: boolean; changed: (value: ChatFileSelection) => void; denied: (e: unknown) => boolean }
>(function ChatFilePicker({ roomId, locked, changed, denied }, ref) {
  const [items, setItems] = useState<Upload[]>([]), [error, setError] = useState('');
  const live = useRef(true), checking = useRef(false);
  const itemsRef = useRef<Upload[]>(items);
  itemsRef.current = items;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      itemsRef.current.forEach(item => { if (item.previewUrl) URL.revokeObjectURL(item.previewUrl); });
    };
  }, []);

  useEffect(() => {
    changed({
      ids: items.flatMap(item => (item.info ? [item.info.fileId] : [])),
      ready: items.every(item => !item.busy && !item.failed && item.info?.scanStatus === 'CLEAN'),
    });
  }, [items, changed]);

  const upload = useCallback(async (item: Upload) => {
    setItems(old => old.map(value => (value.key === item.key ? { ...value, busy: true, failed: false } : value)));
    const body = new FormData();
    body.append('file', item.file);
    body.append('resourceType', 'CONVERSATION');
    body.append('resourceId', roomId);
    body.append('purpose', 'CHAT_ATTACHMENT');
    try {
      const info = await api<FileInfo>('/files', { method: 'POST', headers: { 'Idempotency-Key': item.key }, body });
      if (live.current) setItems(old => old.map(value => (value.key === item.key ? { ...value, info, busy: false } : value)));
    } catch (e) {
      if (!live.current || denied(e)) return;
      setItems(old => old.map(value => (value.key === item.key ? { ...value, busy: false, failed: true } : value)));
      setError('Chưa tải được tệp. Thử lại hoặc bỏ tệp khỏi tin nhắn.');
    }
  }, [roomId, denied]);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (checking.current || locked) return;
      checking.current = true;
      try {
        for (const item of items.filter(value => value.info?.scanStatus === 'PENDING')) {
          const info = await api<FileInfo>(`/files/${item.info!.fileId}/metadata`);
          if (live.current) setItems(old => old.map(value => (value.key === item.key ? { ...value, info } : value)));
        }
      } catch (e) {
        if (live.current && !denied(e)) setError('Chưa kiểm tra được tệp. Đang chờ kết quả quét.');
      } finally {
        checking.current = false;
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [items, locked, denied]);

  const addFiles = useCallback(async (rawFiles: File[]) => {
    if (!rawFiles.length || locked) return;
    if (itemsRef.current.length + rawFiles.length > MAX_FILES) {
      setError('Chọn tối đa 20 tệp (Ảnh, PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP), mỗi tệp không quá 20 MB.');
      return;
    }
    const normalized: File[] = [];
    for (const file of rawFiles) {
      try {
        const ready = await normalizeIncomingFile(file);
        if (!ready || !ready.size || ready.size > MAX_BYTES) {
          setError('Hỗ trợ Ảnh, PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP; tối đa 20 tệp, mỗi tệp không quá 20 MB.');
          return;
        }
        normalized.push(ready);
      } catch {
        setError('Không xử lý được ảnh vừa dán hoặc kéo thả.');
        return;
      }
    }
    if (!normalized.length || !live.current) return;
    setError('');
    const next: Upload[] = normalized.map(file => ({
      file,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
      key: crypto.randomUUID(),
      busy: true,
      failed: false,
    }));
    setItems(old => [...old, ...next]);
    next.forEach(item => void upload(item));
  }, [locked, upload]);

  const addFromDataTransfer = useCallback(async (dt: DataTransfer): Promise<boolean> => {
    if (locked) return false;
    const directFiles: File[] = [];
    if (dt.items && dt.items.length > 0) {
      for (const item of Array.from(dt.items)) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) directFiles.push(file);
        }
      }
    }
    if (!directFiles.length && dt.files && dt.files.length > 0) {
      directFiles.push(...Array.from(dt.files));
    }
    if (directFiles.length > 0) {
      await addFiles(directFiles);
      return true;
    }
    const imageUrl = extractImageUrlFromDataTransfer(dt);
    if (!imageUrl) return false;
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error('Fetch failed');
      const blob = await response.blob();
      if (!blob.type.startsWith('image/') && !imageUrl.startsWith('data:image/')) {
        setError('Liên kết vừa kéo không phải ảnh hợp lệ.');
        return true;
      }
      const ext = blob.type === 'image/jpeg' ? 'jpg' : 'png';
      const file = ALLOWED_TYPES.has(blob.type)
        ? new File([blob], timestampedImageName(ext), { type: blob.type })
        : await convertImageBlobToPng(blob);
      await addFiles([file]);
      return true;
    } catch {
      setError('Trang nguồn chặn kéo trực tiếp ảnh. Bạn hãy chuột phải vào ảnh → Sao chép hình ảnh rồi dán bằng Ctrl + V.');
      return true;
    }
  }, [locked, addFiles]);

  useImperativeHandle(ref, () => ({ addFiles, addFromDataTransfer }), [addFiles, addFromDataTransfer]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  function select(files: FileList | null) {
    if (!files || locked) return;
    void addFiles(Array.from(files));
  }

  function remove(item: Upload) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setItems(old => old.filter(value => value.key !== item.key));
  }

  function clearAll() {
    if (locked) return;
    items.forEach(item => {
      if (!item.busy && item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setItems(old => old.filter(item => item.busy));
    setError('');
  }

  const imageCount = items.filter(item => !!item.previewUrl).length;
  const docCount = items.length - imageCount;
  const summaryLabel = [
    imageCount > 0 ? `${imageCount} ảnh` : '',
    docCount > 0 ? `${docCount} tệp` : '',
  ].filter(Boolean).join(' · ');

  return <div className="chat-files">
    <label className="ws-upload"><span><Icon name="plus" size={18}/>Đính kèm tệp</span><small>Chọn tệp từ máy tính</small><input ref={fileInputRef} aria-label="Đính kèm tệp" type="file" multiple accept={ACCEPT_FILES} disabled={locked || items.length >= MAX_FILES} onChange={e => { select(e.target.files); e.target.value = ''; }} /></label>
    <small>Tối đa 20 tệp (Ảnh, PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP), 20 MB mỗi tệp.</small>
    {error && <p role="alert">{error}</p>}
    {items.length > 0 && (
      <div className="chat-files-tray">
        <div className="chat-files-tray-head">
          <strong>{summaryLabel}</strong>
          <button type="button" className="chat-files-clear-all" disabled={locked || items.every(i => i.busy)} onClick={clearAll}>
            Xóa tất cả
          </button>
        </div>
        <div className="chat-files-grid">
          {items.map(item => {
            const statusText = item.busy
              ? 'Đang tải…'
              : item.failed
              ? 'Lỗi tải'
              : item.info?.scanStatus === 'CLEAN'
              ? ''
              : item.info?.scanStatus === 'REJECTED'
              ? 'Bị từ chối'
              : 'Đang quét…';
            return (
              <div key={item.key} className={'chat-file-tile' + (item.previewUrl ? ' is-image' : ' is-doc') + (item.failed ? ' is-failed' : '')}>
                {item.previewUrl ? (
                  <img className="chat-file-tile-img" src={item.previewUrl} alt={item.file.name} title={item.file.name} />
                ) : (
                  <div className="chat-file-tile-doc" title={item.file.name}>
                    <Icon name="file" size={18} />
                    <span>{item.file.name}</span>
                  </div>
                )}
                <div className="chat-file-tile-actions">
                  {item.failed && (
                    <button type="button" className="chat-file-tile-btn" title="Thử tải lại" aria-label={`Thử tải lại ${item.file.name}`} disabled={locked} onClick={() => void upload(item)}>
                      <Icon name="refresh" size={13} />
                    </button>
                  )}
                  <button type="button" className="chat-file-tile-btn is-delete" title="Xóa" aria-label={`Bỏ tệp ${item.file.name}`} disabled={locked || item.busy} onClick={() => remove(item)}>
                    <Icon name="close" size={13} />
                  </button>
                </div>
                {statusText && <span className="chat-file-tile-status">{statusText}</span>}
              </div>
            );
          })}
          {!locked && items.length < MAX_FILES && (
            <button type="button" className="chat-file-add-tile" aria-label="Thêm ảnh hoặc tệp" title="Thêm ảnh hoặc tệp" onClick={() => fileInputRef.current?.click()}>
              <Icon name="plus" size={22} />
            </button>
          )}
        </div>
      </div>
    )}
  </div>;
});

export function ChatAttachment({ fileId, refresh }: { fileId: string; refresh: () => void }) {
  const [info, setInfo] = useState<FileInfo | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    const controller = new AbortController();
    void api<FileInfo>(`/files/${fileId}/metadata`, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setInfo(value); })
      .catch(() => { if (!controller.signal.aborted) setError('Tệp không còn khả dụng.'); });
    return () => { live.current = false; controller.abort(); };
  }, [fileId]);

  useEffect(() => {
    if (!info || info.scanStatus !== 'CLEAN' || !isImageName(info.originalName)) return;
    let active = true;
    let objectUrl: string | null = null;
    void apiBlob(`/files/${fileId}/content`).then(blob => {
      if (!active || !blob.type.startsWith('image/')) return;
      objectUrl = URL.createObjectURL(blob);
      setImageUrl(objectUrl);
    }).catch(() => { /* Keep download button available even if inline preview fails. */ });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, info]);

  async function download() {
    setBusy(true); setError('');
    try {
      const blob = await apiBlob(`/files/${fileId}/content`);
      if (!live.current) return;
      const url = URL.createObjectURL(blob), anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = info?.originalName || 'tep-dinh-kem';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (live.current) {
        setError('Chưa tải được tệp hoặc quyền truy cập đã thay đổi.');
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) refresh();
      }
    } finally {
      if (live.current) setBusy(false);
    }
  }

  return <div className="chat-attachment">
    {imageUrl && (
      <a className="chat-attachment-image-link" href={imageUrl} target="_blank" rel="noopener noreferrer" title="Nhấn để xem ảnh lớn">
        <img className="chat-attachment-image" src={imageUrl} alt={info?.originalName || 'Ảnh đính kèm'} />
      </a>
    )}
    <button type="button" className="secondary" disabled={!info || info.scanStatus !== 'CLEAN' || busy} onClick={() => void download()}>
      <Icon name="download" size={16}/>{busy ? 'Đang tải…' : `Tải tệp ${info?.originalName || fileId.slice(0, 8)}`}
    </button>
    {error && <small role="alert">{error}</small>}
  </div>;
}
