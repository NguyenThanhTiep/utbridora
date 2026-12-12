import { useState } from 'react';
import type { Grant } from '../../api';
import { canLeaveDemand } from './navigation';
import { PortalWorkspace } from './portal/PortalWorkspace';
import type { PortalPage } from './portal/navigation';
import './styles.css';

import {canAuthorDemands} from './access';
export {canAuthorDemands} from './access';

export function DemandWorkspace({ grants, page, onNavigate, viewerId = 'session', user, scopeBar }: {
  grants: Grant[]; page?: PortalPage; onNavigate?: (page: PortalPage) => void; viewerId?: string;
  user?: { displayName: string; email?: string };
  scopeBar?: { id: string; collapsed: boolean };
}) {
  const [localPage, setLocalPage] = useState<PortalPage>('demands');
  const organizations = [...new Set(grants.filter(canAuthorDemands).map(grant => grant.organizationId!))];
  const navigate = (next: PortalPage) => { if (onNavigate) onNavigate(next); else if (canLeaveDemand()) setLocalPage(next); };
  return <PortalWorkspace organizations={organizations} side="enterprise" page={page || localPage} navigate={navigate} viewerId={viewerId} grants={grants} user={user} scopeBar={scopeBar} />;
}
