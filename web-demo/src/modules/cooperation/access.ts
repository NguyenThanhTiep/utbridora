import type {Grant} from '../../api';

// Entry hint only; the demand workspace/backend validates the selected scope.
export const canAuthorDemands = (grant:Grant) => grant.role==='ENTERPRISE'
  && !!grant.organizationId && grant.permissions.includes('cooperation:enterprise:create');
