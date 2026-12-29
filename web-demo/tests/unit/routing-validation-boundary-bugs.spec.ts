import { expect, test } from '@playwright/test';
import { demandInput, initialForm, validateDemandForm, type FormData } from '../../src/modules/cooperation/demand/form';
import { sharedFileBlob } from '../../src/modules/cooperation/proposals/sharedFiles';
import type { SharedFile } from '../../src/modules/cooperation/proposals/types';
import type { Demand } from '../../src/modules/cooperation/types';
import { validateVerificationFile } from '../../src/modules/cooperation/workflow/verificationFiles';
import { readRoute, routeHref, view } from '../../src/routing/routes';
import { pagerSlots } from '../../src/ui/pagerWindow';

const UPPER_UUID = '77777777-7777-4777-8777-AAAAAAAAAAAA';
const LOWER_UUID = '77777777-7777-4777-8777-777777777777';

function validDemandForm(overrides: Partial<FormData> = {}): FormData {
  return {
    schoolOrgId: LOWER_UUID,
    termId: LOWER_UUID,
    title: 'Thực tập Kỹ sư Phần mềm',
    quantity: '5',
    description: 'Mô tả vị trí thực tập hợp lệ.',
    location: 'TP.HCM',
    benefits: 'Hỗ trợ thực tập',
    deadline: '2026-12-31T17:00:00',
    startDate: '2027-01-10',
    endDate: '2027-04-10',
    majorCodes: 'SE',
    required: [],
    preferred: [],
    academicCatalogVersion: '2026.1',
    taxonomyVersion: 'tax-v1',
    ...overrides,
  };
}

test('readRoute accepts canonical uppercase UUID path segments on partner, onboarding, and org routes', () => {
  const partnerRoute = readRoute(routeHref(view('partner-full', { detailId: UPPER_UUID })));
  expect(partnerRoute.kind).toBe('workspace');

  expect(readRoute(`/onboarding/member-invitations/${UPPER_UUID}`).kind).toBe('organization-member');
  expect(readRoute(`/admin/organization-applications/${UPPER_UUID}`).kind).toBe('workspace');
  expect(readRoute(`/school/setup/terms/${UPPER_UUID}`).kind).toBe('workspace');
});

test('readRoute rejects empty query parameter values instead of bypassing validation and forbidden-param guards', () => {
  expect(readRoute('/partners/discovery', '?workspace=').kind).toBe('not-found');
  expect(readRoute('/partners/directory', '?invitation=').kind).toBe('not-found');
  expect(readRoute('/partners/connections', '?workspace=&target=').kind).toBe('not-found');
  expect(readRoute('/freelance', '?recordId=&resourceType=').kind).toBe('not-found');
  expect(readRoute('/tuyen-chon', '?recordId=').kind).toBe('not-found');
  expect(readRoute(`/workspace/cases/${LOWER_UUID}`, '?followup=').kind).toBe('not-found');
});

test('validateVerificationFile rejects malformed 36-character non-UUID fileIds', () => {
  const baseFile = {
    fileId: '------------------------------------',
    resource: { resourceType: 'ENTERPRISE_VERIFICATION', resourceId: LOWER_UUID },
    purpose: 'VERIFICATION',
    originalName: 'proof.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1024,
    sha256: 'a'.repeat(64),
    scanStatus: 'CLEAN',
    createdAt: '2026-10-01T00:00:00Z',
    deletedAt: null,
  };

  expect(() => validateVerificationFile(baseFile as never, LOWER_UUID)).toThrow('Invalid verification binding');
  expect(() =>
    validateVerificationFile({ ...baseFile, fileId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' } as never, LOWER_UUID),
  ).toThrow('Invalid verification binding');
});

test('demand form validation rejects NaN/negative skill thresholds, empty startDate, and handles empty deadline safely', () => {
  const invalidSkillsForm = validDemandForm({
    required: [{ id: 'r1', skillCode: 'JAVA', minLevel: 'abc', minYearsPractice: '-2' }],
  });
  expect(validateDemandForm(invalidSkillsForm).length).toBeGreaterThan(0);

  const missingStartDate = validDemandForm({ startDate: '', endDate: '2027-04-05' });
  expect(() => demandInput(missingStartDate, null)).toThrow();

  const existingWithBlankDeadline = {
    demandId: LOWER_UUID,
    data: {
      schoolOrgId: LOWER_UUID,
      termId: LOWER_UUID,
      title: 'Draft',
      quantity: 3,
      description: 'Desc',
      location: null,
      benefits: null,
      deadline: '',
      required: { majorCodes: [], skills: [], dateRange: { startDate: '2027-01-10', endDate: '2027-04-10' } },
      preferred: [],
      academicCatalogVersion: '2026.1',
      taxonomyVersion: 'tax-v1',
    },
  } as unknown as Demand;
  expect(() => initialForm(existingWithBlankDeadline)).not.toThrow();
});

test('pagerSlots clamps non-finite NaN and Infinity arguments instead of emitting NaN or Infinity slots', () => {
  expect(pagerSlots(Number.NaN, 20)).toEqual([1, 2, 3, 4, 5, null, 20]);
  expect(pagerSlots(1, Number.NaN)).toEqual([1]);
  expect(pagerSlots(1, Number.POSITIVE_INFINITY)).toEqual([1]);
});

test('sharedFileBlob blocks NaN sizeBytes before fetching and matches RFC 9110 mixed-case Content-Type', async () => {
  const originalFetch = globalThis.fetch;
  try {
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'Content-Type': 'Application/PDF; charset=binary', 'Content-Length': '4' },
      });
    }) as typeof fetch;

    const nanFile: SharedFile = {
      fileId: LOWER_UUID,
      contentType: 'application/pdf',
      sizeBytes: Number.NaN,
      scanStatus: 'CLEAN',
    };
    await expect(sharedFileBlob('org-1', nanFile, new AbortController().signal)).rejects.toMatchObject({
      status: 409,
      errorCode: 'FILE_NOT_CLEAN',
    });
    expect(fetchCalls).toBe(0);

    const validFile: SharedFile = {
      fileId: LOWER_UUID,
      contentType: 'application/pdf',
      sizeBytes: 4,
      scanStatus: 'CLEAN',
    };
    const result = await sharedFileBlob('org-1', validFile, new AbortController().signal);
    expect(result.filename).toBe(`${LOWER_UUID}.pdf`);
    expect(result.blob.size).toBe(4);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
