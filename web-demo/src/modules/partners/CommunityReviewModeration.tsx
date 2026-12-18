import { useEffect, useState } from 'react';
import { api, send } from '../../api';

type Status = 'PUBLISHED' | 'REJECTED' | 'PENDING';
type Audience = 'SCHOOL_STAFF' | 'ENTERPRISE' | 'STUDENT';
type Decision = 'PUBLISH' | 'REJECT' | 'HIDE';
type Review = { id: string; audience: Audience; publicName: string | null; rating: number; message: string; version: number };
type Queue = { items: Review[]; hasNext: boolean };

const labels: Record<Audience, string> = {
  SCHOOL_STAFF: 'Nhà trường', ENTERPRISE: 'Doanh nghiệp', STUDENT: 'Sinh viên',
};

export function CommunityReviewModeration() {
  const [status, setStatus] = useState<Status>('PUBLISHED');
  const [audience, setAudience] = useState<'ALL' | Audience>('ALL');
  const [rating, setRating] = useState<number>(0);
  const [page, setPage] = useState(0);
  const [revision, reload] = useState(0);
  const [queue, setQueue] = useState<Queue | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState('');
  const endpoint = '/admin/community-reviews';

  useEffect(() => {
    const controller = new AbortController();
    setQueue(null);
    setLoadError('');
    const params = new URLSearchParams({ status, page: String(page) });
    if (audience !== 'ALL') params.set('audience', audience);
    if (rating >= 1 && rating <= 5) params.set('rating', String(rating));
    void api<Queue>(`${endpoint}?${params.toString()}`, { signal: controller.signal })
      .then(result => {
        if (controller.signal.aborted) return;
        if (!result.items.length && page > 0) setPage(page - 1);
        else setQueue(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('Không tải được danh sách đánh giá.');
      });
    return () => controller.abort();
  }, [status, audience, rating, page, revision]);

  async function moderate(review: Review, decision: Decision) {
    setBusy(true);
    setFeedback('');
    try {
      await send<void>(`${endpoint}/${review.id}/decision`, 'POST', { decision, version: review.version });
      setFeedback({ PUBLISH: 'Đã hiển thị lại đánh giá.', REJECT: 'Đã từ chối đánh giá.', HIDE: 'Đã ẩn đánh giá khỏi trang công khai.' }[decision]);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Không lưu được quyết định.');
    } finally {
      setBusy(false);
      reload(value => value + 1);
    }
  }

  return <section className="panel stack" aria-label="Quản lý đánh giá cộng đồng">
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
      <label style={{ minWidth: 180 }}>Trạng thái
        <select value={status} disabled={busy} onChange={event => {
          setStatus(event.target.value as Status);
          setPage(0);
          setFeedback('');
        }}>
          <option value="PUBLISHED">Đang hiển thị</option>
          <option value="REJECTED">Đã ẩn</option>
          <option value="PENDING">Chờ duyệt (cũ)</option>
        </select>
      </label>
      <label style={{ minWidth: 170 }}>Phân loại
        <select value={audience} disabled={busy} onChange={event => {
          setAudience(event.target.value as 'ALL' | Audience);
          setPage(0);
          setFeedback('');
        }}>
          <option value="ALL">Tất cả phân loại</option>
          <option value="SCHOOL_STAFF">Nhà trường</option>
          <option value="ENTERPRISE">Doanh nghiệp</option>
          <option value="STUDENT">Sinh viên</option>
        </select>
      </label>
      <label style={{ minWidth: 150 }}>Số sao
        <select value={rating} disabled={busy} onChange={event => {
          setRating(Number(event.target.value));
          setPage(0);
          setFeedback('');
        }}>
          <option value={0}>Tất cả sao</option>
          <option value={5}>5 ★</option>
          <option value={4}>4 ★</option>
          <option value={3}>3 ★</option>
          <option value={2}>2 ★</option>
          <option value={1}>1 ★</option>
        </select>
      </label>
    </div>
    {feedback && <p role="status">{feedback}</p>}
    {loadError ? <div className="stack"><p role="alert">{loadError}</p>
      <button type="button" className="secondary" onClick={() => reload(value => value + 1)}>Thử lại</button>
    </div> : !queue ? <p role="status">Đang tải đánh giá…</p> : <>
      {!queue.items.length && <p>Chưa có đánh giá nào khớp bộ lọc hiện tại.</p>}
      {queue.items.map(review => <article key={review.id} className="panel stack">
        <strong>{review.publicName || labels[review.audience]} · {labels[review.audience]} · {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)} ({review.rating}/5)</strong>
        <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{review.message}</p>
        <div className="partner-actions">
          {status === 'PUBLISHED' ? (
            <button type="button" className="secondary" disabled={busy} onClick={() => void moderate(review, 'HIDE')}>Ẩn đánh giá</button>
          ) : status === 'REJECTED' ? (
            <button type="button" disabled={busy} onClick={() => void moderate(review, 'PUBLISH')}>Hiện lại đánh giá</button>
          ) : <>
            <button type="button" disabled={busy} onClick={() => void moderate(review, 'PUBLISH')}>Công bố</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => void moderate(review, 'REJECT')}>Ẩn</button>
          </>}
        </div>
      </article>)}
      {(page > 0 || queue.hasNext) && <div className="partner-actions">
        <button type="button" className="secondary" disabled={busy || page === 0} onClick={() => setPage(page - 1)}>Trang trước</button>
        <button type="button" className="secondary" disabled={busy || !queue.hasNext} onClick={() => setPage(page + 1)}>Trang sau</button>
      </div>}
    </>}
  </section>;
}
