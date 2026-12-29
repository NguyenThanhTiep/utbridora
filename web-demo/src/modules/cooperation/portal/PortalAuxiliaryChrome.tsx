import { useState } from 'react';
import { Icon } from '../../../components';
import { useSchoolTermNames } from '../workflow/useSchoolTermNames';
import { PortalChrome } from './PortalChrome';
import type { PortalSide } from './navigation';
import { useContextBarCollapsed } from './useContextBarCollapsed';
import { usePortalOrganizations } from './usePortalOrganizations';

export function PortalAuxiliaryChrome({ org, side, viewerId, termId, fullDirectory, logoOnly, deferProfile, organizationOptions, onOrganizationChange }: {
  org: string; side: PortalSide; viewerId: string; termId?: string;
  organizationOptions?: string[]; onOrganizationChange?: (org: string) => void;
  fullDirectory: boolean; logoOnly?: boolean; deferProfile?: boolean;
}) {
  const school = side === 'school';
  const scopedTerm = school ? termId : undefined;
  const { names, loading } = usePortalOrganizations(viewerId, side, organizationOptions ?? [org]);
  const termNames = useSchoolTermNames(org, !!scopedTerm);
  const { collapsed, scopeRef } = useContextBarCollapsed();
  const [logo, setLogo] = useState<{ org: string; name: string; url: string } | null>(null);
  const name = names[org] || logo?.name || (loading ? 'Đang tải tên tổ chức…' : school ? 'Nhà trường hiện tại' : 'Doanh nghiệp hiện tại');

  return <>
    <PortalChrome org={org} side={side} revision={0} fullDirectory={fullDirectory} logoOnly={logoOnly} deferProfile={deferProfile} onLogoChange={setLogo} />
    <div ref={scopeRef} className={'portal-context-bar portal-aux-context is-' + side + (collapsed ? ' is-collapsed' : '')} aria-hidden={collapsed}>
      <section className="portal-context-fields" aria-label="Phạm vi tổ chức" inert={collapsed}>
        <div className="portal-organization-field">
          <span className={'portal-organization-icon' + (logo ? ' has-logo' : '')}>
            {logo ? <img className="portal-organization-logo" src={logo.url} alt="" onError={() => setLogo(null)} />
              : <Icon name={school ? 'graduation' : 'building'} size={22} />}
          </span>
          {organizationOptions && organizationOptions.length > 1 && onOrganizationChange
            ? <div className="portal-context-select">
              <select aria-label={school ? 'Nhà trường đang làm việc' : 'Doanh nghiệp đang làm việc'}
                value={org} aria-busy={loading} onChange={event => onOrganizationChange(event.target.value)}>
                {organizationOptions.map((option, index) => <option key={option} value={option}>
                  {names[option] || (loading ? 'Đang tải tên tổ chức…' : `${school ? 'Nhà trường' : 'Doanh nghiệp'} ${index + 1}`)}
                </option>)}
              </select>
            </div>
            : <span className="portal-organization-name" title={name}>{name}</span>}
        </div>
        {scopedTerm && termNames[scopedTerm] && <span className="portal-aux-term">
          <span className="portal-term-icon"><Icon name="calendar" size={19} /></span>
          <span className="portal-organization-name">{termNames[scopedTerm]}</span>
        </span>}
      </section>
    </div>
  </>;
}
