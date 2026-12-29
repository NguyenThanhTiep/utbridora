import { expect, test } from '@playwright/test';
import { pagerSlots } from '../../src/ui/pagerWindow';

test('non-finite current pages fall back to the first finite window', () => {
  for (const current of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    expect(pagerSlots(current, 20)).toEqual([1, 2, 3, 4, 5, null, 20]);
    expect(pagerSlots(current, 5)).toEqual([1, 2, 3, 4, 5]);
  }
});

test('non-finite totals produce one valid page for finite and non-finite current pages', () => {
  for (const total of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    for (const current of [1, 15, -3, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(pagerSlots(current, total)).toEqual([1]);
    }
  }
});

test('finite fractional and out-of-range inputs retain the existing clamping and window rules', () => {
  expect(pagerSlots(6.8, 20.9)).toEqual([1, null, 5, 6, 7, null, 20]);
  expect(pagerSlots(-2, 8)).toEqual([1, 2, 3, 4, 5, null, 8]);
  expect(pagerSlots(100, 20)).toEqual([1, null, 16, 17, 18, 19, 20]);
  expect(pagerSlots(2, 0)).toEqual([1]);
  expect(pagerSlots(2, -10)).toEqual([1]);
});

test('non-finite current pages preserve the seven-to-eight page window boundary', () => {
  for (const current of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    expect(pagerSlots(current, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pagerSlots(current, 8)).toEqual([1, 2, 3, 4, 5, null, 8]);
  }
});
