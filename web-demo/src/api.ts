import { draftSubmission } from './ui/FormDraftRecovery';
import { withRequestDeadline } from './requestDeadline';
import { clearOperationFeedback, mutationFailed, mutationFeedback, mutationSucceeded } from './ui/operationFeedback';

export type Membership = { role: string; organizationId: string | null };
export type Me = { userId: string; email: string; displayName: string; memberships: Membership[] };
export type Grant = Membership & { permissions: string[] };
export type Page<T> = { content: T[]; number: number; totalElements: number; totalPages: number };
export type User = Me & { status: string; lockedUntil: string | null };
export type Organization = { id: string; name: string; type: string; status: string };
export type Audit = { id: string; actorId: string | null; action: string; result: string; resourceType: string;
  resourceId: string | null; organizationId: string | null; requestId: string; occurredAt: string; reasonCode: string | null };
export type History = { id: string; actorId: string; fromStatus: string; toStatus: string; reasonCode: string; changedAt: string };
type Csrf = { headerName: string; token: string };
let csrf: Csrf | null = null;
let sessionPaused=false;
export class SessionPausedError extends Error {constructor(){super('Đăng nhập lại để tiếp tục; nội dung đang nhập được giữ.');}}
export function pauseSession(){if(!sessionPaused){sessionPaused=true;window.dispatchEvent(new Event('session-expired'));}}
export function resumeSession(){sessionPaused=false;window.dispatchEvent(new Event('session-restored'));}
export type FieldError = { field: string; code: string; message: string };
export type ApiFieldError = FieldError;
export class ApiError extends Error {
  constructor(public status: number, message: string, public requestId: string | null,
    public errorCode: string | null = null, public fieldErrors: FieldError[] = [], public retryAfterSeconds: number | null = null) { super(message); }
}
const messages: Record<string, string> = {
  EMAIL_VERIFICATION_REQUIRED:'Cần xác nhận qua email trước khi đổi mật khẩu.',
  PASSWORD_EMAIL_RATE_LIMIT:'Vừa gửi email xác nhận. Hãy chờ một phút trước khi gửi lại.',
  MAIL_DELIVERY_UNAVAILABLE:'Chưa gửi được email xác nhận. Mật khẩu chưa thay đổi; vui lòng thử lại sau.',
  SCREENING_PASS_REQUIRED: 'Hồ sơ cần kết quả tuyển chọn Đạt đã công bố và còn hiệu lực. Mở mục Tuyển chọn để hoàn tất trước khi quyết định tiếp nhận.',
  SCREENING_SOURCE_INVALID: 'Quyền chia sẻ hoặc thời hạn của hồ sơ tuyển chọn đã thay đổi. Tải lại hồ sơ để xem trạng thái hiện tại.',
  NO_GROUPABLE_CASES: 'Không còn hồ sơ chưa được phân nhóm trong đợt này. Hãy xem các nhóm đã có hoặc tiếp nhận thêm hồ sơ.',
  GROUPING_PLAN_EXPIRED: 'Bản xem trước chia nhóm đã hết hạn. Bấm “Xem trước nhóm” để tạo bản mới trước khi xác nhận.',
  INVALID_CREDENTIALS: 'Email, mật khẩu không đúng hoặc tài khoản chưa sẵn sàng.',
  INVALID_REQUEST: 'Thông tin chưa hợp lệ. Kiểm tra dữ liệu, phạm vi vai trò và trạng thái thao tác.',
  CONFLICT: 'Dữ liệu vừa thay đổi hoặc đã tồn tại. Vui lòng tải lại.',
  SESSION_EXPIRED: 'Phiên đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.'
};
// ErrorEnvelope (Contract C.0) adds errorCode/fieldErrors; legacy core bodies only carry error/message.
const reasonOf = (value: unknown) => typeof value === 'string' && /^[A-Z0-9_]{3,64}$/.test(value) ? value : null;
const isFieldError = (value: unknown): value is FieldError => typeof value === 'object' && value !== null
  && ['field', 'code', 'message'].every(key => typeof (value as Record<string, unknown>)[key] === 'string');
