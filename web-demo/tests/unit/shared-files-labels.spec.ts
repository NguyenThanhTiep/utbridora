import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import { admissionLabel, meetingStateLabel } from '../../src/modules/collaboration/meeting-labels';
import { sharedFileBlob } from '../../src/modules/cooperation/proposals/sharedFiles';
import type { SharedFile } from '../../src/modules/cooperation/proposals/types';
import { fileProblem, scanLabels } from '../../src/modules/student/files';

const VALID_ID = '12345678-1234-4123-8123-123456789abc';

function makeSharedFile(overrides: Partial<SharedFile> = {}): SharedFile {
  return {
    fileId: VALID_ID,
    contentType: 'application/pdf',
    sizeBytes: 4,
    scanStatus: 'CLEAN',
    ...overrides,
  };
}

test('fileProblem validates allowed MIME types, empty files, and exact 10 MiB size boundary', () => {
  const tenMiB = 10 * 1024 * 1024;
  expect(fileProblem(new File(['ok'], 'cv.pdf', { type: 'application/pdf' }))).toBe('');
  expect(fileProblem(new File(['ok'], 'img.png', { type: 'image/png' }))).toBe('');
  expect(fileProblem(new File(['ok'], 'pic.jpg', { type: 'image/jpeg' }))).toBe('');
  expect(fileProblem(new File(['ok'], 'doc.txt', { type: 'text/plain' }))).toBe('Chỉ nhận tệp PDF, PNG hoặc JPEG.');
  expect(fileProblem(new File([], 'empty.pdf', { type: 'application/pdf' }))).toBe('Tệp đang rỗng.');
  expect(fileProblem({ type: 'application/pdf', size: tenMiB } as File)).toBe('');
  expect(fileProblem({ type: 'application/pdf', size: tenMiB + 1 } as File)).toBe('Tệp vượt quá 10 MiB.');
  expect(scanLabels.CLEAN).toBe('Đã xác nhận an toàn');
});

