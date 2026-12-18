import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {PARTNER_MANDATE_PERMISSION_GROUPS,SCHOOL_MANDATE_PERMISSION_GROUPS,ENTERPRISE_MANDATE_PERMISSION_GROUPS,labelForPermission} from '../../src/permissions/catalog';

test('initial and amendment UI offer active backend scopes without retired AI, duplicate or admin codes',()=>{
  const java=readFileSync(new URL('../../../src/main/java/vn/utbridora/auth/onboarding/OrganizationMandatePermissionCatalog.java',import.meta.url),'utf8');
  for(const [name,groups] of [['PARTNER',PARTNER_MANDATE_PERMISSION_GROUPS],['SCHOOL',SCHOOL_MANDATE_PERMISSION_GROUPS],['ENTERPRISE',ENTERPRISE_MANDATE_PERMISSION_GROUPS]] as const){
    const body=java.match(new RegExp(`Set<String> ${name} = Set\\.of\\(([\\s\\S]*?)\\);`))![1];
    const backend=[...body.matchAll(/"([^"]+)"/g)].map(match=>match[1]).sort();
    const frontend=groups.flatMap(group=>group.options.map(option=>option.code));
    // Stored mandate ceilings retain historical codes. They cannot reactivate the retired API/worker.
    const retired = name === 'SCHOOL' ? ['matching:school:advisory_read', 'matching:school:advisory_manage'] : [];
    expect([...frontend].sort()).toEqual(backend.filter(code=>!retired.includes(code)));
    for(const code of retired)expect(frontend).not.toContain(code);
    expect(new Set(frontend).size).toBe(frontend.length);
    expect(frontend.some(code=>code.includes(':admin:'))).toBe(false);
    for(const code of frontend)expect(labelForPermission(code)).not.toBe(code);
  }
});
