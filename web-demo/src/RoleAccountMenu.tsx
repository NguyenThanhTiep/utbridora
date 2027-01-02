import { useEffect, useRef, useState } from 'react';
import { Icon } from './components';
import './RoleAccountMenu.css';

export function RoleAccountMenu({
  badge,
  label,
  triggerLabel,
  kicker,
  title,
  subtitle,
  email,
  variant = 'portal',
  overviewLabel = 'Tổng quan',
  onOverview,
  onAccount,
  onChangePassword,
  onLogout,
  logoutDisabled = false,
  items = [],
  sections = [],
  workspaces = [],
}: {
  badge: string;
  label: string;
  triggerLabel?: string;
  kicker?: string;
  title?: string;
  subtitle?: string;
  email?: string;
  variant?: 'portal' | 'topbar';
  overviewLabel?: string;
  onOverview?: () => void;
  onAccount?: () => void;
  onChangePassword?: () => void;
  onLogout: () => void;
  logoutDisabled?: boolean;
  items?: {id:string;label:string;disabled?:boolean;onClick:()=>void}[];
  sections?: {id:string;label:string;items:{id:string;label:string;hint?:string;disabled?:boolean;current?:boolean;onClick:()=>void}[]}[];
  workspaces?: {id:string;label:string;current:boolean;onClick:()=>void}[];
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="role-menu-wrapper" ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className={'portal-role role-menu-trigger' + (variant === 'topbar' ? ' is-topbar workspace-account-trigger' : '') + (open ? ' is-open' : '')}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${label} — Mở menu tài khoản`}
        onClick={() => setOpen(prev => !prev)}
      >
        <span>{badge}</span>
        <b className="role-menu-label workspace-account-label" title={title || triggerLabel || label}>{triggerLabel || label}</b>
        <Icon name="chevron-down" size={14} className="role-menu-caret workspace-account-caret" />
      </button>

      {open && (
        <div className={'role-menu-popover'+(sections.length?' has-sections':'')} role="region" aria-label={`Menu ${label}`}>
          <div className="role-menu-header">
            <span className="role-menu-header-avatar">{badge}</span>
            <div className="role-menu-header-meta">
              {kicker && <span className="role-menu-header-kicker">{kicker}</span>}
              <strong>{title || label}</strong>
              {subtitle && <small>{subtitle}</small>}
              {email && <small title={email}>{email}</small>}
            </div>
          </div>

          <div className="role-menu-list">
            {onOverview && (
              <button
                type="button"
                className="role-menu-item"
                onClick={() => {
                  setOpen(false);
                  onOverview();
                }}
              >
                <Icon name="grid" size={16} />
                <span>{overviewLabel}</span>
              </button>
            )}
            {onAccount && (
              <button
                type="button"
                className="role-menu-item"
                onClick={() => {
                  setOpen(false);
                  onAccount();
                }}
              >
                <Icon name="user" size={16} />
                <span>Tài khoản của tôi</span>
              </button>
            )}
            {onChangePassword && (
              <button
                type="button"
                className="role-menu-item"
                onClick={() => {
                  setOpen(false);
                  onChangePassword();
                }}
              >
                <Icon name="lock" size={16} />
                <span>Đổi mật khẩu</span>
              </button>
            )}
            {items.map(item=><button type="button" key={item.id} className="role-menu-item" disabled={item.disabled} onClick={()=>{setOpen(false);item.onClick();}}><Icon name="layers" size={16}/><span>{item.label}</span></button>)}
            {sections.map(section=><details key={section.id} className="role-menu-extra-section">
              <summary><Icon name="layers" size={16}/><span>{section.label}</span><Icon name="chevron-down" size={14}/></summary>
              <div role="group" aria-label={section.label}>{section.items.map(item=><button type="button" key={item.id} className="role-menu-item" disabled={item.disabled} aria-current={item.current?'page':undefined} onClick={()=>{setOpen(false);item.onClick();}}><Icon name="layers" size={16}/><span>{item.label}{item.hint&&<small>{item.hint}</small>}</span></button>)}</div>
            </details>)}
            {workspaces.length>1&&<section className="role-menu-workspaces" aria-label="Chuyển vai trò làm việc">
              <div className="role-menu-divider" aria-hidden="true" />
              <p className="role-menu-section-title">Vai trò làm việc</p>
              {workspaces.map(item=><button type="button" key={item.id} className="role-menu-item" aria-current={item.current?'true':undefined} onClick={()=>{setOpen(false);item.onClick();}}><Icon name="building" size={16}/><span>{item.label}</span>{item.current&&<Icon name="check" size={16}/>}</button>)}
            </section>}
            {(onOverview || onAccount || onChangePassword || items.length>0) && <div className="role-menu-divider" aria-hidden="true" />}
            <button
              type="button"
              className="role-menu-item is-danger"
              disabled={logoutDisabled}
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
            >
              <Icon name="logout" size={16} />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
