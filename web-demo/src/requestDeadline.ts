export const REQUEST_TIMEOUT_MS = 30_000;
const ASSISTANT_QA_TIMEOUT_MS = 55_000;
// Explicit dev sandbox opt-in; no request/header/query option or production override.
export function assistantQaDeadlineEnabled(path: string, dev: boolean, optIn: unknown): boolean {
  return path === '/assistant/chat' && dev && optIn === 'true';
}
export class RequestTimeoutError extends Error {
  constructor(mutation: boolean) {
    super(mutation
      ? 'Máy chủ phản hồi quá lâu. Chưa xác định thao tác đã hoàn tất hay chưa; kiểm tra trạng thái trước khi thử lại yêu cầu đã gửi.'
      : 'Máy chủ phản hồi quá lâu. Vui lòng thử tải lại.');
  }
}
/** Includes CSRF, headers and body consumption. Never retries a write automatically. */
export function withRequestDeadline<T>(init: RequestInit, run: (init: RequestInit) => Promise<T>): Promise<T> {
  return boundedRequest(init, run, REQUEST_TIMEOUT_MS);
}
export function withAssistantQaDeadline<T>(init: RequestInit, run: (init: RequestInit) => Promise<T>): Promise<T> {
  return boundedRequest(init, run, ASSISTANT_QA_TIMEOUT_MS);
}
async function boundedRequest<T>(init: RequestInit, run: (init: RequestInit) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort(init.signal?.reason);
  if (init.signal?.aborted) abort(); else init.signal?.addEventListener('abort', abort, {once: true});
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try { return await run({...init, signal: controller.signal}); }
  catch (error) {
    if (init.signal?.aborted) throw init.signal.reason;
    if (timedOut) throw new RequestTimeoutError(!['GET','HEAD','OPTIONS'].includes((init.method || 'GET').toUpperCase()));
    throw error;
  } finally { clearTimeout(timer); init.signal?.removeEventListener('abort', abort); }
}
