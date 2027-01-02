import { expect, test } from '@playwright/test';
import { validQuality } from '../../src/modules/freelance/QualityFields';

test('UCCT-437 validQuality rejects null and non-decimal numeric literals while accepting decimals 0 to 5', () => {
  expect(validQuality({
    QUALITY: null as unknown as string,
    TIMELINESS: '4',
    COMMUNICATION: '5',
  })).toBe(false);

  expect(validQuality({
    QUALITY: undefined as unknown as string,
    TIMELINESS: '4',
    COMMUNICATION: '5',
  })).toBe(false);

  for (const invalid of ['0x4', '1e0', '0o4', '0b10', '6', '5.01', '+4', '-1', '']) {
    expect(validQuality({
      QUALITY: invalid,
      TIMELINESS: '4',
      COMMUNICATION: '5',
    }), `expected ${invalid} to be rejected`).toBe(false);
  }

  for (const valid of ['0', '1', '3.5', '4', '5']) {
    expect(validQuality({
      QUALITY: valid,
      TIMELINESS: valid,
      COMMUNICATION: valid,
    })).toBe(true);
  }
});
