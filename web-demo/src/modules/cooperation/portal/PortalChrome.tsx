import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api, apiBlob } from '../../../api';
import { workspaceHeaders, type Profile } from '../../partners/api';
import type { PortalSide } from './navigation';
import { loadWorkspaceLogo } from './workspaceLogo';
import './context-bar.css';
import './portal-chrome.css';

/** Optional authorized artwork; failure must never block the working portal. */
export function PortalChrome({
  org,
  side,
  fullDirectory,
  logoOnly = false,
  deferProfile = false,
  revision,
  notifications,
  scopeToggle,
  onLogoChange,
}: {
  org: string;
  side: PortalSide;
  fullDirectory: boolean;
  logoOnly?: boolean;
  deferProfile?: boolean;
  revision: number;
  notifications?: ReactNode;
  scopeToggle?: ReactNode;
  onLogoChange?: (logo: { org: string; name: string; url: string } | null) => void;
}) {
  const [header, setHeader] = useState<HTMLElement | null>(null);
  const [cover, setCover] = useState<{ org: string; url: string } | null>(null);
  useLayoutEffect(() => {
    const target = document.querySelector<HTMLElement>(':is(.workspace-t5-portal, .workspace-t5-chrome) > .workspace-main > .workspace-topbar');
    const main = target?.parentElement;
    if (!target || !main) return;
    setHeader(target);
    const measure = () => {
      const top = Number.parseFloat(getComputedStyle(target).top) || 0;
      main.style.setProperty('--portal-header-bottom', `${top + target.getBoundingClientRect().height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      main.style.removeProperty('--portal-header-bottom');
    };
  }, []);

  useEffect(() => {
    if (deferProfile) return;
    const controller = new AbortController();
    let coverObjectUrl = '';
    let logoObjectUrl = '';
    setCover(null);
    onLogoChange?.(null);
    const headers = workspaceHeaders(fullDirectory ? org : undefined);
    const mode = fullDirectory ? 'verified' : 'discovery';
    const prefix = `/api/v1/partner-media/${mode}/${encodeURIComponent(org)}/`;
    const fetchSlot = async (media: Profile['media'] | undefined, slot: 'COVER' | 'LOGO') => {
      const item = media?.find(entry => entry.slot === slot);
      const pattern = slot === 'COVER' ? /^[1-9][0-9]*\/COVER$/ : /^[1-9][0-9]*\/LOGO$/;
      if (!item || !item.url.startsWith(prefix) || !pattern.test(item.url.slice(prefix.length))) return '';
      const blob = await apiBlob(item.url.slice('/api/v1'.length), { signal: controller.signal, headers });
      if (controller.signal.aborted || !['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) return '';
      return URL.createObjectURL(blob);
    };
    void (async () => {
      let orgName = '';
      if (!logoOnly) {
        try {
          const profile = await api<Profile>(`${fullDirectory ? '/partner-directory' : '/partner-discovery'}/${encodeURIComponent(org)}`, { signal: controller.signal, headers });
          if (controller.signal.aborted || profile.organizationId !== org) return;
          orgName = (profile.legalName || '').trim();
          const [nextCover, nextLogo] = await Promise.all([
            side === 'enterprise' ? fetchSlot(profile.media, 'COVER').catch(() => '') : '',
            fetchSlot(profile.media, 'LOGO').catch(() => ''),
          ]);
          if (controller.signal.aborted) {
            if (nextCover) URL.revokeObjectURL(nextCover);
            if (nextLogo) URL.revokeObjectURL(nextLogo);
            return;
          }
          coverObjectUrl = nextCover;
          logoObjectUrl = nextLogo;
          if (nextCover) setCover({ org, url: nextCover });
        } catch { /* The directory may be unavailable to organization members. */ }
      }
      if (!logoObjectUrl && !controller.signal.aborted && onLogoChange) {
        const workspaceLogo = await loadWorkspaceLogo(org, controller.signal).catch(() => '');
        if (controller.signal.aborted) {
          if (workspaceLogo) URL.revokeObjectURL(workspaceLogo);
          return;
        }
        logoObjectUrl = workspaceLogo;
      }
      if (logoObjectUrl && !controller.signal.aborted) onLogoChange?.({ org, name: orgName, url: logoObjectUrl });
    })();
    return () => {
      controller.abort();
      if (coverObjectUrl) URL.revokeObjectURL(coverObjectUrl);
      if (logoObjectUrl) URL.revokeObjectURL(logoObjectUrl);
    };
  }, [org, side, fullDirectory, logoOnly, deferProfile, revision, onLogoChange]);

  if (!header) return null;
  const notificationTarget = header.querySelector('.nav-workflow-notifications');
  return <>
    {notificationTarget && notifications && createPortal(notifications, notificationTarget)}
    {side === 'enterprise' && cover?.org === org && createPortal(<span className="portal-header-artwork" aria-hidden="true">
      <img src={cover.url} alt="" onError={() => setCover(null)} />
    </span>, header)}
    {scopeToggle && createPortal(scopeToggle, header)}
  </>;
}
