import { useEffect, useState } from 'react';
import { api, type Me } from '../../api';
import { readNavigationPages } from '../../navigation/useNavigation';
import { useBrowserRouting } from '../../routing/BrowserRouting';
import { view } from '../../routing/routes';
import { partnerError, type Mandate } from './api';
import { ConcernWorkspace } from './ConcernWorkspace';
import { ConnectionWorkspace } from './ConnectionWorkspace';
import { NetworkNotifications } from './NetworkNotifications';
import { PartnerNavigation } from './PartnerNavigation';
import './partners.css';
import './partner-workflows.css';

export function PartnerNetworkWorkspace({ me, navigationManaged = false, audience }: {
  me: Me; navigationManaged?: boolean; audience?: string;
}) {
  const { route, go } = useBrowserRouting()!;
  const connectionRoute = route.kind === 'workspace' && route.screen === 'network-connections' ? route : null;
  const screen = route.kind === 'workspace' ? route.screen : '';
  const organizationId = connectionRoute?.orgId;
  const detailId = connectionRoute?.detailId;
  const target = connectionRoute?.recordId;
  const [mandates, setMandates] = useState<Mandate[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [scopeRetry, setScopeRetry] = useState(0);

  useEffect(() => {
    if (screen !== 'network-connections') return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoaded(false);
    setMandates([]);
    setNames({});
    setError('');
    void Promise.all([
      readNavigationPages<Mandate>('/organization-mandates', signal),
      api<{ id: string; name: string }[]>('/onboarding/organizations', { signal }),
    ]).then(([scopes, organizations]) => {
      if (signal.aborted) return;
      setMandates(scopes);
      setNames(Object.fromEntries(organizations.map(({ id, name }) => [id, name])));
    }).catch(reason => {
      if (!signal.aborted) setError(partnerError(reason));
    }).finally(() => {
      if (!signal.aborted) setLoaded(true);
    });
    return () => controller.abort();
  }, [screen, me.userId, scopeRetry]);

  const organizationKind = audience === 'school' ? 'SCHOOL_PRIMARY' : audience === 'enterprise' ? 'ENTERPRISE_PRIMARY' : null;
  const eligible = new Map<string, boolean>();
  for (const mandate of mandates) {
    if (mandate.state !== 'ACTIVE' || !mandate.permissionCeiling.includes('partner:connection:manage')) continue;
    if (organizationKind && mandate.kind !== organizationKind) continue;
    eligible.set(mandate.organizationId, mandate.effective || eligible.get(mandate.organizationId) === true);
  }
  const defaultOrg = !organizationId && eligible.size === 1 ? eligible.keys().next().value : undefined;
  const workspace = organizationId && eligible.has(organizationId) ? organizationId : defaultOrg;

  useEffect(() => {
    if (screen !== 'network-connections' || !loaded || !defaultOrg) return;
    go(view('network-connections', { orgId: defaultOrg, detailId, recordId: target }), { replace: true });
  }, [screen, loaded, defaultOrg, detailId, target, go]);

  return <main className="partner-page">
    {!navigationManaged && <PartnerNavigation screen={screen} workspace={workspace ?? ''} />}
    {connectionRoute ? <>
      {error ? <section className="partner-empty">
        <p role="alert">{error}</p>
        <button onClick={() => setScopeRetry(value => value + 1)}>Thử lại phạm vi tổ chức</button>
      </section> : !loaded ? <p role="status">Đang kiểm tra phạm vi hiện hành…</p> : <>
        {(eligible.size > 1 || (!workspace && eligible.size > 0)) && <div className="partner-scope">
          <label>Tổ chức trao đổi
            <select value={workspace ?? ''} onChange={event => go(view('network-connections', { orgId: event.target.value || undefined }))}>
              <option value="">Chọn phạm vi tổ chức</option>
              {[...eligible].map(([org, effective], index) => <option key={org} value={org}>
                {names[org] || `Tổ chức được ủy quyền ${index + 1}`}{effective ? '' : ' · Kiểm tra quyền xem lịch sử'}
              </option>)}
            </select>
          </label>
        </div>}
        {workspace ? <ConnectionWorkspace key={`${me.userId}:${workspace}:${detailId ?? ''}:${target ?? ''}`}
          workspace={workspace} id={detailId} target={target} names={names} /> : <section className="partner-empty">
          <h2>{eligible.size ? 'Chọn tổ chức để xem đề nghị kết nối' : 'Bạn chưa có quyền xử lý kết nối'}</h2>
          <p>{eligible.size ? 'Chọn tổ chức để xem các đề nghị đã gửi và nhận.'
            : 'Tài khoản hiện chưa có tổ chức được cấp quyền kết nối.'}</p>
          <a href="/onboarding">Theo dõi hồ sơ và quyền đại diện</a>
        </section>}
      </>}
    </> : screen === 'network-notifications' ? <NetworkNotifications key={me.userId} embedded={navigationManaged} />
      : route.kind === 'workspace' && <ConcernWorkspace key={me.userId + screen + (route.detailId || '')}
        me={me} admin={screen === 'network-case-admin'} id={route.detailId} contextId={route.recordId} contextKind={route.networkContext} />}
  </main>;
}
