import { useEffect, useState } from 'react';
import { Icon } from '../../../components';
import { NotificationBell } from '../notifications/NotificationBell';
import { useNotifications } from '../notifications/useNotifications';
import { useSchoolTermNames } from '../workflow/useSchoolTermNames';
import { PortalChrome } from './PortalChrome';
import { usePortalData } from './data';
import type { PortalSide } from './navigation';
import { usePortalOrganizations } from './usePortalOrganizations';

export function PortalAuxiliaryChrome({ org, side, viewerId, termId, fullDirectory, organizationOptions, onOrganizationChange, openNotifications }: {
  org: string; side: PortalSide; viewerId: string; termId?: string;
  organizationOptions?: string[]; onOrganizationChange?: (org: string) => void;
  fullDirectory: boolean; openNotifications: () => void;
}) {
  const school = side === 'school';
  const scopedTerm = school ? termId : undefined;
  const data = usePortalData(org, side, scopedTerm, school ? org : '');
  const notifications = useNotifications({ org, side, viewerId, schoolOrgId: school ? org : '', termId: scopedTerm || '' }, data);
  const { names, loading } = usePortalOrganizations(viewerId, side, organizationOptions ?? [org]);
  const termNames = useSchoolTermNames(org, !!scopedTerm);
  const [logo, setLogo] = useState<{ org: string; name: string; url: string } | null>(null);
  const name = names[org] || (loading ? 'Đang tải tên tổ chức…' : school ? 'Nhà trường hiện tại' : 'Doanh nghiệp hiện tại');

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('bridora:portal-unread', { detail: notifications.unread }));
    return () => { window.dispatchEvent(new CustomEvent('bridora:portal-unread', { detail: 0 })); };
  }, [notifications.unread]);

  return <>
    <PortalChrome org={org} revision={0} fullDirectory={fullDirectory} onLogoChange={setLogo}
      notifications={<NotificationBell store={notifications} open={openNotifications} />} />
    <section className={'portal-context-bar portal-aux-context is-' + side} aria-label="Phạm vi tổ chức">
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
  </>;
}
