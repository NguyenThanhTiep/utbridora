const uuidToken = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const autoGroupCode = /^G-([0-9a-f]{6,8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CASE_STATES: Record<string, string> = {
  WAITING_START: 'Chờ bắt đầu',
  IN_PROGRESS: 'Đang thực tập',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  TERMINATED: 'Đã dừng',
};

const ISSUE_CATEGORIES: Record<string, string> = {
  DELAY: 'Chậm tiến độ',
  COMMUNICATION: 'Trao đổi và phối hợp',
  OTHER: 'Vấn đề khác',
};

const ISSUE_STATES: Record<string, string> = {
  OPEN: 'Mới mở',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã giải quyết',
};

const ASSIGNMENT_STATES: Record<string, string> = {
  NEW: 'Mới giao',
  IN_PROGRESS: 'Đang thực hiện',
  SUBMITTED: 'Đã nộp',
  REVISION_REQUIRED: 'Cần bổ sung',
  COMPLETED: 'Hoàn thành',
};

const INVITATION_STATES: Record<string, string> = {
  NEW_IDENTITY_PENDING: 'Chờ tạo tài khoản',
  ACCOUNT_PENDING: 'Chờ kích hoạt tài khoản',
  MEMBERSHIP_PENDING: 'Chờ chấp thuận',
  ACCEPTED: 'Đã chấp thuận',
  REVIEW_REQUIRED: 'Cần rà soát',
  REVOKED: 'Đã thu hồi',
  EXPIRED: 'Đã hết hạn',
};

const EVALUATION_STATES: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ công bố',
  PUBLISHED: 'Đã công bố',
};

const ROLE_KINDS: Record<string, string> = {
  HR: 'Nhân sự HR',
  MENTOR: 'Người hướng dẫn',
  COORDINATOR: 'Điều phối viên',
};

/** Shortens raw UUID or auto-generated `G-<uuid>` codes for user-facing headings while preserving readable codes. */
export function formatGroupCode(code: string): string {
  const auto = autoGroupCode.exec(code.trim());
  if (auto) return `G-${auto[1].slice(0, 6).toUpperCase()}`;
  if (uuidToken.test(code.trim())) return `#${code.trim().slice(-6).toUpperCase()}`;
  return code;
}

export function formatGroupTitle(group: { code: string; name?: string | null }, ordinal?: number): string {
  const name = group.name?.trim();
  if (name) return name;
  const code = group.code.trim();
  const demoNumber = /^utb-synth-\d{8}-v\d+-[\w-]+-(\d+)$/i.exec(code)?.[1];
  if (demoNumber) return 'Nhóm ' + demoNumber;
  if (ordinal !== undefined && (autoGroupCode.test(code) || uuidToken.test(code))) return 'Nhóm ' + ordinal;
  // Older records can store a readable group label in the code field.
  return /\s/u.test(code) ? code : 'Nhóm ' + formatGroupCode(code);
}

export function formatEntityShort(id: string, prefix = '#'): string {
  const clean = id.trim();
  if (!clean) return '—';
  return `${prefix}${clean.slice(-6).toUpperCase()}`;
}

const ownLabel = (map: Record<string, string>, key: string): string =>
  Object.prototype.hasOwnProperty.call(map, key) ? map[key] : key;

export function formatUserLabel(userId: string, currentUserId?: string, roleHint = 'Thành viên'): string {
  const clean = userId.trim();
  const current = currentUserId?.trim();
  if (!clean) return roleHint;
  if (current && clean.toLowerCase() === current.toLowerCase()) return 'Bạn';
  return `${roleHint} #${clean.slice(-6).toUpperCase()}`;
}

export function roleKindLabel(kind: string): string {
  return ownLabel(ROLE_KINDS, kind);
}

export function caseStateLabel(state: string): string {
  return ownLabel(CASE_STATES, state);
}

export function issueCategoryLabel(category: string): string {
  return ownLabel(ISSUE_CATEGORIES, category);
}

export function issueStateLabel(state: string): string {
  return ownLabel(ISSUE_STATES, state);
}

export function assignmentStateLabel(state: string): string {
  return ownLabel(ASSIGNMENT_STATES, state);
}

export function invitationStateLabel(state: string): string {
  return ownLabel(INVITATION_STATES, state);
}

export function evaluationStateLabel(state: string): string {
  return ownLabel(EVALUATION_STATES, state);
}
