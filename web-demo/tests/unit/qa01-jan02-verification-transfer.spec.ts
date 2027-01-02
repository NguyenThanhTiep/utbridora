import { expect, test } from '@playwright/test';
import { ApiError } from '../../src/api';
import {
  uploadVerificationFile,
  verificationFileError,
  verificationFileMetadata,
} from '../../src/modules/cooperation/workflow/verificationFiles';

const org = 'enterprise-fixture';
const record = 'verification-fixture';
const ok = (body: unknown) => new Response(JSON.stringify(body), {
  headers: { 'Content-Type': 'application/json' },
});

test('VT01 sends multipart attachment with exact verification scope and idempotency header', async () => {
  const original = globalThis.fetch;
  const requests: { url: string; headers: Headers; body?: BodyInit | null; method?: string }[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/csrf')) return ok({ headerName: 'X-QA-CSRF', token: 'synthetic' });
    requests.push({ url, headers: new Headers(init?.headers), body: init?.body, method: init?.method });
    return ok({ fileId: 'synthetic-file' });
  };
  try {
    const file = new File(['pdf fixture'], 'evidence.pdf', { type: 'application/pdf' });
    const saved = await uploadVerificationFile(org, record, file, 'synthetic-batch-key', new AbortController().signal);
    expect(saved.fileId).toBe('synthetic-file');
    expect(requests).toHaveLength(1);
    const call = requests[0];
    expect(call.url).toBe('/api/v1/files');
    expect(call.method).toBe('POST');
    expect(call.headers.get('X-Organization-Id')).toBe(org);
    expect(call.headers.get('Idempotency-Key')).toBe('synthetic-batch-key');
    expect(call.headers.has('Content-Type')).toBe(false);
    if (!(call.body instanceof FormData)) throw new Error('Expected multipart form data');
    expect(call.body.get('resourceType')).toBe('ENTERPRISE_VERIFICATION');
    expect(call.body.get('resourceId')).toBe(record);
    expect(call.body.get('purpose')).toBe('VERIFICATION');
    const uploaded = call.body.get('file');
    expect(uploaded).toBeInstanceOf(File);
    if (!(uploaded instanceof File)) throw new Error('Expected evidence file');
    expect([uploaded.name, uploaded.type, await uploaded.text()]).toEqual(['evidence.pdf', 'application/pdf', 'pdf fixture']);
  } finally {
    globalThis.fetch = original;
  }
});

test('VT02 encodes metadata identifier and only sends the requested organization scope', async () => {
  const original = globalThis.fetch;
  const requests: { url: string; org: string | null; method: string }[] = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), org: new Headers(init?.headers).get('X-Organization-Id'), method: init?.method ?? 'GET' });
    return ok({ fileId: 'metadata-fixture', scanStatus: 'PENDING' });
  };
  try {
    const result = await verificationFileMetadata(org, 'file/one #?%', new AbortController().signal);
    expect(result).toMatchObject({ fileId: 'metadata-fixture', scanStatus: 'PENDING' });
    expect(requests).toEqual([{ url: '/api/v1/files/file%2Fone%20%23%3F%25/metadata', org, method: 'GET' }]);
  } finally {
    globalThis.fetch = original;
  }
});

test('VT03 decodes an HTTP scan rejection before showing the pending safety message', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ errorCode: 'FILE_NOT_CLEAN' }, {
    status: 409, headers: { 'X-Request-ID': 'fixture-scan-409' },
  });
  try {
    const error = await captureFailure(verificationFileMetadata(org, 'pending-file', new AbortController().signal));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, errorCode: 'FILE_NOT_CLEAN', requestId: 'fixture-scan-409' });
    expect(verificationFileError(error)).toBe('Tài liệu chưa được xác nhận an toàn.');
  } finally {
    globalThis.fetch = original;
  }
});

test('VT04 maps distinct 404 responses to the same public message', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async input => Response.json({
    code: 'RESOURCE_NOT_FOUND',
    traceId: String(input).includes('missing-file') ? 'fixture-missing' : 'fixture-inaccessible',
  }, { status: 404 });
  try {
    const signal = new AbortController().signal;
    const absent = await captureFailure(verificationFileMetadata(org, 'missing-file', signal));
    const inaccessible = await captureFailure(verificationFileMetadata(org, 'inaccessible-file', signal));
    expect(absent).toMatchObject({ status: 404, errorCode: 'RESOURCE_NOT_FOUND', requestId: 'fixture-missing' });
    expect(inaccessible).toMatchObject({ status: 404, errorCode: 'RESOURCE_NOT_FOUND', requestId: 'fixture-inaccessible' });
    const expected = 'Tài liệu không còn tồn tại hoặc bạn không có quyền truy cập.';
    expect(verificationFileError(absent)).toBe(expected);
    expect(verificationFileError(inaccessible)).toBe(expected);
  } finally {
    globalThis.fetch = original;
  }
});

test('VT05 caller retry reuses attachment scope and idempotency key after a transport error', async () => {
  const original = globalThis.fetch;
  const attempts: Array<{ key: string | null; org: string | null; record: FormDataEntryValue | null; data: string }> = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith('/auth/csrf')) return ok({ headerName: 'X-QA-CSRF', token: 'synthetic' });
    if (!(init?.body instanceof FormData)) throw new Error('Expected multipart');
    const file = init.body.get('file');
    if (!(file instanceof File)) throw new Error('Expected file');
    const headers = new Headers(init.headers);
    attempts.push({ key: headers.get('Idempotency-Key'), org: headers.get('X-Organization-Id'),
      record: init.body.get('resourceId'), data: await file.text() });
    if (attempts.length === 1) throw new TypeError('Synthetic disconnect');
    return ok({ fileId: 'retried-file' });
  };
  try {
    const file = new File(['retry payload'], 'retry.pdf', { type: 'application/pdf' });
    const send = () => uploadVerificationFile(org, record, file, 'fixture-retry-key', new AbortController().signal);
    const error = await captureFailure(send());
    expect(verificationFileError(error)).toBe('Chưa xác nhận được kết quả tải tài liệu. Thử lại sẽ dùng đúng yêu cầu vừa gửi.');
    expect(attempts).toHaveLength(1);
    expect((await send()).fileId).toBe('retried-file');
    const expected = { key: 'fixture-retry-key', org, record, data: 'retry payload' };
    expect(attempts).toEqual([expected, expected]);
  } finally {
    globalThis.fetch = original;
  }
});

async function captureFailure(request: Promise<unknown>) {
  try {
    await request;
  } catch (error) {
    return error;
  }
  throw new Error('Expected verification request to fail');
}
