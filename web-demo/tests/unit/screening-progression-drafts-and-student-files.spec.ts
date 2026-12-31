import { test, expect } from '@playwright/test';
import { progressionLabel } from '../../src/modules/screening/ScreeningProgressionPanel';
import { clearFormDrafts, draftSubmission } from '../../src/ui/FormDraftRecovery';
import {
  downloadProfileFile,
  fileProblem,
  getFileMetadata,
  scanLabels,
  uploadProfileFile,
  type ProfileFile,
} from '../../src/modules/student/files';

test.describe('Screening Progression, FormDraftRecovery, and Student Profile Files', () => {
  test('TC01: progressionLabel maps AUTO, MANAGER, EACH_ROUND, undefined, and unknown modes', () => {
    expect(progressionLabel('AUTO')).toBe('Tự động chuyển vòng khi đạt');
    expect(progressionLabel('MANAGER')).toBe('Quản lý xác nhận chuyển vòng');
    expect(progressionLabel('EACH_ROUND')).toBe('Mời riêng từng vòng');
    expect(progressionLabel(undefined)).toBe('Mời riêng từng vòng');
    expect(progressionLabel('OTHER_MODE')).toBe('Mời riêng từng vòng');
  });

  test('TC02: clearFormDrafts removes only matching user prefix keys and handles storage errors safely', () => {
    const store: Record<string, string> = {
      'utbridora:form-draft:user-A:v2:demand': '{"savedAt":1}',
      'utbridora:form-draft:user-A:v2:profile': '{"savedAt":2}',
      'utbridora:form-draft:user-B:v2:demand': '{"savedAt":3}',
      'utbridora:form-draft:user-AA:v2:demand': '{"savedAt":4}',
      'unrelated:key': 'keep',
    };
    const originalStorage = (globalThis as Record<string, unknown>).sessionStorage;
    (globalThis as Record<string, unknown>).sessionStorage = new Proxy(store, {
      get(target, prop) {
        if (prop === 'removeItem') return (k: string) => { delete target[k]; };
        return target[String(prop)];
      },
      ownKeys(target) { return Object.keys(target); },
      getOwnPropertyDescriptor(target, prop) { return Object.getOwnPropertyDescriptor(target, prop); },
    });

    try {
      clearFormDrafts('user-A');
      expect(Object.keys(store).sort()).toEqual([
        'unrelated:key',
        'utbridora:form-draft:user-AA:v2:demand',
        'utbridora:form-draft:user-B:v2:demand',
      ]);

      Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        get() { throw new Error('Storage denied'); },
      });
      expect(() => clearFormDrafts('user-A')).not.toThrow();
    } finally {
      if (originalStorage === undefined) {
        delete (globalThis as Record<string, unknown>).sessionStorage;
      } else {
        Object.defineProperty(globalThis, 'sessionStorage', {
          configurable: true,
          writable: true,
          value: originalStorage,
        });
      }
    }
  });

  test('TC03: draftSubmission returns null when no active form submission snapshot exists', () => {
    expect(draftSubmission()).toBeNull();
  });

  test('TC04: fileProblem validates MIME type, empty/non-finite size, 10 MiB limit, and scanLabels completeness', () => {
    expect(fileProblem({ type: 'application/pdf', size: 1024 } as File)).toBe('');
    expect(fileProblem({ type: 'image/png', size: 10 * 1024 * 1024 } as File)).toBe('');
    expect(fileProblem({ type: 'image/jpeg', size: 500 } as File)).toBe('');
    expect(fileProblem({ type: 'text/plain', size: 100 } as File)).toBe('Chỉ nhận tệp PDF, PNG hoặc JPEG.');
    expect(fileProblem({ type: 'application/pdf', size: 0 } as File)).toBe('Tệp đang rỗng.');
    expect(fileProblem({ type: 'application/pdf', size: Number.NaN } as File)).toBe('Tệp đang rỗng.');
    expect(fileProblem({ type: 'application/pdf', size: 10 * 1024 * 1024 + 1 } as File)).toBe('Tệp vượt quá 10 MiB.');

    expect(scanLabels).toEqual({
      PENDING: 'Đang chờ quét',
      CLEAN: 'Đã xác nhận an toàn',
      REJECTED: 'Bị từ chối',
    });
  });

  test('TC05: uploadProfileFile posts multipart FormData with STUDENT_PROFILE binding and Idempotency-Key', async () => {
    const captured: Array<{ url: string; method?: string; idempotencyKey: string | null; fields: Record<string, unknown> }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/csrf')) {
        return new Response(JSON.stringify({ headerName: 'X-XSRF-TOKEN', token: 'csrf-token-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const headers = new Headers(init?.headers);
      const fd = init?.body as FormData;
      captured.push({
        url,
        method: init?.method,
        idempotencyKey: headers.get('Idempotency-Key'),
        fields: {
          resourceType: fd.get('resourceType'),
          resourceId: fd.get('resourceId'),
          purpose: fd.get('purpose'),
          hasFile: fd.get('file') !== null,
        },
      });
      return new Response(JSON.stringify({ fileId: 'f-101', scanStatus: 'PENDING' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const fakeFile = new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' });
      const res = await uploadProfileFile('stu-99', 'CV', fakeFile, 'idem-key-1');
      expect(res.fileId).toBe('f-101');
      expect(captured).toEqual([
        {
          url: '/api/v1/files',
          method: 'POST',
          idempotencyKey: 'idem-key-1',
          fields: {
            resourceType: 'STUDENT_PROFILE',
            resourceId: 'stu-99',
            purpose: 'CV',
            hasFile: true,
          },
        },
      ]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('TC06: getFileMetadata and downloadProfileFile encode fileId and trigger download with originalName', async () => {
    const urls: string[] = [];
    const downloads: Array<{ href: string; download: string; clicked: boolean; removed: boolean }> = [];
    const originalFetch = globalThis.fetch;
    const originalDoc = (globalThis as Record<string, unknown>).document;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;

    URL.createObjectURL = () => 'blob:student-cv';
    URL.revokeObjectURL = () => {};
    (globalThis as Record<string, unknown>).document = {
      createElement: () => {
        const rec = { href: '', download: '', clicked: false, removed: false };
        downloads.push(rec);
        return {
          set href(v: string) { rec.href = v; },
          set download(v: string) { rec.download = v; },
          click() { rec.clicked = true; },
          remove() { rec.removed = true; },
        };
      },
      body: { append() {} },
    };
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      urls.push(u);
      if (u.endsWith('/metadata')) {
        return new Response(JSON.stringify({ fileId: 'file/7', scanStatus: 'CLEAN' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      });
    }) as typeof fetch;

    try {
      const meta = await getFileMetadata('file/7?a=1');
      expect(meta.scanStatus).toBe('CLEAN');
      await downloadProfileFile({
        fileId: 'file/7?a=1',
        originalName: 'my-cv.pdf',
      } as ProfileFile);
      expect(urls).toEqual([
        '/api/v1/files/file%2F7%3Fa%3D1/metadata',
        '/api/v1/files/file%2F7%3Fa%3D1/content',
      ]);
      expect(downloads).toEqual([
        { href: 'blob:student-cv', download: 'my-cv.pdf', clicked: true, removed: true },
      ]);
    } finally {
      globalThis.fetch = originalFetch;
      (globalThis as Record<string, unknown>).document = originalDoc;
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
