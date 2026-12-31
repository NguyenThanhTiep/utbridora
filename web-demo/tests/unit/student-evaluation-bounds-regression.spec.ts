import { expect, test } from '@playwright/test';
import { studentEvaluation, wireScores, type StudentResult } from '../../src/modules/internship/evaluation';

function publishedResult(total100: number, rawScore: string): StudentResult {
  return {
    caseId: 'case-1',
    visibility: 'VISIBLE',
    reasonCode: 'VISIBLE',
    evaluation: {
      evaluationId: 'eval-1',
      caseId: 'case-1',
      template: { templateId: 'tpl-1', templateVersion: 1, criteria: [{ criterionCode: 'C1', label: 'Code', weight: 100 }] },
      scores: wireScores([{ criterionCode: 'C1', score: rawScore, comment: '', evidenceFileIds: [] }]),
      total100,
      state: 'PUBLISHED',
      revisionNo: 1,
      version: 1,
      publishedAt: '2026-12-30T10:00:00Z',
      decisionRef: 'DEC-01',
    },
  };
}

test('UCCT-375 studentEvaluation rejects NaN, non-finite, and out-of-range totals or scores', () => {
  expect(() => studentEvaluation(publishedResult(Number.NaN, 'not-a-number'), 'case-1')).toThrow();
  expect(() => studentEvaluation(publishedResult(Number.POSITIVE_INFINITY, '4'), 'case-1')).toThrow();
  expect(() => studentEvaluation(publishedResult(-0.1, '4'), 'case-1')).toThrow();
  expect(() => studentEvaluation(publishedResult(100.1, '4'), 'case-1')).toThrow();
  expect(() => studentEvaluation(publishedResult(80, 'not-a-number'), 'case-1')).toThrow();
  expect(() => studentEvaluation(publishedResult(80, '5.5'), 'case-1')).toThrow();
  expect(() => studentEvaluation(publishedResult(80, '-1'), 'case-1')).toThrow();

  const valid = studentEvaluation(publishedResult(85, '4.25'), 'case-1');
  expect(valid?.total100).toBe(85);
  expect(valid?.scores[0]?.score).toBe(4.25);
});
