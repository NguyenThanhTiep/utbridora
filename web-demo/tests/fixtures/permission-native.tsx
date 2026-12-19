import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PlanDelegation } from '../../src/modules/screening/PlanDelegation';
import { ProjectTeam } from '../../src/modules/freelance/ProjectTeam';
import { useScreeningCommands } from '../../src/modules/screening/useScreeningCommands';
import { useFreelanceCommands } from '../../src/modules/freelance/useFreelanceCommands';
import '../../src/style.css';

function Fixture() {
  const [dirty, setDirty] = useState(false);
  const screening = useScreeningCommands('fixture-manager', () => {}), freelance = useFreelanceCommands('fixture-manager', () => {});
  return <main style={{ maxWidth: 1120, margin: '2rem auto', padding: 20 }}><h1>Giao diện cấp phân công trong nghiệp vụ</h1>
    {new URLSearchParams(location.search).get('kind') === 'freelance'
      ? <ProjectTeam projectId="project-1" locked={freelance.busy || !!freelance.pending} command={freelance.command} denied={freelance.denied}/>
      : <PlanDelegation plan={{ id: 'plan-1', cooperationId: 'cooperation-1', method: 'INTERVIEW', state: 'PUBLISHED', version: 1, opensAt: '2026-12-10T00:00:00Z',
        activityClosesAt: '2026-12-18T00:00:00Z', decisionDueAt: '2026-12-19T00:00:00Z', closesAt: '2026-12-20T00:00:00Z', templateId: null, rubric: ['Kỹ năng'] }}
        commands={screening} disabled={screening.busy || !!screening.pending} onDirty={(_id, value) => setDirty(value)}/>}
    <p aria-label="Trạng thái bản nháp">{dirty ? 'Nội dung chưa lưu được giữ' : 'Không có thay đổi chưa lưu'}</p>
    {screening.error && <p role="alert">{screening.error}</p>}{freelance.error && <p role="alert">{freelance.error}</p>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
