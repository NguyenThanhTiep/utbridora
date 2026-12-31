import { test, expect } from '@playwright/test';
import { demandStatus, demandStatusLabels } from '../../src/modules/cooperation/demand/DemandStatus';
import { formatCriterionLabel } from '../../src/modules/cooperation/proposals/useStudentIdentities';
import {
  downloadAttestation,
  downloadRegistrationAttestation,
  fetchRegistrationSignatureCheck,
  fetchSignatureCheck,
} from '../../src/modules/cooperation/workflow/signatureApi';
import type { Demand } from '../../src/modules/cooperation/types';

function makeDemand(overrides: Partial<Demand> = {}): Demand {
  return {
    demandId: 'dem-1',
    enterpriseOrgId: 'ent-1',
    state: 'READY',
    version: 1,
    criteriaVersion: 1,
    cooperationId: null,
    softDeletedAt: null,
    data: {
      title: 'Thực tập Backend',
      termId: 'term-1',
      schoolOrgId: 'sch-1',
      quantity: 5,
      deadline: '2027-02-01T00:00:00Z',
    },
    ...overrides,
  } as Demand;
}

test.describe('DemandStatus, Criterion Labels, and Signature API', () => {
  test('TC01: demandStatus prioritizes cooperation terminal and submitted states', () => {
    const draft = makeDemand({ state: 'DRAFT', cooperationId: null });
    expect(demandStatus(draft, 'APPROVED')).toBe('APPROVED');
    expect(demandStatus(draft, 'NEEDS_CHANGES')).toBe('NEEDS_CHANGES');
    expect(demandStatus(draft, 'REJECTED')).toBe('REJECTED');
    expect(demandStatus(draft, 'SUBMITTED')).toBe('SENT');
  });

  test('TC02: demandStatus falls back to demand state and demandStatusLabels covers all 6 states', () => {
    expect(demandStatus(makeDemand({ state: 'DRAFT', cooperationId: 'coop-1' }))).toBe('DRAFT');
    expect(demandStatus(makeDemand({ state: 'READY', cooperationId: 'coop-1' }))).toBe('SENT');
    expect(demandStatus(makeDemand({ state: 'READY', cooperationId: null }))).toBe('READY');
    expect(demandStatus(makeDemand({ state: 'READY', cooperationId: null }), 'UNKNOWN')).toBe('READY');

    const keys = ['DRAFT', 'READY', 'SENT', 'APPROVED', 'NEEDS_CHANGES', 'REJECTED'] as const;
    expect(Object.keys(demandStatusLabels)).toEqual(keys);
    for (const key of keys) {
      expect(demandStatusLabels[key].trim().length).toBeGreaterThan(0);
    }
  });

  test('TC03: formatCriterionLabel formats known criteria, SKILL prefixes, and underscore fallbacks', () => {
    expect(formatCriterionLabel('MAJOR')).toBe('Ngành học');
    expect(formatCriterionLabel('AVAILABILITY')).toBe('Lịch thực tập');
    expect(formatCriterionLabel('TERM')).toBe('Kỳ thực tập');
    expect(formatCriterionLabel('SKILL:SPRING_BOOT_API')).toBe('Kỹ năng SPRING BOOT API');
    expect(formatCriterionLabel('GPA_MINIMUM_LEVEL')).toBe('GPA MINIMUM LEVEL');
  });

  test('TC04: fetchSignatureCheck encodes verificationId for enterprise and school routes with org header', async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({ url: String(input), headers: Object.fromEntries(headers.entries()) });
      return new Response(JSON.stringify({ verificationId: 'v/1', status: 'VALID' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const ac = new AbortController();
      const ent = await fetchSignatureCheck('org-ent-1', 'ver/1?x=2', 'enterprise', ac.signal);
      const sch = await fetchSignatureCheck('org-sch-2', 'ver#2', 'school', ac.signal);
      expect(ent.status).toBe('VALID');
      expect(sch.status).toBe('VALID');
      expect(calls[0].url).toBe('/api/v1/enterprise/verifications/ver%2F1%3Fx%3D2/signature-check');
      expect(calls[0].headers['x-organization-id']).toBe('org-ent-1');
      expect(calls[1].url).toBe('/api/v1/school/verifications/ver%232/signature-check');
      expect(calls[1].headers['x-organization-id']).toBe('org-sch-2');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('TC05: fetchRegistrationSignatureCheck toggles admin prefix and encodes applicationId', async () => {
    const urls: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ verificationId: 'app-1', status: 'NOT_PROVIDED' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const ac = new AbortController();
      await fetchRegistrationSignatureCheck('app/42', false, ac.signal);
      await fetchRegistrationSignatureCheck('app/42', true, ac.signal);
      expect(urls).toEqual([
        '/api/v1/organization-applications/app%2F42/signature-check',
        '/api/v1/admin/organization-applications/app%2F42/signature-check',
      ]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('TC06: downloadAttestation and downloadRegistrationAttestation format PDF filenames and respect abort', async () => {
    const calls: Array<{ url: string; orgHeader: string | null }> = [];
    const downloads: Array<{ href: string; download: string; clicked: boolean; removed: boolean }> = [];
    const originalFetch = globalThis.fetch;
    const originalDoc = (globalThis as Record<string, unknown>).document;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;

    URL.createObjectURL = () => 'blob:mock-pdf';
    URL.revokeObjectURL = () => {};
    (globalThis as Record<string, unknown>).document = {
      createElement: () => {
        const entry = { href: '', download: '', clicked: false, removed: false };
        downloads.push(entry);
        return {
          set href(v: string) { entry.href = v; },
          set download(v: string) { entry.download = v; },
          click() { entry.clicked = true; },
          remove() { entry.removed = true; },
        };
      },
      body: { append() {} },
    };
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({ url: String(input), orgHeader: headers.get('X-Organization-Id') });
      return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      });
    }) as typeof fetch;

    try {
      const ac = new AbortController();
      await downloadAttestation('org-9', 'ver/9', true, 'AT-01', ac.signal);
      await downloadRegistrationAttestation('reg/7', false, null, ac.signal);

      expect(calls).toEqual([
        { url: '/api/v1/enterprise/verifications/ver%2F9/attestation/demo-signed', orgHeader: 'org-9' },
        { url: '/api/v1/organization-applications/reg%2F7/attestation', orgHeader: null },
      ]);
      expect(downloads[0]).toEqual({
        href: 'blob:mock-pdf',
        download: 'phieu-xac-nhan-AT-01-DA-KY-THU-DEMO.pdf',
        clicked: true,
        removed: true,
      });
      expect(downloads[1]).toEqual({
        href: 'blob:mock-pdf',
        download: 'phieu-xac-nhan-utbridora.pdf',
        clicked: true,
        removed: true,
      });

      const aborted = new AbortController();
      aborted.abort();
      await downloadRegistrationAttestation('reg/8', false, 'SKIP', aborted.signal);
      expect(downloads.length).toBe(2);
    } finally {
      globalThis.fetch = originalFetch;
      (globalThis as Record<string, unknown>).document = originalDoc;
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
