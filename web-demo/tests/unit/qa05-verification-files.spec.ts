import { expect, test } from '@playwright/test';
import { validateVerificationFile, verificationFileProblem, type VerificationFile } from '../../src/modules/cooperation/workflow/verificationFiles';

const dossier = '6f5865fd-0000-4000-8000-000000000001';
const valid: VerificationFile = {
  fileId: '6f5865fd-0000-4000-8000-000000000002',
  resource: { resourceType: 'ENTERPRISE_VERIFICATION', resourceId: dossier },
  purpose: 'VERIFICATION', originalName: 'evidence.pdf', contentType: 'application/pdf',
  sizeBytes: 1, scanStatus: 'CLEAN', deletedAt: null,
};

test('accepts only correctly bound verification metadata and known scan states', () => {
  for (const scanStatus of ['PENDING', 'CLEAN', 'REJECTED'] as const) {
    const file = { ...valid, scanStatus };
    expect(validateVerificationFile(file, dossier)).toEqual(file);
  }
  for (const file of [
    { ...valid, resource: { ...valid.resource, resourceId: 'another-dossier' } },
    { ...valid, resource: { ...valid.resource, resourceType: 'STUDENT_PROFILE' } },
    { ...valid, purpose: 'CV' },
    { ...valid, deletedAt: '2026-12-01T00:00:00Z' },
    { ...valid, fileId: 'invalid' },
    { ...valid, scanStatus: 'UNKNOWN' as VerificationFile['scanStatus'] },
  ]) expect(() => validateVerificationFile(file, dossier)).toThrow('Invalid verification binding');
});

test('enforces exact evidence upload size and MIME boundaries', () => {
  const limit = 10 * 1024 * 1024;
  for (const type of ['application/pdf', 'image/png', 'image/jpeg']) {
    expect(verificationFileProblem(new File([new Uint8Array(limit)], 'evidence', { type }))).toBe('');
  }
  expect(verificationFileProblem(new File([new Uint8Array(limit + 1)], 'large.pdf', { type: 'application/pdf' }))).toContain('10 MiB');
  expect(verificationFileProblem(new File([], 'empty.pdf', { type: 'application/pdf' }))).toContain('rỗng');
  expect(verificationFileProblem(new File(['data'], 'wrong.txt', { type: 'text/plain' }))).toContain('PDF');
});

