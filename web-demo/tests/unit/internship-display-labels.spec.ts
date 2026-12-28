import { expect, test } from '@playwright/test';
import {
  assignmentStateLabel,
  caseStateLabel,
  evaluationStateLabel,
  formatEntityShort,
  formatGroupCode,
  formatGroupTitle,
  formatUserLabel,
  invitationStateLabel,
  issueCategoryLabel,
  issueStateLabel,
  roleKindLabel,
} from '../../src/modules/internship/displayLabels';

test('formatGroupCode shortens auto-generated G-UUID and raw UUID tokens while preserving readable codes', () => {
  expect(formatGroupCode('  G-abcdef12-1111-4222-8333-1234567890ab  ')).toBe('G-ABCDEF');
  expect(formatGroupCode('G-1234ab-1111-4222-8333-1234567890ab')).toBe('G-1234AB');
  expect(formatGroupCode('12345678-1111-4222-8333-123456abcdef')).toBe('#ABCDEF');
  expect(formatGroupCode('FE-01')).toBe('FE-01');
});

test('formatGroupTitle prioritizes trimmed name, synthetic number, auto-code ordinal, and spaced legacy code', () => {
  expect(formatGroupTitle({ code: 'utb-synth-20261228-v1-a-9', name: '  Nhóm Backend  ' }, 3)).toBe('Nhóm Backend');
  expect(formatGroupTitle({ code: 'utb-synth-20261228-v2-core-14', name: '   ' }, 3)).toBe('Nhóm 14');
  expect(formatGroupTitle({ code: 'G-abcdef12-1111-4222-8333-1234567890ab' }, 5)).toBe('Nhóm 5');
  expect(formatGroupTitle({ code: '12345678-1111-4222-8333-123456abcdef' }, 7)).toBe('Nhóm 7');
  expect(formatGroupTitle({ code: 'TEAM-A' }, 5)).toBe('Nhóm TEAM-A');
  expect(formatGroupTitle({ code: 'Backend Team 1' })).toBe('Backend Team 1');
  expect(formatGroupTitle({ code: 'FE-01' })).toBe('Nhóm FE-01');
});

test('formatEntityShort handles empty inputs, short tokens, long IDs, and custom prefixes', () => {
  expect(formatEntityShort('')).toBe('—');
  expect(formatEntityShort('   ')).toBe('—');
  expect(formatEntityShort('ab12')).toBe('#AB12');
  expect(formatEntityShort('  case-00112233aa  ')).toBe('#2233AA');
  expect(formatEntityShort('abc123def', 'HS-')).toBe('HS-123DEF');
});

test('formatUserLabel detects current user case-insensitively and formats fallback role hints', () => {
  expect(formatUserLabel('')).toBe('Thành viên');
  expect(formatUserLabel('   ', 'u1', 'Mentor')).toBe('Mentor');
  expect(formatUserLabel('User-ABC-123', 'user-abc-123')).toBe('Bạn');
  expect(formatUserLabel('user-99aabbcc', 'other-user')).toBe('Thành viên #AABBCC');
  expect(formatUserLabel('user-99aabbcc', 'other-user', 'Mentor')).toBe('Mentor #AABBCC');
});

test('all seven internship enum label mappers translate every known code and preserve unknown values', () => {
  expect(roleKindLabel('HR')).toBe('Nhân sự HR');
  expect(roleKindLabel('MENTOR')).toBe('Người hướng dẫn');
  expect(roleKindLabel('COORDINATOR')).toBe('Điều phối viên');
  expect(roleKindLabel('CUSTOM_ROLE')).toBe('CUSTOM_ROLE');

  expect(caseStateLabel('WAITING_START')).toBe('Chờ bắt đầu');
  expect(caseStateLabel('IN_PROGRESS')).toBe('Đang thực tập');
  expect(caseStateLabel('COMPLETED')).toBe('Hoàn thành');
  expect(caseStateLabel('CANCELLED')).toBe('Đã hủy');
  expect(caseStateLabel('TERMINATED')).toBe('Đã dừng');
  expect(caseStateLabel('UNKNOWN_CASE')).toBe('UNKNOWN_CASE');

  expect(issueCategoryLabel('DELAY')).toBe('Chậm tiến độ');
  expect(issueCategoryLabel('COMMUNICATION')).toBe('Trao đổi và phối hợp');
  expect(issueCategoryLabel('OTHER')).toBe('Vấn đề khác');
  expect(issueCategoryLabel('X')).toBe('X');

  expect(issueStateLabel('OPEN')).toBe('Mới mở');
  expect(issueStateLabel('IN_PROGRESS')).toBe('Đang xử lý');
  expect(issueStateLabel('RESOLVED')).toBe('Đã giải quyết');
  expect(issueStateLabel('Y')).toBe('Y');

  expect(assignmentStateLabel('NEW')).toBe('Mới giao');
  expect(assignmentStateLabel('IN_PROGRESS')).toBe('Đang thực hiện');
  expect(assignmentStateLabel('SUBMITTED')).toBe('Đã nộp');
  expect(assignmentStateLabel('REVISION_REQUIRED')).toBe('Cần bổ sung');
  expect(assignmentStateLabel('COMPLETED')).toBe('Hoàn thành');
  expect(assignmentStateLabel('Z')).toBe('Z');

  expect(invitationStateLabel('NEW_IDENTITY_PENDING')).toBe('Chờ tạo tài khoản');
  expect(invitationStateLabel('ACCOUNT_PENDING')).toBe('Chờ kích hoạt tài khoản');
  expect(invitationStateLabel('MEMBERSHIP_PENDING')).toBe('Chờ chấp thuận');
  expect(invitationStateLabel('ACCEPTED')).toBe('Đã chấp thuận');
  expect(invitationStateLabel('REVIEW_REQUIRED')).toBe('Cần rà soát');
  expect(invitationStateLabel('REVOKED')).toBe('Đã thu hồi');
  expect(invitationStateLabel('EXPIRED')).toBe('Đã hết hạn');
  expect(invitationStateLabel('W')).toBe('W');

  expect(evaluationStateLabel('DRAFT')).toBe('Bản nháp');
  expect(evaluationStateLabel('SUBMITTED')).toBe('Chờ công bố');
  expect(evaluationStateLabel('PUBLISHED')).toBe('Đã công bố');
  expect(evaluationStateLabel('Q')).toBe('Q');
});
