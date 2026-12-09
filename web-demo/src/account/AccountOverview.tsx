import { useEffect, useId, useRef, useState } from 'react';
import { send, type Grant, type Me } from '../api';
import { EmptyState, Field, Icon, Notice, StatusBadge, permissionNames, roleNames, useAction } from '../components';
import { useOrganizationNames } from '../modules/useOrganizationNames';

function accountInitials(name: string) {
  const words = name.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));
  return (words.length > 1 ? words[0].charAt(0) + words[words.length - 1].charAt(0) : words[0]?.slice(0, 2) || 'UB').toUpperCase();
}

const DEFAULT_VISIBLE_PERMISSIONS = 9;

export function PasswordForm({
  signedOut,
  onCancel,
  variant = 'dialog',
}: {
  signedOut: () => void;
  onCancel?: () => void;
  variant?: 'card' | 'dialog';
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const submitting = useRef(false);
  const action = useAction();

  useEffect(() => () => {
    setCurrent('');
    setNext('');
    setConfirm('');
  }, []);

  const isDialog = variant === 'dialog';

  return (
    <form
      className={'password-form' + (isDialog ? ' is-dialog' : '')}
      aria-busy={action.busy}
      onSubmit={event => {
        event.preventDefault();
        if (submitting.current) return;
        submitting.current = true;
        void action.run(async () => {
          try {
            if (next !== confirm) throw new Error('Mật khẩu xác nhận chưa khớp.');
            if ([...next].length < 12 || new TextEncoder().encode(next).length > 72) {
              throw new Error('Mật khẩu cần ít nhất 12 ký tự, tối đa 72 byte UTF-8.');
            }
            await send('/auth/password/change', 'POST', { currentPassword: current, newPassword: next });
            setCurrent('');
            setNext('');
            setConfirm('');
            signedOut();
          } finally {
            submitting.current = false;
          }
        });
      }}
    >
      <Field
        label="Mật khẩu hiện tại"
        type="password"
        value={current}
        onChange={setCurrent}
        toggleTarget="mật khẩu hiện tại"
        autoComplete="current-password"
        placeholder="Nhập mật khẩu hiện tại"
        disabled={action.busy}
      />
      <Field
        label="Mật khẩu mới"
        type="password"
        value={next}
        onChange={setNext}
        toggleTarget="mật khẩu mới"
        autoComplete="new-password"
        placeholder="Tạo mật khẩu mới"
        hint="Ít nhất 12 ký tự, tối đa 72 byte UTF-8."
        disabled={action.busy}
      />
      <Field
        label="Xác nhận mật khẩu"
        type="password"
        value={confirm}
        onChange={setConfirm}
        toggleTarget="mật khẩu xác nhận"
        autoComplete="new-password"
        placeholder="Nhập lại mật khẩu mới"
        disabled={action.busy}
      />

      <Notice message={action.message} tone={action.error ? 'error' : 'success'} />

      {isDialog ? (
        <div className="account-dialog-actions">
          {onCancel && (
            <button type="button" className="secondary" disabled={action.busy} onClick={onCancel}>
              Đóng
            </button>
          )}
          <button type="submit" disabled={action.busy}>
            {action.busy ? <span className="spinner spinner-light" /> : <Icon name="key" size={17} />}
            Cập nhật mật khẩu
          </button>
        </div>
      ) : (
        <button type="submit" className="full" disabled={action.busy}>
          {action.busy ? <span className="spinner spinner-light" /> : <Icon name="key" size={17} />}
          Cập nhật mật khẩu
        </button>
      )}
    </form>
  );
}

export function PasswordChangeDialog({
  user,
  onClose,
  signedOut,
}: {
  user: Me;
  onClose: () => void;
  signedOut: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="account-password-dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="account-dialog-header">
        <span className="account-dialog-icon" aria-hidden="true">
          <Icon name="lock" size={20} />
        </span>
        <div className="account-dialog-heading">
          <p className="account-dialog-kicker">BẢO MẬT TÀI KHOẢN</p>
          <h2 id={titleId}>Đổi mật khẩu</h2>
          <small title={user.email}>{user.displayName} · {user.email}</small>
        </div>
        <button
          type="button"
          className="btn-icon account-dialog-close"
          aria-label="Đóng hộp thoại đổi mật khẩu"
          onClick={onClose}
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="account-dialog-body">
        <p id={descId} className="account-dialog-subtitle">
          Nhập mật khẩu hiện tại và mật khẩu mới. Sau khi cập nhật, bạn sẽ cần đăng nhập lại.
        </p>
        <PasswordForm
          variant="dialog"
          onCancel={onClose}
          signedOut={() => {
            onClose();
            signedOut();
          }}
        />
      </div>
    </dialog>
  );
}

export function AccountOverview({
  me,
  grants,
  context,
  setContext,
  onChangePassword,
  portalLabel = 'Tài khoản UTBridora',
  portalIcon = 'user',
}: {
  me: Me;
  grants: Grant[];
  context: string;
  setContext: (value: string) => void;
  onChangePassword?: () => void;
  portalLabel?: string;
  portalIcon?: string;
}) {
  const organizationNames = useOrganizationNames(me.memberships.some(item => Boolean(item.organizationId)));
  const organizationCount = new Set(me.memberships.map(member => member.organizationId).filter(Boolean)).size;
  const permissionCount = new Set(grants.flatMap(grant => grant.permissions)).size;
  const member = me.memberships[Number(context)];
  const selectedPermissions = [
    ...new Set(
      grants
        .filter(grant => grant.role === member?.role && grant.organizationId === member?.organizationId)
        .flatMap(grant => grant.permissions),
    ),
  ];

  const namedPermissions = [...new Set(selectedPermissions.filter(p => Boolean(permissionNames[p])).map(p => permissionNames[p]))];
  const extraPermissionCount = selectedPermissions.filter(p => !permissionNames[p]).length;
  const permissionItems: { key: string; label: string; muted?: boolean }[] = [
    ...namedPermissions.map(label => ({ key: label, label })),
    ...(extraPermissionCount > 0
      ? [{ key: '__extra__', label: `+${extraPermissionCount} quyền vận hành mở rộng`, muted: true }]
      : []),
  ];

  const [showAllPermissions, setShowAllPermissions] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    setShowAllPermissions(false);
  }, [context, me.userId]);

  useEffect(() => () => {
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
  }, []);

  const copyUserId = async () => {
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(me.userId);
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API can be unavailable outside secure contexts.
    }
  };

  const visiblePermissions = showAllPermissions
    ? permissionItems
    : permissionItems.slice(0, DEFAULT_VISIBLE_PERMISSIONS);
  const hiddenPermissionCount = Math.max(0, permissionItems.length - DEFAULT_VISIBLE_PERMISSIONS);

  return (
    <div className="account-overview">
      <section className="account-hero">
        <div className="account-hero-content">
          <div className="account-hero-badges">
            <span className="hero-eyebrow"><span className="live-dot" />PHIÊN ĐĂNG NHẬP ĐANG HOẠT ĐỘNG</span>
            <span className="account-portal-pill">
              <Icon name={portalIcon} size={14} />
              <span>{portalLabel}</span>
            </span>
          </div>
          <h2>Xin chào, {me.displayName}<span className="hero-heading-dot">.</span></h2>
          <p className="account-hero-subtitle">
            Quản lý định danh, vai trò truy cập và bảo mật tài khoản tại một nơi.
          </p>
          <div className="account-hero-chips">
            <span className="account-hero-chip" title={me.email}>
              <Icon name="mail" size={14} />
              <span>{me.email}</span>
            </span>
            <span className="account-hero-chip is-status">
              <span className="account-chip-dot" aria-hidden="true" />
              <span>Đang hoạt động</span>
            </span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <span className="hero-art-center"><Icon name="shield" size={30} /></span>
          <span className="hero-art-node hero-node-one"><Icon name="graduation" size={19} /></span>
          <span className="hero-art-node hero-node-two"><Icon name="building" size={18} /></span>
          <span className="hero-art-node hero-node-three"><Icon name="user" size={18} /></span>
        </div>
      </section>

      <div className="account-stats">
        {[
          { value: me.memberships.length, title: 'Vai trò được cấp', detail: 'Theo từng phạm vi tham gia', icon: 'users' },
          {
            value: organizationCount,
            title: 'Tổ chức tham gia',
            detail: me.memberships.some(item => item.role === 'ADMIN' && !item.organizationId)
              ? 'Có quyền quản trị toàn hệ thống'
              : 'Các tổ chức đã cấp vai trò',
            icon: 'building',
          },
          { value: permissionCount, title: 'Danh mục quyền theo vai trò', detail: 'Phạm vi thực hiện phụ thuộc phân công', icon: 'shield' },
        ].map(stat => (
          <section className="stat-card" key={stat.title}>
            <span className="stat-icon"><Icon name={stat.icon} size={20} /></span>
            <div>
              <p>{stat.title}</p>
              <strong>{stat.value.toLocaleString('vi-VN')}</strong>
              <small>{stat.detail}</small>
            </div>
          </section>
        ))}
      </div>

      <div className="account-main-grid">
        <section className="panel identity-panel">
          <div className="section-heading">
            <div>
              <p className="section-kicker">HỒ SƠ CỦA BẠN</p>
              <h2>Thông tin tài khoản</h2>
            </div>
            <div className="identity-heading-meta">
              <StatusBadge status="ACTIVE" />
              <span className="profile-avatar" aria-hidden="true">{accountInitials(me.displayName)}</span>
            </div>
          </div>
          <div className="identity-grid">
            <div className="identity-item">
              <span className="identity-label"><Icon name="user" size={15} />Họ và tên</span>
              <strong>{me.displayName}</strong>
            </div>
            <div className="identity-item">
              <span className="identity-label"><Icon name="mail" size={15} />Email</span>
              <strong>{me.email}</strong>
            </div>
            <div className="identity-item identity-id">
              <div className="identity-id-head">
                <span className="identity-label"><Icon name="key" size={15} />Mã tài khoản</span>
                <button
                  type="button"
                  className="secondary account-copy-btn"
                  onClick={() => void copyUserId()}
                  aria-label="Sao chép mã tài khoản"
                >
                  <Icon name={copied ? 'check' : 'copy'} size={14} />
                  <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
              <code>{me.userId}</code>
            </div>
          </div>
        </section>

        <section className="panel roles-panel">
          <div className="section-heading">
            <div>
              <p className="section-kicker">PHẠM VI TRUY CẬP</p>
              <h2>Vai trò và tổ chức</h2>
            </div>
            <span className="section-icon" aria-hidden="true"><Icon name="layers" size={20} /></span>
          </div>

          {me.memberships.length === 0 ? (
            <EmptyState icon="users" title="Chưa có vai trò" description="Liên hệ người quản trị để được cấp quyền phù hợp." />
          ) : (
            <div className="account-memberships">
              {me.memberships.map((item, index) => (
                <div className="account-membership" key={item.role + ':' + item.organizationId + ':' + index}>
                  <span className="membership-symbol" aria-hidden="true">
                    <Icon name={item.role === 'ADMIN' ? 'shield' : item.role === 'ENTERPRISE' ? 'briefcase' : 'graduation'} size={19} />
                  </span>
                  <div>
                    <b>{roleNames[item.role] || item.role}</b>
                    <small>
                      {item.organizationId
                        ? organizationNames[item.organizationId] || (item.role === 'ENTERPRISE' ? 'Phạm vi doanh nghiệp' : 'Phạm vi nhà trường')
                        : 'Toàn hệ thống'}
                    </small>
                  </div>
                  <span className="membership-status-pill">
                    <Icon name="check-circle" size={15} className="membership-check" />
                    <span>Hiệu lực</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="security-note">
            <Icon name="shield" size={20} />
            <div className="security-note-body">
              <b>Bảo mật tài khoản</b>
              <p>Sử dụng mật khẩu riêng, tối thiểu 12 ký tự và đăng xuất khi dùng thiết bị chung.</p>
            </div>
            {onChangePassword && (
              <button type="button" className="secondary account-security-btn" onClick={onChangePassword}>
                <Icon name="lock" size={15} />
                <span>Đổi mật khẩu</span>
              </button>
            )}
          </div>
        </section>
      </div>

      <section className="panel access-panel">
        <div className="permissions-bar">
          <div className="permissions-bar-head">
            <span className="section-icon" aria-hidden="true"><Icon name="shield" size={19} /></span>
            <div>
              <p className="section-kicker">DANH MỤC QUYỀN THEO VAI TRÒ</p>
              <div className="permissions-title-row">
                <h2>Danh mục quyền của vai trò đang xem</h2>
                <span className="permissions-count">{selectedPermissions.length} quyền</span>
              </div>
            </div>
          </div>

          {me.memberships.length > 1 && (
            <label className="context-label">
              Vai trò đang xem
              <select aria-label="Vai trò đang xem" value={context} onChange={event => setContext(event.target.value)}>
                {me.memberships.map((item, index) => (
                  <option key={index} value={index}>
                    {roleNames[item.role]} · {item.organizationId ? (organizationNames[item.organizationId] || `Tổ chức ${index + 1}`) : 'Toàn hệ thống'}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {visiblePermissions.length ? (
          <>
            <ul className="permissions">
              {visiblePermissions.map(item => (
                <li key={item.key} className={item.muted ? 'is-muted' : undefined}>
                  <Icon name={item.muted ? 'layers' : 'check'} size={15} />
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
            {hiddenPermissionCount > 0 && (
              <div className="permissions-toggle-row">
                <button
                  type="button"
                  className="secondary permissions-toggle-btn"
                  aria-expanded={showAllPermissions}
                  onClick={() => setShowAllPermissions(prev => !prev)}
                >
                  <Icon name="chevron-down" size={15} className={showAllPermissions ? 'is-rotated' : ''} />
                  <span>{showAllPermissions ? 'Thu gọn danh sách quyền' : `Xem thêm ${hiddenPermissionCount} mục quyền`}</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <p className="permissions-empty">Chưa có danh mục quyền trong phạm vi này.</p>
        )}

        <p className="access-note">
          <Icon name="info" size={15} />
          <span>Một số chức năng còn phụ thuộc vào trạng thái tổ chức và quyền chia sẻ được cấp.</span>
        </p>
      </section>
    </div>
  );
}
