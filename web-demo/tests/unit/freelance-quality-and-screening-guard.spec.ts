import { test, expect } from '@playwright/test';
import {
  defaultSelection,
  qualityLabels,
  selectionLabels,
  validQuality,
} from '../../src/modules/freelance/QualityFields';
import { screeningBlocksAcceptance } from '../../src/modules/cooperation/proposals/ScreeningDecisionStatus';
import type { ScreeningDecisionSummary } from '../../src/modules/cooperation/proposals/types';

function makeSummary(overrides: Partial<ScreeningDecisionSummary> = {}): ScreeningDecisionSummary {
  return {
    required: true,
    satisfied: false,
    status: 'PENDING',
    requiredRounds: 2,
    passedRounds: 1,
    rounds: [],
    ...overrides,
  } as ScreeningDecisionSummary;
}

test.describe('Freelance QualityFields and Screening acceptance guard', () => {
  test('TC01: defaultSelection has weights summing strictly to 100 and valid passMark', () => {
    const totalWeight = defaultSelection.criteria.reduce((sum, item) => sum + item.weight, 0);
    expect(totalWeight).toBe(100);
    expect(defaultSelection.passMark).toBeGreaterThanOrEqual(1);
    expect(defaultSelection.passMark).toBeLessThanOrEqual(100);
    expect(defaultSelection.durationMinutes).toBeGreaterThanOrEqual(15);
  });

  test('TC02: selectionLabels and qualityLabels define non-empty Vietnamese text for all keys', () => {
    expect(Object.keys(selectionLabels).sort()).toEqual(['BOTH', 'INTERVIEW', 'PROFILE', 'WRITTEN']);
    for (const label of Object.values(selectionLabels)) {
      expect(label.trim().length).toBeGreaterThan(0);
    }
    expect(Object.keys(qualityLabels).sort()).toEqual(['COMMUNICATION', 'QUALITY', 'TIMELINESS']);
    for (const label of Object.values(qualityLabels)) {
      expect(label.trim().length).toBeGreaterThan(0);
    }
  });

  test('TC03: validQuality accepts boundary scores 0, 2.5, and 5', () => {
    expect(validQuality({ QUALITY: '0', TIMELINESS: '2.5', COMMUNICATION: '5' })).toBe(true);
    expect(validQuality({ QUALITY: '5', TIMELINESS: '5', COMMUNICATION: '5' })).toBe(true);
    expect(validQuality({ QUALITY: '0', TIMELINESS: '0', COMMUNICATION: '0' })).toBe(true);
  });

  test('TC04: validQuality rejects out-of-range, blank, and non-numeric string inputs', () => {
    expect(validQuality({ QUALITY: '-0.5', TIMELINESS: '3', COMMUNICATION: '4' })).toBe(false);
    expect(validQuality({ QUALITY: '5.5', TIMELINESS: '3', COMMUNICATION: '4' })).toBe(false);
    expect(validQuality({ QUALITY: '', TIMELINESS: '3', COMMUNICATION: '4' })).toBe(false);
    expect(validQuality({ QUALITY: '   ', TIMELINESS: '3', COMMUNICATION: '4' })).toBe(false);
    expect(validQuality({ QUALITY: 'abc', TIMELINESS: '3', COMMUNICATION: '4' })).toBe(false);
  });

  test('TC05: screeningBlocksAcceptance unblocks only satisfied PASSED or NOT_REQUIRED summaries', () => {
    expect(screeningBlocksAcceptance(makeSummary({ satisfied: true, status: 'PASSED' }))).toBe(false);
    expect(screeningBlocksAcceptance(makeSummary({ satisfied: true, status: 'NOT_REQUIRED', required: false }))).toBe(false);
    expect(screeningBlocksAcceptance(makeSummary({ satisfied: false, status: 'PASSED' }))).toBe(true);
    expect(screeningBlocksAcceptance(makeSummary({ satisfied: false, status: 'NOT_REQUIRED' }))).toBe(true);
  });

  test('TC06: screeningBlocksAcceptance fails closed on null, undefined, and non-passing statuses', () => {
    expect(screeningBlocksAcceptance(null)).toBe(true);
    expect(screeningBlocksAcceptance(undefined)).toBe(true);
    for (const status of ['PENDING', 'FAILED', 'REVIEWING', 'INVALID', 'UNAVAILABLE', 'RESTRICTED'] as const) {
      expect(screeningBlocksAcceptance(makeSummary({ satisfied: true, status }))).toBe(true);
    }
  });
});
