import { expect, test } from '@playwright/test';
import {
  formatCriterionDisplay,
  resolveMajorLabel,
  resolveSkillLabel,
} from '../../src/modules/cooperation/referenceLabels';
import {
  admissionLabel,
  meetingStateLabel,
} from '../../src/modules/collaboration/meeting-labels';

test.describe('UCCT-441: referenceLabels and meeting-labels prototype safety', () => {
  test('never leaks Object.prototype properties for prototype keys', () => {
    for (const protoKey of ['constructor', 'toString', '__proto__', 'valueOf', 'hasOwnProperty']) {
      expect(resolveSkillLabel({}, protoKey)).toBe(protoKey);
      expect(resolveMajorLabel({}, protoKey)).toBe(protoKey);
      expect(formatCriterionDisplay(`SKILL:${protoKey}`, {})).toBe(protoKey.replace(/_/g, ' '));
      expect(meetingStateLabel(protoKey)).toBe('Đang cập nhật');
      expect(admissionLabel(protoKey)).toBe('Đang cập nhật');
    }
  });

  test('preserves valid own-property lookups and fallback names as controls', () => {
    expect(resolveSkillLabel({ JAVA: 'Java Backend' }, ' JAVA ')).toBe('Java Backend');
    expect(resolveSkillLabel({}, 'UNKNOWN_SKILL', 'Inline Skill')).toBe('Inline Skill');
    expect(resolveMajorLabel({ SE: 'Kỹ thuật phần mềm' }, 'SE')).toBe('Kỹ thuật phần mềm');
    expect(formatCriterionDisplay('SKILL:JAVA', { JAVA: 'Java Backend' })).toBe('Java Backend');
    expect(meetingStateLabel('OPEN')).toBe('Đang diễn ra');
    expect(meetingStateLabel('CANCELLED')).toBe('Đã hủy');
    expect(admissionLabel('APPROVED')).toBe('Được phép vào');
    expect(admissionLabel('REVOKED')).toBe('Đã thu hồi');
  });
});
