import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../api';
import { Notice } from '../../components';
import { workflowRead, workflowError } from '../internship/workflow-api';
import './matching-statistics.css';

type Statistics = { totalExecutions: number; distinctActors: number; firstExecutionAt: string | null; lastExecutionAt: string | null };
type DemandOption = { id: string; title: string };
type DateRange = { from: string; until: string; query: string };

function localDateTime(value: Date) {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function lastThirtyDays(): DateRange {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 30);
  const query = new URLSearchParams({ from: start.toISOString(), until: end.toISOString() }).toString();
  return { from: localDateTime(start), until: localDateTime(end), query };
}

const time = (value: string | null) => value ? new Date(value).toLocaleString('vi-VN') : 'Chưa có';

export function MatchingStatistics() {
  const [initialRange] = useState(lastThirtyDays);
  const [demandId, setDemandId] = useState('');
  const [demandSearch, setDemandSearch] = useState('');
  const [from, setFrom] = useState(initialRange.from);
  const [until, setUntil] = useState(initialRange.until);
  const [query, setQuery] = useState<string | null>(initialRange.query);
  const [revision, setRevision] = useState(0);
  const [demands, setDemands] = useState<DemandOption[]>([]);
  const [value, setValue] = useState<Statistics>();
  const [error, setError] = useState('');
  const [demandError, setDemandError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void workflowRead<DemandOption[]>('/admin/matching-statistics/demands', undefined, controller.signal)
      .then(items => { if (!controller.signal.aborted && Array.isArray(items)) setDemands(items); })
      .catch(() => { /* Statistics remain usable without the optional demand filter. */ });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setValue(undefined);
    setError('');
    setLoading(query !== null);
    if (query === null) return;
    const controller = new AbortController();
    void workflowRead<Statistics>('/admin/matching-statistics' + (query ? '?' + query : ''), undefined, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (![result.totalExecutions, result.distinctActors].every(number => Number.isSafeInteger(number) && number >= 0)
        || result.distinctActors > result.totalExecutions
        || [result.firstExecutionAt, result.lastExecutionAt].some(item => item !== null && !Number.isFinite(Date.parse(item)))
        || (result.totalExecutions === 0 ? result.firstExecutionAt !== null || result.lastExecutionAt !== null
          : !result.firstExecutionAt || !result.lastExecutionAt || Date.parse(result.firstExecutionAt) > Date.parse(result.lastExecutionAt))) {
        throw new Error('Invalid statistics');
      }
      setValue(result);
    }).catch(problem => {
      if (!controller.signal.aborted) {
        setValue(undefined);
        setError(problem instanceof ApiError && [401, 403].includes(problem.status)
          ? 'Bạn không có quyền xem thống kê đối chiếu toàn hệ thống.' : workflowError(problem));
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, revision]);

  const edit = (update: () => void) => {
    setQuery(null);
    setValue(undefined);
    setError('');
    update();
  };

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValue(undefined);
    setError('');
    if (demandSearch.trim() && !demandId) {
      setDemandError('Hãy chọn nhu cầu trong danh sách gợi ý.');
      return;
    }
    setDemandError('');
    const start = from ? new Date(from) : null;
    const end = until ? new Date(until) : null;
    if ((start && !Number.isFinite(start.getTime())) || (end && !Number.isFinite(end.getTime())) || (start && end && start >= end)) {
      setError('Thời điểm bắt đầu phải trước thời điểm kết thúc.');
      return;
    }
    const params = new URLSearchParams();
    if (demandId) params.set('demandId', demandId);
    if (start) params.set('from', start.toISOString());
    if (end) params.set('until', end.toISOString());
    setQuery(params.toString());
    setRevision(number => number + 1);
  };

  const clearFilters = () => {
    const range = lastThirtyDays();
    setDemandId('');
    setDemandSearch('');
    setFrom(range.from);
    setUntil(range.until);
    setDemandError('');
    setError('');
    setQuery(range.query);
    setRevision(number => number + 1);
  };

  const selectDemand = (text: string) => {
    setDemandSearch(text);
    const option = demands.find(item => `${item.title} · ${item.id.slice(0, 8)}` === text);
    setDemandId(option?.id ?? '');
    setDemandError('');
  };

  return <section className="panel stack matching-statistics" aria-label="Thống kê đối chiếu">
    <h2>Thống kê đối chiếu</h2>
    <p>Tổng hợp các lần đối chiếu hoàn tất đã ghi nhận trong nhật ký hệ thống. Số lượt này không thể hiện số sinh viên, số nhu cầu riêng biệt hoặc chất lượng mô hình AI.</p>
    <form onSubmit={applyFilters}>
      <div className="matching-statistics-filters">
        <label htmlFor="matching-demand-search">Nhu cầu (không bắt buộc)
          <input id="matching-demand-search" aria-label="Tìm nhu cầu theo tên" list="matching-demand-options" value={demandSearch}
            placeholder="Tìm theo tên nhu cầu" onChange={event => edit(() => selectDemand(event.target.value))} />
          <datalist id="matching-demand-options">
            {demands.map(item => <option key={item.id} value={`${item.title} · ${item.id.slice(0, 8)}`} />)}
          </datalist>
          {demandError && <span className="matching-statistics-field-error" role="alert">{demandError}</span>}
        </label>
        <label htmlFor="matching-statistics-from">Từ thời điểm
          <input id="matching-statistics-from" aria-label="Từ thời điểm" type="datetime-local" step="60" value={from}
            onChange={event => edit(() => setFrom(event.target.value))} />
        </label>
        <label htmlFor="matching-statistics-until">Đến trước thời điểm
          <input id="matching-statistics-until" aria-label="Đến trước thời điểm" type="datetime-local" step="60" value={until}
            onChange={event => edit(() => setUntil(event.target.value))} />
        </label>
      </div>
      <p className="matching-statistics-help">Mặc định hiển thị 30 ngày gần nhất. Thời gian theo múi giờ trên máy này; thời điểm kết thúc không được tính vào khoảng thống kê.</p>
      <div className="button-row matching-statistics-actions">
        <button disabled={loading}>Tải thống kê đối chiếu</button>
        <button type="button" className="secondary" onClick={clearFilters}>Đặt lại bộ lọc</button>
      </div>
    </form>
    <Notice message={error} tone="error" />
    {loading && <p role="status">Đang tải thống kê…</p>}
    {value && <div aria-label="Kết quả thống kê đối chiếu">
      <dl className="matching-statistics-values">
        <div><dt>Lượt đối chiếu hoàn tất</dt><dd>{value.totalExecutions.toLocaleString('vi-VN')}</dd></div>
        <div><dt>Người thực thi khác nhau</dt><dd>{value.distinctActors.toLocaleString('vi-VN')}</dd></div>
        <div><dt>Lần đầu trong khoảng</dt><dd>{time(value.firstExecutionAt)}</dd></div>
        <div><dt>Lần gần nhất trong khoảng</dt><dd>{time(value.lastExecutionAt)}</dd></div>
      </dl>
      {value.totalExecutions === 0 && <p>Chưa có lượt đối chiếu hoàn tất trong khoảng thời gian này.</p>}
    </div>}
  </section>;
}
