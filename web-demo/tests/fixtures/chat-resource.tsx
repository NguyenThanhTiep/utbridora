import React from 'react';
import { createRoot } from 'react-dom/client';
import { ChatResourceLink } from '../../src/modules/collaboration/ChatResources';
const query = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(<ChatResourceLink groupId="group-a" contextId={query.get('contextId') || undefined}
  resource={{resourceType: 'TASK_ASSIGNMENT', resourceId: 'assignment-a'}}/>);
