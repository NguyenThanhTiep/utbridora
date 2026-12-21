import { useCallback, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { Page } from './api';
import { DateInput, type DateInputRangeConfig } from './ui/DateInput';
import { PagerNav } from './ui/PagerNav';
import './ui/skeleton.css';

export function Icon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  const paths: Record<string, ReactNode> = {
    link: <><path d="M10 13a5 5 0 0 0 7 .2l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.2l-3 3a5 5 0 0 0 7 7l2-2" /></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /><circle cx="9" cy="7" r="4" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" /></>,
    building: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M10 21v-3h4v3" /></>,
    university: <><path d="m3 9 9-6 9 6H3ZM5 10v9m5-9v9m4-9v9m5-9v9M3 21h18M2 18h20" /></>,
    activity: <><path d="M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M13 3h8v8M21 3l-9 9" /><path d="M7 14v3m4-2v2m4-4v4" /></>,
    shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
    key: <><circle cx="8" cy="9" r="5" /><path d="m12 13 8 8m-2-2 3-3m-6 0 3-3" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    chat: <><path d="M21 11a9 9 0 0 1-9 9 9 9 0 0 1-4-.9L3 21l1.9-5A9 9 0 1 1 21 11Z" /><path d="M8 11h8m-8 3h5" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
    filter: <><path d="M4 7h16M7 12h10M10 17h4" /><circle cx="8" cy="7" r="1" fill="currentColor" /><circle cx="15" cy="12" r="1" fill="currentColor" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    sparkles: <><path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z"/><path d="m20 2 .5 1.5L22 4l-1.5.5L20 6l-.5-1.5L18 4l1.5-.5L20 2Z"/></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    'arrow-right': <path d="M4 12h16m-6-6 6 6-6 6" />,
    'arrow-left': <path d="M20 12H4m6-6-6 6 6 6" />,
    reply: <path d="m9 7-5 5 5 5m-5-5h11a5 5 0 0 1 5 5v1" />,
    pin: <path d="m16 3 5 5-4 1-3 3v4l-2 2-6-6 2-2h4l3-3 1-4ZM9 15l-6 6" />,
    unpin: <path d="m16 3 5 5-4 1-2 2M14 15v1l-2 2-6-6 2-2h2m-1 5-6 6M3 3l18 18" />,
    paperclip: <path d="m9 12 5-5a2 2 0 0 1 3 3l-7 7a4 4 0 0 1-6-6l8-8a6 6 0 0 1 8 8l-8 8" />,
    'chevron-right': <path d="m9 5 7 7-7 7" />,
    'chevron-left': <path d="m15 5-7 7 7 7" />,
    'chevron-down': <path d="m6 9 6 6 6-6" />,
    logout: <><path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M14 8l4 4-4 4M8 12h13" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    'check-circle': <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>,
    alert: <><path d="m10.3 4-8 14a2 2 0 0 0 1.7 3h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    'eye-off': <><path d="m3 3 18 18M10.6 5.1A12 12 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3 3.8M6.4 6.4A18 18 0 0 0 2 12s3.5 7 10 7a11 11 0 0 0 5.6-1.6M10 10a3 3 0 0 0 4 4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18M8 15h2m4 0h2" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 7a7 7 0 0 1 11.6-2L20 8M4 16l2.3 3A7 7 0 0 0 18 17" /></>,
    graduation: <><path d="m2 9 10-6 10 6-10 6L2 9ZM6 12v5c3 3 9 3 12 0v-5M22 9v7" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V4h8v3M3 12a25 25 0 0 0 18 0M10 13h4" /></>,
    layers: <><path d="m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></>,
    trash: <><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" /></>,
    microphone: <><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></>,
    camera: <><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/></>,
    'microphone-off': <><path d="m3 3 18 18M9 9v2a3 3 0 0 0 5 2m1-4V5a3 3 0 0 0-5.6-1.5M5 10v2a7 7 0 0 0 12 5m2-5v-2m-7 9v3m-4 0h8"/></>,
    'camera-off': <><path d="m3 3 18 18M16 10l6-4v12l-3-2M10 5h4a2 2 0 0 1 2 2v5M16 17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7l1-2"/></>,
    maximize: <path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>,
    minimize: <path d="M4 14h16"/>,
    'picture-in-picture': <><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1"/></>,
    'phone-off': <path d="M3 17h3a2 2 0 0 0 2-2v-2a12 12 0 0 1 8 0v2a2 2 0 0 0 2 2h3v-3c0-3-4-5-9-5s-9 2-9 5Z"/>,
    'stop-circle': <><circle cx="12" cy="12" r="9" /><rect x="9" y="9" width="6" height="6" rx="1" /></>,
    screen: <><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M7 21h10M12 13V7m-3 3 3-3 3 3"/></>,
    'screen-stop': <><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M7 21h10"/><rect x="9" y="7" width="6" height="6" rx="1"/></>,
    speaker: <><path d="M3 9v6h4l5 4V5L7 9H3Zm13 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></>,
    download: <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />,
    copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  };
  return <svg className={'icon ' + className} data-icon={name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name] || paths.grid}</svg>;
}

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return <span className={'brand-lockup' + (inverse ? ' inverse' : '')}>
    <svg className="brand-symbol" width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="currentColor" />
      <path d="M11 25V15m18 10V15M11 19c6.2 0 6.2 6 9 6s2.8-6 9-6M11 29h18" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="12" r="2" fill="white" />
    </svg>
    <span className="brand-wordmark"><span className="brand-name">UTBridora</span><span className="brand-caption">KẾT NỐI ĐỂ PHÁT TRIỂN</span></span>
  </span>;
}

