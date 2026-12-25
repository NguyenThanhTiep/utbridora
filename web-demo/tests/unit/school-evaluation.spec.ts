import { expect, test } from '@playwright/test';
import { schoolEvaluation } from '../../src/modules/cooperation/proposals/schoolEvaluation';

test('schoolEvaluation requires a matching identifier and rejects conflicting placements', () => {
  const dto = { evaluationId: 'e', placementId: 'p', state: 'DRAFT' };
  const scope = { caseId: 'c', termId: 't' };
  expect(schoolEvaluation(dto, scope)).toBeNull();
  expect(schoolEvaluation({ ...dto, caseId: 'c' }, { ...scope, placementId: 'other' })).toBeNull();
});

test('schoolEvaluation preserves valid evaluation when optional scope.placementId is omitted', () => {
  const dto = {
    evaluationId: 'eval-1',
    caseId: 'case-1',
    placementId: 'place-1',
    termId: 'term-1',
    state: 'PUBLISHED',
    total100: 88,
    revisionNo: 1,
    publishedAt: '2026-12-20T10:00:00Z',
    visibilityMode: 'DETAILED',
    comments: ['Strong backend work']
  };

  const result = schoolEvaluation(dto, { caseId: 'case-1', termId: 'term-1' });
  expect(result).not.toBeNull();
  expect(result?.evaluationId).toBe('eval-1');
  expect(result?.total100).toBe(88);
});

test('schoolEvaluation handles JSON null on absent caseId or placementId scope fields', () => {
  const placementOnlyDto = {
    evaluationId: 'eval-2',
    caseId: null,
    placementId: 'place-1',
    termId: 'term-1',
    state: 'PUBLISHED',
    total100: 91
  };
  const res1 = schoolEvaluation(placementOnlyDto, { caseId: 'case-1', placementId: 'place-1', termId: 'term-1' });
  expect(res1).not.toBeNull();
  expect(res1?.evaluationId).toBe('eval-2');

  const caseOnlyDto = {
    evaluationId: 'eval-3',
    caseId: 'case-1',
    placementId: null,
    termId: 'term-1',
    state: 'PUBLISHED',
    total100: 84
  };
  const res2 = schoolEvaluation(caseOnlyDto, { caseId: 'case-1', placementId: 'place-1', termId: 'term-1' });
  expect(res2).not.toBeNull();
  expect(res2?.evaluationId).toBe('eval-3');
});

test('schoolEvaluation treats null publicationStatus as absent while rejecting conflicting states', () => {
  const withNullStatus = {
    evaluationId: 'eval-4',
    caseId: 'case-1',
    termId: 'term-1',
    state: 'PUBLISHED',
    publicationStatus: null,
    total100: 85
  };
  expect(() => schoolEvaluation(withNullStatus, { caseId: 'case-1', termId: 'term-1' })).not.toThrow();
  const parsed = schoolEvaluation(withNullStatus, { caseId: 'case-1', termId: 'term-1' });
  expect(parsed?.state).toBe('PUBLISHED');
  expect(parsed?.total100).toBe(85);

  const conflicting = {
    evaluationId: 'eval-5',
    caseId: 'case-1',
    termId: 'term-1',
    state: 'DRAFT',
    publicationStatus: 'PUBLISHED',
    total100: 85
  };
  expect(() => schoolEvaluation(conflicting, { caseId: 'case-1', termId: 'term-1' })).toThrow('Invalid evaluation fields');
});

test('schoolEvaluation rejects invalid score bounds, unscoped payloads, and deduplicates comments', () => {
  expect(() => schoolEvaluation(null, { caseId: 'case-1', termId: 'term-1' })).toThrow('Invalid evaluation');
  expect(() => schoolEvaluation({ evaluationId: 'e1' }, { caseId: 'case-1', termId: 'term-1' })).toThrow('Unscoped evaluation');
  expect(schoolEvaluation({ evaluationId: 'e1', caseId: 'other-case', termId: 'term-1', state: 'DRAFT' }, { caseId: 'case-1', termId: 'term-1' })).toBeNull();

  expect(() => schoolEvaluation({
    evaluationId: 'e2', caseId: 'case-1', termId: 'term-1', state: 'PUBLISHED', total100: null
  }, { caseId: 'case-1', termId: 'term-1' })).toThrow('Invalid evaluation fields');

  expect(() => schoolEvaluation({
    evaluationId: 'e3', caseId: 'case-1', termId: 'term-1', state: 'PUBLISHED', total100: 101
  }, { caseId: 'case-1', termId: 'term-1' })).toThrow('Invalid evaluation fields');

  const deduped = schoolEvaluation({
    evaluationId: 'e4',
    caseId: 'case-1',
    termId: 'term-1',
    state: 'DRAFT',
    comments: ['Good progress', 'Good progress'],
    scores: [{ comment: 'Good progress' }, { comment: 'Add unit tests' }]
  }, { caseId: 'case-1', termId: 'term-1' });
  expect(deduped?.comments).toEqual(['Good progress', 'Add unit tests']);
});
