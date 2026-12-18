import type { PortalSide } from './navigation';

/** Page context without duplicating the workspace title. */
export function PortalPageHeader({ side, title }: {
  side: PortalSide; title: string; breadcrumb: string; kicker: string; description: string; icon: string;
}) {
  const enterprise = side === 'enterprise';
  return <div className={'portal-page-intro' + (enterprise ? ' enterprise-page-intro' : '')}>
    <h2 className="portal-page-title">{title}</h2>
  </div>;
}
