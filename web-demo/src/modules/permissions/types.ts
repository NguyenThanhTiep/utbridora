export type PermissionDefinition = { code: string; label: string; description: string; group: string };
export type PermissionArea = 'general' | 'organization' | 'school' | 'internship' | 'screening' | 'freelance' | 'admin';
export const permissionAreas: { id: PermissionArea; label: string }[] = [
  { id: 'general', label: 'Tôi chưa biết đang thiếu gì' }, { id: 'organization', label: 'Tổ chức và danh bạ đối tác' },
  { id: 'school', label: 'Nghiệp vụ nhà trường' }, { id: 'internship', label: 'Điều phối, HR và Mentor' },
  { id: 'screening', label: 'Phỏng vấn và bài test' }, { id: 'freelance', label: 'Dự án Freelance' }, { id: 'admin', label: 'Quản trị hệ thống' },
];
export type Amendment = {
  path: string; headers?: Record<string, string>; values: Record<string, unknown>;
  permissionField?: 'permissionCodes' | 'capabilities'; allowedPermissionCodes: string[];
  allowedProfileReadFields?: string[]; validFromField?: 'validFrom' | 'effectiveFrom'; validUntilField?: 'validUntil' | 'effectiveUntil';
  minValidFrom?: string; maxValidUntil?: string;
};
export type Revocation = { path: string; method: 'POST' | 'DELETE'; headers?: Record<string, string>; values: Record<string, unknown>; requiresDecisionRef?: boolean };
export type GrantView = {
  directExecution?:boolean;directPermissionCodes?:string[];delegablePermissionCodes?:string[];directScope?:string;directConfigured?:boolean;
  id: string; kind: string; userId: string; displayName: string; email: string; organizationId: string | null;
  organizationName: string; scopeLabel: string; permissionCodes: string[]; effectivePermissionCodes: string[];
  validFrom: string | null; validUntil: string | null; active: boolean; effective: boolean; version: number;
  grantedBy: string | null; grantorName: string; canAmend: boolean; canRevoke: boolean; managePath: string; explanation: string;
  amendment?: Amendment | null; revocation?: Revocation | null;
  profileReadFields?: string[]; effectiveProfileReadFields?: string[];
};
export type ManageRoute = { id: string; title: string; description: string; path: string; category: string };
export type Overview = { received: GrantView[]; issued: GrantView[]; receivedTotal: number; issuedTotal: number;
  routes: ManageRoute[]; catalog: PermissionDefinition[]; asOf: string };
export type GrantPage = { content: GrantView[]; page: number; size: number; totalElements: number; totalPages: number };
export type PermissionHelp = { title: string; steps: { title: string; description: string; path: string; canOpen?: boolean }[]; notes: string[] };
export type GrantHistory = { id?: string; action: string; occurredAt: string; actorName: string; reasonCode: string | null };

export function safeManagePath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//') || /[\\\u0000-\u001f]/.test(path)) return null;
  const url = new URL(path, 'https://permission.invalid');
  return url.origin === 'https://permission.invalid' ? url.pathname + url.search + url.hash : null;
}
export function permissionLabel(code: string, catalog: PermissionDefinition[]) {
  return catalog.find(item => item.code === code)?.label || code;
}
export function grantState(row: GrantView, now = Date.now()) {
  if (!row.active) return { id: 'inactive', label: 'Đã thu hồi', tone: 'inactive' };
  if (row.validUntil !== null) {
    const until = Date.parse(row.validUntil);
    if (Number.isNaN(until)) return { id: 'blocked', label: 'Chưa đủ điều kiện', tone: 'waiting' };
    if (until <= now) return { id: 'inactive', label: 'Đã hết hạn', tone: 'inactive' };
  }
  if (row.validFrom !== null) {
    const from = Date.parse(row.validFrom);
    if (Number.isNaN(from)) return { id: 'blocked', label: 'Chưa đủ điều kiện', tone: 'waiting' };
    if (from > now) return { id: 'scheduled', label: 'Chưa đến hiệu lực', tone: 'waiting' };
  }
  if (row.kind === 'MEMBERSHIP') return { id: 'blocked', label: 'Vai trò nền', tone: 'waiting' };
  return row.effective ? { id: 'effective', label: 'Đang có hiệu lực', tone: 'effective' }
    : { id: 'blocked', label: 'Chưa đủ điều kiện', tone: 'waiting' };
}
const PERMISSION_AREAS_BY_KIND: Record<string, PermissionArea> = {
  MANDATE: 'organization',
  SCHOOL_DELEGATION: 'school',
  CONTEXT_ASSIGNMENT: 'internship',
  SCREENING_ASSIGNMENT: 'screening',
  FREELANCE_ASSIGNMENT: 'freelance',
};
export function permissionAreaForKind(kind: string): PermissionArea {
  return Object.prototype.hasOwnProperty.call(PERMISSION_AREAS_BY_KIND, kind)
    ? PERMISSION_AREAS_BY_KIND[kind]
    : 'general';
}
export function groupPermissions(codes: string[], catalog: PermissionDefinition[]) {
  const groups = new Map<string, PermissionDefinition[]>();
  [...new Set(codes)].forEach(code => {
    const item = catalog.find(option => option.code === code) || { code, label: code, description: 'Mã quyền nghiệp vụ; xem hướng dẫn tại nơi cấp quyền.', group: 'Quyền khác' };
    groups.set(item.group, [...(groups.get(item.group) || []), item]);
  });
  return [...groups].map(([label, options]) => ({ id: label, label, options }));
}
