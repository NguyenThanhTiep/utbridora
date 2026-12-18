import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WeeklyReports } from '../../src/modules/internship/pages/WeeklyReports';
import { GroupChat } from '../../src/modules/collaboration/GroupChat';
import '../../src/style.css';

const input = new URLSearchParams(location.search);
const caseId = input.get('caseId') || '11111111-1111-4111-8111-111111111111';
function Harness() {
  const [allowed, setAllowed] = useState(true);
  return <main style={{ padding: 12 }}>
    {allowed ? <WeeklyReports caseIds={[caseId]} contextId={input.get('contextId') || undefined} student={!input.has('contextId')} mentor={false} denied={() => setAllowed(false)} /> : <p role="alert">Quyền xem báo cáo đã thay đổi. Nội dung đã được đóng.</p>}
    {input.has('chat') && <GroupChat userId={input.get('userId')!} groupId={input.get('groupId')!} contextId={input.get('contextId') || undefined} />}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
