import React from 'react';
import { createRoot } from 'react-dom/client';
import { GroupChat } from '../../src/modules/collaboration/GroupChat';
const input = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(<React.StrictMode><GroupChat userId={input.get('userId') || '11111111-1111-4111-8111-111111111111'} viewerName={input.get('viewerName') || undefined} groupId={input.has('discover') ? undefined : input.get('groupId') || '33333333-3333-4333-8333-333333333333'} groupTitle={input.get('title') || undefined} ownerType={input.get('ownerType') === 'SCREENING_CASE' ? 'SCREENING_CASE' : 'GROUP'} contextId={input.get('contextId') || undefined} /></React.StrictMode>);