async function errorOf(response: Response): Promise<ApiError> {
  const parsed: unknown = await response.json().catch(() => null);
  const body = (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {}) as
    { code?: unknown; traceId?: unknown; error?: unknown; errorCode?: unknown; requestId?: unknown; fieldErrors?: unknown };
  const code = reasonOf(body.code) || reasonOf(body.errorCode) || reasonOf(body.error);
  const message = response.status === 401 ? messages[code || 'SESSION_EXPIRED'] || messages.SESSION_EXPIRED
    : response.status === 403 ? code === 'CSRF_INVALID'
      ? 'Mã bảo vệ đã hết hạn. Thử lưu lại để lấy mã mới; nội dung nhập vẫn được giữ.'
      : code === 'ACCESS_DENIED' && body.errorCode
        ? 'Bạn không có quyền thực hiện thao tác này trong tổ chức đang chọn.'
        : 'Bạn không có quyền hoặc mã bảo vệ đã hết hạn. Kiểm tra quyền rồi thử lại.'
    : response.status === 429 ? 'Có quá nhiều yêu cầu. Vui lòng thử lại sau.'
    : messages[code || ''] || 'Không thể xử lý yêu cầu. Vui lòng thử lại sau.';
  const fields: ApiFieldError[] = Array.isArray(body.fieldErrors) ? body.fieldErrors.filter((field): field is ApiFieldError =>
    field != null && typeof field.field === 'string' && typeof field.code === 'string' && typeof field.message === 'string') : [];
  const wait = Number(response.headers.get('Retry-After'));
  return new ApiError(response.status, message, response.headers.get('X-Request-ID') || (typeof body.traceId === 'string' ? body.traceId : typeof body.requestId === 'string' ? body.requestId : null), code, fields.filter(isFieldError), response.headers.has('Retry-After') && Number.isSafeInteger(wait) && wait >= 0 ? wait : null);
}
export async function getCsrf(signal?: AbortSignal | null): Promise<Csrf> {
  return withRequestDeadline({signal}, async init => {
  const response = await fetch('/api/v1/auth/csrf', { ...init, credentials: 'include', cache: 'no-store' });
  if (!response.ok) throw await errorOf(response);
  csrf = await response.json() as Csrf;
  return csrf;
  });
}
async function apiResponse(path: string, init: RequestInit = {}): Promise<Response> {
  if(sessionPaused&&!path.startsWith('/auth/'))throw new SessionPausedError();
  const mutation = !['GET', 'HEAD', 'OPTIONS'].includes((init.method || 'GET').toUpperCase());
  if (mutation && !csrf) await getCsrf(init.signal);
  const headers = new Headers(init.headers);
  // Multipart needs the browser-generated boundary; JSON callers retain their existing behavior.
  if (init.body instanceof FormData) headers.delete('Content-Type');
  else if (init.body) headers.set('Content-Type', 'application/json');
  if (mutation && csrf) headers.set(csrf.headerName, csrf.token);
  let response: Response;
  try { response = await fetch('/api/v1' + path, { ...init, credentials: 'include', cache: 'no-store', headers }); }
  catch (error) { if(init.signal?.aborted)throw error;throw new Error('Không kết nối được máy chủ. Kiểm tra mạng và thử lại.'); }
  if (!response.ok) {
    if ([401, 403].includes(response.status)) csrf = null;
    if (response.status === 401 && !['/auth/login', '/auth/me'].includes(path)) {pauseSession();throw new SessionPausedError();}
    throw await errorOf(response);
  }
  return response;
}
// Identical reads of reference data that several panels load at once share one pending request;
// each caller keeps its own abort and gets its own copy. Workflow reads stay separate on purpose.
const shareableReads = /^\/(?:school\/cooperations\/[0-9a-f-]{36}|t3\/cases\/[0-9a-f-]{36}|cooperation\/organizations|terms|t3\/me\/cases)(?:$|\?)/;
const pendingReads = new Map<string, { value: Promise<unknown>; controller: AbortController; users: number }>();
function sharedRead<T>(path: string, init: RequestInit): Promise<T> {
  const key = path + '\n' + JSON.stringify([...new Headers(init.headers)].sort());
  let shared = pendingReads.get(key);
  if (!shared) {
    const controller = new AbortController();
    const created = { controller, users: 0, value: withRequestDeadline({ ...init, signal: controller.signal }, async bounded => {
      const response = await apiResponse(path, bounded);
      return response.status === 204 ? undefined : await response.json();
    }).finally(() => { if (pendingReads.get(key) === created) pendingReads.delete(key); }) };
    pendingReads.set(key, created); shared = created;
  }
  const entry = shared, signal = init.signal;
  entry.users++;
  return new Promise<T>((resolve, reject) => {
    let done = false;
    const leave = () => {
      done = true; signal?.removeEventListener('abort', aborted);
      if (--entry.users === 0 && pendingReads.get(key) === entry) { pendingReads.delete(key); entry.controller.abort(); }
    };
    const aborted = () => { if (!done) { leave(); reject(signal?.reason); } };
    if (signal?.aborted) { aborted(); return; }
    signal?.addEventListener('abort', aborted, { once: true });
    entry.value.then(value => { if (!done) { leave(); resolve((value === undefined ? value : structuredClone(value)) as T); } },
      error => { if (!done) { leave(); reject(error); } });
  });
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  if ((init.method || 'GET').toUpperCase() === 'GET' && !init.body && shareableReads.test(path)) return sharedRead<T>(path, init);
  const operation = mutationFeedback(path, init);
  const snapshot=operation?draftSubmission():null;
  try {
    const {response,value} = await withRequestDeadline(init, async bounded => {
      const response=await apiResponse(path,bounded);
      return {response,value:response.status===204?undefined as T:await response.json() as T};
    });
    if (operation && !init.signal?.aborted) {
      mutationSucceeded(operation, response.status);
      if(snapshot)window.dispatchEvent(new CustomEvent('bridora:form-saved',{detail:snapshot}));
    }
    return value;
  } catch (error) {
    if (operation && !init.signal?.aborted) mutationFailed(operation, error);
    throw error;
  }
}
export async function apiBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  return withRequestDeadline(init, async bounded=>(await apiResponse(path,bounded)).blob());
}
export async function apiGetWithHeaders<T>(path: string, init: RequestInit = {}): Promise<{ data: T; headers: Headers }> {
  return withRequestDeadline(init,async bounded=>{
    const response = await apiResponse(path,bounded);
    return { data: await response.json() as T, headers: response.headers };
  });
}
export const send = <T = { message: string }>(path: string, method: string, body?: unknown) =>
  api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
export async function login(email: string, password: string): Promise<Me> {
  const me = await send<Me>('/auth/login', 'POST', { email, password });
  csrf = null;
  await getCsrf();
  resumeSession();
  return me;
}
export async function logout(): Promise<void> {
  await send('/auth/logout', 'POST');
  clearOperationFeedback();
  csrf = null;
}
export const whoAmI = () => api<Me>('/auth/me');
