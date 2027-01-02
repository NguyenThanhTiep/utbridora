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

test('VT03 explains an attachment pending safety confirmation', () => {
  expect(verificationFileError(new ApiError(409, 'not clean', null, 'FILE_NOT_CLEAN')))
    .toBe('Tài liệu chưa được xác nhận an toàn.');
});

test('VT04 gives the same non-disclosing message for missing or inaccessible evidence', () => {
  const absent = new ApiError(404, 'absent', null, 'RESOURCE_NOT_FOUND');
  const inaccessible = new ApiError(404, 'not entitled to view', null, 'RESOURCE_NOT_FOUND');
  expect(verificationFileError(absent)).toBe('Tài liệu không còn tồn tại hoặc bạn không có quyền truy cập.');
  expect(verificationFileError(inaccessible)).toBe(verificationFileError(absent));
});

test('VT05 distinguishes a transport ambiguity from an unmapped API error', () => {
  expect(verificationFileError(new TypeError('network unavailable')))
    .toBe('Chưa xác nhận được kết quả tải tài liệu. Thử lại sẽ dùng đúng yêu cầu vừa gửi.');
  expect(verificationFileError(new ApiError(409, 'Unmapped fixture error', null, 'FIXTURE_ERROR')))
    .toBe('Unmapped fixture error');
});