test('sharedFileBlob rejects invalid UUID, non-CLEAN scanStatus, bad MIME, and invalid byte sizes before fetching', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
    }) as typeof fetch;

    const controller = new AbortController();
    const invalidCases: SharedFile[] = [
      makeSharedFile({ fileId: 'not-a-uuid' }),
      makeSharedFile({ scanStatus: 'PENDING' }),
      makeSharedFile({ contentType: 'text/html' }),
      makeSharedFile({ sizeBytes: 0 }),
      makeSharedFile({ sizeBytes: 10 * 1024 * 1024 + 1 }),
    ];

    for (const item of invalidCases) {
      await expect(sharedFileBlob('org-1', item, controller.signal)).rejects.toMatchObject({
        status: 409,
        errorCode: 'FILE_NOT_CLEAN',
      });
    }
    expect(fetchCalls).toBe(0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sharedFileBlob verifies request contract, HTTP 200 MIME and exact byte length, and deterministic filename', async () => {
  const originalFetch = globalThis.fetch;
  try {
    let capturedInput: RequestInfo | URL | undefined;
    let capturedInit: RequestInit | undefined;
    const controller = new AbortController();
    globalThis.fetch = (async (input, init) => {
      capturedInput = input;
      capturedInit = init;
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf; charset=binary', 'Content-Length': '4' },
      });
    }) as typeof fetch;

    const result = await sharedFileBlob('org-1', makeSharedFile(), controller.signal);
    expect(capturedInput).toBe(`/api/v1/files/${VALID_ID}/content`);
    expect(capturedInit?.credentials).toBe('include');
    expect(capturedInit?.cache).toBe('no-store');
    expect(capturedInit?.headers).toEqual({ 'X-Organization-Id': 'org-1' });
    expect(capturedInit?.signal).toBe(controller.signal);
    expect(result.filename).toBe(`${VALID_ID}.pdf`);
    expect(result.blob.size).toBe(4);

    globalThis.fetch = (async () =>
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'Content-Type': 'image/png', 'Content-Length': '4' },
      })) as typeof fetch;
    await expect(sharedFileBlob('org-1', makeSharedFile(), new AbortController().signal)).rejects.toMatchObject({
      status: 502,
      errorCode: 'FILE_CONTENT_INVALID',
    });

    globalThis.fetch = (async () =>
      new Response(new Uint8Array([1, 2]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': '2' },
      })) as typeof fetch;
    await expect(sharedFileBlob('org-1', makeSharedFile({ sizeBytes: 4 }), new AbortController().signal)).rejects.toMatchObject({
      status: 502,
      errorCode: 'FILE_CONTENT_INVALID',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sharedFileBlob maps 403 and 503 API errors with X-Request-ID and validated errorCode', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ errorCode: 'CONSENT_REVOKED', requestId: 'body-req' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'hdr-req-403' },
      })) as typeof fetch;

    try {
      await sharedFileBlob('org-1', makeSharedFile(), new AbortController().signal);
      throw new Error('Expected ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(403);
      expect((error as ApiError).requestId).toBe('hdr-req-403');
      expect((error as ApiError).errorCode).toBe('CONSENT_REVOKED');
    }

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ errorCode: 'invalid lowercase', requestId: 'body-req-503' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await expect(sharedFileBlob('org-1', makeSharedFile(), new AbortController().signal)).rejects.toMatchObject({
      status: 503,
      requestId: 'body-req-503',
      errorCode: null,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sharedFileBlob dispatches session-expired on HTTP 401 and propagates AbortController cancellation', async () => {
  const originalFetch = globalThis.fetch;
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const originalWindow = (globalThis as { window?: unknown }).window;
  try {
    const mockWindow = new EventTarget();
    let sessionExpiredCount = 0;
    mockWindow.addEventListener('session-expired', () => { sessionExpiredCount++; });
    (globalThis as { window?: unknown }).window = mockWindow;

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ errorCode: 'SESSION_EXPIRED', requestId: 'req-401' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'req-401' },
      })) as typeof fetch;

    await expect(sharedFileBlob('org-1', makeSharedFile(), new AbortController().signal)).rejects.toMatchObject({
      status: 401,
      requestId: 'req-401',
      errorCode: 'SESSION_EXPIRED',
    });
    expect(sessionExpiredCount).toBe(1);

    const abortController = new AbortController();
    let receivedSignal: AbortSignal | null | undefined;
    globalThis.fetch = (async (_input, init) => {
      receivedSignal = init?.signal;
      if (init?.signal?.aborted) {
        throw new DOMException('Request aborted', 'AbortError');
      }
      return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
    }) as typeof fetch;

    abortController.abort();
    await expect(sharedFileBlob('org-1', makeSharedFile(), abortController.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(receivedSignal).toBe(abortController.signal);
    expect(receivedSignal?.aborted).toBe(true);
  } finally {
    globalThis.fetch = originalFetch;
    if (hadWindow) {
      (globalThis as { window?: unknown }).window = originalWindow;
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  }
});

test('meetingStateLabel and admissionLabel translate all known states with safe fallbacks', () => {
  expect(meetingStateLabel('SCHEDULED')).toBe('Đã lên lịch');
  expect(meetingStateLabel('OPEN')).toBe('Đang diễn ra');
  expect(meetingStateLabel('ENDING')).toBe('Đang kết thúc');
  expect(meetingStateLabel('ENDED')).toBe('Đã kết thúc');
  expect(meetingStateLabel('CANCELLED')).toBe('Đã hủy');
  expect(meetingStateLabel('UNKNOWN')).toBe('Đang cập nhật');

  expect(admissionLabel('WAITING')).toBe('Đang chờ duyệt');
  expect(admissionLabel('APPROVED')).toBe('Được phép vào');
  expect(admissionLabel('CONSUMED')).toBe('Đã tham gia');
  expect(admissionLabel('EXPIRED')).toBe('Hết hạn');
  expect(admissionLabel('DENIED')).toBe('Bị từ chối');
  expect(admissionLabel('REVOKED')).toBe('Đã thu hồi');
  expect(admissionLabel('OTHER')).toBe('Đang cập nhật');
});
