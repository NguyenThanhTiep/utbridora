import { expect, test } from '@playwright/test';
import { demandInput, type FormData, validateDemandForm } from '../../src/modules/cooperation/demand/form';

function validForm(overrides: Partial<FormData> = {}): FormData {
  return {
    schoolOrgId: 'school-1',
    termId: 'term-1',
    title: 'Java Backend Intern',
    quantity: '5',
    description: 'Build REST APIs and automated tests',
    location: 'Ho Chi Minh City',
    benefits: 'Monthly allowance',
    deadline: '2026-12-30T17:00:00',
    majorCodes: 'SE, CS',
    startDate: '2027-01-05',
    endDate: '2027-04-05',
    academicCatalogVersion: 'cat-v1',
    taxonomyVersion: 'skills-v1',
    required: [{ id: 'r1', skillCode: 'JAVA', minLevel: '3', minYearsPractice: '1' }],
    preferred: [],
    ...overrides
  };
}

test('whitespace in optional numeric skill fields must map to null instead of coercing to 0', () => {
  const form = validForm({
    required: [{ id: 'r1', skillCode: 'JAVA', minLevel: '   ', minYearsPractice: '   ' }]
  });

  const payload = demandInput(form, null);
  expect(payload.required.skills[0].minLevel).toBeNull();
  expect(payload.required.skills[0].minYearsPractice).toBeNull();
});

test('validateDemandForm reports DUPLICATE_SKILL even when another skill row is blank', () => {
  const form = validForm({
    required: [
      { id: 'r1', skillCode: 'JAVA', minLevel: '', minYearsPractice: '' },
      { id: 'r2', skillCode: 'JAVA', minLevel: '', minYearsPractice: '' }
    ],
    preferred: [
      { id: 'p1', skillCode: '', minLevel: '', minYearsPractice: '' }
    ]
  });

  const errors = validateDemandForm(form);
  expect(errors.some(e => e.code === 'DUPLICATE_SKILL')).toBe(true);
});

test('demandInput rejects whitespace-only schoolOrgId and termId', () => {
  const form = validForm({ schoolOrgId: '   ', termId: '   ' });
  expect(() => demandInput(form, null)).toThrow();
  for (const field of ['schoolOrgId', 'termId'] as const) {
    const invalid = validForm({ [field]: '\t\u3000' });
    expect(validateDemandForm(invalid)).toContainEqual(expect.objectContaining({ field, code: 'REQUIRED' }));
    expect(() => demandInput(invalid, null)).toThrow();
  }
  expect(demandInput(validForm({ schoolOrgId: ' school-1 ', termId: ' term-1 ' }), null))
    .toMatchObject({ schoolOrgId: 'school-1', termId: 'term-1' });
});

test('validateDemandForm and demandInput reject inverted date range with leading whitespace', () => {
  const form = validForm({ startDate: ' 2026-06-01', endDate: '2026-05-01' });
  const errors = validateDemandForm(form);
  expect(errors.some(e => e.code === 'INVALID_RANGE')).toBe(true);
  expect(() => demandInput(form, null)).toThrow();
});

test('validateDemandForm enforces quantity integer bounds 1..5000 and majorCodes splitting', () => {
  expect(validateDemandForm(validForm())).toEqual([]);
  expect(validateDemandForm(validForm({ quantity: '0' })).some(e => e.field === 'quantity')).toBe(true);
  expect(validateDemandForm(validForm({ quantity: '5001' })).some(e => e.field === 'quantity')).toBe(true);
  expect(validateDemandForm(validForm({ quantity: '1.5' })).some(e => e.field === 'quantity')).toBe(true);

  const payload = demandInput(validForm({ majorCodes: 'SE; CS ,  AI ' }), null);
  expect(payload.required.majorCodes).toEqual(['SE', 'CS', 'AI']);
});
