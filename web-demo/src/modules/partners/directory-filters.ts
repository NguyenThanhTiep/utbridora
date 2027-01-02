export type OrganizationType = 'UNIVERSITY' | 'ENTERPRISE';
export type SectorSelection = {namespace: string; code: string};
export type DirectoryFilters = {
  name?: string;
  locationCode?: string;
  fromDate?: string;
  toDate?: string;
  acceptingConnections?: string;
  organizationTypes?: OrganizationType[];
  sectorRefs?: SectorSelection[];
};

/** Single selections keep the existing query format; plural selections use JSON arrays. */
export function directoryQuery(filters: DirectoryFilters, page: number) {
  const safePage = Number.isFinite(page) ? Math.max(0, Math.trunc(page)) : 0;
  const query = new URLSearchParams({page: String(safePage), size: '25'});
  for (const key of ['name', 'locationCode', 'fromDate', 'toDate', 'acceptingConnections'] as const) {
    const trimmed = filters[key]?.trim();
    if (trimmed) query.set(key, trimmed);
  }
  const types = [...new Set(filters.organizationTypes ?? [])], sectors = filters.sectorRefs ?? [];
  if (types.length === 1) query.set('organizationType', types[0]);
  else if (types.length > 1) query.set('organizationTypes', JSON.stringify(types));
  if (sectors.length === 1) {
    query.set('sectorNamespace', sectors[0].namespace);
    query.set('sectorCode', sectors[0].code);
  } else if (sectors.length > 1) query.set('sectorRefs', JSON.stringify(sectors));
  return query;
}
