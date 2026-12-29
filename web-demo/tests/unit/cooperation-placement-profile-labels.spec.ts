import { test, expect } from '@playwright/test';
import { placementStateLabels } from '../../src/modules/cooperation/proposals/placementLabels';
import { profileFieldLabels } from '../../src/modules/cooperation/proposals/ProfileFieldLabels';
import { assignmentDecisionLabel } from '../../src/ui/decisionReference';

test.describe('placement labels, profile field labels, and decision reference formatting', () => {
  test('placementStateLabels covers all five canonical placement lifecycle states', () => {
    expect(Object.keys(placementStateLabels).sort()).toEqual([
      'ACTIVE',
      'APPROVED',
      'CANCELLED',
      'COMPLETED',
      'PENDING_APPROVAL',
    ]);
    expect(placementStateLabels.PENDING_APPROVAL).toBe('Chờ trường phê duyệt');
    expect(placementStateLabels.APPROVED).toBe('Đã duyệt, chờ bắt đầu');
    expect(placementStateLabels.ACTIVE).toBe('Đang thực tập');
    expect(placementStateLabels.CANCELLED).toBe('Đã hủy');
    expect(placementStateLabels.COMPLETED).toBe('Đã hoàn thành');
  });

  test('profileFieldLabels maps all ten student profile fields to Vietnamese labels', () => {
    expect(Object.keys(profileFieldLabels).sort()).toEqual([
      'certificates',
      'cv',
      'displayName',
      'email',
      'evidence',
      'majorCode',
      'phone',
      'projects',
      'skills',
      'studentCode',
    ]);
    expect(profileFieldLabels.majorCode).toBe('Ngành');
    expect(profileFieldLabels.skills).toBe('Kỹ năng');
    expect(profileFieldLabels.studentCode).toBe('Mã sinh viên');
    expect(profileFieldLabels.evidence).toBe('Minh chứng');
  });

  test('assignmentDecisionLabel masks exact synthetic decision references', () => {
    expect(assignmentDecisionLabel('utb-synth-20261230-v1/SYNTHETIC')).toBe('Phân công mẫu');
    expect(assignmentDecisionLabel('utb-synth-20250101-v42/SYNTHETIC')).toBe('Phân công mẫu');
  });

  test('assignmentDecisionLabel preserves real references and near-miss synthetic strings', () => {
    expect(assignmentDecisionLabel('QD-2026/001')).toBe('QD-2026/001');
    expect(assignmentDecisionLabel('utb-synth-2026123-v1/SYNTHETIC')).toBe('utb-synth-2026123-v1/SYNTHETIC');
    expect(assignmentDecisionLabel('utb-synth-20261230-v/SYNTHETIC')).toBe('utb-synth-20261230-v/SYNTHETIC');
    expect(assignmentDecisionLabel('utb-synth-20261230-v1/synthetic')).toBe('utb-synth-20261230-v1/synthetic');
    expect(assignmentDecisionLabel('prefix-utb-synth-20261230-v1/SYNTHETIC')).toBe('prefix-utb-synth-20261230-v1/SYNTHETIC');
    expect(assignmentDecisionLabel('')).toBe('');
  });
});