export function Notice({ message, tone = 'info' }: { message: string; tone?: 'info' | 'success' | 'error' }) {
  return message ? <div className={'notice notice-' + tone} role="status" aria-live="polite">
    <Icon name={tone === 'error' ? 'alert' : tone === 'success' ? 'check-circle' : 'info'} size={19} /><p>{message}</p>
  </div> : null;
}

export function EyeToggleIcon() {
  return <svg className="u-eye-svg" viewBox="0 0 20 20" aria-hidden="true">
    <g className="u-eye-lid"><path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10z" /><circle cx="10" cy="10" r="2.4" /></g>
    <g className="u-eye-lash"><path d="M3 10.4c2 2.4 4.4 3.4 7 3.4s5-1 7-3.4M6 13l-1 1.6M10 14v1.8M14 13l1 1.6" /></g>
  </svg>;
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label: string; value: string; onChange: (value: string) => void; hint?: string; icon?: string; error?: string;
  passwordVisible?: boolean; onPasswordVisibilityChange?: (visible: boolean) => void;
  toggleTarget?: string;
  floating?: boolean; invalidHighlight?: boolean; shakeNonce?: number; dateRange?: DateInputRangeConfig;
};
export function Field({ label, value, onChange, type = 'text', required = true, hint, icon, error, passwordVisible, onPasswordVisibilityChange, toggleTarget = 'mật khẩu', floating = false, invalidHighlight = false, shakeNonce = 0, dateRange, onFocus, onBlur, ...props }: FieldProps) {
  const id = useId();
  const [localVisible, setLocalVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const controlRef = useRef<HTMLDivElement>(null);
  const visible = passwordVisible ?? localVisible;
  const password = type === 'password';
  const isInvalid = Boolean(error || invalidHighlight);
  const isUp = focused || value.length > 0;
  const describedBy = [hint ? id + '-hint' : '', error ? id + '-error' : ''].filter(Boolean).join(' ') || undefined;

  useEffect(() => {
    if (!shakeNonce || !controlRef.current) return;
    const node = controlRef.current;
    node.classList.remove('is-shake');
    void node.offsetWidth;
    node.classList.add('is-shake');
  }, [shakeNonce]);

  const inputElement = type === 'date' || type === 'datetime-local'
    ? <DateInput id={id} value={value} onChange={event => onChange(event.target.value)}
        onFocus={event => { setFocused(true); onFocus?.(event); }}
        onBlur={event => { setFocused(false); onBlur?.(event); }}
        dateRange={dateRange}
        pickerLabel={label}
        type={type === 'datetime-local' ? 'datetime-local' : 'date'} required={required}
        aria-invalid={isInvalid ? true : undefined}
        aria-describedby={describedBy} {...props} />
    : <input id={id} value={value} onChange={event => onChange(event.target.value)}
        onFocus={event => { setFocused(true); onFocus?.(event); }}
        onBlur={event => { setFocused(false); onBlur?.(event); }}
        type={password && visible ? 'text' : type} required={required}
        aria-invalid={isInvalid ? true : undefined}
        aria-describedby={describedBy} {...props} />;

  const controlClass = [
    'input-control',
    icon ? 'with-icon' : '',
    password ? 'with-toggle' : '',
    floating ? 'is-float' : '',
    floating && focused ? 'is-f' : '',
    floating && isUp ? 'is-up' : '',
    isInvalid && shakeNonce ? 'is-shake' : '',
    floating && isInvalid ? 'is-err' : '',
  ].filter(Boolean).join(' ');

  return <div className={'field' + (floating ? ' field-float' : '')}>
    {!floating && <label htmlFor={id}>{label}</label>}
    <div ref={controlRef} className={controlClass}>
      {inputElement}
      {floating && <label htmlFor={id}>{label}</label>}
      {icon && <Icon name={icon} size={18} className="input-leading-icon" />}
      {password && <button className="password-toggle" type="button" disabled={props.disabled} aria-label={visible ? `Ẩn ${toggleTarget}` : `Hiện ${toggleTarget}`} aria-pressed={visible}
        onClick={() => { setLocalVisible(!visible); onPasswordVisibilityChange?.(!visible); }}><EyeToggleIcon /></button>}
    </div>
    {hint && <p className="field-hint" id={id + '-hint'}>{hint}</p>}
    {error && <p className="field-error" id={id + '-error'}>{error}</p>}
  </div>;
}

export function useAction() {
  const [busy, setBusy] = useState(false), [message, setMessageState] = useState(''), [error, setError] = useState(false);
  const mounted = useRef(true), pending = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const setMessage = useCallback((value: string) => { if (mounted.current) { setError(false); setMessageState(value); } }, []);
  const run = useCallback(async (work: () => Promise<void>) => {
    pending.current += 1;
    if (mounted.current) { setBusy(true); setMessageState(''); setError(false); }
    try { await work(); }
    catch (failure) {
      if (mounted.current) { setMessageState(failure instanceof Error ? failure.message : 'Thao tác thất bại. Vui lòng thử lại.'); setError(true); }
    } finally {
      pending.current -= 1;
      if (mounted.current) setBusy(pending.current > 0);
    }
  }, []);
  return { busy, message, error, setMessage, run };
}

export function EmptyState({ icon = 'search', title, description, children }: {
  icon?: string; title: string; description?: string; children?: ReactNode;
}) {
  return <div className="empty-state"><span className="empty-state-icon"><Icon name={icon} size={26} /></span>
    <h3>{title}</h3>{description && <p>{description}</p>}{children && <div className="empty-state-actions">{children}</div>}</div>;
}
export function LoadingState({ label = 'Đang tải dữ liệu…' }: { label?: string }) {
  return <div className="loading-state" role="status" aria-busy="true">
    <div className="u-sk-card">
      <div className="u-sk-hero" aria-hidden="true" />
      <div className="u-sk-body" aria-hidden="true">
        <i className="u-sk-bar is-tag" />
        <i className="u-sk-bar is-title" style={{ ['--d' as string]: '0.12s' }} />
        <i className="u-sk-bar is-sub" style={{ ['--d' as string]: '0.18s' }} />
      </div>
      <div className="u-sk-foot">
        <span className="spinner" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  </div>;
}
export function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = { ...statusNames, SUCCESS: 'Thành công', FAILURE: 'Thất bại', DENIED: 'Bị từ chối' };
  return <span className={'status-badge badge ' + status.toLowerCase().replace(/[^a-z0-9_-]/g, '')}><span className="status-dot" />{labels[status] || status}</span>;
}
export function Pagination({ page, change, busy }: { page: Page<unknown> | null; change: (page: number) => void; busy: boolean }) {
  if (!page) return null;
  return <PagerNav page={page.number} totalPages={page.totalPages} totalElements={page.totalElements} busy={busy} onChange={change} />;
}
export const roleNames: Record<string, string> = { STUDENT: 'Sinh viên', ENTERPRISE: 'Đại diện doanh nghiệp', SCHOOL_STAFF: 'Cán bộ trường', ADMIN: 'Quản trị viên' };
export const statusNames: Record<string, string> = { ACTIVE: 'Đang hoạt động', SUSPENDED: 'Tạm khóa', DEACTIVATED: 'Đã vô hiệu hóa', PENDING_ACTIVATION: 'Chờ kích hoạt', PENDING: 'Chờ xác thực', VERIFIED: 'Đã xác thực' };
export const permissionNames: Record<string, string> = {
  'schoolRosterImport:manage':'Nhập danh sách sinh viên',
  'organization:admin:review':'Xét duyệt hồ sơ tổ chức',
  'organization:members:manage':'Quản lý thành viên tổ chức',
  'school:term:manage':'Quản lý kỳ thực tập',
  'school:catalog:manage':'Quản lý danh mục học vụ',
  'school:delegation:root_issue':'Cấp phân công từ mandate',
  'school:delegation:manage': 'Quản lý phân công quyền cán bộ',
  'enterprise_verification:school:review': 'Xét duyệt xác minh doanh nghiệp',
  'matching:run:execute': 'Chạy đối chiếu hồ sơ và nhu cầu',
  'matching:school:detail_read': 'Xem kết quả đối chiếu chi tiết',
  'matching:school:nominate': 'Đề cử sinh viên từ kết quả đối chiếu',
  't5:proposal:manage': 'Quản lý đề cử sinh viên',
  'opportunity:school:publish': 'Công bố cơ hội thực tập',
  'student:preference:school:review': 'Rà soát nguyện vọng sinh viên',
  'student:eligibility:school:approve': 'Duyệt điều kiện thực tập sinh viên',
  'student_profile:share:school:manage': 'Quản lý chia sẻ hồ sơ sinh viên',
  't3:workspace:read': 'Xem không gian thực tập được phân công',
  't3:coordinator:confirm': 'Xác nhận điều phối thực tập',

  't3:cases:close': 'Kết thúc hồ sơ thực tập',
  't3:coordination:manage': 'Quản lý yêu cầu phối hợp',
  't3:enterprise_quality:school:write': 'Đánh giá chất lượng doanh nghiệp',
  't3:grades:publish': 'Công bố điểm thực tập',
  't3:result_policy:manage': 'Quản lý quyền xem kết quả thực tập',
  'account:self:read': 'Xem tài khoản của tôi', 'account:self:password_change': 'Đổi mật khẩu của tôi',
  'account:admin:status': 'Quản lý trạng thái tài khoản', 'account:admin:revoke': 'Thu hồi phiên đăng nhập',
  'membership:admin:write': 'Quản lý vai trò theo tổ chức', 'organization:admin:create': 'Tạo tổ chức',
  'audit:global:read': 'Tra cứu nhật ký hệ thống', 'student_profile:self:read': 'Xem hồ sơ của tôi',
  'student_profile:self:write': 'Cập nhật hồ sơ của tôi', 'student_profile:shared:read': 'Xem hồ sơ đã được chia sẻ hợp lệ',
  'student_profile:school:read': 'Xem hồ sơ trong phạm vi trường được giao', 'cooperation:enterprise:create': 'Tạo nhu cầu hợp tác tại doanh nghiệp',
  'cooperation:school:review': 'Xét duyệt hợp tác được phân công', 'placement:school:write': 'Quản lý tiếp nhận theo thẩm quyền',
  'internship:enterprise:task_write': 'Giao nhiệm vụ cho kỳ thực tập được giao', 'internship:student:submission_write': 'Nộp sản phẩm thực tập của tôi',
  'internship:enterprise:evaluate': 'Đánh giá kỳ thực tập được phân công', 'matching:enterprise:aggregate_read': 'Xem thống kê tổng hợp được phép'
};
