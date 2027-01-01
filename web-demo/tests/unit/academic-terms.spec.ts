import { test, expect } from '@playwright/test';
import {
  academicTermCode,
  academicTermDisplay,
  academicTermLabel,
  academicTermName,
  academicTermScopeLabel,
  parseAcademicTerm,
} from '../../src/ui/academicTerms';

test.describe('academicTerms helper utilities', () => {
  test('TC01: academicTermCode builds valid consecutive year codes and rejects out-of-range years', () => {
    expect(academicTermCode('2026', 'HK1')).toBe('2026-2027-HK1');
    expect(academicTermCode('2027', 'HK2')).toBe('2027-2028-HK2');
    expect(academicTermCode('2028', 'HE')).toBe('2028-2029-HE');
    expect(academicTermCode('9999', 'HK1')).toBe('');
    expect(academicTermCode('0999', 'HK1')).toBe('');
    expect(academicTermCode('20a6', 'HK1')).toBe('');
  });

  test('TC02: parseAcademicTerm parses valid codes and rejects non-consecutive or invalid suffixes', () => {
    expect(parseAcademicTerm('2026-2027-HK1')).toEqual({ startYear: '2026', semester: 'HK1' });
    expect(parseAcademicTerm('2026-2027-HE')).toEqual({ startYear: '2026', semester: 'HE' });
    expect(parseAcademicTerm('2026-2028-HK1')).toBeNull();
    expect(parseAcademicTerm('2026-2025-HK1')).toBeNull();
    expect(parseAcademicTerm('2026-2027-HK3')).toBeNull();
    expect(parseAcademicTerm('utb-synth-2026-2027')).toBeNull();
  });

  test('TC03: academicTermName returns Vietnamese semester and school year labels', () => {
    expect(academicTermName('2026-2027-HK1')).toBe('Học kỳ 1 · Năm học 2026–2027');
    expect(academicTermName('2026-2027-HK2')).toBe('Học kỳ 2 · Năm học 2026–2027');
    expect(academicTermName('2026-2027-HE')).toBe('Học kỳ hè · Năm học 2026–2027');
    expect(academicTermName('custom-term')).toBeNull();
  });

  test('TC04: academicTermDisplay formats single-year and cross-year valid date ranges', () => {
    expect(academicTermDisplay({ termCode: '2026-2027-HK1', startDate: '2026-09-01', endDate: '2026-12-31' })).toEqual({
      name: 'Học kỳ 1 · Năm học 2026–2027',
      period: '01/09/2026 – 31/12/2026',
    });
    expect(academicTermDisplay({ termCode: 'demo-spring', startDate: '2026-11-15', endDate: '2027-02-20' })).toEqual({
      name: 'Kỳ thực tập 2026–2027',
      period: '15/11/2026 – 20/02/2027',
    });
  });

  test('TC05: academicTermDisplay rejects impossible calendar dates and inverted ranges', () => {
    expect(academicTermDisplay({ termCode: 'demo-bad', startDate: '2026-02-30', endDate: '2026-03-10' })).toEqual({
      name: 'Kỳ thực tập (dữ liệu mẫu)',
      period: '',
    });
    expect(academicTermDisplay({ termCode: 'CUSTOM-01', startDate: '2027-05-01', endDate: '2027-04-01' })).toEqual({
      name: 'CUSTOM-01',
      period: '',
    });
  });

  test('TC06: academicTermLabel and academicTermScopeLabel handle standard, synthetic, and custom codes', () => {
    expect(academicTermLabel({ termCode: '2026-2027-HK2', startDate: '2027-01-10', endDate: '2027-05-10' }))
      .toBe('Học kỳ 2 · Năm học 2026–2027 · 10/01/2027 – 10/05/2027');
    expect(academicTermLabel({ termCode: 'CUSTOM-TERM' })).toBe('CUSTOM-TERM');
    expect(academicTermScopeLabel('utb-synth-ctu-2026-2027')).toBe('Kỳ thực tập 2026–2027');
    expect(academicTermScopeLabel('2026-2027-HK1')).toBe('Học kỳ 1 · Năm học 2026–2027');
    expect(academicTermScopeLabel('CUSTOM-TERM')).toBe('Kỳ thực tập');
  });
});
