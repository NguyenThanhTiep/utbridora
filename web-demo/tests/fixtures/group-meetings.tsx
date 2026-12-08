import { createRoot } from 'react-dom/client';
import { GroupMeetings } from '../../src/modules/collaboration/GroupMeetings';
import '../../src/style.css';
import './group-meetings.css';
const input = new URLSearchParams(location.search);
const self = input.get('self') || '11111111-1111-4111-8111-111111111111';
const other = input.get('other') || '22222222-2222-4222-8222-222222222222';
createRoot(document.getElementById('root')!).render(<main className="meeting-fixture-page"><GroupMeetings ownerType={input.get('owner')==='SCREENING_CASE'?'SCREENING_CASE':'GROUP'} userId={self} groupId={input.get('group') || '33333333-3333-4333-8333-333333333333'} members={[{ userId: self, displayLabel: null }, { userId: other, displayLabel: null }]} /></main>);
