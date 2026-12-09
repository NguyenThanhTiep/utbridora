import { useEffect, useState } from 'react';
import { apiBlob } from '../../../api';
import { workspaceHeaders } from '../../partners/api';

export async function loadWorkspaceLogo(org: string, signal: AbortSignal) {
  const blob = await apiBlob(`/partner-media/workspace/${encodeURIComponent(org)}/logo`, {
    signal, headers: workspaceHeaders(org),
  });
  return !signal.aborted && ['image/png', 'image/jpeg', 'image/webp'].includes(blob.type) ? URL.createObjectURL(blob) : '';
}

export function useWorkspaceLogo(org: string | undefined, revision: number) {
  const [logo, setLogo] = useState<{ org: string; url: string }>();
  useEffect(() => {
    setLogo(undefined);
    if (!org) return;
    const controller = new AbortController();
    let objectUrl = '';
    void loadWorkspaceLogo(org, controller.signal).then(url => {
      if (controller.signal.aborted) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      objectUrl = url;
      setLogo(url ? { org, url } : undefined);
    }).catch(() => { if (!controller.signal.aborted) setLogo(undefined); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [org, revision]);
  return logo?.org === org ? logo?.url : undefined;
}
