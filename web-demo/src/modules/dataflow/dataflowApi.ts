import { ApiError, getCsrf, pauseSession, type FieldError } from '../../api';
import { withRequestDeadline } from '../../requestDeadline';
import type { Confirmation, ConfirmationRequest, Delivery, EventHistory, HandoffRequest,
  Overview, Pending, Refresh, RefreshRequest, Scope } from './contracts';

const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === 'string' ? value : null;
const code = (value: unknown) => typeof value === 'string' && /^[A-Z][A-Z0-9_]{1,100}$/.test(value) ? value : null;
export class DataflowError extends ApiError {
  constructor(status: number, message: string, correlation: string | null, errorCode: string | null,
    public reason: string | null, fields: FieldError[], retryAfter: number | null) {
    super(status, message, correlation, errorCode, fields, retryAfter);
  }
  get clearsScope() { return [401, 403, 404].includes(this.status); }
}
export async function dataflowError(response: Response): Promise<DataflowError> {
  const body = object(await response.json().catch(() => null));
  const nested = object(body.error), envelope = Object.keys(nested).length ? nested : body;
  const errorCode = code(envelope.code) || code(body.errorCode) || code(body.error);
  const rawFields = envelope.fields ?? body.fieldErrors;
  const fields: FieldError[] = Array.isArray(rawFields) ? rawFields.flatMap(raw => {
    const f = object(raw);
    return typeof f.field === 'string' && typeof f.message === 'string'
      ? [{ field: f.field, message: f.message, code: code(f.code) || 'INVALID' }] : [];
  }) : Object.entries(object(rawFields)).flatMap(([field, value]) => typeof value === 'string'
    ? [{ field, message: value, code: 'INVALID' }] : []);
  const messages: Record<number, string> = {
    400: 'Yêu cầu chưa hợp lệ. Kiểm tra các trường được đánh dấu.',
    401: 'Phiên đã hết hạn. Đăng nhập lại để đọc trạng thái hiện hành.',
    403: 'Quyền hoặc mã bảo vệ đã thay đổi. Xác nhận lại phiên đăng nhập.',
    404: 'Không còn quyền đọc dữ liệu trong phạm vi này.',
    409: 'Dữ liệu hoặc lệnh đã thay đổi. Lựa chọn được giữ; làm mới và xem trước lại.',
    422: 'Chưa đủ điều kiện nghiệp vụ. Kiểm tra nguồn, lựa chọn và cảnh báo.',
    429: 'Có quá nhiều yêu cầu. Chờ rồi thực hiện lại khi phù hợp.',
    503: 'Chưa lấy được kết quả tin cậy. Giữ lựa chọn; đối soát trước khi gửi lại lệnh ghi.',
  };
  const retry = response.headers.get('Retry-After'), seconds = retry === null ? null : Number(retry);
  return new DataflowError(response.status, messages[response.status] || 'Không xử lý được yêu cầu DataFlow.',
    text(envelope.correlationId) || text(body.requestId) || response.headers.get('X-Request-ID'), errorCode,
    code(envelope.reason), fields, seconds !== null && Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : null);
}

let paused = false;
if (typeof window !== 'undefined') {
  window.addEventListener('session-expired', () => { paused = true; });
  window.addEventListener('session-restored', () => { paused = false; });
}
/** Same-origin native gateway only. A mutation is sent once; 202 remains pending. */
async function request<T>(path: string, init: RequestInit = {}): Promise<{ status: number; data: T }> {
  if (paused) throw new DataflowError(401, 'Đăng nhập lại để tiếp tục.', null, 'SESSION_EXPIRED', null, [], null);
  return withRequestDeadline(init, async bounded => {
    const headers = new Headers(bounded.headers);
    headers.set('Accept', 'application/json');
    if (bounded.method === 'POST') {
      const csrf = await getCsrf(bounded.signal);
      headers.set(csrf.headerName, csrf.token);
      headers.set('Content-Type', 'application/json');
    }
    const response = await fetch('/api/v1/dataflow/' + path, {
      ...bounded, headers, credentials: 'include', cache: 'no-store', redirect: 'error',
    });
    if (!response.ok) {
      const failure = await dataflowError(response);
      if (failure.clearsScope && typeof window !== 'undefined') window.dispatchEvent(new Event('dataflow:scope-invalid'));
      if (response.status === 401 || response.status === 403 && failure.errorCode?.includes('CSRF')) pauseSession();
      throw failure;
    }
    return { status: response.status, data: await response.json() as T };
  });
}
function read(scope: Scope, view: 'overview' | 'evidence' | 'report' | 'history', signal: AbortSignal, cursor?: string) {
  return 'work-preview?' + new URLSearchParams({ ...scope, view, limit: '20', ...(cursor ? { cursor } : {}) });
}
export const readOverview = async (scope: Scope, signal: AbortSignal, cursor?: string) =>
  (await request<Overview>(read(scope, 'overview', signal, cursor), { signal })).data;
export const readEvidence = async (scope: Scope, signal: AbortSignal) =>
  (await request<Overview>(read(scope, 'evidence', signal), { signal })).data;
export const readEventHistory = async (scope: Scope, signal: AbortSignal, cursor?: string) =>
  (await request<EventHistory>(read(scope, 'history', signal, cursor), { signal })).data;
export const confirm = (body: ConfirmationRequest, key: string | null, signal: AbortSignal) =>
  request<Confirmation>('confirmations', { method: 'POST', signal, body: JSON.stringify(body),
    headers: key ? { 'Idempotency-Key': key } : {} });
export const handoff = (body: HandoffRequest, signal: AbortSignal) =>
  request<Delivery | Pending>('handoffs', { method: 'POST', signal, body: JSON.stringify(body),
    headers: { 'Idempotency-Key': body.commandId } });
export const refresh = (body: RefreshRequest, signal: AbortSignal) =>
  request<Refresh>('refresh', { method: 'POST', signal, body: JSON.stringify(body) });
