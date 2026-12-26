// Keep this fixture URL for the existing CI job; exercise real manual matching after AI retirement.
import { createRoot } from 'react-dom/client';
import { MatchingWorkspace } from '../../src/modules/matching/MatchingWorkspace';
import '../../src/style.css';
const id = 'a17e2026-1121-4000-8000-000000000001';
const permissions = ['matching:run:execute', 'matching:school:detail_read',
  'matching:school:advisory_read', 'matching:school:advisory_manage',
  ...(location.search.includes('readonly=1') ? [] : ['matching:school:nominate', 't5:proposal:manage'])];
createRoot(document.getElementById('root')!).render(
  <main className="portal-workspace is-school" style={{ maxWidth: '1400px', margin: '1rem auto', padding: '1rem' }}>
    <h1>Đối chiếu hồ sơ</h1>
    <MatchingWorkspace organizationId={id} termId={id} grants={[{ role: 'SCHOOL_STAFF', organizationId: id, permissions }]}
      onOpenProposals={() => { document.title = 'manual-nomination-sent'; }} />
  </main>,
);
