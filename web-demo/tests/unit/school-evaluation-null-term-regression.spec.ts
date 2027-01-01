import { expect, test } from '@playwright/test';
import { schoolEvaluation } from '../../src/modules/cooperation/proposals/schoolEvaluation';

test.describe('UCCT-374: schoolEvaluation optional termId null handling', () => {
  const baseDto = {
    evaluationId: 'eval-374',
    caseId: 'case-374',
    state: 'PUBLISHED',
    total100: 91,
    revisionNo: 2,
    publishedAt: '2026-12-30T10:00:00Z',
    visibilityMode: 'DETAILED',
    comments: ['Solid internship performance'],
  };

  test('accepts published evaluation DTO when optional termId is null or omitted', () => {
    const withNull = schoolEvaluation({ ...baseDto, termId: null }, { caseId: 'case-374', termId: 'term-1' });
    expect(withNull).not.toBeNull();
    expect(withNull?.evaluationId).toBe('eval-374');
    expect(withNull?.total100).toBe(91);

    const withUndefined = schoolEvaluation({ ...baseDto }, { caseId: 'case-374', termId: 'term-1' });
    expect(withUndefined).not.toBeNull();
    expect(withUndefined?.total100).toBe(91);
  });

  test('accepts matching termId and rejects mismatched non-null termId', () => {
    const matching = schoolEvaluation({ ...baseDto, termId: 'term-1' }, { caseId: 'case-374', termId: 'term-1' });
    expect(matching).not.toBeNull();

    const mismatched = schoolEvaluation({ ...baseDto, termId: 'term-other' }, { caseId: 'case-374', termId: 'term-1' });
    expect(mismatched).toBeNull();
  });
});
