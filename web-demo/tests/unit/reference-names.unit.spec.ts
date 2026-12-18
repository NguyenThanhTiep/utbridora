import { expect, test } from '@playwright/test';
import { formatCriterionDisplay, resolveMajorLabel, resolveSkillLabel } from '../../src/modules/cooperation/referenceLabels';
import { academicTermDisplay, academicTermLabel } from '../../src/ui/academicTerms';

test('term labels use actual dates and never infer a semester from a synthetic code', () => {
  const term = { termCode: 'utb-synth-20261128-v1-2026-2027', startDate: '2026-08-20', endDate: '2027-04-07' };
  expect(academicTermDisplay(term)).toEqual({ name: 'Kỳ thực tập 2026–2027', period: '20/08/2026 – 07/04/2027' });
  expect(academicTermLabel({ ...term, termCode: '2026-2027-HK1' })).toBe('Học kỳ 1 · Năm học 2026–2027 · 20/08/2026 – 07/04/2027');
  expect(academicTermLabel({ termCode: 'Đợt thực tập tốt nghiệp' })).toBe('Đợt thực tập tốt nghiệp');
  expect(academicTermLabel({ termCode: term.termCode })).toBe('Kỳ thực tập (dữ liệu mẫu)');
});

test('resolves canonical skill and major names before falling back to raw codes', () => {
  const skills = { BIO_1: 'An toàn sinh học', BIO_4: 'Công nghệ vi sinh', CHEM_3: 'Excel' };
  const majors = { '7420201': 'Công nghệ sinh học', '7480201': 'Công nghệ thông tin' };

  expect(resolveSkillLabel(skills, 'CHEM_3', 'CHEM_3')).toBe('Excel');
  expect(resolveSkillLabel(skills, 'CUSTOM_1', 'Phân tích số liệu')).toBe('Phân tích số liệu');
  expect(resolveSkillLabel(skills, 'UNKNOWN_CODE')).toBe('UNKNOWN_CODE');

  expect(resolveMajorLabel(majors, '7420201')).toBe('Công nghệ sinh học');
  expect(resolveMajorLabel(majors, 'UNMAPPED')).toBe('UNMAPPED');

  expect(formatCriterionDisplay('BIO_4', skills, majors, ['7420201'], 'SKILL')).toBe('Công nghệ vi sinh');
  expect(formatCriterionDisplay('SKILL:CHEM_3', skills, majors, ['7420201'], 'SKILL')).toBe('Excel');
  expect(formatCriterionDisplay('MAJOR', skills, majors, ['7420201'], 'MAJOR')).toBe('Ngành Công nghệ sinh học');
  expect(formatCriterionDisplay('MAJOR', skills, majors, [], 'MAJOR')).toBe('Ngành học');
  expect(formatCriterionDisplay('AVAILABILITY', skills, majors, ['7420201'], 'AVAILABILITY')).toBe('Lịch thực tập');
});
